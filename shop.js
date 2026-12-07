/* =========================================================
 * TVEIS — beli Pro dengan QRIS
 * Nominal unik dari server + QRIS dinamis (nominal sudah terisi).
 * Pro aktif setelah admin mengonfirmasi pembayaran.
 * ========================================================= */
'use strict';

const rupiah = (n) => 'Rp' + Math.round(n || 0).toLocaleString('id-ID');

/* ---------- QRIS statis -> dinamis bernominal ---------- */
function crc16(s) {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
/* dynamic=false: tetap QR statis (01=11) tapi nominal diisi (tag 54).
 * ShopeePay menolak QR dinamis (01=12) buatan sendiri dengan pesan "pesanan kedaluwarsa",
 * karena ia mencari transaksi QR dinamis itu di servernya. */
function qrisWithAmount(payload, amount, dynamic = false) {
  const items = [];
  for (let i = 0; i + 4 <= payload.length;) {
    const tag = payload.substr(i, 2), len = parseInt(payload.substr(i + 2, 2), 10);
    if (isNaN(len)) break;
    items.push([tag, payload.substr(i + 4, len)]); i += 4 + len;
  }
  const out = [];
  let added = false;
  for (const [t, v] of items) {
    if (t === '63' || t === '54') continue;
    if (!added && +t > 54) { const a = String(Math.round(amount)); out.push('54' + String(a.length).padStart(2, '0') + a); added = true; }
    const val = t === '01' ? (dynamic ? '12' : '11') : v;
    out.push(t + String(val.length).padStart(2, '0') + val);
  }
  const body = out.join('') + '6304';
  return body + crc16(body);
}

const ST_LABEL = { pending: 'Menunggu bayar', paid: 'Lunas', expired: 'Kedaluwarsa', cancelled: 'Dibatalkan', rejected: 'Ditolak' };
const stBadge = (o) => {
  const st = o.status === 'pending' && o.claimed ? 'Menunggu konfirmasi' : ST_LABEL[o.status] || o.status;
  const cls = o.status === 'paid' ? 'ok' : o.status === 'pending' ? 'promo' : 'bad';
  return `<span class="badge ${cls}">${esc(st)}</span>`;
};
const durLabel = (d) => (d === -1 ? 'Selamanya' : d % 30 === 0 && d >= 30 ? `${d / 30} bulan` : `${d} hari`);

const Shop = {
  data: null,
  _poll: null,
  _tick: null,

  async load() {
    if (!backendUrl()) return null;
    try { this.data = await api('shop'); store.set('shop', this.data); } catch { this.data = store.get('shop', null); }
    return this.data;
  },

  countdown(until) {
    const s = Math.max(0, Math.floor((until - Date.now()) / 1000));
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
    return (d ? d + 'h ' : '') + [h, m, ss].map((x) => String(x).padStart(2, '0')).join(':');
  },
  startTicks() {
    clearInterval(this._tick);
    this._tick = setInterval(() => {
      $$('[data-until]').forEach((el) => { const u = +el.dataset.until; el.textContent = u > Date.now() ? this.countdown(u) : 'berakhir'; });
    }, 1000);
  },

  planCards(d, compact) {
    return `<div class="plans ${compact ? 'compact' : ''}">${d.plans.map((p) => {
      const off = p.flash && p.normal > p.price ? Math.round((1 - p.price / p.normal) * 100) : 0;
      const per = p.days > 0 ? Math.round(p.price / p.days) : 0;
      return `<button class="plan ${p.best ? 'best' : ''} ${p.flash ? 'flash' : ''}" data-plan="${esc(p.id)}">
        ${p.best ? '<span class="ribbon">Paling laris</span>' : off ? `<span class="ribbon hot">-${off}%</span>` : ''}
        <small>${esc(p.name)}</small>
        <div class="price">${rupiah(p.price)}</div>
        ${off ? `<s>${rupiah(p.normal)}</s>` : `<em>${p.days === -1 ? 'sekali bayar' : '≈ ' + rupiah(per) + '/hari'}</em>`}
        <span class="dur">${I.crown}${durLabel(p.days)}</span>
      </button>`;
    }).join('')}</div>`;
  },

  flashBar(d) {
    if (!d.flash) return '';
    return `<div class="flash-bar">${I.sparkle}<b>${esc(d.flash.label)}</b><span class="grow"></span>${d.flash.until ? `<span>berakhir dalam <b class="mono" data-until="${d.flash.until}">${this.countdown(d.flash.until)}</b></span>` : ''}</div>`;
  },

  /* kartu di halaman Akun */
  async renderCard() {
    const el = $('#shopCard'); if (!el) return;
    const d = this.data || store.get('shop', null) || await this.load();
    if (!d || !d.enabled) { el.innerHTML = ''; return; }
    const pro = Auth.isPro;
    el.innerHTML = `<div class="card shop-card">
      <div class="card-h">${I.crown}<b>${pro ? 'Perpanjang Pro' : 'Beli Tveis Pro'}</b><span class="grow"></span><span class="badge">${I.scan}QRIS</span></div>
      ${this.flashBar(d)}
      ${this.planCards(d)}
      <div class="note">Bayar pakai QRIS dari aplikasi apa saja (ShopeePay, GoPay, OVO, DANA, m-banking). Pro aktif setelah pembayaran dikonfirmasi admin.</div>
      ${Auth.user ? '<div id="myOrders"></div>' : ''}
    </div>`;
    this.bindPlans(el);
    this.startTicks();
    if (Auth.user) this.renderOrders();
  },

  bindPlans(root) {
    $$('[data-plan]', root).forEach((b) => (b.onclick = () => this.buy(b.dataset.plan, b)));
  },

  async renderOrders() {
    const box = $('#myOrders'); if (!box) return;
    try {
      const list = await apiPost('orders', { token: Auth.token });
      if (!list.length) { box.innerHTML = ''; return; }
      box.innerHTML = `<label class="lbl">Pembelianmu</label><div class="files">${list.slice(0, 6).map((o, i) => `<div class="item ${o.status === 'pending' ? 'click' : ''}" data-o="${i}">
        <div class="ic">${o.status === 'paid' ? I.okc : I.ticket}</div>
        <div class="meta"><b>${esc(o.plan)} · ${rupiah(o.amount)}</b><small>${esc(o.id)} · ${fmtDate(o.created)}${o.reason ? ' · ' + esc(o.reason) : ''}</small></div>${stBadge(o)}</div>`).join('')}</div>`;
      $$('[data-o]', box).forEach((el) => { const o = list[+el.dataset.o]; if (o.status === 'pending') el.onclick = () => this.checkout(o); });
    } catch { box.innerHTML = ''; }
  },

  /* lembar pilih paket (dipanggil dari tombol "Beli Pro" di mana saja) */
  async open() {
    if (!Auth.user) { Auth.open('login', 'Masuk dulu untuk membeli Pro.', () => this.open()); return; }
    openSheet(`<div class="sheet-head"><div class="ti" style="--c:linear-gradient(135deg,#ffd66b,#ff9f45);color:#3b2200">${I.crown}</div><h2>Beli Tveis Pro</h2><button class="icon-btn" onclick="closeSheet()">${I.x}</button></div><div id="shopBody"><div class="skeleton"></div></div>`);
    const d = await this.load();
    const body = $('#shopBody'); if (!body) return;
    if (!d) { body.innerHTML = '<div class="err">Server Tveis sedang tidak tersedia. Coba lagi sebentar.</div>'; return; }
    if (!d.enabled) { body.innerHTML = '<div class="note warn">Pembelian Pro sedang ditutup sementara. Coba lagi nanti.</div>'; return; }
    body.innerHTML = `${this.flashBar(d)}${this.planCards(d, true)}
      <div class="perks gold">${PRO_PERKS.map((p) => `<div>${I.okc}${p}</div>`).join('')}</div>
      <div class="note">Pembayaran lewat QRIS ${esc(d.merchant || '')}. Pro aktif setelah dikonfirmasi admin, biasanya dalam beberapa menit.</div>`;
    this.bindPlans(body);
    this.startTicks();
  },

  async buy(planId, btn) {
    if (!Auth.user) { Auth.open('login', 'Masuk dulu untuk membeli Pro.', () => this.buy(planId)); return; }
    if (btn) busy(btn, true, '');
    try {
      const o = await apiPost('order', { token: Auth.token, planId });
      if (btn) busy(btn, false);
      this.checkout(o);
    } catch (e) { if (btn) busy(btn, false); toast(e.message, 3500); }
  },

  async checkout(o) {
    const payloads = { amt: qrisWithAmount(o.qris, o.amount), plain: o.qris };
    const sameSheet = $('#sheet').classList.contains('on');
    const html = `<div class="sheet-head"><div class="ti" style="--c:linear-gradient(135deg,#ffd66b,#ff9f45);color:#3b2200">${I.scan}</div><h2>Bayar dengan QRIS</h2><button class="icon-btn" onclick="closeSheet()">${I.x}</button></div>
      <div class="pay">
        <div class="pay-sum"><div><small>${esc(o.plan)}</small><b>${durLabel(o.days)}</b></div><span>${esc(o.id)}</span></div>
        <div class="pay-amt"><small>Total bayar (tepat sampai 3 digit terakhir)</small>
          <div class="amt"><b>${rupiah(o.amount)}</b><button class="btn sm" id="cpAmt">${I.copy}Salin</button></div>
          <em>${rupiah(o.base)} + kode unik <b>${o.unique}</b>${o.flash && o.normal > o.base ? ` · hemat ${rupiah(o.normal - o.base)}` : ''}</em></div>
        <div class="seg" id="qrMode" style="margin-top:14px"><button data-v="amt" class="on">QR bernominal</button><button data-v="plain">QR tanpa nominal</button></div>
        <div class="qris-box" id="qrBox"><div class="skeleton" style="height:240px;width:240px;margin:0"></div></div>
        <div class="note" id="qrHint" style="text-align:center"></div>
        <div class="pay-exp" id="payExp">${o.claimed ? '' : `Bayar sebelum <b class="mono" data-until="${o.expires}">${this.countdown(o.expires)}</b>`}</div>
        <div id="payState"></div>
        <ol class="steps">
          <li>Buka ShopeePay, GoPay, OVO, DANA, atau m-banking → <b>Scan QRIS</b>.</li>
          <li>Scan kode di atas (atau simpan gambarnya lalu pilih dari galeri). Pastikan nominal yang dibayar <b>${rupiah(o.amount)}</b> persis.</li>
          <li>Setelah berhasil, ketuk <b>Saya sudah bayar</b>. Pro aktif begitu admin mengonfirmasi.</li>
        </ol>
        <div class="row"><button class="btn" id="svQr">${I.download} Simpan QR</button><button class="btn danger" id="cnl" style="flex:none;min-width:0">Batalkan</button></div>
      </div>`;
    if (sameSheet) { $('#sheetBody').innerHTML = html; hydrateIcons($('#sheetBody')); $('#sheet').scrollTop = 0; openSheet._close = () => this.stopPoll(); }
    else openSheet(html, () => this.stopPoll());
    this.startTicks();
    $('#cpAmt').onclick = () => copyText(String(o.amount));
    // gambar QR (bisa ganti mode bila aplikasi pembayaran menolak)
    let qrBlob = null;
    const hint = { amt: 'Nominal sudah terisi otomatis di sebagian besar aplikasi. Kalau muncul pesan "kedaluwarsa"/"tidak valid", pakai <b>QR tanpa nominal</b>.', plain: `Setelah scan, ketik nominal <b>${rupiah(o.amount)}</b> persis (termasuk ${o.unique} di belakang).` };
    const drawQr = async (mode) => {
      const qb = $('#qrBox'); if (!qb) return;
      qb.innerHTML = '<div class="skeleton" style="height:240px;width:240px;margin:0"></div>';
      $('#qrHint').innerHTML = hint[mode];
      try {
        await loadLib('qrcode');
        const box = document.createElement('div');
        new QRCode(box, { text: payloads[mode], width: 640, height: 640, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
        await sleep(60);
        const c = box.querySelector('canvas');
        const out = document.createElement('canvas'), pad = 48, W = 640 + pad * 2;
        out.width = W; out.height = W + 120;
        const x = out.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, out.width, out.height);
        x.drawImage(c, pad, pad);
        x.fillStyle = '#111'; x.textAlign = 'center'; x.font = '800 44px system-ui, sans-serif';
        x.fillText((mode === 'plain' ? 'Bayar ' : '') + rupiah(o.amount), W / 2, W + 40);
        x.font = '500 24px system-ui, sans-serif'; x.fillStyle = '#555';
        x.fillText(`QRIS · ${o.plan} · ${o.id}`, W / 2, W + 84);
        qrBlob = await canvasToBlob(out, 'image/png');
        if ($('#qrBox')) $('#qrBox').innerHTML = `<img src="${URL.createObjectURL(qrBlob)}" alt="QRIS ${esc(rupiah(o.amount))}">`;
      } catch (e) { if ($('#qrBox')) $('#qrBox').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    };
    segment($('#qrMode'), (m) => drawQr(m));
    drawQr('amt');
    $('#svQr').onclick = () => (qrBlob ? saveBlob(qrBlob, `QRIS_${o.id}.png`).catch((e) => toast(e.message)) : toast('QR belum siap'));
    $('#cnl').onclick = async () => {
      if (!confirm('Batalkan pesanan ini?')) return;
      try { await apiPost('orderCancel', { token: Auth.token, id: o.id }); closeSheet(); toast('Pesanan dibatalkan'); this.renderOrders(); } catch (e) { toast(e.message); }
    };
    this.renderPayState(o);
    this.startPoll(o);
  },

  renderPayState(o) {
    const el = $('#payState'); if (!el) return;
    if (o.claimed) {
      el.innerHTML = `<div class="announce" style="margin:12px 0 0"><div class="spin" style="border-color:var(--line-2);border-top-color:var(--accent-ink);flex:none;margin-top:2px"></div><p><b>Menunggu konfirmasi admin.</b>\nHalaman ini akan otomatis terbuka begitu Pro aktif. Kamu boleh menutupnya, Pro tetap masuk ke akunmu.</p></div>`;
      const ex = $('#payExp'); if (ex) ex.innerHTML = '';
    } else {
      el.innerHTML = `<button class="btn gold block" id="paid">${I.check} Saya sudah bayar</button>`;
      $('#paid').onclick = async () => {
        const b = $('#paid'); busy(b, true, 'Mengirim…');
        try { const r = await apiPost('orderPaid', { token: Auth.token, id: o.id }); Object.assign(o, r); this.renderPayState(o); this.renderOrders(); }
        catch (e) { busy(b, false); toast(e.message, 3500); }
      };
    }
  },

  startPoll(o) {
    this.stopPoll();
    let n = 0;
    this._poll = setInterval(async () => {
      if (!$('#payState')) return this.stopPoll();
      if (++n > 240) return this.stopPoll();
      try {
        const r = await api('orderStatus', { id: o.id });
        if (r.order.status === 'paid') {
          this.stopPoll();
          if (r.user) Auth.setUser(r.user);
          closeSheet();
          setTimeout(() => celebrate(r.order.days === -1 ? 'Pro selamanya aktif!' : `Pro ${durLabel(r.order.days)} aktif!`), 380);
          this.renderOrders();
        } else if (r.order.status === 'rejected' || r.order.status === 'expired' || r.order.status === 'cancelled') {
          this.stopPoll();
          const el = $('#payState'); if (el) el.innerHTML = `<div class="err">Pesanan ${esc(ST_LABEL[r.order.status].toLowerCase())}${r.order.reason ? ': ' + esc(r.order.reason) : ''}. Hubungi admin bila kamu sudah membayar.</div>`;
        }
      } catch {}
    }, 10000);
  },
  stopPoll() { clearInterval(this._poll); this._poll = null; }
};
window.Shop = Shop;

/* cek di latar belakang: pesanan yang sudah dikonfirmasi saat aplikasi ditutup */
async function checkPaidOrders() {
  if (!Auth.user || !backendUrl()) return;
  const seen = store.get('paidSeen', []);
  try {
    const list = await apiPost('orders', { token: Auth.token });
    const fresh = list.filter((o) => o.status === 'paid' && !seen.includes(o.id) && Date.now() - o.paidAt < 7 * 864e5);
    store.set('paidSeen', list.filter((o) => o.status === 'paid').map((o) => o.id));
    if (fresh.length && store.get('paidInit', false)) { Auth.verify(); celebrate(`Pembayaran ${fresh[0].id} dikonfirmasi!`); }
    store.set('paidInit', true);
  } catch {}
}

Shop.load().then(() => Shop.renderCard());
setTimeout(checkPaidOrders, 2500);
