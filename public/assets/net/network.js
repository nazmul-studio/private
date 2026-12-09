/**
 * NETWORK CONTROL: customers, monthly cash billing and router blocking (Xiaomi 4C on OpenWrt).
 * The router pulls the blocked list from /api/net/router/sync every minute, so changes here reach it within about a minute.
 * Every dynamic value is HTML-escaped; no inline styles or handlers (the site CSP forbids them).
 */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BN_MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const ym = (s) => { if (!s) return '-'; const [y, m] = s.split('-').map(Number); return `${BN_MONTHS[m - 1]} ${y}`; };
const addM = (s, n) => { const [y, m] = s.split('-').map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
const ago = (ms) => { if (!ms) return 'কখনও না'; const s = Math.round((Date.now() - ms) / 1000); if (s < 90) return 'এইমাত্র'; if (s < 3600) return `${Math.round(s / 60)} মিনিট আগে`; if (s < 86400) return `${Math.round(s / 3600)} ঘণ্টা আগে`; return `${Math.round(s / 86400)} দিন আগে`; };
const ST = { active: 'চালু', expired: 'মেয়াদ শেষ', blocked: 'ব্লক', disabled: 'সংযোগ বন্ধ' };
const ERR = { mac_taken: 'এই MAC অন্য গ্রাহকের নামে আছে', invalid: 'তথ্য ঠিক নেই', rate_limited: 'একটু পরে আবার চেষ্টা করুন', limit: 'সর্বোচ্চ ৫০০ গ্রাহক', not_found: 'পাওয়া যায়নি' };
const FIELD = { name: 'নাম', phone: 'ফোন নম্বর', fee: 'মাসিক বিল', paid_through: 'পরিশোধিত মাস', mac: 'MAC address', devices: 'ডিভাইস (সর্বোচ্চ ৮টি)', months: 'মাস', amount: 'টাকা', due_day: 'শেষ তারিখ (১-২৮)', title: 'শিরোনাম', message: 'বার্তা' };

class NetworkControl {
  constructor(host) { this.host = host; this.csrf = ''; this.d = null; this.tab = 'customers'; this.q = ''; this.filter = 'all'; this.modal = null; this.key = null; }
  async api(path, method = 'GET', body) {
    const r = await fetch(path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': this.csrf }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 401 || r.status === 423) { location.href = '/'; throw new Error('auth'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || 'error'); e.j = j; throw e; }
    return j;
  }
  toast(msg, err = false) { document.querySelector('.nc-toast')?.remove(); const t = document.createElement('div'); t.className = 'nc-toast' + (err ? ' err' : ''); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
  fail(e) { const j = e.j || {}; this.toast(j.error === 'invalid' ? `${FIELD[j.field] || j.field} ঠিক নেই` : j.error === 'mac_taken' ? `${ERR.mac_taken}: ${j.mac}` : ERR[j.error] || 'কাজটি হয়নি, আবার চেষ্টা করুন', true); }
  async init() {
    if (!this.bound) { this.host.addEventListener('click', (e) => this.onClick(e)); this.host.addEventListener('input', (e) => this.onInput(e)); this.bound = true; }
    const me = await fetch('/api/auth/me', { credentials: 'same-origin' }); const d = await me.json().catch(() => ({}));
    if (!me.ok || !d.csrf) { this.host.innerHTML = '<div class="nc-card nc-empty">Sign in again.</div>'; return; }
    this.csrf = d.csrf; await this.load();
  }
  async load() {
    try { this.d = await this.api('/api/net/state'); }
    catch (e) { this.host.innerHTML = `<div class="nc nc-card nc-empty">Network Control চালু করা যায়নি। Database migration (0011_network.sql) চালানো হয়েছে কি না দেখুন।</div>`; return; }
    this.render();
  }
  counts() { const c = { active: 0, expired: 0, blocked: 0 }; for (const x of this.d.customers) c[x.status === 'active' ? 'active' : x.status === 'expired' ? 'expired' : 'blocked']++; return c; }
  render() {
    const d = this.d, c = this.counts(), r = d.router;
    const online = r && r.last_sync && Date.now() - r.last_sync < 5 * 60e3;
    const tabs = [['customers', 'গ্রাহক'], ['devices', 'ডিভাইস'], ['payments', 'পেমেন্ট'], ['router', 'রাউটার'], ['settings', 'সেটিংস']];
    this.host.innerHTML = `<div class="nc">
      <div class="nc-card nc-head"><div><h2 class="nc-title">Network Control</h2>
        <div class="nc-sub">রাউটার: ${r ? (online ? '🟢 সংযুক্ত' : '🔴 সংযোগ নেই') + ` · শেষ sync ${esc(ago(r.last_sync))}` : 'এখনও সেটআপ হয়নি'} · প্রতি মাসের ${esc(d.settings.due_day)} তারিখে বকেয়া হলে অটো ব্লক</div></div>
        <button class="nc-btn pri" data-act="add">+ নতুন গ্রাহক</button></div>
      <div class="nc-stats">
        <div class="nc-stat"><b>${c.active}</b>চালু</div><div class="nc-stat"><b>${c.expired}</b>মেয়াদ শেষ</div>
        <div class="nc-stat"><b>${c.blocked}</b>ব্লক/বন্ধ</div><div class="nc-stat"><b>৳${esc(d.month?.total ?? 0)}</b>এ মাসে আদায়</div></div>
      <div class="nc-tabs">${tabs.map(([k, l]) => `<button class="nc-tab ${this.tab === k ? 'on' : ''}" data-tab-nc="${k}">${l}</button>`).join('')}</div>
      <div id="nc-body">${this.body()}</div></div>`;
    if (this.tab === 'payments') this.loadPayments();
  }
  body() { return ({ customers: () => this.vCustomers(), devices: () => this.vDevices(), payments: () => '<div class="nc-card nc-empty" id="nc-pay">লোড হচ্ছে…</div>', router: () => this.vRouter(), settings: () => this.vSettings() })[this.tab](); }
  vCustomers() {
    const q = this.q.toLowerCase(), list = this.d.customers.filter((x) => (this.filter === 'all' || (this.filter === 'due' ? x.status !== 'active' : x.status === 'active')) && (!q || x.name.toLowerCase().includes(q) || (x.phone || '').includes(q) || x.devices.some((v) => v.mac.includes(q))));
    const flt = [['all', 'সব'], ['due', 'বকেয়া/ব্লক'], ['ok', 'চালু']];
    return `<div class="nc-list"><div class="nc-row"><input class="nc-in nc-grow" data-q placeholder="নাম, ফোন বা MAC দিয়ে খুঁজুন" value="${esc(this.q)}">
      ${flt.map(([k, l]) => `<button class="nc-tab ${this.filter === k ? 'on' : ''}" data-filter="${k}">${l}</button>`).join('')}</div>
      ${list.length ? list.map((x) => this.custCard(x)).join('') : `<div class="nc-card nc-empty">${this.d.customers.length ? 'কিছু পাওয়া যায়নি' : 'এখনও কোনো গ্রাহক নেই। "+ নতুন গ্রাহক" চাপুন।'}</div>`}</div>`;
  }
  custCard(x) {
    const due = x.behind > 0 ? ` · বকেয়া ${x.behind} মাস (৳${x.behind * x.fee})` : '';
    return `<div class="nc-card nc-item"><div class="nc-row"><span class="nc-name nc-grow">${esc(x.name)}</span><span class="nc-pill ${esc(x.status)}">${ST[x.status]}</span></div>
      <div class="nc-sub">${x.phone ? esc(x.phone) + ' · ' : ''}${x.package ? esc(x.package) + ' · ' : ''}৳${esc(x.fee)}/মাস</div>
      <div class="nc-sub">পরিশোধ: ${esc(ym(x.paid_through))} পর্যন্ত${esc(due)}</div>
      <div>${x.devices.length ? x.devices.map((v) => `<div class="nc-mac">${esc(v.mac)}${v.label ? ' · ' + esc(v.label) : ''}</div>`).join('') : '<div class="nc-sub">⚠️ কোনো ডিভাইস নেই, তাই ব্লক কাজ করবে না</div>'}</div>
      <div class="nc-row"><button class="nc-btn ok" data-act="pay" data-id="${x.id}">টাকা পেয়েছি</button><button class="nc-btn" data-act="edit" data-id="${x.id}">এডিট</button>
      <button class="nc-btn ${x.manual_block ? '' : 'bad'}" data-act="block" data-id="${x.id}">${x.manual_block ? 'আনব্লক' : 'ব্লক'}</button></div></div>`;
  }
  vDevices() {
    const s = this.d.seen;
    return `<div class="nc-list"><div class="nc-card nc-sub">রাউটারে গত ৩০ দিনে যেসব ডিভাইস connect হয়েছে। কোনো গ্রাহকের নামে না থাকলে সেই ডিভাইস ব্লক হবে না।</div>
      ${s.length ? s.map((v) => `<div class="nc-card nc-row"><div class="nc-grow"><div class="nc-name">${esc(v.host || 'নামহীন ডিভাইস')}</div><div class="nc-mac">${esc(v.mac)} · ${esc(v.ip)} · ${esc(ago(v.last_seen))}</div>
        <div class="nc-sub">${v.owner ? 'গ্রাহক: ' + esc(v.owner) : '⚠️ কারও নামে নেই'}</div></div>${v.owner ? '' : `<button class="nc-btn" data-act="add" data-mac="${esc(v.mac)}" data-host="${esc(v.host)}">গ্রাহক বানান</button>`}</div>`).join('') : '<div class="nc-card nc-empty">রাউটার এখনও কোনো তথ্য পাঠায়নি। আগে "রাউটার" ট্যাবে সেটআপ করুন।</div>'}</div>`;
  }
  async loadPayments() {
    try { const j = await this.api('/api/net/payments'); const el = this.host.querySelector('#nc-pay'); if (!el) return;
      el.outerHTML = j.payments.length ? `<div class="nc-list">${j.payments.map((p) => `<div class="nc-card nc-row"><div class="nc-grow"><div class="nc-name">${esc(p.customer_name)} · ৳${esc(p.amount)}</div>
        <div class="nc-sub">${esc(ym(p.from_month))}${p.months > 1 ? ' – ' + esc(ym(p.to_month)) : ''} · ${esc(new Date(p.at).toLocaleString('bn-BD'))}${p.note ? ' · ' + esc(p.note) : ''}</div></div></div>`).join('')}</div>` : '<div class="nc-card nc-empty">এখনও কোনো পেমেন্ট নেই</div>';
    } catch (e) { this.fail(e); }
  }
  vRouter() {
    const r = this.d.router, k = this.key;
    return `<div class="nc-list"><div class="nc-card nc-item"><div class="nc-name">রাউটার কানেকশন</div>
      <div class="nc-sub">${r ? `Router key ••••${esc(r.token_hint)} · শেষ sync ${esc(ago(r.last_sync))}${r.last_count != null ? ` · এখন ব্লক ${esc(r.last_count)}টি ডিভাইস` : ''}` : 'এখনও কোনো router key নেই।'}</div>
      ${k ? `<div class="nc-sub">নিচের কমান্ডটি কপি করে রাউটারের SSH-এ (Termux) পেস্ট করুন। এই key আর দেখানো হবে না।</div><div class="nc-code" id="nc-cmd">${esc(k)}</div>
        <div class="nc-row"><button class="nc-btn pri" data-act="copy">কপি করুন</button></div>` : ''}
      <div class="nc-row"><button class="nc-btn ${r ? '' : 'pri'}" data-act="key">${r ? 'নতুন key ও install কমান্ড বানান' : 'Router key ও install কমান্ড বানান'}</button></div>
      ${r ? '<div class="nc-sub">নতুন key বানালে পুরোনো সেটআপ কাজ বন্ধ করবে, তখন রাউটারে কমান্ডটা আবার চালাতে হবে।</div>' : ''}</div>
      <div class="nc-card"><div class="nc-name">সেটআপ ধাপ</div><ol class="nc-steps">
        <li>ফোন Xiaomi (OpenWrt) রাউটারের Wi‑Fi-তে যুক্ত করুন, রাউটারে ইন্টারনেট চালু থাকতে হবে।</li>
        <li>Termux-এ: <span class="nc-mac">ssh root@192.168.1.1</span></li>
        <li>উপরের install কমান্ড পেস্ট করে Enter দিন। শেষে "Done" দেখাবে।</li>
        <li>১-২ মিনিট পর এই পেজে "সংযুক্ত" দেখাবে আর "ডিভাইস" ট্যাবে phone-গুলো আসবে।</li>
        <li>সেটিংস বা নোটিশ পেজের লেখা বদলালে কমান্ডটি আবার চালান।</li></ol></div>
      <div class="nc-card nc-sub">জরুরি: সব user-কে Xiaomi-র Wi‑Fi-তে থাকতে হবে, আর প্রতিটি phone-এ এই Wi‑Fi-র জন্য "Private/Randomized MAC" বন্ধ করে "Device MAC" দিতে হবে।</div></div>`;
  }
  vSettings() {
    const s = this.d.settings;
    return `<div class="nc-card nc-item">
      <label class="nc-lbl">বিল দেওয়ার শেষ তারিখ (মাসের কত তারিখ)<input class="nc-in" type="number" min="1" max="28" name="due_day" value="${esc(s.due_day)}"></label>
      <label class="nc-lbl">নোটিশ পেজের শিরোনাম<input class="nc-in" name="title" maxlength="80" value="${esc(s.title)}"></label>
      <label class="nc-lbl">নোটিশ পেজের বার্তা<textarea class="nc-in" name="message" maxlength="400">${esc(s.message)}</textarea></label>
      <label class="nc-lbl">পেমেন্টের তথ্য (যেমন: বিকাশ 01XXXXXXXXX)<textarea class="nc-in" name="pay_info" maxlength="200">${esc(s.pay_info)}</textarea></label>
      <div class="nc-row"><button class="nc-btn pri" data-act="save-settings">সেভ করুন</button></div>
      <div class="nc-sub">নোটিশ পেজের লেখা বদলালে রাউটারে install কমান্ড আবার চালাতে হবে। শেষ তারিখ সাথে সাথে কাজ করে।</div></div>`;
  }
  cust(id) { return this.d.customers.find((x) => x.id === Number(id)); }
  openForm(x, preset = {}) {
    const n = this.d.now, devs = x ? x.devices : preset.mac ? [{ mac: preset.mac, label: preset.host || '' }] : [{ mac: '', label: '' }];
    const months = []; for (let i = -3; i <= 3; i++) months.push(addM(n.ym, i)); const pt = x ? x.paid_through : n.ym; if (!months.includes(pt)) months.unshift(pt);
    const seenOpts = this.d.seen.filter((v) => !v.owner || (x && x.devices.some((d) => d.mac === v.mac))).map((v) => `<option value="${esc(v.mac)}|${esc(v.host)}">${esc(v.host || 'নামহীন')} · ${esc(v.mac)}</option>`).join('');
    this.showModal(`<div class="nc-name">${x ? 'গ্রাহক এডিট' : 'নতুন গ্রাহক'}</div>
      <label class="nc-lbl">নাম<input class="nc-in" name="name" maxlength="80" value="${esc(x?.name || preset.host || '')}"></label>
      <div class="nc-grid2"><label class="nc-lbl">ফোন<input class="nc-in" name="phone" inputmode="tel" maxlength="20" value="${esc(x?.phone || '')}"></label>
      <label class="nc-lbl">মাসিক বিল (৳)<input class="nc-in" name="fee" type="number" min="0" value="${esc(x?.fee ?? 500)}"></label></div>
      <div class="nc-grid2"><label class="nc-lbl">প্যাকেজ<input class="nc-in" name="package" maxlength="40" value="${esc(x?.package || '')}" placeholder="যেমন: 10 Mbps"></label>
      <label class="nc-lbl">কোন মাস পর্যন্ত টাকা দেওয়া আছে<select class="nc-in" name="paid_through">${months.map((m) => `<option value="${m}" ${m === pt ? 'selected' : ''}>${esc(ym(m))}</option>`).join('')}</select></label></div>
      <div class="nc-lbl">ডিভাইস (MAC address)</div><div id="nc-devs">${devs.map((d) => this.devRow(d)).join('')}</div>
      <div class="nc-row"><button class="nc-btn" data-act="dev-add">+ ডিভাইস</button>${seenOpts ? `<select class="nc-in nc-grow" data-pick-seen><option value="">রাউটারে দেখা ডিভাইস থেকে বাছুন…</option>${seenOpts}</select>` : ''}</div>
      <label class="nc-lbl">নোট<input class="nc-in" name="note" maxlength="200" value="${esc(x?.note || '')}"></label>
      ${x ? `<label class="nc-row nc-sub"><input type="checkbox" name="enabled" ${x.enabled ? 'checked' : ''}> সংযোগ চালু (বন্ধ করলে সবসময় ব্লক)</label>` : ''}
      <div class="nc-row"><button class="nc-btn pri nc-grow" data-act="save" data-id="${x ? x.id : ''}">সেভ করুন</button><button class="nc-btn" data-act="close">বাতিল</button></div>
      ${x ? `<div class="nc-row"><button class="nc-btn bad" data-act="delete" data-id="${x.id}">গ্রাহক মুছুন</button><button class="nc-btn" data-act="history" data-id="${x.id}">পেমেন্ট হিস্টরি</button></div><div id="nc-hist"></div>` : ''}`);
    this.editing = x || null;
  }
  devRow(d) { return `<div class="nc-row" data-dev><input class="nc-in nc-grow" data-mac placeholder="AA:BB:CC:DD:EE:FF" value="${esc(d.mac)}" autocapitalize="characters"><input class="nc-in nc-grow" data-label placeholder="যেমন: phone" maxlength="40" value="${esc(d.label || '')}"><button class="nc-btn bad" data-act="dev-rm">✕</button></div>`; }
  openPay(x) {
    this.showModal(`<div class="nc-name">টাকা পেয়েছি: ${esc(x.name)}</div>
      <div class="nc-sub">এখন পরিশোধ ${esc(ym(x.paid_through))} পর্যন্ত${x.behind ? ` · বকেয়া ${x.behind} মাস` : ''}</div>
      <div class="nc-grid2"><label class="nc-lbl">কত মাসের<select class="nc-in" name="months">${[1, 2, 3, 4, 5, 6, 12].map((m) => `<option value="${m}" ${m === Math.max(1, Math.min(x.behind, 12)) ? 'selected' : ''}>${m} মাস</option>`).join('')}</select></label>
      <label class="nc-lbl">টাকা (৳)<input class="nc-in" name="amount" type="number" min="0" value="${esc(x.fee * Math.max(1, Math.min(x.behind, 12)))}"></label></div>
      <div class="nc-sub" id="nc-pay-to"></div>
      <label class="nc-lbl">নোট (ঐচ্ছিক)<input class="nc-in" name="note" maxlength="120"></label>
      <div class="nc-row"><button class="nc-btn ok nc-grow" data-act="pay-save" data-id="${x.id}">নিশ্চিত করুন</button><button class="nc-btn" data-act="close">বাতিল</button></div>`);
    this.paying = x; this.payPreview();
  }
  payPreview() { const el = this.modal?.querySelector('#nc-pay-to'); if (!el || !this.paying) return; const m = Number(this.modal.querySelector('[name=months]').value); el.textContent = `পরিশোধের পর: ${ym(addM(this.paying.paid_through, m))} পর্যন্ত চালু থাকবে`; }
  showModal(html) {
    this.closeModal(); const m = document.createElement('div'); m.className = 'nc-modal'; m.innerHTML = `<div class="nc-sheet">${html}</div>`;
    m.addEventListener('click', (e) => { if (e.target === m) this.closeModal(); else this.onClick(e); });
    m.addEventListener('change', (e) => this.onChange(e)); m.addEventListener('input', (e) => this.onChange(e));
    document.body.appendChild(m); this.modal = m;
  }
  closeModal() { this.modal?.remove(); this.modal = null; this.paying = null; }
  val(n) { const el = this.modal.querySelector(`[name=${n}]`); return el ? (el.type === 'checkbox' ? el.checked : el.value) : undefined; }
  onChange(e) {
    if (e.target.matches('[name=months]')) { const x = this.paying; if (x) this.modal.querySelector('[name=amount]').value = x.fee * Number(e.target.value); this.payPreview(); }
    if (e.target.matches('[data-pick-seen]') && e.target.value) {
      const [mac, host] = e.target.value.split('|'), box = this.modal.querySelector('#nc-devs');
      if ([...box.querySelectorAll('[data-mac]')].some((i) => i.value.toLowerCase() === mac)) { e.target.value = ''; return; }
      const empty = [...box.querySelectorAll('[data-dev]')].find((r) => !r.querySelector('[data-mac]').value.trim());
      if (empty) { empty.querySelector('[data-mac]').value = mac; empty.querySelector('[data-label]').value = host; } else box.insertAdjacentHTML('beforeend', this.devRow({ mac, label: host }));
      e.target.value = '';
    }
  }
  onInput(e) { if (e.target.matches('[data-q]')) { this.q = e.target.value; const pos = e.target.selectionStart; this.host.querySelector('#nc-body').innerHTML = this.vCustomers(); const i = this.host.querySelector('[data-q]'); i.focus(); i.setSelectionRange(pos, pos); } }
  async onClick(e) {
    const t = e.target.closest('[data-act],[data-tab-nc],[data-filter]'); if (!t) return;
    if (t.dataset.tabNc) { this.tab = t.dataset.tabNc; this.render(); return; }
    if (t.dataset.filter) { this.filter = t.dataset.filter; this.host.querySelector('#nc-body').innerHTML = this.vCustomers(); return; }
    const a = t.dataset.act, id = t.dataset.id;
    try {
      if (a === 'add') this.openForm(null, { mac: t.dataset.mac, host: t.dataset.host });
      else if (a === 'edit') this.openForm(this.cust(id));
      else if (a === 'pay') this.openPay(this.cust(id));
      else if (a === 'close') this.closeModal();
      else if (a === 'dev-add') this.modal.querySelector('#nc-devs').insertAdjacentHTML('beforeend', this.devRow({ mac: '', label: '' }));
      else if (a === 'dev-rm') t.closest('[data-dev]').remove();
      else if (a === 'save') {
        const devices = [...this.modal.querySelectorAll('[data-dev]')].map((r) => ({ mac: r.querySelector('[data-mac]').value.trim(), label: r.querySelector('[data-label]').value.trim() })).filter((d) => d.mac);
        const x = this.editing, b = { name: this.val('name'), phone: this.val('phone'), package: this.val('package'), fee: Number(this.val('fee') || 0), paid_through: this.val('paid_through'), note: this.val('note'), devices, enabled: x ? this.val('enabled') : true, manual_block: x ? !!x.manual_block : false };
        t.disabled = true; try { if (x) await this.api(`/api/net/customers/${x.id}`, 'PUT', b); else await this.api('/api/net/customers', 'POST', b); } finally { t.disabled = false; }
        this.closeModal(); this.toast('সেভ হয়েছে। রাউটারে ১ মিনিটের মধ্যে কার্যকর হবে।'); await this.load();
      } else if (a === 'pay-save') {
        t.disabled = true; try { const r = await this.api(`/api/net/customers/${id}/pay`, 'POST', { months: Number(this.val('months')), amount: this.val('amount') === '' ? undefined : Number(this.val('amount')), note: this.val('note') }); this.toast(`পরিশোধ হয়েছে: ${ym(r.paid_through)} পর্যন্ত`); } finally { t.disabled = false; }
        this.closeModal(); await this.load();
      } else if (a === 'block') {
        const x = this.cust(id); if (!x.manual_block && !confirm(`${x.name}-কে এখনই ব্লক করবেন?`)) return;
        await this.api(`/api/net/customers/${x.id}`, 'PUT', { ...x, manual_block: !x.manual_block, enabled: !!x.enabled }); this.toast(x.manual_block ? 'আনব্লক হয়েছে' : 'ব্লক হয়েছে'); await this.load();
      } else if (a === 'delete') {
        if (!confirm('এই গ্রাহককে মুছে ফেলবেন? পেমেন্টের হিসাব থেকে যাবে।')) return;
        await this.api(`/api/net/customers/${id}`, 'DELETE'); this.closeModal(); this.toast('মুছে ফেলা হয়েছে'); await this.load();
      } else if (a === 'history') {
        const j = await this.api(`/api/net/customers/${id}`); const el = this.modal.querySelector('#nc-hist');
        el.innerHTML = j.payments.length ? j.payments.map((p) => `<div class="nc-sub">৳${esc(p.amount)} · ${esc(ym(p.from_month))}${p.months > 1 ? ' – ' + esc(ym(p.to_month)) : ''} · ${esc(new Date(p.at).toLocaleDateString('bn-BD'))}</div>`).join('') : '<div class="nc-sub">কোনো পেমেন্ট নেই</div>';
      } else if (a === 'key') {
        if (this.d.router && !confirm('নতুন key বানালে রাউটারে কমান্ডটা আবার চালাতে হবে। এগোবেন?')) return;
        const j = await this.api('/api/net/router/key', 'POST'); this.key = j.install; await this.load();
      } else if (a === 'copy') { await navigator.clipboard.writeText(this.key); this.toast('কপি হয়েছে'); }
      else if (a === 'save-settings') {
        const g = (n) => this.host.querySelector(`[name=${n}]`).value;
        await this.api('/api/net/settings', 'PUT', { due_day: Number(g('due_day')), title: g('title'), message: g('message'), pay_info: g('pay_info') }); this.toast('সেভ হয়েছে'); await this.load();
      }
    } catch (err) { if (err.message !== 'auth') this.fail(err); }
  }
}

let instance = null;
export function initNetworkControl(host) { if (!instance || instance.host !== host) instance = new NetworkControl(host); instance.init(); return instance; }
