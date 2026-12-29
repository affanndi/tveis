/* =========================================================
 * TVEIS — alat keamanan, privasi, anti-penipuan & seru
 * (dimuat sebelum tools.js)
 * ========================================================= */
'use strict';

const needServer = () => { if (!backendUrl()) throw new Error('Server Tveis sedang tidak tersedia.'); };

/* ---------- Cek kebocoran data email ---------- */
const DATA_ID = { 'Email addresses': 'Email', Emails: 'Email', Passwords: 'Password', Usernames: 'Username', Names: 'Nama', 'Phone numbers': 'No. HP', 'Physical addresses': 'Alamat', 'Dates of birth': 'Tanggal lahir', 'IP addresses': 'Alamat IP', Genders: 'Jenis kelamin', 'Credit cards': 'Kartu kredit' };
function toolBreach() {
  openSheet(`${head('Cek kebocoran data email')}
    <label class="lbl">Email</label>
    <div class="input-wrap"><input class="input" id="em" type="email" placeholder="emailmu@gmail.com" value="${esc((Auth.user && Auth.user.email) || '')}" autocapitalize="off"><button class="inline-btn" id="go">${I.search}Cek</button></div>
    <div id="out"></div>
    <div class="note">Mengecek apakah email muncul di kebocoran data publik (Tokopedia, Bukalapak, Canva, LinkedIn, dll) lewat database XposedOrNot. Cek email milikmu sendiri.</div>`);
  const run = async () => {
    const em = $('#em').value.trim(); if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(em)) return toast('Tulis email yang benar');
    const b = $('#go'); busy(b, true, '');
    $('#out').innerHTML = '<div class="skeleton" style="height:140px"></div>';
    try {
      needServer(); const r = await api('breach', { email: em });
      if (!r.found) { $('#out').innerHTML = `<div class="leak ok">${I.shield}<div><b>Aman! Tidak ditemukan di data bocor</b><small>${esc(r.email)} belum muncul di kebocoran yang tercatat. Tetap pakai password berbeda tiap akun & aktifkan verifikasi 2 langkah.</small></div></div>`; }
      else {
        const pw = r.breaches.some((x) => (x.data || []).some((d) => /password/i.test(d)));
        $('#out').innerHTML = `<div class="leak bad">${I.info}<div><b>Ditemukan di ${r.breaches.length} kebocoran data</b><small>${esc(r.email)}${r.risk ? ' · risiko ' + esc(r.risk.label) : ''}</small></div></div>
          ${pw ? '<div class="announce warn" style="margin-top:10px">' + I.key + '<p><b>Password ikut bocor di sebagian data.</b> Segera ganti password akun penting (email, bank, sosmed), jangan pakai password yang sama di banyak tempat.</p></div>' : ''}
          <div class="files" style="margin-top:12px">${r.breaches.map((x) => `<div class="breach"><div class="bh"><b>${esc(x.name)}</b>${x.date ? `<span class="badge">${esc(x.date)}</span>` : ''}</div>
            ${x.domain ? `<small>${esc(x.domain)}${x.industry ? ' · ' + esc(x.industry) : ''}${x.records ? ' · ' + fmtNum(x.records) + ' akun' : ''}</small>` : ''}
            ${x.data && x.data.length ? `<div class="chips-s">${x.data.map((d) => `<span class="${/password|card|kartu/i.test(d) ? 'hot' : ''}">${esc(DATA_ID[d] || d)}</span>`).join('')}</div>` : ''}</div>`).join('')}</div>
          <div class="card-h" style="margin-top:14px">${I.shield}<b>Yang perlu kamu lakukan</b></div>
          <div class="perks"><div>${I.okc}Ganti password akun yang terdampak & yang memakai password sama</div><div>${I.okc}Aktifkan verifikasi 2 langkah (2FA) di Gmail, WhatsApp, bank</div><div>${I.okc}Waspada email/SMS/WA yang mengaku dari layanan tersebut</div><div>${I.okc}Cek password lain di alat "Cek password bocor"</div></div>`;
      }
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    busy(b, false);
  };
  $('#go').onclick = run; $('#em').onkeydown = (e) => e.key === 'Enter' && run();
}

/* ---------- Cek link penipuan ---------- */
const BRANDS = ['bca', 'bri', 'bni', 'mandiri', 'bsi', 'cimb', 'jenius', 'dana', 'ovo', 'gopay', 'gojek', 'shopee', 'shopeepay', 'tokopedia', 'lazada', 'bukalapak', 'pln', 'bpjs', 'pajak', 'djp', 'telkomsel', 'indihome', 'whatsapp', 'instagram', 'facebook', 'google', 'apple', 'paypal', 'pegadaian', 'kemenkes', 'polri', 'jne', 'jnt', 'sicepat', 'posindonesia', 'kredivo', 'akulaku', 'spaylater'];
const OFFICIAL = /(^|\.)(bca\.co\.id|klikbca\.com|bri\.co\.id|bni\.co\.id|bankmandiri\.co\.id|bankbsi\.co\.id|dana\.id|ovo\.id|gojek\.com|shopee\.co\.id|tokopedia\.com|lazada\.co\.id|bukalapak\.com|pln\.co\.id|bpjs-kesehatan\.go\.id|pajak\.go\.id|telkomsel\.com|indihome\.co\.id|whatsapp\.com|instagram\.com|facebook\.com|google\.com|apple\.com|paypal\.com|pegadaian\.co\.id|go\.id|jne\.co\.id|jet\.co\.id|sicepat\.com|posindonesia\.co\.id|kredivo\.com|akulaku\.com|youtube\.com|tiktok\.com|x\.com|wa\.me)$/;
function linkRisk(url, t) {
  const flags = [], add = (lv, m) => flags.push([lv, m]);
  let u; try { u = new URL(/^https?:/i.test(url) ? url : 'http://' + url); } catch { return { score: 100, flags: [[3, 'Bukan link yang valid']] }; }
  const host = u.hostname.toLowerCase(), path = (u.pathname + u.search).toLowerCase(), fin = t ? (t.host || host) : host;
  const all = [host, fin];
  if (/\.apk(\?|$)/.test(path) || (t && t.hops.some((h) => h.note === 'FILE APK'))) add(3, 'Link mengunduh FILE APK. Modus "undangan nikah/surat tilang/resi.apk" untuk membobol HP & rekening. JANGAN dipasang.');
  if (all.some((h) => /xn--/.test(h))) add(3, 'Memakai huruf palsu (punycode) yang meniru nama situs asli.');
  if (all.some((h) => /^\d+\.\d+\.\d+\.\d+$/.test(h))) add(2, 'Alamat berupa angka IP, bukan nama situs. Situs resmi jarang begini.');
  const brand = BRANDS.find((b) => all.some((h) => h.replace(/[^a-z]/g, '').includes(b)));
  if (brand && !all.some((h) => OFFICIAL.test(h))) add(3, `Menyebut "${brand.toUpperCase()}" tapi BUKAN domain resminya. Ciri khas situs phishing.`);
  if (all.some((h) => /\.(xyz|top|click|link|buzz|icu|cyou|shop|rest|monster|cfd|sbs|lol|site|online|live|vip|win|bond)$/.test(h))) add(2, 'Ekstensi domain murah yang sering dipakai penipu.');
  if (all.some((h) => /(bit\.ly|s\.id|tinyurl|cutt\.ly|shorturl|rb\.gy|t\.ly|is\.gd|ow\.ly|linktr\.ee|heylink|lynk\.id)/.test(h))) add(1, 'Link pendek menyembunyikan tujuan asli (cek tujuan akhirnya di bawah).');
  if (all.some((h) => (h.match(/-/g) || []).length >= 3 || h.split('.').length > 5)) add(1, 'Nama domain panjang/berbelit.');
  if (/(login|verif|verify|update|konfirmasi|hadiah|undian|bonus|klaim|claim|gratis|blokir|tilang|resi|undangan|cek-?paket|reward|promo-?pengguna)/.test(host + path)) add(1, 'Mengandung kata pancingan (hadiah, verifikasi, blokir, tilang, resi…).');
  if (u.protocol === 'http:' && !(t && /^https:/.test(t.final))) add(1, 'Tidak memakai HTTPS (koneksi tidak terenkripsi).');
  if (t && t.age && t.age.days != null) { if (t.age.days < 30) add(3, `Domain baru dibuat ${t.age.days} hari lalu. Situs penipuan biasanya umurnya sangat muda.`); else if (t.age.days < 180) add(2, `Domain masih baru (${t.age.days} hari).`); }
  if (t && t.hops.length > 3) add(1, `Dialihkan ${t.hops.length - 1}× sebelum sampai tujuan.`);
  if (t && t.code >= 400) add(1, `Halaman tujuan error (${t.code}).`);
  const score = Math.min(100, flags.reduce((a, [l]) => a + [0, 12, 25, 45][l], 0));
  return { score, flags, host, brand };
}
function toolScamLink() {
  openSheet(`${head('Cek link penipuan')}
    <label class="lbl">Tempel link dari WA, SMS, email, atau DM</label>
    <div class="input-wrap"><input class="input" id="u" placeholder="https://…" autocapitalize="off" inputmode="url"><button class="inline-btn" id="pa">${I.clip}Tempel</button></div>
    <button class="btn primary block" id="go">${I.shield} Periksa link</button>
    <div id="out"></div>
    <div class="note">Tveis TIDAK membuka link di HP-mu. Server memeriksa ke mana link mengarah, umur domainnya, dan ciri-ciri phishing. Hasilnya perkiraan; kalau ragu, jangan klik dan jangan isi data apa pun.</div>`);
  $('#pa').onclick = async () => ($('#u').value = (await readClipboard()).trim());
  $('#go').onclick = async () => {
    const url = ($('#u').value.match(/\S+/) || [''])[0]; if (!url) return toast('Tempel link dulu');
    const b = $('#go'); busy(b, true, 'Memeriksa…'); $('#out').innerHTML = '<div class="skeleton" style="height:160px"></div>';
    let t = null;
    try { needServer(); t = await api('trace', { url }); } catch (e) { /* tetap nilai tanpa info server */ }
    const r = linkRisk(url, t), lv = r.score >= 45 ? ['bad', 'BERBAHAYA', 'Jangan dibuka, jangan isi data, jangan pasang aplikasi apa pun.'] : r.score >= 20 ? ['warn', 'MENCURIGAKAN', 'Hati-hati. Pastikan dari sumber resmi sebelum membuka.'] : ['ok', 'Tidak ada tanda bahaya', 'Tidak ditemukan ciri penipuan umum. Tetap waspada dengan permintaan data pribadi.'];
    $('#out').innerHTML = `<div class="leak ${lv[0]}">${lv[0] === 'ok' ? I.shield : I.info}<div><b>${lv[1]} · skor risiko ${r.score}/100</b><small>${lv[2]}</small></div></div>
      ${r.flags.length ? `<div class="files" style="margin-top:10px">${r.flags.sort((a, c) => c[0] - a[0]).map(([l, m]) => `<div class="flag l${l}">${l >= 3 ? '⛔' : l === 2 ? '⚠️' : 'ℹ️'} ${esc(m)}</div>`).join('')}</div>` : ''}
      ${t ? `<div class="kv" style="margin-top:12px"><div><span>Tujuan akhir</span><b>${esc(t.final)}</b></div>${t.title ? `<div><span>Judul halaman</span><b>${esc(t.title)}</b></div>` : ''}<div><span>Domain</span><b>${esc(t.domain)}</b></div>
        <div><span>Umur domain</span><b>${t.age && t.age.days != null ? `${t.age.days.toLocaleString('id-ID')} hari (sejak ${new Date(t.age.registered).toLocaleDateString('id-ID')})` : 'tidak diketahui'}</b></div>${t.age && t.age.registrar ? `<div><span>Registrar</span><b>${esc(t.age.registrar)}</b></div>` : ''}</div>
        ${t.hops.length > 1 ? `<details class="mx-more"><summary>Rute pengalihan (${t.hops.length})</summary><div class="files">${t.hops.map((h, i) => `<div class="note mono" style="word-break:break-all">${i + 1}. [${h.code || '–'}] ${esc(h.url)}${h.note ? ' · ' + esc(h.note) : ''}</div>`).join('')}</div></details>` : ''}` : '<div class="note">Info server tidak tersedia, penilaian hanya dari bentuk link.</div>'}
      <div class="row" style="margin-top:12px"><button class="btn" id="rk">${I.ext} Cek rekening/nomor di cekrekening.id</button></div>`;
    $('#rk').onclick = () => openExternal('https://cekrekening.id/');
    busy(b, false);
  };
}

/* ---------- Lacak IP ---------- */
function toolIpLookup() {
  openSheet(`${head('Lacak IP & domain')}
    <div class="input-wrap"><input class="input" id="q" placeholder="IP (mis. 8.8.8.8) atau domain, kosong = IP-mu" autocapitalize="off"><button class="inline-btn" id="go">${I.search}Lacak</button></div>
    <div id="out"></div><div class="note">Lokasi IP hanya perkiraan kota/provider, bukan alamat rumah.</div>`);
  const run = async () => {
    let q = $('#q').value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); const b = $('#go'); busy(b, true, '');
    $('#out').innerHTML = '<div class="skeleton" style="height:180px"></div>';
    try {
      let dns = null;
      if (q && !/^[\d.:a-f]+$/i.test(q)) { const j = await (await fetch(`https://dns.google/resolve?name=${encodeURIComponent(q)}&type=A`)).json(); dns = (j.Answer || []).filter((a) => a.type === 1).map((a) => a.data); if (!dns.length) throw new Error('Domain tidak ditemukan'); }
      const ip = dns ? dns[0] : q, j = await (await fetch('https://ipwho.is/' + encodeURIComponent(ip))).json();
      if (!j.success) throw new Error(j.message || 'IP tidak valid');
      $('#out').innerHTML = kv([dns && ['Domain', `${esc(q)} → ${dns.map(esc).join(', ')}`], ['IP', esc(j.ip) + ` (${j.type})`], ['Lokasi', esc([j.city, j.region, j.country].filter(Boolean).join(', ')) + ' ' + (j.flag ? j.flag.emoji || '' : '')], ['Provider (ISP)', esc((j.connection && j.connection.isp) || '-')], ['Organisasi', esc((j.connection && j.connection.org) || '-')], ['ASN', esc((j.connection && 'AS' + j.connection.asn) || '-')], ['Zona waktu', esc((j.timezone && j.timezone.id) || '-')]].filter(Boolean))
        + `<button class="btn block" id="mp">${I.ext} Lihat perkiraan di peta</button>`;
      $('#mp').onclick = () => openExternal(`https://www.google.com/maps?q=${j.latitude},${j.longitude}`);
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message || 'Gagal (cek internet)')}</div>`; }
    busy(b, false);
  };
  $('#go').onclick = run; $('#q').onkeydown = (e) => e.key === 'Enter' && run();
}

/* ---------- Cek operator nomor HP ---------- */
const OPR = [[/^62(811|812|813|821|822|823|852|853)/, 'Telkomsel', '#e4002b'], [/^62851/, 'Telkomsel / by.U', '#e4002b'], [/^62(814|815|816|855|856|857|858)/, 'Indosat (IM3)', '#ffcc00'], [/^62(817|818|819|859|877|878)/, 'XL', '#0066b3'], [/^62(831|832|833|838)/, 'Axis', '#7b2d8e'], [/^62(895|896|897|898|899)/, 'Tri (3)', '#ec008c'], [/^62(881|882|883|884|885|886|887|888|889)/, 'Smartfren', '#ff0066']];
function toolOperator() {
  openSheet(`${head('Cek operator nomor HP')}
    <input class="input mono" id="n" inputmode="tel" placeholder="0812xxxx / +62812xxxx">
    <div id="out"></div>
    <div class="note">Berdasarkan awalan nomor. Nomor yang sudah pindah operator (MNP) bisa berbeda. Berguna untuk cek beli pulsa/paket dan nomor asing yang menghubungimu.</div>`);
  $('#n').oninput = () => {
    let p = $('#n').value.replace(/[^\d+]/g, '').replace(/^\+/, ''); if (p.startsWith('0')) p = '62' + p.slice(1); else if (p.startsWith('8')) p = '62' + p;
    if (p.length < 5) { $('#out').innerHTML = ''; return; }
    const o = OPR.find(([re]) => re.test(p)), valid = /^628\d{7,11}$/.test(p);
    $('#out').innerHTML = `<div class="color-big" style="background:${o ? o[2] : 'var(--glass-2)'};color:${o && o[1] === 'Indosat (IM3)' ? '#111' : '#fff'};font-size:24px">${o ? o[1] : p.startsWith('62') ? 'Operator tidak dikenal' : 'Nomor luar negeri'}</div>`
      + kv([['Format internasional', '+' + p], ['Panjang nomor', `${p.length - 2} digit setelah 62 ${valid ? '✓' : '(kurang/lebih dari normal)'}`]])
      + `<div class="row" style="margin-top:10px"><button class="btn" id="wa">${I.ext} Chat WA tanpa simpan</button><button class="btn" id="cp">${I.copy} Salin</button></div>`;
    $('#wa').onclick = () => openExternal('https://wa.me/' + p); $('#cp').onclick = () => copyText('+' + p);
  };
}

/* ---------- Email sementara ---------- */
const TM = { base: 'https://api.mail.tm', acc: null };
async function tmFetch(path, opt = {}) {
  const r = await fetch(TM.base + path, { ...opt, headers: { 'Content-Type': 'application/json', ...(TM.acc && TM.acc.token ? { Authorization: 'Bearer ' + TM.acc.token } : {}), ...(opt.headers || {}) } });
  if (r.status === 204) return null;
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j['hydra:description'] || j.message || 'Gagal (' + r.status + ')'); return j;
}
function toolTempMail() {
  TM.acc = store.get('tempmail', null);
  openSheet(`${head('Email sementara')}
    <div id="box"></div><div id="out"></div>
    <div class="note">Kotak masuk sekali pakai dari mail.tm untuk daftar promo/aplikasi tanpa memberi email asli. Jangan dipakai untuk akun penting atau bank.</div>`);
  let iv = null;
  const draw = async () => {
    if (!TM.acc) { $('#box').innerHTML = `<button class="btn primary block" id="mk">${I.plus} Buat email sementara</button>`; $('#mk').onclick = create; $('#out').innerHTML = ''; return; }
    $('#box').innerHTML = `<div class="color-big mono" style="font-size:17px;word-break:break-all">${esc(TM.acc.address)}</div>
      <div class="row" style="margin-top:10px"><button class="btn primary" id="cp">${I.copy} Salin</button><button class="btn" id="rf">${I.refresh} Muat ulang</button><button class="btn danger" id="dl" style="flex:none;min-width:0">${I.trash}</button></div>`;
    $('#cp').onclick = () => copyText(TM.acc.address); $('#rf').onclick = inbox; $('#dl').onclick = () => { TM.acc = null; store.set('tempmail', null); clearInterval(iv); draw(); };
    inbox(); clearInterval(iv); iv = setInterval(() => ($('#box') ? inbox() : clearInterval(iv)), 12000);
  };
  const create = async () => {
    const b = $('#mk'); busy(b, true, 'Membuat…');
    try {
      const dom = (await tmFetch('/domains'))['hydra:member'][0].domain, user = 'tveis' + Math.random().toString(36).slice(2, 9), pw = crypto.randomUUID ? crypto.randomUUID() : String(Math.random());
      await tmFetch('/accounts', { method: 'POST', body: JSON.stringify({ address: `${user}@${dom}`, password: pw }) });
      const tk = await tmFetch('/token', { method: 'POST', body: JSON.stringify({ address: `${user}@${dom}`, password: pw }) });
      TM.acc = { address: `${user}@${dom}`, token: tk.token }; store.set('tempmail', TM.acc); draw();
    } catch (e) { busy(b, false); toast(e.message); }
  };
  const inbox = async () => {
    try {
      const list = (await tmFetch('/messages'))['hydra:member'] || [];
      if (!$('#out')) return;
      $('#out').innerHTML = `<label class="lbl">Kotak masuk (${list.length})</label>` + (list.length ? `<div class="files">${list.map((m, i) => `<div class="item click" data-m="${i}"><div class="ic">${I.megaphone}</div><div class="meta"><b>${esc(m.subject || '(tanpa judul)')}</b><small>${esc(m.from.address)} · ${new Date(m.createdAt).toLocaleTimeString('id-ID')}</small></div></div>`).join('')}</div>` : '<div class="empty">Belum ada email. Otomatis dicek tiap 12 detik.</div>');
      $$('#out [data-m]').forEach((el) => (el.onclick = async () => { const m = await tmFetch('/messages/' + list[+el.dataset.m].id); const body = m.text || (m.html || []).join('').replace(/<[^>]+>/g, ' ');
        const codes = (body.match(/\b\d{4,8}\b/g) || []).slice(0, 3);
        $('#out').innerHTML = `<button class="btn sm" id="bk">← Kembali</button><h3 style="margin:12px 0 4px">${esc(m.subject || '')}</h3><div class="note">${esc(m.from.address)}</div>${codes.length ? `<div class="row" style="margin-top:10px">${codes.map((c) => `<button class="btn gold" data-cd="${c}">${c} · salin</button>`).join('')}</div>` : ''}<div class="cite-out" style="white-space:pre-wrap;max-height:50vh;overflow:auto">${esc(body.trim())}</div>`;
        $('#bk').onclick = inbox; $$('[data-cd]').forEach((x) => (x.onclick = () => copyText(x.dataset.cd))); }));
    } catch (e) { if (/401/.test(e.message)) { TM.acc = null; store.set('tempmail', null); draw(); } }
  };
  openSheet._close = () => clearInterval(iv);
  draw();
}

/* ---------- Pemendek link ---------- */
function toolShorten() {
  openSheet(`${head('Pemendek link')}
    <div class="input-wrap"><input class="input" id="u" placeholder="https://link-panjang-sekali.com/…" autocapitalize="off" inputmode="url"><button class="inline-btn" id="pa">${I.clip}Tempel</button></div>
    <button class="btn primary block" id="go">${I.link} Pendekkan</button><div id="out"></div>
    <div class="note">Memakai TinyURL/is.gd (gratis, tanpa iklan). Untuk link toko, formulir, atau bio.</div>`);
  $('#pa').onclick = async () => ($('#u').value = (await readClipboard()).trim());
  $('#go').onclick = async () => {
    const b = $('#go'); busy(b, true, 'Memendekkan…');
    try { needServer(); const r = await api('shorten', { url: $('#u').value.trim() });
      $('#out').innerHTML = `<div class="color-big mono" style="font-size:20px">${esc(r.short)}</div><div class="row" style="margin-top:10px"><button class="btn primary" id="cp">${I.copy} Salin</button><button class="btn" id="qr">${I.qr} Jadikan QR</button></div><div id="qo"></div>`;
      $('#cp').onclick = () => copyText(r.short);
      $('#qr').onclick = async () => { await loadLib('qrcode'); const bx = document.createElement('div'); new QRCode(bx, { text: r.short, width: 600, height: 600 }); await sleep(80); const blob = await canvasToBlob(bx.querySelector('canvas'), 'image/png'); $('#qo').innerHTML = `<div class="qr-box"><img src="${URL.createObjectURL(blob)}" style="width:200px"></div>`; saveBlob(blob, 'qr_link.png'); };
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    busy(b, false);
  };
}

/* ---------- Forensik foto (deteksi editan) ---------- */
function toolForensic() {
  openSheet(`${head('Cek foto editan (forensik)')}
    ${dropZone('image/jpeg,image/*', false, 'Pilih foto yang dicurigai (bukti transfer, KTP, screenshot)')}
    ${rangeRow('amp', 'Penguatan', 5, 40, 1, 18, '×')}
    <div id="out"></div>
    <div class="note"><b>Error Level Analysis (ELA):</b> bagian yang ditempel/diedit sering tampak lebih terang atau bertekstur beda dari sekitarnya. Teks & tepi tajam memang wajar terang. Ini petunjuk, bukan bukti pasti.</div>`);
  let img = null, file = null;
  const run = async () => {
    if (!img) return;
    const s = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight)), W = Math.round(img.naturalWidth * s), H = Math.round(img.naturalHeight * s);
    const a = document.createElement('canvas'); a.width = W; a.height = H; const ax = a.getContext('2d', { willReadFrequently: true }); ax.drawImage(img, 0, 0, W, H);
    const re = await loadImage(new File([await canvasToBlob(a, 'image/jpeg', 0.9)], 'r.jpg'));
    const b = document.createElement('canvas'); b.width = W; b.height = H; const bx = b.getContext('2d', { willReadFrequently: true }); bx.drawImage(re, 0, 0);
    const A = ax.getImageData(0, 0, W, H), B = bx.getImageData(0, 0, W, H), amp = +$('#amp').value, o = bx.createImageData(W, H);
    let sum = 0;
    for (let i = 0; i < A.data.length; i += 4) { for (let k = 0; k < 3; k++) { const d = Math.min(255, Math.abs(A.data[i + k] - B.data[i + k]) * amp); o.data[i + k] = d; sum += d; } o.data[i + 3] = 255; }
    bx.putImageData(o, 0, 0);
    const e = readExif(await file.arrayBuffer()), soft = e && e.r[0x131] ? String(e.r[0x131]) : '';
    const edited = /photoshop|lightroom|snapseed|picsart|canva|gimp|meitu|pixlr|facetune|remini/i.test(soft);
    $('#out').innerHTML = `<div class="compare"><figure><img src="${a.toDataURL('image/jpeg', 0.85)}"><figcaption>Asli</figcaption></figure><figure><img src="${b.toDataURL('image/jpeg', 0.85)}" style="background:#000"><figcaption>Peta ELA</figcaption></figure></div>
      ${kv([['Aplikasi pembuat (EXIF)', soft ? esc(soft) + (edited ? ' ⚠️ aplikasi edit' : '') : 'Tidak tercatat'], ['Kamera', e && e.r[0x110] ? esc(e.r[0x10f] + ' ' + e.r[0x110]) : 'Tidak tercatat'], ['Rata-rata error', (sum / (W * H * 3)).toFixed(1)]])}
      <div class="note">Tips: bandingkan kecerahan pola di area angka/nama dengan area sekitarnya. Area yang "menyala" sendiri patut dicurigai.</div>`;
  };
  $('#amp').addEventListener('change', run);
  bindDrop(async ([f]) => { file = f; img = await loadImage(f); run(); });
}

/* ---------- Pesan rahasia di dalam gambar ---------- */
async function aesKey(pw, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function aesEnc(bytes, pw) { const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(pw, salt), bytes)); const o = new Uint8Array(4 + 16 + 12 + ct.length); o.set([84, 86, 83, 49]); o.set(salt, 4); o.set(iv, 20); o.set(ct, 32); return o; }
async function aesDec(bytes, pw) { if (String.fromCharCode(...bytes.slice(0, 4)) !== 'TVS1') throw new Error('Bukan data terenkripsi Tveis'); try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(20, 32) }, await aesKey(pw, bytes.slice(4, 20)), bytes.slice(32))); } catch { throw new Error('Password salah atau data rusak'); } }
const b64e = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64d = (s) => Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0));
function toolStego() {
  openSheet(`${head('Pesan rahasia di gambar')}
    <div class="seg" id="md"><button data-v="hide" class="on">Sembunyikan</button><button data-v="read">Baca pesan</button></div>
    ${dropZone('image/*', false, 'Pilih gambar')}
    <div id="hide"><label class="lbl">Pesan rahasia</label><textarea class="input" id="msg" rows="4" placeholder="Pesan ini tidak terlihat di gambar…"></textarea></div>
    <label class="lbl">Password (opsional, supaya hanya penerima yang bisa membaca)</label><input class="input" id="pw" type="password" autocomplete="off">
    <button class="btn primary block" id="go">${I.lock} Proses</button><div id="out"></div>
    <div class="note">Pesan disisipkan ke bit terkecil warna piksel (steganografi), gambar terlihat sama persis. Kirim sebagai <b>dokumen/file PNG</b> (bukan foto WA) supaya pesan tidak rusak.</div>`);
  let md = 'hide', img = null, name = 'gambar';
  segment($('#md'), (v) => { md = v; $('#hide').classList.toggle('hidden', v !== 'hide'); $('#out').innerHTML = ''; });
  bindDrop(async ([f]) => { img = await loadImage(f); name = baseName(f.name); toast('Gambar siap'); });
  $('#go').onclick = async () => {
    if (!img) return toast('Pilih gambar dulu');
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const D = x.getImageData(0, 0, c.width, c.height), d = D.data, cap = Math.floor(c.width * c.height * 3 / 8) - 8, pw = $('#pw').value;
    try {
      if (md === 'hide') {
        let bytes = new TextEncoder().encode($('#msg').value); if (!bytes.length) return toast('Tulis pesannya');
        if (pw) bytes = await aesEnc(bytes, pw);
        const payload = new Uint8Array(8 + bytes.length); payload.set([84, 86, pw ? 1 : 0, 0]); new DataView(payload.buffer).setUint32(4, bytes.length); payload.set(bytes, 8);
        if (payload.length > cap) throw new Error(`Pesan terlalu panjang untuk gambar ini (maks ±${cap} byte)`);
        let bit = 0; for (let i = 0; i < payload.length * 8; i++) { while ((bit & 3) === 3) bit++; const v = (payload[i >> 3] >> (7 - (i & 7))) & 1; d[bit] = (d[bit] & 254) | v; bit++; }
        x.putImageData(D, 0, 0); const blob = await canvasToBlob(c, 'image/png'), n = name + '_rahasia.png';
        $('#out').innerHTML = `<div class="files">${resultRow(n, 0, blob, 0)}</div><div class="note ok">Pesan tersembunyi${pw ? ' & terenkripsi' : ''}. Kirim file PNG ini sebagai dokumen.</div>`; bindSaves([{ name: n, blob }]);
      } else {
        let bit = 0; const read = (n) => { const o = new Uint8Array(n); for (let i = 0; i < n * 8; i++) { while ((bit & 3) === 3) bit++; o[i >> 3] |= (d[bit] & 1) << (7 - (i & 7)); bit++; } return o; };
        const h = read(8); if (h[0] !== 84 || h[1] !== 86) throw new Error('Tidak ada pesan Tveis di gambar ini (atau gambar sudah dikompres)');
        const len = new DataView(h.buffer).getUint32(4); if (len > cap) throw new Error('Data rusak');
        let bytes = read(len); if (h[2]) { if (!pw) throw new Error('Pesan ini dikunci password'); bytes = await aesDec(bytes, pw); }
        $('#out').innerHTML = `<label class="lbl">Pesan tersembunyi</label><div class="cite-out" style="white-space:pre-wrap">${esc(new TextDecoder().decode(bytes))}</div>`;
      }
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  };
}

/* ---------- Brankas enkripsi teks & file ---------- */
function toolVault() {
  openSheet(`${head('Brankas enkripsi')}
    <div class="seg" id="md"><button data-v="text" class="on">Teks</button><button data-v="file">File</button></div>
    <div id="tx"><textarea class="input mono" id="t" rows="5" placeholder="Tulis teks rahasia, atau tempel teks terenkripsi (TVS1…) untuk dibuka" style="margin-top:12px;font-size:13px"></textarea></div>
    <div id="fl" class="hidden">${dropZone('*/*', false, 'Pilih file apa saja (atau file .tveis untuk dibuka)')}</div>
    <label class="lbl">Password</label><input class="input" id="pw" type="password" autocomplete="new-password">
    <div class="row" style="margin-top:12px"><button class="btn primary" id="en">${I.lock} Kunci</button><button class="btn" id="de">${I.key} Buka</button></div>
    <div id="out"></div>
    <div class="note">AES-256-GCM + PBKDF2, diproses di HP. Kalau password hilang, data TIDAK bisa dibuka siapa pun, termasuk Tveis.</div>`);
  let md = 'text', file = null;
  segment($('#md'), (v) => { md = v; $('#tx').classList.toggle('hidden', v !== 'text'); $('#fl').classList.toggle('hidden', v !== 'file'); $('#out').innerHTML = ''; });
  bindDrop(([f]) => { file = f; toast(f.name + ' dipilih'); });
  const go = async (enc) => {
    const pw = $('#pw').value; if (pw.length < 4) return toast('Password minimal 4 karakter');
    try {
      if (md === 'text') {
        if (enc) { const out = 'TVS1' + b64e(await aesEnc(new TextEncoder().encode($('#t').value), pw)); $('#out').innerHTML = `<div class="cite-out mono" style="word-break:break-all;font-size:12px">${esc(out)}</div><button class="btn block" id="cp">${I.copy} Salin teks terkunci</button>`; $('#cp').onclick = () => copyText(out); }
        else { const v = $('#t').value.trim(); if (!v.startsWith('TVS1')) throw new Error('Tempel teks terkunci yang diawali TVS1'); const p = await aesDec(b64d(v.slice(4)), pw); $('#out').innerHTML = `<div class="cite-out" style="white-space:pre-wrap">${esc(new TextDecoder().decode(p))}</div>`; }
      } else {
        if (!file) return toast('Pilih file dulu');
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (enc) { const nameB = new TextEncoder().encode(file.name), body = new Uint8Array(2 + nameB.length + bytes.length); body.set([nameB.length >> 8, nameB.length & 255]); body.set(nameB, 2); body.set(bytes, 2 + nameB.length); const blob = new Blob([await aesEnc(body, pw)]), n = baseName(file.name) + '.tveis'; $('#out').innerHTML = resultRow(n, file.size, blob, 0); bindSaves([{ name: n, blob }]); }
        else { const p = await aesDec(bytes, pw), nl = (p[0] << 8) | p[1], n = new TextDecoder().decode(p.slice(2, 2 + nl)), blob = new Blob([p.slice(2 + nl)], { type: guessMime(n) }); $('#out').innerHTML = resultRow(n, 0, blob, 0); bindSaves([{ name: n, blob }]); }
      }
    } catch (e) { $('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  };
  $('#en').onclick = () => go(true); $('#de').onclick = () => go(false);
}

/* ---------- QR estetik dengan logo ---------- */
function toolQrPro() {
  openSheet(`${head('QR estetik + logo')}
    <label class="lbl">Isi QR</label><input class="input" id="t" value="https://affanndi.github.io/tveis/">
    <div class="row"><div><label class="lbl">Bentuk titik</label><select class="input" id="sh"><option value="dot">Bulat</option><option value="round">Membulat</option><option value="sq">Kotak</option></select></div>
      <div><label class="lbl">Warna 1</label><input type="color" id="c1" value="#3478ff" class="input" style="height:48px;padding:6px"></div><div><label class="lbl">Warna 2</label><input type="color" id="c2" value="#7b4dff" class="input" style="height:48px;padding:6px"></div></div>
    <label class="lbl">Logo di tengah (opsional)</label><input type="file" class="input" id="lg" accept="image/*">
    <label class="lbl">Teks di bawah (opsional)</label><input class="input" id="cap" placeholder="mis. Scan untuk pesan">
    <div id="out"></div>`);
  let logo = null;
  const draw = async () => {
    const text = $('#t').value.trim(); if (!text) return;
    await loadLib('qrcode'); const tmp = document.createElement('div'); const q = new QRCode(tmp, { text, width: 64, height: 64, correctLevel: QRCode.CorrectLevel.H });
    const m = q._oQRCode, n = m.getModuleCount(), S = 1000, pad = 60, cell = (S - pad * 2) / n, cap = $('#cap').value.trim();
    const c = document.createElement('canvas'); c.width = S; c.height = S + (cap ? 90 : 0); const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const g = x.createLinearGradient(0, 0, S, S); g.addColorStop(0, $('#c1').value); g.addColorStop(1, $('#c2').value); x.fillStyle = g;
    const finder = (r, cc) => (r < 7 && cc < 7) || (r < 7 && cc >= n - 7) || (r >= n - 7 && cc < 7);
    const lr = logo ? Math.ceil(n * 0.11) : 0, mid = n / 2;
    const rr = (px, py, w, h, rad) => { x.beginPath(); x.roundRect ? x.roundRect(px, py, w, h, rad) : x.rect(px, py, w, h); x.fill(); };
    for (let r = 0; r < n; r++) for (let cc = 0; cc < n; cc++) {
      if (!m.isDark(r, cc) || finder(r, cc)) continue;
      if (logo && Math.abs(r - mid + 0.5) <= lr && Math.abs(cc - mid + 0.5) <= lr) continue;
      const px = pad + cc * cell, py = pad + r * cell, sh = $('#sh').value;
      if (sh === 'dot') { x.beginPath(); x.arc(px + cell / 2, py + cell / 2, cell * 0.42, 0, 7); x.fill(); } else rr(px + cell * 0.06, py + cell * 0.06, cell * 0.88, cell * 0.88, sh === 'round' ? cell * 0.3 : 0);
    }
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r, cc]) => { const px = pad + cc * cell, py = pad + r * cell; rr(px, py, cell * 7, cell * 7, cell * 2); x.fillStyle = '#fff'; rr(px + cell, py + cell, cell * 5, cell * 5, cell * 1.4); x.fillStyle = g; rr(px + cell * 2, py + cell * 2, cell * 3, cell * 3, cell); });
    if (logo) { const L = (lr * 2 - 1) * cell, lx = (S - L) / 2; x.fillStyle = '#fff'; rr(lx - 8, lx - 8, L + 16, L + 16, 24); const s = Math.min(L / logo.naturalWidth, L / logo.naturalHeight); x.drawImage(logo, S / 2 - logo.naturalWidth * s / 2, S / 2 - logo.naturalHeight * s / 2, logo.naturalWidth * s, logo.naturalHeight * s); }
    if (cap) { x.fillStyle = g; x.font = '800 44px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText(cap, S / 2, S + 40); }
    await imgOut(c, 'qr_estetik.png');
  };
  const safe = () => draw().catch((e) => ($('#out') && ($('#out').innerHTML = `<div class="err">${esc(e.message)}</div>`)));
  ['t', 'sh', 'c1', 'c2', 'cap'].forEach((id) => $('#' + id).addEventListener('change', safe));
  $('#lg').onchange = async () => { logo = $('#lg').files[0] ? await loadImage($('#lg').files[0]) : null; safe(); };
  safe();
}

/* ---------- Foto jadi sketsa / kartun ---------- */
function toolSketch() {
  openSheet(`${head('Foto jadi sketsa / kartun')}
    ${dropZone('image/*', false, 'Pilih foto')}
    <div class="seg" id="md" style="margin-top:12px"><button data-v="sketch" class="on">Sketsa pensil</button><button data-v="cartoon">Kartun</button><button data-v="comic">Komik</button></div>
    <div id="out"></div>`);
  let img = null;
  const run = async (mode) => {
    if (!img) return;
    const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), W = Math.round(img.naturalWidth * s), H = Math.round(img.naturalHeight * s);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, W, H); const src = x.getImageData(0, 0, W, H), d = src.data, gray = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    const out = x.createImageData(W, H), o = out.data;
    if (mode === 'sketch') {
      const bl = document.createElement('canvas'); bl.width = W; bl.height = H; const bx = bl.getContext('2d', { willReadFrequently: true }); bx.filter = 'grayscale(1) invert(1) blur(' + Math.max(4, W / 120) + 'px)'; bx.drawImage(img, 0, 0, W, H); const B = bx.getImageData(0, 0, W, H).data;
      for (let i = 0; i < W * H; i++) { const v = Math.min(255, gray[i] * 255 / Math.max(1, 255 - B[i * 4])); o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = v < 245 ? v * 0.92 : 255; o[i * 4 + 3] = 255; }
    } else {
      const lv = mode === 'comic' ? 4 : 6, step = 255 / (lv - 1);
      for (let i = 0; i < W * H; i++) {
        const xx = i % W, yy = (i / W) | 0; let e = 0;
        if (xx > 0 && yy > 0 && xx < W - 1 && yy < H - 1) { const gx = -gray[i - W - 1] - 2 * gray[i - 1] - gray[i + W - 1] + gray[i - W + 1] + 2 * gray[i + 1] + gray[i + W + 1], gy = -gray[i - W - 1] - 2 * gray[i - W] - gray[i - W + 1] + gray[i + W - 1] + 2 * gray[i + W] + gray[i + W + 1]; e = Math.hypot(gx, gy); }
        const edge = e > (mode === 'comic' ? 90 : 120);
        for (let k = 0; k < 3; k++) { const v = Math.round(d[i * 4 + k] / step) * step; o[i * 4 + k] = edge ? 20 : mode === 'comic' ? (v > 128 ? Math.min(255, v + 30) : v) : v; }
        o[i * 4 + 3] = 255;
      }
      if (mode === 'comic') for (let yy = 0; yy < H; yy += 6) for (let xx = (yy / 6) % 2 ? 3 : 0; xx < W; xx += 6) { const i = yy * W + xx; if (gray[i] < 110) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = 15; } }
    }
    x.putImageData(out, 0, 0); await imgOut(c, `${img._n}_${mode}.jpg`, 'image/jpeg', 0.92);
  };
  const getMd = segment($('#md'), (v) => run(v));
  bindDrop(async ([f]) => { img = await loadImage(f); img._n = baseName(f.name); run(getMd()); });
}

/* ---------- Arah kiblat & kompas ---------- */
function toolQibla() {
  openSheet(`${head('Arah kiblat & kompas')}
    <div class="compass"><div class="cp-dial" id="dl"><span class="n">U</span><span class="e">T</span><span class="s">S</span><span class="w">B</span><div class="cp-qibla" id="qb">🕋</div></div><div class="cp-needle"></div></div>
    <div class="tiles" style="margin-top:12px"><div class="tile"><small>Arah kiblat</small><b id="qd">–</b><em id="qc"></em></div><div class="tile"><small>Arah HP</small><b id="hd">–</b><em id="hs"></em></div></div>
    <div class="row" style="margin-top:10px"><button class="btn primary" id="gps">${I.search} Pakai lokasi saya</button><select class="input" id="kt">${[['Jakarta', -6.2, 106.82], ['Bandung', -6.91, 107.61], ['Surabaya', -7.25, 112.75], ['Semarang', -6.97, 110.42], ['Yogyakarta', -7.8, 110.36], ['Cilacap', -7.73, 109.0], ['Medan', 3.6, 98.67], ['Makassar', -5.15, 119.43], ['Denpasar', -8.65, 115.22], ['Banjarmasin', -3.32, 114.59], ['Jayapura', -2.53, 140.72]].map(([n, a, b]) => `<option value="${a},${b}">${n}</option>`).join('')}</select></div>
    <div class="note" id="st">Pegang HP mendatar, jauh dari benda logam/magnet. Putar badan sampai 🕋 tepat di atas. Akurasi kompas HP ±5–15°.</div>`);
  let qib = 0, head2 = null;
  const setLoc = (lat, lon, label) => {
    const r = Math.PI / 180, φ1 = lat * r, φ2 = 21.4225 * r, Δλ = (39.8262 - lon) * r;
    qib = (Math.atan2(Math.sin(Δλ) * Math.cos(φ2), Math.cos(φ1) * Math.tan(φ2) - Math.sin(φ1) * Math.cos(Δλ)) / r + 360) % 360;
    const km = Math.round(6371 * Math.acos(Math.sin(φ1) * Math.sin(φ2) + Math.cos(φ1) * Math.cos(φ2) * Math.cos(Δλ)));
    $('#qd').textContent = qib.toFixed(1) + '°'; $('#qc').textContent = `${label} · ${km.toLocaleString('id-ID')} km ke Ka'bah`; paint();
  };
  const paint = () => { if (!$('#dl')) return; const h = head2 || 0; $('#dl').style.transform = `rotate(${-h}deg)`; $('#qb').style.transform = `rotate(${qib}deg) translateY(-104px) rotate(${-qib + h}deg)`; if (head2 != null) { $('#hd').textContent = Math.round(h) + '°'; const diff = Math.abs(((qib - h + 540) % 360) - 180); $('#hs').textContent = diff < 5 ? '✓ Menghadap kiblat' : `geser ${Math.round(diff)}°`; } };
  const on = (e) => { const h = e.webkitCompassHeading != null ? e.webkitCompassHeading : e.absolute || e.type === 'deviceorientationabsolute' ? 360 - e.alpha : null; if (h == null || isNaN(h)) return; head2 = (h + 360) % 360; paint(); };
  const ev = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
  (async () => { try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch {} window.addEventListener(ev, on); })();
  openSheet._close = () => window.removeEventListener(ev, on);
  $('#kt').onchange = () => { const [a, b] = $('#kt').value.split(',').map(Number); setLoc(a, b, $('#kt').selectedOptions[0].text); };
  $('#gps').onclick = () => { if (!navigator.geolocation) return toast('Lokasi tidak tersedia'); navigator.geolocation.getCurrentPosition((p) => setLoc(p.coords.latitude, p.coords.longitude, 'Lokasimu'), () => toast('Izin lokasi ditolak, pilih kota saja'), { enableHighAccuracy: true, timeout: 10000 }); };
  const saved = store.get('sholatCity', '');
  const opt = [...$('#kt').options].find((o) => o.text.toLowerCase() === saved.toLowerCase()); if (opt) $('#kt').value = opt.value;
  $('#kt').onchange();
  setTimeout(() => { if (head2 == null && $('#st')) $('#st').textContent = 'Sensor kompas tidak terdeteksi. Arah kiblat tetap ditampilkan dalam derajat dari Utara: arahkan dengan kompas fisik atau patokan matahari.'; }, 3000);
}

/* ---------- Tes kecepatan mengetik ---------- */
const TYPING = ['Belajar sedikit demi sedikit setiap hari lebih baik daripada belajar semalaman sebelum ujian.', 'Indonesia memiliki lebih dari tujuh belas ribu pulau dengan ratusan bahasa daerah yang berbeda.', 'Usaha kecil bisa tumbuh besar jika pemiliknya konsisten mencatat keuangan dan mendengar pelanggan.', 'Jangan pernah membagikan kode OTP kepada siapa pun, termasuk yang mengaku petugas bank.', 'Kopi hangat di pagi hari membuat semangat bekerja dan belajar menjadi lebih baik.', 'Teknologi seharusnya memudahkan hidup manusia, bukan membuat kita semakin sibuk dan lelah.'];
function toolTyping() {
  openSheet(`${head('Tes kecepatan mengetik')}
    <div class="tiles"><div class="tile"><small>Waktu</small><b id="tm">60</b><em>detik</em></div><div class="tile"><small>Kecepatan</small><b id="wpm">0</b><em>kata/menit</em></div><div class="tile"><small>Akurasi</small><b id="ac">100%</b></div></div>
    <div class="type-txt" id="tx"></div>
    <textarea class="input" id="in" rows="3" placeholder="Mulai mengetik di sini…" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>
    <button class="btn block" id="rs">${I.refresh} Ulangi</button>
    <div class="note">Standar umum tes kerja admin: 35–45 kata/menit dengan akurasi di atas 90%. Terbaikmu: <b id="best">${store.get('typeBest', 0)}</b> kpm.</div>`);
  let target = '', t0 = 0, iv = null, done = false, typedTotal = 0, errTotal = 0, okWords = 0;
  const next = () => { target = TYPING[Math.floor(Math.random() * TYPING.length)]; $('#in').value = ''; render(); };
  const render = () => { const v = $('#in').value; $('#tx').innerHTML = [...target].map((ch, i) => `<span class="${i < v.length ? (v[i] === ch ? 'ok' : 'no') : i === v.length ? 'cur' : ''}">${esc(ch)}</span>`).join(''); };
  const finish = () => { done = true; clearInterval(iv); $('#in').disabled = true; const w = +$('#wpm').textContent; if (w > store.get('typeBest', 0)) { store.set('typeBest', w); $('#best').textContent = w; toast('Rekor baru! ' + w + ' kpm'); } };
  const reset = () => { clearInterval(iv); t0 = 0; done = false; typedTotal = errTotal = okWords = 0; $('#in').disabled = false; $('#tm').textContent = 60; $('#wpm').textContent = 0; $('#ac').textContent = '100%'; next(); $('#in').focus(); };
  $('#in').oninput = () => {
    if (done) return;
    if (!t0) { t0 = Date.now(); iv = setInterval(() => { const left = 60 - Math.floor((Date.now() - t0) / 1000); if (!$('#tm')) return clearInterval(iv); $('#tm').textContent = Math.max(0, left); if (left <= 0) finish(); }, 250); }
    const v = $('#in').value; render();
    const errs = [...v].filter((c, i) => c !== target[i]).length;
    const mins = Math.max(1 / 60, (Date.now() - t0) / 60000);
    $('#wpm').textContent = Math.round((okWords + v.split(' ').filter((w, i) => w && w === target.split(' ')[i]).length) / mins);
    $('#ac').textContent = Math.max(0, Math.round((1 - (errTotal + errs) / Math.max(1, typedTotal + v.length)) * 100)) + '%';
    if (v.length >= target.length) { typedTotal += v.length; errTotal += errs; okWords += v.split(' ').filter((w, i) => w === target.split(' ')[i]).length; next(); }
  };
  $('#rs').onclick = reset;
  openSheet._close = () => clearInterval(iv);
  next();
}

/* ---------- Kode Morse ---------- */
const MORSE = { a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', '/': '-..-.', '@': '.--.-.' };
function toolMorse() {
  openSheet(`${head('Kode Morse')}
    <label class="lbl">Teks</label><textarea class="input" id="t" rows="3">SOS tolong</textarea>
    <label class="lbl">Morse (pisahkan huruf dengan spasi, kata dengan /)</label><textarea class="input mono" id="m" rows="3"></textarea>
    <div class="row" style="margin-top:10px"><button class="btn primary" id="pl">${I.play} Bunyikan</button><button class="btn" id="fl">💡 Kedipkan layar</button><button class="btn" id="cp">${I.copy} Salin</button></div>
    <div class="note">Pramuka & darurat: SOS = ··· −−− ···</div>`);
  const enc = (t) => t.toLowerCase().split(/\s+/).filter(Boolean).map((w) => [...w].map((c) => MORSE[c] || '').filter(Boolean).join(' ')).join(' / ');
  const rev = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
  const dec = (m) => m.trim().split(/\s*\/\s*/).map((w) => w.split(/\s+/).map((c) => rev[c.replace(/·/g, '.').replace(/[−–]/g, '-')] || '').join('')).join(' ').toUpperCase();
  $('#t').oninput = () => ($('#m').value = enc($('#t').value)); $('#m').oninput = () => ($('#t').value = dec($('#m').value));
  $('#m').value = enc($('#t').value);
  const seq = () => { const out = []; const u = 90; for (const ch of $('#m').value) { if (ch === '.') out.push([1, u], [0, u]); else if (ch === '-') out.push([1, u * 3], [0, u]); else if (ch === ' ') out.push([0, u * 2]); else if (ch === '/') out.push([0, u * 4]); } return out; };
  $('#pl').onclick = () => { const a = new AudioContext(); let t = a.currentTime + 0.05; for (const [on, ms] of seq()) { if (on) { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 650; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(0.25, t); g.gain.setValueAtTime(0, t + ms / 1000); o.start(t); o.stop(t + ms / 1000 + 0.01); } t += ms / 1000; } };
  $('#fl').onclick = async () => { const d = document.createElement('div'); d.className = 'screen-test'; d.style.background = '#000'; document.body.appendChild(d); for (const [on, ms] of seq()) { d.style.background = on ? '#fff' : '#000'; await sleep(ms); } d.remove(); };
  $('#cp').onclick = () => copyText($('#m').value);
}
