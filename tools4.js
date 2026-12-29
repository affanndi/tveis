/* =========================================================
 * TVEIS — alat langka & sangat membantu
 * (dimuat sebelum tools.js; pembantu dari tools.js/tools2.js dipakai saat alat dibuka)
 * ========================================================= */
'use strict';

const pdfText = async (title, body, name) => {
  await loadLib('jspdf');
  const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4' }), M = 22, W = 210 - M * 2;
  doc.setFont('times', 'normal'); doc.setFontSize(12);
  let y = 24;
  for (const para of body.split('\n')) {
    const lines = para.trim() ? doc.splitTextToSize(para, W) : [''];
    for (const l of lines) { if (y > 275) { doc.addPage(); y = 24; } doc.text(l, M, y); y += 6.2; }
  }
  const blob = doc.output('blob');
  $('#out').innerHTML = resultRow(name, 0, blob, 0); bindSaves([{ name, blob }]);
};

/* ---------- Teks jadi tulisan tangan ---------- */
function toolHandwriting() {
  openSheet(`${head('Teks jadi tulisan tangan')}
    <textarea class="input" id="tx" rows="7" placeholder="Tempel jawaban / catatan yang mau dibuat seperti tulisan tangan…"></textarea>
    <div class="row"><div><label class="lbl">Gaya tulisan</label><select class="input" id="ft"><option value="Kalam">Rapi</option><option value="Caveat">Santai</option><option value="Indie Flower">Bulat</option><option value="Homemade Apple">Sambung</option><option value="Nanum Pen Script">Tipis</option></select></div>
      <div><label class="lbl">Tinta</label><select class="input" id="ink"><option value="#1b2a8a">Biru pulpen</option><option value="#151515">Hitam</option><option value="#3a3a3a">Pensil</option></select></div>
      <div><label class="lbl">Kertas</label><select class="input" id="pp"><option value="line">Bergaris</option><option value="grid">Kotak</option><option value="plain">Polos</option></select></div></div>
    ${rangeRow('fs', 'Ukuran huruf', 26, 52, 1, 36)}
    <button class="btn primary block" id="go">${I.edit} Buat tulisan tangan</button>
    <div class="note">Butuh internet sekali untuk memuat huruf tulisan tangan. Gunakan dengan jujur sesuai aturan sekolah/kampusmu.</div>
    <div id="out"></div>`);
  $('#go').onclick = async () => {
    const txt = $('#tx').value.trim(); if (!txt) return toast('Isi teks dulu');
    const b = $('#go'); busy(b, true, 'Menulis…');
    try {
      const fam = $('#ft').value;
      if (!document.querySelector('#hwFonts')) { const l = document.createElement('link'); l.id = 'hwFonts'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Caveat&family=Homemade+Apple&family=Indie+Flower&family=Kalam&family=Nanum+Pen+Script&display=swap'; document.head.appendChild(l); }
      const fs = +$('#fs').value; await document.fonts.load(`${fs}px "${fam}"`);
      const W = 1240, H = 1754, lh = Math.round(fs * 1.55), left = 150, right = W - 80, top = 170, ink = $('#ink').value, pp = $('#pp').value;
      const pages = [], newPage = () => {
        const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
        x.fillStyle = '#fdfdf8'; x.fillRect(0, 0, W, H);
        if (pp === 'line') { x.strokeStyle = '#a9c4e8'; x.lineWidth = 2; for (let y = top; y < H - 60; y += lh) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); } x.strokeStyle = '#e88'; x.beginPath(); x.moveTo(left - 30, 0); x.lineTo(left - 30, H); x.stroke(); }
        if (pp === 'grid') { x.strokeStyle = '#dde5f0'; x.lineWidth = 1.5; for (let g = 0; g < W; g += 40) { x.beginPath(); x.moveTo(g, 0); x.lineTo(g, H); x.stroke(); } for (let g = 0; g < H; g += 40) { x.beginPath(); x.moveTo(0, g); x.lineTo(W, g); x.stroke(); } }
        x.font = `${fs}px "${fam}"`; x.fillStyle = ink; x.textBaseline = 'alphabetic'; pages.push(c); return x;
      };
      let x = newPage(), y = top - 8;
      const rnd = (a) => (Math.random() - 0.5) * a;
      for (const para of txt.split('\n')) {
        let cx = left + (para ? fs * 0.6 : 0);
        for (const word of para.split(/\s+/).filter(Boolean)) {
          const w = x.measureText(word + ' ').width;
          if (cx + w > right) { cx = left; y += lh; }
          if (y > H - 80) { x = newPage(); y = top - 8; }
          x.save(); x.translate(cx, y + rnd(3)); x.rotate(rnd(0.025)); x.globalAlpha = 0.86 + Math.random() * 0.14; x.fillText(word, 0, 0); x.restore();
          cx += w + rnd(4);
        }
        y += lh; if (y > H - 80) { x = newPage(); y = top - 8; }
      }
      const outs = []; for (let i = 0; i < pages.length; i++) outs.push({ name: `tulisan_tangan_hal${i + 1}.jpg`, blob: await canvasToBlob(pages[i], 'image/jpeg', 0.9) });
      $('#out').innerHTML = `<div class="stage"><img src="${URL.createObjectURL(outs[0].blob)}"></div><div class="files">${outs.map((o, i) => resultRow(o.name, 0, o.blob, i)).join('')}</div>${outs.length > 1 ? `<button class="btn primary block" id="saveAll">${I.download} Simpan semua (${outs.length} halaman)</button>` : ''}`;
      bindSaves(outs);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message || 'Gagal memuat huruf (cek internet)')}</div>`; }
    busy(b, false);
  };
}

/* ---------- Hapus objek / coretan dari foto ---------- */
function toolInpaint() {
  openSheet(`${head('Hapus objek dari foto')}
    ${dropZone('image/*', false, 'Pilih foto')}
    <div id="ed" class="hidden">
      <div class="note">Coret bagian yang ingin dihapus (tulisan, watermark kecil, noda, orang di kejauhan), lalu ketuk Hapus. Paling bagus untuk objek kecil di latar sederhana.</div>
      ${rangeRow('bs', 'Ukuran kuas', 6, 80, 1, 24, 'px')}
      <div class="stage" id="stg" style="touch-action:none"><canvas id="cv" style="width:100%"></canvas><canvas id="mk" style="position:absolute;inset:0;width:100%;height:100%;cursor:crosshair"></canvas></div>
      <div class="row" style="margin-top:10px"><button class="btn" id="cl">${I.refresh} Hapus coretan</button><button class="btn primary" id="go">${I.sparkle} Hapus objek</button><button class="btn" id="sv">${I.download} Simpan</button></div>
    </div>`);
  let name = 'foto', drawing = false;
  const cv = $('#cv'), mk = $('#mk'), mx = mk.getContext('2d');
  const pos = (e) => { const r = mk.getBoundingClientRect(); return [(e.clientX - r.left) * mk.width / r.width, (e.clientY - r.top) * mk.height / r.height]; };
  const dot = (e) => { const [x, y] = pos(e), s = +$('#bs').value * mk.width / mk.getBoundingClientRect().width; mx.fillStyle = 'rgba(255,40,80,.55)'; mx.beginPath(); mx.arc(x, y, s / 2, 0, 7); mx.fill(); };
  mk.onpointerdown = (e) => { e.preventDefault(); mk.setPointerCapture(e.pointerId); drawing = true; dot(e); };
  mk.onpointermove = (e) => drawing && dot(e);
  mk.onpointerup = () => (drawing = false);
  $('#cl').onclick = () => mx.clearRect(0, 0, mk.width, mk.height);
  bindDrop(async ([f]) => {
    const img = await loadImage(f); name = baseName(f.name);
    const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)); cv.width = mk.width = Math.round(img.naturalWidth * s); cv.height = mk.height = Math.round(img.naturalHeight * s);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); $('#ed').classList.remove('hidden'); $('#drop').classList.add('hidden');
  });
  $('#go').onclick = async () => {
    const b = $('#go'); busy(b, true, 'Memproses…'); await sleep(30);
    const W = cv.width, H = cv.height, x = cv.getContext('2d'), img = x.getImageData(0, 0, W, H), d = img.data, m = mx.getImageData(0, 0, W, H).data;
    const hole = new Uint8Array(W * H); let left = 0;
    for (let i = 0; i < W * H; i++) if (m[i * 4 + 3] > 10) { hole[i] = 1; left++; }
    if (!left) { busy(b, false); return toast('Coret bagian yang mau dihapus dulu'); }
    // isi dari tepi ke dalam (onion peel) dengan rata-rata tetangga yang sudah terisi
    const N = [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1];
    let guard = 0;
    while (left && guard++ < 2000) {
      const fill = [];
      for (let i = 0; i < W * H; i++) {
        if (!hole[i]) continue;
        let r = 0, g = 0, bb = 0, n = 0; const px = i % W;
        for (const o of N) { const j = i + o; if (j < 0 || j >= W * H || Math.abs((j % W) - px) > 1 || hole[j]) continue; r += d[j * 4]; g += d[j * 4 + 1]; bb += d[j * 4 + 2]; n++; }
        if (n >= 2 || (n && guard > 50)) fill.push([i, r / n, g / n, bb / n]);
      }
      if (!fill.length) break;
      for (const [i, r, g, bb] of fill) { d[i * 4] = r + (Math.random() - 0.5) * 6; d[i * 4 + 1] = g + (Math.random() - 0.5) * 6; d[i * 4 + 2] = bb + (Math.random() - 0.5) * 6; hole[i] = 0; left--; }
    }
    x.putImageData(img, 0, 0);
    // haluskan area yang diisi
    const sm = document.createElement('canvas'); sm.width = W; sm.height = H; const sx = sm.getContext('2d'); sx.filter = 'blur(2px)'; sx.drawImage(cv, 0, 0); sx.filter = 'none';
    sx.globalCompositeOperation = 'destination-in'; sx.drawImage(mk, 0, 0); x.drawImage(sm, 0, 0);
    mx.clearRect(0, 0, W, H); busy(b, false);
  };
  $('#sv').onclick = async () => saveBlob(await canvasToBlob(cv, 'image/jpeg', 0.94), name + '_bersih.jpg');
}

/* ---------- Kompres ke ukuran target (KB) ---------- */
function toolTargetSize() {
  openSheet(`${head('Kompres ke ukuran pas (KB)')}
    ${dropZone('image/*', true, 'Pilih foto (bisa banyak)')}
    <label class="lbl">Ukuran maksimal</label>
    <div class="filter-chips" id="pr" style="flex-wrap:wrap">${[50, 100, 200, 300, 500, 1000].map((k) => `<button data-k="${k}" class="${k === 200 ? 'on' : ''}">${k >= 1000 ? k / 1000 + ' MB' : k + ' KB'}</button>`).join('')}</div>
    <div class="row"><div><label class="lbl">Atau tulis sendiri (KB)</label><input class="input" type="number" id="kb" value="200" min="10"></div><div><label class="lbl">Format</label><select class="input" id="fm"><option value="image/jpeg">JPG</option><option value="image/webp">WEBP</option></select></div></div>
    <div class="note">Untuk syarat upload CPNS, SNBP/SNBT, beasiswa, lamaran kerja, e-KTP, dsb. Kualitas & ukuran diatur otomatis agar pas di bawah batas.</div>
    <div class="progress" id="prog"><div></div></div><div class="files" id="out"></div>`);
  $$('#pr button').forEach((b) => (b.onclick = () => { $$('#pr button').forEach((x) => x.classList.toggle('on', x === b)); $('#kb').value = b.dataset.k; }));
  bindDrop(async (files) => {
    const target = Math.max(10, +$('#kb').value) * 1024, fm = $('#fm').value, outs = [];
    for (let i = 0; i < files.length; i++) {
      if (files[i].size <= target && files[i].type === fm) { outs.push({ name: files[i].name, blob: files[i], before: files[i].size }); setProg((i + 1) / files.length); continue; }
      const img = await loadImage(files[i]); let scale = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight)), best = null;
      for (let round = 0; round < 12 && !best; round++) {
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * scale)); c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        let lo = 0.35, hi = 0.95, ok = null;
        for (let k = 0; k < 6; k++) { const q = (lo + hi) / 2, bl = await canvasToBlob(c, fm, q); if (bl.size <= target) { ok = bl; lo = q; } else hi = q; }
        if (ok) best = { blob: ok, w: c.width, h: c.height }; else scale *= 0.8;
      }
      if (best) outs.push({ name: `${baseName(files[i].name)}_${Math.round(best.blob.size / 1024)}KB.${fm === 'image/webp' ? 'webp' : 'jpg'}`, blob: best.blob, before: files[i].size, dim: `${best.w}×${best.h}` });
      setProg((i + 1) / files.length);
    }
    $('#out').innerHTML = outs.map((o, i) => resultRow(o.name, o.before, o.blob, i)).join('') + (outs.length > 1 ? `<button class="btn primary block" id="saveAll">${I.download} Simpan semua</button>` : '');
    bindSaves(outs);
  });
}

/* ---------- Lokasi & info dari foto (EXIF) ---------- */
function readExif(buf) {
  const v = new DataView(buf); if (v.getUint16(0) !== 0xffd8) return null;
  let o = 2;
  while (o < v.byteLength - 4) {
    const mk = v.getUint16(o), len = v.getUint16(o + 2);
    if (mk === 0xffe1 && v.getUint32(o + 4) === 0x45786966) {
      const t = o + 10, le = v.getUint16(t) === 0x4949, u16 = (p) => v.getUint16(p, le), u32 = (p) => v.getUint32(p, le);
      const str = (p, n) => { let s = ''; for (let k = 0; k < n; k++) { const c = v.getUint8(p + k); if (c) s += String.fromCharCode(c); } return s.trim(); };
      const val = (e) => {
        const type = u16(e + 2), cnt = u32(e + 4), size = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8][type] * cnt, p = size > 4 ? t + u32(e + 8) : e + 8;
        if (type === 2) return str(p, cnt);
        if (type === 3) return u16(p);
        if (type === 4) return u32(p);
        if (type === 5 || type === 10) { const a = []; for (let k = 0; k < cnt; k++) a.push(u32(p + k * 8) / (u32(p + k * 8 + 4) || 1)); return cnt === 1 ? a[0] : a; }
        if (type === 1 || type === 7) return v.getUint8(p);
        return null;
      };
      const ifd = (p, out) => { const n = u16(p); for (let k = 0; k < n; k++) { const e = p + 2 + k * 12; out[u16(e)] = val(e); } return out; };
      const r = ifd(t + u32(t + 4), {});
      const ex = r[0x8769] ? ifd(t + r[0x8769], {}) : {}, gps = r[0x8825] ? ifd(t + r[0x8825], {}) : {};
      return { r, ex, gps };
    }
    o += 2 + len;
  }
  return null;
}
function toolPhotoLocation() {
  openSheet(`${head('Lokasi & info foto')}
    ${dropZone('image/jpeg', false, 'Pilih foto JPG asli dari kamera (bukan dari WA)')}
    <div id="out"></div>
    <div class="note">Membaca data EXIF: kapan & di mana foto diambil, kamera, setelan. Foto yang lewat WhatsApp/IG biasanya sudah dihapus datanya. Hormati privasi orang lain.</div>`);
  bindDrop(async ([f]) => {
    const e = readExif(await f.arrayBuffer());
    if (!e) { $('#out').innerHTML = '<div class="err">Tidak ada data EXIF di foto ini.</div>'; return; }
    const { r, ex, gps } = e, dms = (a, ref) => (Array.isArray(a) ? (a[0] + a[1] / 60 + a[2] / 3600) * (/[SW]/.test(ref) ? -1 : 1) : null);
    const lat = dms(gps[2], gps[1]), lon = dms(gps[4], gps[3]);
    const rows = [['Kamera / HP', esc([r[0x10f], r[0x110]].filter(Boolean).join(' ') || '-')], ['Diambil', esc(ex[0x9003] || r[0x132] || '-')], ['Aplikasi', esc(r[0x131] || '-')],
      ex[0x829d] && ['Bukaan', 'f/' + (+ex[0x829d]).toFixed(1)], ex[0x829a] && ['Shutter', ex[0x829a] < 1 ? '1/' + Math.round(1 / ex[0x829a]) + ' dtk' : ex[0x829a] + ' dtk'], ex[0x8827] && ['ISO', ex[0x8827]], ex[0x920a] && ['Fokus', (+ex[0x920a]).toFixed(1) + ' mm'],
      ['Lokasi GPS', lat != null ? `${lat.toFixed(6)}, ${lon.toFixed(6)}` : 'Tidak ada'], gps[6] != null && ['Ketinggian', Math.round(gps[6]) + ' m']].filter(Boolean);
    $('#out').innerHTML = kv(rows) + (lat != null ? `<div class="row" style="margin-top:10px"><button class="btn primary" id="mp">${I.ext} Buka di Google Maps</button><button class="btn" id="cp">${I.copy} Salin koordinat</button></div>` : '');
    if (lat != null) { $('#mp').onclick = () => openExternal(`https://www.google.com/maps?q=${lat},${lon}`); $('#cp').onclick = () => copyText(`${lat.toFixed(6)}, ${lon.toFixed(6)}`); }
  });
}

/* ---------- Cek password bocor ---------- */
function toolPwned() {
  openSheet(`${head('Cek password bocor')}
    <label class="lbl">Password yang mau dicek</label>
    <div class="pw-wrap"><input class="input" id="pw" type="password" autocomplete="off"><button type="button" id="ey">${I.eye}</button></div>
    <button class="btn primary block" id="go">${I.shield} Cek sekarang</button><div id="out"></div>
    <div class="note">Aman: password TIDAK dikirim. Hanya 5 karakter awal dari hash SHA-1 yang dikirim ke database Have I Been Pwned (metode k-anonymity), pencocokan dilakukan di HP-mu.</div>`);
  $('#ey').onclick = () => { const p = $('#pw'); p.type = p.type === 'password' ? 'text' : 'password'; };
  $('#go').onclick = async () => {
    const pw = $('#pw').value; if (!pw) return toast('Isi password dulu');
    const b = $('#go'); busy(b, true, 'Mengecek…');
    try {
      const h = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(pw)))].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
      const txt = await (await fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5), { headers: { 'Add-Padding': 'true' } })).text();
      const line = txt.split('\n').find((l) => l.startsWith(h.slice(5))), n = line ? +line.split(':')[1] : 0;
      $('#out').innerHTML = n ? `<div class="announce warn" style="margin-top:12px">${I.info}<p><b>Bahaya! Password ini muncul ${n.toLocaleString('id-ID')}× di data bocor.</b>\nSegera ganti di semua akun yang memakainya, dan aktifkan verifikasi 2 langkah.</p></div>`
        : `<div class="announce" style="margin-top:12px">${I.okc}<p><b>Tidak ditemukan di data bocor.</b>\nTetap pakai password berbeda untuk tiap akun penting.</p></div>`;
    } catch (e) { $('#out').innerHTML = '<div class="err">Gagal mengecek (cek internet).</div>'; }
    busy(b, false);
  };
}

/* ---------- Terjemahan cepat ---------- */
function toolTranslate() {
  const L = [['en', 'Inggris'], ['id', 'Indonesia'], ['ar', 'Arab'], ['ja', 'Jepang'], ['ko', 'Korea'], ['zh-CN', 'Mandarin'], ['ms', 'Melayu'], ['jv', 'Jawa'], ['su', 'Sunda'], ['fr', 'Prancis'], ['de', 'Jerman'], ['es', 'Spanyol'], ['th', 'Thai'], ['nl', 'Belanda']];
  const opts = (sel) => L.map(([c, n]) => `<option value="${c}" ${c === sel ? 'selected' : ''}>${n}</option>`).join('');
  openSheet(`${head('Terjemahan cepat')}
    <div class="row" style="align-items:flex-end"><div><label class="lbl">Dari</label><select class="input" id="fr">${opts('en')}</select></div><button class="btn" id="sw" style="flex:none;min-width:0">${I.swap}</button><div><label class="lbl">Ke</label><select class="input" id="to">${opts('id')}</select></div></div>
    <textarea class="input" id="tx" rows="5" placeholder="Ketik atau tempel teks…" style="margin-top:12px"></textarea>
    <button class="btn primary block" id="go">${I.swap} Terjemahkan</button>
    <textarea class="input" id="rs" rows="5" readonly style="margin-top:12px"></textarea>
    <div class="row" style="margin-top:10px"><button class="btn" id="cp">${I.copy} Salin</button><button class="btn" id="sp">${I.mic} Dengarkan</button></div>
    <div class="note">Memakai layanan gratis MyMemory. Cocok untuk kalimat sehari-hari; periksa lagi untuk dokumen resmi.</div>`);
  $('#sw').onclick = () => { const a = $('#fr').value; $('#fr').value = $('#to').value; $('#to').value = a; const t = $('#tx').value; $('#tx').value = $('#rs').value; $('#rs').value = t; };
  $('#go').onclick = async () => {
    const t = $('#tx').value.trim(); if (!t) return;
    const b = $('#go'); busy(b, true, 'Menerjemahkan…');
    try {
      const parts = t.match(/[^.!?\n]+[.!?\n]*|\n/g) || [t], chunks = []; let cur = '';
      for (const p of parts) { if ((cur + p).length > 450) { chunks.push(cur); cur = ''; } cur += p; } if (cur) chunks.push(cur);
      const res = [];
      for (const c of chunks) { const j = await (await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(c)}&langpair=${$('#fr').value}|${$('#to').value}`)).json(); res.push(j.responseData && j.responseData.translatedText || ''); }
      $('#rs').value = res.join(' ').replace(/\s+\n/g, '\n');
    } catch { $('#rs').value = 'Gagal menerjemahkan (cek internet).'; }
    busy(b, false);
  };
  $('#cp').onclick = () => copyText($('#rs').value);
  $('#sp').onclick = () => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance($('#rs').value); u.lang = $('#to').value; speechSynthesis.speak(u); } catch {} };
}

/* ---------- Ringkas teks ---------- */
const STOP_ID = new Set('yang dan di ke dari untuk dengan pada ini itu adalah dalam tidak akan juga atau karena oleh sebagai bahwa ada telah dapat lebih sudah saat agar ia mereka kami kita kamu saya anda the of and to in is for on that with as are was by it be this an at from or which'.split(' '));
function toolSummarize() {
  openSheet(`${head('Ringkas teks')}
    <textarea class="input" id="tx" rows="8" placeholder="Tempel artikel, materi kuliah, atau bacaan panjang…"></textarea>
    ${rangeRow('pc', 'Panjang ringkasan', 10, 60, 5, 30, '%')}
    <button class="btn primary block" id="go">${I.text} Ringkas</button>
    <div class="cite-out" id="out" style="white-space:pre-line"></div>
    <div class="row" style="margin-top:10px"><button class="btn" id="cp">${I.copy} Salin ringkasan</button></div>
    <div class="note">Diproses di HP: mengambil kalimat-kalimat paling penting berdasarkan kata kunci yang sering muncul. Baca juga teks aslinya untuk pemahaman penuh.</div>`);
  $('#go').onclick = () => {
    const t = $('#tx').value.trim(); if (!t) return;
    const sents = (t.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+["']?|[^.!?]+$/g) || []).map((s) => s.trim()).filter((s) => s.split(' ').length > 3);
    if (sents.length < 3) { $('#out').textContent = t; return; }
    const freq = {};
    sents.forEach((s) => s.toLowerCase().match(/[a-zà-ÿ0-9]+/g)?.forEach((w) => { if (w.length > 2 && !STOP_ID.has(w)) freq[w] = (freq[w] || 0) + 1; }));
    const mx = Math.max(...Object.values(freq), 1);
    const scored = sents.map((s, i) => { const ws = s.toLowerCase().match(/[a-zà-ÿ0-9]+/g) || []; const sc = ws.reduce((a, w) => a + (freq[w] || 0) / mx, 0) / Math.sqrt(ws.length + 1) + (i === 0 ? 0.6 : 0); return { s, i, sc }; });
    const k = Math.max(2, Math.round(sents.length * $('#pc').value / 100));
    const pick = scored.sort((a, b) => b.sc - a.sc).slice(0, k).sort((a, b) => a.i - b.i);
    const kws = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w]) => w);
    $('#out').innerHTML = `${pick.map((p) => '• ' + esc(p.s)).join('\n')}\n\n<b>Kata kunci:</b> ${kws.map(esc).join(', ')}\n<span style="color:var(--muted)">${sents.length} kalimat → ${pick.length} kalimat</span>`;
  };
  $('#cp').onclick = () => copyText($('#out').innerText);
}

/* ---------- Template surat ---------- */
const SURAT = {
  izinsekolah: { n: 'Izin tidak masuk sekolah', f: [['nama', 'Nama siswa'], ['kelas', 'Kelas'], ['ortu', 'Nama orang tua/wali'], ['alasan', 'Alasan', 'sakit'], ['lama', 'Lama izin', '1 (satu) hari']],
    t: (v) => `${v.kota}, ${v.tgl}\n\nKepada Yth.\nBapak/Ibu Wali Kelas ${v.kelas}\ndi tempat\n\nDengan hormat,\nSaya yang bertanda tangan di bawah ini, orang tua/wali dari:\nNama  : ${v.nama}\nKelas : ${v.kelas}\n\nmemberitahukan bahwa anak saya tidak dapat mengikuti kegiatan belajar mengajar selama ${v.lama}, terhitung mulai ${v.tgl}, dikarenakan ${v.alasan}.\n\nDemikian surat izin ini saya sampaikan. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.\n\nHormat saya,\n\n\n${v.ortu}` },
  izinkerja: { n: 'Izin tidak masuk kerja', f: [['nama', 'Nama'], ['jabatan', 'Jabatan / divisi'], ['atasan', 'Nama atasan / HRD'], ['perusahaan', 'Nama perusahaan'], ['alasan', 'Alasan', 'sakit'], ['lama', 'Lama izin', '1 (satu) hari']],
    t: (v) => `${v.kota}, ${v.tgl}\n\nKepada Yth.\n${v.atasan}\n${v.perusahaan}\ndi tempat\n\nDengan hormat,\nYang bertanda tangan di bawah ini:\nNama    : ${v.nama}\nJabatan : ${v.jabatan}\n\ndengan ini mengajukan izin tidak masuk kerja selama ${v.lama} mulai ${v.tgl} dikarenakan ${v.alasan}. Pekerjaan yang mendesak sudah saya koordinasikan dengan rekan satu tim.\n\nDemikian permohonan ini saya sampaikan. Atas perhatian dan izinnya saya ucapkan terima kasih.\n\nHormat saya,\n\n\n${v.nama}` },
  lamaran: { n: 'Lamaran kerja', f: [['nama', 'Nama lengkap'], ['ttl', 'Tempat, tanggal lahir'], ['pendidikan', 'Pendidikan terakhir'], ['alamat', 'Alamat'], ['hp', 'No. HP / email'], ['posisi', 'Posisi dilamar'], ['perusahaan', 'Nama perusahaan'], ['sumber', 'Info lowongan dari', 'situs lowongan kerja']],
    t: (v) => `${v.kota}, ${v.tgl}\n\nKepada Yth.\nBapak/Ibu HRD ${v.perusahaan}\ndi tempat\n\nDengan hormat,\nBerdasarkan informasi dari ${v.sumber} bahwa ${v.perusahaan} sedang membuka lowongan posisi ${v.posisi}, saya yang bertanda tangan di bawah ini:\n\nNama                : ${v.nama}\nTempat, tgl lahir   : ${v.ttl}\nPendidikan terakhir : ${v.pendidikan}\nAlamat              : ${v.alamat}\nNo. HP / email      : ${v.hp}\n\nbermaksud mengajukan lamaran untuk posisi tersebut. Saya memiliki semangat belajar yang tinggi, mampu bekerja dalam tim maupun mandiri, dan siap bekerja dengan target.\n\nSebagai bahan pertimbangan, saya lampirkan:\n1. Daftar riwayat hidup (CV)\n2. Fotokopi ijazah dan transkrip nilai\n3. Fotokopi KTP\n4. Pas foto terbaru\n\nBesar harapan saya untuk dapat mengikuti tahap seleksi berikutnya. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.\n\nHormat saya,\n\n\n${v.nama}` },
  resign: { n: 'Pengunduran diri', f: [['nama', 'Nama'], ['jabatan', 'Jabatan'], ['atasan', 'Nama atasan / HRD'], ['perusahaan', 'Nama perusahaan'], ['akhir', 'Tanggal hari kerja terakhir']],
    t: (v) => `${v.kota}, ${v.tgl}\n\nKepada Yth.\n${v.atasan}\n${v.perusahaan}\ndi tempat\n\nDengan hormat,\nMelalui surat ini, saya ${v.nama} selaku ${v.jabatan} bermaksud mengajukan pengunduran diri dari ${v.perusahaan}, dengan hari kerja terakhir pada ${v.akhir}.\n\nSaya mengucapkan terima kasih atas kesempatan, bimbingan, dan pengalaman berharga selama bekerja di ${v.perusahaan}. Saya akan menyelesaikan serah terima pekerjaan dengan baik sebelum hari terakhir.\n\nMohon maaf apabila selama bekerja terdapat kesalahan yang saya lakukan. Semoga ${v.perusahaan} semakin sukses ke depannya.\n\nHormat saya,\n\n\n${v.nama}` },
  permohonan: { n: 'Permohonan umum', f: [['nama', 'Nama / instansi pemohon'], ['kepada', 'Ditujukan kepada'], ['perihal', 'Perihal', 'Permohonan izin tempat kegiatan'], ['isi', 'Isi permohonan', 'memohon izin menggunakan aula untuk kegiatan pada tanggal …']],
    t: (v) => `${v.kota}, ${v.tgl}\n\nPerihal : ${v.perihal}\n\nKepada Yth.\n${v.kepada}\ndi tempat\n\nDengan hormat,\nYang bertanda tangan di bawah ini, ${v.nama}, dengan ini ${v.isi}.\n\nDemikian surat permohonan ini kami sampaikan. Atas perhatian dan kerja samanya kami ucapkan terima kasih.\n\nHormat kami,\n\n\n${v.nama}` }
};
function toolLetter() {
  openSheet(`${head('Template surat')}
    <div class="row"><div><label class="lbl">Jenis surat</label><select class="input" id="ty">${Object.entries(SURAT).map(([k, s]) => `<option value="${k}">${s.n}</option>`).join('')}</select></div></div>
    <div class="row"><div><label class="lbl">Kota</label><input class="input" id="kota" value="${esc(store.get('kwCity', ''))}" placeholder="mis. Cilacap"></div><div><label class="lbl">Tanggal</label><input class="input" type="date" id="tgl" value="${todayISO()}"></div></div>
    <div id="fl"></div>
    <label class="lbl">Hasil (bisa diedit)</label><textarea class="input" id="rs" rows="14" style="font-family:Georgia,serif;font-size:14px"></textarea>
    <div class="row" style="margin-top:10px"><button class="btn" id="cp">${I.copy} Salin</button><button class="btn primary" id="pdf">${I.file} Simpan PDF</button></div>
    <div class="files" id="out"></div>`);
  const vals = store.get('suratVals', {});
  const gen = () => { const s = SURAT[$('#ty').value], v = { kota: $('#kota').value || '……', tgl: fmtTgl($('#tgl').value) }; s.f.forEach(([k, , d]) => { const el = $('#f_' + k); v[k] = (el && el.value.trim()) || d || '……'; vals[k] = el ? el.value : vals[k]; }); store.set('suratVals', vals); $('#rs').value = s.t(v); };
  const draw = () => { const s = SURAT[$('#ty').value]; $('#fl').innerHTML = `<div class="row">${s.f.map(([k, l, d]) => `<div style="min-width:46%"><label class="lbl">${l}</label><input class="input" id="f_${k}" value="${esc(vals[k] || '')}" placeholder="${esc(d || '')}"></div>`).join('')}</div>`; $$('#fl input').forEach((i) => (i.oninput = gen)); gen(); };
  $('#ty').onchange = draw; $('#kota').oninput = gen; $('#tgl').oninput = gen;
  $('#cp').onclick = () => copyText($('#rs').value);
  $('#pdf').onclick = () => pdfText('', $('#rs').value, 'surat_' + $('#ty').value + '.pdf').catch((e) => toast(e.message));
  draw();
}

/* ---------- CV / daftar riwayat hidup ---------- */
function toolCv() {
  const cv = store.get('cv', {});
  const f = (id, l, ph, ta) => `<div><label class="lbl">${l}</label>${ta ? `<textarea class="input" id="${id}" rows="${ta}" placeholder="${esc(ph)}">${esc(cv[id] || '')}</textarea>` : `<input class="input" id="${id}" value="${esc(cv[id] || '')}" placeholder="${esc(ph)}">`}</div>`;
  openSheet(`${head('Buat CV (ATS friendly)')}
    <div class="row">${f('nm', 'Nama lengkap', 'Affandi Ahnaf Bahtiar')}${f('ps', 'Posisi / bidang', 'Web Developer')}</div>
    <div class="row">${f('em', 'Email', 'nama@gmail.com')}${f('hp', 'No. HP', '0812xxxx')}${f('kt', 'Kota', 'Cilacap')}</div>
    ${f('ln', 'LinkedIn / portofolio (opsional)', 'linkedin.com/in/…')}
    ${f('ri', 'Ringkasan diri (2–3 kalimat)', 'Lulusan … yang berpengalaman di …', 3)}
    ${f('pg', 'Pengalaman (pisahkan tiap pengalaman dengan baris kosong)', 'Frontend Developer — PT Contoh (2024–sekarang)\nMembangun aplikasi web untuk 10.000 pengguna\nMeningkatkan kecepatan halaman 40%', 6)}
    ${f('pd', 'Pendidikan (pisahkan dengan baris kosong)', 'S1 Teknik Informatika — Universitas … (2020–2024)\nIPK 3,65', 3)}
    ${f('sk', 'Keahlian (pisahkan dengan koma)', 'JavaScript, Excel, Desain Canva, Public speaking')}
    ${f('sf', 'Sertifikat / organisasi (opsional, satu per baris)', 'Sertifikat …', 3)}
    <button class="btn primary block" id="go">${I.file} Buat CV PDF</button><div class="files" id="out"></div>
    <div class="note">Tata letak satu kolom tanpa tabel/gambar supaya mudah dibaca sistem ATS perusahaan.</div>`);
  $('#go').onclick = async () => {
    const v = {}; ['nm', 'ps', 'em', 'hp', 'kt', 'ln', 'ri', 'pg', 'pd', 'sk', 'sf'].forEach((k) => (v[k] = $('#' + k).value.trim())); store.set('cv', v);
    if (!v.nm) return toast('Isi nama dulu');
    await loadLib('jspdf');
    const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4' }), M = 18, W = 210 - 2 * M; let y = 22;
    const need = (h) => { if (y + h > 282) { doc.addPage(); y = 20; } };
    doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.text(v.nm, M, y); y += 7;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(12); doc.setTextColor(60); if (v.ps) { doc.text(v.ps, M, y); y += 6; }
    doc.setFontSize(9.5); doc.text([v.em, v.hp, v.kt, v.ln].filter(Boolean).join('  |  '), M, y); doc.setTextColor(0); y += 4;
    const sec = (t) => { need(14); y += 6; doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.text(t.toUpperCase(), M, y); y += 1.8; doc.setDrawColor(52, 120, 255); doc.setLineWidth(0.6); doc.line(M, y, M + W, y); y += 5; doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); };
    const para = (t) => { doc.splitTextToSize(t, W).forEach((l) => { need(5.2); doc.text(l, M, y); y += 5.2; }); };
    const blocks = (t) => t.split(/\n\s*\n/).filter(Boolean).forEach((b) => { const [h, ...rest] = b.split('\n'); need(6); doc.setFont('helvetica', 'bold'); para(h); doc.setFont('helvetica', 'normal'); rest.filter(Boolean).forEach((r) => doc.splitTextToSize('• ' + r.replace(/^[-•]\s*/, ''), W - 3).forEach((l, i) => { need(5.2); doc.text(l, M + (i ? 3 : 0), y); y += 5.2; })); y += 2; });
    if (v.ri) { sec('Ringkasan'); para(v.ri); }
    if (v.pg) { sec('Pengalaman'); blocks(v.pg); }
    if (v.pd) { sec('Pendidikan'); blocks(v.pd); }
    if (v.sk) { sec('Keahlian'); para(v.sk.split(',').map((s) => s.trim()).filter(Boolean).join(' • ')); }
    if (v.sf) { sec('Sertifikat & organisasi'); v.sf.split('\n').filter(Boolean).forEach((l) => para('• ' + l)); }
    const blob = doc.output('blob'), name = 'CV_' + v.nm.replace(/\s+/g, '_') + '.pdf';
    $('#out').innerHTML = resultRow(name, 0, blob, 0); bindSaves([{ name, blob }]);
  };
}

/* ---------- Kartu nama QR (vCard) ---------- */
function toolVcard() {
  const c = store.get('vcard', {});
  openSheet(`${head('Kartu nama QR')}
    <div class="row"><div><label class="lbl">Nama</label><input class="input" id="n" value="${esc(c.n || '')}"></div><div><label class="lbl">Usaha / jabatan</label><input class="input" id="o" value="${esc(c.o || '')}"></div></div>
    <div class="row"><div><label class="lbl">No. HP / WA</label><input class="input" id="p" inputmode="tel" value="${esc(c.p || '')}"></div><div><label class="lbl">Email</label><input class="input" id="e" value="${esc(c.e || '')}"></div></div>
    <div class="row"><div><label class="lbl">Website / IG</label><input class="input" id="w" value="${esc(c.w || '')}"></div><div><label class="lbl">Alamat</label><input class="input" id="a" value="${esc(c.a || '')}"></div></div>
    <button class="btn primary block" id="go">${I.qr} Buat kartu nama</button><div id="out"></div>
    <div class="note">Orang cukup scan QR untuk langsung menyimpan kontakmu. Cocok di stiker produk, banner, atau meja toko.</div>`);
  $('#go').onclick = async () => {
    const v = {}; ['n', 'o', 'p', 'e', 'w', 'a'].forEach((k) => (v[k] = $('#' + k).value.trim())); store.set('vcard', v);
    if (!v.n) return toast('Isi nama dulu');
    let ph = v.p.replace(/[^\d+]/g, ''); if (ph.startsWith('0')) ph = '+62' + ph.slice(1);
    const vc = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${v.n}`, `N:${v.n};;;;`, v.o && `ORG:${v.o}`, ph && `TEL;TYPE=CELL:${ph}`, v.e && `EMAIL:${v.e}`, v.w && `URL:${v.w}`, v.a && `ADR:;;${v.a};;;;`, 'END:VCARD'].filter(Boolean).join('\n');
    await loadLib('qrcode'); const box = document.createElement('div'); new QRCode(box, { text: vc, width: 600, height: 600, correctLevel: QRCode.CorrectLevel.M }); await sleep(80);
    const cv = document.createElement('canvas'); cv.width = 1050; cv.height = 600; const x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, 1050, 600); g.addColorStop(0, '#7b4dff'); g.addColorStop(0.5, '#3478ff'); g.addColorStop(1, '#14d3c0'); x.fillStyle = g; x.fillRect(0, 0, 1050, 600);
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect ? x.roundRect(620, 90, 400, 420, 28) : x.rect(620, 90, 400, 420); x.fill(); x.drawImage(box.querySelector('canvas'), 640, 110, 360, 360);
    x.fillStyle = '#fff'; x.font = '800 56px system-ui, sans-serif'; x.fillText(v.n, 60, 170); x.font = '500 32px system-ui, sans-serif'; x.globalAlpha = 0.9; x.fillText(v.o, 60, 220);
    x.font = '500 28px system-ui, sans-serif'; [v.p, v.e, v.w, v.a].filter(Boolean).forEach((l, i) => x.fillText(l.slice(0, 34), 60, 330 + i * 46));
    x.globalAlpha = 0.75; x.font = '600 22px system-ui, sans-serif'; x.fillText('Scan untuk simpan kontak', 680, 495);
    const blob = await canvasToBlob(cv, 'image/png'), vcf = new Blob([vc], { type: 'text/vcard' });
    $('#out').innerHTML = `<div class="stage"><img src="${URL.createObjectURL(blob)}"></div><div class="files">${resultRow('kartu_nama.png', 0, blob, 0)}${resultRow(v.n.replace(/\s+/g, '_') + '.vcf', 0, vcf, 1)}</div>`;
    bindSaves([{ name: 'kartu_nama.png', blob }, { name: v.n.replace(/\s+/g, '_') + '.vcf', blob: vcf }]);
  };
}

/* ---------- Kalender Hijriah ---------- */
function toolHijri() {
  openSheet(`${head('Kalender Hijriah')}
    <div class="color-big" id="today" style="font-size:22px"></div>
    <div class="seg" id="md" style="margin-top:12px"><button data-v="m2h" class="on">Masehi → Hijriah</button><button data-v="h2m">Hijriah → Masehi</button></div>
    <div id="f"></div><div class="kv" id="out"></div>
    <div class="note">Kalender Umm al-Qura. Penetapan awal Ramadan/Syawal di Indonesia bisa berbeda 1 hari mengikuti sidang isbat.</div>`);
  const HM = ['Muharram', 'Safar', 'Rabiul Awal', 'Rabiul Akhir', 'Jumadil Awal', 'Jumadil Akhir', 'Rajab', "Sya'ban", 'Ramadan', 'Syawal', 'Zulkaidah', 'Zulhijah'];
  const parts = (d) => { const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d); const g = (t) => +p.find((x) => x.type === t).value; return { d: g('day'), m: g('month'), y: parseInt(p.find((x) => x.type === 'year').value, 10) }; };
  const hs = (d) => { const h = parts(d); return `${h.d} ${HM[h.m - 1]} ${h.y} H`; };
  $('#today').innerHTML = `Hari ini: ${hs(new Date())}<div class="note" style="margin:4px 0 0">${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>`;
  const draw = (m) => {
    if (m === 'm2h') { $('#f').innerHTML = `<label class="lbl">Tanggal Masehi</label><input class="input" type="date" id="dm" value="${todayISO()}">`; const go = () => { const d = new Date($('#dm').value + 'T12:00:00'); $('#out').innerHTML = `<div><span>Hijriah</span><b>${hs(d)}</b></div><div><span>Hari</span><b>${d.toLocaleDateString('id-ID', { weekday: 'long' })}</b></div>`; }; $('#dm').oninput = go; go(); }
    else { const h = parts(new Date()); $('#f').innerHTML = `<div class="row"><div><label class="lbl">Tanggal</label><input class="input" type="number" id="hd" min="1" max="30" value="1"></div><div><label class="lbl">Bulan</label><select class="input" id="hm">${HM.map((n, i) => `<option value="${i + 1}" ${i === 8 ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div><label class="lbl">Tahun H</label><input class="input" type="number" id="hy" value="${h.m > 9 ? h.y + 1 : h.y}"></div></div>`;
      const go = () => { const td = +$('#hd').value, tm = +$('#hm').value, ty = +$('#hy').value; const approx = new Date(((ty - 1389) * 354.367 + (tm - 1) * 29.53 + td - 1) * 864e5 + Date.UTC(1969, 2, 18)); let found = null; for (let k = -60; k <= 60 && !found; k++) { const d = new Date(approx.getTime() + k * 864e5); const p = parts(d); if (p.d === td && p.m === tm && p.y === ty) found = d; } $('#out').innerHTML = found ? `<div><span>Masehi</span><b>${found.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</b></div><div><span>Lagi</span><b>${Math.ceil((found - Date.now()) / 864e5)} hari</b></div>` : '<div><span>Hasil</span><b>Tanggal tidak valid</b></div>'; };
      ['hd', 'hm', 'hy'].forEach((id) => ($('#' + id).oninput = go)); go(); }
  };
  segment($('#md'), draw); draw('m2h');
}

/* ---------- Weton & pasaran Jawa ---------- */
function toolWeton() {
  openSheet(`${head('Weton & pasaran Jawa')}
    <div class="row"><div><label class="lbl">Tanggal lahir</label><input class="input" type="date" id="d1" value="2005-01-01"></div><div><label class="lbl">Tanggal lahir pasangan (opsional)</label><input class="input" type="date" id="d2"></div></div>
    <div class="kv" id="out"></div>
    <div class="note">Perhitungan menurut tradisi kalender Jawa, untuk pengetahuan budaya.</div>`);
  const PAS = ['Legi', 'Pahing', 'Pon', 'Wage', 'Kliwon'], NP = { Legi: 5, Pahing: 9, Pon: 7, Wage: 4, Kliwon: 8 }, HR = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'], NH = [5, 4, 3, 7, 8, 6, 9];
  const ref = Date.UTC(1945, 7, 17); // Jumat Legi
  const weton = (iso) => { const d = new Date(iso + 'T00:00:00Z'); const diff = Math.round((d - ref) / 864e5); const p = PAS[((diff % 5) + 5) % 5], h = d.getUTCDay(); return { h: HR[h], p, n: NH[h] + NP[p] }; };
  const JODOH = ['Pesthi: rukun, tenteram sampai tua', 'Pegat: banyak ujian, perlu saling menguatkan', 'Ratu: dihormati & disegani', 'Jodoh: cocok dan saling menerima', 'Topo: susah di awal, bahagia kemudian', 'Tinari: mudah rezeki', 'Padu: sering beda pendapat tapi tetap bersama', 'Sujanan: perlu menjaga kepercayaan'];
  const calc = () => {
    const a = $('#d1').value && weton($('#d1').value); if (!a) return;
    let html = `<div><span>Weton</span><b>${a.h} ${a.p}</b></div><div><span>Neptu</span><b>${a.n}</b></div>`;
    if ($('#d2').value) { const b = weton($('#d2').value), t = a.n + b.n; html += `<div><span>Weton pasangan</span><b>${b.h} ${b.p} (neptu ${b.n})</b></div><div><span>Jumlah neptu</span><b>${t}</b></div><div><span>Tradisi (sisa ÷8)</span><b>${JODOH[t % 8]}</b></div>`; }
    $('#out').innerHTML = html;
  };
  ['d1', 'd2'].forEach((id) => ($('#' + id).oninput = calc)); calc();
}

/* ---------- Waterpass digital ---------- */
function toolWaterpass() {
  openSheet(`${head('Waterpass digital')}
    <div class="level"><div class="lv-ring"><div class="lv-bubble" id="bb"></div><span class="lv-cross"></span></div></div>
    <div class="tiles" style="margin-top:12px"><div class="tile"><small>Kemiringan depan-belakang</small><b id="bt">–</b></div><div class="tile"><small>Kemiringan kiri-kanan</small><b id="gm">–</b></div></div>
    <button class="btn block" id="cal">Kalibrasi (taruh HP di bidang datar)</button>
    <div class="note" id="st">Taruh HP telentang di atas meja, rak, atau bingkai foto. Butuh sensor gerak HP.</div>`);
  let off = { b: 0, g: 0 }, last = null;
  const on = (e) => {
    if (e.beta == null || !$('#bb')) return; last = e;
    const b = e.beta - off.b, g = e.gamma - off.g, lim = 20;
    $('#bb').style.transform = `translate(${Math.max(-1, Math.min(1, g / lim)) * 70}px, ${Math.max(-1, Math.min(1, b / lim)) * 70}px)`;
    const flat = Math.abs(b) < 0.8 && Math.abs(g) < 0.8;
    $('#bb').classList.toggle('flat', flat);
    $('#bt').textContent = b.toFixed(1) + '°'; $('#gm').textContent = g.toFixed(1) + '°';
    $('#st').textContent = flat ? 'Rata ✓' : 'Belum rata';
  };
  const start = async () => { try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch {} window.addEventListener('deviceorientation', on); };
  $('#cal').onclick = () => { if (last) { off = { b: last.beta, g: last.gamma }; toast('Dikalibrasi'); } else start(); };
  openSheet._close = () => window.removeEventListener('deviceorientation', on);
  start();
  setTimeout(() => { if (!last && $('#st')) $('#st').textContent = 'Sensor tidak terdeteksi. Fitur ini butuh HP dengan sensor gerak.'; }, 2500);
}

/* ---------- Rekam layar ---------- */
function toolScreenRec() {
  openSheet(`${head('Rekam layar')}
    <label class="check"><input type="checkbox" id="mic"> Rekam suara mikrofon juga</label>
    <button class="btn primary block" id="go">${I.video} Mulai rekam</button>
    <div class="note" id="st">Untuk tutorial, presentasi, atau bukti bug. Bekerja di browser komputer (Chrome/Edge). Di aplikasi Android, pakai perekam layar bawaan HP.</div>
    <div id="out"></div>`);
  let rec = null;
  $('#go').onclick = async () => {
    if (rec) { rec.stop(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) { $('#st').textContent = 'Perangkat/browser ini belum mendukung rekam layar. Buka Tveis versi web di komputer.'; return; }
    try {
      const scr = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true });
      if ($('#mic').checked) { try { const m = await navigator.mediaDevices.getUserMedia({ audio: true }); m.getAudioTracks().forEach((t) => scr.addTrack(t)); } catch {} }
      const mime = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((x) => MediaRecorder.isTypeSupported(x));
      const chunks = []; rec = new MediaRecorder(scr, { mimeType: mime }); rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const t0 = Date.now(), iv = setInterval(() => { if ($('#st')) $('#st').textContent = `Merekam… ${fmtTime((Date.now() - t0) / 1000)}`; }, 500);
      rec.onstop = () => { clearInterval(iv); scr.getTracks().forEach((t) => t.stop()); const blob = new Blob(chunks, { type: mime.split(';')[0] }), name = `rekam_layar_${Date.now()}.${mime.startsWith('video/mp4') ? 'mp4' : 'webm'}`; rec = null;
        if (!$('#out')) return; $('#go').innerHTML = `${I.video} Mulai rekam`; $('#st').textContent = 'Selesai.'; $('#out').innerHTML = `<video src="${URL.createObjectURL(blob)}" controls style="width:100%;border-radius:14px;margin-top:10px"></video><div class="files">${resultRow(name, 0, blob, 0)}</div>`; bindSaves([{ name, blob }]); };
      scr.getVideoTracks()[0].onended = () => rec && rec.stop();
      rec.start(1000); $('#go').innerHTML = '⏹ Berhenti';
    } catch (e) { $('#st').textContent = 'Rekam dibatalkan atau tidak diizinkan.'; }
  };
}

/* ---------- Rekam suara ---------- */
function toolVoiceRec() {
  openSheet(`${head('Rekam suara')}
    <div class="speed"><div class="sp-v mono" id="tm">00:00</div><canvas id="vz" width="600" height="80" style="width:100%;height:60px"></canvas></div>
    <button class="btn primary block" id="go">${I.mic} Mulai rekam</button>
    <div class="note" id="st">Untuk rekam kuliah, wawancara, atau voice over. Hasil bisa disimpan sebagai MP3.</div>
    <div class="files" id="out"></div>`);
  let rec = null, stream = null, raf = 0;
  $('#go').onclick = async () => {
    if (rec) { rec.stop(); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { $('#st').textContent = 'Mikrofon tidak bisa dipakai. Di aplikasi Android, buka Tveis versi web di Chrome untuk fitur ini.'; return; }
    const ac = new AudioContext(), an = ac.createAnalyser(); ac.createMediaStreamSource(stream).connect(an); an.fftSize = 512; const buf = new Uint8Array(an.fftSize);
    const vz = $('#vz').getContext('2d'), t0 = Date.now();
    const loop = () => { if (!$('#vz')) return; an.getByteTimeDomainData(buf); vz.clearRect(0, 0, 600, 80); vz.strokeStyle = '#2fd9cb'; vz.lineWidth = 3; vz.beginPath(); buf.forEach((v, i) => { const x = i / buf.length * 600, y = v / 255 * 80; i ? vz.lineTo(x, y) : vz.moveTo(x, y); }); vz.stroke(); const s = Math.floor((Date.now() - t0) / 1000); $('#tm').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; raf = requestAnimationFrame(loop); };
    loop();
    const chunks = []; rec = new MediaRecorder(stream); rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); ac.close(); rec = null;
      if (!$('#out')) return; $('#go').innerHTML = `${I.mic} Rekam lagi`;
      const raw = new Blob(chunks, { type: chunks[0] ? chunks[0].type : 'audio/webm' }), ext = /mp4/.test(raw.type) ? 'm4a' : 'webm', name = 'rekaman_' + Date.now();
      $('#out').innerHTML = `<audio controls src="${URL.createObjectURL(raw)}" style="width:100%"></audio>${resultRow(name + '.' + ext, 0, raw, 0)}<button class="btn block" id="mp3">${I.music} Ubah ke MP3</button>`;
      bindSaves([{ name: name + '.' + ext, blob: raw }]);
      $('#mp3').onclick = async () => { const b = $('#mp3'); busy(b, true, 'Mengubah…'); try { const mp3 = await encodeMp3(await decodeAudioFile(raw), { kbps: 128 }); saveBlob(mp3, name + '.mp3'); } catch (e) { toast(e.message); } busy(b, false); };
    };
    rec.start(500); $('#go').innerHTML = '⏹ Berhenti'; $('#st').textContent = 'Merekam…';
  };
  openSheet._close = () => { if (rec) rec.stop(); };
}

/* ---------- Tagihan listrik ---------- */
function toolElectric() {
  let dev = store.get('listrik', [{ n: 'Kulkas', w: 100, h: 24, q: 1 }, { n: 'Lampu LED', w: 10, h: 8, q: 5 }, { n: 'TV', w: 80, h: 5, q: 1 }, { n: 'Rice cooker', w: 350, h: 2, q: 1 }, { n: 'Charger HP', w: 15, h: 3, q: 3 }]);
  openSheet(`${head('Hitung tagihan listrik')}
    <div class="row"><div><label class="lbl">Golongan / tarif per kWh (Rp)</label><select class="input" id="tr"><option value="415">450 VA subsidi (±415)</option><option value="1352">900 VA (±1.352)</option><option value="1444.7" selected>1.300–2.200 VA (±1.444,70)</option><option value="1699.53">3.500 VA ke atas (±1.699,53)</option></select></div><div><label class="lbl">Atau tarif sendiri</label><input class="input" id="tc" inputmode="decimal" placeholder="Rp/kWh"></div></div>
    <label class="lbl">Perangkat (watt × jam per hari × jumlah)</label><div id="ls"></div>
    <button class="btn sm" id="add" style="margin-top:8px">${I.plus} Tambah perangkat</button>
    <div class="tiles" id="res" style="margin-top:14px"></div>
    <div class="note">Perkiraan. Tarif PLN bisa berubah tiap triwulan; cek tarif terbaru di aplikasi PLN Mobile. Golongan 450 VA nilai di atas sudah disesuaikan.</div>`);
  const calc = () => {
    const tarif = num($('#tc').value) || +$('#tr').value, kwh = dev.reduce((a, d) => a + num(d.w) * num(d.h) * num(d.q) / 1000, 0) * 30;
    $('#res').innerHTML = `<div class="tile"><small>Pemakaian / bulan</small><b>${kwh.toFixed(1).replace('.', ',')} kWh</b></div><div class="tile"><small>Perkiraan tagihan</small><b>${idr(kwh * tarif)}</b><em>+ PPJ & biaya lain di daerahmu</em></div>
      ${dev.length ? `<div class="tile"><small>Paling boros</small><b style="font-size:17px">${esc([...dev].sort((a, b) => num(b.w) * num(b.h) * num(b.q) - num(a.w) * num(a.h) * num(a.q))[0].n)}</b></div>` : ''}`;
    store.set('listrik', dev);
  };
  const draw = () => {
    $('#ls').innerHTML = dev.map((d, i) => `<div class="row" style="align-items:center;margin-top:6px"><input class="input" style="flex:3" data-f="n" data-r="${i}" value="${esc(d.n)}"><input class="input" style="flex:1;min-width:60px" data-f="w" data-r="${i}" value="${d.w}" inputmode="numeric" title="Watt"><input class="input" style="flex:1;min-width:52px" data-f="h" data-r="${i}" value="${d.h}" inputmode="decimal" title="Jam/hari"><input class="input" style="flex:1;min-width:46px" data-f="q" data-r="${i}" value="${d.q}" inputmode="numeric" title="Jumlah"><button class="btn sm danger" data-del="${i}" style="flex:none;min-width:0">${I.x}</button></div>`).join('') + '<div class="note">Kolom: nama · watt · jam/hari · jumlah</div>';
    $$('#ls [data-f]').forEach((el) => (el.oninput = () => { dev[+el.dataset.r][el.dataset.f] = el.value; calc(); }));
    $$('#ls [data-del]').forEach((b) => (b.onclick = () => { dev.splice(+b.dataset.del, 1); draw(); }));
    calc();
  };
  $('#add').onclick = () => { dev.push({ n: 'Perangkat', w: 100, h: 1, q: 1 }); draw(); };
  $('#tr').onchange = calc; $('#tc').oninput = calc;
  draw();
}

/* ---------- Biaya bensin perjalanan ---------- */
function toolFuel() {
  openSheet(`${head('Biaya bensin perjalanan')}
    <div class="row"><div><label class="lbl">Jarak (km)</label><input class="input" id="km" inputmode="decimal" value="120"></div><label class="check" style="align-self:flex-end"><input type="checkbox" id="pp" checked> Pulang-pergi</label></div>
    <div class="row"><div><label class="lbl">Kendaraan</label><select class="input" id="kd"><option value="45">Motor matic (±45 km/L)</option><option value="35">Motor sport (±35 km/L)</option><option value="14" selected>Mobil kecil (±14 km/L)</option><option value="10">Mobil keluarga (±10 km/L)</option><option value="0">Isi sendiri</option></select></div><div><label class="lbl">km per liter</label><input class="input" id="kpl" inputmode="decimal" value="14"></div></div>
    <div class="row"><div><label class="lbl">BBM</label><select class="input" id="bb"><option value="10000">Pertalite (±Rp10.000)</option><option value="12500">Pertamax (±Rp12.500)</option><option value="6800">Solar (±Rp6.800)</option><option value="0">Harga sendiri</option></select></div><div><label class="lbl">Harga per liter</label><input class="input" id="hp" inputmode="numeric" value="10000"></div></div>
    <div class="row"><div><label class="lbl">Tol & parkir (Rp)</label><input class="input" id="tl" inputmode="numeric" value="0"></div><div><label class="lbl">Dibagi berapa orang</label><input class="input" id="or" type="number" min="1" value="1"></div></div>
    <div class="tiles" id="res" style="margin-top:14px"></div>
    <div class="note">Harga BBM & konsumsi hanya perkiraan; sesuaikan dengan harga di SPBU dan kondisi jalan.</div>`);
  const calc = () => {
    const km = num($('#km').value) * ($('#pp').checked ? 2 : 1), l = km / Math.max(1, num($('#kpl').value)), biaya = l * num($('#hp').value) + num($('#tl').value), o = Math.max(1, num($('#or').value));
    $('#res').innerHTML = `<div class="tile"><small>Bensin dibutuhkan</small><b>${l.toFixed(1).replace('.', ',')} L</b><em>${km} km</em></div><div class="tile"><small>Total biaya</small><b>${idr(biaya)}</b></div>${o > 1 ? `<div class="tile"><small>Per orang</small><b>${idr(biaya / o)}</b></div>` : ''}`;
  };
  $('#kd').onchange = () => { if (+$('#kd').value) $('#kpl').value = $('#kd').value; calc(); };
  $('#bb').onchange = () => { if (+$('#bb').value) $('#hp').value = $('#bb').value; calc(); };
  ['km', 'pp', 'kpl', 'hp', 'tl', 'or'].forEach((id) => ($('#' + id).oninput = calc));
  calc();
}

/* ---------- Patungan / split bill ---------- */
function toolSplitBill() {
  let ppl = store.get('split', [{ n: 'Aku', v: 35000 }, { n: 'Budi', v: 42000 }, { n: 'Citra', v: 28000 }]);
  openSheet(`${head('Patungan / split bill')}
    <label class="lbl">Pesanan tiap orang (sebelum pajak)</label><div id="ls"></div>
    <button class="btn sm" id="add" style="margin-top:8px">${I.plus} Tambah orang</button>
    <div class="row"><div><label class="lbl">Pajak / PB1 (%)</label><input class="input" id="tx" inputmode="decimal" value="10"></div><div><label class="lbl">Service (%)</label><input class="input" id="sv" inputmode="decimal" value="5"></div></div>
    <div class="row"><div><label class="lbl">Ongkir / biaya bersama (Rp)</label><input class="input" id="sh" inputmode="numeric" value="0"></div><div><label class="lbl">Diskon / voucher (Rp)</label><input class="input" id="dc" inputmode="numeric" value="0"></div></div>
    <div class="kv" id="res"></div>
    <button class="btn primary block" id="cp">${I.copy} Salin rincian untuk grup</button>`);
  const calc = () => {
    const sub = ppl.reduce((a, p) => a + num(p.v), 0) || 1, tx = num($('#tx').value) / 100, sv = num($('#sv').value) / 100, sh = num($('#sh').value), dc = num($('#dc').value);
    const total = sub * (1 + tx + sv) + sh - dc;
    const rows = ppl.map((p) => { const share = num(p.v) / sub; return [p.n, num(p.v) * (1 + tx + sv) + (sh - dc) * share]; });
    $('#res').innerHTML = rows.map(([n, v]) => `<div><span>${esc(n)}</span><b>${idr(Math.ceil(v / 100) * 100)}</b></div>`).join('') + `<div><span><b>Total</b></span><b>${idr(total)}</b></div>`;
    calc.txt = `Patungan (pajak ${$('#tx').value}%, service ${$('#sv').value}%):\n` + rows.map(([n, v]) => `• ${n}: ${idr(Math.ceil(v / 100) * 100)}`).join('\n') + `\nTotal: ${idr(total)}`;
    store.set('split', ppl);
  };
  const draw = () => {
    $('#ls').innerHTML = ppl.map((p, i) => `<div class="row" style="align-items:center;margin-top:6px"><input class="input" style="flex:2" data-f="n" data-r="${i}" value="${esc(p.n)}"><input class="input mono" style="flex:2" data-f="v" data-r="${i}" value="${p.v}" inputmode="numeric"><button class="btn sm danger" data-del="${i}" style="flex:none;min-width:0">${I.x}</button></div>`).join('');
    $$('#ls [data-f]').forEach((el) => (el.oninput = () => { ppl[+el.dataset.r][el.dataset.f] = el.value; calc(); }));
    $$('#ls [data-del]').forEach((b) => (b.onclick = () => { ppl.splice(+b.dataset.del, 1); draw(); }));
    calc();
  };
  $('#add').onclick = () => { ppl.push({ n: 'Teman ' + (ppl.length + 1), v: 0 }); draw(); };
  ['tx', 'sv', 'sh', 'dc'].forEach((id) => ($('#' + id).oninput = calc));
  $('#cp').onclick = () => copyText(calc.txt || '');
  draw();
}
