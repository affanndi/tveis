/* =========================================================
 * TVEIS — inti aplikasi
 * ========================================================= */
'use strict';

const REPO = 'affanndi/tveis';
const CONFIG_REMOTE = `https://raw.githubusercontent.com/${REPO}/main/config.json`;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('tveis.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tveis.' + k, JSON.stringify(v)); } catch {} }
};
const fmtNum = (n) => {
  if (n == null || n === '') return '-';
  if (typeof n === 'string' && !/^\d+$/.test(n)) return n;
  n = Number(n);
  if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace('.', ',') + ' M';
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' jt';
  if (n >= 1e4) return (n / 1e3).toFixed(0) + ' rb';
  return n.toLocaleString('id-ID');
};
const fmtSize = (b) => {
  if (!b && b !== 0) return '';
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(0) + ' KB';
  return (b / 1048576).toFixed(b < 10485760 ? 2 : 1) + ' MB';
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* akses fitur yang diatur admin: free | member | pro */
const accessOf = (id, def) => ((store.get('info', null) || {}).access || {})[id] || def || 'free';

/* ---------- jembatan Android ---------- */
const Native = window.TveisNative || null;
const IS_APP = !!Native;
const _cbs = {};
let _cbN = 0;
window.__tveisCb = (id, ok, payload) => {
  const c = _cbs[id]; delete _cbs[id];
  if (c) ok ? c.res(payload) : c.rej(new Error(payload));
};
function nativeCall(method, ...args) {
  return new Promise((res, rej) => {
    const id = 'c' + (++_cbN);
    _cbs[id] = { res, rej };
    try { Native[method](id, ...args); } catch (e) { delete _cbs[id]; rej(e); }
  });
}

/* ---------- HTTP: native (tanpa CORS) di APK, fetch di web ---------- */
async function http(url, opt = {}) {
  const method = (opt.method || 'GET').toUpperCase();
  if (IS_APP && Native.http) {
    const raw = await nativeCall('http', url, method, JSON.stringify(opt.headers || {}), opt.body || '');
    const r = JSON.parse(raw);
    return { code: r.code, text: r.text, url: r.url };
  }
  let res;
  try { res = await fetch(url, { method, headers: opt.headers, body: method === 'GET' ? undefined : opt.body }); }
  catch { throw new Error(`Tidak bisa terhubung ke ${new URL(url).host} (cek internet, atau layanan menolak akses dari browser).`); }
  return { code: res.status, text: await res.text(), url: res.url };
}
async function httpJson(url, opt) {
  const r = await http(url, opt);
  try { return JSON.parse(r.text); } catch { throw new Error(`Respon tidak valid (${r.code}) dari ${new URL(url).host}`); }
}

/* ---------- konfigurasi ---------- */
let CONFIG = { backendUrl: '', cobaltInstances: [], playerClients: [] };
async function loadConfig() {
  const cached = store.get('config', null);
  if (cached) CONFIG = { ...CONFIG, ...cached };
  for (const u of [CONFIG_REMOTE + '?t=' + Math.floor(Date.now() / 6e5), 'config.json']) {
    try {
      const r = await fetch(u, { cache: 'no-store' });
      if (r.ok) { const j = await r.json(); CONFIG = { ...CONFIG, ...j }; store.set('config', j); break; }
    } catch {}
  }
}
const backendUrl = () => (store.get('backend', '') || CONFIG.backendUrl || '').trim(); // URL diatur di config.json (repo)

function parseApi(r) {
  let j;
  try { j = JSON.parse(r.text); } catch { throw new Error('Server Tveis tidak merespon dengan benar. Coba lagi sebentar.'); }
  if (!j.ok) {
    if (j.auth && typeof Auth !== 'undefined') Auth.expired();
    throw new Error(String(j.error || 'Gagal').replace(/^LOGIN_REQUIRED:\s*/, ''));
  }
  return j.data;
}

async function api(action, params = {}) {
  const base = backendUrl();
  if (!base) throw new Error('NO_BACKEND');
  const p = { action, ...params };
  const tok = store.get('auth', null)?.token;
  if (tok && !p.token) p.token = tok;
  const q = new URLSearchParams(p).toString();
  return parseApi(await http(base + (base.includes('?') ? '&' : '?') + q));
}

/* POST (untuk login/daftar): body JSON sebagai text/plain supaya tanpa preflight CORS */
async function apiPost(action, body = {}) {
  const base = backendUrl();
  if (!base) throw new Error('Server Tveis sedang tidak tersedia. Coba lagi sebentar.');
  return parseApi(await http(base, { method: 'POST', body: JSON.stringify({ action, ...body }), headers: { 'Content-Type': 'text/plain;charset=utf-8' } }));
}

/* ---------- UI dasar ---------- */
function hydrateIcons(root = document) {
  $$('[data-i]', root).forEach((el) => { if (!el.dataset.done) { el.innerHTML = I[el.dataset.i] || ''; el.dataset.done = 1; el.style.display = 'inline-flex'; } });
}
let _toastT;
function toast(msg, ms = 2400) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(_toastT); _toastT = setTimeout(() => t.classList.remove('on'), ms);
}
function busy(btn, on, label) {
  if (on) { btn.dataset.html = btn.innerHTML; btn.innerHTML = `<div class="spin"></div>${label || 'Memproses…'}`; btn.disabled = true; }
  else { btn.innerHTML = btn.dataset.html || btn.innerHTML; btn.disabled = false; }
}
function openSheet(html, onClose) {
  $('#sheetBody').innerHTML = html; hydrateIcons($('#sheetBody'));
  const was = $('#sheet').classList.contains('on');
  if (was && openSheet._close) try { openSheet._close(); } catch {}
  $('#sheet').classList.add('on'); $('#sheetBg').classList.add('on');
  $('#sheet').scrollTop = 0;
  openSheet._close = onClose;
  if (!was) history.pushState({ sheet: 1 }, '');
}
function closeSheet(fromPop) {
  if (!$('#sheet').classList.contains('on')) return;
  $('#sheet').classList.remove('on'); $('#sheetBg').classList.remove('on');
  if (openSheet._close) try { openSheet._close(); } catch {}
  openSheet._close = null;
  setTimeout(() => { if (!$('#sheet').classList.contains('on')) $('#sheetBody').innerHTML = ''; }, 300);
  if (!fromPop && history.state && history.state.sheet) history.back();
}
window.addEventListener('popstate', () => closeSheet(true));
$('#sheetBg').addEventListener('click', () => closeSheet());

let _logoN = 0;
function logoSvg(cls = '') {
  const g = 'tlg' + (++_logoN);
  return `<svg class="${cls}" viewBox="0 0 512 512" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7B4DFF"/><stop offset=".5" stop-color="#3478FF"/><stop offset="1" stop-color="#14D3C0"/></linearGradient><radialGradient id="${g}h" cx=".3" cy=".12" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="512" height="512" rx="124" fill="url(#${g})"/><rect width="512" height="512" rx="124" fill="url(#${g}h)"/><g transform="translate(-20 0)"><path d="M236 116v210q0 70 70 70h40M156 204h170" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="50"/><path d="M388 112l13 33 33 13-33 13-13 33-13-33-33-13 33-13z" fill="#fff"/></g></svg>`;
}
$$('[data-logo]').forEach((el) => (el.innerHTML = logoSvg()));

function showView(id) {
  if (id === 'v-admin' && !(Auth.user && Auth.user.admin)) id = 'v-acct';
  $$('.view').forEach((v) => v.classList.toggle('on', v.id === id));
  $$('.nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === id));
  const v = $('#' + id); if (v) $('#topTitle').textContent = v.dataset.title || '';
  window.scrollTo({ top: 0 });
  store.set('view', id);
  document.dispatchEvent(new CustomEvent('tveis:view', { detail: id }));
}
$$('.nav button').forEach((b) => b.addEventListener('click', () => showView(b.dataset.v)));

function segment(el, onChange) {
  $$('button', el).forEach((b) => b.addEventListener('click', () => {
    $$('button', el).forEach((x) => x.classList.toggle('on', x === b));
    onChange && onChange(b.dataset.v);
  }));
  return () => ($('button.on', el) || {}).dataset?.v;
}

/* ---------- tema ---------- */
function applyTheme(t) {
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('light', !dark);
  $('meta[name=theme-color]').content = dark ? '#07070d' : '#eef0f8';
  $('#themeBtn').innerHTML = dark ? I.sun : I.moon;
  $$('#setTheme button').forEach((b) => b.classList.toggle('on', b.dataset.v === t));
  try { Native && Native.setDark && Native.setDark(dark); } catch {}
}
let theme = store.get('theme', 'dark');
$('#themeBtn').addEventListener('click', () => { theme = document.documentElement.classList.contains('light') ? 'dark' : 'light'; store.set('theme', theme); applyTheme(theme); });
segment($('#setTheme'), (v) => { theme = v; store.set('theme', v); applyTheme(v); });

/* ---------- clipboard ---------- */
async function readClipboard() {
  try { if (IS_APP && Native.clipboard) return Native.clipboard() || ''; } catch {}
  try { return await navigator.clipboard.readText(); } catch { toast('Izinkan akses clipboard, atau tempel manual'); return ''; }
}
async function copyText(t) {
  try { if (IS_APP && Native.copy) { Native.copy(t); toast('Disalin'); return; } } catch {}
  try { await navigator.clipboard.writeText(t); toast('Disalin'); } catch { toast('Gagal menyalin'); }
}
function openExternal(url) {
  if (IS_APP && Native.openUrl) Native.openUrl(url); else window.open(url, '_blank', 'noopener');
}

/* =========================================================
 * Menyimpan file
 * ========================================================= */
function guessMime(name) {
  const e = (name.split('.').pop() || '').toLowerCase();
  return { mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf', wav: 'audio/wav' }[e] || 'application/octet-stream';
}

async function saveUrl(url, filename, headers) {
  filename = filename || ('tveis_' + Date.now());
  if (IS_APP && Native.download) {
    const r = Native.download(url, filename, JSON.stringify(headers || {}));
    if (r && r !== 'ok') throw new Error(r);
    toast('Mengunduh ke folder Download/Tveis…');
    return;
  }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    const blob = await res.blob();
    await saveBlob(blob, filename);
  } catch {
    toast('Membuka di tab baru — tekan lama/⋮ lalu "Simpan"');
    window.open(url, '_blank', 'noopener');
  }
}

async function saveBlob(blob, filename) {
  if (IS_APP && Native.saveStart) {
    const id = Native.saveStart(filename, blob.type || guessMime(filename));
    if (!id || id.startsWith('ERR')) throw new Error(id || 'Gagal menyimpan');
    const CH = 768 * 1024;
    for (let o = 0; o < blob.size; o += CH) {
      const b64 = await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(String(fr.result).split(',')[1] || '');
        fr.onerror = rej;
        fr.readAsDataURL(blob.slice(o, o + CH));
      });
      const r = Native.saveChunk(id, b64);
      if (r !== 'ok') throw new Error(r);
    }
    const done = Native.saveEnd(id);
    if (done && done.startsWith('ERR')) throw new Error(done);
    toast('Tersimpan di Download/Tveis');
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/* =========================================================
 * Mesin ekstraksi lokal (dipakai APK & sebagai cadangan web)
 * ========================================================= */
const UA_DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const IG_APP_ID = '936619743392459';

function detectPlatform(url) {
  const h = String(url).toLowerCase();
  const m = [['tiktok', /tiktok\.com|douyin\.com/], ['instagram', /instagram\.com|instagr\.am/], ['facebook', /facebook\.com|fb\.watch|fb\.com/],
    ['twitter', /twitter\.com|x\.com\//], ['youtube', /youtube\.com|youtu\.be/], ['pinterest', /pinterest\.|pin\.it/], ['reddit', /reddit\.com|redd\.it/],
    ['threads', /threads\.net|threads\.com/], ['soundcloud', /soundcloud\.com/], ['rednote', /xiaohongshu\.com|xhslink\.com|rednote\.com/],
    ['bilibili', /bilibili\.com|b23\.tv|bilibili\.tv/], ['vimeo', /vimeo\.com/], ['bluesky', /bsky\.app/]];
  for (const [k, re] of m) if (re.test(h)) return k;
  return 'other';
}
const unesc = (s) => (s || '').replace(/\\u0026/g, '&').replace(/\\u003C/gi, '<').replace(/\\u003E/gi, '>').replace(/\\u0025/g, '%').replace(/\\\//g, '/').replace(/&amp;/g, '&');
const safeName = (s) => String(s || 'tveis').replace(/[^\w\- ]+/g, '').trim().slice(0, 60).replace(/\s+/g, '_') || 'tveis';
const ytId = (u) => (String(u).match(/(?:v=|youtu\.be\/|shorts\/|live\/|embed\/|\/v\/)([\w-]{11})/) || [])[1];

const Engine = {
  async tiktok(url, mode) {
    const j = await httpJson('https://www.tikwm.com/api/?hd=1&url=' + encodeURIComponent(url));
    if (j.code !== 0 || !j.data) throw new Error('TikTok: ' + (j.msg || 'gagal'));
    const d = j.data;
    const abs = (u) => (!u ? '' : /^https?:/.test(u) ? u : 'https://www.tikwm.com' + u);
    const base = safeName(((d.author && d.author.unique_id) || 'tiktok') + '_' + d.id);
    const items = [];
    if (d.images && d.images.length) d.images.forEach((im, i) => items.push({ type: 'image', label: 'Foto ' + (i + 1), url: abs(im), filename: `${base}_${i + 1}.jpg` }));
    else {
      if (d.hdplay) items.push({ type: 'video', label: 'Video HD tanpa watermark', url: abs(d.hdplay), filename: base + '_hd.mp4', size: d.hd_size });
      if (d.play) items.push({ type: 'video', label: 'Video tanpa watermark', url: abs(d.play), filename: base + '.mp4', size: d.size });
      if (d.wmplay) items.push({ type: 'video', label: 'Video (dengan watermark)', url: abs(d.wmplay), filename: base + '_wm.mp4', size: d.wm_size });
    }
    const music = (d.music_info && d.music_info.play) || d.music;
    if (music) items.push({ type: 'audio', label: 'Audio / musik', url: abs(music), filename: base + '.mp3' });
    return { platform: 'tiktok', title: d.title, thumb: abs(d.origin_cover || d.cover), author: d.author ? `${d.author.nickname} (@${d.author.unique_id})` : '', items,
      stats: { views: d.play_count, likes: d.digg_count, comments: d.comment_count, shares: d.share_count } };
  },

  async twitter(url) {
    const id = (url.match(/status(?:es)?\/(\d+)/) || [])[1];
    if (!id) throw new Error('Link X tidak valid');
    const j = await httpJson('https://api.fxtwitter.com/i/status/' + id);
    const t = j.tweet; if (!t) throw new Error('X: ' + (j.message || 'tidak ditemukan'));
    const base = safeName(((t.author && t.author.screen_name) || 'x') + '_' + t.id);
    const items = [];
    const media = (t.media && t.media.all) || [];
    media.forEach((md, i) => {
      if (md.type === 'video' || md.type === 'gif') {
        const vars = (md.variants || []).filter((v) => /mp4/.test(v.content_type || v.url)).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
        if (vars.length) vars.forEach((v, k) => items.push({ type: 'video', label: `${md.type === 'gif' ? 'GIF' : 'Video'} ${i + 1}${v.bitrate ? ' · ' + Math.round(v.bitrate / 1000) + ' kbps' : ''}`, url: v.url, filename: `${base}_${i + 1}_${k}.mp4` }));
        else items.push({ type: 'video', label: 'Video ' + (i + 1), url: md.url, filename: `${base}_${i + 1}.mp4` });
      } else if (md.type === 'photo') items.push({ type: 'image', label: 'Foto ' + (i + 1), url: md.url.replace(/(\?.*)?$/, '?name=orig'), filename: `${base}_${i + 1}.jpg` });
    });
    return { platform: 'twitter', title: t.text, author: t.author ? `${t.author.name} (@${t.author.screen_name})` : '', thumb: media[0] && (media[0].thumbnail_url || media[0].url), items };
  },

  async instagram(url) {
    const code = (url.match(/instagram\.com\/(?:[^/]+\/)?(?:p|reel|reels|tv)\/([\w-]+)/) || [])[1];
    if (!code) throw new Error('Link Instagram harus post/reel');
    const r = await http(`https://www.instagram.com/p/${code}/embed/captioned/`, { headers: { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'en-US' } });
    let flat = r.text;
    for (let k = 0; k < 3; k++) flat = flat.replace(/\\\\/g, '\\').replace(/\\\//g, '/').replace(/\\"/g, '"');
    const items = [], seen = new Set();
    const add = (type, u, label) => { u = unesc(u); if (!u || seen.has(u)) return; seen.add(u); items.push({ type, label, url: u, filename: `ig_${code}_${items.length + 1}.${type === 'video' ? 'mp4' : 'jpg'}` }); };
    for (const m of flat.matchAll(/"video_url"\s*:\s*"([^"]+)"/g)) add('video', m[1], 'Video ' + (items.length + 1));
    if (!items.length) for (const m of flat.matchAll(/"display_url"\s*:\s*"([^"]+)"/g)) add('image', m[1], 'Foto ' + (items.length + 1));
    if (!items.length) { const m = r.text.match(/class="EmbeddedMediaImage"[^>]*src="([^"]+)"/); if (m) add('image', m[1], 'Foto'); }
    if (!items.length) throw new Error('Instagram: media tidak terbaca (akun privat?)');
    const author = (r.text.match(/class="UsernameText"[^>]*>([^<]+)</) || [])[1] || '';
    const cap = ((r.text.match(/class="Caption"[^>]*>([\s\S]*?)<div/) || [])[1] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return { platform: 'instagram', title: cap.slice(0, 200), author, thumb: items[0].type === 'image' ? items[0].url : '', items };
  },

  async facebook(url) {
    const r = await http(url, { headers: { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'en-US', 'Sec-Fetch-Mode': 'navigate' } });
    const html = r.text;
    const pick = (keys) => { for (const k of keys) { const m = html.match(new RegExp(`"${k}"\\s*:\\s*"([^"]+)"`)); if (m) return unesc(m[1]); } return ''; };
    const hd = pick(['browser_native_hd_url', 'playable_url_quality_hd', 'hd_src', 'hd_src_no_ratelimit']);
    const sd = pick(['browser_native_sd_url', 'playable_url', 'sd_src', 'sd_src_no_ratelimit']);
    const items = [];
    if (hd) items.push({ type: 'video', label: 'Video HD', url: hd, filename: `fb_${Date.now()}_hd.mp4` });
    if (sd) items.push({ type: 'video', label: 'Video SD', url: sd, filename: `fb_${Date.now()}.mp4` });
    if (!items.length) throw new Error('Facebook: video tidak ditemukan (harus publik)');
    return { platform: 'facebook', title: (html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || '', thumb: unesc((html.match(/<meta property="og:image" content="([^"]*)"/) || [])[1] || ''), items };
  },

  async pinterest(url) {
    const r = await http(url, { headers: { 'User-Agent': UA_DESKTOP } });
    const html = r.text, items = [];
    let vids = html.match(/https:\/\/v1\.pinimg\.com\/videos\/[^"\\]+?\.mp4/g) || [];
    if (!vids.length) { const h = html.match(/https:\/\/v1\.pinimg\.com\/videos\/[^"\\]+?\.m3u8/); if (h) vids = [h[0].replace('/hls/', '/720p/').replace('.m3u8', '.mp4')]; }
    const best = vids.sort((a, b) => (/720p|expMp4/.test(b) ? 1 : 0) - (/720p|expMp4/.test(a) ? 1 : 0))[0];
    if (best) items.push({ type: 'video', label: 'Video', url: best, filename: `pin_${Date.now()}.mp4` });
    let img = (html.match(/https:\/\/i\.pinimg\.com\/originals\/[^"\\]+/) || [])[0];
    if (!img) { const a = (html.match(/https:\/\/i\.pinimg\.com\/(?:736x|564x)\/[^"\\]+/) || [])[0]; if (a) img = a.replace(/\/(736x|564x)\//, '/originals/'); }
    if (img) items.push({ type: 'image', label: 'Gambar asli', url: img, filename: `pin_${Date.now()}.jpg` });
    if (!items.length) throw new Error('Pinterest: media tidak ditemukan');
    return { platform: 'pinterest', title: (html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || '', thumb: img || '', items };
  },

  async reddit(url) {
    const clean = url.replace(/\?.*$/, '').replace(/\/$/, '');
    const j = await httpJson(clean + '.json?raw_json=1', { headers: { 'User-Agent': 'tveis/1.0' } });
    let p = j[0].data.children[0].data;
    if (p.crosspost_parent_list && p.crosspost_parent_list.length) p = p.crosspost_parent_list[0];
    const items = [];
    const v = p.secure_media && p.secure_media.reddit_video;
    if (v) {
      items.push({ type: 'video', label: `Video ${v.height || ''}p`, url: v.fallback_url.replace(/\?.*$/, ''), filename: `reddit_${p.id}.mp4` });
      items.push({ type: 'audio', label: 'Audio', url: v.fallback_url.replace(/DASH_[^/?]+.*$/, '') + 'DASH_AUDIO_128.mp4', filename: `reddit_${p.id}_audio.mp4` });
    }
    if (p.is_gallery && p.media_metadata) Object.values(p.media_metadata).forEach((mm, i) => { if (mm.s) items.push({ type: 'image', label: 'Gambar ' + (i + 1), url: mm.s.u || mm.s.gif, filename: `reddit_${p.id}_${i + 1}.jpg` }); });
    if (!items.length && /\.(jpg|jpeg|png|gif|webp)$/i.test(p.url)) items.push({ type: 'image', label: 'Gambar', url: p.url, filename: `reddit_${p.id}${p.url.match(/\.\w+$/)[0]}` });
    if (!items.length) throw new Error('Reddit: tidak ada media');
    return { platform: 'reddit', title: p.title, author: 'u/' + p.author, thumb: /^http/.test(p.thumbnail || '') ? p.thumbnail : '', items };
  },

  async threads(url) {
    const r = await http(url, { headers: { 'User-Agent': UA_DESKTOP } });
    const items = [], seen = new Set();
    for (const m of r.text.matchAll(/"video_versions":\[\{[^\]]*?"url":"([^"]+)"/g)) { const u = unesc(m[1]); if (!seen.has(u)) { seen.add(u); items.push({ type: 'video', label: 'Video ' + (items.length + 1), url: u, filename: `threads_${Date.now()}_${items.length}.mp4` }); } }
    if (!items.length) for (const m of r.text.matchAll(/"image_versions2":\{"candidates":\[\{[^\]]*?"url":"([^"]+)"/g)) { const u = unesc(m[1]); if (!seen.has(u)) { seen.add(u); items.push({ type: 'image', label: 'Foto ' + (items.length + 1), url: u, filename: `threads_${Date.now()}_${items.length}.jpg` }); } }
    if (!items.length) throw new Error('Threads: media tidak ditemukan');
    return { platform: 'threads', title: '', items };
  },

  async rednote(url) {
    const r = await http(url, { headers: { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8' } });
    const html = r.text, m = html.match(/window\.__INITIAL_STATE__\s*=\s*([\s\S]*?)<\/script>/);
    const items = []; let title = '', author = '', thumb = '';
    if (m) {
      try {
        const st = JSON.parse(m[1].replace(/\bundefined\b/g, 'null'));
        const map = (st.note && st.note.noteDetailMap) || {}, k = Object.keys(map)[0], n = k && map[k].note;
        if (n) {
          title = n.title || n.desc || ''; author = (n.user && n.user.nickname) || '';
          const base = safeName('rednote_' + (n.noteId || Date.now()));
          if (n.type === 'video' && n.video) {
            let v = '';
            try { const s = n.video.media.stream; const arr = [...(s.h264 || []), ...(s.h265 || []), ...(s.av1 || [])]; if (arr[0]) v = arr[0].masterUrl || (arr[0].backupUrls || [])[0]; } catch {}
            if (!v && n.video.consumer && n.video.consumer.originVideoKey) v = 'https://sns-video-bd.xhscdn.com/' + n.video.consumer.originVideoKey;
            if (v) items.push({ type: 'video', label: 'Video tanpa watermark', url: v, filename: base + '.mp4' });
          }
          (n.imageList || []).forEach((im, i) => { const u = im.urlDefault || im.url; if (!u) return; if (!thumb) thumb = u; if (n.type !== 'video') items.push({ type: 'image', label: 'Foto ' + (i + 1), url: u.replace(/^http:/, 'https:'), filename: `${base}_${i + 1}.jpg` }); });
        }
      } catch {}
    }
    if (!items.length) throw new Error('RedNote: media tidak ditemukan (salin link dari tombol Bagikan)');
    return { platform: 'rednote', title, author, thumb, items };
  },

  async bluesky(url) {
    const m = url.match(/bsky\.app\/profile\/([^/]+)\/post\/(\w+)/);
    if (!m) throw new Error('Bluesky: link post tidak valid');
    const j = await httpJson('https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?depth=0&uri=' + encodeURIComponent(`at://${m[1]}/app.bsky.feed.post/${m[2]}`));
    const post = j.thread && j.thread.post; if (!post) throw new Error('Bluesky: post tidak ditemukan');
    let e = post.embed || {}, rec = (post.record && post.record.embed) || {};
    if (e.media) e = e.media; if (rec.media) rec = rec.media;
    const items = (e.images || []).map((im, i) => ({ type: 'image', label: 'Foto ' + (i + 1), url: im.fullsize, filename: `bsky_${i + 1}.jpg` }));
    if (rec.video && rec.video.ref) items.push({ type: 'video', label: 'Video', url: `https://bsky.social/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(post.author.did)}&cid=${rec.video.ref.$link}`, filename: `bsky_${Date.now()}.mp4` });
    if (!items.length) throw new Error('Bluesky: post ini tidak berisi media');
    return { platform: 'bluesky', title: (post.record && post.record.text) || '', author: `${post.author.displayName || ''} (@${post.author.handle})`, thumb: e.thumbnail || (e.images && e.images[0] && e.images[0].thumb) || '', items, stats: { likes: post.likeCount } };
  },

  /* YouTube langsung dari HP (APK) memakai klien InnerTube dari config.json */
  async youtube(url, mode) {
    const id = ytId(url);
    if (!id) throw new Error('Link YouTube tidak valid');
    const clients = (CONFIG.playerClients && CONFIG.playerClients.length) ? CONFIG.playerClients : [
      { name: 'ANDROID_VR', id: 28, version: '1.62.27', userAgent: 'com.google.android.apps.youtube.vr.oculus/1.62.27 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip', deviceMake: 'Oculus', deviceModel: 'Quest 3', osName: 'Android', osVersion: '12L', androidSdkVersion: 32 }
    ];
    let last = 'tidak bisa diputar';
    for (const c of clients) {
      const client = { clientName: c.name, clientVersion: c.version, hl: 'en', gl: 'US' };
      ['deviceMake', 'deviceModel', 'osName', 'osVersion', 'androidSdkVersion'].forEach((k) => { if (c[k] != null) client[k] = c[k]; });
      const body = JSON.stringify({ context: { client }, videoId: id, contentCheckOk: true, racyCheckOk: true });
      let j;
      try {
        j = await httpJson('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
          method: 'POST', body,
          headers: { 'Content-Type': 'application/json', 'User-Agent': c.userAgent, 'X-YouTube-Client-Name': String(c.id), 'X-YouTube-Client-Version': c.version, 'Origin': 'https://www.youtube.com' }
        });
      } catch (e) { last = e.message; continue; }
      if (!j.playabilityStatus || j.playabilityStatus.status !== 'OK' || !j.streamingData) { last = (j.playabilityStatus && (j.playabilityStatus.reason || j.playabilityStatus.status)) || last; continue; }
      const vd = j.videoDetails || {};
      const base = safeName(vd.title || id);
      const hdr = { 'User-Agent': c.userAgent };
      const items = [];
      const muxed = (j.streamingData.formats || []).filter((f) => f.url).sort((a, b) => (b.height || 0) - (a.height || 0));
      const adapt = (j.streamingData.adaptiveFormats || []).filter((f) => f.url);
      const audios = adapt.filter((f) => /^audio\//.test(f.mimeType)).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      const vids = adapt.filter((f) => /^video\/mp4/.test(f.mimeType)).sort((a, b) => (b.height || 0) - (a.height || 0) || (b.bitrate || 0) - (a.bitrate || 0));
      const audioItems = [];
      const m4a = audios.find((a) => /audio\/mp4/.test(a.mimeType));
      const webm = audios.find((a) => /audio\/webm/.test(a.mimeType));
      if (m4a) audioItems.push({ type: 'audio', label: `Audio M4A · ${Math.round((m4a.averageBitrate || m4a.bitrate) / 1000)} kbps`, url: m4a.url, filename: base + '.m4a', size: +m4a.contentLength, headers: hdr });
      if (webm) audioItems.push({ type: 'audio', label: `Audio Opus · ${Math.round((webm.averageBitrate || webm.bitrate) / 1000)} kbps`, url: webm.url, filename: base + '.webm', size: +webm.contentLength, headers: hdr });
      if (mode === 'audio') items.push(...audioItems);
      muxed.forEach((f) => items.push({ type: 'video', label: `Video ${f.qualityLabel || f.height + 'p'} (dengan suara)`, url: f.url, filename: `${base}_${f.height || ''}p.mp4`, size: +f.contentLength, headers: hdr }));
      const seenH = new Set();
      vids.forEach((f) => { if (seenH.has(f.height) || f.height <= 360) return; seenH.add(f.height); items.push({ type: 'video', label: `Video ${f.qualityLabel} (tanpa suara)`, url: f.url, filename: `${base}_${f.height}p_video.mp4`, size: +f.contentLength, headers: hdr }); });
      if (mode !== 'audio') items.push(...audioItems);
      const th = (vd.thumbnail && vd.thumbnail.thumbnails) || [];
      return { platform: 'youtube', title: vd.title, author: vd.author, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, items,
        note: 'YouTube hanya memberi video+suara hingga 360p. Kualitas lebih tinggi terpisah dari audionya; gabungkan di editor video, atau unduh audionya juga.',
        stats: { views: vd.viewCount } };
    }
    throw new Error('YouTube: ' + last);
  }
};

async function extract(url, mode) {
  const platform = detectPlatform(url);
  const errors = [];
  const local = Engine[platform];
  // Di APK: coba langsung dari HP dulu (IP rumahan jarang diblokir)
  if (IS_APP && local) { try { return await local(url, mode); } catch (e) { errors.push(e.message); } }
  if (backendUrl()) { try { return await api('download', { url, mode }); } catch (e) { errors.push(e.message); } }
  // Web tanpa server: hanya layanan yang mengizinkan CORS
  if (!IS_APP && ['tiktok', 'twitter', 'bluesky'].includes(platform)) { try { return await local(url, mode); } catch (e) { errors.push(e.message); } }
  if (!errors.length) {
    if (platform === 'youtube') throw new Error('YouTube hanya bisa diunduh dari aplikasi Android Tveis (atau isi instance cobalt di server).');
    throw new Error('Server Tveis sedang tidak tersedia. Coba lagi sebentar.');
  }
  throw new Error([...new Set(errors)].join('\n'));
}

/* =========================================================
 * Halaman UNDUH
 * ========================================================= */
const getMode = segment($('#dlMode'));
const DL_PLATS = ['tiktok', 'instagram', 'youtube', 'twitter', 'facebook', 'rednote', 'pinterest', 'threads', 'reddit', 'bilibili', 'vimeo', 'bluesky', 'soundcloud'];
$('#dlChips').innerHTML = DL_PLATS.map((k) => `<span class="chip" data-p="${k}">${platIcon(k)}${PLATFORMS[k].name}${k === 'soundcloud' ? '*' : ''}</span>`).join('');
$('#pasteBtn').addEventListener('click', async () => { const t = await readClipboard(); if (t) { $('#dlUrl').value = t.trim(); $('#dlUrl').dispatchEvent(new Event('input')); } });
$('#dlUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#dlGo').click(); });
$('#dlUrl').addEventListener('input', () => {
  const p = detectPlatform($('#dlUrl').value);
  $$('#dlChips .chip').forEach((c) => c.classList.toggle('on', c.dataset.p === p));
});

const itemIcon = (t) => (t === 'audio' ? I.music : t === 'image' ? I.image : I.video);

/* rapikan hasil: buang yang dobel (URL sama, ukuran sama, versi watermark bila ada versi bersih) */
function normalizeItems(r) {
  const seen = new Set(), sizes = new Set(), out = [];
  for (const it of r.items) {
    const key = it.url.split('?')[0] + '|' + it.type;
    if (seen.has(it.url) || (it.type !== 'image' && seen.has(key))) continue;
    if (it.size && it.type !== 'image' && sizes.has(it.type + it.size)) continue;
    seen.add(it.url); seen.add(key); if (it.size) sizes.add(it.type + it.size);
    out.push(it);
  }
  const vids = out.filter((i) => i.type === 'video'), auds = out.filter((i) => i.type === 'audio'), imgs = out.filter((i) => i.type === 'image');
  const clean = vids.filter((v) => !/watermark/i.test(v.label) || /tanpa watermark/i.test(v.label));
  const pool = clean.length ? clean : vids;
  // video utama: yang ada suaranya & kualitas terbaik
  const withAudio = pool.filter((v) => !/tanpa suara/i.test(v.label));
  const main = withAudio[0] || pool[0] || null;
  const extra = pool.filter((v) => v !== main && /tanpa suara/i.test(v.label));
  return { main, audio: auds[0] || null, images: imgs, extra };
}
const qualityOf = (it) => { const m = (it.label || '').match(/(\d{3,4})p|HD|SD/i); return m ? m[0].toUpperCase() : ''; };

function renderMedia(r) {
  const p = PLATFORMS[r.platform] || PLATFORMS.other;
  const st = r.stats || {};
  const stats = [st.views != null && [I.eye, fmtNum(st.views)], st.likes != null && [I.star, fmtNum(st.likes)], st.comments != null && [I.text, fmtNum(st.comments)]].filter(Boolean);
  const n = normalizeItems(r);
  r._n = n;
  const wmFree = ['tiktok', 'instagram', 'twitter', 'facebook', 'threads', 'pinterest', 'reddit', 'rednote', 'bluesky', 'bilibili', 'vimeo'].includes(r.platform);
  const poster = r.thumb || (n.images[0] && n.images[0].url) || '';
  let media = '';
  if (n.main) media = `<div class="mx-media" id="mxPlay" ${poster ? `style="background-image:url('${esc(poster)}')"` : ''}><button class="mx-play" aria-label="Putar">${I.play}</button>${qualityOf(n.main) ? `<span class="mx-q">${esc(qualityOf(n.main))}</span>` : ''}</div>`;
  else if (n.images.length) media = `<div class="mx-gallery ${n.images.length === 1 ? 'one' : ''}">${n.images.map((im, i) => `<div class="mx-img"><img src="${esc(im.url)}" referrerpolicy="no-referrer" loading="lazy" data-pv="img${i}"><button class="mx-imgdl" data-img="${i}" aria-label="Download foto ${i + 1}">${I.download}</button><span>${i + 1}</span></div>`).join('')}</div>`;
  else if (poster) media = `<div class="mx-media still" style="background-image:url('${esc(poster)}')"></div>`;
  const big = n.main ? { it: n.main, label: `Download video${qualityOf(n.main) ? ' ' + qualityOf(n.main) : ''}`, ic: I.video }
    : n.images.length ? { all: true, label: n.images.length > 1 ? `Download semua foto (${n.images.length})` : 'Download foto', ic: I.photos }
    : n.audio ? { it: n.audio, label: 'Download audio', ic: I.music } : null;
  return `<div class="card result mx">
    ${media}
    <div class="mx-body">
      <div class="mx-src"><span class="mx-plat">${platIcon(r.platform)}${esc(p.name)}</span>${wmFree && (n.main || n.images.length) ? `<span class="badge ok">${I.check}Tanpa watermark</span>` : ''}</div>
      <h3 class="mx-title">${esc(r.title || 'Tanpa judul')}</h3>
      ${r.author ? `<div class="mx-author">${esc(r.author)}</div>` : ''}
      ${stats.length ? `<div class="mx-stats">${stats.map(([ic, v]) => `<span>${ic}${v}</span>`).join('')}</div>` : ''}
      ${big ? `<button class="btn primary block mx-main" id="dlMain">${big.ic}<span>${big.label}</span>${big.it && big.it.size ? `<em>${fmtSize(+big.it.size)}</em>` : ''}</button>` : ''}
      ${n.audio && big && big.it !== n.audio ? `<button class="btn block mx-sec" id="dlAudio">${I.music}<span>Download audio${/mp3/i.test(n.audio.filename) ? ' MP3' : ''}</span>${n.audio.size ? `<em>${fmtSize(+n.audio.size)}</em>` : ''}</button>` : ''}
      ${n.extra.length ? `<details class="mx-more"><summary>Kualitas lain (${n.extra.length})</summary><div class="files">${n.extra.map((it, i) => `<div class="item"><div class="ic">${I.video}</div><div class="meta"><b>${esc(it.label)}</b><small>${it.size ? fmtSize(+it.size) : esc(it.filename || '')}</small></div><button class="btn sm primary" data-x="${i}">${I.download}</button></div>`).join('')}</div></details>` : ''}
      ${r.note ? `<div class="note">${esc(r.note)}</div>` : ''}
      <div class="mx-actions"><button class="btn sm" id="copySrc">${I.copy} Salin link</button><button class="btn sm" id="openSrc">${I.ext} Buka asli</button></div>
    </div>
  </div>`;
}

function previewItem(it) {
  const tag = it.type === 'video' ? `<video src="${esc(it.url)}" controls autoplay playsinline style="width:100%;max-height:70vh;border-radius:14px;background:#000"></video>`
    : it.type === 'audio' ? `<audio src="${esc(it.url)}" controls autoplay style="width:100%"></audio>`
    : `<img src="${esc(it.url)}" referrerpolicy="no-referrer" style="width:100%;border-radius:14px">`;
  openSheet(`<div class="sheet-head"><h2>${esc(it.label)}</h2><button class="icon-btn" onclick="closeSheet()">${I.x}</button></div>${tag}
    <button class="btn primary block" id="pvDl">${I.download} Download</button>`);
  $('#pvDl').onclick = () => saveUrl(it.url, it.filename, it.headers).catch((e) => toast(e.message));
}

async function runDownload(url) {
  const lv = accessOf('download', 'free');
  if (lv === 'member' && !Auth.user) return requireLogin('Download', () => runDownload(url));
  if (lv === 'pro' && !Auth.isPro) return requirePro('Download', () => runDownload(url));
  url = (url || $('#dlUrl').value).trim();
  const m = url.match(/https?:\/\/\S+/); if (m) url = m[0];
  if (!/^https?:\/\//.test(url)) { toast('Masukkan link yang valid'); return; }
  $('#dlUrl').value = url;
  const btn = $('#dlGo'); busy(btn, true, 'Memproses…');
  $('#dlOut').innerHTML = '<div class="skeleton" style="height:320px"></div>';
  try {
    const r = await extract(url, getMode());
    if (!r.items || !r.items.length) throw new Error('Tidak ada media yang bisa diunduh');
    $('#dlOut').innerHTML = renderMedia(r);
    hydrateIcons($('#dlOut'));
    const n = r._n;
    const dl = async (b, it) => { busy(b, true, 'Mengunduh…'); try { await saveUrl(it.url, it.filename, it.headers); } catch (e) { toast(e.message); } busy(b, false); };
    const all = async (b) => { busy(b, true, 'Mengunduh…'); for (const it of n.images) { try { await saveUrl(it.url, it.filename, it.headers); } catch {} await sleep(350); } busy(b, false); };
    const main = $('#dlMain');
    if (main) main.onclick = () => (n.main ? dl(main, n.main) : n.images.length ? all(main) : dl(main, n.audio));
    const au = $('#dlAudio'); if (au) au.onclick = () => dl(au, n.audio);
    $$('#dlOut [data-x]').forEach((b) => (b.onclick = () => dl(b, n.extra[+b.dataset.x])));
    $$('#dlOut [data-img]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); dl(b, n.images[+b.dataset.img]); }));
    $$('#dlOut [data-pv]').forEach((im) => (im.onclick = () => previewItem(n.images[+im.dataset.pv.slice(3)])));
    const pl = $('#mxPlay');
    if (pl) pl.onclick = () => { pl.outerHTML = `<video class="mx-video" src="${esc(n.main.url)}" ${r.thumb ? `poster="${esc(r.thumb)}"` : ''} controls autoplay playsinline></video>`; };
    $('#copySrc').onclick = () => copyText(url);
    $('#openSrc').onclick = () => openExternal(url);
    addHistory({ url, title: r.title || url, platform: r.platform, thumb: r.thumb, t: Date.now() });
  } catch (e) {
    $('#dlOut').innerHTML = `<div class="card result"><div class="err" style="margin:0">${esc(e.message)}</div></div>`;
  }
  busy(btn, false);
}
$('#dlGo').addEventListener('click', () => runDownload());

/* ---------- riwayat ---------- */
function addHistory(h) {
  const list = store.get('hist', []).filter((x) => x.url !== h.url);
  list.unshift(h); store.set('hist', list.slice(0, 40)); renderHistory();
}
function renderHistory() {
  const list = store.get('hist', []);
  $('#histClear2').classList.toggle('hidden', !list.length);
  $('#hist').innerHTML = list.length ? list.map((h, i) => `<div class="item click" data-h="${i}">
      <div class="ic">${platIcon(h.platform)}</div>
      <div class="meta"><b>${esc(h.title)}</b><small>${new Date(h.t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</small></div>
    </div>`).join('') : '<div class="empty">Belum ada download.</div>';
  $$('#hist [data-h]').forEach((el) => el.addEventListener('click', () => { const h = list[+el.dataset.h]; $('#dlUrl').value = h.url; window.scrollTo({ top: 0, behavior: 'smooth' }); runDownload(h.url); }));
}
const clearHist = () => { store.set('hist', []); renderHistory(); toast('Riwayat dihapus'); };
$('#clearHist').addEventListener('click', clearHist);
$('#histClear2').addEventListener('click', clearHist);

/* =========================================================
 * Halaman PROFIL (stalk)
 * ========================================================= */
const STALK = ['instagram', 'tiktok', 'twitter', 'youtube', 'github', 'reddit'];
let stalkP = store.get('stalkP', 'instagram');
$('#stalkPlat').innerHTML = STALK.map((k) => `<button class="plat ${k === stalkP ? 'on' : ''}" data-p="${k}">${platIcon(k)}${PLATFORMS[k].name}</button>`).join('');
$$('#stalkPlat .plat').forEach((b) => b.addEventListener('click', () => {
  stalkP = b.dataset.p; store.set('stalkP', stalkP);
  $$('#stalkPlat .plat').forEach((x) => x.classList.toggle('on', x === b));
}));
$('#stalkPaste').addEventListener('click', async () => { const t = await readClipboard(); if (t) $('#stalkUser').value = t.trim(); });
$('#stalkUser').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#stalkGo').click(); });

const StalkLocal = {
  async instagram(u) {
    let j = null, code = 0;
    for (const host of ['https://i.instagram.com', 'https://www.instagram.com']) {
      const r = await http(`${host}/api/v1/users/web_profile_info/?username=${encodeURIComponent(u)}`, {
        headers: { 'User-Agent': 'Instagram 309.0.0.40.113 Android (34/14; 420dpi; 1080x2400; Google; Pixel 8; shiba; shiba; en_US; 541635890)', 'x-ig-app-id': IG_APP_ID, Accept: '*/*' }
      });
      code = r.code;
      if (r.code === 200) { try { j = JSON.parse(r.text); break; } catch {} }
    }
    if (!j || !j.data || !j.data.user) {
      if (code === 404) throw new Error('Akun Instagram tidak ditemukan');
      return StalkLocal.instagramEmbed(u);
    }
    const d = j.data.user;
    return {
      platform: 'instagram', username: d.username, name: d.full_name, avatar: d.profile_pic_url_hd || d.profile_pic_url, bio: d.biography,
      verified: d.is_verified, private: d.is_private, link: 'https://instagram.com/' + d.username,
      stats: [{ label: 'Postingan', value: d.edge_owner_to_timeline_media.count }, { label: 'Pengikut', value: d.edge_followed_by.count }, { label: 'Mengikuti', value: d.edge_follow.count }],
      extra: [{ label: 'Kategori', value: d.category_name || '-' }, { label: 'Akun bisnis', value: d.is_business_account ? 'Ya' : 'Tidak' }, { label: 'Link di bio', value: d.external_url || '-' }, { label: 'ID', value: d.id }],
      posts: ((d.edge_owner_to_timeline_media && d.edge_owner_to_timeline_media.edges) || []).slice(0, 12).map(({ node: n }) => ({
        thumb: n.thumbnail_src || n.display_url, url: `https://www.instagram.com/p/${n.shortcode}/`, video: n.is_video,
        caption: ((n.edge_media_to_caption && n.edge_media_to_caption.edges[0] && n.edge_media_to_caption.edges[0].node.text) || '').slice(0, 140)
      })),
      proxyImages: !IS_APP
    };
  },
  /* Halaman embed profil publik (tanpa login): nama, verifikasi, pengikut, jumlah post, foto terbaru */
  async instagramEmbed(u) {
    const r = await http(`https://www.instagram.com/${encodeURIComponent(u)}/embed/`, { headers: { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'en-US' } });
    if (r.code === 404) throw new Error('Akun Instagram tidak ditemukan');
    let f = r.text;
    for (let k = 0; k < 3; k++) f = f.replace(/\\\\/g, '\\').replace(/\\\//g, '/').replace(/\\"/g, '"');
    const pick = (re) => (f.match(re) || [])[1] || null;
    const followers = pick(/"followers_count":(\d+)/) || pick(/"edge_followed_by":\{"count":(\d+)/);
    if (!followers) throw new Error(`Instagram membatasi permintaan (${r.code})`);
    const posts = [], seen = new Set();
    for (const x of f.matchAll(/"shortcode":"([\w-]+)","is_video":(true|false)[\s\S]{0,400}?"display_url":"([^"]+)"/g)) {
      if (seen.has(x[1]) || posts.length >= 12) continue; seen.add(x[1]);
      posts.push({ thumb: unesc(x[3]), url: `https://www.instagram.com/p/${x[1]}/`, video: x[2] === 'true', caption: '' });
    }
    let name = pick(/"full_name":"([^"]*)"/) || u;
    try { name = JSON.parse(`"${name}"`); } catch {}
    return {
      platform: 'instagram', username: pick(/"username":"([\w.]+)"/) || u, name, avatar: unesc(pick(/"profile_pic_url":"([^"]+)"/) || ''), bio: '',
      verified: /"is_verified":true/.test(f), private: /"is_private":true/.test(f), link: 'https://instagram.com/' + u,
      stats: [{ label: 'Postingan', value: pick(/"posts_count":(\d+)/) || '-' }, { label: 'Pengikut', value: followers }],
      extra: [], posts, proxyImages: !IS_APP
    };
  },
  async tiktok(u) {
    const j = await httpJson('https://www.tikwm.com/api/user/info?unique_id=' + encodeURIComponent(u));
    if (j.code !== 0 || !j.data) throw new Error('TikTok: ' + (j.msg || 'akun tidak ditemukan'));
    const us = j.data.user, st = j.data.stats;
    let posts = [];
    try {
      const p = await httpJson('https://www.tikwm.com/api/user/posts?count=12&cursor=0&unique_id=' + encodeURIComponent(u));
      if (p.code === 0 && p.data && p.data.videos) posts = p.data.videos.map((v) => ({ thumb: /^https?:/.test(v.cover) ? v.cover : 'https://www.tikwm.com' + v.cover, url: `https://www.tiktok.com/@${us.uniqueId}/video/${v.video_id}`, video: true, caption: (v.title || '').slice(0, 140) }));
    } catch {}
    return {
      platform: 'tiktok', username: us.uniqueId, name: us.nickname, avatar: us.avatarLarger || us.avatarMedium, bio: us.signature, verified: us.verified, private: us.privateAccount,
      link: 'https://www.tiktok.com/@' + us.uniqueId,
      stats: [{ label: 'Pengikut', value: st.followerCount }, { label: 'Mengikuti', value: st.followingCount }, { label: 'Suka', value: st.heartCount || st.heart }, { label: 'Video', value: st.videoCount }],
      extra: [{ label: 'ID', value: us.id }, { label: 'Region', value: us.region || '-' }], posts
    };
  },
  async twitter(u) {
    const j = await httpJson('https://api.fxtwitter.com/' + encodeURIComponent(u));
    if (!j.user) throw new Error('X: akun tidak ditemukan');
    const d = j.user;
    return {
      platform: 'twitter', username: d.screen_name, name: d.name, avatar: (d.avatar_url || '').replace('_normal', '_400x400'), banner: d.banner_url, bio: d.description,
      verified: !!(d.verification && d.verification.verified), private: d.protected, link: 'https://x.com/' + d.screen_name,
      stats: [{ label: 'Post', value: d.tweets }, { label: 'Pengikut', value: d.followers }, { label: 'Mengikuti', value: d.following }, { label: 'Suka', value: d.likes }],
      extra: [{ label: 'Bergabung', value: d.joined || '-' }, { label: 'Lokasi', value: d.location || '-' }, { label: 'Website', value: (d.website && d.website.url) || '-' }], posts: []
    };
  },
  async github(u) {
    const j = await httpJson('https://api.github.com/users/' + encodeURIComponent(u));
    if (!j.login) throw new Error('GitHub: ' + (j.message || 'tidak ditemukan'));
    let posts = [];
    try { posts = (await httpJson(`https://api.github.com/users/${encodeURIComponent(u)}/repos?sort=updated&per_page=8`)).map((r) => ({ url: r.html_url, caption: `${r.name}${r.description ? ' — ' + r.description : ''} ★${r.stargazers_count}` })); } catch {}
    return {
      platform: 'github', username: j.login, name: j.name || j.login, avatar: j.avatar_url, bio: j.bio, link: j.html_url,
      stats: [{ label: 'Repo', value: j.public_repos }, { label: 'Pengikut', value: j.followers }, { label: 'Mengikuti', value: j.following }, { label: 'Gist', value: j.public_gists }],
      extra: [{ label: 'Lokasi', value: j.location || '-' }, { label: 'Perusahaan', value: j.company || '-' }, { label: 'Blog', value: j.blog || '-' }, { label: 'Dibuat', value: (j.created_at || '').slice(0, 10) }], posts
    };
  }
};

async function proxImg(img) {
  const src = img.dataset.src; if (!src || img.dataset.tried) return; img.dataset.tried = 1;
  try { img.src = await api('img', { url: src }); } catch { img.style.opacity = 0.2; }
}
window.proxImg = proxImg;

function renderProfile(p) {
  const ext = (p.extra || []).filter((e) => e.value && e.value !== '-');
  const imgAttr = (u) => `src="${esc(u)}" data-src="${esc(u)}" referrerpolicy="no-referrer" loading="lazy" onerror="proxImg(this)"`;
  return `<div class="card result profile">
    <div class="banner" ${p.banner ? `style="background-image:url('${esc(p.banner)}')"` : ''}></div>
    <img class="ava" ${imgAttr(p.avatar || '')}>
    <h2>${esc(p.name || p.username)}${p.verified ? `<span class="badge-v">${I.check}</span>` : ''}</h2>
    <div class="uname">@${esc(p.username)} · ${PLATFORMS[p.platform].name}</div>
    ${p.private ? `<span class="tag">${'Akun privat'}</span>` : ''}
    <div class="stats">${(p.stats || []).map((s) => `<div class="stat"><b>${fmtNum(s.value)}</b><small>${esc(s.label)}</small></div>`).join('')}</div>
    ${p.bio ? `<div class="bio">${esc(p.bio)}</div>` : ''}
    ${ext.length ? `<div class="kv">${ext.map((e) => `<div><span>${esc(e.label)}</span><b>${/^https?:/.test(e.value) ? `<a href="#" data-ext="${esc(e.value)}">${esc(e.value)}</a>` : esc(e.value)}</b></div>`).join('')}</div>` : ''}
    <div class="row" style="margin-top:12px">
      <button class="btn sm" data-ext="${esc(p.link)}">${I.ext} Buka profil</button>
      ${p.avatar ? `<button class="btn sm" id="dlAva">${I.download} Foto profil</button>` : ''}
      <button class="btn sm" id="cpUser">${I.copy} Salin</button>
    </div>
    ${p.posts && p.posts.length ? `<div class="posts">${p.posts.map((x, i) => x.thumb
      ? `<div class="post" data-post="${i}"><img ${imgAttr(x.thumb)}>${x.video ? `<span class="pv">${I.play}</span>` : ''}${x.caption ? `<div class="pc">${esc(x.caption)}</div>` : ''}</div>`
      : `<div class="post text" data-post="${i}">${esc(x.caption)}</div>`).join('')}</div>` : ''}
  </div>`;
}

$('#stalkGo').addEventListener('click', async () => {
  const slv = accessOf('stalk', 'member');
  if (slv === 'member' && !Auth.user) { Auth.open('login', 'Lihat profil khusus member. Masuk dulu ya.'); return; }
  if (slv === 'pro' && !Auth.isPro) { requirePro('Lihat profil publik', () => $('#stalkGo').click()); return; }
  let u = $('#stalkUser').value.trim().replace(/^https?:\/\/[^/]+\//, '').replace(/[/?#].*$/, '').replace(/^@/, '');
  if (!u) { toast('Masukkan username'); return; }
  const btn = $('#stalkGo'); busy(btn, true, 'Mencari…');
  $('#stalkOut').innerHTML = '<div class="skeleton" style="height:260px"></div>';
  const errs = [];
  let p = null;
  const local = StalkLocal[stalkP];
  if (IS_APP && local) { try { p = await local(u); } catch (e) { errs.push(e.message); } }
  if (!p && backendUrl()) { try { p = await api('stalk', { platform: stalkP, username: u }); } catch (e) { errs.push(e.message); } }
  if (!p && !IS_APP && local && ['twitter', 'github', 'tiktok'].includes(stalkP)) { try { p = await local(u); } catch (e) { errs.push(e.message); } }
  if (!p && !errs.length) errs.push('Server Tveis sedang tidak tersedia. Coba lagi sebentar.');
  if (p) {
    $('#stalkOut').innerHTML = renderProfile(p);
    $$('#stalkOut [data-ext]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openExternal(a.dataset.ext); }));
    const ava = $('#dlAva'); if (ava) ava.onclick = () => saveUrl(p.avatar.startsWith('data:') ? p.avatar : p.avatar, `${p.platform}_${p.username}.jpg`).catch((e) => toast(e.message));
    if (p.avatar && p.avatar.startsWith('data:') && ava) ava.onclick = async () => saveBlob(await (await fetch(p.avatar)).blob(), `${p.platform}_${p.username}.jpg`);
    $('#cpUser').onclick = () => copyText(p.link);
    $$('#stalkOut [data-post]').forEach((el) => el.addEventListener('click', () => {
      const x = p.posts[+el.dataset.post];
      if (['instagram', 'tiktok', 'youtube'].includes(p.platform)) { showView('v-dl'); $('#dlUrl').value = x.url; runDownload(x.url); }
      else openExternal(x.url);
    }));
  } else {
    $('#stalkOut').innerHTML = `<div class="card result"><div class="err">${esc([...new Set(errs)].join('\n'))}</div></div>`;
  }
  busy(btn, false);
});


/* =========================================================
 * AKUN: login / daftar, paket Pro, kode hadiah, pengumuman
 * ========================================================= */
const PRO_PERKS = ['HD-kan gambar & video', 'Video/audio ke MP3, potong video & audio', 'Kolase foto, gabung & pisah PDF', 'Semua alat baru lebih dulu'];
const MEMBER_PERKS = ['Lihat profil Instagram, TikTok, X, YouTube & lainnya', 'Tukar kode hadiah untuk dapat Pro', 'Gratis, cukup username & password'];
const fmtDate = (t) => new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const daysLeft = (t) => Math.max(0, Math.ceil((t - Date.now()) / 864e5));
function proUntilText(u) {
  if (!u || !u.pro) return '';
  if (u.proSource === 'admin') return 'Admin · Pro selamanya';
  if (u.proUntil === -1) return 'Pro selamanya';
  const d = daysLeft(u.proUntil);
  return `Pro sampai ${fmtDate(u.proUntil)} · sisa ${d} hari${u.proSource === 'promo' ? ' (promo)' : ''}`;
}

const Auth = {
  get token() { return store.get('auth', null)?.token || ''; },
  get user() { return store.get('auth', null)?.user || null; },
  get isPro() { const u = this.user; return !!(u && u.pro && (u.proUntil === -1 || u.proUntil > Date.now())); },
  _after: null,

  set(data) { store.set('auth', data); this.render(); },
  setUser(u) { store.set('auth', { token: this.token, user: u }); this.render(); },
  clear() { store.set('auth', null); this.render(); },
  expired() { if (this.user) { this.clear(); toast('Sesi berakhir, silakan masuk lagi'); } },

  initial(u) { return ((u && (u.name || u.username)) || '?').trim().charAt(0).toUpperCase(); },

  render() {
    const u = this.user, pro = this.isPro, b = $('#acctBtn');
    b.classList.toggle('guest', !u);
    b.classList.toggle('pro', pro);
    $('.av', b).innerHTML = u ? esc(this.initial(u)) : I.user;
    $('.nm', b).textContent = u ? (u.name || u.username).split(' ')[0].slice(0, 12) : 'Masuk';
    const pill = $('#planPill');
    pill.classList.toggle('hidden', !pro);
    pill.innerHTML = `${I.crown}PRO`;
    $$('.admin-only').forEach((el) => el.classList.toggle('hidden', !(u && u.admin)));
    const an = $('[data-v="v-admin"]'); an.classList.toggle('has-dot', !!(u && u.admin && u.pendingOrders > 0));
    an.dataset.count = u && u.pendingOrders ? u.pendingOrders : '';
    if (!(u && u.admin) && $('#v-admin').classList.contains('on')) showView('v-acct');
    // promo di sidebar
    $('#sideFoot').innerHTML = pro ? '' : `<div class="side-promo"><b>${I.crown}Tveis Pro</b><p>Buka HD, potong video & audio, kolase, dan semua alat Pro. Bayar pakai QRIS.</p><button class="btn sm gold" style="width:100%" id="sideGo">${I.crown}Beli Pro</button></div>`;
    const sg = $('#sideGo'); if (sg) sg.onclick = () => Shop.open();
    this.renderDashboard();
    // halaman profil
    const slv = accessOf('stalk', 'member'), open = slv === 'free' || (slv === 'member' && u) || (slv === 'pro' && this.isPro);
    $('#stalkForm').classList.toggle('hidden', !open);
    $('#stalkLock').innerHTML = open ? '' : slv === 'pro' && u ? `<div class="lock-card"><div class="lk gold">${I.crown}</div><h3>Lihat profil khusus Pro</h3><p>Beli Pro lewat QRIS atau tukar kode hadiah untuk membuka fitur ini.</p><button class="btn gold block" id="stBuy" style="max-width:320px;margin:16px auto 0">${I.crown} Beli Pro</button></div>`
      : lockCard(`Lihat profil khusus ${slv === 'pro' ? 'Pro' : 'member'}`, 'Masuk atau daftar gratis untuk melihat profil Instagram, TikTok, X, YouTube, GitHub, dan Reddit.', MEMBER_PERKS);
    bindLockCard($('#stalkLock'));
    const sb = $('#stBuy'); if (sb) sb.onclick = () => Shop.open();
    $('#v-stalk .eyebrow').textContent = slv === 'free' ? 'Gratis' : slv === 'pro' ? 'Khusus Pro' : 'Khusus member';
    if (!open) $('#stalkOut').innerHTML = '';
    if (window.renderTools && $('#toolList')) window.renderTools();
    if (window.refreshToolBadges) window.refreshToolBadges();
    renderAnnounce();
  },

  renderDashboard() {
    const u = this.user, pro = this.isPro, el = $('#acctMain');
    if (!u) {
      el.innerHTML = `<div class="hero"><span class="eyebrow">Akun</span><h1>Akun <span class="gt">Tveis</span></h1><p>Masuk untuk membuka fitur member dan Pro.</p></div>
        ${lockCard('Belum masuk', 'Daftar gratis untuk melihat profil publik, lalu beli Pro atau tukar kode hadiah.', MEMBER_PERKS)}
        <div id="shopCard" style="margin-top:12px"></div>
        <div class="section-title">Setelan</div>`;
      bindLockCard(el); hydrateIcons(el); if (window.Shop) Shop.renderCard(); return;
    }
    el.innerHTML = `<div class="hero"><span class="eyebrow">Dashboard</span><h1>Hai, <span class="gt">${esc((u.name || u.username).split(' ')[0])}</span></h1><p>Kelola paket, kode hadiah, dan akunmu.</p></div>
      <div class="card plan-card ${pro ? 'is-pro' : ''}">
        <div class="plan-top">
          <div class="big">${esc(this.initial(u))}</div>
          <div class="who"><b>${esc(u.name || u.username)} ${pro ? `<span class="badge pro">${I.crown}PRO</span>` : '<span class="badge">GRATIS</span>'}${u.admin ? `<span class="badge admin">${I.shield}ADMIN</span>` : ''}</b>
            <small>@${esc(u.username)}${u.created ? ' · bergabung ' + fmtDate(u.created) : ''}</small></div>
        </div>
        ${u.emailVerified ? '' : `<div class="announce warn" style="margin-top:14px">${I.info}<p>Akunmu belum punya email. Tambahkan supaya bisa atur ulang password kalau lupa.</p><button class="btn sm" id="addMail" style="flex:none">Tambah</button></div>`}
        <div class="plan-meter">${pro ? I.crown : I.gift}<div>
          <b>${pro ? proUntilText(u) : 'Paket gratis'}</b>
          <small>${pro ? 'Semua alat Pro terbuka.' : 'Beli lewat QRIS, tukar kode hadiah, atau dapat hadiah dari admin.'}</small></div>${pro ? '' : `<button class="btn sm gold" id="buyPro">${I.crown}Beli Pro</button>`}</div>
        ${u.pro && u.proUntil > 0 && u.proSource !== 'admin' ? `<div class="meter ${daysLeft(u.proUntil) <= 3 ? 'hot' : ''}"><div style="width:${Math.min(100, Math.round(daysLeft(u.proUntil) / 30 * 100))}%"></div></div>` : ''}
        <label class="lbl">Kode hadiah</label>
        <form class="redeem" id="rdForm"><input class="input" id="rdCode" placeholder="TVEIS-XXXX-XXXX" autocomplete="off" autocapitalize="characters"><button class="btn ${pro ? '' : 'gold'}" type="submit">${I.gift}Tukar</button></form>
        <div class="err hidden" id="rdErr"></div>
      </div>
      <div id="shopCard" style="margin-top:12px"></div>
      <div class="grid-2" style="margin-top:12px">
        <div class="card">
          <div class="card-h">${I.crown}<b>Yang kamu dapat dengan Pro</b></div>
          <div class="perks gold">${PRO_PERKS.map((p) => `<div>${I.okc}${p}</div>`).join('')}</div>
        </div>
        <div class="card">
          <div class="card-h">${I.user}<b>Akun</b></div>
          <div class="files">
            <div class="item click" id="edName"><div class="ic">${I.edit}</div><div class="meta"><b>Ubah nama tampilan</b><small>${esc(u.name || u.username)}</small></div></div>
            <div class="item click" id="edMail"><div class="ic" ${u.emailVerified ? '' : 'style="color:var(--warn)"'}>${I.megaphone}</div><div class="meta"><b>${u.emailVerified ? 'Email' : 'Tambahkan email'}</b><small>${u.emailVerified ? esc(u.emailMasked) + ' · terverifikasi' : 'Wajib supaya bisa atur ulang password'}</small></div></div>
            <div class="item click" id="edPass"><div class="ic">${I.key}</div><div class="meta"><b>Ganti password</b><small>Disarankan berkala</small></div></div>
            ${u.admin ? `<div class="item click" id="goAdmin"><div class="ic">${I.shield}</div><div class="meta"><b>Dashboard admin</b><small>Hadiahkan Pro, kode, pengumuman</small></div></div>` : ''}
            <div class="item click" id="logoutBtn"><div class="ic" style="color:var(--danger)">${I.logout}</div><div class="meta"><b>Keluar</b><small>Dari perangkat ini</small></div></div>
          </div>
        </div>
      </div>
      <div class="section-title">Setelan</div>`;
    $('#rdForm').onsubmit = (e) => { e.preventDefault(); this.redeem($('#rdCode'), $('#rdErr'), e.submitter || $('#rdForm button')); };
    $('#edName').onclick = () => this.editName();
    $('#edPass').onclick = () => this.editPassword();
    $('#edMail').onclick = () => this.editEmail();
    const am = $('#addMail'); if (am) am.onclick = () => this.editEmail();
    $('#logoutBtn').onclick = () => this.logout();
    const ga = $('#goAdmin'); if (ga) ga.onclick = () => showView('v-admin');
    const bp = $('#buyPro'); if (bp) bp.onclick = () => Shop.open();
    if (window.Shop) Shop.renderCard();
  },

  async redeem(inp, errEl, btn, after) {
    const code = inp.value.trim();
    errEl.classList.add('hidden');
    if (!code) { inp.focus(); return; }
    busy(btn, true, '');
    try {
      const r = await apiPost('redeem', { token: this.token, code });
      this.setUser(r.user);
      const msg = r.days === -1 ? 'Pro selamanya aktif!' : `Pro +${r.days} hari aktif!`;
      if (after) { busy(btn, false); closeSheet(); toast(msg, 3000); setTimeout(after, 380); return; }
      inp.value = '';
      celebrate(msg);
    } catch (e) { busy(btn, false); errEl.textContent = e.message; errEl.classList.remove('hidden'); return; }
    busy(btn, false);
  },

  editName() {
    const u = this.user;
    openSheet(`<div class="sheet-head"><h2>Nama tampilan</h2><button class="icon-btn" onclick="closeSheet()">${I.x}</button></div>
      <form id="nmF"><input class="input" id="nmI" maxlength="40" value="${esc(u.name || '')}"><div class="err hidden" id="nmE"></div><button class="btn primary block" type="submit">Simpan</button></form>`);
    $('#nmF').onsubmit = async (e) => {
      e.preventDefault(); const btn = $('#nmF button'); busy(btn, true, 'Menyimpan…');
      try { this.setUser(await apiPost('profile', { token: this.token, name: $('#nmI').value })); closeSheet(); toast('Nama disimpan'); }
      catch (x) { busy(btn, false); $('#nmE').textContent = x.message; $('#nmE').classList.remove('hidden'); }
    };
  },

  editPassword() {
    openSheet(`<div class="sheet-head"><h2>Ganti password</h2><button class="icon-btn" onclick="closeSheet()">${I.x}</button></div>
      <form id="pwF"><label class="lbl">Password lama</label><input class="input" id="pwO" type="password" autocomplete="current-password">
      <label class="lbl">Password baru</label><input class="input" id="pwN" type="password" autocomplete="new-password" placeholder="Minimal 6 karakter">
      <div class="err hidden" id="pwE"></div><button class="btn primary block" type="submit">Ganti password</button></form>`);
    $('#pwF').onsubmit = async (e) => {
      e.preventDefault(); const btn = $('#pwF button'); busy(btn, true, 'Menyimpan…');
      try { this.setUser(await apiPost('profile', { token: this.token, oldPassword: $('#pwO').value, newPassword: $('#pwN').value })); closeSheet(); toast('Password diganti'); }
      catch (x) { busy(btn, false); $('#pwE').textContent = x.message; $('#pwE').classList.remove('hidden'); }
    };
  },

  open(mode = 'login', reason = '', after = null) {
    this._after = after;
    openSheet(`
      <div class="sheet-head"><h2></h2><button class="icon-btn" onclick="closeSheet()">${I.x}</button></div>
      <div class="auth-hero">${logoSvg('lg')}<h2 id="aTitle"></h2><p id="aSub"></p></div>
      ${reason ? `<div class="note warn" style="text-align:center;margin-top:12px">${esc(reason)}</div>` : ''}
      <div class="seg auth-tabs" id="aTabs"><button data-v="login">Masuk</button><button data-v="register">Daftar</button></div>
      <form id="aForm" autocomplete="on">
        <div data-m="register"><label class="lbl">Nama tampilan</label><input class="input" id="aName" maxlength="40" placeholder="Nama kamu" autocomplete="nickname"></div>
        <div data-m="login"><label class="lbl">Username atau email</label><input class="input" id="aId" placeholder="affan_01 atau nama@gmail.com" autocapitalize="off" autocomplete="username"></div>
        <div data-m="register"><label class="lbl">Username</label><input class="input" id="aUser" placeholder="contoh: affan_01" autocapitalize="off" autocomplete="username"></div>
        <div data-m="register reset"><label class="lbl">Email</label>
          <div class="input-wrap"><input class="input" id="aEmail" type="email" placeholder="nama@gmail.com" autocapitalize="off" autocomplete="email"><button type="button" class="inline-btn" id="aSend">Kirim kode</button></div>
          <div class="note" id="aSent"></div></div>
        <div data-m="register reset"><label class="lbl">Kode dari email</label><input class="input mono" id="aCode" inputmode="numeric" maxlength="6" placeholder="6 digit" autocomplete="one-time-code"></div>
        <label class="lbl" id="aPassL">Password</label>
        <div class="pw-wrap"><input class="input" id="aPass" type="password" placeholder="Minimal 6 karakter" autocomplete="current-password"><button type="button" id="aEye" aria-label="Tampilkan password">${I.eye}</button></div>
        <div data-m="login" style="text-align:right"><button type="button" class="link-btn" id="aForgot" style="margin-top:6px">Lupa password?</button></div>
        <div class="err hidden" id="aErr"></div>
        <button class="btn primary block" id="aGo" type="submit"></button>
        <div data-m="reset" style="text-align:center"><button type="button" class="link-btn" id="aBack">Kembali ke Masuk</button></div>
      </form>
      <div class="auth-foot">Password di-hash di server Tveis, tidak disimpan apa adanya. Email hanya dipakai untuk kode verifikasi & atur ulang password.</div>`);
    const err = (m) => { const e = $('#aErr'); e.textContent = m; e.classList.toggle('hidden', !m); };
    const setMode = (m) => {
      mode = m;
      $('#aTabs').classList.toggle('hidden', m === 'reset');
      $$('#aTabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === m));
      $$('#aForm [data-m]').forEach((el) => el.classList.toggle('hidden', !el.dataset.m.split(' ').includes(m)));
      $('#aTitle').textContent = { login: 'Selamat datang kembali', register: 'Buat akun Tveis', reset: 'Atur ulang password' }[m];
      $('#aSub').textContent = { login: 'Masuk dengan username atau email.', register: 'Gratis. Kode verifikasi dikirim ke emailmu.', reset: 'Kami kirim kode ke email akunmu.' }[m];
      $('#aPassL').textContent = m === 'reset' ? 'Password baru' : 'Password';
      $('#aPass').autocomplete = m === 'login' ? 'current-password' : 'new-password';
      $('#aGo').innerHTML = { login: `${I.login} Masuk`, register: `${I.star} Daftar sekarang`, reset: `${I.key} Simpan password baru` }[m];
      err('');
    };
    segment($('#aTabs'), setMode);
    setMode(mode);
    $('#aForgot').onclick = () => { const v = $('#aId').value.trim(); if (v.includes('@')) $('#aEmail').value = v; setMode('reset'); };
    $('#aBack').onclick = () => setMode('login');
    $('#aEye').onclick = () => { const p = $('#aPass'); const show = p.type === 'password'; p.type = show ? 'text' : 'password'; $('#aEye').innerHTML = show ? I.eyeOff : I.eye; };
    let cd = null;
    $('#aSend').onclick = async () => {
      const email = $('#aEmail').value.trim().toLowerCase(), btn = $('#aSend');
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) { err('Tulis alamat email yang benar dulu.'); return; }
      err(''); busy(btn, true, '');
      try {
        const r = await apiPost('sendCode', { email, purpose: mode === 'reset' ? 'reset' : 'register' });
        busy(btn, false);
        $('#aSent').innerHTML = `<span class="ok">Kode dikirim ke ${esc(r.to)}.</span> Cek juga folder Spam/Promosi.`;
        let t = 60; btn.disabled = true; clearInterval(cd);
        cd = setInterval(() => { btn.textContent = `${--t} dtk`; if (t <= 0) { clearInterval(cd); btn.disabled = false; btn.textContent = 'Kirim ulang'; } }, 1000);
        $('#aCode').focus();
      } catch (e) { busy(btn, false); err(e.message); }
    };
    $('#aForm').onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#aGo'); err('');
      const password = $('#aPass').value, email = $('#aEmail').value.trim().toLowerCase(), code = $('#aCode').value.trim();
      let action, body;
      if (mode === 'login') {
        const id = $('#aId').value.trim().toLowerCase();
        if (!id) return err('Isi username atau email.');
        action = 'login'; body = { username: id, password };
      } else if (mode === 'register') {
        const username = $('#aUser').value.trim().toLowerCase();
        if (!/^[a-z0-9_.]{3,20}$/.test(username)) return err('Username 3–20 karakter: huruf kecil, angka, titik, atau garis bawah.');
        if (!email) return err('Isi email lalu ketuk "Kirim kode".');
        if (!/^\d{6}$/.test(code)) return err('Masukkan 6 digit kode dari email.');
        action = 'register'; body = { username, password, email, code, name: $('#aName').value.trim() };
      } else {
        if (!email || !/^\d{6}$/.test(code)) return err('Isi email, ketuk "Kirim kode", lalu masukkan 6 digit kodenya.');
        action = 'resetPassword'; body = { email, code, password };
      }
      if (password.length < 6) return err('Password minimal 6 karakter.');
      busy(btn, true, { login: 'Masuk…', register: 'Mendaftar…', reset: 'Menyimpan…' }[mode]);
      try {
        const d = await apiPost(action, body);
        clearInterval(cd);
        this.set(d);
        busy(btn, false);
        closeSheet();
        toast(mode === 'login' ? `Hai, ${d.user.name}!` : mode === 'register' ? `Akun dibuat. Selamat datang, ${d.user.name}!` : 'Password baru disimpan, kamu sudah masuk');
        const fn = this._after; this._after = null;
        if (fn) setTimeout(fn, 350);
      } catch (ex) { busy(btn, false); err(ex.message); }
    };
    setTimeout(() => { const f = mode === 'login' ? $('#aId') : $('#aName'); f && f.focus(); }, 350);
  },

  editEmail() {
    const u = this.user;
    openSheet(`<div class="sheet-head"><h2>${u.email ? 'Ganti email' : 'Tambahkan email'}</h2><button class="icon-btn" onclick="closeSheet()">${I.x}</button></div>
      <div class="note">Email dipakai untuk atur ulang password kalau kamu lupa. Kami kirim kode 6 digit untuk memastikan email itu milikmu.</div>
      <form id="emF"><label class="lbl">Email</label>
        <div class="input-wrap"><input class="input" id="emE" type="email" placeholder="nama@gmail.com" autocapitalize="off"><button type="button" class="inline-btn" id="emS">Kirim kode</button></div>
        <div class="note" id="emN"></div>
        <label class="lbl">Kode dari email</label><input class="input mono" id="emC" inputmode="numeric" maxlength="6" placeholder="6 digit">
        <div class="err hidden" id="emErr"></div><button class="btn primary block" type="submit">Verifikasi email</button></form>`);
    const err = (m) => { $('#emErr').textContent = m; $('#emErr').classList.toggle('hidden', !m); };
    $('#emS').onclick = async () => {
      const b = $('#emS'); busy(b, true, ''); err('');
      try { const r = await apiPost('sendCode', { email: $('#emE').value, purpose: 'link', token: this.token }); $('#emN').innerHTML = `<span class="ok">Kode dikirim ke ${esc(r.to)}.</span> Cek juga folder Spam.`; }
      catch (e) { err(e.message); }
      busy(b, false);
    };
    $('#emF').onsubmit = async (e) => {
      e.preventDefault(); const b = $('#emF button[type=submit]'); busy(b, true, 'Memverifikasi…'); err('');
      try { this.setUser(await apiPost('linkEmail', { token: this.token, email: $('#emE').value, code: $('#emC').value })); closeSheet(); toast('Email terverifikasi'); }
      catch (x) { busy(b, false); err(x.message); }
    };
  },

  async logout() {
    const t = this.token;
    this.clear();
    toast('Kamu sudah keluar');
    try { if (t) await api('logout', { token: t }); } catch {}
  },

  async verify() {
    if (!this.token || !backendUrl()) return;
    try { const u = await api('me'); store.set('auth', { token: this.token, user: u }); if (u.settings) store.set('info', u.settings); this.render(); if (u.admin && u.pendingOrders) toast(`${u.pendingOrders} pesanan menunggu konfirmasi`, 3500); } catch (e) { /* Auth.expired dipanggil otomatis bila token tidak valid */ }
  }
};

/* pengumuman dari admin */
async function loadInfo() {
  if (!backendUrl()) return;
  try { store.set('info', await api('info')); Auth.render(); } catch {}
}
function renderAnnounce() {
  const info = store.get('info', null), a = info && info.announce, el = $('#announce');
  if (!a || store.get('annHidden', 0) === a.id) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="announce ${esc(a.type)}">${a.type === 'warn' ? I.info : a.type === 'promo' ? I.gift : I.megaphone}<p>${esc(a.text)}</p><button aria-label="Tutup">${I.x}</button></div>`;
  $('button', el).onclick = () => { store.set('annHidden', a.id); el.innerHTML = ''; };
}

function celebrate(msg) {
  openSheet(`<div class="lock-card" style="margin:0;box-shadow:none;border:0;background:none"><div class="lk gold">${I.crown}</div><h3>${esc(msg)}</h3>
    <p>Semua alat Pro sekarang terbuka. Selamat menikmati!</p>
    <div class="perks gold" style="max-width:340px;margin-left:auto;margin-right:auto">${PRO_PERKS.map((p) => `<div>${I.okc}${p}</div>`).join('')}</div>
    <button class="btn gold block" onclick="closeSheet()">Mantap</button></div>`);
}

function lockCard(title, text, perks = MEMBER_PERKS) {
  return `<div class="lock-card"><div class="lk">${I.lock}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>
    <div class="perks" style="max-width:360px;margin-left:auto;margin-right:auto">${perks.map((p) => `<div>${I.okc}${p}</div>`).join('')}</div>
    <div class="row" style="margin-top:16px;max-width:360px;margin-left:auto;margin-right:auto"><button class="btn primary" data-lk="login">${I.login} Masuk</button><button class="btn" data-lk="register">Daftar gratis</button></div></div>`;
}
function bindLockCard(root) { $$('[data-lk]', root).forEach((b) => (b.onclick = () => Auth.open(b.dataset.lk))); }

/* Jalankan fn hanya bila sudah login; kalau belum, buka login lalu lanjutkan otomatis. */
function requireLogin(featureName, fn) {
  if (Auth.user) return fn();
  Auth.open('login', `"${featureName}" khusus member. Masuk atau daftar gratis dulu.`, fn);
}
/* Jalankan fn hanya bila Pro; kalau belum, tawarkan tukar kode hadiah. */
function requirePro(featureName, fn) {
  if (Auth.isPro) return fn();
  if (!Auth.user) return Auth.open('login', `"${featureName}" adalah fitur Pro. Masuk dulu, lalu tukar kode hadiah.`, () => requirePro(featureName, fn));
  openSheet(`<div class="sheet-head"><h2></h2><button class="icon-btn" onclick="closeSheet()">${I.x}</button></div>
    <div class="lock-card" style="margin:0;box-shadow:none;border:0;background:none;padding-top:0">
      <div class="lk gold">${I.crown}</div><h3>${esc(featureName)} khusus Pro</h3>
      <p>Beli Pro pakai QRIS (ShopeePay, GoPay, DANA, m-banking), atau tukar kode hadiah dari admin.</p>
      <div class="perks gold" style="max-width:340px;margin-left:auto;margin-right:auto">${PRO_PERKS.map((p) => `<div>${I.okc}${p}</div>`).join('')}</div>
    </div>
    <button class="btn gold block" id="upBuy">${I.crown} Lihat harga &amp; beli Pro</button>
    <label class="lbl">Punya kode hadiah?</label>
    <form class="redeem" id="upF"><input class="input" id="upC" placeholder="TVEIS-XXXX-XXXX" autocomplete="off" autocapitalize="characters"><button class="btn gold" type="submit">${I.gift}Tukar</button></form>
    <div class="err hidden" id="upE"></div>`);
  $('#upBuy').onclick = () => Shop.open();
  $('#upF').onsubmit = (e) => { e.preventDefault(); Auth.redeem($('#upC'), $('#upE'), $('#upF button'), fn); };
}
window.requireLogin = requireLogin;
window.requirePro = requirePro;

$('#acctBtn').addEventListener('click', () => (Auth.user ? showView('v-acct') : Auth.open('login')));

/* =========================================================
 * SETELAN
 * ========================================================= */
async function checkUpdate() {
  const ver = IS_APP && Native.version ? Native.version() : 'web';
  $('#about').innerHTML = `<div class="about"><span class="logo-mark">${logoSvg()}</span><div><b>Tveis${IS_APP ? ' ' + esc(ver) : ''}</b><small>${IS_APP ? 'Aplikasi Android' : 'Versi web'} · ${(window.TOOLS || []).length} alat</small></div></div>
    <div class="kv" style="margin-top:12px"><div><span>Dibuat oleh</span><b>Affandi Ahnaf Bahtiar</b></div><div><span>Status server</span><b class="${backendUrl() ? 'ok' : 'err'}" style="margin:0">${backendUrl() ? 'Terhubung' : 'Belum siap'}</b></div></div>`;
  if (!IS_APP) return;
  try {
    const r = await httpJson(`https://api.github.com/repos/${REPO}/releases/latest`);
    const latest = (r.tag_name || '').replace(/^v/, '');
    const num = (s) => s.split('.').map(Number);
    const [a, b] = [num(latest), num(ver)];
    const newer = a.some((x, i) => (x || 0) > (b[i] || 0) && a.slice(0, i).every((y, k) => y === (b[k] || 0)));
    if (latest && newer) {
      const apk = (r.assets || []).find((x) => /\.apk$/.test(x.name));
      const btn = $('#updBtn');
      btn.classList.remove('hidden'); btn.classList.add('primary');
      btn.innerHTML = `${I.download} Perbarui ke ${esc(latest)}`;
      btn.onclick = () => (apk ? saveUrl(apk.browser_download_url, apk.name) : openExternal(r.html_url));
      toast('Versi baru Tveis tersedia (lihat Setelan)', 3500);
    }
  } catch {}
}

/* ---------- link yang dibagikan dari aplikasi lain (Android) ---------- */
window.tveisShared = (text) => {
  const m = String(text || '').match(/https?:\/\/\S+/);
  if (!m) return;
  showView('v-dl'); $('#dlUrl').value = m[0]; runDownload(m[0]);
};
window.tveisBack = () => {
  if ($('#sheet').classList.contains('on')) { closeSheet(); return true; }
  if (!$('#v-dl').classList.contains('on')) { showView('v-dl'); return true; }
  return false;
};

/* ---------- mulai ---------- */
(async function init() {
  hydrateIcons();
  applyTheme(theme);
  renderHistory();
  Auth.render();
  const v = store.get('view', 'v-dl'); showView($('#' + v) ? v : 'v-dl');
  await loadConfig();
  Auth.verify().then(() => { if (!Auth.user) loadInfo(); });
  checkUpdate();
  const q = new URLSearchParams(location.search).get('url');
  if (q) window.tveisShared(q);
  if (IS_APP && Native.pendingShare) { const s = Native.pendingShare(); if (s) window.tveisShared(s); }
  if ('serviceWorker' in navigator && !IS_APP && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
