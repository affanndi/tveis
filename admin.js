/* =========================================================
 * TVEIS — dashboard admin
 * Semua aksi lewat POST {action:'admin', token, op, ...}
 * ========================================================= */
'use strict';

const adm = (op, body = {}) => apiPost('admin', { token: Auth.token, op, ...body });
const ago = (t) => {
  if (!t) return 'belum pernah';
  const s = (Date.now() - t) / 1000;
  if (s < 90) return 'baru saja';
  if (s < 3600) return Math.round(s / 60) + ' mnt lalu';
  if (s < 86400) return Math.round(s / 3600) + ' jam lalu';
  if (s < 86400 * 30) return Math.round(s / 86400) + ' hari lalu';
  return fmtDate(t);
};
const GIFT_OPTS = [[7, '7 hari'], [30, '30 hari'], [90, '3 bulan'], [365, '1 tahun'], [-1, 'Selamanya']];
const durText = (d) => (+d === -1 ? 'selamanya' : `${d} hari`);

const Admin = {
  tab: 'overview',
  q: '',
  filter: 'all',

  init() {
    segment($('#admTabs'), (v) => { this.tab = v; this.load(); });
    document.addEventListener('tveis:view', (e) => { if (e.detail === 'v-admin') this.load(); });
  },

  body(html) { $('#admBody').innerHTML = html; hydrateIcons($('#admBody')); },
  fail(e) { this.body(`<div class="card"><div class="err" style="margin:0">${esc(e.message)}</div><button class="btn block" id="admRetry">${I.refresh} Coba lagi</button></div>`); $('#admRetry').onclick = () => this.load(); },

  async load() {
    if (!(Auth.user && Auth.user.admin)) return;
    this.body('<div class="skeleton"></div><div class="skeleton" style="height:200px"></div>');
    try { await this[this.tab](); } catch (e) { this.fail(e); }
  },

  /* ---------------- Ringkasan ---------------- */
  async overview() {
    const d = await adm('stats'), c = d.counts, st = d.settings || {};
    const max = Math.max(1, ...d.signups.map((x) => x.n));
    const pct = Math.round(d.storage.used / d.storage.limit * 100);
    const tile = (ic, label, v, sub) => `<div class="tile"><small>${I[ic]}${label}</small><b>${fmtNum(v)}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
    this.body(`
      <div class="tiles">
        ${tile('users', 'Total pengguna', c.total, `+${c.new7} minggu ini`)}
        ${tile('crown', 'Pengguna Pro', c.pro, c.total ? Math.round(c.pro / c.total * 100) + '% dari total' : '')}
        ${tile('chart', 'Aktif 7 hari', c.active7, `${c.active1} aktif hari ini`)}
        ${tile('ticket', 'Kode aktif', c.codes, `${c.admin} admin · ${c.banned} nonaktif`)}
      </div>
      ${c.orders ? `<div class="announce warn click-ann" data-go="orders" style="margin-top:12px;cursor:pointer">${I.scan}<p><b>${c.orders} pesanan menunggu konfirmasi.</b> Ketuk untuk cek pembayaran.</p></div>` : ''}
      ${st.promoUntil > Date.now() ? `<div class="announce promo" style="margin-top:12px">${I.gift}<p><b>Promo Pro untuk semua aktif</b> sampai ${fmtDate(st.promoUntil)}.</p></div>` : ''}
      <div class="grid-2" style="margin-top:12px">
        <div class="card">
          <div class="card-h">${I.chart}<b>Pendaftar baru · 14 hari</b></div>
          <div class="bars">${d.signups.map((x) => `<div class="b"><i style="height:${x.n ? Math.max(4, x.n / max * 100) : 0}%"></i><span class="tt">${new Date(x.d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}: <b>${x.n}</b></span></div>`).join('')}</div>
          <div class="bars-x"><span>${new Date(d.signups[0].d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</span><span>hari ini</span></div>
        </div>
        <div class="card">
          <div class="card-h">${I.gift}<b>Aksi cepat</b></div>
          <div class="files">
            <div class="item click" data-go="gift"><div class="ic">${I.crown}</div><div class="meta"><b>Hadiahkan Pro ke pengguna</b><small>Cari username lalu pilih durasi</small></div></div>
            <div class="item click" data-go="code"><div class="ic">${I.ticket}</div><div class="meta"><b>Buat kode hadiah</b><small>Bagikan ke teman / giveaway</small></div></div>
            <div class="item click" data-go="ann"><div class="ic">${I.megaphone}</div><div class="meta"><b>Pengumuman</b><small>${st.announce ? esc(st.announce.text.slice(0, 50)) : 'Belum ada'}</small></div></div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-h">${I.users}<b>Pendaftar terbaru</b><span class="grow"></span><button class="link-btn" style="margin:0" data-go="users">Lihat semua</button></div>
        <div class="files">${d.recent.map((u) => this.userRow(u)).join('') || '<div class="empty">Belum ada pengguna.</div>'}</div>
      </div>
      <div class="card">
        <div class="card-h">${I.server}<b>Penyimpanan server</b><span class="grow"></span><small style="color:var(--muted)">${fmtSize(d.storage.used)} / ${fmtSize(d.storage.limit)}</small></div>
        <div class="meter ${pct > 80 ? 'hot' : ''}"><div style="width:${Math.min(100, pct)}%"></div></div>
        <div class="note">Script Properties Apps Script dibatasi ±500 KB (cukup untuk ±1.000 akun). ${fmtNum(c.tokens)} sesi login tersimpan.</div>
        <button class="btn sm" id="cleanTok" style="margin-top:10px">${I.trash} Bersihkan sesi kedaluwarsa</button>
      </div>`);
    this.bindUserRows(d.recent);
    $$('#admBody [data-go]').forEach((el) => (el.onclick = () => {
      const g = el.dataset.go;
      if (g === 'orders') this.switchTab('orders');
      else if (g === 'users' || g === 'gift') this.switchTab('users', g === 'gift');
      else if (g === 'code') this.switchTab('codes', true);
      else this.switchTab('settings');
    }));
    $('#cleanTok').onclick = async (e) => { const b = e.currentTarget; busy(b, true, ''); try { const r = await adm('cleanup'); toast(`${r.removed} sesi dihapus`); } catch (x) { toast(x.message); } busy(b, false); };
  },

  switchTab(tab, focus) {
    $$('#admTabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === tab));
    this.tab = tab; this._focus = focus; this.load();
  },

  userRow(u) {
    const tags = [];
    if (u.admin) tags.push(`<span class="badge admin">ADMIN</span>`);
    else if (u.pro && u.proSource !== 'promo') tags.push(`<span class="badge pro">${I.crown}PRO</span>`);
    if (u.banned) tags.push('<span class="badge bad">NONAKTIF</span>');
    return `<div class="item click user-row ${u.banned ? 'banned' : ''}" data-u="${esc(u.username)}"><div class="av">${esc((u.name || u.username).charAt(0).toUpperCase())}</div>
      <div class="meta"><b>${esc(u.name)} <span style="color:var(--muted);font-weight:500">@${esc(u.username)}</span></b>
      <small>${u.email ? esc(u.email) + ' · ' : ''}${u.admin ? 'Admin' : u.pro && u.proSource !== 'promo' ? (u.proUntil === -1 ? 'Pro selamanya' : 'Pro s/d ' + fmtDate(u.proUntil)) : 'Gratis'} · aktif ${ago(u.lastSeen)}</small></div>
      <div class="tags">${tags.join('')}</div></div>`;
  },
  bindUserRows(list) {
    $$('#admBody [data-u]').forEach((el) => (el.onclick = () => this.userSheet(list.find((x) => x.username === el.dataset.u))));
  },


  /* ---------------- Pembayaran ---------------- */
  oFilter: 'pending',
  async orders() {
    const d = await adm('orders', { filter: this.oFilter }), st = d.stats;
    const tile = (ic, label, v, sub) => `<div class="tile"><small>${I[ic]}${label}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
    this.body(`<div class="tiles">
        ${tile('scan', 'Menunggu', st.pending, `${st.claimed} bilang sudah bayar`)}
        ${tile('chart', 'Pendapatan bulan ini', rupiah(st.revenueMonth), '')}
        ${tile('crown', 'Total pendapatan', rupiah(st.revenue), `${st.paidCount} pembelian`)}
      </div>
      <div class="card" style="margin-top:12px">
        <div class="card-h">${I.ticket}<b>Pesanan</b><span class="grow"></span><button class="btn sm" id="oRef">${I.refresh}</button></div>
        <div class="filter-chips" id="oF">${[['pending', 'Menunggu'], ['paid', 'Lunas'], ['all', 'Semua']].map(([v, l]) => `<button data-f="${v}" class="${v === this.oFilter ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="note">Cocokkan <b>nominal persis</b> (termasuk 3 digit kode unik) dengan mutasi di aplikasi ShopeePay / ShopeePay Partner, lalu ketuk <b>Konfirmasi</b>. Pro langsung aktif di akun pembeli.</div>
        <div class="files" style="margin-top:12px">${d.orders.map((o) => this.orderRow(o)).join('') || '<div class="empty">Tidak ada pesanan.</div>'}</div>
      </div>`);
    $$('#oF button').forEach((b) => (b.onclick = () => { this.oFilter = b.dataset.f; this.load(); }));
    $('#oRef').onclick = () => this.load();
    $$('#admBody [data-ok]').forEach((b) => (b.onclick = async () => {
      const o = d.orders.find((x) => x.id === b.dataset.ok);
      if (!confirm2(`Sudah terima ${rupiah(o.amount)} dari @${o.username}?\nPro ${durText(o.days)} akan langsung aktif.`)) return;
      busy(b, true, '');
      try { await adm('orderConfirm', { id: o.id }); toast(`Lunas · Pro @${o.username} aktif`); Auth.verify(); this.load(); } catch (e) { busy(b, false); toast(e.message); }
    }));
    $$('#admBody [data-no]').forEach((b) => (b.onclick = async () => {
      const r = prompt('Alasan menolak (opsional, dilihat pembeli):', 'Pembayaran tidak ditemukan');
      if (r == null) return;
      try { await adm('orderReject', { id: b.dataset.no, reason: r }); toast('Pesanan ditolak'); Auth.verify(); this.load(); } catch (e) { toast(e.message); }
    }));
    $$('#admBody [data-cpa]').forEach((b) => (b.onclick = () => copyText(b.dataset.cpa)));
  },
  orderRow(o) {
    const now = Date.now(), expired = o.status === 'pending' && !o.claimed && o.expires < now;
    const status = o.status === 'paid' ? `<span class="badge ok">LUNAS</span>` : o.status === 'pending' ? (o.claimed ? '<span class="badge promo">SUDAH BAYAR?</span>' : expired ? '<span class="badge bad">KEDALUWARSA</span>' : '<span class="badge">BELUM BAYAR</span>') : `<span class="badge bad">${esc((ST_LABEL[o.status] || o.status).toUpperCase())}</span>`;
    return `<div class="order-row ${o.claimed && o.status === 'pending' ? 'hot' : ''}">
      <div class="o-top"><div class="o-amt"><b>${rupiah(o.amount)}</b><button class="btn sm" data-cpa="${o.amount}" title="Salin nominal">${I.copy}</button></div>${status}</div>
      <div class="o-meta">@${esc(o.username)} · ${esc(o.planName)}${o.flash ? ' · flash sale' : ''} · kode unik <b>${o.unique}</b></div>
      <div class="o-meta">${esc(o.id)} · ${new Date(o.created).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${o.claimed ? ' · klaim bayar ' + ago(o.claimedAt) : ''}${o.paidAt ? ' · dikonfirmasi @' + esc(o.by) + ' ' + ago(o.paidAt) : ''}${o.reason ? ' · ' + esc(o.reason) : ''}</div>
      ${o.status === 'pending' ? `<div class="row" style="margin-top:10px"><button class="btn sm gold" data-ok="${esc(o.id)}">${I.check} Konfirmasi lunas</button><button class="btn sm danger" data-no="${esc(o.id)}" style="flex:none;min-width:0">${I.ban} Tolak</button></div>` : ''}
    </div>`;
  },

  /* ---------------- Harga & flash sale ---------------- */
  async pricing() {
    const sh = await adm('shopGet');
    let plans = sh.plans.map((p) => ({ ...p }));
    const fl = sh.flash || {};
    const toLocal = (t) => { if (!t) return ''; const d = new Date(t - new Date().getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16); };
    const flashOn = fl.on && (!fl.until || fl.until > Date.now());
    this.body(`<div class="card">
        <div class="switch-row" style="padding-top:0"><div><b>Toko Pro aktif</b><small>Matikan untuk menutup pembelian sementara</small></div><input type="checkbox" id="shOn" ${sh.enabled !== false ? 'checked' : ''}></div>
        <div class="switch-row"><div><b>Email saya saat ada yang bayar</b><small>Dikirim ke email akun Google pemilik Apps Script</small></div><input type="checkbox" id="shNt" ${sh.notify !== false ? 'checked' : ''}></div>
      </div>
      <div class="card">
        <div class="card-h">${I.crown}<b>Paket & harga</b><span class="grow"></span><button class="btn sm" id="pAdd">${I.plus} Paket</button></div>
        <div class="note">Harga flash sale dipakai hanya saat flash sale aktif. Kosongkan/0 bila paket itu tidak ikut flash sale.</div>
        <div id="pList"></div>
        <button class="btn primary block" id="pSave">Simpan harga</button>
      </div>
      <div class="card">
        <div class="card-h">${I.sparkle}<b>Flash sale</b><span class="grow"></span>${flashOn ? '<span class="badge ok">AKTIF</span>' : '<span class="badge">MATI</span>'}</div>
        <div class="row"><div><label class="lbl">Nama</label><input class="input" id="fLabel" value="${esc(fl.label || 'Flash sale')}" maxlength="40"></div></div>
        <div class="row">
          <div><label class="lbl">Mulai (opsional)</label><input class="input" type="datetime-local" id="fStart" value="${toLocal(fl.start)}"></div>
          <div><label class="lbl">Berakhir</label><input class="input" type="datetime-local" id="fUntil" value="${toLocal(fl.until)}"></div>
        </div>
        <div class="quick" style="grid-template-columns:repeat(4,1fr)">${[[3, '3 jam'], [24, '1 hari'], [72, '3 hari'], [168, '7 hari']].map(([h, l]) => `<button class="btn sm" data-fh="${h}">${l}</button>`).join('')}</div>
        <div class="row" style="margin-top:12px"><button class="btn gold" id="fOn">${I.sparkle} ${flashOn ? 'Perbarui flash sale' : 'Mulai flash sale'}</button>${flashOn ? `<button class="btn danger" id="fOff" style="flex:none;min-width:0">Akhiri</button>` : ''}</div>
      </div>
      <div class="card">
        <div class="card-h">${I.scan}<b>QRIS pembayaran</b></div>
        <div class="note">Merchant: <b>${esc((sh.qris.match(/5802ID59(\d\d)/) && sh.qris.substr(sh.qris.indexOf('5802ID59') + 10, +sh.qris.match(/5802ID59(\d\d)/)[1])) || '-')}</b>. Untuk mengganti, unggah gambar QRIS statis baru (bukan QR bernominal).</div>
        <label class="drop" style="margin-top:10px">${I.upload}<b>Unggah gambar QRIS</b><input type="file" id="qIn" accept="image/*"></label>
        <textarea class="input mono" id="qTx" rows="3" style="margin-top:10px;font-size:12px">${esc(sh.qris)}</textarea>
        <button class="btn block" id="qSave">Simpan QRIS</button>
      </div>`);
    const draw = () => {
      $('#pList').innerHTML = plans.map((p, i) => `<div class="plan-edit">
        <div class="row"><div style="flex:2"><label class="lbl">Nama paket</label><input class="input" data-k="name" data-ix="${i}" value="${esc(p.name)}"></div>
          <div><label class="lbl">Durasi</label><select class="input" data-k="days" data-ix="${i}">${[[1, '1 hari'], [3, '3 hari'], [7, '7 hari'], [14, '14 hari'], [30, '30 hari'], [60, '2 bulan'], [90, '3 bulan'], [180, '6 bulan'], [365, '1 tahun'], [-1, 'Selamanya']].map(([d, l]) => `<option value="${d}" ${+p.days === d ? 'selected' : ''}>${l}</option>`).join('')}${[1, 3, 7, 14, 30, 60, 90, 180, 365, -1].includes(+p.days) ? '' : `<option value="${p.days}" selected>${p.days} hari</option>`}</select></div></div>
        <div class="row"><div><label class="lbl">Harga normal</label><input class="input" type="number" min="1000" step="500" data-k="price" data-ix="${i}" value="${p.price}"></div>
          <div><label class="lbl">Harga flash sale</label><input class="input" type="number" min="0" step="500" data-k="flashPrice" data-ix="${i}" value="${p.flashPrice || ''}" placeholder="tidak ikut"></div></div>
        <div class="row" style="align-items:center;margin-top:8px"><label class="check" style="margin:0"><input type="checkbox" data-k="best" data-ix="${i}" ${p.best ? 'checked' : ''}> Label "Paling laris"</label><label class="check" style="margin:0"><input type="checkbox" data-k="hidden" data-ix="${i}" ${p.hidden ? 'checked' : ''}> Sembunyikan</label><button class="btn sm danger" data-rm="${i}" style="flex:none;min-width:0">${I.trash}</button></div>
      </div>`).join('');
      $$('#pList [data-k]').forEach((el) => (el.onchange = () => { const p = plans[+el.dataset.ix], k = el.dataset.k; p[k] = el.type === 'checkbox' ? el.checked : ['name'].includes(k) ? el.value : +el.value; }));
      $$('#pList [data-rm]').forEach((b) => (b.onclick = () => { if (plans.length < 2) return toast('Minimal satu paket'); plans.splice(+b.dataset.rm, 1); draw(); }));
    };
    draw();
    const save = async (body, msg) => { try { await adm('shopSave', body); toast(msg); Shop.load().then(() => Shop.renderCard()); loadInfo(); this.load(); } catch (e) { toast(e.message, 3500); } };
    $('#pAdd').onclick = () => { plans.push({ name: 'Pro 14 hari', days: 14, price: 8000, flashPrice: 0 }); draw(); };
    $('#pSave').onclick = () => save({ plans }, 'Harga disimpan');
    $('#shOn').onchange = () => save({ enabled: $('#shOn').checked }, $('#shOn').checked ? 'Toko dibuka' : 'Toko ditutup');
    $('#shNt').onchange = () => save({ notify: $('#shNt').checked }, 'Disimpan');
    $$('[data-fh]').forEach((b) => (b.onclick = () => { $('#fStart').value = ''; $('#fUntil').value = toLocal(Date.now() + +b.dataset.fh * 36e5); }));
    $('#fOn').onclick = () => {
      const until = $('#fUntil').value ? new Date($('#fUntil').value).getTime() : 0, start = $('#fStart').value ? new Date($('#fStart').value).getTime() : 0;
      if (until && until < Date.now()) return toast('Waktu berakhir sudah lewat');
      if (!plans.some((p) => p.flashPrice > 0 && p.flashPrice < p.price)) return toast('Isi harga flash sale di paket dulu, lalu simpan harga');
      save({ flash: { on: true, label: $('#fLabel').value, until, start } }, 'Flash sale aktif');
    };
    const fo = $('#fOff'); if (fo) fo.onclick = () => save({ flash: { on: false, label: $('#fLabel').value, until: 0 } }, 'Flash sale diakhiri');
    $('#qIn').onchange = async () => {
      const f = $('#qIn').files[0]; if (!f) return;
      try {
        const img = await loadImage(f); let text = null;
        if ('BarcodeDetector' in window) { try { const r = await new BarcodeDetector({ formats: ['qr_code'] }).detect(img); if (r[0]) text = r[0].rawValue; } catch {} }
        if (!text) { await loadLib('jsqr'); const c = document.createElement('canvas'), k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight)); c.width = img.naturalWidth * k; c.height = img.naturalHeight * k; const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height); const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); if (r) text = r.data; }
        if (!text || !/^000201/.test(text)) throw new Error('Bukan QRIS yang valid');
        if (/010212/.test(text.slice(0, 12))) throw new Error('Ini QRIS bernominal (dinamis). Pakai QRIS statis dari stiker/merchant.');
        $('#qTx').value = text; toast('QRIS terbaca, ketuk Simpan QRIS');
      } catch (e) { toast(e.message, 3500); }
    };
    $('#qSave').onclick = () => save({ qris: $('#qTx').value.trim() }, 'QRIS disimpan');
  },


  /* ---------------- Fitur: atur gratis / member / Pro ---------------- */
  async features() {
    const s = (await adm('stats')).settings || {};
    const acc = { ...(s.access || {}) };
    const LV = [['free', 'Gratis'], ['member', 'Member'], ['pro', 'Pro']];
    const row = (id, name, desc, def, icon, color) => {
      const cur = acc[id] || def;
      return `<div class="feat-row"><div class="ti" style="--c:${color || 'var(--grad)'}">${I[icon] || I.grid}</div><div class="meta"><b>${esc(name)}</b><small>${esc(desc)}</small></div>
        <div class="seg lv" data-id="${id}" data-def="${def}">${LV.map(([v, l]) => `<button data-v="${v}" class="${cur === v ? 'on' : ''} ${v}">${l}</button>`).join('')}</div></div>`;
    };
    const cats = TOOL_CATS.map(([g, label]) => `<div class="section-title">${label}</div>${TOOLS.filter((t) => t.g === g).map((t) => row(t.id, t.n, t.d, t.lv || 'free', t.i, t.c)).join('')}`).join('');
    this.body(`<div class="card">
        <div class="card-h">${I.lock}<b>Atur akses fitur</b></div>
        <div class="note"><b>Gratis</b> = semua orang tanpa login · <b>Member</b> = wajib masuk akun · <b>Pro</b> = khusus pengguna Pro. Perubahan berlaku untuk semua pengguna setelah disimpan.</div>
        <div class="filter-chips" style="flex-wrap:wrap;margin-top:12px"><button id="allFree">Semua gratis</button><button id="allDef">Kembalikan bawaan</button></div>
        <div class="section-title">Halaman utama</div>
        ${FEATURES.map((f) => row(f.id, f.n, f.d, f.def, f.id === 'download' ? 'download' : 'search')).join('')}
        ${cats}
        <button class="btn primary block feat-save" id="fSave">Simpan pengaturan akses</button>
      </div>`);
    const paint = () => $$('#admBody .seg.lv').forEach((sg) => { const cur = acc[sg.dataset.id] || sg.dataset.def; $$('button', sg).forEach((b) => b.classList.toggle('on', b.dataset.v === cur)); });
    $$('#admBody .seg.lv button').forEach((b) => (b.onclick = () => { const sg = b.parentElement; acc[sg.dataset.id] = b.dataset.v; paint(); }));
    $('#allFree').onclick = () => { $$('#admBody .seg.lv').forEach((sg) => (acc[sg.dataset.id] = 'free')); paint(); toast('Belum disimpan, ketuk Simpan'); };
    $('#allDef').onclick = () => { Object.keys(acc).forEach((k) => delete acc[k]); paint(); };
    $('#fSave').onclick = async () => {
      const b = $('#fSave'); busy(b, true, 'Menyimpan…');
      const clean = {}; $$('#admBody .seg.lv').forEach((sg) => { const v = acc[sg.dataset.id]; if (v && v !== sg.dataset.def) clean[sg.dataset.id] = v; });
      try { await adm('settings', { access: clean }); await loadInfo(); toast('Akses fitur disimpan'); } catch (e) { toast(e.message); }
      busy(b, false);
    };
  },

  /* ---------------- Pengguna ---------------- */
  async users() {
    this.body(`<div class="card">
        <div class="input-wrap"><span class="lead-ic">${I.search}</span><input class="input" id="uQ" placeholder="Cari username, nama, atau email…" value="${esc(this.q)}" autocomplete="off"></div>
        <div class="filter-chips" id="uF">${[['all', 'Semua'], ['pro', 'Pro'], ['free', 'Gratis'], ['admin', 'Admin'], ['banned', 'Nonaktif']].map(([v, l]) => `<button data-f="${v}" class="${v === this.filter ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="note" id="uN"></div>
        <div class="files" id="uL"><div class="skeleton" style="height:60px"></div></div>
      </div>
      <div class="card">
        <div class="card-h">${I.gift}<b>Hadiah Pro massal</b></div>
        <div class="note">Tambahkan masa Pro ke <b>semua</b> akun aktif sekaligus (mis. hadiah ulang tahun aplikasi).</div>
        <div class="row" style="margin-top:10px"><select class="input" id="gaD"><option value="3">3 hari</option><option value="7" selected>7 hari</option><option value="30">30 hari</option></select><button class="btn gold" id="gaGo" style="flex:none">${I.gift} Hadiahkan</button></div>
      </div>`);
    let t;
    const fetchList = async () => {
      try {
        const r = await adm('users', { q: this.q, filter: this.filter });
        $('#uN').textContent = `${r.total} pengguna${r.total > r.users.length ? ` · menampilkan ${r.users.length}` : ''}`;
        $('#uL').innerHTML = r.users.map((u) => this.userRow(u)).join('') || '<div class="empty">Tidak ada yang cocok.</div>';
        this.bindUserRows(r.users);
      } catch (e) { $('#uL').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    };
    $('#uQ').oninput = () => { this.q = $('#uQ').value.trim(); clearTimeout(t); t = setTimeout(fetchList, 350); };
    $$('#uF button').forEach((b) => (b.onclick = () => { this.filter = b.dataset.f; $$('#uF button').forEach((x) => x.classList.toggle('on', x === b)); fetchList(); }));
    $('#gaGo').onclick = async () => {
      const d = $('#gaD').value;
      if (!confirm2(`Hadiahkan Pro ${d} hari ke semua pengguna?`)) return;
      const b = $('#gaGo'); busy(b, true, '');
      try { const r = await adm('giftAll', { days: +d }); toast(`Pro ${d} hari dihadiahkan ke ${r.count} akun`); fetchList(); } catch (e) { toast(e.message); }
      busy(b, false);
    };
    if (this._focus) { this._focus = false; setTimeout(() => $('#uQ') && $('#uQ').focus(), 50); }
    fetchList();
  },

  userSheet(u) {
    if (!u) return;
    const me = Auth.user.username === u.username;
    openSheet(`<div class="sheet-head"><h2>@${esc(u.username)}</h2><button class="icon-btn" onclick="closeSheet()">${I.x}</button></div>
      <div class="plan-top"><div class="big">${esc((u.name || u.username).charAt(0).toUpperCase())}</div>
        <div class="who"><b>${esc(u.name)} ${u.admin ? '<span class="badge admin">ADMIN</span>' : u.pro && u.proSource !== 'promo' ? `<span class="badge pro">${I.crown}PRO</span>` : '<span class="badge">GRATIS</span>'}${u.banned ? '<span class="badge bad">NONAKTIF</span>' : ''}</b>
        <small>${u.email ? esc(u.email) + (u.emailVerified ? ' ✓' : ' (belum verifikasi)') : 'Belum ada email'}<br>Daftar ${u.created ? fmtDate(u.created) : '-'} · aktif ${ago(u.lastSeen)}</small></div></div>
      <div class="plan-meter">${I.crown}<div><b>${u.admin ? 'Admin selalu Pro' : u.personalPro === -1 ? 'Pro selamanya' : u.personalPro > Date.now() ? `Pro sampai ${fmtDate(u.personalPro)} (sisa ${daysLeft(u.personalPro)} hari)` : 'Tidak punya Pro'}</b>
        <small>${u.proSource ? 'Sumber: ' + esc(u.proSource) : 'Hadiahkan Pro di bawah. Masa Pro ditambahkan ke sisa yang ada.'}</small></div></div>
      ${u.admin ? '' : `<label class="lbl">Hadiahkan Pro</label>
      <div class="quick">${GIFT_OPTS.map(([d, l]) => `<button class="btn ${d === -1 ? 'gold' : ''}" data-gift="${d}">${l}</button>`).join('')}<button class="btn" id="gCustom">${I.edit} Atur…</button></div>
      ${u.personalPro ? `<button class="btn block danger" data-gift="0">${I.ban} Cabut Pro</button>` : ''}`}
      <label class="lbl">Kelola akun</label>
      <div class="files">
        <div class="item click" id="aPw"><div class="ic">${I.key}</div><div class="meta"><b>Reset password</b><small>Untuk pengguna yang lupa password</small></div></div>
        ${me || u.admin ? '' : `<div class="item click" id="aBan"><div class="ic" style="color:var(--warn)">${I.ban}</div><div class="meta"><b>${u.banned ? 'Aktifkan lagi' : 'Nonaktifkan akun'}</b><small>${u.banned ? 'Pengguna bisa masuk lagi' : 'Tidak bisa masuk & sesi dihentikan'}</small></div></div>
        <div class="item click" id="aDel"><div class="ic" style="color:var(--danger)">${I.trash}</div><div class="meta"><b>Hapus akun</b><small>Permanen, tidak bisa dibatalkan</small></div></div>`}
      </div>
      <div class="err hidden" id="uErr"></div>`);
    const err = (e) => { $('#uErr').textContent = e.message; $('#uErr').classList.remove('hidden'); };
    const done = (msg) => { closeSheet(); toast(msg); setTimeout(() => this.load(), 300); };
    const gift = async (days, btn) => {
      busy(btn, true, '');
      try { await adm('gift', { username: u.username, days }); done(days === 0 ? `Pro @${u.username} dicabut` : `Pro ${durText(days)} untuk @${u.username}`); }
      catch (e) { busy(btn, false); err(e); }
    };
    $$('[data-gift]').forEach((b) => (b.onclick = () => { const d = +b.dataset.gift; if (d === 0 && !confirm2(`Cabut Pro @${u.username}?`)) return; gift(d, b); }));
    const gc = $('#gCustom'); if (gc) gc.onclick = () => { const v = prompt('Berapa hari Pro yang dihadiahkan?', '14'); const d = parseInt(v, 10); if (d > 0 && d <= 3650) gift(d, gc); else if (v != null) toast('Isi angka 1–3650'); };
    $('#aPw').onclick = async () => { const p = prompt(`Password baru untuk @${u.username} (min. 6 karakter):`); if (p == null) return; try { await adm('resetPassword', { username: u.username, password: p }); done('Password direset. Beri tahu pengguna password barunya.'); } catch (e) { err(e); } };
    const ab = $('#aBan'); if (ab) ab.onclick = async () => { if (!u.banned && !confirm2(`Nonaktifkan @${u.username}?`)) return; try { await adm('ban', { username: u.username, banned: !u.banned }); done(u.banned ? 'Akun diaktifkan' : 'Akun dinonaktifkan'); } catch (e) { err(e); } };
    const ad = $('#aDel'); if (ad) ad.onclick = async () => { const v = prompt(`Ketik "${u.username}" untuk menghapus akun ini secara permanen.`); if (v !== u.username) { if (v != null) toast('Username tidak cocok, batal'); return; } try { await adm('deleteUser', { username: u.username }); done('Akun dihapus'); } catch (e) { err(e); } };
  },

  /* ---------------- Kode hadiah ---------------- */
  async codes() {
    this.body(`<div class="card">
        <div class="card-h">${I.ticket}<b>Buat kode hadiah</b></div>
        <div class="row">
          <div><label class="lbl">Durasi Pro</label><select class="input" id="cD">${GIFT_OPTS.map(([d, l]) => `<option value="${d}" ${d === 30 ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div><label class="lbl">Bisa dipakai</label><select class="input" id="cM"><option value="1">1 orang</option><option value="5">5 orang</option><option value="10">10 orang</option><option value="50">50 orang</option><option value="100">100 orang</option><option value="1000">1.000 orang</option></select></div>
        </div>
        <div class="row">
          <div><label class="lbl">Jumlah kode</label><select class="input" id="cN"><option>1</option><option>5</option><option>10</option><option>20</option><option>50</option></select></div>
          <div><label class="lbl">Kedaluwarsa</label><select class="input" id="cE"><option value="0">Tidak ada</option><option value="1">1 hari</option><option value="7" selected>7 hari</option><option value="30">30 hari</option></select></div>
        </div>
        <div class="row">
          <div><label class="lbl">Kode khusus (opsional)</label><input class="input mono" id="cC" placeholder="mis. RAMADHAN26" autocapitalize="characters"></div>
          <div><label class="lbl">Catatan</label><input class="input" id="cNote" placeholder="mis. giveaway IG"></div>
        </div>
        <div class="err hidden" id="cErr"></div>
        <button class="btn gold block" id="cGo">${I.plus} Buat kode</button>
        <div id="cNew"></div>
      </div>
      <div class="card"><div class="card-h">${I.ticket}<b>Semua kode</b><span class="grow"></span><span class="note" id="cCount" style="margin:0"></span></div><div class="files" id="cL"><div class="skeleton" style="height:60px"></div></div></div>`);
    $('#cC').oninput = () => { $('#cN').disabled = !!$('#cC').value.trim(); if ($('#cC').value.trim()) $('#cN').value = '1'; };
    $('#cGo').onclick = async () => {
      const b = $('#cGo'); busy(b, true, 'Membuat…'); $('#cErr').classList.add('hidden');
      try {
        const made = await adm('codeCreate', { days: +$('#cD').value, maxUses: +$('#cM').value, count: +$('#cN').value, expiresDays: +$('#cE').value, custom: $('#cC').value.trim(), note: $('#cNote').value.trim() });
        const txt = made.map((c) => c.code).join('\n');
        $('#cNew').innerHTML = `<div class="announce promo" style="margin-top:14px">${I.gift}<p><b>${made.length} kode dibuat</b> · Pro ${durText(made[0].days)}, ${made[0].maxUses}× pakai\n<span class="mono">${esc(txt)}</span></p></div>
          <div class="row" style="margin-top:10px"><button class="btn" id="cCopy">${I.copy} Salin</button><button class="btn" id="cShare">${I.share} Bagikan</button></div>`;
        const msg = `Kode hadiah Tveis Pro (${durText(made[0].days)}):\n${txt}\n\nTukar di aplikasi Tveis → Akun → Kode hadiah.`;
        $('#cCopy').onclick = () => copyText(txt);
        $('#cShare').onclick = () => { try { if (IS_APP && Native.share) return Native.share(msg); } catch {} if (navigator.share) navigator.share({ text: msg }).catch(() => {}); else copyText(msg); };
        $('#cC').value = ''; $('#cN').disabled = false;
        loadList();
      } catch (e) { $('#cErr').textContent = e.message; $('#cErr').classList.remove('hidden'); }
      busy(b, false);
    };
    const loadList = async () => {
      try {
        const list = await adm('codes'), now = Date.now();
        $('#cCount').textContent = `${list.length} kode`;
        $('#cL').innerHTML = list.map((c) => {
          const dead = c.used >= c.maxUses || (c.expires && c.expires < now);
          return `<div class="item code-row ${dead ? 'dead' : ''}"><div class="ic">${I.ticket}</div>
            <div class="meta"><b>${esc(c.code)}</b><small>Pro ${durText(c.days)} · dipakai ${c.used}/${c.maxUses}${c.expires ? (c.expires < now ? ' · kedaluwarsa' : ' · s/d ' + fmtDate(c.expires)) : ''}${c.note ? ' · ' + esc(c.note) : ''}${c.usedBy && c.usedBy.length ? ' · ' + c.usedBy.slice(-3).map((x) => '@' + esc(x)).join(', ') : ''}</small></div>
            <button class="btn sm" data-cp="${esc(c.code)}" title="Salin">${I.copy}</button><button class="btn sm danger" data-del="${esc(c.code)}" title="Hapus">${I.trash}</button></div>`;
        }).join('') || '<div class="empty">Belum ada kode.</div>';
        $$('#cL [data-cp]').forEach((b) => (b.onclick = () => copyText(b.dataset.cp)));
        $$('#cL [data-del]').forEach((b) => (b.onclick = async () => { if (!confirm2(`Hapus kode ${b.dataset.del}?`)) return; try { await adm('codeDelete', { code: b.dataset.del }); loadList(); toast('Kode dihapus'); } catch (e) { toast(e.message); } }));
      } catch (e) { $('#cL').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    };
    loadList();
    if (this._focus) { this._focus = false; $('#cD').focus(); }
  },

  /* ---------------- Pengaturan ---------------- */
  async settings() {
    const s = (await adm('stats')).settings || {};
    const promoOn = s.promoUntil > Date.now();
    const a = s.announce || {};
    this.body(`<div class="card">
        <div class="card-h">${I.megaphone}<b>Pengumuman</b></div>
        <div class="note">Tampil di atas aplikasi untuk semua orang. Kosongkan untuk menghapus.</div>
        <textarea class="input" id="anT" rows="3" maxlength="280" placeholder="mis. Server sedang perbaikan malam ini pukul 22.00" style="margin-top:10px">${esc(a.text || '')}</textarea>
        <div class="seg" id="anK" style="margin-top:10px"><button data-v="info" class="${!a.type || a.type === 'info' ? 'on' : ''}">${I.megaphone}Info</button><button data-v="promo" class="${a.type === 'promo' ? 'on' : ''}">${I.gift}Promo</button><button data-v="warn" class="${a.type === 'warn' ? 'on' : ''}">${I.info}Peringatan</button></div>
        <div class="row" style="margin-top:10px"><button class="btn primary" id="anS">Simpan pengumuman</button>${a.text ? `<button class="btn danger" id="anD" style="flex:none;min-width:0">${I.trash}</button>` : ''}</div>
      </div>
      <div class="card">
        <div class="card-h">${I.gift}<b>Hadiah & promo</b></div>
        <div class="switch-row"><div><b>Pro gratis untuk semua</b><small>${promoOn ? `Aktif sampai ${fmtDate(s.promoUntil)}` : 'Semua member jadi Pro selama periode promo'}</small></div>
          ${promoOn ? `<button class="btn sm danger" id="prOff">Akhiri</button>` : `<select class="input" id="prD" style="width:auto;flex:none"><option value="1">1 hari</option><option value="3">3 hari</option><option value="7" selected>7 hari</option><option value="30">30 hari</option></select><button class="btn sm gold" id="prOn">Mulai</button>`}</div>
        <div class="switch-row"><div><b>Pro sambutan untuk pendaftar baru</b><small>Akun baru otomatis dapat Pro beberapa hari</small></div>
          <select class="input" id="wD" style="width:auto;flex:none">${[0, 1, 3, 7, 14, 30].map((d) => `<option value="${d}" ${+(s.welcomeDays || 0) === d ? 'selected' : ''}>${d ? d + ' hari' : 'Mati'}</option>`).join('')}</select></div>
        <div class="switch-row"><div><b>Tutup pendaftaran</b><small>Orang baru tidak bisa membuat akun</small></div>
          <input type="checkbox" id="clz" ${s.closed ? 'checked' : ''}></div>
      </div>
      <div class="card">
        <div class="card-h">${I.shield}<b>Akses dashboard</b></div>
        <div class="note">Dashboard admin hanya bisa dibuka oleh akun pemilik aplikasi dengan email <b>azzamfandy6@gmail.com</b> yang sudah terverifikasi. Untuk menggantinya, ubah <code>OWNER_EMAIL</code> di Code.gs.</div>
      </div>`);
    const save = async (body, msg) => { try { await adm('settings', body); toast(msg); loadInfo(); this.load(); } catch (e) { toast(e.message); } };
    const getK = segment($('#anK'));
    $('#anS').onclick = () => save({ announce: $('#anT').value, announceType: getK() }, 'Pengumuman disimpan');
    const ad = $('#anD'); if (ad) ad.onclick = () => save({ announce: '' }, 'Pengumuman dihapus');
    const on = $('#prOn'); if (on) on.onclick = () => { const d = $('#prD').value; if (confirm2(`Jadikan semua member Pro selama ${d} hari?`)) save({ promoDays: +d }, 'Promo dimulai'); };
    const off = $('#prOff'); if (off) off.onclick = () => save({ promoDays: 0 }, 'Promo diakhiri');
    $('#wD').onchange = () => save({ welcomeDays: +$('#wD').value }, 'Disimpan');
    $('#clz').onchange = () => save({ closed: $('#clz').checked }, $('#clz').checked ? 'Pendaftaran ditutup' : 'Pendaftaran dibuka');
  },

  /* ---------------- Log ---------------- */
  async log() {
    const list = await adm('log');
    this.body(`<div class="card"><div class="card-h">${I.chart}<b>Aktivitas admin & kode</b></div>
      <div style="margin-top:6px">${list.map((l) => `<div class="log-row"><time>${new Date(l.t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time><div><b>@${esc(l.by)}</b> ${esc(l.a)} ${l.target ? '<b>' + esc(/^\w/.test(l.target) && !/akun|semua/.test(l.target) ? '@' + l.target : l.target) + '</b>' : ''}${l.d ? ` <span style="color:var(--muted)">· ${esc(l.d)}</span>` : ''}</div></div>`).join('') || '<div class="empty">Belum ada aktivitas.</div>'}</div></div>`);
  }
};

/* konfirmasi sederhana (dialog bawaan; di APK WebView juga didukung) */
function confirm2(msg) { try { return window.confirm(msg); } catch { return true; } }

Admin.init();
