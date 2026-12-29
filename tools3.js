/* =========================================================
 * TVEIS — alat tambahan: perangkat & internet, gambar, video,
 * PDF, hitung-hitungan, dan sehari-hari.
 * (dimuat sebelum tools.js; pembantu dari tools.js dipakai saat alat dibuka)
 * ========================================================= */
'use strict';

const kv = (rows) => `<div class="kv">${rows.filter(Boolean).map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
const imgOut = async (c, name, type = 'image/png', q = 0.92) => {
  const blob = await canvasToBlob(c, type, q);
  $('#out').innerHTML = `<div class="stage"><img src="${URL.createObjectURL(blob)}"></div><div class="files">${resultRow(name, 0, blob, 0)}</div>`;
  bindSaves([{ name, blob }]);
  return blob;
};
const esm = (url) => import(url);

/* =========================================================
 * PERANGKAT & INTERNET
 * ========================================================= */
async function toolDeviceInfo() {
  openSheet(`${head('Info perangkat')}<div id="out"><div class="skeleton"></div></div>
    <div class="row" style="margin-top:12px"><button class="btn" id="ip">${I.search} Cek IP publik</button><button class="btn primary" id="cp">${I.copy} Salin semua</button></div>`);
  const ua = navigator.userAgent, uad = navigator.userAgentData;
  let model = '', platformV = '';
  try { if (uad && uad.getHighEntropyValues) { const h = await uad.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList']); model = h.model; platformV = h.platformVersion; } } catch {}
  const os = /Android ([\d.]+)/.exec(ua) ? 'Android ' + /Android ([\d.]+)/.exec(ua)[1] : /iPhone OS ([\d_]+)/.exec(ua) ? 'iOS ' + /iPhone OS ([\d_]+)/.exec(ua)[1].replace(/_/g, '.') : /Windows NT ([\d.]+)/.test(ua) ? 'Windows' + (platformV && +platformV.split('.')[0] >= 13 ? ' 11' : ' 10') : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : navigator.platform;
  if (!model) { const m = ua.match(/Android [\d.]+; ([^;)]+)/); if (m && m[1] !== 'K') model = m[1].replace(/ Build.*/, ''); }
  let gpu = '-';
  try { const gl = document.createElement('canvas').getContext('webgl'); const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch {}
  let bat = null; try { if (navigator.getBattery) bat = await navigator.getBattery(); } catch {}
  let sto = null; try { if (navigator.storage && navigator.storage.estimate) sto = await navigator.storage.estimate(); } catch {}
  const cn = navigator.connection || {};
  const rows = [
    ['Sistem', esc(os)], model && ['Model', esc(model)], ['Browser / WebView', esc((ua.match(/(Chrome|Firefox|Safari|Edg)\/[\d.]+/) || [''])[0])],
    ['Layar', `${screen.width}×${screen.height} (fisik ±${Math.round(screen.width * devicePixelRatio)}×${Math.round(screen.height * devicePixelRatio)})`],
    ['Kepadatan piksel', devicePixelRatio + 'x'], ['Area tampilan', `${innerWidth}×${innerHeight}`], ['Kedalaman warna', screen.colorDepth + '-bit'],
    ['Inti CPU', navigator.hardwareConcurrency || '-'], ['RAM (perkiraan)', navigator.deviceMemory ? '±' + navigator.deviceMemory + ' GB' : '-'], ['GPU', esc(gpu)],
    ['Layar sentuh', navigator.maxTouchPoints > 0 ? `Ya (${navigator.maxTouchPoints} titik)` : 'Tidak'],
    bat && ['Baterai', `${Math.round(bat.level * 100)}%${bat.charging ? ' · mengisi daya' : ''}`],
    ['Jaringan', cn.effectiveType ? `${cn.effectiveType.toUpperCase()}${cn.downlink ? ' · ±' + cn.downlink + ' Mbps' : ''}${cn.saveData ? ' · hemat data' : ''}` : navigator.onLine ? 'Online' : 'Offline'],
    sto && ['Penyimpanan aplikasi', `${fmtSize(sto.usage || 0)} dipakai dari ${fmtSize(sto.quota || 0)}`],
    ['Bahasa', navigator.language], ['Zona waktu', Intl.DateTimeFormat().resolvedOptions().timeZone], ['Mode gelap sistem', matchMedia('(prefers-color-scheme: dark)').matches ? 'Ya' : 'Tidak']
  ];
  $('#out').innerHTML = kv(rows) + `<details class="mx-more"><summary>User agent</summary><div class="note mono" style="word-break:break-all">${esc(ua)}</div></details><div id="ipo"></div>`;
  $('#cp').onclick = () => copyText([...$$('#out .kv div')].map((d) => d.innerText.replace('\n', ': ')).join('\n') + '\n' + ua);
  $('#ip').onclick = async () => {
    const b = $('#ip'); busy(b, true, '');
    try { const j = await (await fetch('https://ipwho.is/')).json(); $('#ipo').innerHTML = kv([['IP publik', esc(j.ip)], ['Lokasi (perkiraan)', esc([j.city, j.region, j.country].filter(Boolean).join(', '))], ['Provider', esc((j.connection && (j.connection.isp || j.connection.org)) || '-')]]); }
    catch { $('#ipo').innerHTML = '<div class="err">Tidak bisa cek IP sekarang.</div>'; }
    busy(b, false);
  };
}

function toolSpeedTest() {
  openSheet(`${head('Tes kecepatan internet')}
    <div class="speed"><div class="sp-v mono" id="v">–</div><div class="note" id="st">Ketuk Mulai. Tes memakai server Cloudflare terdekat.</div></div>
    <div class="tiles" id="res"></div>
    <button class="btn primary block" id="go">${I.gauge} Mulai tes</button>
    <div class="note">Tes download ±25 MB & upload ±5 MB. Hindari saat memakai kuota terbatas.</div>`);
  $('#go').onclick = async () => {
    const b = $('#go'); busy(b, true, 'Mengukur…'); const v = $('#v'), st = $('#st'); const base = 'https://speed.cloudflare.com';
    try {
      st.textContent = 'Mengukur ping…'; const pings = [];
      for (let i = 0; i < 6; i++) { const t = performance.now(); await fetch(`${base}/__down?bytes=0&r=${Math.random()}`, { cache: 'no-store' }); pings.push(performance.now() - t); }
      pings.sort((a, b) => a - b); const ping = pings[1];
      st.textContent = 'Mengukur download…'; let bytes = 0; const t0 = performance.now();
      for (const size of [1e6, 5e6, 1e7, 1e7]) {
        const r = await fetch(`${base}/__down?bytes=${size}&r=${Math.random()}`, { cache: 'no-store' }); const rd = r.body.getReader();
        for (;;) { const { done, value } = await rd.read(); if (done) break; bytes += value.length; v.textContent = (bytes * 8 / ((performance.now() - t0) / 1000) / 1e6).toFixed(1); }
      }
      const down = bytes * 8 / ((performance.now() - t0) / 1000) / 1e6;
      st.textContent = 'Mengukur upload…'; const blob = new Uint8Array(1e6); let up = 0; const t1 = performance.now();
      for (let i = 0; i < 5; i++) { await fetch(`${base}/__up?r=${Math.random()}`, { method: 'POST', body: blob }); up += blob.length; v.textContent = (up * 8 / ((performance.now() - t1) / 1000) / 1e6).toFixed(1); }
      const upl = up * 8 / ((performance.now() - t1) / 1000) / 1e6;
      v.textContent = down.toFixed(1); st.textContent = 'Mbps download';
      const label = down > 50 ? 'Sangat cepat: streaming 4K & game lancar' : down > 20 ? 'Cepat: streaming HD & video call lancar' : down > 5 ? 'Cukup: video 720p & sosmed lancar' : 'Lambat: video mungkin buffering';
      $('#res').innerHTML = `<div class="tile"><small>Download</small><b>${down.toFixed(1)}</b><em>Mbps</em></div><div class="tile"><small>Upload</small><b>${upl.toFixed(1)}</b><em>Mbps</em></div><div class="tile"><small>Ping</small><b>${Math.round(ping)}</b><em>ms</em></div><div class="note" style="grid-column:1/-1">${label}</div>`;
    } catch (e) { st.textContent = 'Tes gagal: ' + e.message; }
    busy(b, false);
  };
}

function toolScreenTest() {
  openSheet(`${head('Tes layar')}
    <div class="note">Cek dead pixel, kebocoran cahaya, dan keseragaman warna. Layar penuh berganti warna setiap kamu ketuk; ketuk 2× untuk keluar.</div>
    <div class="swatches" style="grid-template-columns:repeat(6,1fr)">${['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000', '#808080'].map((c) => `<div class="swatch" style="height:40px;background:${c}"></div>`).join('')}</div>
    <button class="btn primary block" id="go">${I.eye} Mulai tes layar penuh</button>`);
  $('#go').onclick = () => {
    const cols = ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000', '#808080', 'linear-gradient(90deg,#000,#fff)'];
    let i = 0; const d = document.createElement('div');
    d.className = 'screen-test'; d.style.background = cols[0]; document.body.appendChild(d);
    try { d.requestFullscreen && d.requestFullscreen(); } catch {}
    d.onclick = () => { i = (i + 1) % cols.length; d.style.background = cols[i]; };
    d.ondblclick = () => { try { document.exitFullscreen && document.fullscreenElement && document.exitFullscreen(); } catch {} d.remove(); };
  };
}

/* =========================================================
 * GAMBAR
 * ========================================================= */
async function toolRemoveBg() {
  openSheet(`${head('Hapus latar foto')}
    ${dropZone('image/*', false, 'Pilih foto orang / produk')}
    <label class="lbl">Cara</label>
    <div class="seg" id="md"><button data-v="ai" class="on">AI otomatis</button><button data-v="color">Warna latar polos</button></div>
    <div class="note" id="mdN">AI berjalan di perangkatmu. Pertama kali mengunduh model ±40 MB, setelah itu lebih cepat.</div>
    <div id="cOpt" class="hidden">${rangeRow('tol', 'Toleransi warna', 5, 120, 1, 40)}</div>
    <label class="lbl">Latar baru</label>
    <div class="seg" id="bg"><button data-v="none" class="on">Transparan</button><button data-v="#ffffff">Putih</button><button data-v="#d32f2f">Merah</button><button data-v="#1565c0">Biru</button><button data-v="custom">Lain</button></div>
    <input type="color" id="bgc" value="#22c55e" class="input hidden" style="height:44px;padding:6px;margin-top:8px">
    <div class="progress" id="prog"><div></div></div><div class="note" id="st"></div>
    <div id="out"></div>`);
  let mode = 'ai', bgSel = 'none', file = null, cut = null;
  segment($('#md'), (v) => { mode = v; $('#cOpt').classList.toggle('hidden', v !== 'color'); $('#mdN').textContent = v === 'ai' ? 'AI berjalan di perangkatmu. Pertama kali mengunduh model ±40 MB, setelah itu lebih cepat.' : 'Untuk foto produk dengan latar satu warna (putih/hijau/biru). Warna latar diambil dari pojok foto.'; if (file) run(); });
  segment($('#bg'), (v) => { bgSel = v; $('#bgc').classList.toggle('hidden', v !== 'custom'); if (cut) compose(); });
  $('#bgc').oninput = () => cut && compose();
  $('#tol').addEventListener('change', () => mode === 'color' && file && run());
  const compose = async () => {
    const c = document.createElement('canvas'); c.width = cut.width; c.height = cut.height; const x = c.getContext('2d');
    const col = bgSel === 'custom' ? $('#bgc').value : bgSel;
    if (col !== 'none') { x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); }
    x.drawImage(cut, 0, 0);
    await imgOut(c, baseName(file.name) + (col === 'none' ? '_tanpa_latar.png' : '_latar_baru.jpg'), col === 'none' ? 'image/png' : 'image/jpeg', 0.95);
  };
  const run = async () => {
    $('#out').innerHTML = ''; setProg(0.02); const st = $('#st');
    try {
      const img = await loadImage(file);
      if (mode === 'ai') {
        st.textContent = 'Memuat model AI…';
        const mod = await esm('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.5.5/+esm');
        const blob = await mod.removeBackground(file, { progress: (k, cur, tot) => { if (tot) setProg(cur / tot); st.textContent = /fetch/.test(k) ? 'Mengunduh model AI…' : 'Memproses foto…'; }, output: { format: 'image/png' } });
        cut = await loadImage(new File([blob], 'cut.png'));
      } else {
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height), p = d.data, tol = +$('#tol').value;
        const corners = [[0, 0], [c.width - 1, 0], [0, c.height - 1], [c.width - 1, c.height - 1]].map(([a, b]) => { const i = (b * c.width + a) * 4; return [p[i], p[i + 1], p[i + 2]]; });
        const ref = corners.reduce((s, v) => s.map((x2, k) => x2 + v[k] / 4), [0, 0, 0]);
        for (let i = 0; i < p.length; i += 4) {
          const dd = Math.sqrt((p[i] - ref[0]) ** 2 + (p[i + 1] - ref[1]) ** 2 + (p[i + 2] - ref[2]) ** 2);
          if (dd < tol) p[i + 3] = 0; else if (dd < tol * 1.5) p[i + 3] = Math.round(255 * (dd - tol) / (tol * 0.5));
        }
        x.putImageData(d, 0, 0); cut = c;
      }
      setProg(1); st.textContent = 'Selesai.'; await compose();
    } catch (e) { st.textContent = ''; $('#out').innerHTML = `<div class="err">${esc(e.message || 'Gagal. Cek koneksi internet untuk mode AI.')}</div>`; }
  };
  bindDrop(([f]) => { file = f; run(); });
}

function toolPhotoFilter() {
  openSheet(`${head('Edit & filter foto')}
    ${dropZone('image/*', false, 'Pilih foto')}
    <div id="ed" class="hidden">
      <div class="stage"><canvas id="cv" style="width:100%"></canvas></div>
      <div class="filter-chips" id="pre" style="flex-wrap:wrap;margin-top:10px">${['Asli', 'Cerah', 'Hangat', 'Sejuk', 'Vintage', 'Hitam putih', 'Drama', 'Pudar'].map((p, i) => `<button data-p="${i}" class="${i ? '' : 'on'}">${p}</button>`).join('')}</div>
      ${rangeRow('br', 'Kecerahan', 50, 150, 1, 100, '%')}${rangeRow('ct', 'Kontras', 50, 150, 1, 100, '%')}${rangeRow('sa', 'Saturasi', 0, 200, 1, 100, '%')}
      ${rangeRow('wm', 'Hangat', -50, 50, 1, 0)}${rangeRow('bl', 'Blur', 0, 10, 0.5, 0, 'px')}${rangeRow('vg', 'Vinyet', 0, 100, 1, 0, '%')}
      <button class="btn primary block" id="sv">${I.download} Simpan foto</button>
    </div>`);
  const P = [[100, 100, 100, 0, 0], [112, 105, 110, 5, 0], [104, 104, 112, 30, 0], [102, 104, 95, -30, 0], [98, 90, 70, 25, 25], [100, 112, 0, 0, 10], [96, 130, 120, 0, 35], [110, 82, 80, 0, 0]];
  let img;
  const apply = (c, full) => {
    const s = full ? 1 : Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    const x = c.getContext('2d'), w = +$('#wm').value;
    x.filter = `brightness(${$('#br').value}%) contrast(${$('#ct').value}%) saturate(${$('#sa').value}%) blur(${$('#bl').value * s}px)${w > 0 ? ` sepia(${w}%)` : ''}${w < 0 ? ` hue-rotate(${w * 0.6}deg)` : ''}`;
    x.drawImage(img, 0, 0, c.width, c.height); x.filter = 'none';
    const vg = +$('#vg').value / 100;
    if (vg) { const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.3, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${vg * 0.8})`); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); }
  };
  const draw = () => img && apply($('#cv'), false);
  ['br', 'ct', 'sa', 'wm', 'bl', 'vg'].forEach((id) => $('#' + id).addEventListener('input', draw));
  $$('#pre button').forEach((b) => (b.onclick = () => { $$('#pre button').forEach((x) => x.classList.toggle('on', x === b)); const p = P[+b.dataset.p]; [['br', p[0]], ['ct', p[1]], ['sa', p[2]], ['wm', p[3]], ['vg', p[4]]].forEach(([id, v]) => { $('#' + id).value = v; $('#' + id + 'V').textContent = v + ({ br: '%', ct: '%', sa: '%', vg: '%' }[id] || ''); }); draw(); }));
  bindDrop(async ([f]) => { img = await loadImage(f); img._name = baseName(f.name); $('#ed').classList.remove('hidden'); $('#drop').classList.add('hidden'); draw(); });
  $('#sv').onclick = async () => { const c = document.createElement('canvas'); apply(c, true); saveBlob(await canvasToBlob(c, 'image/jpeg', 0.93), img._name + '_edit.jpg'); };
}

function toolCensor() {
  openSheet(`${head('Sensor / blur bagian foto')}
    ${dropZone('image/*', false, 'Pilih foto (KTP, plat nomor, wajah, chat)')}
    <div id="ed" class="hidden">
      <div class="seg" id="ty" style="margin-top:12px"><button data-v="pix" class="on">Pixel</button><button data-v="blur">Blur</button><button data-v="black">Kotak hitam</button></div>
      <div class="note">Seret di foto untuk menandai bagian yang ingin disensor. Bisa beberapa kali.</div>
      <div class="stage" id="stg" style="touch-action:none"><canvas id="cv" style="width:100%;cursor:crosshair"></canvas></div>
      <div class="row" style="margin-top:10px"><button class="btn" id="un">${I.rotate} Urungkan</button><button class="btn primary" id="sv">${I.download} Simpan</button></div>
    </div>`);
  let img, boxes = [], drag = null;
  const getTy = segment($('#ty'), () => {});
  const render = (c, scale) => {
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
    for (const b of [...boxes, drag].filter(Boolean)) {
      const [x0, y0, w, h] = [Math.min(b.x0, b.x1) * c.width, Math.min(b.y0, b.y1) * c.height, Math.abs(b.x1 - b.x0) * c.width, Math.abs(b.y1 - b.y0) * c.height];
      if (w < 2 || h < 2) continue;
      if (b.t === 'black') { x.fillStyle = '#000'; x.fillRect(x0, y0, w, h); }
      else if (b.t === 'blur') { x.save(); x.beginPath(); x.rect(x0, y0, w, h); x.clip(); x.filter = `blur(${Math.max(8, Math.min(w, h) / 6)}px)`; x.drawImage(c, 0, 0); x.filter = 'none'; x.restore(); }
      else { const px = Math.max(6, Math.round(Math.min(w, h) / 10)); const t = document.createElement('canvas'); t.width = Math.max(1, Math.round(w / px)); t.height = Math.max(1, Math.round(h / px)); t.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, t.width, t.height); x.imageSmoothingEnabled = false; x.drawImage(t, 0, 0, t.width, t.height, x0, y0, w, h); x.imageSmoothingEnabled = true; }
      if (b === drag) { x.strokeStyle = '#2fd9cb'; x.lineWidth = 3 * scale; x.strokeRect(x0, y0, w, h); }
    }
  };
  const draw = () => { const c = $('#cv'), s = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight)); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); render(c, 1); };
  const pos = (e) => { const r = $('#cv').getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  $('#stg').addEventListener('pointerdown', (e) => { e.preventDefault(); $('#stg').setPointerCapture(e.pointerId); const [x, y] = pos(e); drag = { x0: x, y0: y, x1: x, y1: y, t: getTy() }; });
  $('#stg').addEventListener('pointermove', (e) => { if (!drag) return; [drag.x1, drag.y1] = pos(e); draw(); });
  $('#stg').addEventListener('pointerup', () => { if (drag && Math.abs(drag.x1 - drag.x0) > 0.01) boxes.push(drag); drag = null; draw(); });
  $('#un').onclick = () => { boxes.pop(); draw(); };
  bindDrop(async ([f]) => { img = await loadImage(f); img._n = baseName(f.name); $('#ed').classList.remove('hidden'); $('#drop').classList.add('hidden'); draw(); });
  $('#sv').onclick = async () => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; render(c, 2); saveBlob(await canvasToBlob(c, 'image/jpeg', 0.93), img._n + '_sensor.jpg'); };
}

function toolMeme() {
  openSheet(`${head('Teks di foto & meme')}
    ${dropZone('image/*', false, 'Pilih foto')}
    <div class="row"><div><label class="lbl">Teks atas</label><input class="input" id="t1" placeholder="KETIKA DOSEN BILANG"></div><div><label class="lbl">Teks bawah</label><input class="input" id="t2" placeholder="KUIS DADAKAN"></div></div>
    <div class="row"><div><label class="lbl">Gaya</label><select class="input" id="sty"><option value="meme">Meme (putih garis hitam)</option><option value="caption">Caption bar putih</option><option value="clean">Bersih (teks dengan bayangan)</option></select></div>
      <div><label class="lbl">Warna teks</label><input type="color" id="col" value="#ffffff" class="input" style="height:48px;padding:6px"></div></div>
    ${rangeRow('sz', 'Ukuran teks', 4, 16, 0.5, 9, '%')}
    <div id="out"></div>`);
  let img;
  const draw = async () => {
    if (!img) return;
    const sty = $('#sty').value, W = img.naturalWidth, Hh = img.naturalHeight, fs = Math.round(Math.min(W, Hh) * $('#sz').value / 100);
    const bar = sty === 'caption' ? Math.round(fs * 1.9) : 0;
    const c = document.createElement('canvas'); c.width = W; c.height = Hh + bar * ((($('#t1').value ? 1 : 0)) + ($('#t2').value ? 1 : 0));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const top = $('#t1').value ? bar : 0; x.drawImage(img, 0, top);
    x.textAlign = 'center'; x.font = `900 ${fs}px Impact, "Arial Black", system-ui, sans-serif`;
    const put = (t, y, base) => {
      if (!t) return; x.textBaseline = base;
      const lines = []; let cur = ''; for (const w of t.toUpperCase().split(' ')) { const tt = cur ? cur + ' ' + w : w; if (x.measureText(tt).width > W * 0.92 && cur) { lines.push(cur); cur = w; } else cur = tt; } lines.push(cur);
      lines.forEach((l, i) => {
        const yy = base === 'top' ? y + i * fs * 1.05 : y - (lines.length - 1 - i) * fs * 1.05;
        if (sty === 'meme') { x.lineWidth = fs / 7; x.strokeStyle = '#000'; x.lineJoin = 'round'; x.strokeText(l, W / 2, yy); x.fillStyle = $('#col').value; }
        else if (sty === 'caption') x.fillStyle = '#111';
        else { x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = fs / 4; x.fillStyle = $('#col').value; }
        x.fillText(l, W / 2, yy); x.shadowBlur = 0;
      });
    };
    if (sty === 'caption') { put($('#t1').value, fs * 0.45, 'top'); put($('#t2').value, c.height - fs * 0.45, 'bottom'); }
    else { put($('#t1').value, top + fs * 0.35, 'top'); put($('#t2').value, Hh - fs * 0.35, 'bottom'); }
    await imgOut(c, 'meme_' + Date.now() + '.jpg', 'image/jpeg', 0.92);
  };
  ['t1', 't2', 'sty', 'col', 'sz'].forEach((id) => $('#' + id).addEventListener('change', draw));
  bindDrop(async ([f]) => { img = await loadImage(f); draw(); });
}

function toolColorCode() {
  openSheet(`${head('Kode warna')}
    <div class="row" style="align-items:center"><input type="color" id="pk" value="#3478ff" style="width:70px;height:56px;border:0;background:none;padding:0;flex:none"><input class="input mono" id="hx" value="#3478ff"></div>
    <div id="out"></div>
    <label class="lbl">Ambil warna dari foto</label>${dropZone('image/*', false, 'Pilih foto lalu ketuk titik warnanya')}
    <canvas id="cv" class="hidden" style="width:100%;border-radius:14px;margin-top:10px;cursor:crosshair"></canvas>`);
  const toHsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [Math.round(h), Math.round(s * 100), Math.round(l * 100)]; };
  const show = (hex) => {
    hex = hex.trim(); if (!/^#?[0-9a-f]{6}$/i.test(hex)) return; if (hex[0] !== '#') hex = '#' + hex;
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16), [h, s, l] = toHsl(r, g, b);
    const k = 1 - Math.max(r, g, b) / 255, cmyk = k === 1 ? [0, 0, 0, 100] : [(1 - r / 255 - k) / (1 - k), (1 - g / 255 - k) / (1 - k), (1 - b / 255 - k) / (1 - k), k].map((v) => Math.round(v * 100));
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    $('#pk').value = hex.toLowerCase();
    const vals = [['HEX', hex.toUpperCase()], ['RGB', `rgb(${r}, ${g}, ${b})`], ['HSL', `hsl(${h}, ${s}%, ${l}%)`], ['CMYK', `${cmyk.join('%, ')}%`]];
    const shades = [0.8, 0.6, 0.4, 0.2, 0, -0.2, -0.4, -0.6].map((t) => '#' + [r, g, b].map((v) => Math.round(t > 0 ? v + (255 - v) * t : v * (1 + t)).toString(16).padStart(2, '0')).join(''));
    $('#out').innerHTML = `<div class="color-big" style="background:${hex};color:${lum > 0.6 ? '#111' : '#fff'}">${hex.toUpperCase()}</div><div class="kv">${vals.map(([k2, v]) => `<div class="click" data-c="${v}"><span>${k2}</span><b class="mono">${v}</b></div>`).join('')}</div>
      <label class="lbl">Gradasi terang–gelap (ketuk untuk salin)</label><div class="shades">${shades.map((c) => `<div data-c="${c}" style="background:${c}" title="${c}"></div>`).join('')}</div>`;
    $$('#out [data-c]').forEach((el) => (el.onclick = () => copyText(el.dataset.c)));
  };
  $('#pk').oninput = () => { $('#hx').value = $('#pk').value; show($('#pk').value); };
  $('#hx').oninput = () => show($('#hx').value);
  bindDrop(async ([f]) => {
    const img = await loadImage(f), c = $('#cv'), s = Math.min(1, 1000 / img.naturalWidth); c.width = img.naturalWidth * s; c.height = img.naturalHeight * s;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.classList.remove('hidden');
    c.onclick = (e) => { const r = c.getBoundingClientRect(); const p = c.getContext('2d').getImageData((e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height, 1, 1).data; const hx = '#' + [p[0], p[1], p[2]].map((v) => v.toString(16).padStart(2, '0')).join(''); $('#hx').value = hx; show(hx); };
  });
  show('#3478ff');
}

function toolIgNoCrop() {
  openSheet(`${head('Foto penuh untuk IG (no crop)')}
    ${dropZone('image/*', true, 'Pilih foto (bisa banyak)')}
    <div class="row"><div><label class="lbl">Rasio</label><select class="input" id="ra"><option value="1">1:1 (feed)</option><option value="0.8" selected>4:5 (feed potret)</option><option value="0.5625">9:16 (story/reels)</option></select></div>
      <div><label class="lbl">Latar</label><select class="input" id="bg"><option value="blur">Blur foto</option><option value="#ffffff">Putih</option><option value="#000000">Hitam</option></select></div></div>
    ${rangeRow('pd', 'Jarak tepi', 0, 15, 1, 4, '%')}
    <div class="files" id="out"></div>`);
  let files = [];
  const make = async (f) => {
    const img = await loadImage(f), r = +$('#ra').value, W = 1440, H = Math.round(W / r), pad = +$('#pd').value / 100;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    if ($('#bg').value === 'blur') { const s = Math.max(W / img.naturalWidth, H / img.naturalHeight); x.filter = 'blur(40px) brightness(.85)'; x.drawImage(img, (W - img.naturalWidth * s) / 2, (H - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s); x.filter = 'none'; }
    else { x.fillStyle = $('#bg').value; x.fillRect(0, 0, W, H); }
    const s2 = Math.min(W * (1 - pad * 2) / img.naturalWidth, H * (1 - pad * 2) / img.naturalHeight), w = img.naturalWidth * s2, h = img.naturalHeight * s2;
    x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    return { name: baseName(f.name) + '_ig.jpg', blob: await canvasToBlob(c, 'image/jpeg', 0.92), before: f.size };
  };
  const run = async () => { if (!files.length) return; const outs = []; for (const f of files) outs.push(await make(f)); $('#out').innerHTML = `<div class="stage"><img src="${URL.createObjectURL(outs[0].blob)}"></div>` + outs.map((o, i) => resultRow(o.name, o.before, o.blob, i)).join('') + (outs.length > 1 ? `<button class="btn primary block" id="saveAll">${I.download} Simpan semua</button>` : ''); bindSaves(outs); };
  ['ra', 'bg', 'pd'].forEach((id) => $('#' + id).addEventListener('change', run));
  bindDrop((fs) => { files = fs; run(); });
}

function toolGridSplit() {
  openSheet(`${head('Potong grid IG')}
    ${dropZone('image/*', false, 'Pilih foto panorama / desain feed')}
    <div class="row"><div><label class="lbl">Kolom</label><select class="input" id="cl"><option>2</option><option selected>3</option><option>4</option></select></div><div><label class="lbl">Baris</label><select class="input" id="rw"><option selected>1</option><option>2</option><option>3</option></select></div></div>
    <div class="note">Hasil 4:5 per kotak seperti feed Instagram. Unggah mulai dari potongan TERAKHIR supaya urutannya benar di profil.</div>
    <div id="out"></div>`);
  let img;
  const run = async () => {
    if (!img) return;
    const cols = +$('#cl').value, rows = +$('#rw').value, tw = 1080, th = 1350, W = tw * cols, H = th * rows;
    const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), sw = W / s, sh = H / s, sx = (img.naturalWidth - sw) / 2, sy = (img.naturalHeight - sh) / 2;
    const outs = []; let n = 1;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const cv = document.createElement('canvas'); cv.width = tw; cv.height = th;
      cv.getContext('2d').drawImage(img, sx + c * sw / cols, sy + r * sh / rows, sw / cols, sh / rows, 0, 0, tw, th);
      outs.push({ name: `grid_${String(n++).padStart(2, '0')}.jpg`, blob: await canvasToBlob(cv, 'image/jpeg', 0.92) });
    }
    $('#out').innerHTML = `<div class="grid-prev" style="grid-template-columns:repeat(${cols},1fr)">${outs.map((o, i) => `<div><img src="${URL.createObjectURL(o.blob)}"><span>${i + 1}</span></div>`).join('')}</div><div class="files">${outs.map((o, i) => resultRow(o.name, 0, o.blob, i)).join('')}</div><button class="btn primary block" id="saveAll">${I.download} Simpan semua (${outs.length})</button>`;
    bindSaves(outs);
  };
  ['cl', 'rw'].forEach((id) => $('#' + id).addEventListener('change', run));
  bindDrop(async ([f]) => { img = await loadImage(f); run(); });
}

/* =========================================================
 * VIDEO & AUDIO
 * ========================================================= */
function toolVideoGif() {
  openSheet(`${head('Video ke GIF')}
    ${dropZone('video/*', false, 'Pilih video pendek')}
    <div id="ed" class="hidden">
      <video id="vp" controls playsinline muted style="width:100%;max-height:40vh;border-radius:14px;background:#000;margin-top:12px"></video>
      <div class="trim"><div><label class="lbl">Mulai</label><div class="input-wrap"><input class="input mono" id="ts" value="0:00.0"><button class="inline-btn" id="tsN">Sekarang</button></div></div>
        <div><label class="lbl">Durasi (detik, maks 15)</label><input class="input" id="du" type="number" min="1" max="15" value="4"></div></div>
      <div class="row"><div><label class="lbl">Lebar</label><select class="input" id="w"><option>240</option><option selected>360</option><option>480</option></select></div><div><label class="lbl">FPS</label><select class="input" id="fps"><option>8</option><option selected>12</option><option>15</option></select></div></div>
      <button class="btn primary block" id="go">${I.image} Buat GIF</button>
      <div class="progress" id="prog"><div></div></div><div id="out"></div>
    </div>`);
  const vp = $('#vp'); let name = 'video';
  $('#tsN').onclick = () => ($('#ts').value = fmtTime(vp.currentTime));
  bindDrop(([f]) => { name = baseName(f.name); vp.src = URL.createObjectURL(f); $('#ed').classList.remove('hidden'); $('#drop').classList.add('hidden'); });
  $('#go').onclick = async () => {
    const b = $('#go'); busy(b, true, 'Membuat GIF…'); $('#out').innerHTML = ''; setProg(0.02);
    try {
      const { GIFEncoder, quantize, applyPalette } = await esm('https://cdn.jsdelivr.net/npm/gifenc@1.0.3/+esm');
      vp.pause(); const start = parseTime($('#ts').value), dur = Math.min(15, Math.max(1, +$('#du').value)), fps = +$('#fps').value, W = +$('#w').value;
      const H = Math.round(W * vp.videoHeight / vp.videoWidth / 2) * 2, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
      const gif = GIFEncoder(), n = Math.round(dur * fps);
      for (let i = 0; i < n; i++) {
        vp.currentTime = Math.min(vp.duration - 0.05, start + i / fps); await new Promise((r) => (vp.onseeked = r));
        x.drawImage(vp, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data;
        const pal = quantize(d, 256); gif.writeFrame(applyPalette(d, pal), W, H, { palette: pal, delay: Math.round(1000 / fps) });
        setProg((i + 1) / n);
      }
      gif.finish(); const blob = new Blob([gif.bytes()], { type: 'image/gif' });
      $('#out').innerHTML = `<div class="stage"><img src="${URL.createObjectURL(blob)}" style="margin:0 auto"></div><div class="files">${resultRow(name + '.gif', 0, blob, 0)}</div>`;
      bindSaves([{ name: name + '.gif', blob }]);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message || 'Gagal membuat GIF (cek internet).')}</div>`; }
    busy(b, false);
  };
}

function toolVideoFrame() {
  openSheet(`${head('Ambil foto dari video')}
    ${dropZone('video/*', false, 'Pilih video')}
    <div id="ed" class="hidden">
      <video id="vp" controls playsinline style="width:100%;max-height:46vh;border-radius:14px;background:#000;margin-top:12px"></video>
      <div class="row" style="margin-top:10px"><button class="btn" id="bk">−1 frame</button><button class="btn" id="fw">+1 frame</button><button class="btn primary" id="cap">${I.image} Ambil foto</button></div>
      <div class="files" id="out"></div>
    </div>`);
  const vp = $('#vp'); let name = 'video'; const outs = [];
  bindDrop(([f]) => { name = baseName(f.name); vp.src = URL.createObjectURL(f); $('#ed').classList.remove('hidden'); $('#drop').classList.add('hidden'); });
  $('#bk').onclick = () => { vp.pause(); vp.currentTime = Math.max(0, vp.currentTime - 1 / 30); };
  $('#fw').onclick = () => { vp.pause(); vp.currentTime = Math.min(vp.duration, vp.currentTime + 1 / 30); };
  $('#cap').onclick = async () => {
    const c = document.createElement('canvas'); c.width = vp.videoWidth; c.height = vp.videoHeight; c.getContext('2d').drawImage(vp, 0, 0);
    outs.push({ name: `${name}_${fmtTime(vp.currentTime).replace(/[:.]/g, '-')}.png`, blob: await canvasToBlob(c, 'image/png') });
    $('#out').innerHTML = outs.map((o, i) => resultRow(o.name, 0, o.blob, i)).join('') + (outs.length > 1 ? `<button class="btn primary block" id="saveAll">${I.download} Simpan semua</button>` : ''); bindSaves(outs);
  };
}

function toolTts() {
  openSheet(`${head('Teks ke suara')}
    <textarea class="input" id="tx" rows="6" placeholder="Ketik atau tempel teks yang mau dibacakan…"></textarea>
    <div class="row"><div><label class="lbl">Suara</label><select class="input" id="vo"></select></div></div>
    ${rangeRow('rt', 'Kecepatan', 0.5, 2, 0.1, 1, '×')}${rangeRow('pt', 'Nada', 0.5, 2, 0.1, 1)}
    <div class="row" style="margin-top:12px"><button class="btn primary" id="go">${I.play} Bacakan</button><button class="btn" id="st">Berhenti</button></div>
    <div class="note">Memakai suara bawaan perangkat. Untuk hafalan, latihan pengucapan, atau mendengarkan materi.</div>`);
  const ss = window.speechSynthesis; if (!ss) { $('#go').disabled = true; toast('Perangkat ini tidak mendukung teks ke suara'); return; }
  const fill = () => { const vs = ss.getVoices().sort((a, b) => (b.lang.startsWith('id') ? 1 : 0) - (a.lang.startsWith('id') ? 1 : 0)); $('#vo').innerHTML = vs.map((v, i) => `<option value="${i}">${esc(v.name)} (${v.lang})</option>`).join('') || '<option>Bawaan</option>'; fill.vs = vs; };
  fill(); ss.onvoiceschanged = fill;
  $('#go').onclick = () => { ss.cancel(); const u = new SpeechSynthesisUtterance($('#tx').value || 'Halo, ketik teks dulu ya'); const v = (fill.vs || [])[+$('#vo').value]; if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'id-ID'; u.rate = +$('#rt').value; u.pitch = +$('#pt').value; ss.speak(u); };
  $('#st').onclick = () => ss.cancel();
  openSheet._close = () => ss.cancel();
}

/* =========================================================
 * PDF
 * ========================================================= */
async function pdfLoadSimple(f) { await loadLib('pdflib'); return PDFLib.PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true }); }
function toolPdfNumber() {
  openSheet(`${head('Nomor halaman PDF')}
    ${dropZone('application/pdf', false, 'Pilih PDF')}
    <div class="row"><div><label class="lbl">Posisi</label><select class="input" id="ps"><option value="bc">Bawah tengah</option><option value="br">Bawah kanan</option><option value="tr">Atas kanan</option></select></div>
      <div><label class="lbl">Format</label><select class="input" id="fm"><option value="n">1, 2, 3</option><option value="hal">Hal. 1 dari 10</option><option value="dash">- 1 -</option></select></div>
      <div><label class="lbl">Mulai dari halaman</label><input class="input" type="number" id="st" min="1" value="1"></div></div>
    <div class="files" id="out"></div>`);
  bindDrop(async ([f]) => {
    try {
      const doc = await pdfLoadSimple(f), font = await doc.embedFont(PDFLib.StandardFonts.Helvetica), pages = doc.getPages(), st = Math.max(1, +$('#st').value), ps = $('#ps').value, fm = $('#fm').value;
      pages.forEach((p, i) => {
        if (i + 1 < st) return; const n = i + 2 - st, tot = pages.length - st + 1;
        const t = fm === 'hal' ? `Hal. ${n} dari ${tot}` : fm === 'dash' ? `- ${n} -` : String(n);
        const { width, height } = p.getSize(), w = font.widthOfTextAtSize(t, 10);
        p.drawText(t, { x: ps === 'bc' ? (width - w) / 2 : width - w - 36, y: ps === 'tr' ? height - 30 : 22, size: 10, font, color: PDFLib.rgb(0.25, 0.25, 0.25) });
      });
      const blob = new Blob([await doc.save()], { type: 'application/pdf' }), name = baseName(f.name) + '_bernomor.pdf';
      $('#out').innerHTML = resultRow(name, f.size, blob, 0); bindSaves([{ name, blob }]);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  });
}
function toolPdfWatermark() {
  openSheet(`${head('Watermark PDF')}
    ${dropZone('application/pdf', false, 'Pilih PDF')}
    <label class="lbl">Teks</label><input class="input" id="tx" value="RAHASIA" maxlength="40">
    ${rangeRow('op', 'Transparansi', 5, 60, 1, 15, '%')}
    <label class="check"><input type="checkbox" id="dg" checked> Miring diagonal</label>
    <div class="files" id="out"></div>`);
  bindDrop(async ([f]) => {
    try {
      const doc = await pdfLoadSimple(f), font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold), t = $('#tx').value || 'TVEIS';
      doc.getPages().forEach((p) => { const { width, height } = p.getSize(), size = Math.min(width, height) / Math.max(4, t.length * 0.62), w = font.widthOfTextAtSize(t, size), dg = $('#dg').checked;
        p.drawText(t, { x: dg ? width / 2 - w * 0.35 : (width - w) / 2, y: dg ? height / 2 - w * 0.35 : height / 2, size, font, color: PDFLib.rgb(0.6, 0.1, 0.1), opacity: +$('#op').value / 100, rotate: PDFLib.degrees(dg ? 45 : 0) }); });
      const blob = new Blob([await doc.save()], { type: 'application/pdf' }), name = baseName(f.name) + '_watermark.pdf';
      $('#out').innerHTML = resultRow(name, f.size, blob, 0); bindSaves([{ name, blob }]);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  });
}
function toolPdfSign() {
  openSheet(`${head('Tanda tangan di PDF')}
    <label class="lbl">1. Pilih PDF</label><input type="file" class="input" id="pf" accept="application/pdf">
    <label class="lbl">2. Gambar tanda tangan / stempel (PNG transparan)</label><input type="file" class="input" id="sf" accept="image/*">
    <div class="note">Belum punya? Buat dulu di alat <b>Tanda tangan digital</b>.</div>
    <div class="row"><div><label class="lbl">Halaman</label><select class="input" id="pg"><option value="last">Terakhir</option><option value="first">Pertama</option><option value="all">Semua</option></select></div>
      <div><label class="lbl">Posisi</label><select class="input" id="ps"><option value="br">Kanan bawah</option><option value="bc">Tengah bawah</option><option value="bl">Kiri bawah</option><option value="c">Tengah</option></select></div>
      <div><label class="lbl">Lebar (%)</label><input class="input" type="number" id="sz" min="5" max="80" value="28"></div></div>
    <button class="btn primary block" id="go">${I.edit} Tempel tanda tangan</button><div class="files" id="out"></div>`);
  $('#go').onclick = async () => {
    const pf = $('#pf').files[0], sf = $('#sf').files[0]; if (!pf || !sf) return toast('Pilih PDF dan gambar tanda tangan');
    try {
      const doc = await pdfLoadSimple(pf), bytes = new Uint8Array(await sf.arrayBuffer());
      const im = /png/.test(sf.type) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const pages = doc.getPages(), sel = $('#pg').value === 'all' ? pages : [$('#pg').value === 'first' ? pages[0] : pages[pages.length - 1]], ps = $('#ps').value;
      sel.forEach((p) => { const { width, height } = p.getSize(), w = width * +$('#sz').value / 100, h = w * im.height / im.width, m = 40;
        p.drawImage(im, { x: ps === 'bl' ? m : ps === 'br' ? width - w - m : (width - w) / 2, y: ps === 'c' ? (height - h) / 2 : m + 20, width: w, height: h }); });
      const blob = new Blob([await doc.save()], { type: 'application/pdf' }), name = baseName(pf.name) + '_ttd.pdf';
      $('#out').innerHTML = resultRow(name, pf.size, blob, 0); bindSaves([{ name, blob }]);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  };
}

/* =========================================================
 * HITUNG-HITUNGAN
 * ========================================================= */
function toolCalc() {
  openSheet(`${head('Kalkulator')}
    <div class="calc-d"><div class="note mono" id="ex"></div><div class="mono" id="rs">0</div></div>
    <div class="calc">${['sin', 'cos', 'tan', '√', '^', 'ln', 'log', 'π', '(', ')', 'C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '±', '0', ',', '='].map((k) => `<button class="btn ${k === '=' ? 'primary' : /[0-9,]/.test(k) ? '' : 'op'}" data-k="${k}">${k}</button>`).join('')}</div>
    <div class="note">Sudut trigonometri dalam derajat. Riwayat: <span id="hs"></span></div>`);
  let e = '', hist = [];
  const evalE = (s) => {
    const js = s.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/,/g, '.').replace(/π/g, 'PI').replace(/√/g, 'sqrt').replace(/\^/g, '**')
      .replace(/(\d+(?:\.\d+)?)%/g, '($1/100)').replace(/log\(/g, 'lg(').replace(/sin\(/g, 'sind(').replace(/cos\(/g, 'cosd(').replace(/tan\(/g, 'tand(');
    if (/[^0-9+\-*/().\sA-Za-z]/.test(js) || (js.match(/[A-Za-z]+/g) || []).some((w) => !['PI', 'sqrt', 'sind', 'cosd', 'tand', 'ln', 'lg'].includes(w))) throw new Error('x');
    const d = Math.PI / 180;
    return new Function('PI', 'sqrt', 'sind', 'cosd', 'tand', 'ln', 'lg', `return (${js})`)(Math.PI, Math.sqrt, (x) => Math.sin(x * d), (x) => Math.cos(x * d), (x) => Math.tan(x * d), Math.log, Math.log10);
  };
  const show = () => { $('#ex').textContent = e; try { const v = e ? evalE(e) : 0; $('#rs').textContent = isFinite(v) ? (+v.toPrecision(12)).toLocaleString('id-ID', { maximumFractionDigits: 10 }) : '–'; } catch { /* belum lengkap */ } };
  $$('.calc [data-k]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.k;
    if (k === 'C') e = ''; else if (k === '⌫') e = e.slice(0, -1);
    else if (k === '=') { try { const v = evalE(e); hist.unshift(`${e} = ${(+v.toPrecision(12)).toLocaleString('id-ID')}`); e = String(+v.toPrecision(12)).replace('.', ','); $('#hs').textContent = hist.slice(0, 3).join(' · '); } catch { toast('Ekspresi tidak valid'); } }
    else if (k === '±') e = e.startsWith('−(') ? e.slice(2, -1) : `−(${e || '0'})`;
    else if (['sin', 'cos', 'tan', 'ln', 'log', '√'].includes(k)) e += k + '(';
    else e += k;
    show();
  }));
  show();
}

function toolLoan() {
  openSheet(`${head('Kalkulator cicilan & kredit')}
    <div class="row"><div><label class="lbl">Jumlah pinjaman (Rp)</label><input class="input mono" id="p" inputmode="numeric" value="20000000"></div><div><label class="lbl">DP (Rp, opsional)</label><input class="input mono" id="dp" inputmode="numeric" value="0"></div></div>
    <div class="row"><div><label class="lbl">Bunga per tahun (%)</label><input class="input" id="r" inputmode="decimal" value="9"></div><div><label class="lbl">Tenor (bulan)</label><input class="input" id="n" inputmode="numeric" value="24"></div></div>
    <div class="seg" id="ty" style="margin-top:12px"><button data-v="flat" class="on">Bunga flat</button><button data-v="eff">Efektif (anuitas)</button></div>
    <div class="tiles" id="res" style="margin-top:14px"></div>
    <details class="mx-more"><summary>Tabel angsuran</summary><div id="tb"></div></details>
    <div class="note">Hanya perkiraan. Biaya admin, asuransi, dan denda tiap lembaga berbeda.</div>`);
  const getTy = segment($('#ty'), () => calc());
  const calc = () => {
    const P = Math.max(0, num($('#p').value) - num($('#dp').value)), r = num($('#r').value) / 100, n = Math.max(1, Math.round(num($('#n').value)));
    let rows = [], pay;
    if (getTy() === 'flat') { const bunga = P * r / 12; pay = P / n + bunga; for (let i = 1, s = P; i <= n; i++) { s -= P / n; rows.push([i, P / n, bunga, Math.max(0, s)]); } }
    else { const i = r / 12; pay = i ? P * i / (1 - Math.pow(1 + i, -n)) : P / n; let s = P; for (let k = 1; k <= n; k++) { const b = s * i, pk = pay - b; s -= pk; rows.push([k, pk, b, Math.max(0, s)]); } }
    const tot = pay * n;
    $('#res').innerHTML = `<div class="tile"><small>Angsuran / bulan</small><b>${idr(pay)}</b></div><div class="tile"><small>Total bunga</small><b>${idr(tot - P)}</b></div><div class="tile"><small>Total bayar</small><b>${idr(tot)}</b></div>`;
    $('#tb').innerHTML = `<div class="table-wrap"><table class="tbl"><tr><th>Bln</th><th>Pokok</th><th>Bunga</th><th>Sisa</th></tr>${rows.map((r2) => `<tr><td>${r2[0]}</td><td>${idr(r2[1])}</td><td>${idr(r2[2])}</td><td>${idr(r2[3])}</td></tr>`).join('')}</table></div>`;
  };
  ['p', 'dp', 'r', 'n'].forEach((id) => ($('#' + id).oninput = calc));
  calc();
}

function toolZakat() {
  openSheet(`${head('Kalkulator zakat')}
    <div class="seg" id="ty"><button data-v="mal" class="on">Zakat mal</button><button data-v="profesi">Penghasilan</button><button data-v="fitrah">Fitrah</button></div>
    <div id="f"></div><div class="tiles" id="res" style="margin-top:14px"></div>
    <div class="note">Perhitungan umum (nisab 85 gram emas, kadar 2,5%). Untuk kepastian, tanyakan ke BAZNAS atau ustaz setempat.</div>`);
  let ty = 'mal';
  const forms = {
    mal: `<div class="row"><div><label class="lbl">Harga emas per gram (Rp)</label><input class="input mono" id="em" inputmode="numeric" value="${store.get('hargaEmas', 1500000)}"></div></div>
      <div class="row"><div><label class="lbl">Tabungan & deposito</label><input class="input mono" id="a1" inputmode="numeric" value="0"></div><div><label class="lbl">Emas, saham, piutang lancar</label><input class="input mono" id="a2" inputmode="numeric" value="0"></div></div>
      <div class="row"><div><label class="lbl">Utang jatuh tempo</label><input class="input mono" id="a3" inputmode="numeric" value="0"></div></div>`,
    profesi: `<div class="row"><div><label class="lbl">Harga emas per gram (Rp)</label><input class="input mono" id="em" inputmode="numeric" value="${store.get('hargaEmas', 1500000)}"></div></div>
      <div class="row"><div><label class="lbl">Penghasilan per bulan</label><input class="input mono" id="a1" inputmode="numeric" value="0"></div><div><label class="lbl">Bonus / lainnya per bulan</label><input class="input mono" id="a2" inputmode="numeric" value="0"></div></div>`,
    fitrah: `<div class="row"><div><label class="lbl">Jumlah jiwa</label><input class="input" id="a1" type="number" min="1" value="4"></div><div><label class="lbl">Harga beras per kg (Rp)</label><input class="input mono" id="a2" inputmode="numeric" value="15000"></div></div>`
  };
  const calc = () => {
    if (ty === 'fitrah') { const j = num($('#a1').value), h = num($('#a2').value); $('#res').innerHTML = `<div class="tile"><small>Beras</small><b>${(j * 2.5).toLocaleString('id-ID')} kg</b><em>2,5 kg × ${j} jiwa</em></div><div class="tile"><small>Atau uang</small><b>${idr(j * 2.5 * h)}</b></div>`; return; }
    const em = num($('#em').value); store.set('hargaEmas', em); const nisab = 85 * em;
    if (ty === 'mal') { const harta = num($('#a1').value) + num($('#a2').value) - num($('#a3').value), wajib = harta >= nisab; $('#res').innerHTML = `<div class="tile"><small>Harta bersih</small><b>${idr(harta)}</b><em>nisab ${idr(nisab)}</em></div><div class="tile"><small>Zakat (2,5%)</small><b>${wajib ? idr(harta * 0.025) : 'Belum wajib'}</b><em>${wajib ? 'harta sudah 1 tahun (haul)' : 'di bawah nisab'}</em></div>`; }
    else { const p = num($('#a1').value) + num($('#a2').value), ns = nisab / 12, wajib = p >= ns; $('#res').innerHTML = `<div class="tile"><small>Penghasilan / bulan</small><b>${idr(p)}</b><em>nisab bulanan ${idr(ns)}</em></div><div class="tile"><small>Zakat / bulan</small><b>${wajib ? idr(p * 0.025) : 'Belum wajib'}</b></div>`; }
  };
  const draw = () => { $('#f').innerHTML = forms[ty]; $$('#f input').forEach((i) => (i.oninput = calc)); calc(); };
  segment($('#ty'), (v) => { ty = v; draw(); });
  draw();
}

function toolBmi() {
  openSheet(`${head('BMI & berat ideal')}
    <div class="row"><div><label class="lbl">Tinggi (cm)</label><input class="input" id="h" type="number" value="165"></div><div><label class="lbl">Berat (kg)</label><input class="input" id="w" type="number" value="60"></div></div>
    <div class="tiles" id="res" style="margin-top:14px"></div>
    <div class="note">BMI hanya perkiraan umum untuk dewasa dan tidak menggantikan saran tenaga kesehatan.</div>`);
  const calc = () => {
    const h = num($('#h').value) / 100, w = num($('#w').value); if (!h || !w) return;
    const b = w / (h * h), cat = b < 18.5 ? ['Kurang', 'var(--warn)'] : b < 25 ? ['Normal', 'var(--ok)'] : b < 30 ? ['Berlebih', 'var(--warn)'] : ['Obesitas', 'var(--danger)'];
    $('#res').innerHTML = `<div class="tile"><small>BMI</small><b>${b.toFixed(1).replace('.', ',')}</b><em style="color:${cat[1]}">${cat[0]}</em></div><div class="tile"><small>Rentang berat normal</small><b>${Math.round(18.5 * h * h)}–${Math.round(24.9 * h * h)} kg</b><em>untuk tinggi ${Math.round(h * 100)} cm</em></div>`;
  };
  ['h', 'w'].forEach((id) => ($('#' + id).oninput = calc)); calc();
}

function toolCurrency() {
  openSheet(`${head('Kurs mata uang')}
    <div class="row"><div style="flex:2"><label class="lbl">Jumlah</label><input class="input mono" id="a" inputmode="decimal" value="100"></div><div><label class="lbl">Dari</label><select class="input" id="f"></select></div><div><label class="lbl">Ke</label><select class="input" id="t"></select></div></div>
    <div class="color-big" id="res" style="background:var(--glass-2);color:var(--text);font-size:26px">–</div><div class="note" id="dt"></div>
    <div class="kv" id="ls"></div>`);
  const cur = ['USD', 'IDR', 'EUR', 'SGD', 'MYR', 'JPY', 'CNY', 'SAR', 'KRW', 'AUD', 'GBP', 'THB', 'HKD', 'INR', 'PHP'];
  $('#f').innerHTML = $('#t').innerHTML = cur.map((c) => `<option>${c}</option>`).join('');
  $('#f').value = 'USD'; $('#t').value = 'IDR';
  let rates = store.get('fx', null);
  const calc = () => {
    if (!rates) return; const a = num($('#a').value), f = $('#f').value, t = $('#t').value;
    const v = a / (rates.rates[f] || 1) * (rates.rates[t] || 1);
    $('#res').textContent = `${v.toLocaleString('id-ID', { maximumFractionDigits: t === 'IDR' || t === 'JPY' || t === 'KRW' ? 0 : 2 })} ${t}`;
    $('#dt').textContent = `Kurs acuan ${rates.date} (European Central Bank via frankfurter.app).`;
    $('#ls').innerHTML = ['USD', 'SGD', 'MYR', 'SAR', 'EUR', 'CNY', 'JPY'].filter((c) => c !== 'IDR').map((c) => `<div><span>1 ${c}</span><b>${idr(rates.rates.IDR / rates.rates[c])}</b></div>`).join('');
  };
  ['a', 'f', 't'].forEach((id) => ($('#' + id).oninput = $('#' + id).onchange = calc));
  (async () => {
    try { const j = await (await fetch('https://api.frankfurter.app/latest?from=EUR')).json(); j.rates.EUR = 1; rates = j; store.set('fx', j); }
    catch { if (!rates) $('#res').textContent = 'Tidak bisa ambil kurs (cek internet)'; }
    calc();
  })();
  calc();
}

/* =========================================================
 * SEHARI-HARI
 * ========================================================= */
function toolPrayer() {
  openSheet(`${head('Jadwal sholat')}
    <div class="row"><div style="flex:2"><label class="lbl">Kota</label><input class="input" id="c" value="${esc(store.get('sholatCity', 'Jakarta'))}" placeholder="mis. Cilacap"></div><button class="btn" id="go" style="flex:none;align-self:flex-end">${I.search} Cari</button></div>
    <div id="out"><div class="skeleton" style="height:220px"></div></div>
    <div class="note">Metode Kemenag RI (Fajr 20°, Isya 18°) dari api.aladhan.com. Selisih 1–2 menit dari jadwal masjid setempat itu wajar.</div>`);
  const load = async () => {
    const city = $('#c').value.trim() || 'Jakarta'; store.set('sholatCity', city);
    $('#out').innerHTML = '<div class="skeleton" style="height:220px"></div>';
    try {
      const j = await (await fetch(`https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}&country=Indonesia&method=20`)).json();
      if (j.code !== 200) throw new Error('Kota tidak ditemukan');
      const t = j.data.timings, names = [['Imsak', 'Imsak'], ['Fajr', 'Subuh'], ['Sunrise', 'Terbit'], ['Dhuhr', 'Dzuhur'], ['Asr', 'Ashar'], ['Maghrib', 'Maghrib'], ['Isha', 'Isya']];
      const now = new Date(), mins = now.getHours() * 60 + now.getMinutes(), toM = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
      const next = names.find(([k]) => k !== 'Sunrise' && k !== 'Imsak' && toM(t[k]) > mins);
      $('#out').innerHTML = `<div class="note">${esc(j.data.date.readable)} · ${esc(j.data.date.hijri.day + ' ' + j.data.date.hijri.month.en + ' ' + j.data.date.hijri.year)} H</div>
        <div class="prayer">${names.map(([k, n]) => `<div class="${next && next[0] === k ? 'on' : ''}"><span>${n}</span><b class="mono">${t[k]}</b></div>`).join('')}</div>
        ${next ? `<div class="note" style="text-align:center">Berikutnya <b>${next[1]}</b> sekitar ${Math.floor((toM(t[next[0]]) - mins) / 60)} jam ${(toM(t[next[0]]) - mins) % 60} menit lagi</div>` : ''}`;
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message || 'Gagal memuat jadwal')}</div>`; }
  };
  $('#go').onclick = load; $('#c').onkeydown = (e) => e.key === 'Enter' && load();
  load();
}

function toolRandom() {
  openSheet(`${head('Undian & bagi kelompok')}
    <div class="seg" id="md"><button data-v="pick" class="on">Pilih pemenang</button><button data-v="group">Bagi kelompok</button><button data-v="dice">Dadu & koin</button></div>
    <div id="f"></div><div id="out"></div>`);
  const drawF = (m) => {
    if (m === 'dice') { $('#f').innerHTML = `<div class="row" style="margin-top:12px"><button class="btn primary" id="d6">🎲 Lempar dadu</button><button class="btn" id="cn">🪙 Lempar koin</button><button class="btn" id="nr">Angka acak 1–100</button></div>`;
      const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
      $('#d6').onclick = () => ($('#out').innerHTML = `<div class="color-big">${rnd(6) + 1}</div>`);
      $('#cn').onclick = () => ($('#out').innerHTML = `<div class="color-big">${rnd(2) ? 'Angka' : 'Gambar'}</div>`);
      $('#nr').onclick = () => ($('#out').innerHTML = `<div class="color-big">${rnd(100) + 1}</div>`); return; }
    $('#f').innerHTML = `<label class="lbl">Daftar nama (satu per baris)</label><textarea class="input" id="nm" rows="6" placeholder="Andi&#10;Budi&#10;Citra">${esc(store.get('names', ''))}</textarea>
      <div class="row"><div><label class="lbl">${m === 'pick' ? 'Jumlah pemenang' : 'Jumlah kelompok'}</label><input class="input" type="number" id="k" min="1" value="${m === 'pick' ? 1 : 4}"></div></div>
      <button class="btn primary block" id="go">${I.refresh} ${m === 'pick' ? 'Undi sekarang' : 'Bagi kelompok'}</button>`;
    $('#go').onclick = () => {
      const names = $('#nm').value.split('\n').map((s) => s.trim()).filter(Boolean); store.set('names', $('#nm').value);
      if (!names.length) return toast('Isi daftar nama dulu');
      for (let i = names.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [names[i], names[j]] = [names[j], names[i]]; }
      const k = Math.max(1, +$('#k').value);
      if (m === 'pick') $('#out').innerHTML = `<div class="color-big" style="font-size:24px">${names.slice(0, k).map(esc).join('<br>')}</div>`;
      else { const g = Array.from({ length: Math.min(k, names.length) }, () => []); names.forEach((n, i) => g[i % g.length].push(n));
        $('#out').innerHTML = `<div class="groups">${g.map((x, i) => `<div class="card"><b>Kelompok ${i + 1}</b><div class="note">${x.map(esc).join('<br>')}</div></div>`).join('')}</div><button class="btn block" id="cpg">${I.copy} Salin hasil</button>`;
        $('#cpg').onclick = () => copyText(g.map((x, i) => `Kelompok ${i + 1}:\n${x.join('\n')}`).join('\n\n')); }
    };
  };
  segment($('#md'), drawF); drawF('pick');
}

function toolStopwatch() {
  openSheet(`${head('Stopwatch & hitung mundur')}
    <div class="seg" id="md"><button data-v="sw" class="on">Stopwatch</button><button data-v="cd">Hitung mundur</button></div>
    <div class="pomo"><div class="pomo-t mono" id="tm">00:00.0</div></div>
    <div id="cdi" class="hidden"><div class="row"><div><label class="lbl">Menit</label><input class="input" type="number" id="mn" value="5" min="0"></div><div><label class="lbl">Detik</label><input class="input" type="number" id="sc" value="0" min="0" max="59"></div></div></div>
    <div class="row" style="margin-top:12px"><button class="btn primary" id="go">${I.play} Mulai</button><button class="btn" id="lp">Putaran</button><button class="btn" id="rs">${I.refresh} Ulang</button></div>
    <div class="files" id="laps"></div>`);
  let md = 'sw', t0 = 0, acc = 0, run = false, iv = null, laps = [], target = 0;
  const fmt = (ms) => { ms = Math.max(0, ms); const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, d = Math.floor(ms / 100) % 10; return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`; };
  const el = () => acc + (run ? performance.now() - t0 : 0);
  const tick = () => { if (!$('#tm')) return clearInterval(iv); const v = md === 'sw' ? el() : target - el(); $('#tm').textContent = fmt(v); if (md === 'cd' && run && v <= 0) { run = false; clearInterval(iv); beep(5); toast('Waktu habis!', 4000); $('#go').innerHTML = `${I.play} Mulai`; } };
  segment($('#md'), (v) => { md = v; $('#cdi').classList.toggle('hidden', v !== 'cd'); $('#lp').classList.toggle('hidden', v === 'cd'); $('#rs').click(); });
  $('#go').onclick = () => {
    if (!run) { if (md === 'cd' && !acc) target = (num($('#mn').value) * 60 + num($('#sc').value)) * 1000; t0 = performance.now(); run = true; iv = setInterval(tick, 100); $('#go').innerHTML = 'Jeda'; }
    else { acc = el(); run = false; clearInterval(iv); $('#go').innerHTML = `${I.play} Lanjut`; }
  };
  $('#lp').onclick = () => { if (!run) return; laps.unshift(el()); $('#laps').innerHTML = laps.map((l, i) => `<div class="item"><div class="meta"><b>Putaran ${laps.length - i}</b></div><b class="mono">${fmt(l)}</b></div>`).join(''); };
  $('#rs').onclick = () => { run = false; clearInterval(iv); acc = 0; laps = []; $('#laps').innerHTML = ''; $('#go').innerHTML = `${I.play} Mulai`; $('#tm').textContent = md === 'cd' ? fmt((num($('#mn').value) * 60 + num($('#sc').value)) * 1000) : '00:00.0'; };
  openSheet._close = () => clearInterval(iv);
}

function toolNotes() {
  let notes = store.get('notes', []);
  openSheet(`${head('Catatan cepat')}
    <form id="nf" class="row"><input class="input" id="nt" placeholder="Tulis catatan / to-do lalu Enter" style="flex:3"><button class="btn primary" style="flex:none">${I.plus}</button></form>
    <div class="files" id="ls"></div>
    <div class="note">Tersimpan di perangkat ini saja.</div>`);
  const draw = () => {
    $('#ls').innerHTML = notes.length ? notes.map((n, i) => `<div class="item"><input type="checkbox" data-ck="${i}" ${n.d ? 'checked' : ''}><div class="meta"><b style="${n.d ? 'text-decoration:line-through;opacity:.5' : ''};white-space:normal">${esc(n.t)}</b><small>${new Date(n.at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</small></div><button class="btn sm" data-cp="${i}">${I.copy}</button><button class="btn sm danger" data-rm="${i}">${I.trash}</button></div>`).join('') : '<div class="empty">Belum ada catatan.</div>';
    $$('#ls [data-ck]').forEach((c) => (c.onchange = () => { notes[+c.dataset.ck].d = c.checked; store.set('notes', notes); draw(); }));
    $$('#ls [data-cp]').forEach((b) => (b.onclick = () => copyText(notes[+b.dataset.cp].t)));
    $$('#ls [data-rm]').forEach((b) => (b.onclick = () => { notes.splice(+b.dataset.rm, 1); store.set('notes', notes); draw(); }));
  };
  $('#nf').onsubmit = (e) => { e.preventDefault(); const t = $('#nt').value.trim(); if (!t) return; notes.unshift({ t, at: Date.now(), d: false }); store.set('notes', notes); $('#nt').value = ''; draw(); };
  draw();
}

function toolWifiQr() {
  openSheet(`${head('QR WiFi')}
    <label class="lbl">Nama WiFi (SSID)</label><input class="input" id="ss" placeholder="mis. Warung Kopi Affan">
    <label class="lbl">Password</label><input class="input" id="pw" type="text">
    <div class="row"><div><label class="lbl">Keamanan</label><select class="input" id="sc"><option value="WPA">WPA/WPA2</option><option value="WEP">WEP</option><option value="nopass">Tanpa password</option></select></div></div>
    <button class="btn primary block" id="go">${I.qr} Buat QR WiFi</button><div id="out"></div>
    <div class="note">Tamu cukup scan pakai kamera HP untuk langsung tersambung. Cocok ditempel di kafe, toko, atau kos.</div>`);
  $('#go').onclick = async () => {
    const e = (s) => s.replace(/([\\;,:"])/g, '\\$1'), ss = $('#ss').value.trim(); if (!ss) return toast('Isi nama WiFi');
    const txt = `WIFI:T:${$('#sc').value};S:${e(ss)};${$('#sc').value === 'nopass' ? '' : `P:${e($('#pw').value)};`};`;
    await loadLib('qrcode'); const box = document.createElement('div'); new QRCode(box, { text: txt, width: 800, height: 800, correctLevel: QRCode.CorrectLevel.M }); await sleep(80);
    const c = box.querySelector('canvas'), o = document.createElement('canvas'); o.width = 920; o.height = 1080; const x = o.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 60, 60); x.fillStyle = '#111'; x.textAlign = 'center';
    x.font = '800 46px system-ui, sans-serif'; x.fillText('Scan untuk WiFi', 460, 930); x.font = '500 34px system-ui, sans-serif'; x.fillText(ss, 460, 985);
    const blob = await canvasToBlob(o, 'image/png');
    $('#out').innerHTML = `<div class="qr-box"><img src="${URL.createObjectURL(blob)}" style="width:220px"></div><button class="btn primary block" id="sv">${I.download} Simpan QR</button>`;
    $('#sv').onclick = () => saveBlob(blob, 'qr_wifi.png');
  };
}

function toolFancyText() {
  openSheet(`${head('Teks keren untuk bio')}
    <input class="input" id="tx" value="Tveis Keren" placeholder="Ketik teks…">
    <div class="files" id="out" style="margin-top:12px"></div>
    <div class="note">Ketuk untuk menyalin. Bisa dipakai di bio Instagram, TikTok, nama WhatsApp, dll.</div>`);
  const map = (s, A, a, d) => [...s].map((ch) => { const c = ch.codePointAt(0); if (c >= 65 && c <= 90 && A) return String.fromCodePoint(A + c - 65); if (c >= 97 && c <= 122 && a) return String.fromCodePoint(a + c - 97); if (c >= 48 && c <= 57 && d) return String.fromCodePoint(d + c - 48); return ch; }).join('');
  const styles = [['Tebal', (s) => map(s, 0x1d400, 0x1d41a, 0x1d7ce)], ['Miring', (s) => map(s, 0x1d434, 0x1d44e)], ['Tebal miring', (s) => map(s, 0x1d468, 0x1d482)], ['Sans tebal', (s) => map(s, 0x1d5d4, 0x1d5ee, 0x1d7ec)],
    ['Tulisan tangan', (s) => map(s, 0x1d4d0, 0x1d4ea)], ['Gotik', (s) => map(s, 0x1d56c, 0x1d586)], ['Garis ganda', (s) => map(s, 0x1d538, 0x1d552, 0x1d7d8)], ['Mesin ketik', (s) => map(s, 0x1d670, 0x1d68a, 0x1d7f6)],
    ['Lingkaran', (s) => map(s, 0x24b6, 0x24d0)], ['Lebar', (s) => [...s].map((c) => (c === ' ' ? '　' : c.charCodeAt(0) >= 33 && c.charCodeAt(0) <= 126 ? String.fromCharCode(c.charCodeAt(0) + 0xfee0) : c)).join('')],
    ['Kecil', (s) => [...s.toLowerCase()].map((c) => ('abcdefghijklmnopqrstuvwxyz'.indexOf(c) >= 0 ? 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ'['abcdefghijklmnopqrstuvwxyz'.indexOf(c)] : c)).join('')],
    ['Coret', (s) => [...s].map((c) => c + '̶').join('')], ['Garis bawah', (s) => [...s].map((c) => c + '̲').join('')], ['Terbalik', (s) => [...s].reverse().map((c) => ({ a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ı', j: 'ɾ', k: 'ʞ', m: 'ɯ', n: 'u', p: 'd', q: 'b', r: 'ɹ', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', y: 'ʎ' }[c.toLowerCase()] || c)).join('')]];
  const draw = () => { const t = $('#tx').value; $('#out').innerHTML = styles.map(([n, f], i) => `<div class="item click" data-i2="${i}"><div class="meta"><b style="white-space:normal;font-size:16px">${esc(f(t))}</b><small>${n}</small></div>${I.copy}</div>`).join(''); $$('#out [data-i2]').forEach((el) => (el.onclick = () => copyText(styles[+el.dataset.i2][1]($('#tx').value)))); };
  $('#tx').oninput = draw; draw();
}

/* ---------- Barcode (Code 128) ---------- */
function code128(text) {
  const P = ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', '211214', '211232', '2331112'];
  const codes = [104]; for (const ch of text) { const v = ch.charCodeAt(0) - 32; if (v < 0 || v > 94) throw new Error('Hanya huruf/angka/simbol ASCII'); codes.push(v); }
  let sum = codes[0]; for (let i = 1; i < codes.length; i++) sum += codes[i] * i; codes.push(sum % 103, 106);
  return codes.map((c) => P[c]).join('');
}
function toolBarcode() {
  openSheet(`${head('Barcode produk')}
    <label class="lbl">Kode / SKU</label><input class="input mono" id="tx" value="TVEIS-001" maxlength="40">
    <label class="lbl">Label di bawah (opsional)</label><input class="input" id="lb" placeholder="mis. Kaos Hitam L — Rp85.000">
    <div class="stage" style="background:#fff;padding:16px;text-align:center"><canvas id="cv" style="max-width:100%"></canvas></div>
    <div class="row" style="margin-top:10px"><button class="btn primary" id="sv">${I.download} Simpan PNG</button></div>
    <div class="note">Format Code 128, bisa dibaca scanner kasir & aplikasi stok. Untuk label harga, stok gudang, atau inventaris.</div>`);
  const draw = () => {
    const c = $('#cv'), x = c.getContext('2d');
    try {
      const pat = code128($('#tx').value || ' '), unit = 3, quiet = 10 * unit, lb = $('#lb').value.trim();
      const w = [...pat].reduce((a, n) => a + +n, 0) * unit + quiet * 2, h = 160 + (lb ? 70 : 40);
      c.width = w; c.height = h; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#000';
      let px = quiet; [...pat].forEach((n, i) => { const ww = +n * unit; if (i % 2 === 0) x.fillRect(px, 10, ww, 150); px += ww; });
      x.textAlign = 'center'; x.font = '600 26px ui-monospace, monospace'; x.fillText($('#tx').value, w / 2, 192);
      if (lb) { x.font = '500 24px system-ui, sans-serif'; x.fillText(lb, w / 2, 228); }
    } catch (e) { toast(e.message); }
  };
  ['tx', 'lb'].forEach((id) => ($('#' + id).oninput = draw));
  $('#sv').onclick = async () => saveBlob(await canvasToBlob($('#cv'), 'image/png'), 'barcode_' + ($('#tx').value || 'kode').replace(/[^\w-]/g, '_') + '.png');
  draw();
}

/* ---------- Alat developer ---------- */
function toolDev() {
  openSheet(`${head('Alat developer')}
    <div class="filter-chips" id="md" style="flex-wrap:wrap">${['JSON', 'URL', 'Base64 teks', 'Hash', 'UUID', 'Timestamp'].map((m, i) => `<button data-m="${i}" class="${i ? '' : 'on'}">${m}</button>`).join('')}</div>
    <textarea class="input mono" id="in" rows="7" style="margin-top:12px;font-size:13px" placeholder="Masukkan teks…"></textarea>
    <div class="row" id="acts" style="margin-top:10px"></div>
    <textarea class="input mono" id="out" rows="7" readonly style="margin-top:10px;font-size:13px"></textarea>
    <button class="btn block" id="cp">${I.copy} Salin hasil</button>`);
  const set = (v) => ($('#out').value = v);
  const A = [
    [['Rapikan', () => set(JSON.stringify(JSON.parse($('#in').value), null, 2))], ['Ringkas', () => set(JSON.stringify(JSON.parse($('#in').value)))], ['Validasi', () => { JSON.parse($('#in').value); set('JSON valid ✓'); }]],
    [['Encode', () => set(encodeURIComponent($('#in').value))], ['Decode', () => set(decodeURIComponent($('#in').value))]],
    [['Encode', () => set(btoa(unescape(encodeURIComponent($('#in').value))))], ['Decode', () => set(decodeURIComponent(escape(atob($('#in').value.trim()))))]],
    [['SHA-256', async () => set([...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode($('#in').value)))].map((b) => b.toString(16).padStart(2, '0')).join(''))], ['SHA-1', async () => set([...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode($('#in').value)))].map((b) => b.toString(16).padStart(2, '0')).join(''))]],
    [['Buat 5 UUID', () => set(Array.from({ length: 5 }, () => crypto.randomUUID ? crypto.randomUUID() : '').join('\n'))]],
    [['Sekarang', () => set(`${Math.floor(Date.now() / 1000)}\n${Date.now()}\n${new Date().toISOString()}`)], ['Timestamp → tanggal', () => { const v = +$('#in').value.trim(); set(new Date(v < 1e12 ? v * 1000 : v).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'long' })); }]]
  ];
  const pick = (i) => { $$('#md button').forEach((b) => b.classList.toggle('on', +b.dataset.m === i)); $('#acts').innerHTML = A[i].map(([l], k) => `<button class="btn" data-a="${k}">${l}</button>`).join(''); $$('#acts [data-a]').forEach((b) => (b.onclick = async () => { try { await A[i][+b.dataset.a][1](); } catch (e) { set('Error: ' + e.message); } })); };
  $$('#md button').forEach((b) => (b.onclick = () => pick(+b.dataset.m)));
  $('#cp').onclick = () => copyText($('#out').value);
  pick(0);
}
