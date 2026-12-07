/**
 * TVEIS — backend Google Apps Script
 * --------------------------------------------------------------
 * Tempel seluruh file ini ke project Apps Script kamu (Code.gs),
 * lalu Deploy → New deployment → Web app
 *   - Execute as : Me
 *   - Who has access : Anyone
 * Salin URL yang berakhiran /exec ke config.json (field "backendUrl")
 * atau ke menu Setelan di aplikasi Tveis.
 *
 * Semua endpoint memakai GET supaya bisa dipanggil dari browser/WebView:
 *   ?action=ping
 *   ?action=download&url=<link>&mode=video|audio
 *   ?action=stalk&platform=instagram|tiktok|twitter|youtube|github|reddit&username=<nama>
 *   ?action=img&url=<link gambar>     -> data URI base64 (untuk gambar yang diblokir hotlink)
 *   POST {action:'register'|'login', username, password[, name]} -> { token, user }
 *   ?action=me&token=...  |  ?action=logout&token=...  |  ?action=info
 *   POST {action:'redeem', token, code}          -> tukar kode hadiah Pro
 *   POST {action:'profile', token, name | oldPassword,newPassword}
 *   POST {action:'admin', token, op, ...}         -> dashboard admin (lihat admin_)
 *   ?action=shop  |  POST order / orders / orderPaid / orderCancel  |  ?action=orderStatus -> beli Pro (QRIS)
 *   'stalk' wajib token (fitur khusus member)
 *
 * ADMIN: hanya akun Tveis yang memakai email OWNER_EMAIL (azzamfandy6@gmail.com)
 *   dan sudah diverifikasi lewat kode email.
 *   POST sendCode {email, purpose: register|reset|link} -> kirim kode 6 digit ke email
 *   POST resetPassword {email, code, password} | POST linkEmail {token, email, code}
 *
 * Opsional (Project Settings → Script properties):
 *   COBALT_INSTANCES = https://cobalt.domainmu.com|APIKEY, https://lain.com
 *   (instance cobalt milikmu sendiri untuk YouTube, SoundCloud, Vimeo, Twitch, dll)
 */

var VERSION = '2.5.1';
var CONFIG_URL = 'https://raw.githubusercontent.com/affanndi/tveis/main/config.json';
var UA_DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var UA_MOBILE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
var IG_APP_ID = '936619743392459';

function doGet(e) {
  return handle_((e && e.parameter) || {}, false);
}

/* POST dipakai untuk login/daftar supaya password tidak masuk ke URL. */
function doPost(e) {
  var body = {};
  try { body = JSON.parse(e.postData.contents); } catch (x) {}
  return handle_(body, true);
}

function handle_(p, isPost) {
  var out;
  try {
    switch (p.action) {
      case 'ping': out = { ok: true, data: { name: 'tveis', version: VERSION, time: new Date().toISOString() } }; break;
      case 'info': out = { ok: true, data: publicSettings_() }; break;
      case 'download': checkAccess_('download', p.token); out = { ok: true, data: download_(p.url, p.mode || 'video') }; break;
      case 'stalk': checkAccess_('stalk', p.token); out = { ok: true, data: stalk_(p.platform, p.username) }; break;
      case 'img': out = { ok: true, data: imgProxy_(p.url) }; break;
      case 'sendCode': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: sendCode_(p.email, p.purpose, p.token) }; break;
      case 'register': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: register_(p.username, p.password, p.name, p.email, p.code) }; break;
      case 'resetPassword': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: resetPassword_(p.email, p.code, p.password) }; break;
      case 'linkEmail': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: linkEmail_(requireUser_(p.token), p.email, p.code) }; break;
      case 'login': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: login_(p.username, p.password) }; break;
      case 'me': out = { ok: true, data: publicUser_(touch_(requireUser_(p.token))) }; break;
      case 'logout': logout_(p.token); out = { ok: true, data: true }; break;
      case 'redeem': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: redeem_(requireUser_(p.token), p.code) }; break;
      case 'profile': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: updateProfile_(requireUser_(p.token), p) }; break;
      case 'shop': out = { ok: true, data: shopPublic_() }; break;
      case 'breach': out = { ok: true, data: breach_(p.email) }; break;
      case 'trace': out = { ok: true, data: trace_(p.url) }; break;
      case 'shorten': out = { ok: true, data: shorten_(p.url) }; break;
      case 'order': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: createOrder_(requireUser_(p.token), p.planId) }; break;
      case 'orders': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: myOrders_(requireUser_(p.token)) }; break;
      case 'orderStatus': out = { ok: true, data: orderStatus_(requireUser_(p.token), p.id) }; break;
      case 'orderPaid': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: claimOrder_(requireUser_(p.token), p.id) }; break;
      case 'orderCancel': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: cancelOrder_(requireUser_(p.token), p.id) }; break;
      case 'admin': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: admin_(requireAdmin_(p.token), p) }; break;
      default: out = { ok: false, error: 'Action tidak dikenal' };
    }
  } catch (err) {
    var msg = String(err && err.message || err);
    out = { ok: false, error: msg, auth: msg.indexOf('LOGIN_REQUIRED') === 0 };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ============================================================
 * AKUN (disimpan di Script Properties, password di-hash + salt)
 *
 * Paket akun:
 *   - member : gratis, cukup daftar
 *   - Pro    : diberikan admin (hadiah) atau lewat kode hadiah
 *   - admin  : otomatis Pro + akses dashboard admin
 * Admin = pemilik aplikasi (OWNER_EMAIL), lihat di bawah.
 * ============================================================ */
var TOKEN_DAYS = 30;

function props_() { return PropertiesService.getScriptProperties(); }

function hash_(password, salt) {
  var h = salt + '|' + password;
  for (var i = 0; i < 2000; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + '|' + salt, Utilities.Charset.UTF_8));
  }
  return h;
}

function cleanUsername_(u) {
  u = String(u || '').trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,20}$/.test(u)) throw new Error('Username 3–20 karakter: huruf kecil, angka, titik, atau garis bawah');
  return u;
}

function getUser_(u) { var raw = props_().getProperty('user_' + u); return raw ? JSON.parse(raw) : null; }
function saveUser_(user) { props_().setProperty('user_' + user.username, JSON.stringify(user)); }

/* Dashboard admin HANYA untuk pemilik aplikasi: akun Tveis dengan email ini yang sudah diverifikasi. */
var OWNER_EMAIL = 'azzamfandy6@gmail.com';
function isAdmin_(user) { return !!user && user.emailVerified === true && String(user.email || '').toLowerCase() === OWNER_EMAIL; }

function settings_() {
  try { return JSON.parse(props_().getProperty('tveis_settings') || '{}'); } catch (e) { return {}; }
}
function saveSettings_(s) { props_().setProperty('tveis_settings', JSON.stringify(s)); }
function publicSettings_() {
  var s = settings_();
  var fl = shop_().flash;
  return { announce: s.announce || null, promoUntil: s.promoUntil && s.promoUntil > Date.now() ? s.promoUntil : 0, version: VERSION,
    shopOn: shop_().enabled !== false, flash: flashActive_(fl) ? { label: fl.label, until: fl.until } : null, access: s.access || {} };
}

/* Pro aktif? proUntil: 0 = tidak, -1 = selamanya, angka = sampai waktu itu (ms) */
function proState_(user) {
  if (isAdmin_(user)) return { pro: true, until: -1, source: 'admin' };
  var now = Date.now(), pu = Number(user.proUntil || 0);
  if (pu === -1 || pu > now) return { pro: true, until: pu, source: user.proSource || 'hadiah' };
  var s = settings_();
  if (s.promoUntil && s.promoUntil > now) return { pro: true, until: s.promoUntil, source: 'promo' };
  return { pro: false, until: 0, source: '' };
}

function publicUser_(user) {
  var ps = proState_(user);
  return {
    username: user.username, name: user.name || user.username, created: user.created,
    email: user.email || '', emailMasked: maskEmail_(user.email), emailVerified: !!user.emailVerified,
    role: isAdmin_(user) ? 'admin' : 'member', admin: isAdmin_(user),
    pro: ps.pro, proUntil: ps.until, proSource: ps.source,
    redeemed: (user.redeemed || []).length, settings: publicSettings_(),
    pendingOrders: isAdmin_(user) ? countPending_() : 0
  };
}

function newToken_(username) {
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  props_().setProperty('tok_' + token, JSON.stringify({ u: username, exp: Date.now() + TOKEN_DAYS * 864e5 }));
  return token;
}

/* ---------- email & kode verifikasi ---------- */
function cleanEmail_(e) {
  e = String(e || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e) || e.length > 80) throw new Error('Alamat email tidak valid');
  return e;
}
/* samarkan email saat ditampilkan: azzamfandy6@gmail.com -> az*******6@gmail.com */
function maskEmail_(e) {
  e = String(e || ''); if (!e) return '';
  var p = e.split('@'), n = p[0];
  var m = n.length <= 2 ? n.charAt(0) + '*' : n.slice(0, 2) + new Array(Math.max(2, n.length - 2)).join('*') + n.slice(-1);
  return m + '@' + p[1];
}
function userByEmail_(e) { var u = props_().getProperty('email_' + e); return u ? getUser_(u) : null; }

var CODE_PURPOSE = { register: 'Kode daftar akun', reset: 'Kode atur ulang password', link: 'Kode verifikasi email' };
function sendCode_(email, purpose, token) {
  email = cleanEmail_(email);
  if (!CODE_PURPOSE[purpose]) throw new Error('Tujuan kode tidak dikenal');
  var cache = CacheService.getScriptCache();
  if (cache.get('cd_' + email)) throw new Error('Tunggu 60 detik sebelum meminta kode lagi.');
  var hour = Number(cache.get('ch_' + email) || 0);
  if (hour >= 5) throw new Error('Terlalu sering meminta kode. Coba lagi 1 jam lagi.');
  var exists = !!userByEmail_(email);
  if (purpose === 'register' && exists) throw new Error('Email ini sudah terdaftar. Silakan masuk atau pakai "Lupa password".');
  if (purpose === 'link') { requireUser_(token); if (exists) throw new Error('Email ini sudah dipakai akun lain.'); }
  if (purpose === 'register' && settings_().closed) throw new Error('Pendaftaran akun baru sedang ditutup admin.');
  var masked = maskEmail_(email);
  // untuk reset: jangan bocorkan apakah email terdaftar
  if (purpose === 'reset' && !exists) return { sent: true, to: masked };
  var code = String(100000 + Math.floor(Math.random() * 900000));
  cache.put('otp_' + purpose + '_' + email, JSON.stringify({ c: code, t: 0 }), 900);
  cache.put('cd_' + email, '1', 60);
  cache.put('ch_' + email, String(hour + 1), 3600);
  var title = CODE_PURPOSE[purpose];
  var html = '<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:16px">' +
    '<div style="font-size:20px;font-weight:800;color:#3478ff">tveis</div>' +
    '<p style="color:#333">' + title + ' kamu:</p>' +
    '<div style="font-size:34px;font-weight:800;letter-spacing:8px;background:#f3f4f6;border-radius:12px;padding:14px;text-align:center">' + code + '</div>' +
    '<p style="color:#666;font-size:13px">Berlaku 15 menit. Jangan berikan kode ini ke siapa pun, termasuk yang mengaku admin Tveis. Abaikan email ini kalau kamu tidak memintanya.</p></div>';
  try {
    MailApp.sendEmail({ to: email, subject: code + ' adalah ' + title.toLowerCase() + ' Tveis', htmlBody: html, body: title + ': ' + code + ' (berlaku 15 menit)', name: 'Tveis' });
  } catch (e) { throw new Error('Gagal mengirim email. Coba lagi nanti.'); }
  return { sent: true, to: masked };
}
function checkCode_(email, purpose, code) {
  var cache = CacheService.getScriptCache(), key = 'otp_' + purpose + '_' + email;
  var raw = cache.get(key); if (!raw) throw new Error('Kode sudah kedaluwarsa. Minta kode baru.');
  var o = JSON.parse(raw);
  if (o.t >= 5) { cache.remove(key); throw new Error('Terlalu banyak salah. Minta kode baru.'); }
  if (String(code || '').trim() !== o.c) { o.t++; cache.put(key, JSON.stringify(o), 900); throw new Error('Kode salah'); }
  cache.remove(key);
}

function register_(username, password, name, email, code) {
  var u = cleanUsername_(username);
  email = cleanEmail_(email);
  password = String(password || '');
  if (password.length < 6) throw new Error('Password minimal 6 karakter');
  if (settings_().closed) throw new Error('Pendaftaran akun baru sedang ditutup admin.');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (props_().getProperty('user_' + u)) throw new Error('Username sudah dipakai');
    if (userByEmail_(email)) throw new Error('Email ini sudah terdaftar');
    checkCode_(email, 'register', code);
    var salt = Utilities.getUuid();
    var user = { username: u, name: String(name || u).slice(0, 40), email: email, emailVerified: true, salt: salt, hash: hash_(password, salt), created: new Date().toISOString(), lastSeen: Date.now(), proUntil: 0 };
    var s = settings_();
    if (s.welcomeDays > 0) { user.proUntil = Date.now() + s.welcomeDays * 864e5; user.proSource = 'sambutan'; }
    saveUser_(user);
    props_().setProperty('email_' + email, u);
    return { token: newToken_(u), user: publicUser_(user) };
  } finally { lock.releaseLock(); }
}

/* masuk pakai username ATAU email */
function login_(username, password) {
  var id = String(username || '').trim().toLowerCase();
  var user = id.indexOf('@') > 0 ? userByEmail_(id) : getUser_(cleanUsername_(id));
  var key = 'try_' + (user ? user.username : id);
  var cache = CacheService.getScriptCache();
  var tries = Number(cache.get(key) || 0);
  if (tries >= 5) throw new Error('Terlalu banyak percobaan. Coba lagi 10 menit lagi, atau pakai "Lupa password".');
  if (!user || hash_(String(password || ''), user.salt) !== user.hash) {
    cache.put(key, String(tries + 1), 600);
    throw new Error('Username/email atau password salah');
  }
  if (user.banned) throw new Error('Akun ini dinonaktifkan admin.');
  cache.remove(key);
  user.lastSeen = Date.now(); saveUser_(user);
  return { token: newToken_(user.username), user: publicUser_(user) };
}

function resetPassword_(email, code, password) {
  email = cleanEmail_(email);
  password = String(password || '');
  if (password.length < 6) throw new Error('Password baru minimal 6 karakter');
  checkCode_(email, 'reset', code);
  var user = userByEmail_(email);
  if (!user) throw new Error('Akun tidak ditemukan');
  user.salt = Utilities.getUuid(); user.hash = hash_(password, user.salt); user.emailVerified = true;
  saveUser_(user);
  revokeTokens_(user.username);
  CacheService.getScriptCache().remove('try_' + user.username);
  return { token: newToken_(user.username), user: publicUser_(user) };
}

/* akun lama tanpa email: tambahkan & verifikasi email */
function linkEmail_(user, email, code) {
  email = cleanEmail_(email);
  var other = userByEmail_(email);
  if (other && other.username !== user.username) throw new Error('Email ini sudah dipakai akun lain.');
  checkCode_(email, 'link', code);
  if (user.email && user.email !== email) props_().deleteProperty('email_' + user.email);
  user.email = email; user.emailVerified = true;
  saveUser_(user);
  props_().setProperty('email_' + email, user.username);
  return publicUser_(user);
}

/* ---------- akses fitur (diatur admin): free | member | pro ---------- */
var ACCESS_DEFAULT = { download: 'free', stalk: 'member' };
function accessLevel_(feature) { var a = settings_().access || {}; return a[feature] || ACCESS_DEFAULT[feature] || 'free'; }
function checkAccess_(feature, token) {
  var lv = accessLevel_(feature);
  if (lv === 'free') { return; }
  var user = touch_(requireUser_(token));
  if (lv === 'pro' && !proState_(user).pro) throw new Error('Fitur ini khusus Pro. Buka Akun untuk beli Pro atau tukar kode hadiah.');
}

function requireUser_(token) {
  if (!token) throw new Error('LOGIN_REQUIRED: Fitur ini khusus member. Silakan masuk dulu.');
  var raw = props_().getProperty('tok_' + token);
  var t = raw ? JSON.parse(raw) : null;
  if (!t || t.exp < Date.now()) {
    if (raw) props_().deleteProperty('tok_' + token);
    throw new Error('LOGIN_REQUIRED: Sesi berakhir. Silakan masuk lagi.');
  }
  var user = getUser_(t.u);
  if (!user) throw new Error('LOGIN_REQUIRED: Akun tidak ditemukan.');
  if (user.banned) { props_().deleteProperty('tok_' + token); throw new Error('LOGIN_REQUIRED: Akun ini dinonaktifkan admin.'); }
  return user;
}

function requireAdmin_(token) {
  var user = requireUser_(token);
  if (!isAdmin_(user)) throw new Error('Khusus admin.');
  return user;
}

/* catat "terakhir aktif" paling sering sejam sekali supaya hemat tulis */
function touch_(user) {
  if (!user.lastSeen || Date.now() - user.lastSeen > 36e5) { user.lastSeen = Date.now(); saveUser_(user); }
  return user;
}

function logout_(token) {
  if (token) props_().deleteProperty('tok_' + token);
}

function updateProfile_(user, p) {
  if (p.name != null) user.name = String(p.name).trim().slice(0, 40) || user.username;
  if (p.newPassword) {
    if (hash_(String(p.oldPassword || ''), user.salt) !== user.hash) throw new Error('Password lama salah');
    if (String(p.newPassword).length < 6) throw new Error('Password baru minimal 6 karakter');
    user.salt = Utilities.getUuid(); user.hash = hash_(String(p.newPassword), user.salt);
  }
  saveUser_(user);
  return publicUser_(user);
}

/* ---------- kode hadiah ---------- */
var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randCode_(prefix) {
  var s = '';
  for (var i = 0; i < 8; i++) s += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  return (prefix || 'TVEIS') + '-' + s.slice(0, 4) + '-' + s.slice(4);
}
function normCode_(c) { return String(c || '').trim().toUpperCase().replace(/\s+/g, ''); }

function addPro_(user, days, source) {
  if (days === -1) { user.proUntil = -1; }
  else {
    var base = Number(user.proUntil || 0);
    if (base === -1) return user;
    if (base < Date.now()) base = Date.now();
    user.proUntil = base + days * 864e5;
  }
  user.proSource = source;
  return user;
}

function redeem_(user, code) {
  code = normCode_(code);
  if (!code) throw new Error('Masukkan kode hadiah');
  var cache = CacheService.getScriptCache();
  var tries = Number(cache.get('rd_' + user.username) || 0);
  if (tries >= 8) throw new Error('Terlalu banyak percobaan. Coba lagi 10 menit lagi.');
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var raw = props_().getProperty('code_' + code);
    if (!raw) { cache.put('rd_' + user.username, String(tries + 1), 600); throw new Error('Kode tidak ditemukan'); }
    var c = JSON.parse(raw);
    if (c.expires && c.expires < Date.now()) throw new Error('Kode sudah kedaluwarsa');
    if (c.used >= c.maxUses) throw new Error('Kode sudah habis dipakai');
    if ((c.usedBy || []).indexOf(user.username) >= 0) throw new Error('Kamu sudah memakai kode ini');
    user = getUser_(user.username);
    addPro_(user, c.days, 'kode');
    user.redeemed = (user.redeemed || []).concat([code]).slice(-30);
    saveUser_(user);
    c.used++; c.usedBy = (c.usedBy || []).concat([user.username]).slice(-200);
    props_().setProperty('code_' + code, JSON.stringify(c));
    log_(user.username, 'redeem', user.username, code + ' (' + (c.days === -1 ? 'selamanya' : c.days + ' hari') + ')');
    return { user: publicUser_(user), days: c.days };
  } finally { lock.releaseLock(); }
}

/* ---------- log admin ---------- */
function log_(by, action, target, detail) {
  var list = [];
  try { list = JSON.parse(props_().getProperty('tveis_log') || '[]'); } catch (e) {}
  list.unshift({ t: Date.now(), by: by, a: action, target: target || '', d: detail || '' });
  props_().setProperty('tveis_log', JSON.stringify(list.slice(0, 60)));
}

/* ============================================================
 * DASHBOARD ADMIN — POST {action:'admin', token, op, ...}
 * ============================================================ */
function allUsers_() {
  var all = props_().getProperties(), out = [];
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('user_') !== 0) return;
    try { out.push(JSON.parse(all[k])); } catch (e) {}
  });
  return { users: out, props: all };
}

function adminRow_(u) {
  var ps = proState_(u);
  return { username: u.username, name: u.name || u.username, created: u.created, lastSeen: u.lastSeen || 0,
    admin: isAdmin_(u), email: u.email || '', emailVerified: !!u.emailVerified, banned: !!u.banned,
    pro: ps.pro, proUntil: ps.until, proSource: ps.source, personalPro: Number(u.proUntil || 0) };
}

function admin_(me, p) {
  var op = String(p.op || '');
  var now = Date.now();
  var target = function () {
    var u = getUser_(cleanUsername_(p.username));
    if (!u) throw new Error('Akun @' + p.username + ' tidak ditemukan');
    return u;
  };
  switch (op) {
    case 'stats': {
      var a = allUsers_(), users = a.users, props = a.props;
      var day = 864e5, days = [];
      for (var i = 13; i >= 0; i--) {
        var d0 = new Date(now - i * day); d0.setHours(0, 0, 0, 0);
        days.push({ d: d0.getTime(), n: 0 });
      }
      var c = { total: users.length, pro: 0, admin: 0, banned: 0, new7: 0, active7: 0, active1: 0 };
      users.forEach(function (u) {
        var ps = proState_(u);
        if (ps.pro && ps.source !== 'promo' && !isAdmin_(u)) c.pro++;
        if (isAdmin_(u)) c.admin++;
        if (u.banned) c.banned++;
        var cr = Date.parse(u.created) || 0;
        if (now - cr < 7 * day) c.new7++;
        if (u.lastSeen && now - u.lastSeen < 7 * day) c.active7++;
        if (u.lastSeen && now - u.lastSeen < day) c.active1++;
        for (var j = days.length - 1; j >= 0; j--) if (cr >= days[j].d) { days[j].n++; break; }
      });
      var codes = 0, tokens = 0, bytes = 0;
      Object.keys(props).forEach(function (k) {
        bytes += k.length + String(props[k]).length;
        if (k.indexOf('code_') === 0) { try { var cc = JSON.parse(props[k]); if (cc.used < cc.maxUses && !(cc.expires && cc.expires < now)) codes++; } catch (e) {} }
        if (k.indexOf('tok_') === 0) tokens++;
      });
      c.codes = codes; c.tokens = tokens; c.orders = countPending_();
      return { counts: c, signups: days, storage: { used: bytes, limit: 500000 }, settings: settings_(), recent: users.sort(function (x, y) { return (Date.parse(y.created) || 0) - (Date.parse(x.created) || 0); }).slice(0, 5).map(adminRow_) };
    }
    case 'users': {
      var q = String(p.q || '').toLowerCase().trim(), f = String(p.filter || 'all');
      var list = allUsers_().users.map(adminRow_).filter(function (u) {
        if (q && u.username.indexOf(q) < 0 && String(u.name).toLowerCase().indexOf(q) < 0 && String(u.email).indexOf(q) < 0) return false;
        if (f === 'pro') return u.pro && u.proSource !== 'promo' && !u.admin;
        if (f === 'free') return !u.pro || u.proSource === 'promo';
        if (f === 'admin') return u.admin;
        if (f === 'banned') return u.banned;
        return true;
      });
      list.sort(function (x, y) { return (y.lastSeen || 0) - (x.lastSeen || 0); });
      return { total: list.length, users: list.slice(0, 300) };
    }
    case 'gift': {
      var u = target(), days = Number(p.days);
      if (days === 0) { u.proUntil = 0; u.proSource = ''; log_(me.username, 'cabut Pro', u.username, ''); }
      else if (days === -1 || days > 0) { addPro_(u, days, 'hadiah'); log_(me.username, 'hadiah Pro', u.username, days === -1 ? 'selamanya' : days + ' hari'); }
      else throw new Error('Jumlah hari tidak valid');
      if (p.note) u.giftNote = String(p.note).slice(0, 120);
      saveUser_(u);
      return adminRow_(u);
    }
    case 'giftAll': {
      var dd = Number(p.days);
      if (!(dd > 0 && dd <= 3650)) throw new Error('Jumlah hari tidak valid');
      var n = 0, lock = LockService.getScriptLock(); lock.waitLock(20000);
      try {
        allUsers_().users.forEach(function (x) { if (x.banned) return; addPro_(x, dd, 'hadiah'); saveUser_(x); n++; });
      } finally { lock.releaseLock(); }
      log_(me.username, 'hadiah Pro massal', n + ' akun', dd + ' hari');
      return { count: n };
    }
    case 'ban': {
      var b = target();
      if (b.username === me.username) throw new Error('Tidak bisa menonaktifkan akunmu sendiri');
      if (isAdmin_(b)) throw new Error('Cabut status admin dulu');
      b.banned = p.banned === true || p.banned === 'true';
      saveUser_(b);
      if (b.banned) revokeTokens_(b.username);
      log_(me.username, b.banned ? 'nonaktifkan' : 'aktifkan', b.username, '');
      return adminRow_(b);
    }
    case 'resetPassword': {
      var rp = target(), np = String(p.password || '');
      if (np.length < 6) throw new Error('Password minimal 6 karakter');
      rp.salt = Utilities.getUuid(); rp.hash = hash_(np, rp.salt); saveUser_(rp);
      revokeTokens_(rp.username);
      log_(me.username, 'reset password', rp.username, '');
      return adminRow_(rp);
    }
    case 'deleteUser': {
      var du = target();
      if (du.username === me.username || isAdmin_(du)) throw new Error('Akun admin tidak bisa dihapus');
      revokeTokens_(du.username);
      if (du.email) props_().deleteProperty('email_' + du.email);
      props_().deleteProperty('user_' + du.username);
      log_(me.username, 'hapus akun', du.username, '');
      return true;
    }
    case 'codes': {
      var all = props_().getProperties(), codes = [];
      Object.keys(all).forEach(function (k) { if (k.indexOf('code_') === 0) { try { codes.push(JSON.parse(all[k])); } catch (e) {} } });
      codes.sort(function (x, y) { return y.created - x.created; });
      return codes.slice(0, 200);
    }
    case 'codeCreate': {
      var cd = Number(p.days), max = Math.max(1, Math.min(10000, Number(p.maxUses) || 1)), cnt = Math.max(1, Math.min(50, Number(p.count) || 1));
      if (!(cd === -1 || (cd > 0 && cd <= 3650))) throw new Error('Jumlah hari tidak valid');
      var prefix = String(p.prefix || 'TVEIS').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'TVEIS';
      var exp = Number(p.expiresDays) > 0 ? now + Number(p.expiresDays) * 864e5 : 0;
      var made = [];
      for (var k = 0; k < cnt; k++) {
        var code = p.custom && cnt === 1 ? normCode_(p.custom) : randCode_(prefix);
        if (!/^[A-Z0-9-]{4,32}$/.test(code)) throw new Error('Kode hanya boleh huruf, angka, dan tanda -');
        if (props_().getProperty('code_' + code)) { if (p.custom) throw new Error('Kode sudah ada'); k--; continue; }
        var obj = { code: code, days: cd, maxUses: max, used: 0, usedBy: [], created: now, by: me.username, note: String(p.note || '').slice(0, 80), expires: exp };
        props_().setProperty('code_' + code, JSON.stringify(obj));
        made.push(obj);
      }
      log_(me.username, 'buat kode', made.length + ' kode', (cd === -1 ? 'selamanya' : cd + ' hari') + ' × ' + max + ' pakai');
      return made;
    }
    case 'codeDelete': {
      var del = normCode_(p.code);
      props_().deleteProperty('code_' + del);
      log_(me.username, 'hapus kode', del, '');
      return true;
    }
    case 'settings': {
      var s = settings_();
      if (p.announce !== undefined) {
        var txt = String(p.announce || '').trim().slice(0, 280);
        s.announce = txt ? { text: txt, type: ['info', 'promo', 'warn'].indexOf(p.announceType) >= 0 ? p.announceType : 'info', id: now } : null;
      }
      if (p.promoDays !== undefined) {
        var pd = Number(p.promoDays);
        s.promoUntil = pd > 0 ? now + pd * 864e5 : 0;
        log_(me.username, pd > 0 ? 'Pro gratis untuk semua' : 'akhiri promo', 'semua', pd > 0 ? pd + ' hari' : '');
      }
      if (p.welcomeDays !== undefined) s.welcomeDays = Math.max(0, Math.min(365, Number(p.welcomeDays) || 0));
      if (p.closed !== undefined) s.closed = p.closed === true || p.closed === 'true';
      if (p.access) {
        var acc = typeof p.access === 'string' ? JSON.parse(p.access) : p.access, clean = {};
        Object.keys(acc).forEach(function (k) { if (/^[\w-]{1,30}$/.test(k) && ['free', 'member', 'pro'].indexOf(acc[k]) >= 0) clean[k] = acc[k]; });
        s.access = clean;
        log_(me.username, 'ubah akses fitur', '', Object.keys(clean).length + ' fitur');
      }
      saveSettings_(s);
      return s;
    }
    case 'log': {
      try { return JSON.parse(props_().getProperty('tveis_log') || '[]'); } catch (e) { return []; }
    }
    case 'cleanup': return { removed: bersihkanToken() + bersihkanPesanan_() };
    case 'orders': return adminOrders_(String(p.filter || 'pending'));
    case 'orderConfirm': return confirmOrder_(me, p.id);
    case 'orderReject': return rejectOrder_(me, p.id, p.reason);
    case 'shopGet': return shop_();
    case 'shopSave': return saveShop_(me, p);
    default: throw new Error('Operasi admin tidak dikenal');
  }
}

function revokeTokens_(username) {
  var all = props_().getProperties();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('tok_') !== 0) return;
    try { if (JSON.parse(all[k]).u === username) props_().deleteProperty(k); } catch (e) {}
  });
}

/* Jalankan manual dari editor sesekali untuk membersihkan token kedaluwarsa. */
function bersihkanToken() {
  var all = props_().getProperties(), now = Date.now(), n = 0;
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('tok_') !== 0) return;
    try { if (JSON.parse(all[k]).exp < now) { props_().deleteProperty(k); n++; } } catch (e) {}
  });
  Logger.log('Token dihapus: ' + n);
  return n;
}

/* hapus pesanan batal/kedaluwarsa/ditolak yang lebih tua dari 7 hari */
function bersihkanPesanan_() {
  var n = 0, lim = Date.now() - 7 * 864e5;
  allOrders_().forEach(function (o) { if (o.status !== 'paid' && o.status !== 'pending' && o.created < lim) { props_().deleteProperty('order_' + o.id); n++; } });
  return n;
}

/* Lihat semua akun terdaftar. Jalankan dari editor. */
function daftarAkun() {
  allUsers_().users.forEach(function (u) { Logger.log(u.username + '  —  ' + (u.name || '') + '  ' + (u.email || '(tanpa email)') + (isAdmin_(u) ? '  [admin]' : '')); });
}


/* ============================================================
 * TOKO: beli Pro dengan QRIS (nominal unik + konfirmasi admin)
 * ------------------------------------------------------------
 * Alur: pengguna pilih paket → server membuat pesanan dengan
 * nominal unik (mis. 15.000 + 137 = Rp15.137) → aplikasi membuat
 * QRIS dinamis bernominal itu → pengguna bayar & ketuk "Sudah bayar"
 * → admin cek mutasi ShopeePay, ketuk Konfirmasi → Pro aktif.
 * ============================================================ */
var ORDER_HOURS = 24;
var QRIS_DEFAULT = '00020101021126610016ID.CO.SHOPEE.WWW01189360091800227233600208227233600303UMI51440014ID.CO.QRIS.WWW0215ID10264826637170303UMI5204565153033605802ID5910affanstore6007CILACAP61055325362070703A016304F3D6';
var PLANS_DEFAULT = [
  { id: 'p7', name: 'Pro 7 hari', days: 7, price: 5000, flashPrice: 3000 },
  { id: 'p30', name: 'Pro 30 hari', days: 30, price: 15000, flashPrice: 10000, best: true },
  { id: 'p90', name: 'Pro 3 bulan', days: 90, price: 35000, flashPrice: 25000 },
  { id: 'plife', name: 'Pro selamanya', days: -1, price: 75000, flashPrice: 50000 }
];

function shop_() {
  var s = {};
  try { s = JSON.parse(props_().getProperty('tveis_shop') || '{}'); } catch (e) {}
  if (!s.plans) s.plans = PLANS_DEFAULT;
  if (!s.qris) s.qris = QRIS_DEFAULT;
  if (!s.flash) s.flash = { on: false, label: 'Flash sale', until: 0 };
  if (s.enabled === undefined) s.enabled = true;
  if (s.notify === undefined) s.notify = true;
  return s;
}
function flashActive_(f) { return !!(f && f.on && (!f.until || f.until > Date.now()) && (!f.start || f.start <= Date.now())); }
function planPrice_(plan, shop) {
  if (flashActive_(shop.flash) && plan.flashPrice > 0 && plan.flashPrice < plan.price) return { price: plan.flashPrice, normal: plan.price, flash: true };
  return { price: plan.price, normal: plan.price, flash: false };
}
function shopPublic_() {
  var sh = shop_(), fa = flashActive_(sh.flash);
  return {
    enabled: sh.enabled !== false,
    flash: fa ? { label: sh.flash.label || 'Flash sale', until: sh.flash.until || 0 } : null,
    plans: sh.plans.filter(function (p) { return !p.hidden; }).map(function (p) {
      var pr = planPrice_(p, sh);
      return { id: p.id, name: p.name, days: p.days, price: pr.price, normal: pr.normal, flash: pr.flash, best: !!p.best, desc: p.desc || '' };
    }),
    merchant: tlv_(sh.qris)['59'] || '',
    hours: ORDER_HOURS
  };
}

/* baca TLV level atas QRIS: { '00': '01', '59': 'affanstore', ... } */
function tlv_(s) {
  var o = {}, i = 0;
  s = String(s || '');
  while (i + 4 <= s.length) { var tag = s.substr(i, 2), len = parseInt(s.substr(i + 2, 2), 10); if (isNaN(len)) break; o[tag] = s.substr(i + 4, len); i += 4 + len; }
  return o;
}

function getOrder_(id) { var raw = props_().getProperty('order_' + id); return raw ? JSON.parse(raw) : null; }
function saveOrder_(o) { props_().setProperty('order_' + o.id, JSON.stringify(o)); }
function allOrders_() {
  var all = props_().getProperties(), out = [], now = Date.now();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('order_') !== 0) return;
    try { var o = JSON.parse(all[k]); if (o.status === 'pending' && o.expires < now && !o.claimed) o.status = 'expired'; out.push(o); } catch (e) {}
  });
  out.sort(function (a, b) { return b.created - a.created; });
  return out;
}
function countPending_() {
  var all = props_().getProperties(), n = 0, now = Date.now();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('order_') !== 0) return;
    try { var o = JSON.parse(all[k]); if (o.status === 'pending' && (o.claimed || o.expires > now)) n++; } catch (e) {}
  });
  return n;
}
function publicOrder_(o, sh) {
  var now = Date.now();
  var st = o.status === 'pending' && o.expires < now && !o.claimed ? 'expired' : o.status;
  return { id: o.id, plan: o.planName, days: o.days, amount: o.amount, base: o.base, unique: o.unique, normal: o.normal, flash: o.flash,
    status: st, claimed: !!o.claimed, created: o.created, expires: o.expires, paidAt: o.paidAt || 0, reason: o.reason || '',
    qris: st === 'pending' ? (sh || shop_()).qris : '' };
}

function createOrder_(user, planId) {
  var sh = shop_();
  if (sh.enabled === false) throw new Error('Pembelian Pro sedang ditutup sementara.');
  var plan = sh.plans.filter(function (p) { return p.id === planId && !p.hidden; })[0];
  if (!plan) throw new Error('Paket tidak ditemukan');
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var list = allOrders_(), now = Date.now(), pr = planPrice_(plan, sh);
    // pakai lagi pesanan yang masih menunggu untuk paket & harga yang sama
    var mine = list.filter(function (o) { return o.username === user.username && o.status === 'pending' && !o.claimed && o.expires > now; });
    for (var i = 0; i < mine.length; i++) if (mine[i].planId === plan.id && mine[i].base === pr.price) return publicOrder_(mine[i], sh);
    if (mine.length >= 3) throw new Error('Masih ada 3 pesanan menunggu pembayaran. Selesaikan atau batalkan dulu.');
    // nominal unik 1–499 yang belum dipakai pesanan lain yang masih aktif
    var used = {};
    list.forEach(function (o) { if (o.status === 'pending') used[o.amount] = 1; });
    var unique = 0;
    for (var t = 0; t < 60; t++) { var u = 1 + Math.floor(Math.random() * 499); if (!used[pr.price + u]) { unique = u; break; } }
    if (!unique) throw new Error('Sedang banyak pesanan, coba lagi sebentar.');
    var id = 'TV' + Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyMMdd') + randCode_('X').slice(2, 6) + randCode_('X').slice(7, 8);
    var o = { id: id, username: user.username, planId: plan.id, planName: plan.name, days: plan.days, base: pr.price, normal: pr.normal, flash: pr.flash,
      unique: unique, amount: pr.price + unique, status: 'pending', created: now, expires: now + ORDER_HOURS * 36e5 };
    saveOrder_(o);
    return publicOrder_(o, sh);
  } finally { lock.releaseLock(); }
}

function ownOrder_(user, id) {
  var o = getOrder_(String(id || ''));
  if (!o || o.username !== user.username) throw new Error('Pesanan tidak ditemukan');
  return o;
}
function myOrders_(user) {
  var sh = shop_();
  return allOrders_().filter(function (o) { return o.username === user.username; }).slice(0, 20).map(function (o) { return publicOrder_(o, sh); });
}
function orderStatus_(user, id) {
  var o = ownOrder_(user, id);
  return { order: publicOrder_(o), user: o.status === 'paid' ? publicUser_(getUser_(user.username)) : null };
}
function claimOrder_(user, id) {
  var o = ownOrder_(user, id);
  if (o.status !== 'pending') throw new Error('Pesanan ini sudah ' + o.status);
  if (o.expires < Date.now() && !o.claimed) throw new Error('Pesanan sudah kedaluwarsa. Buat pesanan baru.');
  if (!o.claimed) {
    o.claimed = true; o.claimedAt = Date.now(); saveOrder_(o);
    notifyAdmin_(o);
  }
  return publicOrder_(o);
}
function cancelOrder_(user, id) {
  var o = ownOrder_(user, id);
  if (o.status !== 'pending') throw new Error('Pesanan ini sudah ' + o.status);
  o.status = 'cancelled'; saveOrder_(o);
  return publicOrder_(o);
}

function notifyAdmin_(o) {
  if (shop_().notify === false) return;
  try {
    var to = OWNER_EMAIL;
    if (!to) return;
    MailApp.sendEmail(to, 'Tveis: pesanan ' + o.id + ' Rp' + o.amount.toLocaleString('id-ID') + ' menunggu konfirmasi',
      '@' + o.username + ' bilang sudah membayar ' + o.planName + '.\n\nNominal yang harus masuk: Rp' + o.amount.toLocaleString('id-ID') +
      ' (kode unik ' + o.unique + ')\nID pesanan: ' + o.id + '\n\nCek mutasi ShopeePay, lalu buka Tveis → Admin → Pembayaran untuk konfirmasi.');
  } catch (e) { /* izin email belum diberikan: abaikan */ }
}

function adminOrders_(filter) {
  var list = allOrders_(), now = Date.now(), month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  var paid = list.filter(function (o) { return o.status === 'paid'; });
  var sum = function (a) { return a.reduce(function (t, o) { return t + o.amount; }, 0); };
  var pending = list.filter(function (o) { return o.status === 'pending'; });
  var f = list.filter(function (o) {
    if (filter === 'pending') return o.status === 'pending';
    if (filter === 'paid') return o.status === 'paid';
    return true;
  });
  f.sort(function (a, b) { return (b.claimed ? 1 : 0) - (a.claimed ? 1 : 0) || b.created - a.created; });
  return {
    stats: { pending: pending.length, claimed: pending.filter(function (o) { return o.claimed; }).length,
      revenue: sum(paid), revenueMonth: sum(paid.filter(function (o) { return o.paidAt >= month.getTime(); })), paidCount: paid.length },
    orders: f.slice(0, 150)
  };
}
function confirmOrder_(me, id) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var o = getOrder_(String(id || ''));
    if (!o) throw new Error('Pesanan tidak ditemukan');
    if (o.status === 'paid') throw new Error('Pesanan sudah dikonfirmasi');
    var u = getUser_(o.username);
    if (!u) throw new Error('Akun @' + o.username + ' sudah tidak ada');
    addPro_(u, o.days, 'beli');
    saveUser_(u);
    o.status = 'paid'; o.paidAt = Date.now(); o.by = me.username; saveOrder_(o);
    log_(me.username, 'konfirmasi bayar', o.username, o.id + ' · Rp' + o.amount + ' · ' + o.planName);
    return o;
  } finally { lock.releaseLock(); }
}
function rejectOrder_(me, id, reason) {
  var o = getOrder_(String(id || ''));
  if (!o) throw new Error('Pesanan tidak ditemukan');
  if (o.status === 'paid') throw new Error('Pesanan sudah lunas');
  o.status = 'rejected'; o.reason = String(reason || '').slice(0, 120); o.by = me.username; saveOrder_(o);
  log_(me.username, 'tolak pesanan', o.username, o.id + (o.reason ? ' · ' + o.reason : ''));
  return o;
}
function saveShop_(me, p) {
  var sh = shop_();
  if (p.plans) {
    var plans = (typeof p.plans === 'string' ? JSON.parse(p.plans) : p.plans).map(function (x, i) {
      var price = Math.round(Number(x.price) || 0), days = Number(x.days);
      if (!(price >= 1000 && price <= 10000000)) throw new Error('Harga harus Rp1.000 – Rp10.000.000');
      if (!(days === -1 || (days >= 1 && days <= 3650))) throw new Error('Durasi tidak valid');
      return { id: String(x.id || ('p' + Date.now().toString(36) + i)).slice(0, 20), name: String(x.name || ('Pro ' + days + ' hari')).slice(0, 40), days: days,
        price: price, flashPrice: Math.max(0, Math.round(Number(x.flashPrice) || 0)), best: !!x.best, hidden: !!x.hidden, desc: String(x.desc || '').slice(0, 80) };
    });
    if (!plans.length) throw new Error('Minimal satu paket');
    sh.plans = plans;
  }
  if (p.flash) {
    var fl = typeof p.flash === 'string' ? JSON.parse(p.flash) : p.flash;
    sh.flash = { on: !!fl.on, label: String(fl.label || 'Flash sale').slice(0, 40), until: Number(fl.until) || 0, start: Number(fl.start) || 0 };
  }
  if (p.qris !== undefined) {
    var q = String(p.qris || '').trim();
    if (q && !/^000201/.test(q)) throw new Error('Isi QRIS tidak valid');
    sh.qris = q || QRIS_DEFAULT;
  }
  if (p.enabled !== undefined) sh.enabled = p.enabled === true || p.enabled === 'true';
  if (p.notify !== undefined) sh.notify = p.notify === true || p.notify === 'true';
  props_().setProperty('tveis_shop', JSON.stringify(sh));
  log_(me.username, 'ubah toko', '', (p.flash ? 'flash sale ' : '') + (p.plans ? 'harga ' : '') + (p.qris !== undefined ? 'QRIS' : ''));
  return sh;
}

/* ============================================================
 * Util
 * ============================================================ */
function fetch_(url, opt) {
  opt = opt || {};
  var params = {
    method: opt.method || 'get',
    muteHttpExceptions: true,
    followRedirects: opt.follow !== false,
    headers: opt.headers || { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'en-US,en;q=0.9' }
  };
  if (opt.payload) { params.payload = opt.payload; params.contentType = opt.contentType || 'application/json'; }
  var res = UrlFetchApp.fetch(url, params);
  return { code: res.getResponseCode(), text: res.getContentText(), headers: res.getAllHeaders(), res: res };
}

function json_(url, opt) {
  var r = fetch_(url, opt);
  try { return JSON.parse(r.text); } catch (e) { throw new Error('Respon bukan JSON (' + r.code + ') dari ' + url.split('/')[2]); }
}

function cleanUser_(u) {
  u = String(u || '').trim();
  u = u.replace(/^https?:\/\/[^\/]+\//, '').replace(/[\/?#].*$/, '').replace(/^@/, '');
  if (!u) throw new Error('Username kosong');
  return u;
}

function unescape_(s) {
  if (!s) return s;
  return s.replace(/\\u0026/g, '&').replace(/\\u003C/gi, '<').replace(/\\u003E/gi, '>')
          .replace(/\\u0025/g, '%').replace(/\\\//g, '/').replace(/&amp;/g, '&');
}

function safeName_(s) {
  return String(s || 'tveis').replace(/[^\w\- ]+/g, '').trim().slice(0, 60).replace(/\s+/g, '_') || 'tveis';
}

function detect_(url) {
  var h = String(url).toLowerCase();
  var map = [
    ['tiktok', /tiktok\.com|douyin\.com/],
    ['instagram', /instagram\.com|instagr\.am/],
    ['facebook', /facebook\.com|fb\.watch|fb\.com/],
    ['twitter', /twitter\.com|x\.com\//],
    ['youtube', /youtube\.com|youtu\.be/],
    ['pinterest', /pinterest\.|pin\.it/],
    ['reddit', /reddit\.com|redd\.it/],
    ['threads', /threads\.net|threads\.com/],
    ['soundcloud', /soundcloud\.com/],
    ['spotify', /spotify\.com/],
    ['rednote', /xiaohongshu\.com|xhslink\.com|rednote\.com/],
    ['bilibili', /bilibili\.com|b23\.tv|bilibili\.tv/],
    ['vimeo', /vimeo\.com/],
    ['bluesky', /bsky\.app/]
  ];
  for (var i = 0; i < map.length; i++) if (map[i][1].test(h)) return map[i][0];
  return 'other';
}

function getRemoteConfig_() {
  var cache = CacheService.getScriptCache();
  var c = cache.get('cfg');
  if (c) { try { return JSON.parse(c); } catch (e) {} }
  var cfg = {};
  try { cfg = json_(CONFIG_URL); cache.put('cfg', JSON.stringify(cfg), 1800); } catch (e) {}
  return cfg;
}

function cobaltInstances_() {
  var list = [];
  var prop = PropertiesService.getScriptProperties().getProperty('COBALT_INSTANCES') || '';
  prop.split(',').forEach(function (s) {
    s = s.trim(); if (!s) return;
    var parts = s.split('|');
    list.push({ url: parts[0].replace(/\/+$/, ''), key: parts[1] || '' });
  });
  var cfg = getRemoteConfig_();
  (cfg.cobaltInstances || []).forEach(function (s) {
    if (typeof s === 'string') list.push({ url: s.replace(/\/+$/, ''), key: '' });
    else if (s && s.url) list.push({ url: s.url.replace(/\/+$/, ''), key: s.key || '' });
  });
  return list;
}

/* ============================================================
 * DOWNLOAD
 * Hasil: { platform, title, author, thumb, items:[{type,label,url,filename}] }
 * ============================================================ */
function download_(url, mode) {
  if (!url) throw new Error('Link kosong');
  url = String(url).trim();
  var platform = detect_(url);
  var errors = [];
  var tries = [];

  if (platform === 'tiktok') tries.push(dlTiktok_);
  if (platform === 'twitter') tries.push(dlTwitter_);
  if (platform === 'instagram') tries.push(dlInstagram_);
  if (platform === 'facebook') tries.push(dlFacebook_);
  if (platform === 'pinterest') tries.push(dlPinterest_);
  if (platform === 'reddit') tries.push(dlReddit_);
  if (platform === 'threads') tries.push(dlThreads_);
  if (platform === 'rednote') tries.push(dlRednote_);
  if (platform === 'bilibili') tries.push(dlBilibili_);
  if (platform === 'vimeo') tries.push(dlVimeo_);
  if (platform === 'bluesky') tries.push(dlBluesky_);
  tries.push(dlCobalt_);
  tries.push(dlGeneric_);

  for (var i = 0; i < tries.length; i++) {
    try {
      var r = tries[i](url, mode);
      if (r && r.items && r.items.length) { r.platform = r.platform || platform; return r; }
    } catch (e) { errors.push(String(e.message || e)); }
  }
  var hint = platform === 'youtube'
    ? 'YouTube: pakai aplikasi Tveis versi Android (diambil langsung dari HP), atau isi COBALT_INSTANCES.'
    : 'Pastikan postingan publik. ';
  throw new Error(hint + ' ' + errors.join(' | '));
}

/* ---------- TikTok / Douyin (tikwm) ---------- */
// tikwm menolak GET dari server Google, tapi menerima POST form.
function tikwm_(path, payload) {
  var r = UrlFetchApp.fetch('https://www.tikwm.com/api/' + path, { method: 'post', payload: payload, muteHttpExceptions: true,
    headers: { 'User-Agent': UA_DESKTOP, 'Accept': 'application/json' } });
  try { return JSON.parse(r.getContentText()); }
  catch (e) {
    // cadangan: GET (kadang lolos)
    var g = fetch_('https://www.tikwm.com/api/' + path + '?' + Object.keys(payload).map(function (k) { return k + '=' + encodeURIComponent(payload[k]); }).join('&'));
    try { return JSON.parse(g.text); } catch (x) { throw new Error('tikwm sedang menolak server (' + r.getResponseCode() + ')'); }
  }
}
function dlTiktok_(url, mode) {
  var j = tikwm_('', { url: url, hd: '1' });
  if (j.code !== 0 || !j.data) throw new Error('TikTok: ' + (j.msg || 'gagal'));
  var d = j.data;
  var abs = function (u) { return !u ? '' : (/^https?:/.test(u) ? u : 'https://www.tikwm.com' + u); };
  var base = safeName_((d.author && d.author.unique_id || 'tiktok') + '_' + d.id);
  var items = [];
  if (d.images && d.images.length) {
    d.images.forEach(function (im, i) { items.push({ type: 'image', label: 'Foto ' + (i + 1), url: abs(im), filename: base + '_' + (i + 1) + '.jpg' }); });
  } else if (mode !== 'audio') {
    if (d.hdplay) items.push({ type: 'video', label: 'Video HD tanpa watermark', url: abs(d.hdplay), filename: base + '_hd.mp4', size: d.hd_size });
    if (d.play) items.push({ type: 'video', label: 'Video tanpa watermark', url: abs(d.play), filename: base + '.mp4', size: d.size });
    if (d.wmplay) items.push({ type: 'video', label: 'Video (dengan watermark)', url: abs(d.wmplay), filename: base + '_wm.mp4', size: d.wm_size });
  }
  var music = d.music_info && d.music_info.play || d.music;
  if (music) items.push({ type: 'audio', label: 'Audio / musik', url: abs(music), filename: base + '.mp3' });
  if (mode === 'audio') items.sort(function (a, b) { return (a.type === 'audio' ? -1 : 1) - (b.type === 'audio' ? -1 : 1); });
  return {
    platform: 'tiktok', title: d.title || '', thumb: abs(d.origin_cover || d.cover),
    author: d.author ? (d.author.nickname + ' (@' + d.author.unique_id + ')') : '',
    stats: { views: d.play_count, likes: d.digg_count, comments: d.comment_count, shares: d.share_count },
    items: items
  };
}

/* ---------- X / Twitter (fxtwitter) ---------- */
function dlTwitter_(url) {
  var m = url.match(/status(?:es)?\/(\d+)/);
  if (!m) throw new Error('Link X tidak valid');
  var j = json_('https://api.fxtwitter.com/i/status/' + m[1]);
  var t = j.tweet;
  if (!t) throw new Error('X: ' + (j.message || 'tidak ditemukan'));
  var items = [];
  var base = safeName_((t.author && t.author.screen_name || 'x') + '_' + t.id);
  var media = (t.media && t.media.all) || [];
  media.forEach(function (md, i) {
    if (md.type === 'video' || md.type === 'gif') {
      var vars = (md.variants || []).filter(function (v) { return /mp4/.test(v.content_type || v.url); })
        .sort(function (a, b) { return (b.bitrate || 0) - (a.bitrate || 0); });
      if (vars.length) vars.forEach(function (v, k) {
        items.push({ type: 'video', label: (md.type === 'gif' ? 'GIF ' : 'Video ') + (i + 1) + (v.bitrate ? ' · ' + Math.round(v.bitrate / 1000) + ' kbps' : ''), url: v.url, filename: base + '_' + (i + 1) + '_' + k + '.mp4' });
      });
      else items.push({ type: 'video', label: 'Video ' + (i + 1), url: md.url, filename: base + '_' + (i + 1) + '.mp4' });
    } else if (md.type === 'photo') {
      items.push({ type: 'image', label: 'Foto ' + (i + 1), url: md.url.replace(/(\?.*)?$/, '?name=orig'), filename: base + '_' + (i + 1) + '.jpg' });
    }
  });
  return { platform: 'twitter', title: t.text || '', author: t.author ? t.author.name + ' (@' + t.author.screen_name + ')' : '', thumb: media[0] && (media[0].thumbnail_url || media[0].url), items: items };
}

/* ---------- Instagram (halaman embed publik) ---------- */
function dlInstagram_(url) {
  var m = url.match(/instagram\.com\/(?:[^\/]+\/)?(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('Link Instagram harus post/reel');
  var code = m[2];
  var r = fetch_('https://www.instagram.com/p/' + code + '/embed/captioned/', { headers: { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'en-US' } });
  var html = r.text;
  // JSON di halaman embed di-escape berlapis; buka lapisannya dulu.
  var flat = html;
  for (var k = 0; k < 3; k++) flat = flat.replace(/\\\\/g, '\\').replace(/\\\//g, '/').replace(/\\"/g, '"');
  var items = [];
  var seen = {};
  var add = function (type, u, label) {
    u = unescape_(u); if (!u || seen[u]) return; seen[u] = 1;
    items.push({ type: type, label: label, url: u, filename: 'ig_' + code + '_' + (items.length + 1) + (type === 'video' ? '.mp4' : '.jpg') });
  };
  var re = /"video_url"\s*:\s*"([^"]+)"/g, x;
  while ((x = re.exec(flat))) add('video', x[1], 'Video ' + (items.length + 1));
  if (!items.length) {
    var re2 = /"display_url"\s*:\s*"([^"]+)"/g;
    while ((x = re2.exec(flat))) add('image', x[1], 'Foto ' + (items.length + 1));
  }
  if (!items.length) {
    var img = html.match(/class="EmbeddedMediaImage"[^>]*src="([^"]+)"/);
    if (img) add('image', img[1], 'Foto');
  }
  if (!items.length) throw new Error('Instagram: media tidak terbaca (akun privat atau diblokir)');
  var author = (html.match(/class="UsernameText"[^>]*>([^<]+)</) || [])[1] || '';
  var caption = (html.match(/class="Caption"[^>]*>([\s\S]*?)<div/) || [])[1] || '';
  caption = caption.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return { platform: 'instagram', title: caption.slice(0, 200), author: author, thumb: items[0].type === 'image' ? items[0].url : '', items: items };
}

/* ---------- Facebook (halaman publik) ---------- */
function dlFacebook_(url) {
  var r = fetch_(url, { headers: { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'en-US', 'Sec-Fetch-Mode': 'navigate' } });
  var html = r.text;
  var pick = function (keys) {
    for (var i = 0; i < keys.length; i++) {
      var m = html.match(new RegExp('"' + keys[i] + '"\\s*:\\s*"([^"]+)"'));
      if (m) return unescape_(m[1]);
    }
    return '';
  };
  var hd = pick(['browser_native_hd_url', 'playable_url_quality_hd', 'hd_src', 'hd_src_no_ratelimit']);
  var sd = pick(['browser_native_sd_url', 'playable_url', 'sd_src', 'sd_src_no_ratelimit']);
  var items = [];
  if (hd) items.push({ type: 'video', label: 'Video HD', url: hd, filename: 'fb_' + Date.now() + '_hd.mp4' });
  if (sd) items.push({ type: 'video', label: 'Video SD', url: sd, filename: 'fb_' + Date.now() + '.mp4' });
  if (!items.length) throw new Error('Facebook: video tidak ditemukan (harus publik)');
  var title = (html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || '';
  var thumb = unescape_((html.match(/<meta property="og:image" content="([^"]*)"/) || [])[1] || '');
  return { platform: 'facebook', title: title, author: '', thumb: thumb, items: items };
}

/* ---------- Pinterest ---------- */
function dlPinterest_(url) {
  var r = fetch_(url, { headers: { 'User-Agent': UA_DESKTOP } });
  var html = r.text;
  var items = [];
  var vids = html.match(/https:\/\/v1\.pinimg\.com\/videos\/[^"\\]+?\.mp4/g) || [];
  if (!vids.length) {
    var hls = html.match(/https:\/\/v1\.pinimg\.com\/videos\/[^"\\]+?\.m3u8/);
    if (hls) vids = [hls[0].replace('/hls/', '/720p/').replace('.m3u8', '.mp4')];
  }
  var best = vids.sort(function (a, b) { return (/720p|expMp4/.test(b) ? 1 : 0) - (/720p|expMp4/.test(a) ? 1 : 0); })[0];
  if (best) items.push({ type: 'video', label: 'Video', url: best, filename: 'pin_' + Date.now() + '.mp4' });
  var img = html.match(/https:\/\/i\.pinimg\.com\/originals\/[^"\\]+/);
  if (!img) { var any = html.match(/https:\/\/i\.pinimg\.com\/(?:736x|564x)\/[^"\\]+/); if (any) img = [any[0].replace(/\/(736x|564x)\//, '/originals/')]; }
  if (img) items.push({ type: 'image', label: 'Gambar asli', url: img[0], filename: 'pin_' + Date.now() + '.jpg' });
  if (!items.length) throw new Error('Pinterest: media tidak ditemukan');
  var title = (html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || '';
  return { platform: 'pinterest', title: title, author: '', thumb: img ? img[0] : '', items: items };
}

/* ---------- Reddit ---------- */
function dlReddit_(url) {
  var clean = url.replace(/\?.*$/, '').replace(/\/$/, '');
  var j = json_(clean + '.json?raw_json=1', { headers: { 'User-Agent': 'tveis/1.0 (by u/tveis)' } });
  var post = j[0].data.children[0].data;
  if (post.crosspost_parent_list && post.crosspost_parent_list.length) post = post.crosspost_parent_list[0];
  var items = [];
  var v = post.secure_media && post.secure_media.reddit_video;
  if (v) {
    items.push({ type: 'video', label: 'Video ' + (v.height || '') + 'p (tanpa suara di beberapa post)', url: v.fallback_url.replace(/\?.*$/, ''), filename: 'reddit_' + post.id + '.mp4' });
    var base = v.fallback_url.replace(/DASH_[^\/?]+.*$/, '');
    items.push({ type: 'audio', label: 'Audio', url: base + 'DASH_AUDIO_128.mp4', filename: 'reddit_' + post.id + '_audio.mp4' });
  }
  if (post.is_gallery && post.media_metadata) {
    Object.keys(post.media_metadata).forEach(function (k, i) {
      var mm = post.media_metadata[k]; if (mm.s && (mm.s.u || mm.s.gif))
        items.push({ type: 'image', label: 'Gambar ' + (i + 1), url: mm.s.u || mm.s.gif, filename: 'reddit_' + post.id + '_' + (i + 1) + '.jpg' });
    });
  }
  if (!items.length && /\.(jpg|jpeg|png|gif|webp)$/i.test(post.url)) items.push({ type: 'image', label: 'Gambar', url: post.url, filename: 'reddit_' + post.id + post.url.match(/\.\w+$/)[0] });
  if (!items.length) throw new Error('Reddit: tidak ada media');
  return { platform: 'reddit', title: post.title, author: 'u/' + post.author, thumb: post.thumbnail && /^http/.test(post.thumbnail) ? post.thumbnail : '', items: items };
}

/* ---------- Threads ---------- */
function dlThreads_(url) {
  var r = fetch_(url, { headers: { 'User-Agent': UA_DESKTOP } });
  var html = r.text;
  var items = [], seen = {};
  var vr = /"video_versions":\[\{[^\]]*?"url":"([^"]+)"/g, x;
  while ((x = vr.exec(html))) { var u = unescape_(x[1]); if (!seen[u]) { seen[u] = 1; items.push({ type: 'video', label: 'Video ' + (items.length + 1), url: u, filename: 'threads_' + Date.now() + '_' + items.length + '.mp4' }); } }
  if (!items.length) {
    var ir = /"image_versions2":\{"candidates":\[\{[^\]]*?"url":"([^"]+)"/g;
    while ((x = ir.exec(html))) { var iu = unescape_(x[1]); if (!seen[iu]) { seen[iu] = 1; items.push({ type: 'image', label: 'Foto ' + (items.length + 1), url: iu, filename: 'threads_' + Date.now() + '_' + items.length + '.jpg' }); } }
  }
  if (!items.length) throw new Error('Threads: media tidak ditemukan');
  return { platform: 'threads', title: '', author: '', thumb: '', items: items };
}

/* ---------- RedNote / Xiaohongshu ---------- */
function dlRednote_(url) {
  var r = fetch_(url, { headers: { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8' } });
  var html = r.text, m = html.match(/window\.__INITIAL_STATE__\s*=\s*([\s\S]*?)<\/script>/);
  var items = [], title = '', author = '', thumb = '';
  if (m) {
    try {
      var st = JSON.parse(m[1].replace(/\bundefined\b/g, 'null'));
      var map = (st.note && st.note.noteDetailMap) || {}, key = Object.keys(map)[0], n = key && map[key].note;
      if (n) {
        title = n.title || n.desc || ''; author = (n.user && n.user.nickname) || '';
        var base = safeName_('rednote_' + (n.noteId || Date.now()));
        if (n.type === 'video' && n.video) {
          var vurl = '';
          try { var s = n.video.media.stream; var arr = (s.h264 || []).concat(s.h265 || [], s.av1 || []); if (arr[0]) vurl = arr[0].masterUrl || (arr[0].backupUrls || [])[0]; } catch (e) {}
          if (!vurl && n.video.consumer && n.video.consumer.originVideoKey) vurl = 'https://sns-video-bd.xhscdn.com/' + n.video.consumer.originVideoKey;
          if (vurl) items.push({ type: 'video', label: 'Video tanpa watermark', url: vurl, filename: base + '.mp4' });
        }
        (n.imageList || []).forEach(function (im, i) {
          var u = im.urlDefault || im.url;
          if (!u) return;
          if (!thumb) thumb = u;
          if (n.type !== 'video') items.push({ type: 'image', label: 'Foto ' + (i + 1), url: u.replace(/^http:/, 'https:'), filename: base + '_' + (i + 1) + '.jpg' });
        });
      }
    } catch (e) { /* lanjut ke cara cadangan */ }
  }
  if (!items.length) {
    var mv = html.match(/"masterUrl":"([^"]+)"/);
    if (mv) items.push({ type: 'video', label: 'Video tanpa watermark', url: unescape_(mv[1]).replace(/\\u002F/g, '/'), filename: 'rednote_' + Date.now() + '.mp4' });
    var re = /"urlDefault":"([^"]+)"/g, x, seen = {};
    while (!mv && (x = re.exec(html))) { var iu = unescape_(x[1]).replace(/\\u002F/g, '/'); if (!seen[iu]) { seen[iu] = 1; items.push({ type: 'image', label: 'Foto ' + (items.length + 1), url: iu, filename: 'rednote_' + Date.now() + '_' + items.length + '.jpg' }); } }
  }
  if (!items.length) throw new Error('RedNote: media tidak ditemukan (pastikan catatan publik, salin link dari tombol Bagikan)');
  title = title || ((html.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
  return { platform: 'rednote', title: title, author: author, thumb: thumb, items: items };
}

/* ---------- Bilibili ---------- */
function dlBilibili_(url) {
  if (/b23\.tv/.test(url)) { var rr = fetch_(url, { follow: false }); url = rr.headers.Location || rr.headers.location || url; }
  var bv = (url.match(/(BV[0-9A-Za-z]{10})/) || [])[1], av = (url.match(/av(\d+)/i) || [])[1];
  if (!bv && !av) throw new Error('Bilibili: link video tidak valid');
  var hdr = { 'User-Agent': UA_DESKTOP, 'Referer': 'https://www.bilibili.com/' };
  var v = json_('https://api.bilibili.com/x/web-interface/view?' + (bv ? 'bvid=' + bv : 'aid=' + av), { headers: hdr });
  if (v.code !== 0) throw new Error('Bilibili: ' + (v.message || 'gagal'));
  var d = v.data;
  var p = json_('https://api.bilibili.com/x/player/playurl?bvid=' + d.bvid + '&cid=' + d.cid + '&qn=64&platform=html5&high_quality=1', { headers: hdr });
  var items = [];
  if (p.code === 0 && p.data && p.data.durl) p.data.durl.forEach(function (x, i) { items.push({ type: 'video', label: 'Video ' + (p.data.quality >= 64 ? '720p' : '480p'), url: x.url, filename: safeName_(d.title) + (i ? '_' + i : '') + '.mp4', size: x.size, headers: { 'Referer': 'https://www.bilibili.com/' } }); });
  if (!items.length) throw new Error('Bilibili: video tidak bisa diambil');
  return { platform: 'bilibili', title: d.title, author: d.owner && d.owner.name, thumb: d.pic, items: items, stats: { views: d.stat && d.stat.view, likes: d.stat && d.stat.like } };
}

/* ---------- Vimeo ---------- */
function dlVimeo_(url) {
  var id = (url.match(/vimeo\.com\/(?:.*\/)?(\d{6,})/) || [])[1];
  if (!id) throw new Error('Vimeo: link tidak valid');
  var j = json_('https://player.vimeo.com/video/' + id + '/config', { headers: { 'User-Agent': UA_DESKTOP, 'Referer': 'https://vimeo.com/' } });
  var prog = (j.request && j.request.files && j.request.files.progressive) || [];
  prog.sort(function (a, b) { return (b.height || 0) - (a.height || 0); });
  var items = prog.map(function (f) { return { type: 'video', label: 'Video ' + (f.quality || f.height + 'p'), url: f.url, filename: 'vimeo_' + id + '_' + (f.height || '') + 'p.mp4' }; });
  if (!items.length) throw new Error('Vimeo: video ini hanya streaming (tidak ada file unduhan)');
  return { platform: 'vimeo', title: j.video && j.video.title, author: j.video && j.video.owner && j.video.owner.name, thumb: j.video && j.video.thumbs && (j.video.thumbs['640'] || j.video.thumbs.base), items: items };
}

/* ---------- Bluesky ---------- */
function dlBluesky_(url) {
  var m = url.match(/bsky\.app\/profile\/([^\/]+)\/post\/([\w]+)/);
  if (!m) throw new Error('Bluesky: link post tidak valid');
  var j = json_('https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?depth=0&uri=' + encodeURIComponent('at://' + m[1] + '/app.bsky.feed.post/' + m[2]));
  var post = j.thread && j.thread.post; if (!post) throw new Error('Bluesky: post tidak ditemukan');
  var items = [], e = post.embed || {}, rec = (post.record && post.record.embed) || {};
  if (e.media) e = e.media; if (rec.media) rec = rec.media;
  (e.images || []).forEach(function (im, i) { items.push({ type: 'image', label: 'Foto ' + (i + 1), url: im.fullsize, filename: 'bsky_' + (i + 1) + '.jpg' }); });
  if (rec.video && rec.video.ref) items.push({ type: 'video', label: 'Video', url: 'https://bsky.social/xrpc/com.atproto.sync.getBlob?did=' + encodeURIComponent(post.author.did) + '&cid=' + rec.video.ref.$link, filename: 'bsky_' + Date.now() + '.mp4' });
  if (!items.length) throw new Error('Bluesky: post ini tidak berisi media');
  return { platform: 'bluesky', title: (post.record && post.record.text) || '', author: (post.author.displayName || '') + ' (@' + post.author.handle + ')', thumb: e.thumbnail || (e.images && e.images[0] && e.images[0].thumb) || '', items: items, stats: { likes: post.likeCount } };
}

/* ---------- Link umum: file langsung atau meta og:video / og:image ---------- */
function dlGeneric_(url) {
  var clean = url.split('?')[0], fname = decodeURIComponent(clean.split('/').pop() || 'file');
  if (/\.(mp4|webm|mov|m4a|mp3|wav|ogg|jpe?g|png|gif|webp)$/i.test(clean)) {
    var ext = clean.split('.').pop().toLowerCase(), t = /mp3|m4a|wav|ogg/.test(ext) ? 'audio' : /jpe?g|png|gif|webp/.test(ext) ? 'image' : 'video';
    return { platform: 'other', title: fname, items: [{ type: t, label: 'File', url: url, filename: fname }] };
  }
  var r = fetch_(url, { headers: { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'en-US,id;q=0.8' } });
  var html = r.text, items = [], seen = {};
  var meta = function (p) {
    var re = new RegExp('<meta[^>]+(?:property|name)=["\']' + p + '["\'][^>]+content=["\']([^"\']+)["\']', 'i');
    var re2 = new RegExp('<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']' + p + '["\']', 'i');
    var x = html.match(re) || html.match(re2); return x ? unescape_(x[1]) : '';
  };
  ['og:video:secure_url', 'og:video:url', 'og:video', 'twitter:player:stream'].forEach(function (k) {
    var u = meta(k);
    if (u && /^https?:/.test(u) && !seen[u] && !/\.(html?|php)(\?|$)/.test(u)) { seen[u] = 1; items.push({ type: 'video', label: 'Video', url: u, filename: 'video_' + Date.now() + '.mp4' }); }
  });
  var img = meta('og:image:secure_url') || meta('og:image') || meta('twitter:image');
  if (img && /^https?:/.test(img)) items.push({ type: 'image', label: 'Gambar', url: img, filename: 'gambar_' + Date.now() + '.jpg' });
  if (!items.length) throw new Error('Tidak ada video/gambar yang bisa diambil dari halaman ini');
  return { platform: 'other', title: meta('og:title') || ((html.match(/<title>([^<]*)<\/title>/) || [])[1] || ''), author: meta('og:site_name'), thumb: img, items: items };
}

/* ---------- cobalt (instance milik sendiri, opsional) ---------- */
function dlCobalt_(url, mode) {
  var inst = cobaltInstances_();
  if (!inst.length) return null;
  var errs = [];
  for (var i = 0; i < inst.length; i++) {
    try {
      var headers = { 'Accept': 'application/json', 'User-Agent': 'tveis/1.0' };
      if (inst[i].key) headers['Authorization'] = 'Api-Key ' + inst[i].key;
      var body = { url: url, videoQuality: '1080', audioFormat: 'mp3', downloadMode: mode === 'audio' ? 'audio' : 'auto', filenameStyle: 'basic' };
      var j = json_(inst[i].url + '/', { method: 'post', headers: headers, payload: JSON.stringify(body) });
      if (j.status === 'error') throw new Error((j.error && j.error.code) || 'error');
      var items = [];
      if (j.status === 'redirect' || j.status === 'tunnel') {
        items.push({ type: mode === 'audio' ? 'audio' : 'video', label: mode === 'audio' ? 'Audio' : 'Unduh', url: j.url, filename: j.filename || ('tveis_' + Date.now()) });
      } else if (j.status === 'picker') {
        (j.picker || []).forEach(function (p, k) { items.push({ type: p.type === 'photo' ? 'image' : (p.type || 'video'), label: (p.type === 'photo' ? 'Foto ' : 'Media ') + (k + 1), url: p.url, filename: 'tveis_' + Date.now() + '_' + k + (p.type === 'photo' ? '.jpg' : '.mp4') }); });
        if (j.audio) items.push({ type: 'audio', label: 'Audio', url: j.audio, filename: j.audioFilename || 'audio.mp3' });
      } else if (j.status === 'local-processing') {
        (j.tunnel || []).forEach(function (t, k) { items.push({ type: k === 0 ? 'video' : 'audio', label: k === 0 ? 'Video (tanpa suara)' : 'Audio', url: t, filename: (j.output && j.output.filename || 'tveis') + '_' + k }); });
      }
      if (items.length) return { platform: detect_(url), title: (j.filename || ''), author: '', thumb: '', items: items };
    } catch (e) { errs.push(inst[i].url.split('/')[2] + ': ' + e.message); }
  }
  throw new Error('cobalt: ' + errs.join(', '));
}

/* ============================================================
 * STALK (profil publik, tanpa login)
 * Hasil: { platform, username, name, avatar, bio, verified, private,
 *          stats:[{label,value}], link, extra:[{label,value}], posts:[{thumb,url,caption}] }
 * ============================================================ */
function stalk_(platform, username) {
  var u = cleanUser_(username);
  switch (String(platform || '').toLowerCase()) {
    case 'instagram': return stalkInstagram_(u);
    case 'tiktok': return stalkTiktok_(u);
    case 'twitter': case 'x': return stalkTwitter_(u);
    case 'youtube': return stalkYoutube_(u);
    case 'github': return stalkGithub_(u);
    case 'reddit': return stalkReddit_(u);
    default: throw new Error('Platform belum didukung');
  }
}

function stalkInstagram_(u) {
  try { return stalkInstagramEmbed_(u); } catch (e) { /* lanjut ke cara lain */ }
  var hosts = ['https://i.instagram.com', 'https://www.instagram.com'];
  var j = null, lastCode = 0;
  for (var i = 0; i < hosts.length && !j; i++) {
    var r = fetch_(hosts[i] + '/api/v1/users/web_profile_info/?username=' + encodeURIComponent(u), {
      headers: { 'User-Agent': 'Instagram 309.0.0.40.113 Android (34/14; 420dpi; 1080x2400; Google; Pixel 8; shiba; shiba; en_US; 541635890)', 'x-ig-app-id': IG_APP_ID, 'Accept': '*/*' }
    });
    lastCode = r.code;
    if (r.code === 200) { try { j = JSON.parse(r.text); } catch (e) {} }
  }
  if (!j || !j.data || !j.data.user) {
    if (lastCode === 404) throw new Error('Akun Instagram tidak ditemukan');
    return stalkInstagramHtml_(u, lastCode);
  }
  var d = j.data.user;
  var posts = ((d.edge_owner_to_timeline_media && d.edge_owner_to_timeline_media.edges) || []).slice(0, 12).map(function (e) {
    var n = e.node;
    return { thumb: n.thumbnail_src || n.display_url, url: 'https://www.instagram.com/p/' + n.shortcode + '/', video: n.is_video,
             caption: (n.edge_media_to_caption && n.edge_media_to_caption.edges[0] && n.edge_media_to_caption.edges[0].node.text || '').slice(0, 140),
             likes: n.edge_liked_by ? n.edge_liked_by.count : (n.edge_media_preview_like ? n.edge_media_preview_like.count : null) };
  });
  var avatar = d.profile_pic_url_hd || d.profile_pic_url;
  try { avatar = imgProxy_(avatar); } catch (e) {}
  return {
    platform: 'instagram', username: d.username, name: d.full_name, avatar: avatar, bio: d.biography,
    verified: d.is_verified, private: d.is_private, link: 'https://instagram.com/' + d.username,
    stats: [{ label: 'Postingan', value: d.edge_owner_to_timeline_media.count }, { label: 'Pengikut', value: d.edge_followed_by.count }, { label: 'Mengikuti', value: d.edge_follow.count }],
    extra: [{ label: 'Kategori', value: d.category_name || '-' }, { label: 'Akun bisnis', value: d.is_business_account ? 'Ya' : 'Tidak' }, { label: 'Link di bio', value: d.external_url || '-' }, { label: 'ID', value: d.id }],
    posts: posts, proxyImages: true
  };
}

/* Halaman embed profil publik: berisi nama, verifikasi, pengikut, jumlah post, foto terbaru. */
function stalkInstagramEmbed_(u) {
  var r = fetch_('https://www.instagram.com/' + encodeURIComponent(u) + '/embed/', { headers: { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'en-US' } });
  if (r.code === 404) throw new Error('Akun Instagram tidak ditemukan');
  var f = r.text;
  for (var k = 0; k < 3; k++) f = f.replace(/\\\\/g, '\\').replace(/\\\//g, '/').replace(/\\"/g, '"');
  var pick = function (re) { var m = f.match(re); return m ? m[1] : null; };
  var followers = pick(/"followers_count":(\d+)/) || pick(/"edge_followed_by":\{"count":(\d+)/);
  if (!followers) throw new Error('embed kosong');
  var posts = [], seen = {}, re = /"shortcode":"([\w-]+)","is_video":(true|false)[\s\S]{0,400}?"display_url":"([^"]+)"/g, x;
  while ((x = re.exec(f)) && posts.length < 12) {
    if (seen[x[1]]) continue; seen[x[1]] = 1;
    posts.push({ thumb: unescape_(x[3]), url: 'https://www.instagram.com/p/' + x[1] + '/', video: x[2] === 'true', caption: '' });
  }
  var avatar = unescape_(pick(/"profile_pic_url":"([^"]+)"/) || '');
  try { if (avatar) avatar = imgProxy_(avatar); } catch (e) {}
  var name = pick(/"full_name":"([^"]*)"/) || u;
  try { name = JSON.parse('"' + name + '"'); } catch (e) {}
  return {
    platform: 'instagram', username: pick(/"username":"([\w.]+)"/) || u, name: name, avatar: avatar, bio: '',
    verified: /"is_verified":true/.test(f), private: /"is_private":true/.test(f), link: 'https://instagram.com/' + u,
    stats: [{ label: 'Postingan', value: pick(/"posts_count":(\d+)/) || pick(/"edge_owner_to_timeline_media":\{"count":(\d+)/) || '-' }, { label: 'Pengikut', value: followers }],
    extra: [{ label: 'Sumber', value: 'Halaman embed publik Instagram' }], posts: posts, proxyImages: true
  };
}

function stalkInstagramHtml_(u, code) {
  var r = fetch_('https://www.instagram.com/' + encodeURIComponent(u) + '/', { headers: { 'User-Agent': 'facebookexternalhit/1.1', 'Accept-Language': 'en-US' } });
  var html = r.text;
  var desc = (html.match(/<meta (?:property|name)="(?:og:)?description" content="([^"]*)"/) || [])[1] || '';
  var title = (html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || '';
  var img = unescape_((html.match(/<meta property="og:image" content="([^"]*)"/) || [])[1] || '');
  if (!desc) throw new Error('Instagram sedang membatasi server (kode ' + code + '). Coba lagi beberapa menit lagi.');
  desc = desc.replace(/&#064;/g, '@').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
  var m = desc.match(/([\d.,]+[KMBkmb]?)\s+Followers,\s+([\d.,]+[KMBkmb]?)\s+Following,\s+([\d.,]+[KMBkmb]?)\s+Posts/i);
  var avatar = img; try { avatar = imgProxy_(img); } catch (e) {}
  return {
    platform: 'instagram', username: u, name: title.replace(/\s*\(@.*$/, '').replace(/&#064;/g, '@'), avatar: avatar,
    bio: desc.replace(/^.*? - /, '').replace(/^See Instagram photos and videos from .*$/, ''), verified: false, private: null,
    link: 'https://instagram.com/' + u,
    stats: m ? [{ label: 'Postingan', value: m[3] }, { label: 'Pengikut', value: m[1] }, { label: 'Mengikuti', value: m[2] }] : [],
    extra: [{ label: 'Catatan', value: 'Data ringkas (Instagram membatasi detail lengkap saat ini)' }], posts: []
  };
}

function stalkTiktok_(u) {
  var j = tikwm_('user/info', { unique_id: u });
  if (j.code !== 0 || !j.data) throw new Error('TikTok: ' + (j.msg || 'akun tidak ditemukan'));
  var us = j.data.user, st = j.data.stats;
  var posts = [];
  try {
    var p = tikwm_('user/posts', { unique_id: u, count: '12', cursor: '0' });
    if (p.code === 0 && p.data && p.data.videos) posts = p.data.videos.map(function (v) {
      var c = v.cover || ''; if (c && !/^https?:/.test(c)) c = 'https://www.tikwm.com' + c;
      return { thumb: c, url: 'https://www.tiktok.com/@' + us.uniqueId + '/video/' + v.video_id, video: true, caption: (v.title || '').slice(0, 140), likes: v.digg_count, views: v.play_count };
    });
  } catch (e) {}
  return {
    platform: 'tiktok', username: us.uniqueId, name: us.nickname, avatar: us.avatarLarger || us.avatarMedium, bio: us.signature,
    verified: us.verified, private: us.privateAccount, link: 'https://www.tiktok.com/@' + us.uniqueId,
    stats: [{ label: 'Pengikut', value: st.followerCount }, { label: 'Mengikuti', value: st.followingCount }, { label: 'Suka', value: st.heartCount || st.heart }, { label: 'Video', value: st.videoCount }],
    extra: [{ label: 'ID', value: us.id }, { label: 'Region', value: us.region || '-' }, { label: 'Link bio', value: (us.bioLink && us.bioLink.link) || '-' }],
    posts: posts
  };
}

function stalkTwitter_(u) {
  var j = json_('https://api.fxtwitter.com/' + encodeURIComponent(u));
  if (!j.user) throw new Error('X: akun tidak ditemukan');
  var d = j.user;
  return {
    platform: 'twitter', username: d.screen_name, name: d.name, avatar: (d.avatar_url || '').replace('_normal', '_400x400'), banner: d.banner_url,
    bio: d.description, verified: !!(d.verification && d.verification.verified), private: d.protected, link: 'https://x.com/' + d.screen_name,
    stats: [{ label: 'Post', value: d.tweets }, { label: 'Pengikut', value: d.followers }, { label: 'Mengikuti', value: d.following }, { label: 'Suka', value: d.likes }],
    extra: [{ label: 'Bergabung', value: d.joined || '-' }, { label: 'Lokasi', value: d.location || '-' }, { label: 'Website', value: (d.website && d.website.url) || '-' }],
    posts: []
  };
}

function stalkYoutube_(u) {
  var path = /^UC[\w-]{20,}$/.test(u) ? 'channel/' + u : '@' + u;
  var r = fetch_('https://www.youtube.com/' + path + '?hl=en&gl=US', { headers: { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'en-US,en;q=0.9', 'Cookie': 'CONSENT=YES+1; SOCS=CAI' } });
  if (r.code === 404) throw new Error('Channel YouTube tidak ditemukan');
  var html = r.text;
  var meta = function (p) { var m = html.match(new RegExp('<meta (?:property|name)="' + p + '" content="([^"]*)"')); return m ? m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"') : ''; };
  var subs = (html.match(/"([\d.,]+[KMB]?) subscribers"/) || [])[1] || '';
  var vids = (html.match(/"([\d.,]+[KMB]?) videos?"/) || [])[1] || '';
  var cid = (html.match(/"channelId":"(UC[\w-]+)"/) || html.match(/"externalId":"(UC[\w-]+)"/) || [])[1] || '';
  var handle = (html.match(/"canonicalBaseUrl":"\/(@[^"]+)"/) || [])[1] || ('@' + u);
  var posts = [], seen = {}, re = /"videoId":"([\w-]{11})"[\s\S]{0,600}?"text":"([^"]{1,140})"/g, x;
  while ((x = re.exec(html)) && posts.length < 12) {
    if (seen[x[1]]) continue; seen[x[1]] = 1;
    posts.push({ thumb: 'https://i.ytimg.com/vi/' + x[1] + '/mqdefault.jpg', url: 'https://youtu.be/' + x[1], video: true, caption: x[2] });
  }
  if (!meta('og:title')) throw new Error('Channel YouTube tidak ditemukan');
  return {
    platform: 'youtube', username: handle.replace(/^@/, ''), name: meta('og:title'), avatar: meta('og:image'), bio: meta('og:description'),
    verified: /BADGE_STYLE_TYPE_VERIFIED|CHECK_CIRCLE_THICK/.test(html), private: false, link: 'https://www.youtube.com/' + handle,
    stats: [{ label: 'Subscriber', value: subs || '-' }, { label: 'Video', value: vids || '-' }],
    extra: [{ label: 'Channel ID', value: cid || '-' }], posts: posts
  };
}

function stalkGithub_(u) {
  var j = json_('https://api.github.com/users/' + encodeURIComponent(u), { headers: { 'User-Agent': 'tveis', 'Accept': 'application/vnd.github+json' } });
  if (!j.login) throw new Error('GitHub: ' + (j.message || 'tidak ditemukan'));
  var repos = [];
  try {
    repos = json_('https://api.github.com/users/' + encodeURIComponent(u) + '/repos?sort=updated&per_page=8', { headers: { 'User-Agent': 'tveis' } })
      .map(function (r) { return { thumb: '', url: r.html_url, caption: r.name + (r.description ? ' — ' + r.description : '') + ' ★' + r.stargazers_count }; });
  } catch (e) {}
  return {
    platform: 'github', username: j.login, name: j.name || j.login, avatar: j.avatar_url, bio: j.bio, verified: false, private: false, link: j.html_url,
    stats: [{ label: 'Repo', value: j.public_repos }, { label: 'Pengikut', value: j.followers }, { label: 'Mengikuti', value: j.following }, { label: 'Gist', value: j.public_gists }],
    extra: [{ label: 'Lokasi', value: j.location || '-' }, { label: 'Perusahaan', value: j.company || '-' }, { label: 'Blog', value: j.blog || '-' }, { label: 'Dibuat', value: (j.created_at || '').slice(0, 10) }],
    posts: repos
  };
}

function stalkReddit_(u) {
  var j = json_('https://www.reddit.com/user/' + encodeURIComponent(u) + '/about.json?raw_json=1', { headers: { 'User-Agent': 'tveis/1.0 (by u/tveis)' } });
  if (!j.data) throw new Error('Reddit: akun tidak ditemukan');
  var d = j.data;
  return {
    platform: 'reddit', username: d.name, name: (d.subreddit && d.subreddit.title) || d.name, avatar: (d.snoovatar_img || d.icon_img || '').replace(/\?.*$/, ''),
    bio: d.subreddit && d.subreddit.public_description, verified: d.verified, private: false, link: 'https://reddit.com/user/' + d.name,
    stats: [{ label: 'Karma post', value: d.link_karma }, { label: 'Karma komentar', value: d.comment_karma }, { label: 'Total karma', value: d.total_karma }],
    extra: [{ label: 'Dibuat', value: new Date(d.created_utc * 1000).toISOString().slice(0, 10) }, { label: 'Premium', value: d.is_gold ? 'Ya' : 'Tidak' }],
    posts: []
  };
}


/* ============================================================
 * ALAT KEAMANAN (dipanggil lewat server supaya tidak kena CORS)
 * ============================================================ */
function rateLimit_(key, max, sec) {
  var c = CacheService.getScriptCache(), n = Number(c.get('rl_' + key) || 0);
  if (n >= max) throw new Error('Terlalu sering. Coba lagi sebentar.');
  c.put('rl_' + key, String(n + 1), sec);
}

/* Cek email di data bocor (XposedOrNot, gratis) */
function breach_(email) {
  email = cleanEmail_(email);
  rateLimit_('br', 60, 60);
  var cache = CacheService.getScriptCache(), ck = 'brc_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, email));
  var hit = cache.get(ck); if (hit) return JSON.parse(hit);
  var r = fetch_('https://api.xposedornot.com/v1/breach-analytics?email=' + encodeURIComponent(email), { headers: { 'User-Agent': 'tveis/2.5', 'Accept': 'application/json' } });
  var out = { email: maskEmail_(email), found: false, breaches: [] };
  if (r.code === 200) {
    var j = {}; try { j = JSON.parse(r.text); } catch (e) {}
    var det = (j.ExposedBreaches && j.ExposedBreaches.breaches_details) || [];
    out.breaches = det.map(function (b) { return { name: b.breach, date: b.xposed_date, data: String(b.xposed_data || '').split(';').filter(String), domain: b.domain, industry: b.industry, records: b.xposed_records, password: b.password_risk, desc: String(b.details || '').slice(0, 300) }; });
    out.found = out.breaches.length > 0;
    var risk = j.BreachMetrics && j.BreachMetrics.risk && j.BreachMetrics.risk[0];
    if (risk) out.risk = { label: risk.risk_label, score: risk.risk_score };
  } else if (r.code !== 404) {
    var s = fetch_('https://api.xposedornot.com/v1/check-email/' + encodeURIComponent(email), { headers: { 'User-Agent': 'tveis/2.5' } });
    if (s.code === 200) { try { var k = JSON.parse(s.text); out.breaches = ((k.breaches && k.breaches[0]) || []).map(function (n) { return { name: n, data: [] }; }); out.found = out.breaches.length > 0; } catch (e) {} }
    else if (s.code !== 404) throw new Error('Layanan cek kebocoran sedang sibuk. Coba lagi nanti.');
  }
  out.breaches.forEach(function (b) { b.desc = String(b.desc || '').slice(0, 160); });
  var js = JSON.stringify(out);
  if (js.length < 90000) { try { cache.put(ck, js, 3600); } catch (e) {} }
  return out;
}

/* Lacak ke mana sebuah link mengarah + info domain */
function trace_(url) {
  url = String(url || '').trim();
  if (!/^https?:\/\//i.test(url)) url = 'http://' + url;
  rateLimit_('tr', 60, 60);
  var hops = [], cur = url, title = '', finalCode = 0;
  for (var i = 0; i < 10; i++) {
    var host = (cur.split('/')[2] || '').toLowerCase();
    if (!host || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host)) throw new Error('Alamat tidak diizinkan');
    var r;
    try { r = UrlFetchApp.fetch(cur, { muteHttpExceptions: true, followRedirects: false, headers: { 'User-Agent': UA_MOBILE } }); }
    catch (e) { hops.push({ url: cur, code: 0, note: 'Tidak bisa dibuka' }); break; }
    var code = r.getResponseCode(), h = r.getAllHeaders(), loc = h.Location || h.location;
    hops.push({ url: cur, code: code });
    finalCode = code;
    if (code >= 300 && code < 400 && loc) { cur = /^https?:/i.test(loc) ? loc : (loc.charAt(0) === '/' ? cur.split('/').slice(0, 3).join('/') + loc : cur.replace(/[^\/]*$/, '') + loc); continue; }
    var body = '';
    try { body = r.getContentText().slice(0, 200000); } catch (e) {}
    title = ((body.match(/<title[^>]*>([^<]{0,200})/i) || [])[1] || '').trim();
    var meta = body.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"'>]+)/i) || body.match(/(?:window\.)?location(?:\.href)?\s*=\s*["'](https?:\/\/[^"']+)["']/i);
    if (meta && i < 9) { cur = meta[1].trim(); hops[hops.length - 1].note = 'Pengalihan via halaman'; continue; }
    var ctype = String(h['Content-Type'] || h['content-type'] || '');
    if (/android\.package-archive/i.test(ctype) || /\.apk(\?|$)/i.test(cur)) hops[hops.length - 1].note = 'FILE APK';
    break;
  }
  var finalHost = (cur.split('/')[2] || '').toLowerCase().replace(/:\d+$/, '');
  var domain = finalHost.split('.').slice(-2).join('.');
  if (/\.(co|ac|go|or|my|web|sch|net|biz)\.id$/.test(finalHost) || /\.(co|com|org|net)\.[a-z]{2}$/.test(finalHost)) domain = finalHost.split('.').slice(-3).join('.');
  var age = null;
  try {
    var rd = UrlFetchApp.fetch('https://rdap.org/domain/' + domain, { muteHttpExceptions: true, followRedirects: true, headers: { 'Accept': 'application/rdap+json' } });
    if (rd.getResponseCode() === 200) {
      var j = JSON.parse(rd.getContentText()), ev = (j.events || []).filter(function (e) { return e.eventAction === 'registration'; })[0];
      if (ev) age = { registered: ev.eventDate, days: Math.floor((Date.now() - Date.parse(ev.eventDate)) / 864e5) };
      var reg = (j.entities || []).filter(function (e) { return (e.roles || []).indexOf('registrar') >= 0; })[0];
      if (reg && reg.vcardArray) { var fn = (reg.vcardArray[1] || []).filter(function (x) { return x[0] === 'fn'; })[0]; if (fn) (age = age || {}).registrar = fn[3]; }
    }
  } catch (e) {}
  return { start: url, final: cur, hops: hops, title: title, code: finalCode, domain: domain, host: finalHost, age: age };
}

/* Pemendek link (is.gd) */
function shorten_(url) {
  url = String(url || '').trim();
  if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(url)) throw new Error('Link tidak valid');
  rateLimit_('sh', 30, 60);
  var u = encodeURIComponent(url), tries = [
    function () { var r = fetch_('https://tinyurl.com/api-create.php?url=' + u); return r.code === 200 && /^https?:\/\/tinyurl\.com\//.test(r.text.trim()) ? r.text.trim() : ''; },
    function () { var r = fetch_('https://is.gd/create.php?format=json&url=' + u); var j = JSON.parse(r.text); return j.shorturl || ''; },
    function () { var r = fetch_('https://da.gd/s?url=' + u); return r.code === 200 && /^https?:\/\/da\.gd\//.test(r.text.trim()) ? r.text.trim() : ''; }
  ];
  for (var i = 0; i < tries.length; i++) { try { var s = tries[i](); if (s) return { short: s }; } catch (e) {} }
  throw new Error('Gagal memendekkan link, coba lagi nanti');
}

/* ============================================================
 * Proxy gambar -> data URI (maks ~3 MB)
 * ============================================================ */
function imgProxy_(url) {
  if (!url || !/^https?:\/\//.test(url)) throw new Error('URL gambar tidak valid');
  var host = url.split('/')[2] || '';
  if (!/(cdninstagram\.com|fbcdn\.net|tiktokcdn|tikwm\.com|pinimg\.com|twimg\.com|ytimg\.com|ggpht\.com|redd\.it|redditmedia\.com|githubusercontent\.com|xhscdn\.com|hdslb\.com|vimeocdn\.com|bsky\.app)$/.test(host.replace(/:\d+$/, '')))
    throw new Error('Host gambar tidak diizinkan');
  var cache = CacheService.getScriptCache();
  var key = 'img_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, url));
  var c = cache.get(key); if (c) return c;
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'User-Agent': UA_MOBILE, 'Referer': 'https://www.instagram.com/' } });
  if (res.getResponseCode() !== 200) throw new Error('Gambar gagal (' + res.getResponseCode() + ')');
  var blob = res.getBlob();
  var bytes = blob.getBytes();
  if (bytes.length > 3 * 1024 * 1024) throw new Error('Gambar terlalu besar');
  var data = 'data:' + (blob.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(bytes);
  if (data.length < 95000) { try { cache.put(key, data, 21600); } catch (e) {} }
  return data;
}

/* Jalankan sekali dari editor untuk memberi izin UrlFetch. */
function tesIzin() {
  Logger.log(JSON.stringify(stalk_('github', 'affanndi')).slice(0, 300));
  Logger.log('Email dikirim dari akun: ' + Session.getEffectiveUser().getEmail() + ' · notifikasi admin ke: ' + OWNER_EMAIL + ' · sisa kuota email hari ini: ' + MailApp.getRemainingDailyQuota());
}
