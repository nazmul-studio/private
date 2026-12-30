/**
 * NETWORK CONTROL: customers, monthly cash billing, speed limits and router blocking (Xiaomi 4C on OpenWrt).
 * The router pulls the blocked list from /api/net/router/sync three times a minute, so changes here reach it within about 20 seconds.
 * A customer follows the monthly billing rule, or has an EXACT net-off moment (stored as a negative extend_until) that can be set when adding
 * and changed any time with "Set time". Download / Upload Mbps limits are real per-device limits on the router (nftables).
 * Every dynamic value is HTML-escaped; no inline styles or handlers (the site CSP forbids them).
 */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ym = (s) => { if (!s) return '-'; const [y, m] = s.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
const addM = (s, n) => { const [y, m] = s.split('-').map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
// Same moment n calendar months later in Bangladesh time (31 Jan + 1 month = 28/29 Feb).
const addMs = (ms, n) => { const d = new Date(ms + 6 * 3600e3), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d.getTime() - 6 * 3600e3; };
const ago = (ms) => { if (!ms) return 'never'; const s = Math.round((Date.now() - ms) / 1000); if (s < 90) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} h ago`; return `${Math.round(s / 86400)} days ago`; };
// "9 Jan 2027, 11:59 PM" in Bangladesh time (the panel can be opened from anywhere). off_at is the first moment without internet.
const dt = (ms) => new Date(ms).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
// An exact net-off moment is stored as a negative extend_until. Monthly customers show the last minute (off_at - 1 min), exact ones the moment itself.
const fixed = (x) => Number(x.extend_until) < 0;
const untilMs = (x) => (fixed(x) ? x.off_at : x.off_at - 60e3);
const left = (ms) => { const s = (ms - Date.now()) / 1000; if (s <= 0) return 'now'; if (s < 3600) return `in ${Math.ceil(s / 60)} min`; if (s < 86400) return `in ${Math.round(s / 3600)} h`; const d = Math.round(s / 86400); return `in ${d} day${d > 1 ? 's' : ''}`; };
const SOON = 3 * 86400e3;
// datetime-local value in Dhaka time, and back.
const toLocal = (ms) => new Date(ms + 6 * 3600e3).toISOString().slice(0, 16);
const fromLocal = (v) => Date.parse(v + ':00+06:00');
const size = (b) => b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`;
const ST = { active: 'Active', expired: 'Expired', blocked: 'Blocked', disabled: 'Disabled' };
const ERR = { already_paid: 'This month is already marked paid', mac_taken: 'This MAC already belongs to another customer', invalid: 'Invalid data', rate_limited: 'Too many requests, try again shortly', limit: 'Limit reached', not_found: 'Not found' };
const FIELD = { until: 'Date and time', at: 'Date and time', add: 'Time change', speed: 'Speed (0 to 1000 Mbps)', expire_at: 'Net on until', days: 'Days', name: 'Name', phone: 'Phone', fee: 'Monthly fee', paid_through: 'Paid through', mac: 'MAC address', devices: 'Devices (max 8)', month: 'Month', months: 'Months', amount: 'Amount', due_day: 'Due day (1-28)', title: 'Title', message: 'Message', pay_info: 'Payment info', new_title: 'New-user page title', new_message: 'New-user page message', contact: 'Contact number' };
const mbps = (n) => (Number(n) > 0 ? `${Number(n)} Mbps` : 'no limit');

class NetworkControl {
  constructor(host) { this.host = host; this.csrf = ''; this.d = null; this.speeds = new Map(); this.tab = 'customers'; this.q = ''; this.filter = 'all'; this.modal = null; this.key = null; }
  async api(path, method = 'GET', body) {
    const r = await fetch(path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': this.csrf }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 401 || r.status === 423) { location.href = '/'; throw new Error('auth'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || 'error'); e.j = j; throw e; }
    return j;
  }
  toast(msg, err = false) { document.querySelector('.nc-toast')?.remove(); const t = document.createElement('div'); t.className = 'nc-toast' + (err ? ' err' : ''); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2800); }
  fail(e) { const j = e.j || {}; this.toast(j.error === 'invalid' ? `${FIELD[j.field] || j.field} is invalid` : j.error === 'mac_taken' ? `${ERR.mac_taken}: ${j.mac}` : ERR[j.error] || 'Something went wrong, please try again', true); }
  async init() {
    if (!this.bound) { this.host.addEventListener('click', (e) => this.onClick(e)); this.host.addEventListener('input', (e) => this.onInput(e)); this.bound = true; }
    const me = await fetch('/api/auth/me', { credentials: 'same-origin' }); const d = await me.json().catch(() => ({}));
    if (!me.ok || !d.csrf) { this.host.innerHTML = '<div class="nc-card nc-empty">Sign in again.</div>'; return; }
    this.csrf = d.csrf; await this.load();
  }
  async load() {
    try { this.d = await this.api('/api/net/state'); }
    catch (e) { this.host.innerHTML = `<div class="nc nc-card nc-empty">Network Control could not load. Check that the database migration (0011_network.sql) has run.</div>`; return; }
    try { this.speeds = new Map(((await this.api('/api/net/limits')).speeds || []).map((s) => [s.customer_id, s])); } catch { this.speeds = new Map(); } // speeds are optional: the panel still works without them
    this.render();
  }
  counts() { const c = { active: 0, expired: 0, blocked: 0 }; for (const x of this.d.customers) c[x.status === 'active' ? 'active' : x.status === 'expired' ? 'expired' : 'blocked']++; return c; }
  render() {
    const d = this.d, c = this.counts(), r = d.router;
    const online = r && r.last_sync && Date.now() - r.last_sync < 5 * 60e3;
    const tabs = [['customers', 'Customers'], ['online', 'Online'], ['devices', 'Devices'], ['payments', 'Payments'], ['router', 'Router'], ['settings', 'Settings']];
    this.host.innerHTML = `<div class="nc">
      <div class="nc-card nc-head"><div><h2 class="nc-title">Network Control</h2>
        <div class="nc-sub">Router: ${r ? (online ? '🟢 Connected' : '🔴 Offline') + ` · last sync ${esc(ago(r.last_sync))}` : 'not set up yet'} · unpaid customers are blocked automatically on day ${esc(d.settings.due_day)} of each month · block, speed and time changes reach the router within about 20 seconds</div></div>
        <button class="nc-btn pri" data-act="add">+ New customer</button></div>
      <div class="nc-stats">
        <div class="nc-stat"><b>${c.active}</b>Active</div><div class="nc-stat"><b>${c.expired}</b>Expired</div>
        <div class="nc-stat"><b>${c.blocked}</b>Blocked/Off</div><div class="nc-stat"><b>৳${esc(d.month?.total ?? 0)}</b>Collected this month</div></div>
      <div class="nc-tabs">${tabs.map(([k, l]) => `<button class="nc-tab ${this.tab === k ? 'on' : ''}" data-tab-nc="${k}">${l}</button>`).join('')}</div>
      <div id="nc-body">${this.body()}</div></div>`;
    if (this.tab === 'payments') this.loadPayments();
  }
  body() { return ({ customers: () => this.vCustomers(), online: () => this.vOnline(), devices: () => this.vDevices(), payments: () => '<div class="nc-card nc-empty" id="nc-pay">Loading…</div>', router: () => this.vRouter(), settings: () => this.vSettings() })[this.tab](); }
  vCustomers() {
    const q = this.q.toLowerCase(), soon = (x) => x.status === 'active' && x.off_at && x.off_at - Date.now() < SOON,
      list = this.d.customers.filter((x) => (this.filter === 'all' || (this.filter === 'due' ? x.status !== 'active' : this.filter === 'soon' ? soon(x) : x.status === 'active')) && (!q || x.name.toLowerCase().includes(q) || (x.phone || '').includes(q) || x.devices.some((v) => v.mac.includes(q))));
    const flt = [['all', 'All'], ['soon', `Off soon (${this.d.customers.filter(soon).length})`], ['due', 'Due/Blocked'], ['ok', 'Active']];
    return `<div class="nc-list"><div class="nc-row"><input class="nc-in nc-grow" data-q placeholder="Search by name, phone or MAC" value="${esc(this.q)}">
      ${flt.map(([k, l]) => `<button class="nc-tab ${this.filter === k ? 'on' : ''}" data-filter="${k}">${l}</button>`).join('')}</div>
      ${list.length ? list.map((x) => this.custCard(x)).join('') : `<div class="nc-card nc-empty">${this.d.customers.length ? 'No matches' : 'No customers yet. Tap "+ New customer".'}</div>`}</div>`;
  }
  speedLine(x) { const s = this.speeds.get(x.id); return s && (s.down > 0 || s.up > 0) ? `<div class="nc-sub">⚡ Download ${esc(mbps(s.down))} · Upload ${esc(mbps(s.up))}</div>` : ''; }
  custCard(x) {
    const due = x.behind > 0 && x.fee && !fixed(x) ? ` · ${x.behind} month(s) due (৳${x.behind * x.fee})` : '';
    return `<div class="nc-card nc-item"><div class="nc-row"><span class="nc-name nc-grow">${x.online ? '🟢' : '⚪'} ${esc(x.name)}</span><span class="nc-pill ${esc(x.status)}">${ST[x.status]}</span></div>
      <div class="nc-sub">${x.phone ? esc(x.phone) + ' · ' : ''}${x.package ? esc(x.package) + ' · ' : ''}${x.fee ? `৳${esc(x.fee)}/month` : 'Free (fee 0)'}</div>
      ${x.fee && !fixed(x) ? `<div class="nc-sub">Paid through ${esc(ym(x.paid_through))}${esc(due)}</div>` : ''}
      ${x.bill_count ? `<div class="nc-sub">🧾 Bill due <b>৳${esc(x.bill_total)}</b> · ${esc(x.bill_count)} month(s) unpaid</div>` : ''}
      ${this.speedLine(x)}${this.offLine(x)}
      <div>${x.devices.length ? x.devices.map((v) => `<div class="nc-mac">${esc(v.mac)}${v.label ? ' · ' + esc(v.label) : ''}</div>`).join('') : '<div class="nc-sub">⚠️ No devices, so blocking and speed limits will not work</div>'}</div>
      <div class="nc-row">${x.fee > 0 ? `<button class="nc-btn ok" data-act="pay" data-id="${x.id}">Mark paid</button>` : ''}<button class="nc-btn" data-act="bills" data-id="${x.id}">Bills</button><button class="nc-btn" data-act="expiry" data-id="${x.id}">Set time</button>${x.fee > 0 && !fixed(x) ? `<button class="nc-btn" data-act="extend" data-id="${x.id}">Extend time</button>` : ''}<button class="nc-btn" data-act="edit" data-id="${x.id}">Edit</button>
      <button class="nc-btn ${x.manual_block ? '' : 'bad'}" data-act="block" data-id="${x.id}">${x.manual_block ? 'Unblock' : 'Block'}</button></div></div>`;
  }
  // When the internet stops (or stopped) for this customer.
  offLine(x) {
    if (!x.off_at) return x.fee ? '' : '<div class="nc-sub">🟢 Net never turns off (free)</div>';
    const fx = fixed(x) ? ' · exact time' : '';
    if (x.status === 'expired') return `<div class="nc-sub">🔴 Net off since ${esc(dt(x.off_at))}${fx}</div>`;
    if (x.status !== 'active') return `<div class="nc-sub">Net would run until ${esc(dt(untilMs(x)))}${fx}</div>`;
    const warn = x.off_at - Date.now() < SOON ? '🟠' : '🟢';
    return `<div class="nc-sub">${warn} Net on until <b>${esc(dt(untilMs(x)))}</b> (off ${esc(left(x.off_at))})${x.extended ? ' · extra time given' : ''}${fx}</div>`;
  }
  // Exact net-off moment: add or reduce time, set an exact date, or go back to the monthly rule.
  openExpiry(x) {
    const base = x.off_at ? untilMs(x) : Date.now() + 86400e3;
    const now = !x.off_at ? 'This customer has no end time (free, never expires). Set one to make it a trial.' : x.status === 'expired' ? `Net is off since ${dt(x.off_at)}.` : `Net is on until ${dt(untilMs(x))}.`;
    const steps = [[60, '1 hour'], [1440, '1 day'], [10080, '7 days'], [43200, '30 days']];
    this.showModal(`<div class="nc-name">Net time: ${esc(x.name)}</div>
      <div class="nc-sub">${esc(now)}${fixed(x) ? ' This is an exact time.' : ' It follows the monthly billing rule.'} A change reaches the router within about 20 seconds.</div>
      <div class="nc-lbl">Add time</div>
      <div class="nc-row">${steps.map(([m, l]) => `<button class="nc-btn" data-act="exp-add" data-id="${x.id}" data-min="${m}">+${l}</button>`).join('')}</div>
      <div class="nc-lbl">Reduce time</div>
      <div class="nc-row">${steps.map(([m, l]) => `<button class="nc-btn bad" data-act="exp-add" data-id="${x.id}" data-min="${-m}">-${l}</button>`).join('')}</div>
      <label class="nc-lbl">Or set the exact moment the net turns off (Bangladesh time)<input class="nc-in" type="datetime-local" name="at" value="${esc(toLocal(base))}"></label>
      <div class="nc-row"><button class="nc-btn pri nc-grow" data-act="exp-at" data-id="${x.id}">Save time</button><button class="nc-btn" data-act="close">Cancel</button></div>
      ${fixed(x) ? `<div class="nc-row"><button class="nc-btn" data-act="exp-clear" data-id="${x.id}">Back to monthly billing</button></div>` : ''}`);
  }
  // Bill months of one customer: add a month with its amount, mark paid / unpaid, change the amount, remove.
  async openBills(x) {
    const j = await this.api(`/api/net/customers/${x.id}/dues`), dues = j.dues || [];
    const unpaid = dues.filter((d) => !d.paid), total = unpaid.reduce((t, d) => t + d.amount, 0);
    const now = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 7);
    const row = (d) => `<div class="nc-row" data-due="${d.id}"><span class="nc-grow nc-name">${esc(ym(d.month))}${d.note ? ` <span class="nc-sub">${esc(d.note)}</span>` : ''}</span>
      ${d.paid ? `<span class="nc-sub">৳${esc(d.amount)}</span>` : `<input class="nc-in" type="number" min="1" data-due-amt="${d.id}" value="${esc(d.amount)}" aria-label="Amount">`}
      <button class="nc-btn ${d.paid ? 'ok' : 'bad'}" data-act="due-paid" data-id="${d.id}" data-paid="${d.paid ? 0 : 1}">${d.paid ? '✓ Paid' : 'Unpaid'}</button>
      <button class="nc-btn bad" data-act="due-rm" data-id="${d.id}" aria-label="Remove">✕</button></div>`;
    this.showModal(`<div class="nc-name">Bills: ${esc(x.name)}</div>
      <div class="nc-sub">${unpaid.length ? `Unpaid: <b>৳${esc(total)}</b> · ${unpaid.length} month(s)` : 'No unpaid bill.'} The customer sees the unpaid months on the router page when the net is off. Tap Unpaid / Paid to switch. Paying here does not change the net time.</div>
      <div class="nc-lbl">Add a due month</div>
      <div class="nc-grid2"><label class="nc-lbl">Month<input class="nc-in" type="month" name="due_month" value="${esc(now)}"></label>
      <label class="nc-lbl">Amount (৳)<input class="nc-in" type="number" min="1" name="due_amount" value="${esc(x.fee || '')}"></label></div>
      <label class="nc-lbl">Note (optional)<input class="nc-in" name="due_note" maxlength="60"></label>
      <div class="nc-row"><button class="nc-btn pri nc-grow" data-act="due-add" data-id="${x.id}">Add month</button><button class="nc-btn" data-act="close">Close</button></div>
      <div class="nc-lbl">Months</div>
      ${dues.length ? dues.map(row).join('') : '<div class="nc-sub">No months added yet.</div>'}`);
    this.billsFor = x.id;
  }
  openExtend(x) {
    const base = Math.max(x.off_at || Date.now(), Date.now());
    this.showModal(`<div class="nc-name">Extend time: ${esc(x.name)}</div>
      <div class="nc-sub">${x.status === 'expired' ? `Net is off since ${esc(dt(x.off_at))}.` : `Net is on until ${esc(dt(untilMs(x)))}.`} Extra time keeps the net on without a payment; the bill stays due.</div>
      <div class="nc-lbl">Add days</div>
      <div class="nc-row">${[1, 3, 7, 15, 30].map((d) => `<button class="nc-btn" data-act="ext-days" data-id="${x.id}" data-days="${d}">+${d} day${d > 1 ? 's' : ''}</button>`).join('')}</div>
      <label class="nc-lbl">Or keep the net on until (Bangladesh time)<input class="nc-in" type="datetime-local" name="until" value="${esc(toLocal(base + 86400e3))}"></label>
      <div class="nc-row"><button class="nc-btn pri nc-grow" data-act="ext-until" data-id="${x.id}">Save date</button><button class="nc-btn" data-act="close">Cancel</button></div>
      ${Number(x.extend_until) > 0 ? `<div class="nc-row"><button class="nc-btn bad" data-act="ext-clear" data-id="${x.id}">Remove extra time</button></div>` : ''}`);
  }
  vOnline() {
    const d = this.d, loose = d.seen.filter((v) => !v.owner && (v.online || v.down + v.up > 0));
    const all = [...d.customers.map((c) => ({ name: c.name, ...c })), ...loose.map((v) => ({ name: `${v.host || v.mac} (not assigned)`, ...v }))]
      .sort((a, b) => b.online - a.online || b.down + b.up - (a.down + a.up));
    const line = (x) => `↓ ${size(x.down)} download · ↑ ${size(x.up)} upload · Total ${size(x.down + x.up)}`;
    return `<div class="nc-list"><div class="nc-card nc-item"><div class="nc-name">This month: ${size(d.total.down + d.total.up)}</div>
      <div class="nc-sub">${line(d.total)}</div><div class="nc-sub">🟢 ${d.seen.filter((v) => v.online).length} device(s) online now. Resets on the 1st of every month.</div></div>
      ${all.map((x) => `<div class="nc-card nc-item"><div class="nc-row"><span class="nc-name nc-grow">${esc(x.name)}</span><span class="nc-pill ${x.online ? 'active' : 'disabled'}">${x.online ? 'Online' : 'Offline'}</span></div>
        <div class="nc-sub">${line(x)}</div></div>`).join('')}</div>`;
  }
  vDevices() {
    const s = [...this.d.seen].sort((a, b) => b.online - a.online), on = s.filter((v) => v.online).length;
    return `<div class="nc-list"><div class="nc-card nc-sub">🟢 ${on} online · ⚪ ${s.length - on} offline. Devices seen on the router in the last 30 days. ${this.d.settings.block_unknown ? 'Block unknown devices is ON: unassigned devices get no internet and see the new-user page.' : 'Unassigned devices are not blocked (Block unknown devices is off in Settings).'}</div>
      ${s.length ? s.map((v) => `<div class="nc-card nc-row"><div class="nc-grow"><div class="nc-name">${v.online ? '🟢' : '⚪'} ${esc(v.host || 'Unnamed device')}</div><div class="nc-mac">${esc(v.mac)} · ${esc(v.ip)} · ${v.online ? 'Online' : 'Offline'}</div>
        <div class="nc-sub">${v.owner ? 'Customer: ' + esc(v.owner) : '⚠️ Not assigned'}</div></div>${v.owner ? '' : `<button class="nc-btn" data-act="add" data-mac="${esc(v.mac)}" data-host="${esc(v.host)}">Add as customer</button>`}</div>`).join('') : '<div class="nc-card nc-empty">The router has not reported yet. Set it up in the Router tab first.</div>'}</div>`;
  }
  async loadPayments() {
    try { const j = await this.api('/api/net/payments'); const el = this.host.querySelector('#nc-pay'); if (!el) return;
      el.outerHTML = j.payments.length ? `<div class="nc-list">${j.payments.map((p) => `<div class="nc-card nc-row"><div class="nc-grow"><div class="nc-name">${esc(p.customer_name)} · ৳${esc(p.amount)}</div>
        <div class="nc-sub">${esc(ym(p.from_month))}${p.months > 1 ? ' – ' + esc(ym(p.to_month)) : ''} · ${esc(new Date(p.at).toLocaleString('en-GB'))}${p.note ? ' · ' + esc(p.note) : ''}</div></div></div>`).join('')}</div>` : '<div class="nc-card nc-empty">No payments yet</div>';
    } catch (e) { this.fail(e); }
  }
  vRouter() {
    const r = this.d.router, k = this.key, boot = k ? `(sleep 60; ${k}) > /tmp/netctl-install.log 2>&1 &` : '';
    return `<div class="nc-list"><div class="nc-card nc-item"><div class="nc-name">Router connection</div>
      <div class="nc-sub">${r ? `Router key ••••${esc(r.token_hint)} · last sync ${esc(ago(r.last_sync))}${r.last_count != null ? ` · ${esc(r.last_count)} device(s) blocked now` : ''}` : 'No router key yet.'}</div>
      ${k ? `<div class="nc-sub">Copy one of these now. The key is shown only once.</div>
        <div class="nc-name">A) Startup line (no app needed, uses the router web page)</div><div class="nc-code">${esc(boot)}</div>
        <div class="nc-row"><button class="nc-btn pri" data-act="copy" data-which="boot">Copy startup line</button></div>
        <div class="nc-name">B) SSH command (Termux, ConnectBot, JuiceSSH)</div><div class="nc-code">${esc(k)}</div>
        <div class="nc-row"><button class="nc-btn" data-act="copy" data-which="ssh">Copy SSH command</button></div>` : ''}
      <div class="nc-row"><button class="nc-btn ${r ? '' : 'pri'}" data-act="key">${r ? 'Generate new key & install command' : 'Generate router key & install command'}</button></div>
      ${r ? '<div class="nc-sub">A new key disables the current setup. Replace the startup line (or run the SSH command again) with the new one.</div>' : ''}</div>
      <div class="nc-card"><div class="nc-name">Setup A: from the router web page (no Termux)</div><ol class="nc-steps">
        <li>Connect a phone or TV to the Xiaomi (OpenWrt) router and open <span class="nc-mac">192.168.1.1</span>. The router must have internet.</li>
        <li>Log in, then open <b>System → Startup</b> and the <b>Local Startup</b> tab.</li>
        <li>Paste the startup line on a new line <b>above</b> <span class="nc-mac">exit 0</span>, then tap <b>Save</b>.</li>
        <li>Open <b>System → Reboot → Perform reboot</b>. Wait about 3 minutes.</li>
        <li>This page shows "Connected" and the Devices tab lists the phones. Leave the line in place: it safely re-applies after every reboot.</li></ol></div>
      <div class="nc-card"><div class="nc-name">Setup B: SSH</div><ol class="nc-steps">
        <li>Phone on the Xiaomi Wi‑Fi, open an SSH app and connect to <span class="nc-mac">root@192.168.1.1</span>.</li>
        <li>Paste the SSH command and press Enter. It ends with "Done".</li></ol></div>
      <div class="nc-card nc-sub">Customers can check their own bill and when their net turns off at <span class="nc-mac">192.168.1.1:8081/cgi-bin/bill</span> (Bangla page, works while connected to the Xiaomi Wi‑Fi).</div>
      <div class="nc-card nc-sub">Important: every user must be on the Xiaomi Wi‑Fi, and each phone must use its device MAC for this Wi‑Fi (turn off "Private/Randomized MAC").</div></div>`;
  }
  vSettings() {
    const s = this.d.settings;
    return `<div class="nc-list"><div class="nc-card nc-item"><div class="nc-name">Billing</div>
      <label class="nc-lbl">Payment due day (day of month)<input class="nc-in" type="number" min="1" max="28" name="due_day" value="${esc(s.due_day)}"></label>
      <label class="nc-lbl">Contact number (shown on both pages)<input class="nc-in" name="contact" inputmode="tel" maxlength="60" value="${esc(s.contact)}" placeholder="01XXXXXXXXX"></label></div>
      <div class="nc-card nc-item"><div class="nc-name">Billing page (Bangla) · customers with unpaid bills</div>
      <label class="nc-lbl">Title<input class="nc-in" name="title" maxlength="80" value="${esc(s.title)}"></label>
      <label class="nc-lbl">Message<textarea class="nc-in" name="message" maxlength="400">${esc(s.message)}</textarea></label>
      <label class="nc-lbl">Payment info (e.g. বিকাশ 01XXXXXXXXX)<textarea class="nc-in" name="pay_info" maxlength="200">${esc(s.pay_info)}</textarea></label></div>
      <div class="nc-card nc-item"><div class="nc-name">New-user page (Bangla) · devices not added to any customer</div>
      <label class="nc-row nc-sub"><input type="checkbox" name="block_unknown" ${s.block_unknown ? 'checked' : ''}> Block unknown devices (for an open Wi‑Fi without password)</label>
      <div class="nc-sub">⚠️ Before turning this on, add your own phone, TV and other devices as a customer with fee 0 (free), or they will lose internet too.</div>
      <label class="nc-lbl">Title<input class="nc-in" name="new_title" maxlength="80" value="${esc(s.new_title)}"></label>
      <label class="nc-lbl">Message<textarea class="nc-in" name="new_message" maxlength="400">${esc(s.new_message)}</textarea></label></div>
      <div class="nc-card nc-item"><div class="nc-row"><button class="nc-btn pri" data-act="save-settings">Save</button></div>
      <div class="nc-sub">The due day and "Block unknown devices" apply within about 20 seconds. After changing any page text or the contact number, reboot the router (or run the install command again) so it gets the new pages.</div></div>
      <div class="nc-card nc-item"><div class="nc-name">Offline page</div>
      <div class="nc-sub">Shown on phones only while the router itself has no internet (the sign-in-to-network page). Its text is edited on its own page and reaches the router within about 30 seconds.</div>
      <div class="nc-row"><a class="nc-btn" href="/offline-edit.html">Edit offline page</a></div></div></div>`;
  }
  cust(id) { return this.d.customers.find((x) => x.id === Number(id)); }
  openForm(x, preset = {}) {
    const n = this.d.now, devs = x ? x.devices : preset.mac ? [{ mac: preset.mac, label: preset.host || '' }] : [{ mac: '', label: '' }];
    const months = []; for (let i = -3; i <= 3; i++) months.push(addM(n.ym, i)); const pt = x ? x.paid_through : n.ym; if (!months.includes(pt)) months.unshift(pt);
    const sp = (x && this.speeds.get(x.id)) || { down: 0, up: 0 };
    const seenOpts = this.d.seen.filter((v) => !v.owner || (x && x.devices.some((d) => d.mac === v.mac))).map((v) => `<option value="${esc(v.mac)}|${esc(v.host)}">${esc(v.host || 'Unnamed')} · ${esc(v.mac)}</option>`).join('');
    this.showModal(`<div class="nc-name">${x ? 'Edit customer' : 'New customer'}</div>
      <label class="nc-lbl">Name<input class="nc-in" name="name" maxlength="80" value="${esc(x?.name || preset.host || '')}"></label>
      <div class="nc-grid2"><label class="nc-lbl">Phone<input class="nc-in" name="phone" inputmode="tel" maxlength="20" value="${esc(x?.phone || '')}"></label>
      <label class="nc-lbl">Monthly fee (৳, 0 = free)<input class="nc-in" name="fee" type="number" min="0" value="${esc(x?.fee ?? 500)}"></label></div>
      <div class="nc-grid2"><label class="nc-lbl">Package<input class="nc-in" name="package" maxlength="40" value="${esc(x?.package || '')}" placeholder="e.g. 10 Mbps"></label>
      <label class="nc-lbl">Paid through month<select class="nc-in" name="paid_through">${months.map((m) => `<option value="${m}" ${m === pt ? 'selected' : ''}>${esc(ym(m))}</option>`).join('')}</select></label></div>
      <label class="nc-lbl">Net on until (optional, Bangladesh time). Leave empty to follow the monthly billing rule<input class="nc-in" type="datetime-local" name="expire_at" value="${esc(x && fixed(x) ? toLocal(-x.extend_until) : '')}"></label>
      <select class="nc-in" data-pick-exp><option value="">Quick: set the end time from now…</option><option value="60">After 1 hour</option><option value="1440">After 1 day</option><option value="10080">After 7 days</option><option value="43200">After 30 days</option><option value="m1">After 1 month</option></select>
      <div class="nc-lbl">Devices (MAC address)</div><div id="nc-devs">${devs.map((d) => this.devRow(d)).join('')}</div>
      <div class="nc-row"><button class="nc-btn" data-act="dev-add">+ Device</button>${seenOpts ? `<select class="nc-in nc-grow" data-pick-seen><option value="">Pick from devices seen on router…</option>${seenOpts}</select>` : ''}</div>
      <label class="nc-lbl">Note<input class="nc-in" name="note" maxlength="200" value="${esc(x?.note || '')}"></label>
      ${x ? `<label class="nc-row nc-sub"><input type="checkbox" name="enabled" ${x.enabled ? 'checked' : ''}> Connection enabled (unchecked = always blocked)</label>` : ''}
      <div class="nc-row"><button class="nc-btn pri nc-grow" data-act="save" data-id="${x ? x.id : ''}">Save</button><button class="nc-btn" data-act="close">Cancel</button></div>
      ${x ? `<div class="nc-row"><button class="nc-btn bad" data-act="delete" data-id="${x.id}">Delete customer</button><button class="nc-btn" data-act="history" data-id="${x.id}">Payment history</button></div><div id="nc-hist"></div>` : ''}`);
    this.editing = x || null;
  }
  devRow(d) { return `<div class="nc-row" data-dev><input class="nc-in nc-grow" data-mac placeholder="AA:BB:CC:DD:EE:FF" value="${esc(d.mac)}" autocapitalize="characters"><input class="nc-in nc-grow" data-label placeholder="e.g. phone" maxlength="40" value="${esc(d.label || '')}"><button class="nc-btn bad" data-act="dev-rm">✕</button></div>`; }
  openPay(x) {
    this.showModal(`<div class="nc-name">Mark paid: ${esc(x.name)}</div>
      <div class="nc-sub">Currently paid through ${esc(ym(x.paid_through))}${x.behind ? ` · ${x.behind} month(s) due` : ''}${fixed(x) ? '. This customer has an exact end time: paying removes it and returns to monthly billing.' : ''}</div>
      <div class="nc-grid2"><label class="nc-lbl">Months<select class="nc-in" name="months">${[1, 2, 3, 4, 5, 6, 12].map((m) => `<option value="${m}" ${m === Math.max(1, Math.min(x.behind, 12)) ? 'selected' : ''}>${m} month${m > 1 ? 's' : ''}</option>`).join('')}</select></label>
      <label class="nc-lbl">Amount (৳)<input class="nc-in" name="amount" type="number" min="0" value="${esc(x.fee * Math.max(1, Math.min(x.behind, 12)))}"></label></div>
      <div class="nc-sub" id="nc-pay-to"></div>
      <label class="nc-lbl">Note (optional)<input class="nc-in" name="note" maxlength="120"></label>
      <div class="nc-row"><button class="nc-btn ok nc-grow" data-act="pay-save" data-id="${x.id}">Confirm</button><button class="nc-btn" data-act="close">Cancel</button></div>`);
    this.paying = x; this.payPreview();
  }
  payPreview() {
    const el = this.modal?.querySelector('#nc-pay-to'); if (!el || !this.paying) return; const m = Number(this.modal.querySelector('[name=months]').value);
    const to = addM(this.paying.paid_through, m), [y, mo] = addM(to, 1).split('-'), off = Date.parse(`${y}-${mo}-${String(this.d.settings.due_day).padStart(2, '0')}T00:00:00+06:00`);
    el.textContent = `After this payment: paid through ${ym(to)}, net on until ${dt(Math.max(off, Number(this.paying.extend_until) > 0 ? this.paying.extend_until : 0) - 60e3)}`;
  }
  showModal(html) {
    this.closeModal(); const m = document.createElement('div'); m.className = 'nc-modal'; m.innerHTML = `<div class="nc-sheet">${html}</div>`;
    m.addEventListener('click', (e) => { if (e.target === m) this.closeModal(); else this.onClick(e); });
    m.addEventListener('change', (e) => this.onChange(e)); m.addEventListener('input', (e) => this.onChange(e));
    document.body.appendChild(m); this.modal = m;
  }
  // Reload the data, then reopen the Bills sheet of the same customer.
  async reBills() { const cid = this.billsFor; await this.load(); const x = this.d?.customers.find((c) => String(c.id) === String(cid)); if (x) await this.openBills(x); }
  closeModal() { this.modal?.remove(); this.modal = null; this.paying = null; }
  val(n) { const el = this.modal.querySelector(`[name=${n}]`); return el ? (el.type === 'checkbox' ? el.checked : el.value) : undefined; }
  onChange(e) {
    if (e.type === 'change' && e.target.matches('[data-due-amt]')) {
      const v = Number(e.target.value), id = e.target.dataset.dueAmt;
      if (!Number.isInteger(v) || v < 1) { this.toast('Amount is invalid', true); return; }
      this.api(`/api/net/dues/${id}`, 'PUT', { amount: v }).then(() => { this.toast('Amount saved'); this.reBills(); }).catch((err) => { if (err.message !== 'auth') this.fail(err); });
      return;
    }
    if (e.target.matches('[name=months]')) { const x = this.paying; if (x) this.modal.querySelector('[name=amount]').value = x.fee * Number(e.target.value); this.payPreview(); }
    if (e.target.matches('[data-pick-exp]') && e.target.value) { // quick end time counted from now
      const v = e.target.value, at = v === 'm1' ? addMs(Date.now(), 1) : Date.now() + Number(v) * 60e3;
      this.modal.querySelector('[name=expire_at]').value = toLocal(at); e.target.value = '';
    }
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
    if (t.dataset.tabNc) { this.tab = t.dataset.tabNc; this.render(); if (this.tab === 'online') this.load(); return; }
    if (t.dataset.filter) { this.filter = t.dataset.filter; this.host.querySelector('#nc-body').innerHTML = this.vCustomers(); return; }
    const a = t.dataset.act, id = t.dataset.id;
    try {
      if (a === 'add') this.openForm(null, { mac: t.dataset.mac, host: t.dataset.host });
      else if (a === 'edit') this.openForm(this.cust(id));
      else if (a === 'pay') this.openPay(this.cust(id));
      else if (a === 'extend') this.openExtend(this.cust(id));
      else if (a === 'expiry') this.openExpiry(this.cust(id));
      else if (a === 'bills') await this.openBills(this.cust(id));
      else if (a === 'due-add') {
        const month = this.val('due_month'), amount = Number(this.val('due_amount'));
        if (!month) { this.toast('Pick a month', true); return; }
        t.disabled = true; try { await this.api(`/api/net/customers/${id}/dues`, 'POST', { month, amount, note: this.val('due_note') }); } finally { t.disabled = false; }
        this.toast(`${ym(month)} added`); await this.reBills();
      } else if (a === 'due-paid') {
        const paid = t.dataset.paid === '1';
        if (!paid && !confirm('Mark this month unpaid again?')) return;
        t.disabled = true; try { await this.api(`/api/net/dues/${id}`, 'PUT', { paid }); } finally { t.disabled = false; }
        this.toast(paid ? 'Marked paid' : 'Marked unpaid'); await this.reBills();
      } else if (a === 'due-rm') {
        if (!confirm('Remove this month from the bill?')) return;
        await this.api(`/api/net/dues/${id}`, 'DELETE'); this.toast('Removed'); await this.reBills();
      }
      else if (a === 'exp-add' || a === 'exp-at' || a === 'exp-clear') {
        const x = this.cust(id), now = Date.now(); let b, at;
        if (a === 'exp-add') { const mins = Number(t.dataset.min), cur = x.off_at ?? now; b = { add: mins }; at = (mins > 0 ? Math.max(cur, now) : cur) + mins * 60e3; }
        else if (a === 'exp-at') { if (!this.val('at')) { this.toast('Pick a date and time', true); return; } at = fromLocal(this.val('at')); b = { at }; }
        else b = { clear: true };
        if (at !== undefined && at <= now && !confirm('This time has already passed. The net turns off within about 20 seconds. Continue?')) return;
        if (a === 'exp-clear' && !confirm('Go back to the monthly billing rule? The net then follows the paid months again.')) return;
        t.disabled = true; let r; try { r = await this.api(`/api/net/limits/${id}/time`, 'POST', b); } finally { t.disabled = false; }
        this.closeModal(); this.toast(a === 'exp-clear' ? 'Back to monthly billing' : `Net ${r.status === 'active' ? 'on until' : 'off since'} ${dt(r.off_at)}`); await this.load();
      }
      else if (a === 'ext-days' || a === 'ext-until' || a === 'ext-clear') {
        const b = a === 'ext-days' ? { days: Number(t.dataset.days) } : a === 'ext-until' ? { until: fromLocal(this.val('until')) } : { clear: true };
        if (a === 'ext-clear' && !confirm('Remove the extra time? If the bill is unpaid, the net turns off within a minute.')) return;
        t.disabled = true; let r; try { r = await this.api(`/api/net/customers/${id}/extend`, 'POST', b); } finally { t.disabled = false; }
        this.closeModal(); this.toast(r.status === 'active' && r.off_at ? `Net on until ${dt(r.off_at - 60e3)}` : 'Extra time removed'); await this.load();
      }
      else if (a === 'close') this.closeModal();
      else if (a === 'dev-add') this.modal.querySelector('#nc-devs').insertAdjacentHTML('beforeend', this.devRow({ mac: '', label: '' }));
      else if (a === 'dev-rm') t.closest('[data-dev]').remove();
      else if (a === 'save') {
        const devices = [...this.modal.querySelectorAll('[data-dev]')].map((r) => ({ mac: r.querySelector('[data-mac]').value.trim(), label: r.querySelector('[data-label]').value.trim() })).filter((d) => d.mac);
        const x = this.editing, ev = this.val('expire_at');
        const b = { name: this.val('name'), phone: this.val('phone'), package: this.val('package'), fee: Number(this.val('fee') || 0), paid_through: this.val('paid_through'), note: this.val('note'), devices, enabled: x ? this.val('enabled') : true, manual_block: x ? !!x.manual_block : false };
        t.disabled = true;
        try {
          let cid;
          if (x) { await this.api(`/api/net/customers/${x.id}`, 'PUT', b); cid = x.id; } else cid = (await this.api('/api/net/customers', 'POST', b)).id;
          // End time: empty = monthly rule. An unchanged field keeps the exact stored moment (the field only shows minutes).
          const had = x && fixed(x);
          if (!ev) { if (had) await this.api(`/api/net/limits/${cid}/time`, 'POST', { clear: true }); }
          else if (!(had && ev === toLocal(-x.extend_until))) await this.api(`/api/net/limits/${cid}/time`, 'POST', { at: fromLocal(ev) });
        } finally { t.disabled = false; }
        this.closeModal(); this.toast('Saved. The router applies it within about 20 seconds.'); await this.load();
      } else if (a === 'pay-save') {
        t.disabled = true; try { const r = await this.api(`/api/net/customers/${id}/pay`, 'POST', { months: Number(this.val('months')), amount: this.val('amount') === '' ? undefined : Number(this.val('amount')), note: this.val('note') }); this.toast(`Payment saved: paid through ${ym(r.paid_through)}`); } finally { t.disabled = false; }
        this.closeModal(); await this.load();
      } else if (a === 'block') {
        const x = this.cust(id); if (!x.manual_block && !confirm(`Block ${x.name} now?`)) return;
        await this.api(`/api/net/customers/${x.id}`, 'PUT', { ...x, manual_block: !x.manual_block, enabled: !!x.enabled }); this.toast(x.manual_block ? 'Unblocked. The router applies it within about 20 seconds.' : 'Blocked. The router applies it within about 20 seconds.'); await this.load();
      } else if (a === 'delete') {
        if (!confirm('Delete this customer? Payment records are kept.')) return;
        await this.api(`/api/net/customers/${id}`, 'DELETE'); this.closeModal(); this.toast('Deleted'); await this.load();
      } else if (a === 'history') {
        const j = await this.api(`/api/net/customers/${id}`); const el = this.modal.querySelector('#nc-hist');
        el.innerHTML = j.payments.length ? j.payments.map((p) => `<div class="nc-sub">৳${esc(p.amount)} · ${esc(ym(p.from_month))}${p.months > 1 ? ' – ' + esc(ym(p.to_month)) : ''} · ${esc(new Date(p.at).toLocaleDateString('en-GB'))}</div>`).join('') : '<div class="nc-sub">No payments</div>';
      } else if (a === 'key') {
        if (this.d.router && !confirm('A new key stops the current router setup until you install again with the new command. Continue?')) return;
        const j = await this.api('/api/net/router/key', 'POST'); this.key = j.install; await this.load();
      } else if (a === 'copy') { await navigator.clipboard.writeText(t.dataset.which === 'boot' ? `(sleep 60; ${this.key}) > /tmp/netctl-install.log 2>&1 &` : this.key); this.toast('Copied'); }
      else if (a === 'save-settings') {
        const g = (n) => this.host.querySelector(`[name=${n}]`).value, strict = this.host.querySelector('[name=block_unknown]').checked;
        if (strict && !this.d.settings.block_unknown && !confirm('Unknown devices will lose internet within a minute. Have you added your own devices (fee 0)?')) return;
        await this.api('/api/net/settings', 'PUT', { due_day: Number(g('due_day')), title: g('title'), message: g('message'), pay_info: g('pay_info'), contact: g('contact'), new_title: g('new_title'), new_message: g('new_message'), block_unknown: strict }); this.toast('Saved'); await this.load();
      }
    } catch (err) { if (err.message !== 'auth') this.fail(err); }
  }
}

let instance = null;
export function initNetworkControl(host) { if (!instance || instance.host !== host) instance = new NetworkControl(host); instance.init(); return instance; }
import { render, custCard } from './ui.js';
Object.assign(NetworkControl.prototype, { render, custCard });
