/* =========================================================
 * TVEIS — alat (semua diproses di perangkat)
 * ========================================================= */
'use strict';

/* ---------- pemuat pustaka: vendor lokal dulu, lalu CDN ---------- */
const LIBS = {
  pdfjs: { files: ['pdf.min.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/', test: () => window.pdfjsLib,
    after: (base) => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js'; } },
  jspdf: { files: ['jspdf.umd.min.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/', test: () => window.jspdf },
  pdflib: { files: ['pdf-lib.min.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/', test: () => window.PDFLib },
  lame: { files: ['lame.min.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.1/', test: () => window.lamejs },
  qrcode: { files: ['qrcode.min.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/', test: () => window.QRCode }
};
const _libP = {};
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(new Error('gagal memuat ' + src)); }; document.head.appendChild(s); });
}
function loadLib(name) {
  if (_libP[name]) return _libP[name];
  const L = LIBS[name];
  return (_libP[name] = (async () => {
    if (L.test()) return;
    for (const base of ['vendor/', L.cdn]) {
      try { for (const f of L.files) await loadScript(base + f); if (L.test()) { L.after && L.after(base); return; } } catch {}
    }
    delete _libP[name];
    throw new Error('Pustaka ' + name + ' tidak bisa dimuat. Cek koneksi internet.');
  })());
}

/* ---------- komponen umum ---------- */
const head = (t) => `<div class="sheet-head"><h2>${t}</h2><button class="icon-btn" onclick="closeSheet()">${I.x}</button></div>`;
const dropZone = (accept, multiple, text) => `<label class="drop" id="drop">${I.upload}<b>${text}</b><div class="note">${multiple ? 'Bisa pilih beberapa file' : 'Pilih satu file'}</div><input type="file" id="fileIn" accept="${accept}" ${multiple ? 'multiple' : ''}></label>`;
function bindDrop(onFiles) {
  const d = $('#drop'), inp = $('#fileIn');
  inp.addEventListener('change', () => inp.files.length && onFiles([...inp.files]));
  ['dragenter', 'dragover'].forEach((e) => d.addEventListener(e, (ev) => { ev.preventDefault(); d.classList.add('on'); }));
  ['dragleave', 'drop'].forEach((e) => d.addEventListener(e, (ev) => { ev.preventDefault(); d.classList.remove('on'); }));
  d.addEventListener('drop', (ev) => ev.dataTransfer.files.length && onFiles([...ev.dataTransfer.files]));
}
const baseName = (n) => n.replace(/\.[^.]+$/, '');
const setProg = (p) => { const b = $('#prog > div'); if (b) b.style.width = Math.max(0, Math.min(100, p * 100)) + '%'; };
const rangeRow = (id, label, min, max, step, val, unit = '') => `<label class="lbl">${label}: <b id="${id}V">${val}${unit}</b></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}" oninput="document.getElementById('${id}V').textContent=this.value+'${unit}'">`;

function loadImage(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Gambar tidak bisa dibaca: ' + file.name));
    img.src = URL.createObjectURL(file);
  });
}
function canvasToBlob(c, type, q) {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Gagal membuat gambar'))), type, q));
}
function resultRow(name, before, blob, i) {
  const pct = before ? Math.round((1 - blob.size / before) * 100) : 0;
  return `<div class="item"><div class="ic">${I.file}</div><div class="meta"><b>${esc(name)}</b><small>${fmtSize(before)} → <span class="${pct > 0 ? 'ok' : ''}">${fmtSize(blob.size)}</span>${before ? ` (${pct > 0 ? '−' + pct : '+' + -pct}%)` : ''}</small></div><button class="btn sm primary" data-save="${i}">${I.download}</button></div>`;
}
function bindSaves(outs) {
  $$('[data-save]').forEach((b) => b.addEventListener('click', () => { const o = outs[+b.dataset.save]; saveBlob(o.blob, o.name).catch((e) => toast(e.message)); }));
  const all = $('#saveAll');
  if (all) all.onclick = async () => { for (const o of outs) { await saveBlob(o.blob, o.name).catch(() => {}); await sleep(300); } };
}

/* =========================================================
 * 1. Kompres gambar
 * ========================================================= */
function toolImgCompress() {
  openSheet(`${head('Kompres gambar')}
    ${dropZone('image/*', true, 'Pilih foto')}
    ${rangeRow('q', 'Kualitas', 30, 95, 1, 72, '%')}
    <div class="row">
      <div><label class="lbl">Sisi terpanjang maks.</label><select class="input" id="mx"><option value="0">Asli</option><option value="3840">3840 px</option><option value="2560">2560 px</option><option value="1920" selected>1920 px</option><option value="1280">1280 px</option><option value="800">800 px</option></select></div>
      <div><label class="lbl">Format</label><select class="input" id="fmt"><option value="image/jpeg">JPG</option><option value="image/webp">WEBP (lebih kecil)</option></select></div>
    </div>
    <div class="note">Metadata EXIF (lokasi, kamera) ikut terhapus.</div>
    <div class="files" id="out"></div>`);
  bindDrop(async (files) => {
    const q = $('#q').value / 100, mx = +$('#mx').value, fmt = $('#fmt').value;
    $('#out').innerHTML = '<div class="progress" id="prog"><div></div></div>';
    const outs = [];
    for (let i = 0; i < files.length; i++) {
      try {
        const img = await loadImage(files[i]);
        let w = img.naturalWidth, h = img.naturalHeight;
        if (mx && Math.max(w, h) > mx) { const s = mx / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const ctx = c.getContext('2d');
        if (fmt === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
        ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, w, h);
        let blob = await canvasToBlob(c, fmt, q);
        if (blob.size >= files[i].size && !mx) blob = files[i];
        outs.push({ name: baseName(files[i].name) + '_tveis.' + (fmt === 'image/webp' ? 'webp' : 'jpg'), blob, before: files[i].size });
        URL.revokeObjectURL(img.src);
      } catch (e) { toast(e.message); }
      setProg((i + 1) / files.length);
    }
    $('#out').innerHTML = outs.map((o, i) => resultRow(o.name, o.before, o.blob, i)).join('') + (outs.length > 1 ? `<button class="btn primary block" id="saveAll">${I.download} Simpan semua</button>` : '');
    bindSaves(outs);
  });
}

/* =========================================================
 * 2. HD-kan gambar (perbesar + pertajam)
 * ========================================================= */
async function enhanceImage(img, scale, sharp, color) {
  let w = img.naturalWidth, h = img.naturalHeight;
  let tw = Math.round(w * scale), th = Math.round(h * scale);
  const maxSide = 4096, maxArea = 16.7e6;
  const lim = Math.min(1, maxSide / Math.max(tw, th), Math.sqrt(maxArea / (tw * th)));
  tw = Math.round(tw * lim); th = Math.round(th * lim);
  // naik bertahap 2x agar tepi lebih halus
  let src = img, cw = w, ch = h;
  while (cw * 2 < tw) {
    const c = document.createElement('canvas'); c.width = cw * 2; c.height = ch * 2;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
    src = c; cw = c.width; ch = c.height;
  }
  const out = document.createElement('canvas'); out.width = tw; out.height = th;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  if (color) ctx.filter = 'contrast(1.06) saturate(1.1) brightness(1.02)';
  ctx.drawImage(src, 0, 0, tw, th);
  ctx.filter = 'none';
  if (sharp > 0) {
    // unsharp mask: hasil = asli + k * (asli - blur)
    const blurC = document.createElement('canvas'); blurC.width = tw; blurC.height = th;
    const bx = blurC.getContext('2d', { willReadFrequently: true });
    const radius = Math.max(1, Math.round(scale * 0.8));
    bx.filter = `blur(${radius}px)`;
    bx.drawImage(out, 0, 0);
    const a = ctx.getImageData(0, 0, tw, th), b = bx.getImageData(0, 0, tw, th);
    const A = a.data, B = b.data, k = sharp;
    const blurWorked = B[0] !== undefined && bx.filter === `blur(${radius}px)`;
    if (blurWorked) {
      for (let i = 0; i < A.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          const v = A[i + c] + k * (A[i + c] - B[i + c]);
          A[i + c] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
      }
    } else {
      // cadangan: kernel tajam 3x3
      const W = tw, C = new Uint8ClampedArray(A);
      for (let y = 1; y < th - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = (y * W + x) * 4;
        for (let c = 0; c < 3; c++) {
          const v = C[i + c] * (1 + 4 * k) - k * (C[i - 4 + c] + C[i + 4 + c] + C[i - W * 4 + c] + C[i + W * 4 + c]);
          A[i + c] = v;
        }
      }
    }
    ctx.putImageData(a, 0, 0);
  }
  return out;
}

function toolImgHD() {
  openSheet(`${head('HD-kan gambar')}
    ${dropZone('image/*', false, 'Pilih foto buram / kecil')}
    <label class="lbl">Perbesar</label>
    <div class="seg" id="sc"><button data-v="2" class="on">2×</button><button data-v="3">3×</button><button data-v="4">4×</button></div>
    ${rangeRow('sh', 'Ketajaman', 0, 2, 0.1, 0.8)}
    <label class="lbl"><input type="checkbox" id="col" checked> Perbaiki warna &amp; kontras</label>
    <div class="row"><div><label class="lbl">Simpan sebagai</label><select class="input" id="fmt"><option value="image/png">PNG (terbaik)</option><option value="image/jpeg">JPG 95%</option></select></div></div>
    <div id="out"></div>
    <div class="note">Maks. 4096 px per sisi. Hasil paling bagus untuk foto kecil/kabur ringan.</div>`);
  const getSc = segment($('#sc'));
  bindDrop(async ([f]) => {
    $('#out').innerHTML = '<div class="skeleton"></div>';
    await sleep(30);
    try {
      const img = await loadImage(f);
      const c = await enhanceImage(img, +getSc(), +$('#sh').value, $('#col').checked);
      const fmt = $('#fmt').value;
      const blob = await canvasToBlob(c, fmt, 0.95);
      const name = baseName(f.name) + `_HD_${c.width}x${c.height}.` + (fmt === 'image/png' ? 'png' : 'jpg');
      const outs = [{ name, blob, before: f.size }];
      $('#out').innerHTML = `<div class="compare"><figure><img src="${img.src}"><figcaption>Asli · ${img.naturalWidth}×${img.naturalHeight}</figcaption></figure>
        <figure><img src="${URL.createObjectURL(blob)}"><figcaption>HD · ${c.width}×${c.height}</figcaption></figure></div>
        <div class="files">${resultRow(name, f.size, blob, 0)}</div>`;
      bindSaves(outs);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  });
}

/* =========================================================
 * 3. Ubah format & ukuran gambar
 * ========================================================= */
function toolImgConvert() {
  openSheet(`${head('Ubah format & ukuran')}
    ${dropZone('image/*', true, 'Pilih gambar')}
    <div class="row">
      <div><label class="lbl">Format</label><select class="input" id="fmt"><option value="image/png">PNG</option><option value="image/jpeg">JPG</option><option value="image/webp">WEBP</option></select></div>
      <div><label class="lbl">Lebar (px, kosong = asli)</label><input class="input" id="wd" type="number" min="16" placeholder="asli"></div>
    </div>
    <label class="lbl"><input type="checkbox" id="sq"> Jadikan persegi (1:1, tambah latar)</label>
    <div class="files" id="out"></div>`);
  bindDrop(async (files) => {
    const fmt = $('#fmt').value, wd = +$('#wd').value || 0, sq = $('#sq').checked;
    const outs = [];
    for (const f of files) {
      try {
        const img = await loadImage(f);
        let w = img.naturalWidth, h = img.naturalHeight;
        if (wd) { h = Math.round(h * wd / w); w = wd; }
        const c = document.createElement('canvas');
        const side = Math.max(w, h);
        c.width = sq ? side : w; c.height = sq ? side : h;
        const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
        if (fmt === 'image/jpeg' || sq) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(img, sq ? (side - w) / 2 : 0, sq ? (side - h) / 2 : 0, w, h);
        const blob = await canvasToBlob(c, fmt, 0.92);
        outs.push({ name: baseName(f.name) + '.' + fmt.split('/')[1].replace('jpeg', 'jpg'), blob, before: f.size });
      } catch (e) { toast(e.message); }
    }
    $('#out').innerHTML = outs.map((o, i) => resultRow(o.name, o.before, o.blob, i)).join('') + (outs.length > 1 ? `<button class="btn primary block" id="saveAll">${I.download} Simpan semua</button>` : '');
    bindSaves(outs);
  });
}

/* =========================================================
 * 4. Gambar → PDF
 * ========================================================= */
function toolImgPdf() {
  openSheet(`${head('Gambar ke PDF')}
    ${dropZone('image/*', true, 'Pilih gambar (urut sesuai pilihan)')}
    <div class="row">
      <div><label class="lbl">Ukuran halaman</label><select class="input" id="pg"><option value="fit">Sesuai gambar</option><option value="a4">A4</option><option value="letter">Letter</option></select></div>
      <div><label class="lbl">Kualitas</label><select class="input" id="q"><option value="0.92">Tinggi</option><option value="0.75" selected>Sedang</option><option value="0.55">Kecil</option></select></div>
    </div>
    <div class="files" id="out"></div>`);
  bindDrop(async (files) => {
    $('#out').innerHTML = '<div class="progress" id="prog"><div></div></div>';
    try {
      await loadLib('jspdf');
      const { jsPDF } = window.jspdf;
      const pg = $('#pg').value, q = +$('#q').value;
      let doc = null;
      for (let i = 0; i < files.length; i++) {
        const img = await loadImage(files[i]);
        const c = document.createElement('canvas');
        const s = Math.min(1, 2480 / Math.max(img.naturalWidth, img.naturalHeight));
        c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
        const data = c.toDataURL('image/jpeg', q);
        const land = c.width > c.height;
        let pw, ph;
        if (pg === 'fit') { pw = c.width * 0.75; ph = c.height * 0.75; }
        else { const sz = pg === 'a4' ? [595.28, 841.89] : [612, 792]; [pw, ph] = land ? [sz[1], sz[0]] : sz; }
        if (!doc) doc = new jsPDF({ unit: 'pt', format: [pw, ph], orientation: pw > ph ? 'l' : 'p' });
        else doc.addPage([pw, ph], pw > ph ? 'l' : 'p');
        const r = Math.min(pw / c.width, ph / c.height);
        const dw = c.width * r, dh = c.height * r;
        doc.addImage(data, 'JPEG', (pw - dw) / 2, (ph - dh) / 2, dw, dh, undefined, 'FAST');
        setProg((i + 1) / files.length);
      }
      const blob = doc.output('blob');
      const outs = [{ name: 'tveis_' + Date.now() + '.pdf', blob, before: files.reduce((a, f) => a + f.size, 0) }];
      $('#out').innerHTML = resultRow(outs[0].name, 0, blob, 0);
      bindSaves(outs);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  });
}

/* =========================================================
 * 5. Kompres PDF
 * ========================================================= */
function toolPdfCompress() {
  openSheet(`${head('Kompres PDF')}
    ${dropZone('application/pdf', false, 'Pilih file PDF')}
    <label class="lbl">Tingkat kompresi</label>
    <div class="seg" id="lv"><button data-v="light">Ringan</button><button data-v="med" class="on">Sedang</button><button data-v="strong">Kuat</button></div>
    <div class="note" id="lvNote"></div>
    <div class="progress" id="prog"><div></div></div>
    <div class="files" id="out"></div>`);
  const notes = {
    light: 'Merapikan struktur PDF tanpa mengubah isi. Teks tetap bisa dipilih. Penghematan kecil.',
    med: 'Halaman dijadikan gambar 110 dpi kualitas 70%. Cocok untuk dokumen scan & kirim WA/email.',
    strong: 'Halaman dijadikan gambar 80 dpi kualitas 50%. Ukuran paling kecil, teks jadi gambar.'
  };
  const getLv = segment($('#lv'), (v) => ($('#lvNote').textContent = notes[v]));
  $('#lvNote').textContent = notes.med;
  bindDrop(async ([f]) => {
    $('#out').innerHTML = ''; setProg(0.02);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const lv = getLv();
      let blob;
      if (lv === 'light') {
        await loadLib('pdflib');
        const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
        doc.setProducer('Tveis'); doc.setCreator('Tveis');
        blob = new Blob([await doc.save({ useObjectStreams: true })], { type: 'application/pdf' });
        setProg(1);
      } else {
        await Promise.all([loadLib('pdfjs'), loadLib('jspdf')]);
        const dpi = lv === 'med' ? 110 : 80, q = lv === 'med' ? 0.7 : 0.5;
        const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
        let doc = null;
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const vp1 = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: dpi / 72 });
          const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
          const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          const pw = vp1.width, ph = vp1.height, o = pw > ph ? 'l' : 'p';
          if (!doc) doc = new jspdf.jsPDF({ unit: 'pt', format: [pw, ph], orientation: o }); else doc.addPage([pw, ph], o);
          doc.addImage(c.toDataURL('image/jpeg', q), 'JPEG', 0, 0, pw, ph, undefined, 'FAST');
          page.cleanup();
          setProg(i / pdf.numPages);
        }
        blob = doc.output('blob');
      }
      const name = baseName(f.name) + '_kecil.pdf';
      const outs = [{ name, blob: blob.size < f.size ? blob : f, before: f.size }];
      $('#out').innerHTML = resultRow(name, f.size, outs[0].blob, 0) + (blob.size >= f.size ? '<div class="note warn">PDF ini sudah sangat kecil; hasil kompres tidak lebih kecil, jadi file asli yang disimpan. Coba tingkat lain.</div>' : '');
      bindSaves(outs);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message.includes('password') ? 'PDF terkunci kata sandi' : e.message)}</div>`; }
  });
}

/* =========================================================
 * 6. Gabung PDF
 * ========================================================= */
function toolPdfMerge() {
  let list = [];
  openSheet(`${head('Gabung PDF')}
    ${dropZone('application/pdf', true, 'Pilih beberapa PDF')}
    <div class="files" id="lst"></div>
    <button class="btn primary block" id="go" disabled>${I.merge} Gabungkan</button>
    <div class="files" id="out"></div>`);
  const draw = () => {
    $('#lst').innerHTML = list.map((f, i) => `<div class="item"><div class="ic">${I.file}</div><div class="meta"><b>${i + 1}. ${esc(f.name)}</b><small>${fmtSize(f.size)}</small></div>
      <button class="btn sm" data-up="${i}" ${i ? '' : 'disabled'}>↑</button><button class="btn sm" data-rm="${i}">${I.trash}</button></div>`).join('');
    $$('[data-up]').forEach((b) => (b.onclick = () => { const i = +b.dataset.up; [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(); }));
    $$('[data-rm]').forEach((b) => (b.onclick = () => { list.splice(+b.dataset.rm, 1); draw(); }));
    $('#go').disabled = list.length < 2;
  };
  bindDrop((files) => { list = list.concat(files); draw(); });
  $('#go').onclick = async () => {
    const btn = $('#go'); busy(btn, true, 'Menggabung…');
    try {
      await loadLib('pdflib');
      const out = await PDFLib.PDFDocument.create();
      for (const f of list) {
        const src = await PDFLib.PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
        (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
      }
      const blob = new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' });
      const outs = [{ name: 'gabungan_' + Date.now() + '.pdf', blob }];
      $('#out').innerHTML = resultRow(outs[0].name, 0, blob, 0); bindSaves(outs);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    busy(btn, false);
  };
}

/* =========================================================
 * 7 & 8. Video: kompres / HD (re-encode di perangkat)
 * ========================================================= */
function pickRecorderMime() {
  const c = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return c.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}

/* Penggambar WebGL: skala + pertajam + warna, cadangan 2D */
function makeRenderer(canvas, sharp, color) {
  const gl = (sharp > 0 || color) && (canvas.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true }));
  if (!gl) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    if (color) ctx.filter = 'contrast(1.06) saturate(1.12)';
    return (v) => ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
  }
  const vs = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const fs = `precision mediump float;varying vec2 uv;uniform sampler2D t;uniform vec2 px;uniform float k;uniform float col;
    void main(){vec3 c=texture2D(t,uv).rgb;
      vec3 b=(texture2D(t,uv+vec2(px.x,0.)).rgb+texture2D(t,uv-vec2(px.x,0.)).rgb+texture2D(t,uv+vec2(0.,px.y)).rgb+texture2D(t,uv-vec2(0.,px.y)).rgb)*.25;
      vec3 o=c+k*(c-b);
      if(col>.5){o=(o-.5)*1.06+.5;float l=dot(o,vec3(.299,.587,.114));o=mix(vec3(l),o,1.12);}
      gl_FragColor=vec4(clamp(o,0.,1.),1.);}`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.uniform1f(gl.getUniformLocation(pr, 'k'), sharp);
  gl.uniform1f(gl.getUniformLocation(pr, 'col'), color ? 1 : 0);
  const pxLoc = gl.getUniformLocation(pr, 'px');
  gl.viewport(0, 0, canvas.width, canvas.height);
  return (v) => {
    gl.uniform2f(pxLoc, 1 / canvas.width, 1 / canvas.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

async function transcodeVideo(file, { height, bitrate, sharp = 0, color = false, fps = 30, upscale = false }, onProg, signal) {
  const mime = pickRecorderMime();
  if (!mime) throw new Error('Perangkat/browser ini tidak mendukung perekaman video (MediaRecorder).');
  const v = document.createElement('video');
  v.src = URL.createObjectURL(file); v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
  await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('Video tidak bisa dibaca (format tidak didukung)')); });
  const sw = v.videoWidth, shh = v.videoHeight;
  // "720p" = sisi pendek 720 (berlaku juga untuk video vertikal)
  const short = Math.min(sw, shh);
  let scale = height ? height / short : 1;
  if (!upscale) scale = Math.min(1, scale);
  let tw = Math.round(sw * scale), th = Math.round(shh * scale);
  tw -= tw % 2; th -= th % 2;
  const canvas = document.createElement('canvas'); canvas.width = tw; canvas.height = th;
  const draw = makeRenderer(canvas, sharp, color);
  const stream = canvas.captureStream(fps);
  let actx = null;
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const srcNode = actx.createMediaElementSource(v);
    const dest = actx.createMediaStreamDestination();
    srcNode.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    await actx.resume();
  } catch { v.muted = true; }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate, audioBitsPerSecond: 128000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((res) => (rec.onstop = res));
  let stopped = false;
  const stop = () => { if (stopped) return; stopped = true; try { rec.stop(); } catch {} };
  const loop = () => {
    if (stopped) return;
    if (signal && signal.aborted) { v.pause(); stop(); return; }
    draw(v);
    onProg && onProg(v.currentTime / (v.duration || 1));
    if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(loop); else requestAnimationFrame(loop);
  };
  v.onended = () => { draw(v); setTimeout(stop, 150); };
  rec.start(1000);
  await v.play();
  loop();
  await done;
  v.pause(); URL.revokeObjectURL(v.src);
  if (actx) actx.close().catch(() => {});
  if (signal && signal.aborted) throw new Error('Dibatalkan');
  const blob = new Blob(chunks, { type: mime.split(';')[0] });
  return { blob, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm', w: tw, h: th, srcW: sw, srcH: shh, duration: v.duration };
}

function videoTool(kind) {
  const hd = kind === 'hd';
  openSheet(`${head(hd ? 'HD-kan video' : 'Kompres video')}
    ${dropZone('video/*', false, 'Pilih video')}
    <div class="row">
      <div><label class="lbl">Resolusi</label><select class="input" id="res">
        ${hd ? '<option value="720">720p</option><option value="1080" selected>1080p (Full HD)</option><option value="1440">1440p (2K)</option>'
             : '<option value="0">Tetap</option><option value="1080">1080p</option><option value="720" selected>720p</option><option value="480">480p</option><option value="360">360p</option>'}
      </select></div>
      <div><label class="lbl">${hd ? 'Kualitas' : 'Ukuran hasil'}</label><select class="input" id="br">
        ${hd ? '<option value="1">Tinggi</option><option value="1.6" selected>Sangat tinggi</option>'
             : '<option value="0.5">Paling kecil</option><option value="1" selected>Seimbang</option><option value="1.6">Kualitas bagus</option>'}
      </select></div>
    </div>
    ${hd ? rangeRow('sh', 'Ketajaman', 0, 1.5, 0.1, 0.6) + '<label class="lbl"><input type="checkbox" id="col" checked> Perbaiki warna &amp; kontras</label>' : ''}
    <div class="note">Diproses secepat video diputar (video 1 menit ≈ 1 menit). Biarkan layar tetap menyala.</div>
    <div id="out"></div>`);
  let ctrl = null;
  openSheet._close = () => ctrl && ctrl.abort();
  bindDrop(async ([f]) => {
    ctrl = new AbortController();
    const res = +$('#res').value, mult = +$('#br').value;
    $('#out').innerHTML = `<div class="progress" id="prog"><div></div></div><div class="note" id="st">Menyiapkan…</div><button class="btn block" id="cancel">Batal</button>`;
    $('#cancel').onclick = () => ctrl.abort();
    try {
      const h = res || 0;
      const probeH = h || 720;
      const pxRate = { 360: 0.6e6, 480: 1e6, 720: 2.2e6, 1080: 4.5e6, 1440: 8e6 };
      const base = pxRate[probeH] || 2.2e6;
      const r = await transcodeVideo(f, { height: h, bitrate: Math.round(base * mult * (hd ? 1.8 : 1)), sharp: hd ? +$('#sh').value : 0, color: hd && $('#col').checked, upscale: hd },
        (p) => { setProg(p); $('#st').textContent = `Memproses ${Math.round(p * 100)}%`; }, ctrl.signal);
      const name = baseName(f.name) + (hd ? `_HD${r.h}p.` : `_kecil.`) + r.ext;
      const outs = [{ name, blob: r.blob, before: f.size }];
      $('#out').innerHTML = `<div class="compare"><figure><video src="${URL.createObjectURL(f)}" controls playsinline></video><figcaption>Asli · ${r.srcW}×${r.srcH} · ${fmtSize(f.size)}</figcaption></figure>
        <figure><video src="${URL.createObjectURL(r.blob)}" controls playsinline></video><figcaption>Hasil · ${r.w}×${r.h} · ${fmtSize(r.blob.size)}</figcaption></figure></div>
        <div class="files">${resultRow(name, f.size, r.blob, 0)}</div>
        ${!hd && r.blob.size > f.size ? '<div class="note warn">Hasil lebih besar dari aslinya — pilih resolusi lebih rendah atau "Paling kecil".</div>' : ''}
        ${r.ext === 'webm' ? '<div class="note">Format WEBM (perangkat ini belum bisa merekam MP4). Bisa diputar di HP & dikirim ke WA sebagai dokumen.</div>' : ''}`;
      bindSaves(outs);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  });
}

/* =========================================================
 * 9. Video → MP3 / ambil audio
 * ========================================================= */
function toolToMp3() {
  openSheet(`${head('Video / audio ke MP3')}
    ${dropZone('video/*,audio/*', false, 'Pilih video atau audio')}
    <label class="lbl">Bitrate</label>
    <div class="seg" id="kb"><button data-v="128">128 kbps</button><button data-v="192" class="on">192 kbps</button><button data-v="320">320 kbps</button></div>
    <div class="progress" id="prog"><div></div></div>
    <div class="files" id="out"></div>`);
  const getKb = segment($('#kb'));
  bindDrop(async ([f]) => {
    $('#out').innerHTML = '<div class="note">Membaca audio…</div>'; setProg(0.02);
    try {
      await loadLib('lame');
      const actx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 44100, 44100);
      const buf = await actx.decodeAudioData(await f.arrayBuffer());
      const ch = Math.min(2, buf.numberOfChannels), sr = buf.sampleRate;
      const enc = new lamejs.Mp3Encoder(ch, sr, +getKb());
      const L = buf.getChannelData(0), R = ch > 1 ? buf.getChannelData(1) : null;
      const toI16 = (a, s, e) => { const o = new Int16Array(e - s); for (let i = s; i < e; i++) { const x = Math.max(-1, Math.min(1, a[i])); o[i - s] = x < 0 ? x * 0x8000 : x * 0x7fff; } return o; };
      const parts = [], block = 1152 * 40;
      for (let i = 0; i < L.length; i += block) {
        const e = Math.min(L.length, i + block);
        const mp3 = R ? enc.encodeBuffer(toI16(L, i, e), toI16(R, i, e)) : enc.encodeBuffer(toI16(L, i, e));
        if (mp3.length) parts.push(new Uint8Array(mp3));
        if ((i / block) % 20 === 0) { setProg(i / L.length); await sleep(0); }
      }
      const end = enc.flush(); if (end.length) parts.push(new Uint8Array(end));
      setProg(1);
      const blob = new Blob(parts, { type: 'audio/mpeg' });
      const outs = [{ name: baseName(f.name) + '.mp3', blob, before: f.size }];
      $('#out').innerHTML = `<audio controls src="${URL.createObjectURL(blob)}" style="width:100%;margin-top:10px"></audio>${resultRow(outs[0].name, 0, blob, 0)}`;
      bindSaves(outs);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(/decode/i.test(e.message) || e.name === 'EncodingError' ? 'Format audio di file ini tidak didukung perangkat.' : e.message)}</div>`; }
  });
}

/* =========================================================
 * 10. QR code
 * ========================================================= */
function toolQr() {
  openSheet(`${head('Buat QR code')}
    <label class="lbl">Teks atau link</label>
    <textarea class="input" id="qt" rows="3" placeholder="https://..."></textarea>
    <div class="row"><div><label class="lbl">Warna</label><input type="color" id="qc" value="#111111" class="input" style="height:48px;padding:6px"></div>
    <div><label class="lbl">Ukuran</label><select class="input" id="qs"><option>512</option><option selected>1024</option><option>2048</option></select></div></div>
    <button class="btn primary block" id="go">${I.qr} Buat</button>
    <div id="out"></div>`);
  $('#go').onclick = async () => {
    const t = $('#qt').value.trim(); if (!t) return toast('Isi teks dulu');
    try {
      await loadLib('qrcode');
      const box = document.createElement('div');
      const size = +$('#qs').value;
      new QRCode(box, { text: t, width: size, height: size, colorDark: $('#qc').value, colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
      await sleep(80);
      const c = box.querySelector('canvas');
      const pad = Math.round(size * 0.06);
      const o = document.createElement('canvas'); o.width = o.height = size + pad * 2;
      const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, pad, pad);
      const blob = await canvasToBlob(o, 'image/png');
      $('#out').innerHTML = `<div class="qr-box"><img src="${URL.createObjectURL(blob)}" style="width:240px"></div><button class="btn primary block" id="sv">${I.download} Simpan PNG</button>`;
      $('#sv').onclick = () => saveBlob(blob, 'qr_' + Date.now() + '.png');
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  };
}

/* =========================================================
 * 11. Thumbnail YouTube
 * ========================================================= */
function toolYtThumb() {
  openSheet(`${head('Ambil thumbnail YouTube')}
    <div class="input-wrap"><input class="input" id="yu" placeholder="Link video YouTube"><button class="inline-btn" id="yp">Tempel</button></div>
    <button class="btn primary block" id="go">${I.image} Ambil</button>
    <div class="yt-thumbs" id="out"></div>`);
  $('#yp').onclick = async () => ($('#yu').value = (await readClipboard()).trim());
  $('#go').onclick = () => {
    const id = ytId($('#yu').value); if (!id) return toast('Link YouTube tidak valid');
    const q = [['maxresdefault', 'Maks (1280×720)'], ['sddefault', 'SD (640×480)'], ['hqdefault', 'HQ (480×360)'], ['mqdefault', 'MQ (320×180)']];
    $('#out').innerHTML = q.map(([k, l]) => `<div class="card" style="padding:10px"><img src="https://i.ytimg.com/vi/${id}/${k}.jpg" style="border-radius:10px;width:100%" onerror="this.closest('.card').remove()">
      <div class="row" style="margin-top:8px;align-items:center"><small style="color:var(--muted)">${l}</small><button class="btn sm primary" data-u="https://i.ytimg.com/vi/${id}/${k}.jpg">${I.download} Simpan</button></div></div>`).join('');
    $$('#out [data-u]').forEach((b) => (b.onclick = () => saveUrl(b.dataset.u, `yt_${id}_${b.dataset.u.split('/').pop()}`)));
  };
}

/* =========================================================
 * 12. Info & hapus metadata foto
 * ========================================================= */
function toolExif() {
  openSheet(`${head('Cek & hapus metadata foto')}
    ${dropZone('image/jpeg,image/png,image/webp,image/heic', false, 'Pilih foto')}
    <div id="out"></div>`);
  bindDrop(async ([f]) => {
    const buf = new Uint8Array(await f.arrayBuffer());
    const hasExif = (() => { for (let i = 2; i < Math.min(buf.length, 65536); i++) if (buf[i] === 0x45 && buf[i + 1] === 0x78 && buf[i + 2] === 0x69 && buf[i + 3] === 0x66) return true; return false; })();
    const hasGps = (() => { const s = new TextDecoder('latin1').decode(buf.slice(0, 65536)); return /GPS/.test(s); })();
    const img = await loadImage(f);
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    const type = f.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await canvasToBlob(c, type, 0.95);
    const outs = [{ name: baseName(f.name) + '_bersih.' + (type === 'image/png' ? 'png' : 'jpg'), blob, before: f.size }];
    $('#out').innerHTML = `<div class="kv"><div><span>Ukuran</span><b>${img.naturalWidth}×${img.naturalHeight}</b></div><div><span>Data EXIF</span><b>${hasExif ? 'Ada' : 'Tidak ada'}</b></div>
      <div><span>Jejak lokasi GPS</span><b class="${hasGps ? 'err' : 'ok'}" style="margin:0">${hasGps ? 'Kemungkinan ada' : 'Tidak terdeteksi'}</b></div><div><span>Diubah</span><b>${new Date(f.lastModified).toLocaleString('id-ID')}</b></div></div>
      <div class="files">${resultRow(outs[0].name, f.size, blob, 0)}</div><div class="note">Versi bersih tanpa EXIF/GPS, aman dibagikan.</div>`;
    bindSaves(outs);
  });
}

/* =========================================================
 * Daftar alat
 * ========================================================= */
const TOOLS = [
  { g: 'img', n: 'Kompres gambar', d: 'Perkecil ukuran foto tanpa terlihat beda', i: 'shrink', c: '#7c5cff', f: toolImgCompress },
  { g: 'img', n: 'HD-kan gambar', d: 'Perbesar 2–4× & pertajam foto buram', i: 'sparkle', c: '#f0508c', pro: true, f: toolImgHD },
  { g: 'img', n: 'Ubah format & ukuran', d: 'JPG, PNG, WEBP, resize, persegi', i: 'resize', c: '#3d8bff', f: toolImgConvert },
  { g: 'img', n: 'Hapus metadata', d: 'Cek & buang lokasi GPS dari foto', i: 'lock', c: '#2ab37a', f: toolExif },
  { g: 'vid', n: 'Kompres video', d: 'Kecilkan video untuk WA/upload', i: 'shrink', c: '#ff8a3d', f: () => videoTool('compress') },
  { g: 'vid', n: 'HD-kan video', d: 'Naikkan ke 1080p/2K + pertajam', i: 'sparkle', c: '#e0457b', pro: true, f: () => videoTool('hd') },
  { g: 'vid', n: 'Video ke MP3', d: 'Ambil audio dari video', i: 'music', c: '#20b5c4', pro: true, f: toolToMp3 },
  { g: 'vid', n: 'Thumbnail YouTube', d: 'Unduh gambar sampul resolusi penuh', i: 'yt', c: '#e62117', f: toolYtThumb },
  { g: 'pdf', n: 'Kompres PDF', d: 'Perkecil PDF untuk dikirim', i: 'shrink', c: '#e64545', f: toolPdfCompress },
  { g: 'pdf', n: 'Gabung PDF', d: 'Satukan beberapa PDF', i: 'merge', c: '#a052ff', pro: true, f: toolPdfMerge },
  { g: 'pdf', n: 'Gambar ke PDF', d: 'Foto / scan jadi satu PDF', i: 'file', c: '#3d8bff', f: toolImgPdf },
  { g: 'etc', n: 'Buat QR code', d: 'Dari link atau teks apa pun', i: 'qr', c: '#444c5e', f: toolQr }
];
TOOLS.forEach((t) => {
  const b = document.createElement('button');
  b.className = 'tool';
  b.innerHTML = `<div class="ti" style="background:${t.c};color:${t.c}">${I[t.i]}</div><b>${t.n}</b><small>${t.d}</small>${t.pro ? '<span class="pro-badge"></span>' : ''}`;
  b.onclick = t.pro ? () => requireLogin(t.n, t.f) : t.f;
  $(`.tools[data-group="${t.g}"]`).appendChild(b);
});

Auth.render();
