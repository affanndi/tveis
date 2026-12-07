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
  qrcode: { files: ['qrcode.min.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/', test: () => window.QRCode },
  jsqr: { files: ['jsQR.js'], cdn: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/', test: () => window.jsQR },
  tesseract: { files: ['tesseract.min.js'], cdn: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/', test: () => window.Tesseract, local: false }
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
    for (const base of L.local === false ? [L.cdn] : ['vendor/', L.cdn]) {
      try { for (const f of L.files) await loadScript(base + f); if (L.test()) { L.after && L.after(base); return; } } catch {}
    }
    delete _libP[name];
    throw new Error('Pustaka ' + name + ' tidak bisa dimuat. Cek koneksi internet.');
  })());
}

/* ---------- komponen umum ---------- */
let _curTool = null;
const head = (t) => {
  const tl = _curTool && _curTool.n === t ? _curTool : null;
  return `<div class="sheet-head">${tl ? `<div class="ti" style="--c:${tl.c}">${I[tl.i]}</div>` : ''}<h2>${t}</h2><button class="icon-btn" onclick="closeSheet()">${I.x}</button></div>`;
};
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

async function transcodeVideo(file, { height, bitrate, sharp = 0, color = false, fps = 30, upscale = false, start = 0, end = 0, mute = false }, onProg, signal) {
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
  if (mute) v.muted = true;
  else try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const srcNode = actx.createMediaElementSource(v);
    const dest = actx.createMediaStreamDestination();
    srcNode.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    await actx.resume();
  } catch { v.muted = true; }
  if (start > 0) { v.currentTime = start; await new Promise((r) => (v.onseeked = r)); }
  const stopAt = end > start ? end : 0;
  const span = (stopAt || v.duration || 1) - start;
  if (!bitrate) bitrate = Math.round(Math.max(1.2e6, Math.min(8e6, tw * th * fps * 0.12)));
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
    onProg && onProg(Math.max(0, (v.currentTime - start) / span));
    if (stopAt && v.currentTime >= stopAt) { v.pause(); setTimeout(stop, 60); return; }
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
  return { blob, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm', w: tw, h: th, srcW: sw, srcH: shh, duration: span };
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
      const buf = await decodeAudioFile(f);
      const blob = await encodeMp3(buf, { kbps: +getKb() });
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
 * Pembantu audio (dipakai MP3 & potong audio)
 * ========================================================= */
async function decodeAudioFile(f) {
  const actx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 44100, 44100);
  return actx.decodeAudioData(await f.arrayBuffer());
}
async function encodeMp3(buf, { kbps = 192, start = 0, end = 0, fadeIn = 0, fadeOut = 0 } = {}) {
  await loadLib('lame');
  const ch = Math.min(2, buf.numberOfChannels), sr = buf.sampleRate;
  const s0 = Math.max(0, Math.floor(start * sr)), s1 = Math.min(buf.length, end > start ? Math.floor(end * sr) : buf.length);
  const fi = Math.floor(fadeIn * sr), fo = Math.floor(fadeOut * sr), n = s1 - s0;
  const gain = (i) => { const k = i - s0; let g = 1; if (fi && k < fi) g = k / fi; if (fo && n - k < fo) g = Math.min(g, (n - k) / fo); return g; };
  const enc = new lamejs.Mp3Encoder(ch, sr, kbps);
  const L = buf.getChannelData(0), R = ch > 1 ? buf.getChannelData(1) : null;
  const toI16 = (a, s, e) => { const o = new Int16Array(e - s); for (let i = s; i < e; i++) { const x = Math.max(-1, Math.min(1, a[i] * gain(i))); o[i - s] = x < 0 ? x * 0x8000 : x * 0x7fff; } return o; };
  const parts = [], block = 1152 * 40;
  for (let i = s0, k = 0; i < s1; i += block, k++) {
    const e = Math.min(s1, i + block);
    const mp3 = R ? enc.encodeBuffer(toI16(L, i, e), toI16(R, i, e)) : enc.encodeBuffer(toI16(L, i, e));
    if (mp3.length) parts.push(new Uint8Array(mp3));
    if (k % 20 === 0) { setProg((i - s0) / n); await sleep(0); }
  }
  const fl = enc.flush(); if (fl.length) parts.push(new Uint8Array(fl));
  setProg(1);
  return new Blob(parts, { type: 'audio/mpeg' });
}
const fmtTime = (t) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };
const parseTime = (v) => { v = String(v).trim().replace(',', '.'); if (v.includes(':')) { const [m, s] = v.split(':'); return (+m || 0) * 60 + (+s || 0); } return +v || 0; };

/* =========================================================
 * 13. Potong & putar gambar
 * ========================================================= */
function toolImgCrop() {
  openSheet(`${head('Potong & putar gambar')}
    ${dropZone('image/*', false, 'Pilih gambar')}
    <div id="ed" class="hidden">
      <div class="seg" id="ar" style="margin-top:12px"><button data-v="0" class="on">Bebas</button><button data-v="1">1:1</button><button data-v="0.8">4:5</button><button data-v="1.7778">16:9</button><button data-v="0.5625">9:16</button></div>
      <div class="stage fit" id="stg"><canvas id="cv"></canvas><div class="crop-box" id="cb"><i></i></div></div>
      <div class="row" style="margin-top:10px">
        <button class="btn sm" id="rl">${I.rotate} Putar kiri</button><button class="btn sm" id="rr">${I.rotate} Putar kanan</button>
        <button class="btn sm" id="fh">${I.flip} Cermin ↔</button><button class="btn sm" id="fv">${I.flip} Cermin ↕</button>
      </div>
      <div class="row"><div><label class="lbl">Simpan sebagai</label><select class="input" id="fmt"><option value="image/jpeg">JPG</option><option value="image/png">PNG</option><option value="image/webp">WEBP</option></select></div></div>
      <div class="note" id="dim"></div>
      <button class="btn primary block" id="go">${I.crop} Potong &amp; simpan</button>
    </div>`);
  let img, name, rot = 0, fx = 1, fy = 1, src, box = { x: 0, y: 0, w: 1, h: 1 }, ar = 0;
  const getAr = segment($('#ar'), (v) => { ar = +v; fitBox(); });
  const render = () => {
    const sw = rot % 180 ? img.naturalHeight : img.naturalWidth, sh = rot % 180 ? img.naturalWidth : img.naturalHeight;
    src = document.createElement('canvas'); src.width = sw; src.height = sh;
    const x = src.getContext('2d'); x.translate(sw / 2, sh / 2); x.rotate(rot * Math.PI / 180); x.scale(fx, fy);
    x.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    const cv = $('#cv'), s = Math.min(1, 1400 / Math.max(sw, sh));
    cv.width = Math.round(sw * s); cv.height = Math.round(sh * s);
    cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
    fitBox();
  };
  const fitBox = () => {
    if (!src) return;
    if (!ar) box = { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
    else {
      const r = ar * src.height / src.width; // w/h dalam koordinat normal
      let w = 0.9, h = w / r; if (h > 0.9) { h = 0.9; w = h * r; }
      box = { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
    }
    drawBox();
  };
  const drawBox = () => {
    Object.assign($('#cb').style, { left: box.x * 100 + '%', top: box.y * 100 + '%', width: box.w * 100 + '%', height: box.h * 100 + '%' });
    $('#dim').textContent = `Hasil: ${Math.round(box.w * src.width)} × ${Math.round(box.h * src.height)} px`;
  };
  // seret & ubah ukuran
  let drag = null;
  const stg = () => $('#stg').getBoundingClientRect();
  $('#cb').addEventListener('pointerdown', (e) => { e.preventDefault(); $('#cb').setPointerCapture(e.pointerId); drag = { mode: e.target.tagName === 'I' ? 'size' : 'move', sx: e.clientX, sy: e.clientY, b: { ...box } }; });
  $('#cb').addEventListener('pointermove', (e) => {
    if (!drag) return;
    const r = stg(), dx = (e.clientX - drag.sx) / r.width, dy = (e.clientY - drag.sy) / r.height, b = drag.b;
    if (drag.mode === 'move') { box.x = Math.min(1 - b.w, Math.max(0, b.x + dx)); box.y = Math.min(1 - b.h, Math.max(0, b.y + dy)); }
    else {
      let w = Math.max(0.05, Math.min(1 - b.x, b.w + dx)), h = Math.max(0.05, Math.min(1 - b.y, b.h + dy));
      if (ar) { const k = ar * src.height / src.width; h = w / k; if (b.y + h > 1) { h = 1 - b.y; w = h * k; } }
      box.w = w; box.h = h;
    }
    drawBox();
  });
  const end = () => (drag = null);
  $('#cb').addEventListener('pointerup', end); $('#cb').addEventListener('pointercancel', end);
  $('#rl').onclick = () => { rot = (rot + 270) % 360; render(); };
  $('#rr').onclick = () => { rot = (rot + 90) % 360; render(); };
  $('#fh').onclick = () => { fx *= -1; render(); };
  $('#fv').onclick = () => { fy *= -1; render(); };
  bindDrop(async ([f]) => { img = await loadImage(f); name = baseName(f.name); rot = 0; fx = fy = 1; $('#ed').classList.remove('hidden'); $('#drop').classList.add('hidden'); render(); });
  $('#go').onclick = async () => {
    const c = document.createElement('canvas'), fmt = $('#fmt').value;
    c.width = Math.round(box.w * src.width); c.height = Math.round(box.h * src.height);
    const x = c.getContext('2d'); if (fmt === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
    x.drawImage(src, Math.round(box.x * src.width), Math.round(box.y * src.height), c.width, c.height, 0, 0, c.width, c.height);
    const blob = await canvasToBlob(c, fmt, 0.93);
    saveBlob(blob, `${name}_potong.${fmt.split('/')[1].replace('jpeg', 'jpg')}`).catch((e) => toast(e.message));
  };
}

/* =========================================================
 * 14. Watermark gambar
 * ========================================================= */
function toolWatermark() {
  openSheet(`${head('Watermark gambar')}
    ${dropZone('image/*', true, 'Pilih foto (bisa banyak)')}
    <label class="lbl">Teks watermark</label><input class="input" id="wt" value="© ${esc((Auth.user && Auth.user.name) || 'Tveis')}" maxlength="80">
    <div class="row">
      <div><label class="lbl">Posisi</label><select class="input" id="wp"><option value="br">Kanan bawah</option><option value="bl">Kiri bawah</option><option value="tr">Kanan atas</option><option value="tl">Kiri atas</option><option value="c">Tengah</option><option value="tile">Ulang menyilang</option></select></div>
      <div><label class="lbl">Warna</label><input type="color" id="wc" value="#ffffff" class="input" style="height:48px;padding:6px"></div>
    </div>
    ${rangeRow('ws', 'Ukuran', 2, 12, 0.5, 4, '%')}
    ${rangeRow('wo', 'Transparansi', 10, 100, 5, 70, '%')}
    <label class="check"><input type="checkbox" id="wsh" checked> Bayangan supaya terbaca</label>
    <div id="pv"></div><div class="files" id="out"></div>`);
  let files = [];
  const draw = async (f) => {
    const img = await loadImage(f), c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const t = $('#wt').value, pos = $('#wp').value, fs = Math.max(12, Math.round(Math.min(c.width, c.height) * $('#ws').value / 100));
    x.font = `800 ${fs}px system-ui, sans-serif`; x.fillStyle = $('#wc').value; x.globalAlpha = $('#wo').value / 100;
    if ($('#wsh').checked) { x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = fs * 0.25; x.shadowOffsetY = fs * 0.06; }
    const m = fs * 0.8, tw = x.measureText(t).width;
    if (pos === 'tile') {
      x.save(); x.translate(c.width / 2, c.height / 2); x.rotate(-Math.PI / 6);
      const D = Math.hypot(c.width, c.height);
      for (let yy = -D / 2; yy < D / 2; yy += fs * 4) for (let xx = -D / 2; xx < D / 2; xx += tw + fs * 3) x.fillText(t, xx, yy);
      x.restore();
    } else {
      x.textBaseline = pos[0] === 't' ? 'top' : pos === 'c' ? 'middle' : 'alphabetic';
      const px = pos === 'c' ? (c.width - tw) / 2 : pos[1] === 'l' ? m : c.width - tw - m;
      const py = pos === 'c' ? c.height / 2 : pos[0] === 't' ? m : c.height - m;
      x.fillText(t, px, py);
    }
    URL.revokeObjectURL(img.src);
    return c;
  };
  const preview = async () => { if (!files.length) return; const c = await draw(files[0]); $('#pv').innerHTML = `<div class="stage"><img src="${c.toDataURL('image/jpeg', 0.8)}"></div><button class="btn primary block" id="go">${I.drop} Terapkan ke ${files.length} foto</button>`; $('#go').onclick = run; };
  const run = async () => {
    const outs = []; $('#out').innerHTML = '<div class="progress" id="prog"><div></div></div>';
    for (let i = 0; i < files.length; i++) {
      const c = await draw(files[i]); const type = files[i].type === 'image/png' ? 'image/png' : 'image/jpeg';
      outs.push({ name: baseName(files[i].name) + '_wm.' + (type === 'image/png' ? 'png' : 'jpg'), blob: await canvasToBlob(c, type, 0.92), before: files[i].size });
      setProg((i + 1) / files.length);
    }
    $('#out').innerHTML = outs.map((o, i) => resultRow(o.name, o.before, o.blob, i)).join('') + (outs.length > 1 ? `<button class="btn primary block" id="saveAll">${I.download} Simpan semua</button>` : '');
    bindSaves(outs);
  };
  ['wt', 'wp', 'wc', 'ws', 'wo', 'wsh'].forEach((id) => $('#' + id).addEventListener('change', preview));
  bindDrop((fs) => { files = fs; preview(); });
}

/* =========================================================
 * 15. Kolase foto
 * ========================================================= */
function toolCollage() {
  openSheet(`${head('Kolase foto')}
    ${dropZone('image/*', true, 'Pilih 2–12 foto')}
    <div class="row">
      <div><label class="lbl">Tata letak</label><select class="input" id="lay"><option value="auto">Kotak otomatis</option><option value="2">2 kolom</option><option value="3">3 kolom</option><option value="v">Strip vertikal</option><option value="h">Strip horizontal</option></select></div>
      <div><label class="lbl">Latar</label><input type="color" id="bg" value="#ffffff" class="input" style="height:48px;padding:6px"></div>
    </div>
    ${rangeRow('gap', 'Jarak', 0, 40, 2, 12, ' px')}
    <label class="check"><input type="checkbox" id="rd" checked> Sudut membulat</label>
    <div id="out"></div>`);
  let imgs = [];
  const build = async () => {
    if (imgs.length < 2) { $('#out').innerHTML = '<div class="note warn">Pilih minimal 2 foto.</div>'; return; }
    const lay = $('#lay').value, gap = +$('#gap').value * 2, bg = $('#bg').value, rad = $('#rd').checked ? gap * 0.8 + 8 : 0, W = 2048;
    const c = document.createElement('canvas'), x = c.getContext('2d');
    const rr = (px, py, w, h) => { x.beginPath(); x.roundRect ? x.roundRect(px, py, w, h, rad) : x.rect(px, py, w, h); };
    const cover = (im, px, py, w, h) => { const s = Math.max(w / im.naturalWidth, h / im.naturalHeight), sw = w / s, sh = h / s; x.save(); rr(px, py, w, h); x.clip(); x.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, px, py, w, h); x.restore(); };
    if (lay === 'v' || lay === 'h') {
      const vert = lay === 'v', S = vert ? W : 1200;
      const sizes = imgs.map((im) => vert ? [S, S * im.naturalHeight / im.naturalWidth] : [S * im.naturalWidth / im.naturalHeight, S]);
      c.width = vert ? S + gap * 2 : sizes.reduce((a, s) => a + s[0], 0) + gap * (imgs.length + 1);
      c.height = vert ? sizes.reduce((a, s) => a + s[1], 0) + gap * (imgs.length + 1) : S + gap * 2;
      x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
      let p = gap; imgs.forEach((im, i) => { const [w, h] = sizes[i]; vert ? cover(im, gap, p, w, h) : cover(im, p, gap, w, h); p += (vert ? h : w) + gap; });
    } else {
      const n = imgs.length, cols = lay === 'auto' ? Math.ceil(Math.sqrt(n)) : +lay, rows = Math.ceil(n / cols);
      const cell = (W - gap * (cols + 1)) / cols;
      c.width = W; c.height = Math.round(rows * cell + gap * (rows + 1));
      x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
      imgs.forEach((im, i) => {
        const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols;
        const off = (cols - inRow) * (cell + gap) / 2;
        cover(im, off + gap + (i % cols) * (cell + gap), gap + r * (cell + gap), cell, cell);
      });
    }
    const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
    $('#out').innerHTML = `<div class="stage"><img src="${URL.createObjectURL(blob)}"></div><div class="files">${resultRow('kolase_' + Date.now() + '.jpg', 0, blob, 0)}</div>`;
    bindSaves([{ name: 'kolase_' + Date.now() + '.jpg', blob }]);
  };
  ['lay', 'bg', 'gap', 'rd'].forEach((id) => $('#' + id).addEventListener('change', build));
  bindDrop(async (fs) => { imgs = []; for (const f of fs.slice(0, 12)) { try { imgs.push(await loadImage(f)); } catch {} } build(); });
}

/* =========================================================
 * 16. Ambil palet warna
 * ========================================================= */
function toolPalette() {
  openSheet(`${head('Palet warna dari gambar')}
    ${dropZone('image/*', false, 'Pilih gambar')}
    <div id="out"></div>`);
  bindDrop(async ([f]) => {
    const img = await loadImage(f), c = document.createElement('canvas'), s = Math.min(1, 120 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data, px = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]);
    // k-means sederhana
    const K = 8; let cen = Array.from({ length: K }, (_, k) => px[Math.floor((k + 0.5) * px.length / K)] || [0, 0, 0]);
    let asg = new Array(px.length).fill(0);
    for (let it = 0; it < 12; it++) {
      const sum = cen.map(() => [0, 0, 0, 0]);
      px.forEach((p, i) => { let b = 0, bd = 1e9; cen.forEach((q, k) => { const dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (dd < bd) { bd = dd; b = k; } }); asg[i] = b; const S = sum[b]; S[0] += p[0]; S[1] += p[1]; S[2] += p[2]; S[3]++; });
      cen = sum.map((S, k) => (S[3] ? [S[0] / S[3], S[1] / S[3], S[2] / S[3]] : cen[k]));
      cen.cnt = sum.map((S) => S[3]);
    }
    const hex = (p) => '#' + p.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
    const list = cen.map((p, k) => ({ hex: hex(p), n: cen.cnt[k], p })).filter((o) => o.n > 0).sort((a, b) => b.n - a.n)
      .filter((o, i, arr) => arr.findIndex((q) => Math.abs(q.p[0] - o.p[0]) + Math.abs(q.p[1] - o.p[1]) + Math.abs(q.p[2] - o.p[2]) < 30) === i);
    const tot0 = list.reduce((a, o) => a + o.n, 0); list.splice(0, list.length, ...list.filter((o) => o.n / tot0 >= 0.01)); const tot = list.reduce((a, o) => a + o.n, 0);
    $('#out').innerHTML = `<div class="stage"><img src="${img.src}" style="max-height:220px;margin:0 auto"></div>
      <div class="swatches">${list.map((o) => `<div class="swatch" data-c="${o.hex}"><div style="background:${o.hex}"></div><small>${o.hex} · ${Math.round(o.n / tot * 100)}%</small></div>`).join('')}</div>
      <div class="row" style="margin-top:12px"><button class="btn" id="cpAll">${I.copy} Salin semua</button><button class="btn primary" id="svP">${I.download} Simpan palet</button></div>
      <div class="note">Ketuk warna untuk menyalin kodenya.</div>`;
    $$('#out [data-c]').forEach((el) => (el.onclick = () => copyText(el.dataset.c)));
    $('#cpAll').onclick = () => copyText(list.map((o) => o.hex).join(', '));
    $('#svP').onclick = async () => {
      const o = document.createElement('canvas'); o.width = 200 * list.length; o.height = 260; const g = o.getContext('2d');
      list.forEach((l, i) => { g.fillStyle = l.hex; g.fillRect(i * 200, 0, 200, 200); g.fillStyle = '#fff'; g.fillRect(i * 200, 200, 200, 60); g.fillStyle = '#111'; g.font = '600 26px monospace'; g.fillText(l.hex, i * 200 + 30, 240); });
      saveBlob(await canvasToBlob(o, 'image/png'), 'palet_' + baseName(f.name) + '.png');
    };
  });
}

/* =========================================================
 * 17. Potong video
 * ========================================================= */
function toolVideoTrim() {
  openSheet(`${head('Potong video')}
    ${dropZone('video/*', false, 'Pilih video')}
    <div id="ed" class="hidden">
      <video id="vp" controls playsinline style="width:100%;max-height:46vh;border-radius:14px;background:#000;margin-top:12px"></video>
      <div class="trim">
        <div><label class="lbl">Mulai (mm:dd)</label><div class="input-wrap"><input class="input mono" id="ts" value="0:00.0"><button class="inline-btn" id="tsN">Sekarang</button></div></div>
        <div><label class="lbl">Selesai</label><div class="input-wrap"><input class="input mono" id="te"><button class="inline-btn" id="teN">Sekarang</button></div></div>
      </div>
      <div class="note" id="tlen"></div>
      <label class="check"><input type="checkbox" id="mute"> Hapus suara</label>
      <button class="btn primary block" id="go">${I.cut} Potong video</button>
      <div id="out"></div>
    </div>`);
  let file, ctrl;
  const vp = $('#vp');
  const upd = () => { const a = parseTime($('#ts').value), b = parseTime($('#te').value); $('#tlen').textContent = b > a ? `Durasi hasil: ${fmtTime(b - a)} · diproses secepat diputar` : 'Waktu selesai harus setelah waktu mulai'; };
  $('#tsN').onclick = () => { $('#ts').value = fmtTime(vp.currentTime); upd(); };
  $('#teN').onclick = () => { $('#te').value = fmtTime(vp.currentTime); upd(); };
  ['ts', 'te'].forEach((id) => $('#' + id).addEventListener('input', upd));
  openSheet._close = () => ctrl && ctrl.abort();
  bindDrop(([f]) => {
    file = f; vp.src = URL.createObjectURL(f); $('#ed').classList.remove('hidden'); $('#drop').classList.add('hidden');
    vp.onloadedmetadata = () => { $('#te').value = fmtTime(vp.duration); upd(); };
  });
  $('#go').onclick = async () => {
    const a = parseTime($('#ts').value), b = parseTime($('#te').value);
    if (!(b > a)) return toast('Atur waktu mulai & selesai');
    vp.pause(); ctrl = new AbortController();
    $('#out').innerHTML = `<div class="progress" id="prog"><div></div></div><div class="note" id="st">Menyiapkan…</div><button class="btn block" id="cancel">Batal</button>`;
    $('#cancel').onclick = () => ctrl.abort();
    try {
      const r = await transcodeVideo(file, { height: 0, start: a, end: b, mute: $('#mute').checked }, (p) => { setProg(p); $('#st').textContent = `Memproses ${Math.round(p * 100)}%`; }, ctrl.signal);
      const blob = r.blob;
      const name = baseName(file.name) + `_potong.${r.ext}`;
      $('#out').innerHTML = `<video src="${URL.createObjectURL(blob)}" controls playsinline style="width:100%;max-height:40vh;border-radius:14px;background:#000;margin-top:12px"></video><div class="files">${resultRow(name, file.size, blob, 0)}</div>`;
      bindSaves([{ name, blob }]);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  };
}

/* =========================================================
 * 18. Potong audio / nada dering
 * ========================================================= */
function toolAudioTrim() {
  openSheet(`${head('Potong audio')}
    ${dropZone('audio/*,video/*', false, 'Pilih lagu, rekaman, atau video')}
    <div id="ed" class="hidden">
      <audio id="ap" controls style="width:100%;margin-top:12px"></audio>
      <div class="trim">
        <div><label class="lbl">Mulai</label><div class="input-wrap"><input class="input mono" id="ts" value="0:00.0"><button class="inline-btn" id="tsN">Sekarang</button></div></div>
        <div><label class="lbl">Selesai</label><div class="input-wrap"><input class="input mono" id="te"><button class="inline-btn" id="teN">Sekarang</button></div></div>
      </div>
      <div class="note" id="tlen"></div>
      <div class="row"><label class="check"><input type="checkbox" id="fi" checked> Fade in</label><label class="check"><input type="checkbox" id="fo" checked> Fade out</label></div>
      <label class="lbl">Bitrate</label>
      <div class="seg" id="kb"><button data-v="128">128 kbps</button><button data-v="192" class="on">192 kbps</button><button data-v="320">320 kbps</button></div>
      <button class="btn primary block" id="go">${I.cut} Potong ke MP3</button>
      <div class="progress" id="prog"><div></div></div>
      <div class="files" id="out"></div>
    </div>`);
  let file, buf;
  const ap = $('#ap'), getKb = segment($('#kb'));
  const upd = () => { const a = parseTime($('#ts').value), b = parseTime($('#te').value); $('#tlen').textContent = b > a ? `Durasi hasil: ${fmtTime(b - a)}` : 'Waktu selesai harus setelah waktu mulai'; };
  $('#tsN').onclick = () => { $('#ts').value = fmtTime(ap.currentTime); upd(); };
  $('#teN').onclick = () => { $('#te').value = fmtTime(ap.currentTime); upd(); };
  ['ts', 'te'].forEach((id) => $('#' + id).addEventListener('input', upd));
  bindDrop(([f]) => {
    file = f; buf = null; ap.src = URL.createObjectURL(f); $('#ed').classList.remove('hidden'); $('#drop').classList.add('hidden');
    ap.onloadedmetadata = () => { $('#te').value = fmtTime(ap.duration); upd(); };
  });
  $('#go').onclick = async () => {
    const a = parseTime($('#ts').value), b = parseTime($('#te').value);
    if (!(b > a)) return toast('Atur waktu mulai & selesai');
    const btn = $('#go'); busy(btn, true, 'Memotong…'); setProg(0.02);
    try {
      buf = buf || await decodeAudioFile(file);
      const len = b - a, blob = await encodeMp3(buf, { kbps: +getKb(), start: a, end: b, fadeIn: $('#fi').checked ? Math.min(1.5, len / 4) : 0, fadeOut: $('#fo').checked ? Math.min(2, len / 4) : 0 });
      const name = baseName(file.name) + '_potong.mp3';
      $('#out').innerHTML = `<audio controls src="${URL.createObjectURL(blob)}" style="width:100%"></audio>${resultRow(name, 0, blob, 0)}`;
      bindSaves([{ name, blob }]);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(/decode/i.test(e.message) || e.name === 'EncodingError' ? 'Format audio di file ini tidak didukung perangkat.' : e.message)}</div>`; }
    busy(btn, false);
  };
}

/* =========================================================
 * 19. PDF ke gambar
 * ========================================================= */
function toolPdfToImg() {
  openSheet(`${head('PDF ke gambar')}
    ${dropZone('application/pdf', false, 'Pilih file PDF')}
    <div class="row">
      <div><label class="lbl">Kualitas</label><select class="input" id="sc"><option value="1.4">Sedang (100 dpi)</option><option value="2.1" selected>Tinggi (150 dpi)</option><option value="4.2">Cetak (300 dpi)</option></select></div>
      <div><label class="lbl">Format</label><select class="input" id="fmt"><option value="image/jpeg">JPG</option><option value="image/png">PNG</option></select></div>
    </div>
    <div class="progress" id="prog"><div></div></div>
    <div class="files" id="out"></div>`);
  bindDrop(async ([f]) => {
    $('#out').innerHTML = ''; setProg(0.02);
    try {
      await loadLib('pdfjs');
      const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
      const sc = +$('#sc').value, fmt = $('#fmt').value, outs = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i), vp = page.getViewport({ scale: sc });
        const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: x, viewport: vp }).promise; page.cleanup();
        outs.push({ name: `${baseName(f.name)}_hal${i}.${fmt === 'image/png' ? 'png' : 'jpg'}`, blob: await canvasToBlob(c, fmt, 0.9) });
        setProg(i / pdf.numPages);
      }
      $('#out').innerHTML = outs.map((o, i) => resultRow(o.name, 0, o.blob, i)).join('') + (outs.length > 1 ? `<button class="btn primary block" id="saveAll">${I.download} Simpan semua (${outs.length})</button>` : '');
      bindSaves(outs);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(/password/i.test(e.message) ? 'PDF terkunci kata sandi' : e.message)}</div>`; }
  });
}

/* =========================================================
 * 20. Pisah / atur halaman PDF
 * ========================================================= */
function toolPdfPages(mode) {
  openSheet(`${head(mode === 'split' ? 'Pisah PDF' : 'Atur halaman PDF')}
    ${dropZone('application/pdf', false, 'Pilih file PDF')}
    <div id="ed" class="hidden">
      <div class="note">Ketuk halaman untuk memilih. ${mode === 'split' ? 'Atau tulis rentang, mis. <b>1-3, 5</b>.' : 'Putar atau hapus halaman yang dipilih.'}</div>
      <div class="row" style="margin-top:10px"><input class="input mono" id="rg" placeholder="contoh: 1-3, 5"><button class="btn sm" id="all" style="flex:none">Pilih semua</button></div>
      <div class="thumbs" id="th"></div>
      ${mode === 'split'
        ? `<div class="row" style="margin-top:12px"><button class="btn primary" id="ex">${I.split} Ambil terpilih</button><button class="btn" id="each">${I.layers} Pisah tiap halaman</button></div>`
        : `<div class="row" style="margin-top:12px"><button class="btn" id="rl">${I.rotate} Putar kiri</button><button class="btn" id="rr">${I.rotate} Putar kanan</button><button class="btn danger" id="del">${I.trash} Hapus</button></div>
           <button class="btn primary block" id="sv">${I.download} Simpan PDF</button>`}
      <div class="progress" id="prog"><div></div></div>
      <div class="files" id="out"></div>
    </div>`);
  let file, bytes, pages = [], sel = new Set(), name;
  const drawSel = () => { $$('#th .pg').forEach((el) => el.classList.toggle('on', sel.has(+el.dataset.i))); $('#rg').value = toRange([...sel].sort((a, b) => a - b).map((i) => pages[i].n)); };
  const toRange = (arr) => { const o = []; for (let i = 0; i < arr.length; i++) { let j = i; while (arr[j + 1] === arr[j] + 1) j++; o.push(j > i ? `${arr[i]}-${arr[j]}` : `${arr[i]}`); i = j; } return o.join(', '); };
  const drawThumbs = () => {
    $('#th').innerHTML = pages.map((p, i) => `<div class="pg" data-i="${i}"><img src="${p.thumb}" style="transform:rotate(${p.rot}deg)"><span>${p.n}</span></div>`).join('');
    $$('#th .pg').forEach((el) => (el.onclick = () => { const i = +el.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); drawSel(); }));
    drawSel();
  };
  $('#rg').addEventListener('change', () => {
    sel = new Set();
    $('#rg').value.split(',').forEach((part) => { const [a, b] = part.split('-').map((x) => parseInt(x, 10)); if (!a) return; for (let k = a; k <= (b || a); k++) { const i = pages.findIndex((p) => p.n === k); if (i >= 0) sel.add(i); } });
    drawSel();
  });
  $('#all').onclick = () => { sel = sel.size === pages.length ? new Set() : new Set(pages.map((_, i) => i)); drawSel(); };
  bindDrop(async ([f]) => {
    file = f; name = baseName(f.name); $('#drop').classList.add('hidden'); $('#ed').classList.remove('hidden'); setProg(0.02);
    try {
      bytes = new Uint8Array(await f.arrayBuffer());
      await loadLib('pdfjs');
      const pdf = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
      pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const pg = await pdf.getPage(i), vp = pg.getViewport({ scale: 0.3 });
        const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
        await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; pg.cleanup();
        pages.push({ n: i, idx: i - 1, rot: 0, thumb: c.toDataURL('image/jpeg', 0.6) });
        setProg(i / pdf.numPages);
      }
      drawThumbs();
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(/password/i.test(e.message) ? 'PDF terkunci kata sandi' : e.message)}</div>`; }
  });
  const build = async (list) => {
    await loadLib('pdflib');
    const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
    const out = await PDFLib.PDFDocument.create();
    const copied = await out.copyPages(src, list.map((p) => p.idx));
    copied.forEach((pg, k) => { if (list[k].rot) pg.setRotation(PDFLib.degrees((pg.getRotation().angle + list[k].rot + 360) % 360)); out.addPage(pg); });
    return new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' });
  };
  const show = (outs) => { $('#out').innerHTML = outs.map((o, i) => resultRow(o.name, 0, o.blob, i)).join('') + (outs.length > 1 ? `<button class="btn primary block" id="saveAll">${I.download} Simpan semua (${outs.length})</button>` : ''); bindSaves(outs); };
  if (mode === 'split') {
    $('#ex').onclick = async () => { if (!sel.size) return toast('Pilih halaman dulu'); const list = [...sel].sort((a, b) => a - b).map((i) => pages[i]); show([{ name: `${name}_hal_${$('#rg').value.replace(/\s/g, '')}.pdf`, blob: await build(list) }]); };
    $('#each').onclick = async () => { const outs = []; for (let i = 0; i < pages.length; i++) { outs.push({ name: `${name}_hal${pages[i].n}.pdf`, blob: await build([pages[i]]) }); setProg((i + 1) / pages.length); } show(outs); };
  } else {
    const rot = (d) => { if (!sel.size) return toast('Pilih halaman dulu'); sel.forEach((i) => (pages[i].rot = (pages[i].rot + d + 360) % 360)); drawThumbs(); };
    $('#rl').onclick = () => rot(-90); $('#rr').onclick = () => rot(90);
    $('#del').onclick = () => { if (!sel.size) return toast('Pilih halaman dulu'); if (sel.size === pages.length) return toast('Minimal sisakan satu halaman'); pages = pages.filter((_, i) => !sel.has(i)); sel = new Set(); drawThumbs(); };
    $('#sv').onclick = async () => show([{ name: `${name}_diatur.pdf`, blob: await build(pages) }]);
  }
}

/* =========================================================
 * 21. Pindai QR dari gambar
 * ========================================================= */
function toolQrScan() {
  openSheet(`${head('Pindai QR code')}
    ${dropZone('image/*', false, 'Pilih foto / screenshot QR')}
    <div id="out"></div>`);
  bindDrop(async ([f]) => {
    $('#out').innerHTML = '<div class="skeleton" style="height:80px"></div>';
    try {
      const img = await loadImage(f);
      let text = null;
      if ('BarcodeDetector' in window) { try { const r = await new BarcodeDetector({ formats: ['qr_code'] }).detect(img); if (r[0]) text = r[0].rawValue; } catch {} }
      if (text == null) {
        await loadLib('jsqr');
        for (const max of [1200, 800, 2000]) {
          const c = document.createElement('canvas'), s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
          c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
          const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
          const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
          if (r) { text = r.data; break; }
        }
      }
      if (text == null) throw new Error('QR code tidak terbaca. Pastikan QR jelas, tidak terpotong, dan cukup besar.');
      const isUrl = /^https?:\/\//i.test(text);
      $('#out').innerHTML = `<div class="card" style="margin-top:12px"><div class="card-h">${I.okc}<b>Isi QR</b></div><div class="pw-out" style="font-size:15px">${esc(text)}</div>
        <div class="row" style="margin-top:10px"><button class="btn" id="cp">${I.copy} Salin</button>${isUrl ? `<button class="btn primary" id="op">${I.ext} Buka</button>` : ''}</div>
        ${isUrl ? '<div class="note warn">Periksa alamatnya sebelum membuka link dari QR yang tidak kamu kenal.</div>' : ''}</div>`;
      $('#cp').onclick = () => copyText(text);
      if (isUrl) $('#op').onclick = () => openExternal(text);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  });
}

/* =========================================================
 * 22. Pembuat password
 * ========================================================= */
function toolPassword() {
  openSheet(`${head('Pembuat password')}
    ${rangeRow('ln', 'Panjang', 6, 64, 1, 16)}
    <label class="check"><input type="checkbox" id="up" checked> Huruf besar (A–Z)</label>
    <label class="check"><input type="checkbox" id="lo" checked> Huruf kecil (a–z)</label>
    <label class="check"><input type="checkbox" id="nu" checked> Angka (0–9)</label>
    <label class="check"><input type="checkbox" id="sy" checked> Simbol (!@#…)</label>
    <label class="check"><input type="checkbox" id="am"> Hindari karakter mirip (l, 1, O, 0)</label>
    <div class="pw-out" id="pw"></div>
    <div class="strength"><div id="st"></div></div><div class="note" id="stt"></div>
    <div class="row" style="margin-top:12px"><button class="btn" id="re">${I.refresh} Buat lagi</button><button class="btn primary" id="cp">${I.copy} Salin</button></div>
    <div class="note">Dibuat acak di perangkatmu dengan crypto.getRandomValues, tidak dikirim ke mana pun.</div>`);
  const gen = () => {
    let sets = [];
    if ($('#up').checked) sets.push('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    if ($('#lo').checked) sets.push('abcdefghijklmnopqrstuvwxyz');
    if ($('#nu').checked) sets.push('0123456789');
    if ($('#sy').checked) sets.push('!@#$%^&*()-_=+[]{};:,.?/');
    if (!sets.length) { $('#lo').checked = true; sets = ['abcdefghijklmnopqrstuvwxyz']; }
    if ($('#am').checked) sets = sets.map((s) => s.replace(/[lI1O0o]/g, ''));
    const all = sets.join(''), n = +$('#ln').value, rnd = new Uint32Array(n + sets.length);
    crypto.getRandomValues(rnd);
    const ch = sets.map((s, i) => s[rnd[n + i] % s.length]);
    for (let i = ch.length; i < n; i++) ch.push(all[rnd[i] % all.length]);
    for (let i = ch.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [ch[i], ch[j]] = [ch[j], ch[i]]; }
    const pw = ch.slice(0, n).join(''), bits = Math.round(n * Math.log2(all.length));
    $('#pw').textContent = pw;
    const lv = bits < 45 ? ['Lemah', 25, 'var(--danger)'] : bits < 70 ? ['Cukup', 55, 'var(--warn)'] : bits < 100 ? ['Kuat', 80, 'var(--ok)'] : ['Sangat kuat', 100, 'var(--ok)'];
    Object.assign($('#st').style, { width: lv[1] + '%', background: lv[2] });
    $('#stt').textContent = `${lv[0]} · ±${bits} bit entropi`;
  };
  ['ln', 'up', 'lo', 'nu', 'sy', 'am'].forEach((id) => $('#' + id).addEventListener('input', gen));
  $('#re').onclick = gen; $('#cp').onclick = () => copyText($('#pw').textContent);
  gen();
}

/* =========================================================
 * 23. Alat teks
 * ========================================================= */
function toolText() {
  openSheet(`${head('Alat teks')}
    <textarea class="input" id="tx" rows="7" placeholder="Tempel atau ketik teks di sini…"></textarea>
    <div class="tiles" id="ts" style="margin-top:10px"></div>
    <label class="lbl">Ubah teks</label>
    <div class="filter-chips" style="flex-wrap:wrap">
      <button data-tx="up">HURUF BESAR</button><button data-tx="lo">huruf kecil</button><button data-tx="ti">Judul Tiap Kata</button><button data-tx="se">Awal kalimat</button>
      <button data-tx="sp">Rapikan spasi</button><button data-tx="nl">Hapus baris kosong</button><button data-tx="so">Urutkan baris</button><button data-tx="un">Hapus baris ganda</button>
      <button data-tx="rv">Balik teks</button><button data-tx="sl">jadi-slug</button>
    </div>
    <div class="row" style="margin-top:12px"><button class="btn" id="pa">${I.clip} Tempel</button><button class="btn" id="cl">${I.trash} Kosongkan</button><button class="btn primary" id="cp">${I.copy} Salin</button></div>`);
  const tx = $('#tx');
  const stats = () => {
    const t = tx.value, words = (t.match(/\S+/g) || []).length;
    const st = [['Karakter', t.length], ['Tanpa spasi', t.replace(/\s/g, '').length], ['Kata', words], ['Kalimat', (t.match(/[^.!?\n]+[.!?]+/g) || []).length || (t.trim() ? 1 : 0)], ['Baris', t ? t.split('\n').length : 0], ['Waktu baca', Math.max(t.trim() ? 1 : 0, Math.round(words / 200)) + ' mnt']];
    $('#ts').innerHTML = st.map(([l, v]) => `<div class="tile" style="padding:10px 12px"><small>${l}</small><b style="font-size:20px">${typeof v === 'number' ? v.toLocaleString('id-ID') : v}</b></div>`).join('');
  };
  const T = {
    up: (t) => t.toUpperCase(), lo: (t) => t.toLowerCase(),
    ti: (t) => t.toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()),
    se: (t) => t.toLowerCase().replace(/(^\s*|[.!?]\s+)([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase()),
    sp: (t) => t.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim(),
    nl: (t) => t.split('\n').filter((l) => l.trim()).join('\n'),
    so: (t) => t.split('\n').sort((a, b) => a.localeCompare(b, 'id')).join('\n'),
    un: (t) => [...new Set(t.split('\n'))].join('\n'),
    rv: (t) => [...t].reverse().join(''),
    sl: (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  };
  $$('#sheetBody [data-tx]').forEach((b) => (b.onclick = () => { tx.value = T[b.dataset.tx](tx.value); stats(); }));
  tx.addEventListener('input', stats);
  $('#pa').onclick = async () => { tx.value += await readClipboard(); stats(); };
  $('#cl').onclick = () => { tx.value = ''; stats(); };
  $('#cp').onclick = () => copyText(tx.value);
  stats();
}

/* =========================================================
 * 24. Gambar <-> Base64
 * ========================================================= */
function toolBase64() {
  openSheet(`${head('Gambar ⇄ Base64')}
    <div class="seg" id="md"><button data-v="enc" class="on">Gambar → Base64</button><button data-v="dec">Base64 → Gambar</button></div>
    <div id="enc">${dropZone('image/*', false, 'Pilih gambar')}<div id="eo"></div></div>
    <div id="dec" class="hidden"><textarea class="input" id="bi" rows="6" placeholder="data:image/png;base64,..." style="margin-top:12px"></textarea><button class="btn primary block" id="dg">${I.image} Tampilkan gambar</button><div id="do"></div></div>`);
  segment($('#md'), (v) => { $('#enc').classList.toggle('hidden', v !== 'enc'); $('#dec').classList.toggle('hidden', v !== 'dec'); });
  bindDrop(([f]) => {
    const fr = new FileReader();
    fr.onload = () => {
      const d = String(fr.result);
      $('#eo').innerHTML = `<textarea class="input mono" rows="6" readonly style="margin-top:12px;font-size:12px">${esc(d.length > 200000 ? d.slice(0, 200000) + '…' : d)}</textarea>
        <div class="note">${fmtSize(d.length)} teks${d.length > 200000 ? ' · ditampilkan sebagian, tombol Salin menyalin semuanya' : ''}</div>
        <div class="row" style="margin-top:10px"><button class="btn primary" id="c1">${I.copy} Salin data URI</button><button class="btn" id="c2">${I.code} Salin tag &lt;img&gt;</button></div>`;
      $('#c1').onclick = () => copyText(d);
      $('#c2').onclick = () => copyText(`<img src="${d}" alt="">`);
    };
    fr.readAsDataURL(f);
  });
  $('#dg').onclick = async () => {
    let v = $('#bi').value.trim().replace(/\s/g, '');
    if (!v) return toast('Tempel Base64 dulu');
    if (!v.startsWith('data:')) v = 'data:image/png;base64,' + v;
    try {
      const blob = await (await fetch(v)).blob();
      const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
      $('#do').innerHTML = `<div class="stage"><img src="${URL.createObjectURL(blob)}" style="margin:0 auto"></div><button class="btn primary block" id="sv">${I.download} Simpan .${ext}</button>`;
      $('#sv').onclick = () => saveBlob(blob, 'base64_' + Date.now() + '.' + ext);
    } catch { $('#do').innerHTML = '<div class="err">Teks Base64 tidak valid</div>'; }
  };
}

/* =========================================================
 * Daftar alat + pencarian
 * ========================================================= */
const TOOL_CATS = [['edu', 'Pelajar & mahasiswa'], ['work', 'Kerja & dokumen'], ['biz', 'UMKM & usaha'], ['img', 'Gambar'], ['vid', 'Video & audio'], ['pdf', 'PDF'], ['safe', 'Keamanan & privasi'], ['calc', 'Hitung & keuangan'], ['daily', 'Sehari-hari'], ['music', 'Musik & sensor'], ['device', 'Perangkat & internet'], ['etc', 'Teks & lainnya']];
/* lv = akses bawaan (free | member | pro); admin bisa mengubahnya di Dashboard → Fitur */
const TOOLS = [
  { id: 'tuner', g: 'music', n: 'Tuner gitar & nada', d: 'Stem gitar, ukulele & bass pakai mic', i: 'music', c: '#d97706', nw: true, hot: true, k: 'tuner stem gitar ukulele bass nada chord', f: toolTuner },
  { id: 'dbmeter', g: 'music', n: 'Pengukur kebisingan', d: 'Ukur desibel suara sekitar', i: 'gauge', c: '#dc2626', nw: true, k: 'desibel db bising suara', f: toolDb },
  { id: 'metronome', g: 'music', n: 'Metronom', d: 'Ketukan tempo + tap tempo', i: 'timer', c: '#0f766e', nw: true, k: 'metronom tempo bpm musik', f: toolMetronome },
  { id: 'hearing', g: 'music', n: 'Tes pendengaran', d: 'Cek usia telingamu', i: 'wave', c: '#0284c7', nw: true, hot: true, k: 'pendengaran telinga frekuensi', f: toolHearing },
  { id: 'camcolor', g: 'img', n: 'Kamera deteksi warna', d: 'Arahkan kamera, tahu nama & kode warna', i: 'drop', c: '#db2777', nw: true, hot: true, k: 'warna kamera hex cat kain', f: toolCamColor },
  { id: 'pwstrength', g: 'safe', n: 'Cek kekuatan password', d: 'Berapa lama passwordmu bisa dibobol?', i: 'key', c: '#16a34a', nw: true, hot: true, k: 'password kuat lemah bobol', f: toolPwStrength },
  { id: 'torch', g: 'device', n: 'Senter & SOS', d: 'Senter, sinyal SOS & strobo', i: 'sun', c: '#ca8a04', nw: true, k: 'senter flash lampu sos darurat', f: toolTorch },
  { id: 'ruler', g: 'device', n: 'Penggaris layar', d: 'Ukur benda kecil langsung di layar HP', i: 'resize', c: '#475569', nw: true, k: 'penggaris ukur cm mm', f: toolRuler },
  { id: 'reaction', g: 'daily', n: 'Tes refleks', d: 'Seberapa cepat reaksimu? (ms)', i: 'sparkle', c: '#16a34a', nw: true, hot: true, k: 'refleks reaksi cepat game', f: toolReaction },
  { id: 'wheel', g: 'daily', n: 'Roda putar', d: 'Spin wheel untuk undian & giveaway', i: 'refresh', c: '#e11d48', nw: true, hot: true, k: 'roda putar spin wheel undian giveaway', f: toolWheel },
  { id: 'plat', g: 'daily', n: 'Cek plat nomor daerah', d: 'B, D, AB, L… asal kendaraan dari mana', i: 'hash', c: '#111827', nw: true, hot: true, k: 'plat nomor kendaraan daerah', f: toolPlat },
  { id: 'prompter', g: 'work', n: 'Teleprompter', d: 'Naskah berjalan untuk konten & live', i: 'text', c: '#7c3aed', nw: true, k: 'teleprompter naskah konten live', f: toolPrompter },
  { id: 'thr', g: 'work', n: 'Kalkulator THR', d: 'Hitung THR sesuai aturan Kemnaker', i: 'gift', c: '#059669', nw: true, k: 'thr lebaran gaji tunjangan', f: toolThr },
  { id: 'nabung', g: 'calc', n: 'Target nabung & dana darurat', d: 'Harus nabung berapa per hari/bulan?', i: 'chart', c: '#2563eb', nw: true, k: 'nabung tabungan dana darurat target', f: toolNabung },
  { id: 'breach', g: 'safe', n: 'Cek kebocoran data email', d: 'Apakah emailmu bocor di Tokopedia, Canva, dll?', i: 'shield', c: '#dc2626', nw: true, hot: true, k: 'bocor data breach email hack', f: toolBreach },
  { id: 'scamlink', g: 'safe', n: 'Cek link penipuan', d: 'Deteksi link phishing & APK undangan palsu', i: 'link', c: '#b91c1c', nw: true, hot: true, k: 'penipuan phishing apk undangan link aman', f: toolScamLink },
  { id: 'forensic', g: 'safe', n: 'Cek foto editan', d: 'Forensik bukti transfer/KTP palsu (ELA)', i: 'search', c: '#7c2d12', nw: true, hot: true, k: 'foto editan palsu bukti transfer forensik', f: toolForensic },
  { id: 'tempmail', g: 'safe', n: 'Email sementara', d: 'Email sekali pakai, anti spam', i: 'megaphone', c: '#0f766e', nw: true, hot: true, k: 'temp mail email sementara spam', f: toolTempMail },
  { id: 'vault', g: 'safe', n: 'Brankas enkripsi', d: 'Kunci teks & file dengan password AES-256', i: 'lock', c: '#1e293b', nw: true, k: 'enkripsi rahasia kunci file', f: toolVault },
  { id: 'stego', g: 'safe', n: 'Pesan rahasia di gambar', d: 'Sembunyikan teks di dalam foto', i: 'eyeOff', c: '#4c1d95', nw: true, hot: true, k: 'steganografi rahasia pesan tersembunyi', f: toolStego },
  { id: 'iplookup', g: 'safe', n: 'Lacak IP & domain', d: 'Lokasi, provider & ASN sebuah IP/situs', i: 'search', c: '#0e7490', nw: true, k: 'ip lacak lokasi domain dns', f: toolIpLookup },
  { id: 'operator', g: 'daily', n: 'Cek operator nomor HP', d: 'Telkomsel, Indosat, XL, Tri, Smartfren…', i: 'hash', c: '#e4002b', nw: true, k: 'operator nomor hp provider', f: toolOperator },
  { id: 'qibla', g: 'daily', n: 'Arah kiblat & kompas', d: 'Kompas live + arah Ka\'bah dari kotamu', i: 'gauge', c: '#047857', nw: true, hot: true, k: 'kiblat kompas arah sholat', f: toolQibla },
  { id: 'morse', g: 'daily', n: 'Kode Morse', d: 'Teks ⇄ morse + bunyi & kedip layar', i: 'wave', c: '#374151', nw: true, k: 'morse sos pramuka', f: toolMorse },
  { id: 'typing', g: 'edu', n: 'Tes kecepatan mengetik', d: 'Ukur kata/menit & akurasi', i: 'text', c: '#2563eb', nw: true, k: 'mengetik typing wpm', f: toolTyping },
  { id: 'sketch', g: 'img', n: 'Foto jadi sketsa / kartun', d: 'Efek pensil, kartun & komik', i: 'edit', c: '#9333ea', nw: true, hot: true, k: 'sketsa kartun komik efek', f: toolSketch },
  { id: 'qrpro', g: 'biz', n: 'QR estetik + logo', d: 'QR bergradasi, titik bulat & logo usaha', i: 'qr', c: '#6d28d9', nw: true, k: 'qr logo estetik desain', f: toolQrPro },
  { id: 'shorten', g: 'biz', n: 'Pemendek link', d: 'Link panjang jadi pendek + QR', i: 'link', c: '#0891b2', nw: true, k: 'shortlink pendek link bitly', f: toolShorten },
  { id: 'handwriting', g: 'edu', n: 'Teks jadi tulisan tangan', d: 'Ketikan jadi seperti tulisan di kertas', i: 'edit', c: '#1b2a8a', nw: true, k: 'tulisan tangan handwriting tugas', f: toolHandwriting },
  { id: 'translate', g: 'edu', n: 'Terjemahan cepat', d: 'Inggris, Arab, Jepang, Korea, Jawa, Sunda…', i: 'swap', c: '#0369a1', nw: true, k: 'translate terjemah bahasa', f: toolTranslate },
  { id: 'summary', g: 'edu', n: 'Ringkas teks', d: 'Ambil inti bacaan panjang + kata kunci', i: 'text', c: '#7e22ce', nw: true, k: 'ringkas rangkum summary', f: toolSummarize },
  { id: 'letter', g: 'work', n: 'Template surat', d: 'Izin sekolah/kerja, lamaran, resign, permohonan', i: 'file', c: '#9a3412', nw: true, k: 'surat izin lamaran resign', f: toolLetter },
  { id: 'cv', g: 'work', n: 'Buat CV (ATS)', d: 'CV rapi PDF yang lolos sistem rekrutmen', i: 'user', c: '#1d4ed8', nw: true, k: 'cv resume riwayat hidup lamaran', f: toolCv },
  { id: 'vcard', g: 'work', n: 'Kartu nama QR', d: 'Scan langsung simpan kontak', i: 'qr', c: '#0d9488', nw: true, k: 'kartu nama vcard kontak', f: toolVcard },
  { id: 'targetsize', g: 'img', n: 'Kompres ke ukuran pas (KB)', d: 'Pas di bawah 100/200/500 KB untuk upload', i: 'shrink', c: '#ea580c', nw: true, k: 'kompres kb cpns snbt upload maks', f: toolTargetSize },
  { id: 'inpaint', g: 'img', n: 'Hapus objek dari foto', d: 'Coret tulisan/noda/objek kecil lalu hilang', i: 'sparkle', c: '#be185d', nw: true, k: 'hapus objek watermark coretan', f: toolInpaint },
  { id: 'photoloc', g: 'img', n: 'Lokasi & info foto', d: 'Lihat GPS, kamera & waktu foto diambil', i: 'search', c: '#155e75', nw: true, k: 'exif lokasi gps foto', f: toolPhotoLocation },
  { id: 'screenrec', g: 'vid', n: 'Rekam layar', d: 'Rekam layar komputer + suara', i: 'video', c: '#b91c1c', nw: true, k: 'screen recorder rekam layar', f: toolScreenRec },
  { id: 'voicerec', g: 'vid', n: 'Rekam suara', d: 'Rekam kuliah/wawancara, simpan MP3', i: 'mic', c: '#0f766e', nw: true, k: 'rekam suara recorder audio', f: toolVoiceRec },
  { id: 'listrik', g: 'calc', n: 'Hitung tagihan listrik', d: 'Perkiraan kWh & tagihan PLN per bulan', i: 'gauge', c: '#facc15', nw: true, k: 'listrik pln token kwh', f: toolElectric },
  { id: 'bensin', g: 'calc', n: 'Biaya bensin perjalanan', d: 'Liter, biaya, tol & bagi per orang', i: 'gauge', c: '#dc2626', nw: true, k: 'bensin bbm mudik perjalanan', f: toolFuel },
  { id: 'split', g: 'calc', n: 'Patungan / split bill', d: 'Bagi tagihan + pajak & service adil', i: 'users', c: '#16a34a', nw: true, k: 'patungan split bill bayar bareng', f: toolSplitBill },
  { id: 'hijri', g: 'daily', n: 'Kalender Hijriah', d: 'Konversi Masehi ⇄ Hijriah', i: 'timer', c: '#065f46', nw: true, k: 'hijriah ramadan islam', f: toolHijri },
  { id: 'weton', g: 'daily', n: 'Weton & pasaran Jawa', d: 'Hari pasaran, neptu & kecocokan', i: 'star', c: '#92400e', nw: true, k: 'weton jawa neptu pasaran', f: toolWeton },
  { id: 'pwned', g: 'safe', n: 'Cek password bocor', d: 'Apakah passwordmu ada di data bocor?', i: 'shield', c: '#b91c1c', nw: true, k: 'password bocor keamanan hack', f: toolPwned },
  { id: 'level', g: 'device', n: 'Waterpass digital', d: 'Cek rata/miring pakai sensor HP', i: 'gauge', c: '#0284c7', nw: true, k: 'waterpass level miring rata', f: toolWaterpass },
  { id: 'ocr', g: 'edu', n: 'Foto ke teks (OCR)', d: 'Salin tulisan dari foto buku & catatan', i: 'scan', c: '#5b6cff', lv: 'member', nw: true, k: 'ocr scan tulisan catatan', f: toolOcr },
  { id: 'scan', g: 'edu', n: 'Scan dokumen', d: 'Foto tugas jadi PDF rapi & terang', i: 'file', c: '#0ea5a4', nw: true, k: 'scanner camscanner tugas pdf', f: toolScanDoc },
  { id: 'ipk', g: 'edu', n: 'Kalkulator IPK', d: 'Hitung IPS & IPK dari SKS dan nilai', i: 'chart', c: '#7b4dff', nw: true, k: 'gpa ips nilai kuliah', f: toolIpk },
  { id: 'cite', g: 'edu', n: 'Daftar pustaka', d: 'Sitasi APA, IEEE, Harvard, MLA', i: 'text', c: '#c2410c', nw: true, k: 'sitasi citation referensi skripsi', f: toolCitation },
  { id: 'pomo', g: 'edu', n: 'Timer belajar', d: 'Pomodoro fokus 25 menit + istirahat', i: 'timer', c: '#e0457b', nw: true, k: 'pomodoro fokus', f: toolPomodoro },
  { id: 'unit', g: 'edu', n: 'Konversi satuan', d: 'Panjang, berat, suhu, luas, data', i: 'swap', c: '#2a9df4', nw: true, k: 'satuan convert', f: toolUnits },
  { id: 'sign', g: 'edu', n: 'Tanda tangan digital', d: 'Buat TTD PNG transparan', i: 'edit', c: '#334155', nw: true, k: 'ttd signature', f: toolSignature },
  { id: 'pasfoto', g: 'edu', n: 'Pas foto', d: '2×3, 3×4, 4×6 siap cetak 4R/A4', i: 'user', c: '#d97706', nw: true, k: 'foto lamaran ktp ijazah', f: toolPasFoto },
  { id: 'date', g: 'edu', n: 'Hitung tanggal & umur', d: 'Umur, selisih hari, tambah tanggal', i: 'timer', c: '#14b88a', nw: true, k: 'umur tanggal hari', f: toolDates },
  { id: 'invoice', g: 'biz', n: 'Nota & invoice', d: 'Nota rapi PDF dengan terbilang', i: 'ticket', c: '#3478ff', nw: true, k: 'nota faktur invoice struk', f: toolInvoice },
  { id: 'kwitansi', g: 'biz', n: 'Kwitansi', d: 'Kwitansi PDF + terbilang otomatis', i: 'file', c: '#0f766e', nw: true, k: 'kwitansi bukti bayar', f: toolKwitansi },
  { id: 'hpp', g: 'biz', n: 'HPP & harga jual', d: 'Hitung modal, margin, titik impas', i: 'chart', c: '#16a34a', nw: true, k: 'hpp modal margin untung', f: toolHpp },
  { id: 'diskon', g: 'biz', n: 'Diskon, PPN & persen', d: 'Diskon bertingkat & pajak', i: 'hash', c: '#ea580c', nw: true, k: 'diskon ppn pajak persen', f: toolDiscount },
  { id: 'wa', g: 'biz', n: 'Link & QR WhatsApp', d: 'wa.me + pesan otomatis + QR', i: 'link', c: '#16a34a', nw: true, k: 'whatsapp wa link order', f: toolWaLink },
  { id: 'terbilang', g: 'biz', n: 'Angka ke terbilang', d: '1.250.000 → satu juta dua ratus…', i: 'text', c: '#6b7280', nw: true, k: 'terbilang angka', f: toolTerbilang },
  { id: 'barcode', g: 'biz', n: 'Barcode produk', d: 'Label Code 128 untuk stok & kasir', i: 'hash', c: '#111827', nw: true, k: 'barcode sku label stok', f: toolBarcode },
  { id: 'removebg', g: 'img', n: 'Hapus latar foto', d: 'AI hapus background, ganti merah/biru/putih', i: 'sparkle', c: '#7c3aed', lv: 'member', nw: true, k: 'remove background bg latar pas foto', f: toolRemoveBg },
  { id: 'filter', g: 'img', n: 'Edit & filter foto', d: 'Cerah, kontras, warna, vinyet, preset', i: 'palette', c: '#db2777', nw: true, k: 'edit filter foto preset', f: toolPhotoFilter },
  { id: 'censor', g: 'img', n: 'Sensor / blur foto', d: 'Tutup KTP, plat nomor, wajah, chat', i: 'eyeOff', c: '#475569', nw: true, k: 'blur sensor pixel privasi', f: toolCensor },
  { id: 'meme', g: 'img', n: 'Teks di foto & meme', d: 'Tambah teks atas/bawah gaya meme', i: 'text', c: '#f59e0b', nw: true, k: 'meme caption teks', f: toolMeme },
  { id: 'color', g: 'img', n: 'Kode warna', d: 'HEX, RGB, HSL, CMYK + ambil dari foto', i: 'drop', c: '#0ea5e9', nw: true, k: 'warna hex rgb picker', f: toolColorCode },
  { id: 'ignocrop', g: 'img', n: 'Foto penuh IG (no crop)', d: 'Pas 1:1, 4:5, 9:16 dengan latar blur', i: 'resize', c: '#e1306c', nw: true, k: 'instagram no crop story', f: toolIgNoCrop },
  { id: 'gridsplit', g: 'img', n: 'Potong grid IG', d: 'Pecah foto jadi 3–12 kotak feed', i: 'collage', c: '#c13584', nw: true, k: 'grid panorama feed instagram', f: toolGridSplit },
  { id: 'gif', g: 'vid', n: 'Video ke GIF', d: 'Potongan video jadi GIF', i: 'image', c: '#22c55e', nw: true, k: 'gif animasi', f: toolVideoGif },
  { id: 'frame', g: 'vid', n: 'Ambil foto dari video', d: 'Simpan frame video jadi PNG', i: 'photos', c: '#0284c7', nw: true, k: 'screenshot frame capture', f: toolVideoFrame },
  { id: 'tts', g: 'vid', n: 'Teks ke suara', d: 'Bacakan teks dengan suara perangkat', i: 'mic', c: '#9333ea', nw: true, k: 'tts suara bacakan', f: toolTts },
  { id: 'pdfnum', g: 'pdf', n: 'Nomor halaman PDF', d: 'Tambah nomor di setiap halaman', i: 'hash', c: '#b45309', nw: true, k: 'nomor halaman page number', f: toolPdfNumber },
  { id: 'pdfwm', g: 'pdf', n: 'Watermark PDF', d: 'Teks transparan di semua halaman', i: 'drop', c: '#be123c', nw: true, k: 'watermark rahasia', f: toolPdfWatermark },
  { id: 'pdfsign', g: 'pdf', n: 'Tanda tangan di PDF', d: 'Tempel TTD / stempel ke PDF', i: 'edit', c: '#1e40af', nw: true, k: 'ttd tanda tangan pdf stempel', f: toolPdfSign },
  { id: 'calc', g: 'calc', n: 'Kalkulator ilmiah', d: 'sin, cos, log, akar, pangkat, %', i: 'hash', c: '#334155', nw: true, k: 'kalkulator hitung', f: toolCalc },
  { id: 'loan', g: 'calc', n: 'Cicilan & kredit', d: 'Angsuran bunga flat & efektif', i: 'chart', c: '#0f766e', nw: true, k: 'kredit cicilan pinjaman kpr motor', f: toolLoan },
  { id: 'zakat', g: 'calc', n: 'Kalkulator zakat', d: 'Zakat mal, penghasilan, fitrah', i: 'gift', c: '#15803d', nw: true, k: 'zakat fitrah mal', f: toolZakat },
  { id: 'bmi', g: 'calc', n: 'BMI & berat ideal', d: 'Cek indeks massa tubuh', i: 'gauge', c: '#e11d48', nw: true, k: 'bmi berat badan', f: toolBmi },
  { id: 'kurs', g: 'calc', n: 'Kurs mata uang', d: 'USD, SGD, MYR, SAR, EUR ke Rupiah', i: 'swap', c: '#ca8a04', nw: true, k: 'kurs dollar valas', f: toolCurrency },
  { id: 'sholat', g: 'daily', n: 'Jadwal sholat', d: 'Waktu sholat kota di Indonesia', i: 'timer', c: '#047857', nw: true, k: 'sholat adzan imsak', f: toolPrayer },
  { id: 'random', g: 'daily', n: 'Undian & bagi kelompok', d: 'Acak nama, kelompok, dadu, koin', i: 'users', c: '#7c3aed', nw: true, k: 'undian acak kelompok giveaway', f: toolRandom },
  { id: 'stopwatch', g: 'daily', n: 'Stopwatch & timer', d: 'Hitung waktu & hitung mundur', i: 'timer', c: '#dc2626', nw: true, k: 'stopwatch timer', f: toolStopwatch },
  { id: 'notes', g: 'daily', n: 'Catatan cepat', d: 'To-do & catatan tersimpan di HP', i: 'edit', c: '#a16207', nw: true, k: 'catatan todo note', f: toolNotes },
  { id: 'wifiqr', g: 'daily', n: 'QR WiFi', d: 'Tamu scan langsung tersambung', i: 'qr', c: '#2563eb', nw: true, k: 'wifi qr', f: toolWifiQr },
  { id: 'fancy', g: 'daily', n: 'Teks keren untuk bio', d: '𝐓𝐞𝐛𝐚𝐥, 𝓽𝓪𝓷𝓰𝓪𝓷, ⓛⓘⓝⓖⓚⓐⓡⓐⓝ…', i: 'star', c: '#db2777', nw: true, k: 'font keren bio ig', f: toolFancyText },
  { id: 'device', g: 'device', n: 'Info perangkat', d: 'Model, RAM, CPU, GPU, layar, baterai, IP', i: 'gear', c: '#4b5563', nw: true, k: 'device info hp spesifikasi', f: toolDeviceInfo },
  { id: 'speed', g: 'device', n: 'Tes kecepatan internet', d: 'Download, upload & ping', i: 'gauge', c: '#0891b2', nw: true, k: 'speedtest internet wifi', f: toolSpeedTest },
  { id: 'screen', g: 'device', n: 'Tes layar', d: 'Cek dead pixel & warna layar', i: 'eye', c: '#1f2937', nw: true, k: 'dead pixel layar', f: toolScreenTest },
  { id: 'dev', g: 'device', n: 'Alat developer', d: 'JSON, URL, Base64, hash, UUID', i: 'code', c: '#111827', nw: true, k: 'json hash developer', f: toolDev },
  { id: 'imgcompress', g: 'img', n: 'Kompres gambar', d: 'Perkecil ukuran foto tanpa terlihat beda', i: 'shrink', c: '#7b4dff', k: 'kecil compress jpg', f: toolImgCompress },
  { id: 'imghd', g: 'img', n: 'HD-kan gambar', d: 'Perbesar 2–4× & pertajam foto buram', i: 'sparkle', c: '#e0457b', lv: 'pro', k: 'upscale jernih tajam', f: toolImgHD },
  { id: 'crop', g: 'img', n: 'Potong & putar gambar', d: 'Crop 1:1, 4:5, 16:9, putar & balik', i: 'crop', c: '#2a9df4', k: 'crop rotate flip', f: toolImgCrop },
  { id: 'convert', g: 'img', n: 'Ubah format & ukuran', d: 'JPG, PNG, WEBP, resize, persegi', i: 'resize', c: '#3478ff', k: 'convert png webp', f: toolImgConvert },
  { id: 'watermark', g: 'img', n: 'Watermark gambar', d: 'Tambah teks © ke banyak foto sekaligus', i: 'drop', c: '#0fa3b1', k: 'tanda air copyright', f: toolWatermark },
  { id: 'collage', g: 'img', n: 'Kolase foto', d: 'Gabung 2–12 foto jadi satu', i: 'collage', c: '#f06292', lv: 'pro', k: 'grid collage gabung foto', f: toolCollage },
  { id: 'palette', g: 'img', n: 'Palet warna', d: 'Ambil warna dominan + kode HEX', i: 'palette', c: '#ff8a3d', k: 'warna color hex', f: toolPalette },
  { id: 'exif', g: 'img', n: 'Hapus metadata', d: 'Cek & buang lokasi GPS dari foto', i: 'lock', c: '#2ab37a', k: 'exif gps privasi', f: toolExif },
  { id: 'vidcompress', g: 'vid', n: 'Kompres video', d: 'Kecilkan video untuk WA/upload', i: 'shrink', c: '#ff7a45', k: 'kecil compress mp4', f: () => videoTool('compress') },
  { id: 'vidhd', g: 'vid', n: 'HD-kan video', d: 'Naikkan ke 1080p/2K + pertajam', i: 'sparkle', c: '#d63e78', lv: 'pro', k: 'upscale jernih', f: () => videoTool('hd') },
  { id: 'vidtrim', g: 'vid', n: 'Potong video', d: 'Ambil bagian tertentu dari video', i: 'cut', c: '#8e5cf7', lv: 'pro', k: 'trim cut klip', f: toolVideoTrim },
  { id: 'mp3', g: 'vid', n: 'Video ke MP3', d: 'Ambil audio dari video', i: 'music', c: '#20b5c4', lv: 'pro', k: 'audio convert lagu', f: toolToMp3 },
  { id: 'audiotrim', g: 'vid', n: 'Potong audio', d: 'Potong lagu jadi nada dering + fade', i: 'wave', c: '#14b88a', lv: 'pro', k: 'ringtone trim mp3 nada dering', f: toolAudioTrim },
  { id: 'ytthumb', g: 'vid', n: 'Thumbnail YouTube', d: 'Download gambar sampul resolusi penuh', i: 'yt', c: '#e62117', k: 'cover sampul', f: toolYtThumb },
  { id: 'pdfcompress', g: 'pdf', n: 'Kompres PDF', d: 'Perkecil PDF untuk dikirim', i: 'shrink', c: '#e64545', k: 'kecil compress', f: toolPdfCompress },
  { id: 'pdfmerge', g: 'pdf', n: 'Gabung PDF', d: 'Satukan beberapa PDF', i: 'merge', c: '#a052ff', lv: 'pro', k: 'merge satukan', f: toolPdfMerge },
  { id: 'pdfsplit', g: 'pdf', n: 'Pisah PDF', d: 'Ambil halaman tertentu / pecah per halaman', i: 'split', c: '#d9822b', k: 'split ekstrak halaman', f: () => toolPdfPages('split') },
  { id: 'pdfpages', g: 'pdf', n: 'Atur halaman PDF', d: 'Putar & hapus halaman', i: 'layers', c: '#5b6cff', k: 'rotate putar hapus halaman', f: () => toolPdfPages('edit') },
  { id: 'pdfimg', g: 'pdf', n: 'PDF ke gambar', d: 'Jadikan tiap halaman JPG/PNG', i: 'image', c: '#c2410c', k: 'convert jpg png', f: toolPdfToImg },
  { id: 'imgpdf', g: 'pdf', n: 'Gambar ke PDF', d: 'Foto / scan jadi satu PDF', i: 'file', c: '#3478ff', k: 'convert scan', f: toolImgPdf },
  { id: 'qr', g: 'etc', n: 'Buat QR code', d: 'Dari link atau teks apa pun', i: 'qr', c: '#454d63', k: 'barcode', f: toolQr },
  { id: 'qrscan', g: 'etc', n: 'Pindai QR code', d: 'Baca QR dari foto / screenshot', i: 'scan', c: '#2f855a', k: 'scan baca barcode', f: toolQrScan },
  { id: 'password', g: 'etc', n: 'Pembuat password', d: 'Password acak yang kuat', i: 'key', c: '#b7791f', k: 'sandi random generator', f: toolPassword },
  { id: 'text', g: 'etc', n: 'Alat teks', d: 'Hitung kata, huruf besar/kecil, rapikan', i: 'text', c: '#6b7280', k: 'kata karakter word count', f: toolText },
  { id: 'base64', g: 'etc', n: 'Gambar ⇄ Base64', d: 'Ubah gambar ke kode & sebaliknya', i: 'code', c: '#374151', k: 'encode decode data uri', f: toolBase64 }
];
/* fitur di luar menu Alat yang aksesnya juga bisa diatur */
const FEATURES = [{ id: 'download', n: 'Download sosmed', d: 'Halaman Unduh', def: 'free', noPro: false }, { id: 'stalk', n: 'Lihat profil publik', d: 'Halaman Profil', def: 'member' }];
const toolLevel = (t) => accessOf(t.id, t.lv || (t.pro ? 'pro' : 'free'));
window.FEATURES = FEATURES; window.toolLevel = toolLevel;
window.TOOLS = TOOLS;

function runTool(t) {
  const go = () => { _curTool = t; try { t.f(); } finally { _curTool = null; } };
  const lv = toolLevel(t);
  if (lv === 'pro') requirePro(t.n, go); else if (lv === 'member') requireLogin(t.n, go); else go();
}

let toolCat = 'all';
function renderTools() {
  const q = $('#toolQ').value.trim().toLowerCase();
  const match = (t) => (toolCat === 'all' || toolCat === t.g || (toolCat === 'pro' && toolLevel(t) === 'pro') || (toolCat === 'new' && t.nw) || (toolCat === 'hot' && t.hot)) &&
    (!q || (t.n + ' ' + t.d + ' ' + (t.k || '')).toLowerCase().includes(q));
  let html = '', any = false;
  for (const [g, label] of TOOL_CATS) {
    const list = TOOLS.filter((t) => t.g === g && match(t));
    if (!list.length) continue; any = true;
    html += `<div class="section-title">${label}</div><div class="tools">${list.map((t) => `<button class="tool" data-t="${TOOLS.indexOf(t)}">
      <div class="ti" style="--c:${t.c}">${I[t.i]}</div><b>${esc(t.n)}</b><small>${esc(t.d)}</small>
      ${toolLevel(t) === 'pro' ? '<span class="pro-badge"></span>' : toolLevel(t) === 'member' ? '<span class="mem-badge">MEMBER</span>' : t.hot ? '<span class="new hot">🔥 GOKIL</span>' : t.nw ? '<span class="new">BARU</span>' : ''}</button>`).join('')}</div>`;
  }
  $('#toolList').innerHTML = html;
  $('#toolEmpty').classList.toggle('hidden', any);
  $$('#toolList [data-t]').forEach((b) => (b.onclick = () => runTool(TOOLS[+b.dataset.t])));
  refreshToolBadges();
}
function refreshToolBadges() {
  const pro = Auth.isPro;
  $$('.pro-badge').forEach((el) => { el.className = 'pro-badge' + (pro ? ' open' : ''); el.innerHTML = pro ? `${I.check}PRO` : `${I.crown}PRO`; });
}
window.refreshToolBadges = refreshToolBadges;

$('#toolCats').innerHTML = [['all', 'Semua'], ['hot', '🔥 Gokil'], ...TOOL_CATS, ['pro', 'Pro'], ['new', 'Baru']].map(([v, l]) => `<button data-c="${v}" class="${v === 'all' ? 'on' : ''}">${l}</button>`).join('');
$$('#toolCats button').forEach((b) => (b.onclick = () => { toolCat = b.dataset.c; $$('#toolCats button').forEach((x) => x.classList.toggle('on', x === b)); renderTools(); }));
$('#toolQ').addEventListener('input', renderTools);
renderTools();
Auth.render();
