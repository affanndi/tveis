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
 *   ?action=me&token=...  |  ?action=logout&token=...
 *   'stalk' wajib token (fitur khusus member)
 *
 * Opsional (Project Settings → Script properties):
 *   COBALT_INSTANCES = https://cobalt.domainmu.com|APIKEY, https://lain.com
 *   (instance cobalt milikmu sendiri untuk YouTube, SoundCloud, Vimeo, Twitch, dll)
 */

var VERSION = '1.2.0';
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
      case 'download': out = { ok: true, data: download_(p.url, p.mode || 'video') }; break;
      case 'stalk': requireUser_(p.token); out = { ok: true, data: stalk_(p.platform, p.username) }; break;
      case 'img': out = { ok: true, data: imgProxy_(p.url) }; break;
      case 'register': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: register_(p.username, p.password, p.name) }; break;
      case 'login': if (!isPost) throw new Error('Gunakan POST'); out = { ok: true, data: login_(p.username, p.password) }; break;
      case 'me': out = { ok: true, data: publicUser_(requireUser_(p.token)) }; break;
      case 'logout': logout_(p.token); out = { ok: true, data: true }; break;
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

function publicUser_(user) {
  return { username: user.username, name: user.name || user.username, created: user.created, role: user.role || 'member' };
}

function newToken_(username) {
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  props_().setProperty('tok_' + token, JSON.stringify({ u: username, exp: Date.now() + TOKEN_DAYS * 864e5 }));
  return token;
}

function register_(username, password, name) {
  var u = cleanUsername_(username);
  password = String(password || '');
  if (password.length < 6) throw new Error('Password minimal 6 karakter');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (props_().getProperty('user_' + u)) throw new Error('Username sudah dipakai');
    var salt = Utilities.getUuid();
    var user = { username: u, name: String(name || u).slice(0, 40), salt: salt, hash: hash_(password, salt), created: new Date().toISOString() };
    props_().setProperty('user_' + u, JSON.stringify(user));
    return { token: newToken_(u), user: publicUser_(user) };
  } finally { lock.releaseLock(); }
}

function login_(username, password) {
  var u = cleanUsername_(username);
  var cache = CacheService.getScriptCache();
  var tries = Number(cache.get('try_' + u) || 0);
  if (tries >= 5) throw new Error('Terlalu banyak percobaan. Coba lagi 10 menit lagi.');
  var raw = props_().getProperty('user_' + u);
  var user = raw ? JSON.parse(raw) : null;
  if (!user || hash_(String(password || ''), user.salt) !== user.hash) {
    cache.put('try_' + u, String(tries + 1), 600);
    throw new Error('Username atau password salah');
  }
  cache.remove('try_' + u);
  return { token: newToken_(u), user: publicUser_(user) };
}

function requireUser_(token) {
  if (!token) throw new Error('LOGIN_REQUIRED: Fitur ini khusus member. Silakan masuk dulu.');
  var raw = props_().getProperty('tok_' + token);
  var t = raw ? JSON.parse(raw) : null;
  if (!t || t.exp < Date.now()) {
    if (raw) props_().deleteProperty('tok_' + token);
    throw new Error('LOGIN_REQUIRED: Sesi berakhir. Silakan masuk lagi.');
  }
  var user = props_().getProperty('user_' + t.u);
  if (!user) throw new Error('LOGIN_REQUIRED: Akun tidak ditemukan.');
  return JSON.parse(user);
}

function logout_(token) {
  if (token) props_().deleteProperty('tok_' + token);
}

/* Jalankan manual dari editor sesekali untuk membersihkan token kedaluwarsa. */
function bersihkanToken() {
  var all = props_().getProperties(), now = Date.now(), n = 0;
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('tok_') !== 0) return;
    try { if (JSON.parse(all[k]).exp < now) { props_().deleteProperty(k); n++; } } catch (e) {}
  });
  Logger.log('Token dihapus: ' + n);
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
    ['spotify', /spotify\.com/]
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
  tries.push(dlCobalt_);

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

/* ---------- cobalt (instance milik sendiri, opsional) ---------- */
function dlCobalt_(url, mode) {
  var inst = cobaltInstances_();
  if (!inst.length) throw new Error('Belum ada instance cobalt');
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
 * Proxy gambar -> data URI (maks ~3 MB)
 * ============================================================ */
function imgProxy_(url) {
  if (!url || !/^https?:\/\//.test(url)) throw new Error('URL gambar tidak valid');
  var host = url.split('/')[2] || '';
  if (!/(cdninstagram\.com|fbcdn\.net|tiktokcdn|tikwm\.com|pinimg\.com|twimg\.com|ytimg\.com|ggpht\.com|redd\.it|redditmedia\.com|githubusercontent\.com)$/.test(host.replace(/:\d+$/, '')))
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
}
