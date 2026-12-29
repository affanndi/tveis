/* =========================================================
 * TVEIS — sensor, musik, kerja & seru (dimuat sebelum tools.js)
 * ========================================================= */
'use strict';

async function micStream() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Mikrofon tidak didukung perangkat ini');
  try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch { throw new Error('Izin mikrofon ditolak'); }
}
const stopStream = (s) => s && s.getTracks().forEach((t) => t.stop());

/* ---------- Tuner gitar / ukulele / nada ---------- */
const NOTE_N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const TUNINGS = { gitar: [['E2', 82.41], ['A2', 110], ['D3', 146.83], ['G3', 196], ['B3', 246.94], ['E4', 329.63]], ukulele: [['G4', 392], ['C4', 261.63], ['E4', 329.63], ['A4', 440]], bass: [['E1', 41.2], ['A1', 55], ['D2', 73.42], ['G2', 98]], bebas: [] };
function autoCorr(buf, sr) {
  let n = buf.length, rms = 0; for (let i = 0; i < n; i++) rms += buf[i] * buf[i]; rms = Math.sqrt(rms / n); if (rms < 0.01) return -1;
  let a = 0, b = n - 1; while (a < n / 2 && Math.abs(buf[a]) < 0.2) a++; while (b > n / 2 && Math.abs(buf[b]) < 0.2) b--;
  buf = buf.slice(a, b); n = buf.length; const c = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) c[i] += buf[j] * buf[j + i];
  let d = 0; while (d < n - 1 && c[d] > c[d + 1]) d++;
  let mx = -1, mp = -1; for (let i = d; i < n; i++) if (c[i] > mx) { mx = c[i]; mp = i; }
  if (mp < 1) return -1; const x1 = c[mp - 1], x2 = c[mp], x3 = c[mp + 1] || 0, A = (x1 + x3 - 2 * x2) / 2, B = (x3 - x1) / 2;
  return sr / (A ? mp - B / (2 * A) : mp);
}
function toolTuner() {
  openSheet(`${head('Tuner gitar & nada')}
    <div class="seg" id="ins"><button data-v="gitar" class="on">Gitar</button><button data-v="ukulele">Ukulele</button><button data-v="bass">Bass</button><button data-v="bebas">Bebas</button></div>
    <div class="tuner"><div class="tn-note" id="nt">–</div><div class="tn-hz" id="hz">Petik satu senar…</div>
      <div class="tn-bar"><div class="tn-mid"></div><div class="tn-needle" id="nd"></div></div><div class="tn-st" id="st"></div></div>
    <div class="strings" id="strs"></div>
    <button class="btn primary block" id="go">${I.mic} Mulai dengarkan</button>
    <div class="note">Dekatkan HP ke gitar, petik satu senar dan biarkan berbunyi. Jarum di tengah dan hijau = sudah pas.</div>`);
  let ins = 'gitar', st = null, ctx = null, raf = 0;
  const strs = () => ($('#strs').innerHTML = TUNINGS[ins].map(([n, f]) => `<button class="chip" data-f="${f}">${n}</button>`).join(''), $$('#strs [data-f]').forEach((b) => (b.onclick = () => { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.value = +b.dataset.f; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(0.3, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 1.6); o.start(); o.stop(a.currentTime + 1.7); })));
  segment($('#ins'), (v) => { ins = v; strs(); }); strs();
  const stop = () => { cancelAnimationFrame(raf); stopStream(st); st = null; ctx && ctx.close(); ctx = null; };
  openSheet._close = stop;
  $('#go').onclick = async () => {
    if (st) { stop(); $('#go').innerHTML = `${I.mic} Mulai dengarkan`; hydrateIcons($('#go')); return; }
    try { st = await micStream(); } catch (e) { return toast(e.message); }
    ctx = new AudioContext(); const an = ctx.createAnalyser(); an.fftSize = 2048; ctx.createMediaStreamSource(st).connect(an);
    const buf = new Float32Array(an.fftSize); $('#go').textContent = 'Berhenti';
    let last = 0;
    const loop = (t) => {
      raf = requestAnimationFrame(loop); if (t - last < 70 || !$('#nt')) return; last = t;
      an.getFloatTimeDomainData(buf); const f = autoCorr(buf, ctx.sampleRate); if (f < 25 || f > 2000) return;
      let target, name;
      if (TUNINGS[ins].length) { [name, target] = TUNINGS[ins].reduce((a, s) => (Math.abs(Math.log2(f / s[1])) < Math.abs(Math.log2(f / a[1])) ? s : a)); }
      else { const m = Math.round(12 * Math.log2(f / 440)) + 69; target = 440 * 2 ** ((m - 69) / 12); name = NOTE_N[m % 12] + (Math.floor(m / 12) - 1); }
      const cents = Math.max(-50, Math.min(50, Math.round(1200 * Math.log2(f / target))));
      $('#nt').textContent = name; $('#hz').textContent = f.toFixed(1) + ' Hz';
      $('#nd').style.left = 50 + cents + '%'; const ok = Math.abs(cents) <= 5;
      $('#nd').classList.toggle('ok', ok); $('#st').textContent = ok ? '✓ Pas!' : cents < 0 ? `Terlalu rendah ${-cents}¢ → kencangkan` : `Terlalu tinggi ${cents}¢ → kendurkan`;
      $$('#strs [data-f]').forEach((b) => b.classList.toggle('on', b.textContent === name));
    };
    raf = requestAnimationFrame(loop);
  };
}

/* ---------- Pengukur kebisingan (dB) ---------- */
function toolDb() {
  openSheet(`${head('Pengukur kebisingan')}
    <div class="db-big"><b id="db">–</b><small>dB (perkiraan)</small><em id="lv"></em></div>
    <canvas id="gr" class="db-graph" width="600" height="120"></canvas>
    <div class="tiles"><div class="tile"><small>Rata-rata</small><b id="av">–</b></div><div class="tile"><small>Tertinggi</small><b id="mx">–</b></div></div>
    <button class="btn primary block" id="go">${I.mic} Mulai ukur</button>
    <div class="note">Mikrofon HP tidak dikalibrasi, hasil ±5–10 dB. Patokan: bisikan 30, obrolan 60, lalu lintas 80, konser 100+. Di atas 85 dB dalam waktu lama bisa merusak pendengaran.</div>`);
  let st = null, ctx = null, iv = 0; const hist = [];
  const LV = [[35, 'Sangat sepi', '#3ee28d'], [55, 'Tenang', '#3ee28d'], [70, 'Normal / obrolan', '#ffc66b'], [85, 'Bising', '#ff9b45'], [999, 'Berbahaya bila lama', '#ff4d6d']];
  const stop = () => { clearInterval(iv); stopStream(st); st = null; ctx && ctx.close(); ctx = null; };
  openSheet._close = stop;
  $('#go').onclick = async () => {
    if (st) { stop(); $('#go').textContent = 'Mulai ukur'; return; }
    try { st = await micStream(); } catch (e) { return toast(e.message); }
    ctx = new AudioContext(); const an = ctx.createAnalyser(); an.fftSize = 2048; ctx.createMediaStreamSource(st).connect(an);
    const buf = new Float32Array(an.fftSize); let sum = 0, cnt = 0, max = 0; hist.length = 0; $('#go').textContent = 'Berhenti';
    iv = setInterval(() => {
      if (!$('#db')) return stop();
      an.getFloatTimeDomainData(buf); let r = 0; for (const v of buf) r += v * v; r = Math.sqrt(r / buf.length);
      const db = Math.max(20, Math.min(120, Math.round(20 * Math.log10(r + 1e-9) + 94)));
      sum += db; cnt++; max = Math.max(max, db); hist.push(db); if (hist.length > 120) hist.shift();
      const l = LV.find(([m]) => db < m); $('#db').textContent = db; $('#db').style.color = l[2]; $('#lv').textContent = l[1];
      $('#av').textContent = Math.round(sum / cnt); $('#mx').textContent = max;
      const c = $('#gr'), x = c.getContext('2d'); x.clearRect(0, 0, 600, 120); x.beginPath();
      hist.forEach((v, i) => { const px = i * 5, py = 120 - (v - 20); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.strokeStyle = l[2]; x.lineWidth = 2.5; x.stroke();
    }, 150);
  };
}

/* ---------- Metronom ---------- */
function toolMetronome() {
  openSheet(`${head('Metronom')}
    <div class="metro"><b id="bpmV">100</b><small>BPM</small><div class="beats" id="bt"></div></div>
    <input type="range" id="bpm" min="30" max="240" value="100">
    <div class="row"><select class="input" id="bar"><option value="4">4/4</option><option value="3">3/4</option><option value="2">2/4</option><option value="6">6/8</option><option value="1">Tanpa aksen</option></select><button class="btn" id="tap">Tap tempo</button></div>
    <button class="btn primary block" id="go">${I.play} Mulai</button>`);
  let bpm = 100, bar = 4, on = false, ctx = null, next = 0, beat = 0, tm = 0; const taps = [];
  const drawBeats = () => ($('#bt').innerHTML = Array.from({ length: bar }, (_, i) => `<i data-b="${i}"></i>`).join(''));
  drawBeats();
  $('#bpm').oninput = () => { bpm = +$('#bpm').value; $('#bpmV').textContent = bpm; };
  $('#bar').onchange = () => { bar = +$('#bar').value; beat = 0; drawBeats(); };
  $('#tap').onclick = () => { const n = performance.now(); taps.push(n); while (taps.length > 5) taps.shift(); if (taps.length > 1) { const d = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); if (d < 2200) { bpm = Math.max(30, Math.min(240, Math.round(60000 / d))); $('#bpm').value = bpm; $('#bpmV').textContent = bpm; } } };
  const sched = () => {
    while (next < ctx.currentTime + 0.12) {
      const o = ctx.createOscillator(), g = ctx.createGain(), acc = beat % bar === 0 && bar > 1; o.frequency.value = acc ? 1500 : 1000; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(acc ? 0.5 : 0.3, next); g.gain.exponentialRampToValueAtTime(0.001, next + 0.05); o.start(next); o.stop(next + 0.06);
      const b = beat % bar, when = (next - ctx.currentTime) * 1000;
      setTimeout(() => $$('#bt i').forEach((el, i) => el.classList.toggle('on', i === b)), when);
      beat++; next += 60 / bpm;
    }
  };
  const stop = () => { on = false; clearInterval(tm); ctx && ctx.close(); ctx = null; };
  openSheet._close = stop;
  $('#go').onclick = () => { if (on) { stop(); $('#go').textContent = 'Mulai'; return; } on = true; ctx = new AudioContext(); next = ctx.currentTime + 0.05; beat = 0; tm = setInterval(sched, 25); $('#go').textContent = 'Berhenti'; };
}

/* ---------- Kamera deteksi warna ---------- */
const CNAMES = [['Merah', 220, 30, 40], ['Merah tua / maroon', 128, 0, 0], ['Oranye', 255, 140, 0], ['Kuning', 250, 220, 30], ['Krem', 245, 230, 200], ['Cokelat', 120, 70, 30], ['Hijau', 40, 170, 60], ['Hijau tua', 0, 90, 40], ['Hijau muda / lime', 170, 230, 60], ['Tosca', 0, 170, 160], ['Biru muda', 120, 190, 240], ['Biru', 30, 90, 220], ['Navy', 15, 30, 90], ['Ungu', 130, 50, 180], ['Lavender', 200, 170, 230], ['Pink', 245, 150, 190], ['Magenta', 220, 30, 140], ['Putih', 250, 250, 250], ['Abu-abu muda', 200, 200, 200], ['Abu-abu', 128, 128, 128], ['Abu-abu tua', 64, 64, 64], ['Hitam', 15, 15, 15], ['Emas', 212, 175, 55], ['Peach', 255, 200, 160], ['Mint', 170, 240, 200], ['Salem', 250, 128, 114], ['Khaki', 190, 180, 130], ['Olive', 110, 120, 40]];
function colorName(r, g, b) { return CNAMES.reduce((a, c) => { const d = (c[1] - r) ** 2 * 0.3 + (c[2] - g) ** 2 * 0.59 + (c[3] - b) ** 2 * 0.11; return d < a[1] ? [c[0], d] : a; }, ['', 1e9])[0]; }
function toolCamColor() {
  openSheet(`${head('Kamera deteksi warna')}
    <div class="camwrap"><video id="v" playsinline muted autoplay></video><div class="cam-aim"></div></div>
    <div class="color-big" id="sw" style="font-size:20px">Arahkan ke benda…</div>
    <div class="row" style="margin-top:10px"><button class="btn primary" id="hold">${I.drop} Tahan warna</button><button class="btn" id="cp">${I.copy} Salin HEX</button></div>
    <div id="saved" class="chips-s" style="margin-top:10px"></div>
    <div class="note">Berguna untuk mencocokkan warna kain, cat, atau desain. Cahaya ruangan memengaruhi hasil.</div>`);
  let st = null, iv = 0, cur = '#000000', held = false;
  const stop = () => { clearInterval(iv); stopStream(st); }; openSheet._close = stop;
  (async () => {
    try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch { $('#sw').textContent = 'Izin kamera ditolak'; return; }
    const v = $('#v'); v.srcObject = st; await v.play().catch(() => {});
    const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d', { willReadFrequently: true });
    iv = setInterval(() => {
      if (!$('#sw')) return stop(); if (held || !v.videoWidth) return;
      const s = Math.min(v.videoWidth, v.videoHeight) * 0.06; x.drawImage(v, v.videoWidth / 2 - s / 2, v.videoHeight / 2 - s / 2, s, s, 0, 0, 24, 24);
      const d = x.getImageData(0, 0, 24, 24).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } const n = d.length / 4; r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
      cur = '#' + [r, g, b].map((q) => q.toString(16).padStart(2, '0')).join('');
      const sw = $('#sw'); sw.style.background = cur; sw.style.color = r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#111' : '#fff'; sw.innerHTML = `${colorName(r, g, b)}<br><small class="mono">${cur.toUpperCase()} · rgb(${r}, ${g}, ${b})</small>`;
    }, 200);
  })();
  $('#hold').onclick = () => { held = !held; $('#hold').textContent = held ? 'Lanjut deteksi' : 'Tahan warna'; if (held) $('#saved').insertAdjacentHTML('afterbegin', `<span style="background:${cur};color:#fff;text-shadow:0 0 3px #000">${cur.toUpperCase()}</span>`); };
  $('#cp').onclick = () => copyText(cur.toUpperCase());
}

/* ---------- Cek kekuatan password ---------- */
const WEAK = ['password', 'qwerty', 'admin', 'sayang', 'bismillah', 'indonesia', 'iloveyou', 'rahasia', 'cinta', 'anjing', 'doraemon', 'naruto', 'login', 'welcome', 'garuda', 'jakarta', 'abc', 'asdf', 'zxcv', '1234', '0000', '1111', 'aaaa'];
function pwScore(p) {
  if (!p) return null;
  let cs = 0; if (/[a-z]/.test(p)) cs += 26; if (/[A-Z]/.test(p)) cs += 26; if (/\d/.test(p)) cs += 10; if (/[^a-zA-Z0-9]/.test(p)) cs += 33;
  let bits = p.length * Math.log2(Math.max(cs, 2)); const tips = [], low = p.toLowerCase();
  const w = WEAK.find((x) => low.includes(x)); if (w) { bits -= 18; tips.push(`Mengandung kata/pola umum "${w}"`); }
  if (/(.)\1{2,}/.test(p)) { bits -= 8; tips.push('Ada huruf/angka berulang'); }
  if (/(19|20)\d{2}|\d{2}[01]\d[0-3]\d/.test(p)) { bits -= 8; tips.push('Seperti tahun/tanggal lahir'); }
  if (/^\d+$/.test(p)) tips.push('Hanya angka, sangat mudah ditebak');
  if (p.length < 10) tips.push('Kurang panjang: pakai minimal 12 karakter');
  if (!/[^a-zA-Z0-9]/.test(p)) tips.push('Tambah simbol seperti ! @ # _');
  bits = Math.max(0, bits);
  const sec = 2 ** bits / 1e10 / 2;
  const t = sec < 1 ? 'seketika' : sec < 60 ? Math.round(sec) + ' detik' : sec < 3600 ? Math.round(sec / 60) + ' menit' : sec < 86400 ? Math.round(sec / 3600) + ' jam' : sec < 3.15e7 ? Math.round(sec / 86400) + ' hari' : sec < 3.15e9 ? Math.round(sec / 3.15e7) + ' tahun' : sec < 3.15e12 ? Math.round(sec / 3.15e10) + ' abad' : 'jutaan tahun+';
  const lv = bits < 28 ? [0, 'Sangat lemah', '#ff4d6d'] : bits < 40 ? [1, 'Lemah', '#ff9b45'] : bits < 60 ? [2, 'Sedang', '#ffc66b'] : bits < 80 ? [3, 'Kuat', '#3ee28d'] : [4, 'Sangat kuat', '#22c55e'];
  return { bits: Math.round(bits), t, lv, tips };
}
function toolPwStrength() {
  openSheet(`${head('Cek kekuatan password')}
    <div class="input-wrap"><input class="input mono" id="p" type="password" placeholder="Ketik password…" autocomplete="off"><button class="inline-btn" id="sh">${I.eye}</button></div>
    <div class="pw-meter"><i id="pm"></i></div><div id="out"></div>
    <div class="note">Dihitung di HP-mu, tidak dikirim ke mana pun. Waktu bobol diasumsikan 10 miliar tebakan/detik (komputer GPU).</div>`);
  $('#sh').onclick = () => ($('#p').type = $('#p').type === 'password' ? 'text' : 'password');
  $('#p').oninput = () => {
    const r = pwScore($('#p').value); if (!r) { $('#out').innerHTML = ''; $('#pm').style.width = 0; return; }
    $('#pm').style.width = (r.lv[0] + 1) * 20 + '%'; $('#pm').style.background = r.lv[2];
    $('#out').innerHTML = `<div class="tiles"><div class="tile"><small>Kekuatan</small><b style="color:${r.lv[2]}">${r.lv[1]}</b></div><div class="tile"><small>Waktu dibobol</small><b>${r.t}</b></div><div class="tile"><small>Entropi</small><b>${r.bits}</b><em>bit</em></div></div>
      ${r.tips.length ? `<div class="files" style="margin-top:10px">${r.tips.map((t) => `<div class="flag l2">⚠️ ${esc(t)}</div>`).join('')}</div>` : '<div class="note ok">Mantap! Simpan di pengelola password dan jangan dipakai ulang di akun lain.</div>'}`;
  };
}

/* ---------- THR ---------- */
function toolThr() {
  openSheet(`${head('Kalkulator THR')}
    <label class="lbl">Gaji pokok + tunjangan tetap / bulan</label><input class="input" id="g" inputmode="numeric" placeholder="4.500.000">
    <div class="row"><div><label class="lbl">Masa kerja (bulan)</label><input class="input" id="m" type="number" min="0" value="12"></div><div><label class="lbl">Jenis pekerja</label><select class="input" id="j"><option value="tetap">Tetap / kontrak</option><option value="harian">Harian lepas</option></select></div></div>
    <div id="out"></div>
    <div class="note">Mengacu Permenaker No. 6/2016: masa kerja ≥12 bulan dapat 1× upah; 1–12 bulan proporsional (masa kerja ÷ 12 × upah); kurang dari 1 bulan belum berhak. Wajib dibayar paling lambat H-7 hari raya. Untuk harian lepas, isi rata-rata upah per bulan.</div>`);
  const calc = () => {
    const g = +($('#g').value.replace(/\D/g, '')) || 0, m = +$('#m').value || 0;
    if (!g) return ($('#out').innerHTML = '');
    const thr = m >= 12 ? g : m >= 1 ? (m / 12) * g : 0;
    $('#out').innerHTML = `<div class="color-big" style="font-size:26px">${rupiah(Math.round(thr))}</div>` + kv([['Perhitungan', m >= 12 ? '1 × upah' : m >= 1 ? `${m}/12 × ${rupiah(g)}` : 'Belum berhak (masa kerja < 1 bulan)'], ['Batas pembayaran', 'H-7 sebelum hari raya']]);
  };
  $('#g').oninput = () => { const v = $('#g').value.replace(/\D/g, ''); $('#g').value = v ? (+v).toLocaleString('id-ID') : ''; calc(); };
  $('#m').oninput = calc; $('#j').onchange = calc;
}

/* ---------- Target nabung & dana darurat ---------- */
function toolNabung() {
  openSheet(`${head('Target nabung & dana darurat')}
    <div class="seg" id="md"><button data-v="t" class="on">Target nabung</button><button data-v="d">Dana darurat</button></div>
    <div id="f"></div><div id="out"></div>`);
  const num = (id) => +(($('#' + id) && $('#' + id).value) || '').replace(/\D/g, '') || 0;
  const money = (id, l, ph) => `<label class="lbl">${l}</label><input class="input" id="${id}" inputmode="numeric" placeholder="${ph}">`;
  const forms = {
    t: `${money('tg', 'Target (mis. HP baru, kuliah, nikah)', '10.000.000')}${money('pu', 'Sudah terkumpul', '0')}<label class="lbl">Tercapai dalam (bulan)</label><input class="input" id="bl" type="number" value="12" min="1">`,
    d: `${money('pg', 'Pengeluaran wajib per bulan', '3.000.000')}<label class="lbl">Status</label><select class="input" id="ss"><option value="3">Lajang</option><option value="6">Menikah</option><option value="9">Menikah + 1 anak</option><option value="12">Menikah + 2 anak / usaha sendiri</option></select>${money('pu', 'Dana darurat saat ini', '0')}<label class="lbl">Ingin terkumpul dalam (bulan)</label><input class="input" id="bl" type="number" value="12" min="1">`,
  };
  const calc = (md) => {
    const pu = num('pu'), bl = Math.max(1, +$('#bl').value || 1);
    const target = md === 't' ? num('tg') : num('pg') * +$('#ss').value; if (!target) return ($('#out').innerHTML = '');
    const sisa = Math.max(0, target - pu), pb = sisa / bl;
    $('#out').innerHTML = (md === 'd' ? `<div class="note">Dana darurat ideal: <b>${$('#ss').value}× pengeluaran</b> = ${rupiah(target)}</div>` : '') +
      `<div class="tiles"><div class="tile"><small>Per bulan</small><b>${rupiah(pb)}</b></div><div class="tile"><small>Per minggu</small><b>${rupiah(pb / 4.345)}</b></div><div class="tile"><small>Per hari</small><b>${rupiah(pb / 30.4)}</b></div></div>
      <div class="pw-meter" style="margin-top:12px"><i style="width:${Math.min(100, (pu / target) * 100)}%;background:var(--ok)"></i></div><div class="note">Progres ${Math.min(100, Math.round((pu / target) * 100))}% · kurang ${rupiah(sisa)}</div>
      <div class="note">Tips: sisihkan di awal saat gajian (bukan sisa), simpan di rekening terpisah atau tabungan berjangka.</div>`;
  };
  const getMd = segment($('#md'), (v) => draw(v));
  const draw = (md) => { $('#f').innerHTML = forms[md]; $('#out').innerHTML = ''; $$('#f input').forEach((i) => (i.oninput = () => { if (i.inputMode === 'numeric') { const v = i.value.replace(/\D/g, ''); i.value = v ? (+v).toLocaleString('id-ID') : ''; } calc(md); })); $$('#f select').forEach((s) => (s.onchange = () => calc(md))); };
  draw(getMd());
}

/* ---------- Penggaris layar ---------- */
function toolRuler() {
  const ppm = store.get('pxPerMm', 0);
  openSheet(`${head('Penggaris layar')}
    <div id="cal" class="${ppm ? 'hidden' : ''}"><div class="note">Kalibrasi sekali: tempelkan kartu ATM/KTP di layar, geser slider sampai kotak biru sama lebar dengan kartu (8,56 cm).</div>
      <div class="card-cal" id="cc"></div><input type="range" id="cw" min="150" max="700" value="${ppm ? Math.round(ppm * 85.6) : 320}"><button class="btn primary block" id="ok">Simpan kalibrasi</button></div>
    <div id="rl" class="${ppm ? '' : 'hidden'}"><div class="ruler" id="ru"></div><div class="note">Taruh benda di atas layar, ujung kiri sejajar angka 0. <button class="btn sm" id="re">Kalibrasi ulang</button></div></div>`);
  const draw = (p) => { const W = $('#ru').clientWidth || 340, mm = Math.floor(W / p); $('#ru').innerHTML = Array.from({ length: mm + 1 }, (_, i) => `<i style="left:${i * p}px;height:${i % 10 === 0 ? 34 : i % 5 === 0 ? 22 : 12}px">${i % 10 === 0 ? `<b>${i / 10}</b>` : ''}</i>`).join('') + '<span class="ru-u">cm</span>'; };
  const cw = () => ($('#cc').style.width = $('#cw').value + 'px');
  $('#cw').oninput = cw; cw();
  $('#ok').onclick = () => { const p = +$('#cw').value / 85.6; store.set('pxPerMm', p); $('#cal').classList.add('hidden'); $('#rl').classList.remove('hidden'); draw(p); };
  $('#re').onclick = () => { $('#cal').classList.remove('hidden'); $('#rl').classList.add('hidden'); };
  if (ppm) requestAnimationFrame(() => draw(ppm));
}

/* ---------- Tes pendengaran ---------- */
function toolHearing() {
  openSheet(`${head('Tes pendengaran (usia telinga)')}
    <div class="db-big"><b id="hz">–</b><small>Hz</small></div>
    <button class="btn primary block" id="go">${I.play} Mulai tes</button>
    <button class="btn danger block hidden" id="no" style="margin-top:10px">Sudah tidak terdengar!</button>
    <div id="out"></div>
    <div class="note">Pakai earphone, volume sedang (jangan maksimal). Nada naik dari 8.000 Hz; tekan tombol saat suaranya hilang. Ini hiburan/skrining kasar, bukan diagnosis medis.</div>`);
  let ctx = null, o = null, iv = 0, f = 8000;
  const stop = () => { clearInterval(iv); try { o && o.stop(); } catch {} ctx && ctx.close(); ctx = null; o = null; };
  openSheet._close = stop;
  $('#go').onclick = () => {
    stop(); ctx = new AudioContext(); o = ctx.createOscillator(); const g = ctx.createGain(); g.gain.value = 0.12; o.connect(g); g.connect(ctx.destination); f = 8000; o.frequency.value = f; o.start();
    $('#go').classList.add('hidden'); $('#no').classList.remove('hidden'); $('#out').innerHTML = '';
    iv = setInterval(() => { f += 120; if (f > 21000) return $('#no').onclick(); o.frequency.setValueAtTime(f, ctx.currentTime); $('#hz').textContent = f.toLocaleString('id-ID'); }, 100);
  };
  $('#no').onclick = () => {
    const hz = f; stop(); $('#no').classList.add('hidden'); $('#go').classList.remove('hidden'); $('#go').textContent = 'Ulangi tes';
    const age = hz > 17500 ? 'di bawah 25 tahun' : hz > 16000 ? 'sekitar 25–35 tahun' : hz > 14500 ? 'sekitar 35–45 tahun' : hz > 12500 ? 'sekitar 45–55 tahun' : hz > 10000 ? 'sekitar 55–65 tahun' : '65 tahun ke atas';
    $('#out').innerHTML = `<div class="leak ok">${I.wave}<div><b>Batas dengarmu ±${hz.toLocaleString('id-ID')} Hz</b><small>Usia telinga: ${age}. Speaker/earphone murah juga bisa membatasi nada tinggi.</small></div></div>`;
  };
}

/* ---------- Tes refleks ---------- */
function toolReaction() {
  openSheet(`${head('Tes refleks')}
    <div class="react" id="pad"><b>Ketuk untuk mulai</b><small>Tunggu warna hijau, lalu ketuk secepatnya</small></div>
    <div class="tiles"><div class="tile"><small>Terakhir</small><b id="la">–</b><em>ms</em></div><div class="tile"><small>Rata-rata 5</small><b id="av">–</b><em>ms</em></div><div class="tile"><small>Terbaik</small><b id="bs">${store.get('reactBest', 0) || '–'}</b><em>ms</em></div></div>
    <div class="note">Rata-rata manusia 200–270 ms. Gamer & atlet bisa di bawah 180 ms.</div>`);
  let state = 'idle', t0 = 0, to = 0; const res = [];
  const pad = $('#pad'), set = (c, b, s) => { pad.className = 'react ' + c; pad.innerHTML = `<b>${b}</b><small>${s}</small>`; };
  openSheet._close = () => clearTimeout(to);
  pad.onpointerdown = () => {
    if (state === 'idle' || state === 'done') { state = 'wait'; set('wait', 'Tunggu…', 'Jangan ketuk dulu'); to = setTimeout(() => { state = 'go'; t0 = performance.now(); set('go', 'KETUK!', ''); }, 1200 + Math.random() * 2800); }
    else if (state === 'wait') { clearTimeout(to); state = 'done'; set('early', 'Kecepetan! 😅', 'Ketuk untuk coba lagi'); }
    else if (state === 'go') {
      const ms = Math.round(performance.now() - t0); state = 'done'; res.push(ms); if (res.length > 5) res.shift();
      $('#la').textContent = ms; $('#av').textContent = Math.round(res.reduce((a, b) => a + b, 0) / res.length);
      const best = store.get('reactBest', 0); if (!best || ms < best) { store.set('reactBest', ms); $('#bs').textContent = ms; }
      set('done', ms + ' ms', ms < 200 ? 'Refleks kilat! ⚡' : ms < 270 ? 'Normal, bagus!' : 'Ketuk untuk coba lagi');
    }
  };
}

/* ---------- Roda putar ---------- */
function toolWheel() {
  openSheet(`${head('Roda putar (spin wheel)')}
    <div class="wheel-wrap"><canvas id="wh" width="640" height="640"></canvas><div class="wheel-pin"></div></div>
    <div class="color-big" id="win" style="font-size:22px">Putar rodanya!</div>
    <button class="btn primary block" id="go" style="margin-top:10px">🎡 Putar</button>
    <label class="lbl">Isi roda (satu per baris)</label><textarea class="input" id="it" rows="5">${esc(store.get('wheelItems', 'Andi\nBudi\nCitra\nDewi\nEko\nFajar'))}</textarea>
    <label class="chk"><input type="checkbox" id="rm"> Hapus pemenang dari roda setelah keluar</label>`);
  const COLS = ['#3478ff', '#7b4dff', '#ff4d8d', '#ff9b45', '#22c55e', '#0ea5e9', '#eab308', '#ef4444', '#14b8a6', '#a855f7'];
  let ang = 0, spin = false;
  const items = () => $('#it').value.split('\n').map((s) => s.trim()).filter(Boolean);
  const draw = () => {
    const c = $('#wh'); if (!c) return; const x = c.getContext('2d'), it = items(), n = Math.max(1, it.length), R = 310, a = (Math.PI * 2) / n;
    x.clearRect(0, 0, 640, 640); x.save(); x.translate(320, 320); x.rotate(ang);
    it.forEach((t, i) => { x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, i * a, (i + 1) * a); x.fillStyle = COLS[i % COLS.length]; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 3; x.stroke();
      x.save(); x.rotate(i * a + a / 2); x.fillStyle = '#fff'; x.font = `800 ${n > 14 ? 18 : 26}px system-ui`; x.textAlign = 'right'; x.fillText(t.length > 16 ? t.slice(0, 15) + '…' : t, R - 18, 9); x.restore(); });
    x.beginPath(); x.arc(0, 0, 34, 0, 7); x.fillStyle = '#fff'; x.fill(); x.restore();
  };
  $('#it').oninput = () => { store.set('wheelItems', $('#it').value); draw(); };
  $('#go').onclick = () => {
    const it = items(); if (it.length < 2 || spin) return toast('Isi minimal 2 pilihan'); spin = true;
    const start = ang, total = Math.PI * 2 * (6 + Math.random() * 4) + Math.random() * Math.PI * 2, dur = 4200, t0 = performance.now();
    const step = (t) => { const p = Math.min(1, (t - t0) / dur), e = 1 - (1 - p) ** 4; ang = start + total * e; draw();
      if (p < 1) return requestAnimationFrame(step);
      spin = false; const a = (Math.PI * 2) / it.length, at = ((-Math.PI / 2 - ang) % (Math.PI * 2) + Math.PI * 4) % (Math.PI * 2), w = it[Math.floor(at / a)];
      $('#win').textContent = '🎉 ' + w; if (navigator.vibrate) navigator.vibrate(120);
      if ($('#rm').checked) { $('#it').value = it.filter((s, i) => i !== Math.floor(at / a)).join('\n'); store.set('wheelItems', $('#it').value); setTimeout(draw, 900); } };
    requestAnimationFrame(step);
  };
  draw();
}

/* ---------- Cek plat nomor daerah ---------- */
const PLAT = { A: 'Banten (Serang, Pandeglang, Cilegon, Lebak, Tangerang*)', B: 'DKI Jakarta, Depok, Bekasi, Tangerang', D: 'Bandung Raya, Cimahi, Bandung Barat', E: 'Cirebon, Indramayu, Majalengka, Kuningan', F: 'Bogor, Sukabumi, Cianjur', T: 'Purwakarta, Karawang, Subang', Z: 'Garut, Tasikmalaya, Sumedang, Ciamis, Banjar, Pangandaran', G: 'Pekalongan, Tegal, Brebes, Batang, Pemalang', H: 'Semarang, Salatiga, Kendal, Demak', K: 'Pati, Kudus, Jepara, Rembang, Blora, Grobogan', R: 'Banyumas, Cilacap, Purbalingga, Banjarnegara', AA: 'Magelang, Purworejo, Kebumen, Temanggung, Wonosobo', AD: 'Surakarta (Solo), Sukoharjo, Boyolali, Klaten, Wonogiri, Karanganyar, Sragen', AB: 'D.I. Yogyakarta', L: 'Surabaya', M: 'Madura (Bangkalan, Sampang, Pamekasan, Sumenep)', N: 'Malang, Pasuruan, Probolinggo, Lumajang, Batu', P: 'Jember, Banyuwangi, Bondowoso, Situbondo', S: 'Bojonegoro, Tuban, Lamongan, Mojokerto, Jombang', W: 'Sidoarjo, Gresik', AE: 'Madiun, Ngawi, Magetan, Ponorogo, Pacitan', AG: 'Kediri, Blitar, Tulungagung, Nganjuk, Trenggalek', DK: 'Bali', DR: 'Lombok (NTB)', EA: 'Sumbawa (NTB)', DH: 'Kupang, Timor (NTT)', EB: 'Flores (NTT)', ED: 'Sumba (NTT)', BL: 'Aceh', BB: 'Sumatera Utara bagian barat (Tapanuli, Sibolga)', BK: 'Sumatera Utara (Medan, Binjai, Deli Serdang)', BA: 'Sumatera Barat', BM: 'Riau', BP: 'Kepulauan Riau', BG: 'Sumatera Selatan', BN: 'Bangka Belitung', BE: 'Lampung', BD: 'Bengkulu', BH: 'Jambi', KB: 'Kalimantan Barat', DA: 'Kalimantan Selatan', KH: 'Kalimantan Tengah', KT: 'Kalimantan Timur', KU: 'Kalimantan Utara', DB: 'Sulawesi Utara (Manado, Minahasa)', DL: 'Sangihe, Talaud, Sitaro', DM: 'Gorontalo', DN: 'Sulawesi Tengah', DT: 'Sulawesi Tenggara', DD: 'Sulawesi Selatan', DC: 'Sulawesi Barat', DE: 'Maluku', DG: 'Maluku Utara', PA: 'Papua', PB: 'Papua Barat', DS: 'Papua (kode lama)', RI: 'Pejabat negara', CD: 'Korps diplomatik', CC: 'Korps konsuler' };
function toolPlat() {
  openSheet(`${head('Cek plat nomor daerah')}
    <input class="input mono" id="p" placeholder="mis. B 1234 ABC" autocapitalize="characters" style="font-size:22px;text-align:center;letter-spacing:2px">
    <div id="out"></div>
    <div class="note">Menunjukkan asal wilayah pendaftaran kendaraan dari kode huruf depan. Daftar lengkap ada di bawah.</div>
    <details class="mx-more"><summary>Semua kode wilayah (${Object.keys(PLAT).length})</summary><div class="kv">${Object.entries(PLAT).map(([k, v]) => `<div><span class="mono">${k}</span><b>${esc(v)}</b></div>`).join('')}</div></details>`);
  $('#p').oninput = () => {
    const raw = $('#p').value.toUpperCase().replace(/[^A-Z0-9 ]/g, ''), m = raw.replace(/\s+/g, ' ').trim().match(/^([A-Z]{1,2})\s?(\d{1,4})?\s?([A-Z]{0,3})?$/);
    if (!m) return ($('#out').innerHTML = raw ? '<div class="note">Format: huruf depan, angka, huruf belakang</div>' : '');
    $('#out').innerHTML = `<div class="plate">${esc([m[1], m[2], m[3]].filter(Boolean).join(' '))}</div>` + (PLAT[m[1]] ? `<div class="color-big" style="font-size:18px">${esc(PLAT[m[1]])}</div>` : '<div class="err">Kode wilayah tidak dikenal</div>');
  };
}

/* ---------- Teleprompter ---------- */
function toolPrompter() {
  openSheet(`${head('Teleprompter')}
    <textarea class="input" id="tx" rows="7" placeholder="Tempel naskah video/presentasi di sini…">${esc(store.get('prompter', ''))}</textarea>
    ${rangeRow('sp', 'Kecepatan', 1, 10, 1, 4)}${rangeRow('fs', 'Ukuran huruf', 24, 80, 2, 44, 'px')}
    <label class="chk"><input type="checkbox" id="mi"> Cermin (untuk kaca teleprompter)</label>
    <button class="btn primary block" id="go">${I.play} Mulai</button>
    <div class="note">Ketuk layar untuk jeda/lanjut, geser untuk mundur/maju, tombol ✕ untuk keluar. Cocok untuk bikin konten, live jualan, atau latihan presentasi.</div>`);
  $('#tx').oninput = () => store.set('prompter', $('#tx').value);
  $('#go').onclick = () => {
    const t = $('#tx').value.trim(); if (!t) return toast('Tulis naskahnya dulu');
    const d = document.createElement('div'); d.className = 'prompter' + ($('#mi').checked ? ' mirror' : ''); d.innerHTML = `<button class="pr-x">✕</button><div class="pr-in" style="font-size:${$('#fs').value}px">${esc(t).replace(/\n/g, '<br>')}</div><div class="pr-line"></div>`;
    document.body.appendChild(d); let run = true, last = 0, raf = 0; const sp = +$('#sp').value;
    try { navigator.wakeLock && navigator.wakeLock.request('screen').then((w) => (d._wl = w)).catch(() => {}); } catch {}
    const loop = (ts) => { raf = requestAnimationFrame(loop); if (last && run) d.scrollTop += (ts - last) * sp * 0.012; last = ts; };
    raf = requestAnimationFrame(loop);
    d.onclick = (e) => { if (e.target.classList.contains('pr-x')) { cancelAnimationFrame(raf); d._wl && d._wl.release(); d.remove(); } else run = !run; };
  };
}

/* ---------- Senter & SOS ---------- */
function toolTorch() {
  openSheet(`${head('Senter & lampu darurat')}
    <div class="row"><button class="btn primary" id="on">🔦 Senter</button><button class="btn" id="sos">🆘 SOS</button><button class="btn" id="strobe">⚡ Strobo</button></div>
    <button class="btn block" id="scr" style="margin-top:10px">💡 Layar jadi lampu (putih terang)</button>
    <div id="st" class="note">Memakai lampu kilat kamera belakang. Jika HP tidak mendukung, pakai mode layar.</div>`);
  let track = null, mode = '', tm = 0;
  const torch = async (v) => { try { await track.applyConstraints({ advanced: [{ torch: v }] }); } catch {} };
  const ensure = async () => {
    if (track) return true;
    try { const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); track = s.getVideoTracks()[0]; const cap = track.getCapabilities ? track.getCapabilities() : {}; if (!cap.torch) { track.stop(); track = null; $('#st').textContent = 'Senter tidak didukung di perangkat/aplikasi ini. Pakai mode layar.'; return false; } return true; }
    catch { $('#st').textContent = 'Izin kamera ditolak'; return false; }
  };
  const off = async () => { clearTimeout(tm); mode = ''; if (track) await torch(false); };
  const stopAll = () => { clearTimeout(tm); mode = ''; if (track) { torch(false); track.stop(); track = null; } };
  openSheet._close = stopAll;
  const pattern = async (seq) => { let i = 0; const run = async () => { if (!mode) return; const [v, ms] = seq[i % seq.length]; await torch(v); i++; tm = setTimeout(run, ms); }; run(); };
  $('#on').onclick = async () => { if (!(await ensure())) return; if (mode === 'on') return off(); await off(); mode = 'on'; torch(true); };
  $('#sos').onclick = async () => { if (!(await ensure())) return; if (mode === 'sos') return off(); await off(); mode = 'sos'; const u = 200, s = [], dot = () => s.push([true, u], [false, u]), dash = () => s.push([true, u * 3], [false, u]); dot(); dot(); dot(); s.push([false, u * 2]); dash(); dash(); dash(); s.push([false, u * 2]); dot(); dot(); dot(); s.push([false, u * 6]); pattern(s); };
  $('#strobe').onclick = async () => { if (!(await ensure())) return; if (mode === 'strobe') return off(); await off(); mode = 'strobe'; pattern([[true, 60], [false, 90]]); };
  $('#scr').onclick = () => { const d = document.createElement('div'); d.className = 'screen-test'; d.style.background = '#fff'; d.onclick = () => d.remove(); document.body.appendChild(d); toast('Ketuk layar untuk keluar'); };
}
