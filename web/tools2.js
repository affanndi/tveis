/* =========================================================
 * TVEIS — alat untuk pelajar, mahasiswa, dan UMKM
 * (dimuat sebelum tools.js; pembantu seperti head/dropZone/loadLib
 *  dari tools.js dipakai saat alat dibuka)
 * ========================================================= */
'use strict';

const idr = (n) => 'Rp' + Math.round(+n || 0).toLocaleString('id-ID');
const num = (v) => { const x = parseFloat(String(v).replace(/\./g, '').replace(',', '.')); return isNaN(x) ? 0 : x; };
const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const fmtTgl = (iso) => (iso ? new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
function beep(times = 3) {
  try {
    const a = new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = a.createOscillator(), g = a.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(a.destination);
      const t = a.currentTime + i * 0.35; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.start(t); o.stop(t + 0.3);
    }
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  } catch {}
}

/* ---------- angka ke terbilang (Indonesia) ---------- */
function terbilang(n) {
  n = Math.floor(Math.abs(+n || 0));
  const s = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  const f = (x) => {
    if (x < 12) return s[x];
    if (x < 20) return f(x - 10) + ' belas';
    if (x < 100) return f(Math.floor(x / 10)) + ' puluh' + (x % 10 ? ' ' + f(x % 10) : '');
    if (x < 200) return 'seratus' + (x - 100 ? ' ' + f(x - 100) : '');
    if (x < 1000) return f(Math.floor(x / 100)) + ' ratus' + (x % 100 ? ' ' + f(x % 100) : '');
    if (x < 2000) return 'seribu' + (x - 1000 ? ' ' + f(x - 1000) : '');
    const u = [[1e12, 'triliun'], [1e9, 'miliar'], [1e6, 'juta'], [1e3, 'ribu']];
    for (const [v, w] of u) if (x >= v) return f(Math.floor(x / v)) + ' ' + w + (x % v ? ' ' + f(x % v) : '');
    return '';
  };
  return n === 0 ? 'nol' : f(n).replace(/\s+/g, ' ').trim();
}
const cap = (t) => t.replace(/(^|\s)\S/g, (m) => m.toUpperCase());

/* =========================================================
 * PELAJAR & MAHASISWA
 * ========================================================= */

/* ---------- Foto ke teks (OCR) ---------- */
function toolOcr() {
  openSheet(`${head('Foto ke teks (OCR)')}
    ${dropZone('image/*', true, 'Pilih foto catatan, buku, atau papan tulis')}
    <div class="row"><div><label class="lbl">Bahasa teks</label><select class="input" id="lg"><option value="ind+eng">Indonesia + Inggris</option><option value="ind">Indonesia</option><option value="eng">Inggris</option><option value="ara">Arab</option></select></div></div>
    <div class="note">Pertama kali dipakai, aplikasi mengunduh data pengenal huruf (±10 MB). Hasil terbaik untuk teks cetak yang lurus & terang.</div>
    <div class="progress" id="prog"><div></div></div><div class="note" id="st"></div>
    <div id="out"></div>`);
  bindDrop(async (files) => {
    const st = $('#st'); setProg(0.02); $('#out').innerHTML = '';
    try {
      st.textContent = 'Memuat mesin OCR…';
      await loadLib('tesseract');
      const worker = await Tesseract.createWorker($('#lg').value, 1, { logger: (m) => { if (m.status === 'recognizing text') setProg(m.progress); st.textContent = ({ 'loading language traineddata': 'Mengunduh data bahasa…', 'recognizing text': 'Membaca teks…' })[m.status] || st.textContent; } });
      let all = '';
      for (let i = 0; i < files.length; i++) {
        st.textContent = `Membaca foto ${i + 1} dari ${files.length}…`;
        const { data } = await worker.recognize(files[i]);
        all += (files.length > 1 ? `--- ${files[i].name} ---\n` : '') + data.text.trim() + '\n\n';
      }
      await worker.terminate();
      setProg(1); st.textContent = 'Selesai. Periksa lagi hasilnya, OCR bisa keliru di huruf yang mirip.';
      $('#out').innerHTML = `<textarea class="input" id="tx" rows="12" style="margin-top:12px">${esc(all.trim())}</textarea>
        <div class="row" style="margin-top:10px"><button class="btn primary" id="cp">${I.copy} Salin teks</button><button class="btn" id="sv">${I.download} Simpan .txt</button></div>`;
      $('#cp').onclick = () => copyText($('#tx').value);
      $('#sv').onclick = () => saveBlob(new Blob([$('#tx').value], { type: 'text/plain' }), 'ocr_' + Date.now() + '.txt');
    } catch (e) { st.textContent = ''; $('#out').innerHTML = `<div class="err">${esc(e.message || 'OCR gagal. Cek koneksi internet.')}</div>`; }
  });
}

/* ---------- Scan dokumen ---------- */
function toolScanDoc() {
  openSheet(`${head('Scan dokumen')}
    ${dropZone('image/*', true, 'Foto lembar tugas / dokumen (bisa banyak)')}
    <label class="lbl">Mode</label>
    <div class="seg" id="md"><button data-v="color">Warna jernih</button><button data-v="gray" class="on">Abu-abu</button><button data-v="bw">Hitam-putih</button></div>
    <div class="row"><div><label class="lbl">Simpan sebagai</label><select class="input" id="fmt"><option value="pdf">PDF (A4)</option><option value="jpg">Gambar JPG</option></select></div></div>
    <div class="thumbs" id="pv"></div>
    <button class="btn primary block hidden" id="go">${I.file} Buat hasil scan</button>
    <div class="progress" id="prog"><div></div></div>
    <div class="files" id="out"></div>`);
  let files = [];
  const getMd = segment($('#md'), () => preview());
  const enhance = async (f, mode, max = 2200) => {
    const img = await loadImage(f), s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
    // perkirakan pencahayaan latar dengan blur besar, lalu ratakan (hilangkan bayangan)
    const bg = document.createElement('canvas'); bg.width = w; bg.height = h;
    const bx = bg.getContext('2d', { willReadFrequently: true }); bx.filter = `blur(${Math.round(Math.max(w, h) / 40)}px)`; bx.drawImage(c, 0, 0);
    const okBlur = bx.filter !== 'none';
    const A = x.getImageData(0, 0, w, h), B = bx.getImageData(0, 0, w, h), d = A.data, b = B.data;
    for (let i = 0; i < d.length; i += 4) {
      for (let k = 0; k < 3; k++) { const v = okBlur ? Math.min(255, d[i + k] / Math.max(1, b[i + k]) * 245) : d[i + k]; d[i + k] = v; }
      if (mode !== 'color') {
        let g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        g = mode === 'bw' ? (g > 170 ? 255 : g < 110 ? 0 : (g - 110) * 4.25) : Math.min(255, Math.max(0, (g - 40) * 1.25));
        d[i] = d[i + 1] = d[i + 2] = g;
      } else for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, Math.max(0, (d[i + k] - 20) * 1.12));
    }
    x.putImageData(A, 0, 0); URL.revokeObjectURL(img.src);
    return c;
  };
  const preview = async () => {
    if (!files.length) return;
    $('#pv').innerHTML = ''; $('#go').classList.remove('hidden');
    for (const f of files.slice(0, 12)) { const c = await enhance(f, getMd(), 360); $('#pv').insertAdjacentHTML('beforeend', `<div class="pg"><img src="${c.toDataURL('image/jpeg', 0.7)}"></div>`); }
  };
  bindDrop((fs) => { files = fs; preview(); });
  $('#go').onclick = async () => {
    const btn = $('#go'); busy(btn, true, 'Memproses…'); setProg(0.02);
    try {
      const outs = [], mode = getMd();
      if ($('#fmt').value === 'pdf') {
        await loadLib('jspdf');
        const doc = new jspdf.jsPDF({ unit: 'pt', format: 'a4' });
        for (let i = 0; i < files.length; i++) {
          const c = await enhance(files[i], mode);
          if (i) doc.addPage('a4', 'p');
          const pw = 595.28, ph = 841.89, r = Math.min((pw - 24) / c.width, (ph - 24) / c.height);
          doc.addImage(c.toDataURL('image/jpeg', mode === 'bw' ? 0.6 : 0.75), 'JPEG', (pw - c.width * r) / 2, (ph - c.height * r) / 2, c.width * r, c.height * r, undefined, 'FAST');
          setProg((i + 1) / files.length);
        }
        outs.push({ name: 'scan_' + Date.now() + '.pdf', blob: doc.output('blob') });
      } else {
        for (let i = 0; i < files.length; i++) { const c = await enhance(files[i], mode); outs.push({ name: baseName(files[i].name) + '_scan.jpg', blob: await canvasToBlob(c, 'image/jpeg', 0.85), before: files[i].size }); setProg((i + 1) / files.length); }
      }
      $('#out').innerHTML = outs.map((o, i) => resultRow(o.name, o.before || 0, o.blob, i)).join('') + (outs.length > 1 ? `<button class="btn primary block" id="saveAll">${I.download} Simpan semua</button>` : '');
      bindSaves(outs);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    busy(btn, false);
  };
}

/* ---------- Kalkulator IPK / IPS ---------- */
const BOBOT = { A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, D: 1, E: 0 };
function toolIpk() {
  let rows = store.get('ipkRows', [{ n: '', s: 3, g: 'A' }, { n: '', s: 2, g: 'B+' }, { n: '', s: 3, g: 'B' }]);
  const prev = store.get('ipkPrev', { ipk: '', sks: '' });
  openSheet(`${head('Kalkulator IPK')}
    <div class="note">Isi mata kuliah semester ini. Bobot nilai memakai skala umum 4.00 (A=4, A-=3,7, B+=3,3, B=3, B-=2,7, C+=2,3, C=2, D=1, E=0).</div>
    <div id="rw" style="margin-top:10px"></div>
    <button class="btn sm" id="add" style="margin-top:8px">${I.plus} Tambah mata kuliah</button>
    <div class="card-h" style="margin-top:18px">${I.chart}<b>IPK sebelumnya (opsional)</b></div>
    <div class="row"><div><label class="lbl">IPK sampai semester lalu</label><input class="input" id="pi" inputmode="decimal" placeholder="mis. 3,45" value="${esc(prev.ipk)}"></div>
      <div><label class="lbl">Total SKS sebelumnya</label><input class="input" id="ps" inputmode="numeric" placeholder="mis. 84" value="${esc(prev.sks)}"></div></div>
    <div class="tiles" id="res" style="margin-top:14px"></div>`);
  const calc = () => {
    let sks = 0, mutu = 0;
    rows.forEach((r) => { const s = +r.s || 0; sks += s; mutu += s * (BOBOT[r.g] ?? 0); });
    const ips = sks ? mutu / sks : 0;
    const pi = num($('#pi').value), ps = num($('#ps').value);
    const tot = ps + sks, ipk = tot ? (pi * ps + mutu) / tot : 0;
    const pred = (v) => (v >= 3.51 ? 'Dengan pujian (cumlaude)*' : v >= 3.01 ? 'Sangat memuaskan' : v >= 2.76 ? 'Memuaskan' : v >= 2 ? 'Cukup' : 'Kurang');
    $('#res').innerHTML = `<div class="tile"><small>IPS semester ini</small><b>${ips.toFixed(2).replace('.', ',')}</b><em>${sks} SKS</em></div>
      <div class="tile"><small>IPK kumulatif</small><b>${(ps ? ipk : ips).toFixed(2).replace('.', ',')}</b><em>${tot} SKS total</em></div>
      <div class="tile"><small>Predikat</small><b style="font-size:16px">${pred(ps ? ipk : ips)}</b><em>*aturan kampus bisa berbeda</em></div>`;
    store.set('ipkRows', rows); store.set('ipkPrev', { ipk: $('#pi').value, sks: $('#ps').value });
  };
  const draw = () => {
    $('#rw').innerHTML = rows.map((r, i) => `<div class="row" style="align-items:center;margin-top:6px">
      <input class="input" style="flex:3" data-f="n" data-r="${i}" placeholder="Mata kuliah ${i + 1}" value="${esc(r.n)}">
      <select class="input" style="flex:1;min-width:76px" data-f="s" data-r="${i}">${[1, 2, 3, 4, 5, 6].map((x) => `<option ${+r.s === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <select class="input" style="flex:1;min-width:76px" data-f="g" data-r="${i}">${Object.keys(BOBOT).map((g) => `<option ${r.g === g ? 'selected' : ''}>${g}</option>`).join('')}</select>
      <button class="btn sm danger" data-del="${i}" style="flex:none;min-width:0">${I.x}</button></div>`).join('');
    $$('#rw [data-f]').forEach((el) => (el.oninput = el.onchange = () => { rows[+el.dataset.r][el.dataset.f] = el.value; calc(); }));
    $$('#rw [data-del]').forEach((b) => (b.onclick = () => { rows.splice(+b.dataset.del, 1); if (!rows.length) rows.push({ n: '', s: 3, g: 'A' }); draw(); }));
    calc();
  };
  $('#add').onclick = () => { rows.push({ n: '', s: 3, g: 'A' }); draw(); };
  ['pi', 'ps'].forEach((id) => ($('#' + id).oninput = calc));
  draw();
}

/* ---------- Daftar pustaka / sitasi ---------- */
function parseAuthors(txt) {
  return txt.split(/\n|;/).map((a) => a.trim()).filter(Boolean).map((a) => {
    if (a.includes(',')) { const [l, f] = a.split(',').map((x) => x.trim()); return { last: l, first: f || '' }; }
    const p = a.split(/\s+/); return { last: p.pop(), first: p.join(' ') };
  });
}
const initials = (f) => f.split(/[\s-]+/).filter(Boolean).map((x) => x[0].toUpperCase() + '.').join(' ');
function formatCitation(style, d) {
  const A = parseAuthors(d.authors), it = (t) => (t ? `<i>${esc(t)}</i>` : '');
  const e = esc, yr = d.year || 't.t.', url = d.doi ? `https://doi.org/${d.doi.replace(/^https?:\/\/doi.org\//, '')}` : d.url;
  const acc = d.access ? fmtTgl(d.access) : '';
  const join = (arr, last) => (arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + last + arr[arr.length - 1]);
  let au;
  if (style === 'apa') au = join(A.map((a) => `${e(a.last)}, ${e(initials(a.first))}`), ', &amp; ');
  else if (style === 'ieee') au = join(A.map((a) => `${e(initials(a.first))} ${e(a.last)}`), ', and ');
  else if (style === 'harvard') au = join(A.map((a) => `${e(a.last)}, ${e(initials(a.first))}`), ' and ');
  else au = A.length > 2 ? `${e(A[0].last)}, ${e(A[0].first)}, et al` : join(A.map((a, i) => (i ? `${e(a.first)} ${e(a.last)}` : `${e(a.last)}, ${e(a.first)}`)), ', and ');
  if (!au) au = e(d.publisher || d.site || 'Anonim');
  const pg = d.pages ? (style === 'ieee' ? `pp. ${e(d.pages)}` : e(d.pages)) : '';
  if (d.type === 'book') {
    if (style === 'apa') return `${au} (${e(yr)}). ${it(d.title)}${d.edition ? ` (${e(d.edition)} ed.)` : ''}. ${e(d.publisher)}.`;
    if (style === 'ieee') return `${au}, ${it(d.title)}${d.edition ? `, ${e(d.edition)} ed` : ''}. ${e(d.city ? d.city + ': ' : '')}${e(d.publisher)}, ${e(yr)}.`;
    if (style === 'harvard') return `${au} (${e(yr)}) ${it(d.title)}${d.edition ? `. ${e(d.edition)} edn` : ''}. ${e(d.city ? d.city + ': ' : '')}${e(d.publisher)}.`;
    return `${au}. ${it(d.title)}. ${e(d.publisher)}, ${e(yr)}.`;
  }
  if (d.type === 'journal') {
    const vn = `${e(d.volume)}${d.issue ? `(${e(d.issue)})` : ''}`;
    if (style === 'apa') return `${au} (${e(yr)}). ${e(d.title)}. ${it(d.journal)}${d.volume ? `, <i>${e(d.volume)}</i>${d.issue ? `(${e(d.issue)})` : ''}` : ''}${pg ? `, ${pg}` : ''}.${url ? ` ${e(url)}` : ''}`;
    if (style === 'ieee') return `${au}, "${e(d.title)}," ${it(d.journal)}${d.volume ? `, vol. ${e(d.volume)}` : ''}${d.issue ? `, no. ${e(d.issue)}` : ''}${pg ? `, ${pg}` : ''}, ${e(yr)}${d.doi ? `, doi: ${e(d.doi)}` : ''}.`;
    if (style === 'harvard') return `${au} (${e(yr)}) '${e(d.title)}', ${it(d.journal)}${d.volume ? `, ${vn}` : ''}${pg ? `, pp. ${e(d.pages)}` : ''}.${url ? ` Available at: ${e(url)}` : ''}`;
    return `${au}. "${e(d.title)}." ${it(d.journal)}${d.volume ? `, vol. ${e(d.volume)}` : ''}${d.issue ? `, no. ${e(d.issue)}` : ''}, ${e(yr)}${pg ? `, pp. ${e(d.pages)}` : ''}.`;
  }
  // website
  if (style === 'apa') return `${au} (${e(yr)}). ${it(d.title)}. ${e(d.site || '')}${d.site ? '. ' : ''}${e(url || '')}`;
  if (style === 'ieee') return `${au}, "${e(d.title)}," ${it(d.site)}, ${e(yr)}. [Online]. Available: ${e(url || '')}${acc ? ` (diakses ${e(acc)})` : ''}.`;
  if (style === 'harvard') return `${au} (${e(yr)}) ${it(d.title)}. Available at: ${e(url || '')}${acc ? ` (Accessed: ${e(acc)})` : ''}.`;
  return `${au}. "${e(d.title)}." ${it(d.site)}, ${e(yr)}, ${e(url || '')}.`;
}
function toolCitation() {
  let list = store.get('refs', []);
  openSheet(`${head('Daftar pustaka')}
    <div class="seg" id="ty"><button data-v="book" class="on">Buku</button><button data-v="journal">Jurnal</button><button data-v="web">Website</button></div>
    <label class="lbl">Penulis (satu per baris, "Nama Belakang, Nama Depan")</label>
    <textarea class="input" id="au" rows="2" placeholder="Fandy, Azzam&#10;Lestari, Dewi Ayu"></textarea>
    <div class="row"><div style="flex:3"><label class="lbl">Judul</label><input class="input" id="ti"></div><div><label class="lbl">Tahun</label><input class="input" id="yr" inputmode="numeric" maxlength="4"></div></div>
    <div data-t="book"><div class="row"><div><label class="lbl">Penerbit</label><input class="input" id="pu"></div><div><label class="lbl">Kota terbit</label><input class="input" id="ci"></div><div><label class="lbl">Edisi</label><input class="input" id="ed" placeholder="mis. 2nd"></div></div></div>
    <div data-t="journal" class="hidden"><div class="row"><div style="flex:2"><label class="lbl">Nama jurnal</label><input class="input" id="jo"></div><div><label class="lbl">Volume</label><input class="input" id="vo"></div><div><label class="lbl">Nomor</label><input class="input" id="is"></div></div>
      <div class="row"><div><label class="lbl">Halaman</label><input class="input" id="pg" placeholder="12–25"></div><div style="flex:2"><label class="lbl">DOI</label><input class="input" id="doi" placeholder="10.xxxx/xxxxx"></div></div></div>
    <div data-t="web" class="hidden"><div class="row"><div><label class="lbl">Nama situs</label><input class="input" id="si"></div><div><label class="lbl">Tanggal akses</label><input class="input" type="date" id="ac" value="${todayISO()}"></div></div>
      <label class="lbl">URL</label><input class="input" id="ur" placeholder="https://"></div>
    <label class="lbl">Gaya</label>
    <div class="seg" id="sy"><button data-v="apa" class="on">APA 7</button><button data-v="ieee">IEEE</button><button data-v="harvard">Harvard</button><button data-v="mla">MLA</button></div>
    <div class="cite-out" id="out"></div>
    <div class="row" style="margin-top:10px"><button class="btn" id="cp">${I.copy} Salin</button><button class="btn primary" id="add">${I.plus} Tambah ke daftar</button></div>
    <div id="lst"></div>`);
  let ty = 'book';
  const getSy = segment($('#sy'), () => { upd(); drawList(); });
  segment($('#ty'), (v) => { ty = v; $$('#sheetBody [data-t]').forEach((el) => el.classList.toggle('hidden', el.dataset.t !== v)); upd(); });
  const data = () => ({ type: ty, authors: $('#au').value, title: $('#ti').value.trim(), year: $('#yr').value.trim(), publisher: $('#pu').value.trim(), city: $('#ci').value.trim(), edition: $('#ed').value.trim(),
    journal: $('#jo').value.trim(), volume: $('#vo').value.trim(), issue: $('#is').value.trim(), pages: $('#pg').value.trim(), doi: $('#doi').value.trim(), site: $('#si').value.trim(), access: $('#ac').value, url: $('#ur').value.trim() });
  const plain = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; };
  const upd = () => { $('#out').innerHTML = data().title ? formatCitation(getSy(), data()) : '<span style="color:var(--faint)">Hasil sitasi muncul di sini…</span>'; };
  const drawList = () => {
    const sy = getSy(), items = list.map((d) => formatCitation(sy, d));
    const order = items.map((h, i) => [h, i]);
    if (sy !== 'ieee') order.sort((a, b) => plain(a[0]).localeCompare(plain(b[0]), 'id'));
    $('#lst').innerHTML = list.length ? `<div class="sec-head"><div class="section-title">Daftar pustaka (${list.length})</div><button class="link-btn" id="cpAll">Salin semua</button></div>
      <div class="cite-list">${order.map(([h, i], k) => `<div class="cite-item"><span>${sy === 'ieee' ? `[${k + 1}] ` : ''}${h}</span><button class="btn sm danger" data-rm="${i}" style="flex:none;min-width:0">${I.x}</button></div>`).join('')}</div>` : '';
    const ca = $('#cpAll'); if (ca) ca.onclick = () => copyText(order.map(([h], k) => (sy === 'ieee' ? `[${k + 1}] ` : '') + plain(h)).join('\n'));
    $$('#lst [data-rm]').forEach((b) => (b.onclick = () => { list.splice(+b.dataset.rm, 1); store.set('refs', list); drawList(); }));
  };
  $$('#sheetBody input, #sheetBody textarea').forEach((el) => el.addEventListener('input', upd));
  $('#cp').onclick = () => copyText(plain($('#out').innerHTML));
  $('#add').onclick = () => { const d = data(); if (!d.title) return toast('Isi judul dulu'); list.push(d); store.set('refs', list); drawList(); toast('Ditambahkan ke daftar'); };
  upd(); drawList();
}

/* ---------- Timer belajar (Pomodoro) ---------- */
const Pomo = { left: 25 * 60, phase: 'fokus', run: false, round: 0, t: null, cfg: { f: 25, s: 5, l: 15 } };
function toolPomodoro() {
  openSheet(`${head('Timer belajar')}
    <div class="pomo"><div class="pomo-ph" id="ph"></div><div class="pomo-t mono" id="tm"></div><div class="note" id="rd"></div></div>
    <div class="row"><button class="btn primary" id="go"></button><button class="btn" id="rs">${I.refresh} Ulang</button><button class="btn" id="sk">Lewati</button></div>
    <div class="row"><div><label class="lbl">Fokus (menit)</label><input class="input" type="number" id="cf" min="1" max="120" value="${Pomo.cfg.f}"></div>
      <div><label class="lbl">Istirahat</label><input class="input" type="number" id="cs" min="1" max="60" value="${Pomo.cfg.s}"></div>
      <div><label class="lbl">Istirahat panjang</label><input class="input" type="number" id="cl" min="1" max="60" value="${Pomo.cfg.l}"></div></div>
    <div class="note">Teknik Pomodoro: fokus 25 menit, istirahat 5 menit, setiap 4 putaran istirahat panjang. Timer tetap jalan walau lembar ini ditutup (selama aplikasi terbuka).</div>`);
  const draw = () => {
    if (!$('#tm')) return;
    $('#tm').textContent = `${String(Math.floor(Pomo.left / 60)).padStart(2, '0')}:${String(Pomo.left % 60).padStart(2, '0')}`;
    $('#ph').textContent = Pomo.phase === 'fokus' ? 'Waktunya fokus' : Pomo.phase === 'panjang' ? 'Istirahat panjang' : 'Istirahat sebentar';
    $('#ph').className = 'pomo-ph ' + Pomo.phase;
    $('#rd').textContent = `Putaran selesai: ${Pomo.round}`;
    $('#go').innerHTML = Pomo.run ? `${I.timer} Jeda` : `${I.play} Mulai`;
  };
  const next = () => {
    if (Pomo.phase === 'fokus') { Pomo.round++; Pomo.phase = Pomo.round % 4 === 0 ? 'panjang' : 'istirahat'; }
    else Pomo.phase = 'fokus';
    Pomo.left = (Pomo.phase === 'fokus' ? Pomo.cfg.f : Pomo.phase === 'panjang' ? Pomo.cfg.l : Pomo.cfg.s) * 60;
  };
  const tick = () => {
    if (--Pomo.left <= 0) { next(); beep(); toast(Pomo.phase === 'fokus' ? 'Istirahat selesai, ayo fokus lagi!' : 'Kerja bagus! Waktunya istirahat.', 4000); }
    document.title = Pomo.run ? `${String(Math.floor(Pomo.left / 60)).padStart(2, '0')}:${String(Pomo.left % 60).padStart(2, '0')} · Tveis` : 'Tveis';
    draw();
  };
  $('#go').onclick = () => { Pomo.run = !Pomo.run; clearInterval(Pomo.t); if (Pomo.run) Pomo.t = setInterval(tick, 1000); else document.title = 'Tveis'; draw(); };
  $('#rs').onclick = () => { Pomo.run = false; clearInterval(Pomo.t); Pomo.phase = 'fokus'; Pomo.left = Pomo.cfg.f * 60; Pomo.round = 0; document.title = 'Tveis'; draw(); };
  $('#sk').onclick = () => { next(); draw(); };
  [['cf', 'f'], ['cs', 's'], ['cl', 'l']].forEach(([id, k]) => ($('#' + id).onchange = () => { Pomo.cfg[k] = Math.max(1, +$('#' + id).value || 1); if (!Pomo.run && Pomo.phase === 'fokus' && k === 'f') Pomo.left = Pomo.cfg.f * 60; draw(); }));
  draw();
}

/* ---------- Konversi satuan ---------- */
const UNITS = {
  Panjang: { km: 1000, hm: 100, dam: 10, m: 1, dm: 0.1, cm: 0.01, mm: 0.001, mil: 1609.344, yard: 0.9144, kaki: 0.3048, inci: 0.0254 },
  Berat: { ton: 1e6, kuintal: 1e5, kg: 1000, hg: 100, ons: 100, dag: 10, g: 1, mg: 0.001, pon: 453.59237 },
  Luas: { 'km²': 1e6, ha: 1e4, are: 100, 'm²': 1, 'dm²': 0.01, 'cm²': 1e-4, 'mm²': 1e-6, tumbak: 14, bata: 14 },
  Volume: { 'm³': 1000, kl: 1000, hl: 100, dal: 10, liter: 1, dl: 0.1, cl: 0.01, ml: 0.001, 'cm³': 0.001, galon: 3.78541 },
  Kecepatan: { 'km/jam': 1 / 3.6, 'm/s': 1, 'mil/jam': 0.44704, knot: 0.514444 },
  Waktu: { tahun: 31536000, bulan: 2628000, minggu: 604800, hari: 86400, jam: 3600, menit: 60, detik: 1 },
  Data: { TB: 1e12, GB: 1e9, MB: 1e6, KB: 1e3, B: 1, bit: 0.125 },
  Suhu: { '°C': 'c', '°F': 'f', K: 'k', '°R': 'r' }
};
function toolUnits() {
  openSheet(`${head('Konversi satuan')}
    <div class="filter-chips" id="cat" style="flex-wrap:wrap">${Object.keys(UNITS).map((k, i) => `<button data-k="${k}" class="${i ? '' : 'on'}">${k}</button>`).join('')}</div>
    <div class="row" style="margin-top:12px"><div style="flex:2"><label class="lbl">Nilai</label><input class="input" id="v" inputmode="decimal" value="1"></div><div><label class="lbl">Dari</label><select class="input" id="fr"></select></div></div>
    <div class="kv" id="out"></div>`);
  let cat = 'Panjang';
  const toC = { c: (v) => v, f: (v) => (v - 32) * 5 / 9, k: (v) => v - 273.15, r: (v) => v * 5 / 4 }, fromC = { c: (v) => v, f: (v) => v * 9 / 5 + 32, k: (v) => v + 273.15, r: (v) => v * 4 / 5 };
  const fmt = (x) => (Math.abs(x) >= 1e-4 && Math.abs(x) < 1e12 ? +x.toPrecision(10) : x.toExponential(4)).toLocaleString('id-ID', { maximumFractionDigits: 8 });
  const calc = () => {
    const v = num($('#v').value), u = UNITS[cat], from = $('#fr').value;
    $('#out').innerHTML = Object.keys(u).map((k) => {
      const r = cat === 'Suhu' ? fromC[u[k]](toC[u[from]](v)) : v * u[from] / u[k];
      return `<div${k === from ? ' style="opacity:.55"' : ''}><span>${k}</span><b class="mono">${fmt(r)}</b></div>`;
    }).join('');
  };
  const setCat = (k) => { cat = k; $('#fr').innerHTML = Object.keys(UNITS[k]).map((u) => `<option>${u}</option>`).join(''); if (k === 'Panjang') $('#fr').value = 'm'; calc(); };
  $$('#cat button').forEach((b) => (b.onclick = () => { $$('#cat button').forEach((x) => x.classList.toggle('on', x === b)); setCat(b.dataset.k); }));
  $('#v').oninput = calc; $('#fr').onchange = calc;
  setCat('Panjang');
}

/* ---------- Tanda tangan digital ---------- */
function toolSignature() {
  openSheet(`${head('Tanda tangan digital')}
    <div class="sig-wrap"><canvas id="sg"></canvas><span class="sig-line"></span></div>
    <div class="row" style="margin-top:10px">
      <div class="seg" id="col" style="flex:2"><button data-v="#111111" class="on">Hitam</button><button data-v="#1d3fbf">Biru</button></div>
      <div class="seg" id="wd" style="flex:2"><button data-v="2">Tipis</button><button data-v="3.5" class="on">Sedang</button><button data-v="5.5">Tebal</button></div></div>
    <div class="row" style="margin-top:10px"><button class="btn" id="un">${I.rotate} Urungkan</button><button class="btn" id="cl">${I.trash} Hapus</button><button class="btn primary" id="sv">${I.download} Simpan PNG</button></div>
    <div class="note">PNG berlatar transparan, bisa ditempel ke Word/PDF. Gunakan tanda tanganmu sendiri secara bertanggung jawab.</div>`);
  const cv = $('#sg'), wrap = cv.parentElement, dpr = 2;
  cv.width = wrap.clientWidth * dpr; cv.height = 220 * dpr;
  const x = cv.getContext('2d'); x.lineCap = x.lineJoin = 'round';
  let strokes = [], cur = null;
  const getCol = segment($('#col'), () => {}), getW = segment($('#wd'), () => {});
  const redraw = () => {
    x.clearRect(0, 0, cv.width, cv.height);
    for (const s of strokes) {
      x.strokeStyle = s.c; x.beginPath();
      s.p.forEach((p, i) => { x.lineWidth = s.w * dpr * (0.7 + p[2] * 0.6); if (!i) x.moveTo(p[0], p[1]); else { const q = s.p[i - 1]; x.quadraticCurveTo(q[0], q[1], (q[0] + p[0]) / 2, (q[1] + p[1]) / 2); } });
      x.stroke();
    }
  };
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height, e.pressure || 0.5]; };
  cv.onpointerdown = (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); cur = { c: getCol(), w: +getW(), p: [pos(e)] }; strokes.push(cur); };
  cv.onpointermove = (e) => { if (!cur) return; cur.p.push(pos(e)); redraw(); };
  cv.onpointerup = cv.onpointercancel = () => (cur = null);
  $('#un').onclick = () => { strokes.pop(); redraw(); };
  $('#cl').onclick = () => { strokes = []; redraw(); };
  $('#sv').onclick = async () => {
    if (!strokes.length) return toast('Tanda tangani dulu');
    const d = x.getImageData(0, 0, cv.width, cv.height).data; let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
    for (let y = 0; y < cv.height; y++) for (let xx = 0; xx < cv.width; xx++) if (d[(y * cv.width + xx) * 4 + 3]) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const pad = 16, o = document.createElement('canvas'); o.width = x1 - x0 + pad * 2; o.height = y1 - y0 + pad * 2;
    o.getContext('2d').drawImage(cv, x0 - pad, y0 - pad, o.width, o.height, 0, 0, o.width, o.height);
    saveBlob(await canvasToBlob(o, 'image/png'), 'tanda_tangan_' + Date.now() + '.png');
  };
}

/* ---------- Pas foto & cetak ---------- */
function toolPasFoto() {
  openSheet(`${head('Pas foto')}
    ${dropZone('image/*', false, 'Pilih foto wajah (latar polos lebih bagus)')}
    <div id="ed" class="hidden">
      <label class="lbl">Ukuran</label>
      <div class="seg" id="sz"><button data-v="2x3">2×3</button><button data-v="3x4" class="on">3×4</button><button data-v="4x6">4×6</button></div>
      <div class="stage fit" id="stg"><canvas id="cv"></canvas></div>
      ${rangeRow('zm', 'Perbesar', 100, 300, 5, 100, '%')}
      <div class="note">Geser foto untuk mengatur posisi. Pastikan kepala & bahu terlihat, mata sekitar 1/3 dari atas.</div>
      <div class="row"><div><label class="lbl">Cetak di kertas</label><select class="input" id="pp"><option value="4r">Foto 4R (10×15 cm)</option><option value="a4">A4</option><option value="none">Satu foto saja</option></select></div>
        <div><label class="lbl">Jumlah</label><input class="input" type="number" id="qt" min="1" max="40" value="6"></div></div>
      <button class="btn primary block" id="go">${I.download} Buat pas foto</button>
      <div class="files" id="out"></div>
    </div>`);
  let img, ox = 0, oy = 0, drag = null, size = '3x4';
  const DPI = 300, cm = (c) => Math.round(c / 2.54 * DPI);
  const dims = () => { const [w, h] = size.split('x').map(Number); return [cm(w), cm(h)]; };
  const render = (c) => {
    const [W, H] = [c.width, c.height], z = +$('#zm').value / 100;
    const s = Math.max(W / img.naturalWidth, H / img.naturalHeight) * z;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    x.drawImage(img, (W - dw) / 2 + ox * W, (H - dh) / 2 + oy * H, dw, dh);
  };
  const draw = () => { const [w, h] = dims(), c = $('#cv'); c.width = Math.round(w / 2); c.height = Math.round(h / 2); render(c); };
  segment($('#sz'), (v) => { size = v; draw(); });
  $('#zm').addEventListener('input', draw);
  const cv = () => $('#cv');
  $('#stg').addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, ox, oy }; $('#stg').setPointerCapture(e.pointerId); });
  $('#stg').addEventListener('pointermove', (e) => { if (!drag) return; const r = cv().getBoundingClientRect(); ox = drag.ox + (e.clientX - drag.x) / r.width; oy = drag.oy + (e.clientY - drag.y) / r.height; draw(); });
  $('#stg').addEventListener('pointerup', () => (drag = null));
  bindDrop(async ([f]) => { img = await loadImage(f); ox = oy = 0; $('#ed').classList.remove('hidden'); $('#drop').classList.add('hidden'); draw(); });
  $('#go').onclick = async () => {
    const [w, h] = dims(), one = document.createElement('canvas'); one.width = w; one.height = h; render(one);
    const pp = $('#pp').value, outs = [{ name: `pas_foto_${size}.jpg`, blob: await canvasToBlob(one, 'image/jpeg', 0.95) }];
    if (pp !== 'none') {
      const [PW, PH] = pp === 'a4' ? [cm(21), cm(29.7)] : [cm(10.2), cm(15.2)], gap = cm(0.3);
      const cols = Math.floor((PW - gap) / (w + gap)), rows = Math.floor((PH - gap) / (h + gap)), n = Math.min(+$('#qt').value || 1, cols * rows);
      const sh = document.createElement('canvas'); sh.width = PW; sh.height = PH; const x = sh.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, PW, PH); x.strokeStyle = '#ccc'; x.lineWidth = 2;
      const offX = (PW - (cols * (w + gap) - gap)) / 2;
      for (let i = 0; i < n; i++) { const cx = offX + (i % cols) * (w + gap), cy = gap + Math.floor(i / cols) * (h + gap); x.drawImage(one, cx, cy); x.strokeRect(cx, cy, w, h); }
      outs.push({ name: `cetak_${size}_${pp}_${n}lembar.jpg`, blob: await canvasToBlob(sh, 'image/jpeg', 0.95) });
    }
    $('#out').innerHTML = outs.map((o, i) => resultRow(o.name, 0, o.blob, i)).join('') + `<div class="note">Cetak dengan ukuran asli (100%, tanpa "fit to page") supaya ukurannya pas ${size.replace('x', '×')} cm.</div>`;
    bindSaves(outs);
  };
}

/* ---------- Hitung tanggal & umur ---------- */
function toolDates() {
  openSheet(`${head('Hitung tanggal & umur')}
    <div class="seg" id="md"><button data-v="age" class="on">Umur</button><button data-v="diff">Selisih tanggal</button><button data-v="add">Tambah hari</button></div>
    <div class="row"><div><label class="lbl" id="l1">Tanggal lahir</label><input class="input" type="date" id="d1" value="2005-01-01"></div>
      <div id="w2"><label class="lbl" id="l2">Sampai tanggal</label><input class="input" type="date" id="d2" value="${todayISO()}"></div>
      <div id="w3" class="hidden"><label class="lbl">Jumlah hari (+/−)</label><input class="input" type="number" id="n" value="30"></div></div>
    <div class="kv" id="out"></div>`);
  let md = 'age';
  segment($('#md'), (v) => { md = v; $('#l1').textContent = v === 'age' ? 'Tanggal lahir' : 'Dari tanggal'; $('#w2').classList.toggle('hidden', v === 'add'); $('#w3').classList.toggle('hidden', v !== 'add'); calc(); });
  const calc = () => {
    const a = new Date($('#d1').value + 'T00:00:00'), b = new Date($('#d2').value + 'T00:00:00');
    if (isNaN(a)) return;
    if (md === 'add') {
      const r = new Date(a); r.setDate(r.getDate() + (+$('#n').value || 0));
      $('#out').innerHTML = `<div><span>Hasil</span><b>${r.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</b></div>`; return;
    }
    if (isNaN(b)) return;
    const [s, e] = a <= b ? [a, b] : [b, a];
    let y = e.getFullYear() - s.getFullYear(), m = e.getMonth() - s.getMonth(), d = e.getDate() - s.getDate();
    if (d < 0) { m--; d += new Date(e.getFullYear(), e.getMonth(), 0).getDate(); }
    if (m < 0) { y--; m += 12; }
    const days = Math.round((e - s) / 864e5);
    const rows = [[md === 'age' ? 'Umur' : 'Selisih', `${y} tahun ${m} bulan ${d} hari`], ['Total hari', days.toLocaleString('id-ID') + ' hari'], ['Total minggu', (days / 7).toFixed(1).replace('.', ',') + ' minggu'], ['Total bulan', (y * 12 + m) + ' bulan'], ['Hari (tanggal awal)', s.toLocaleDateString('id-ID', { weekday: 'long' })]];
    if (md === 'age') { const nb = new Date(b.getFullYear(), a.getMonth(), a.getDate()); if (nb < b) nb.setFullYear(nb.getFullYear() + 1); rows.push(['Ulang tahun berikutnya', `${Math.round((nb - b) / 864e5)} hari lagi`]); }
    $('#out').innerHTML = rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  };
  ['d1', 'd2', 'n'].forEach((id) => ($('#' + id).oninput = calc));
  calc();
}

/* ---------- Angka ke terbilang ---------- */
function toolTerbilang() {
  openSheet(`${head('Angka ke terbilang')}
    <label class="lbl">Angka</label><input class="input mono" id="n" inputmode="numeric" placeholder="1250000">
    <label class="check"><input type="checkbox" id="rp" checked> Tambahkan "rupiah"</label>
    <div class="cite-out" id="out" style="font-size:16px"></div>
    <button class="btn primary block" id="cp">${I.copy} Salin</button>`);
  const upd = () => { const v = num($('#n').value.replace(/[^\d]/g, '')); $('#out').textContent = $('#n').value ? cap(terbilang(v)) + ($('#rp').checked ? ' Rupiah' : '') : ''; };
  $('#n').oninput = upd; $('#rp').onchange = upd;
  $('#cp').onclick = () => copyText($('#out').textContent);
}

/* =========================================================
 * UMKM & USAHA
 * ========================================================= */

/* ---------- Nota / invoice PDF ---------- */
function toolInvoice() {
  const biz = store.get('biz', { name: '', addr: '', phone: '', pay: '' });
  let items = [{ n: '', q: 1, p: 0 }];
  const no = 'INV/' + todayISO().replace(/-/g, '') + '/' + String(store.get('invNo', 0) + 1).padStart(3, '0');
  openSheet(`${head('Nota & invoice')}
    <div class="card-h">${I.users}<b>Usahamu</b></div>
    <div class="row"><div><label class="lbl">Nama usaha</label><input class="input" id="bn" value="${esc(biz.name)}" placeholder="mis. Affanstore"></div><div><label class="lbl">No. HP / WA</label><input class="input" id="bp" value="${esc(biz.phone)}"></div></div>
    <label class="lbl">Alamat</label><input class="input" id="ba" value="${esc(biz.addr)}">
    <div class="card-h" style="margin-top:16px">${I.ticket}<b>Nota</b></div>
    <div class="row"><div><label class="lbl">Nomor</label><input class="input mono" id="no" value="${no}"></div><div><label class="lbl">Tanggal</label><input class="input" type="date" id="dt" value="${todayISO()}"></div></div>
    <div class="row"><div><label class="lbl">Kepada</label><input class="input" id="cu" placeholder="Nama pembeli"></div><div><label class="lbl">Jenis</label><select class="input" id="ty"><option>NOTA</option><option>INVOICE</option><option>PENAWARAN HARGA</option></select></div></div>
    <label class="lbl">Barang / jasa</label><div id="it"></div>
    <button class="btn sm" id="add" style="margin-top:8px">${I.plus} Tambah baris</button>
    <div class="row"><div><label class="lbl">Diskon (%)</label><input class="input" id="dc" inputmode="decimal" value="0"></div><div><label class="lbl">Pajak (%)</label><input class="input" id="tx" inputmode="decimal" value="0"></div><div><label class="lbl">Ongkir (Rp)</label><input class="input" id="sh" inputmode="numeric" value="0"></div></div>
    <label class="lbl">Info pembayaran / catatan</label><textarea class="input" id="py" rows="2" placeholder="mis. Transfer BCA 123456 a.n. ...">${esc(biz.pay)}</textarea>
    <div class="kv" id="sum"></div>
    <button class="btn primary block" id="go">${I.file} Buat PDF</button>
    <div class="files" id="out"></div>`);
  const totals = () => {
    const sub = items.reduce((a, r) => a + (+r.q || 0) * num(r.p), 0), dc = sub * num($('#dc').value) / 100, tx = (sub - dc) * num($('#tx').value) / 100, sh = num($('#sh').value);
    return { sub, dc, tx, sh, total: sub - dc + tx + sh };
  };
  const calc = () => { const t = totals(); $('#sum').innerHTML = `<div><span>Subtotal</span><b>${idr(t.sub)}</b></div>${t.dc ? `<div><span>Diskon</span><b>−${idr(t.dc)}</b></div>` : ''}${t.tx ? `<div><span>Pajak</span><b>${idr(t.tx)}</b></div>` : ''}${t.sh ? `<div><span>Ongkir</span><b>${idr(t.sh)}</b></div>` : ''}<div><span><b>Total</b></span><b style="font-size:17px">${idr(t.total)}</b></div>`; };
  const draw = () => {
    $('#it').innerHTML = items.map((r, i) => `<div class="row" style="align-items:center;margin-top:6px"><input class="input" style="flex:3" data-f="n" data-r="${i}" placeholder="Nama barang" value="${esc(r.n)}">
      <input class="input" style="flex:1;min-width:64px" data-f="q" data-r="${i}" inputmode="numeric" value="${r.q}" placeholder="Qty">
      <input class="input" style="flex:2;min-width:100px" data-f="p" data-r="${i}" inputmode="numeric" value="${r.p || ''}" placeholder="Harga">
      <button class="btn sm danger" data-del="${i}" style="flex:none;min-width:0">${I.x}</button></div>`).join('');
    $$('#it [data-f]').forEach((el) => (el.oninput = () => { items[+el.dataset.r][el.dataset.f] = el.value; calc(); }));
    $$('#it [data-del]').forEach((b) => (b.onclick = () => { items.splice(+b.dataset.del, 1); if (!items.length) items.push({ n: '', q: 1, p: 0 }); draw(); }));
    calc();
  };
  $('#add').onclick = () => { items.push({ n: '', q: 1, p: 0 }); draw(); };
  ['dc', 'tx', 'sh'].forEach((id) => ($('#' + id).oninput = calc));
  draw();
  $('#go').onclick = async () => {
    const list = items.filter((r) => r.n.trim());
    if (!list.length) return toast('Isi minimal satu barang');
    const b = { name: $('#bn').value.trim(), addr: $('#ba').value.trim(), phone: $('#bp').value.trim(), pay: $('#py').value.trim() };
    store.set('biz', b); store.set('invNo', store.get('invNo', 0) + 1);
    const btn = $('#go'); busy(btn, true, 'Membuat…');
    try {
      await loadLib('jspdf');
      const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4' }), t = totals(), W = 210, M = 16;
      let y = 20;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text(b.name || 'Usaha saya', M, y);
      doc.setFontSize(22); doc.setTextColor(52, 120, 255); doc.text($('#ty').value, W - M, y, { align: 'right' }); doc.setTextColor(0);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); y += 6;
      [b.addr, b.phone].filter(Boolean).forEach((l) => { doc.text(l, M, y); y += 4.6; });
      y = Math.max(y, 32) + 4;
      doc.setDrawColor(220); doc.line(M, y, W - M, y); y += 8;
      doc.setFontSize(10);
      doc.text('Kepada:', M, y); doc.setFont('helvetica', 'bold'); doc.text($('#cu').value || '-', M, y + 5); doc.setFont('helvetica', 'normal');
      doc.text(`No: ${$('#no').value}`, W - M, y, { align: 'right' }); doc.text(`Tanggal: ${fmtTgl($('#dt').value)}`, W - M, y + 5, { align: 'right' });
      y += 15;
      const cols = [M, 110, 128, 160], hdr = ['Barang / jasa', 'Qty', 'Harga', 'Jumlah'];
      doc.setFillColor(243, 244, 248); doc.rect(M, y - 5, W - 2 * M, 8, 'F'); doc.setFont('helvetica', 'bold');
      hdr.forEach((h, i) => doc.text(h, i ? (i === 3 ? W - M - 2 : cols[i] + (i === 1 ? 6 : 28)) : M + 2, y, { align: i ? 'right' : 'left' }));
      doc.setFont('helvetica', 'normal'); y += 8;
      list.forEach((r) => {
        const lines = doc.splitTextToSize(r.n, 88);
        if (y + lines.length * 5 > 260) { doc.addPage(); y = 20; }
        doc.text(lines, M + 2, y); doc.text(String(r.q), cols[1] + 6, y, { align: 'right' }); doc.text(idr(num(r.p)), cols[2] + 28, y, { align: 'right' }); doc.text(idr((+r.q || 0) * num(r.p)), W - M - 2, y, { align: 'right' });
        y += lines.length * 5 + 2; doc.setDrawColor(235); doc.line(M, y - 3.5, W - M, y - 3.5);
      });
      y += 3;
      const line = (k, v, bold) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(bold ? 12 : 10); doc.text(k, 140, y, { align: 'right' }); doc.text(v, W - M - 2, y, { align: 'right' }); y += bold ? 8 : 5.5; };
      line('Subtotal', idr(t.sub)); if (t.dc) line(`Diskon ${$('#dc').value}%`, '-' + idr(t.dc)); if (t.tx) line(`Pajak ${$('#tx').value}%`, idr(t.tx)); if (t.sh) line('Ongkir', idr(t.sh));
      y += 1; line('TOTAL', idr(t.total), true);
      doc.setFont('helvetica', 'italic'); doc.setFontSize(9); doc.text(`Terbilang: ${cap(terbilang(t.total))} Rupiah`, M, y); y += 8;
      if (b.pay) { doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('Pembayaran / catatan:', M, y); doc.setFont('helvetica', 'normal'); doc.text(doc.splitTextToSize(b.pay, W - 2 * M), M, y + 5); }
      doc.setFontSize(10); doc.text('Hormat kami,', W - M - 30, 255, { align: 'center' }); doc.text(b.name || '', W - M - 30, 278, { align: 'center' });
      const blob = doc.output('blob'), name = $('#no').value.replace(/[^\w-]+/g, '_') + '.pdf';
      $('#out').innerHTML = resultRow(name, 0, blob, 0); bindSaves([{ name, blob }]);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    busy(btn, false);
  };
}

/* ---------- Kwitansi ---------- */
function toolKwitansi() {
  const biz = store.get('biz', { name: '' });
  openSheet(`${head('Kwitansi')}
    <div class="row"><div><label class="lbl">No. kwitansi</label><input class="input mono" id="no" value="KW-${todayISO().replace(/-/g, '')}-${String(store.get('kwNo', 0) + 1).padStart(3, '0')}"></div><div><label class="lbl">Tanggal</label><input class="input" type="date" id="dt" value="${todayISO()}"></div></div>
    <label class="lbl">Sudah terima dari</label><input class="input" id="fr" placeholder="Nama pembayar">
    <label class="lbl">Uang sejumlah (Rp)</label><input class="input mono" id="am" inputmode="numeric" placeholder="1500000">
    <div class="note" id="tb"></div>
    <label class="lbl">Untuk pembayaran</label><input class="input" id="fo" placeholder="mis. Pelunasan 10 kaos sablon">
    <div class="row"><div><label class="lbl">Kota</label><input class="input" id="ci" value="${esc(store.get('kwCity', ''))}" placeholder="mis. Cilacap"></div><div><label class="lbl">Penerima</label><input class="input" id="re" value="${esc(biz.name || '')}"></div></div>
    <button class="btn primary block" id="go">${I.file} Buat PDF kwitansi</button>
    <div class="files" id="out"></div>`);
  const upd = () => { const v = num($('#am').value.replace(/[^\d]/g, '')); $('#tb').textContent = v ? `Terbilang: ${cap(terbilang(v))} Rupiah` : ''; };
  $('#am').oninput = upd;
  $('#go').onclick = async () => {
    const v = num($('#am').value.replace(/[^\d]/g, ''));
    if (!v || !$('#fr').value.trim()) return toast('Isi nama pembayar & jumlah');
    try { await loadLib('jspdf'); } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; return; }
    store.set('kwNo', store.get('kwNo', 0) + 1); store.set('kwCity', $('#ci').value.trim());
    const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a5', orientation: 'landscape' }), W = 210, H = 148, M = 14;
    doc.setDrawColor(52, 120, 255); doc.setLineWidth(0.8); doc.rect(8, 8, W - 16, H - 16);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.text('KWITANSI', W / 2, 24, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text(`No: ${$('#no').value}`, W / 2, 30, { align: 'center' });
    let y = 44; const row = (k, val, italic) => { doc.setFont('helvetica', 'normal'); doc.text(k, M + 4, y); doc.text(':', M + 46, y); doc.setFont('helvetica', italic ? 'bolditalic' : 'bold'); const l = doc.splitTextToSize(val, W - M * 2 - 56); doc.text(l, M + 50, y); y += l.length * 6 + 4; };
    row('Sudah terima dari', $('#fr').value.trim()); row('Uang sejumlah', cap(terbilang(v)) + ' Rupiah', true); row('Untuk pembayaran', $('#fo').value.trim() || '-');
    doc.setFillColor(240, 244, 255); doc.roundedRect(M + 4, H - 44, 72, 14, 2, 2, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(idr(v), M + 8, H - 34.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.text(`${$('#ci').value.trim() ? $('#ci').value.trim() + ', ' : ''}${fmtTgl($('#dt').value)}`, W - M - 34, H - 50, { align: 'center' });
    doc.text('Penerima,', W - M - 34, H - 44, { align: 'center' });
    doc.setFont('helvetica', 'bold'); doc.text($('#re').value.trim() || '(..................)', W - M - 34, H - 20, { align: 'center' });
    const blob = doc.output('blob'), name = $('#no').value.replace(/[^\w-]+/g, '_') + '.pdf';
    $('#out').innerHTML = resultRow(name, 0, blob, 0); bindSaves([{ name, blob }]);
  };
}

/* ---------- Kalkulator HPP & harga jual ---------- */
function toolHpp() {
  let costs = store.get('hppCosts', [{ n: 'Bahan baku', v: 0 }, { n: 'Kemasan', v: 0 }, { n: 'Tenaga kerja', v: 0 }, { n: 'Listrik, gas, dll', v: 0 }]);
  openSheet(`${head('HPP & harga jual')}
    <div class="note">Isi total biaya untuk <b>satu kali produksi</b>, lalu jumlah produk yang dihasilkan.</div>
    <div id="cs" style="margin-top:8px"></div><button class="btn sm" id="add" style="margin-top:8px">${I.plus} Tambah biaya</button>
    <div class="row"><div><label class="lbl">Jumlah produk dihasilkan</label><input class="input" id="qt" inputmode="numeric" value="${store.get('hppQty', 20)}"></div><div><label class="lbl">Target untung (margin %)</label><input class="input" id="mg" inputmode="decimal" value="${store.get('hppMargin', 30)}"></div></div>
    <div class="row"><div><label class="lbl">Potongan marketplace / ojol (%)</label><input class="input" id="fee" inputmode="decimal" value="${store.get('hppFee', 0)}" placeholder="0"></div></div>
    <div class="tiles" id="res" style="margin-top:14px"></div>
    <div class="kv" id="kv"></div>`);
  const calc = () => {
    const tot = costs.reduce((a, c) => a + num(c.v), 0), q = Math.max(1, num($('#qt').value)), hpp = tot / q;
    const mg = Math.min(95, num($('#mg').value)) / 100, fee = Math.min(80, num($('#fee').value)) / 100;
    const price = hpp / Math.max(0.05, 1 - mg - fee), round = Math.ceil(price / 500) * 500;
    const profit = round * (1 - fee) - hpp;
    $('#res').innerHTML = `<div class="tile"><small>HPP per produk</small><b>${idr(hpp)}</b><em>total biaya ${idr(tot)}</em></div>
      <div class="tile"><small>Harga jual disarankan</small><b>${idr(round)}</b><em>dibulatkan ke Rp500</em></div>
      <div class="tile"><small>Untung bersih / produk</small><b>${idr(profit)}</b><em>${round ? Math.round(profit / round * 100) : 0}% dari harga jual</em></div>`;
    $('#kv').innerHTML = `<div><span>Markup dari HPP</span><b>${hpp ? Math.round((round - hpp) / hpp * 100) : 0}%</b></div><div><span>Untung jika semua laku (${q} pcs)</span><b>${idr(profit * q)}</b></div><div><span>Titik impas (produk)</span><b>${profit > 0 ? Math.ceil(tot / (round * (1 - fee))) + ' pcs' : '-'}</b></div>`;
    store.set('hppCosts', costs); store.set('hppQty', $('#qt').value); store.set('hppMargin', $('#mg').value); store.set('hppFee', $('#fee').value);
  };
  const draw = () => {
    $('#cs').innerHTML = costs.map((c, i) => `<div class="row" style="align-items:center;margin-top:6px"><input class="input" style="flex:2" data-f="n" data-r="${i}" value="${esc(c.n)}"><input class="input" style="flex:2" data-f="v" data-r="${i}" inputmode="numeric" placeholder="Rp" value="${c.v || ''}"><button class="btn sm danger" data-del="${i}" style="flex:none;min-width:0">${I.x}</button></div>`).join('');
    $$('#cs [data-f]').forEach((el) => (el.oninput = () => { costs[+el.dataset.r][el.dataset.f] = el.value; calc(); }));
    $$('#cs [data-del]').forEach((b) => (b.onclick = () => { costs.splice(+b.dataset.del, 1); draw(); }));
    calc();
  };
  $('#add').onclick = () => { costs.push({ n: 'Biaya lain', v: 0 }); draw(); };
  ['qt', 'mg', 'fee'].forEach((id) => ($('#' + id).oninput = calc));
  draw();
}

/* ---------- Diskon & pajak ---------- */
function toolDiscount() {
  openSheet(`${head('Diskon, PPN & persen')}
    <label class="lbl">Harga awal (Rp)</label><input class="input mono" id="p" inputmode="numeric" value="100000">
    <div class="row"><div><label class="lbl">Diskon 1 (%)</label><input class="input" id="d1" inputmode="decimal" value="20"></div><div><label class="lbl">Diskon 2 (%)</label><input class="input" id="d2" inputmode="decimal" value="0" placeholder="mis. 50+20"></div></div>
    <label class="lbl">Pajak</label>
    <div class="seg" id="tx"><button data-v="0" class="on">Tanpa</button><button data-v="11">PPN 11%</button><button data-v="12">PPN 12%</button><button data-v="10">PB1 10%</button></div>
    <div class="kv" id="out"></div>
    <div class="card-h" style="margin-top:18px">${I.hash}<b>Kalkulator persen cepat</b></div>
    <div class="row" style="align-items:center"><input class="input" id="pa" inputmode="decimal" value="15" style="flex:1"><span style="flex:none">% dari</span><input class="input" id="pb" inputmode="decimal" value="250000" style="flex:2"></div>
    <div class="note" id="po"></div>`);
  const getTx = segment($('#tx'), () => calc());
  const calc = () => {
    const p = num($('#p').value), a = p * num($('#d1').value) / 100, after1 = p - a, b = after1 * num($('#d2').value) / 100, after = after1 - b, t = after * +getTx() / 100;
    $('#out').innerHTML = `<div><span>Potongan diskon</span><b>−${idr(a + b)} (${p ? ((a + b) / p * 100).toFixed(1).replace('.', ',') : 0}%)</b></div><div><span>Harga setelah diskon</span><b>${idr(after)}</b></div>${t ? `<div><span>Pajak ${getTx()}%</span><b>${idr(t)}</b></div>` : ''}<div><span><b>Harga akhir</b></span><b style="font-size:17px">${idr(after + t)}</b></div><div><span>Kamu hemat</span><b class="ok">${idr(a + b)}</b></div>`;
    const pa = num($('#pa').value), pb = num($('#pb').value);
    $('#po').textContent = `${pa}% dari ${pb.toLocaleString('id-ID')} = ${(pa * pb / 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`;
  };
  ['p', 'd1', 'd2', 'pa', 'pb'].forEach((id) => ($('#' + id).oninput = calc));
  calc();
}

/* ---------- Link & QR WhatsApp ---------- */
function toolWaLink() {
  openSheet(`${head('Link & QR WhatsApp')}
    <label class="lbl">Nomor WhatsApp</label><input class="input mono" id="ph" inputmode="tel" placeholder="0812xxxx atau 62812xxxx" value="${esc(store.get('waPhone', ''))}">
    <label class="lbl">Pesan otomatis (opsional)</label><textarea class="input" id="ms" rows="3" placeholder="Halo kak, saya mau pesan…">${esc(store.get('waMsg', ''))}</textarea>
    <div class="cite-out mono" id="lk" style="font-size:13px;word-break:break-all"></div>
    <div class="row" style="margin-top:10px"><button class="btn" id="cp">${I.copy} Salin link</button><button class="btn" id="op">${I.ext} Coba buka</button><button class="btn primary" id="qr">${I.qr} Buat QR</button></div>
    <div id="out"></div>
    <div class="note">Tempel link di bio Instagram/TikTok, atau cetak QR-nya di meja kasir & kemasan.</div>`);
  const link = () => {
    let p = $('#ph').value.replace(/[^\d]/g, '');
    if (p.startsWith('0')) p = '62' + p.slice(1); else if (p.startsWith('8')) p = '62' + p;
    const m = $('#ms').value.trim();
    return p.length >= 9 ? `https://wa.me/${p}${m ? '?text=' + encodeURIComponent(m) : ''}` : '';
  };
  const upd = () => { const l = link(); $('#lk').textContent = l || 'Isi nomor WhatsApp dulu'; store.set('waPhone', $('#ph').value); store.set('waMsg', $('#ms').value); };
  $('#ph').oninput = $('#ms').oninput = upd;
  $('#cp').onclick = () => (link() ? copyText(link()) : toast('Isi nomor dulu'));
  $('#op').onclick = () => (link() ? openExternal(link()) : toast('Isi nomor dulu'));
  $('#qr').onclick = async () => {
    const l = link(); if (!l) return toast('Isi nomor dulu');
    try {
      await loadLib('qrcode');
      const box = document.createElement('div'); new QRCode(box, { text: l, width: 800, height: 800, colorDark: '#0b6b3a', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
      await sleep(80);
      const c = box.querySelector('canvas'), o = document.createElement('canvas'), pad = 60; o.width = 800 + pad * 2; o.height = 800 + pad * 2 + 90;
      const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, pad, pad);
      x.fillStyle = '#0b6b3a'; x.font = '800 44px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('Chat via WhatsApp', o.width / 2, 800 + pad + 66);
      const blob = await canvasToBlob(o, 'image/png');
      $('#out').innerHTML = `<div class="qr-box"><img src="${URL.createObjectURL(blob)}" style="width:220px"></div><button class="btn primary block" id="sv">${I.download} Simpan QR</button>`;
      $('#sv').onclick = () => saveBlob(blob, 'qr_whatsapp.png');
    } catch (e) { toast(e.message); }
  };
  upd();
}
