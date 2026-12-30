// New layout for Network Control: replaces the header and the customer card.
const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/assets/net/ui.css'; document.head.appendChild(css);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = (ms) => new Date(ms).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
const month = (s) => (s ? new Date(s + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '-');
const NAMES = { active: 'Active', expired: 'Expired', blocked: 'Blocked', disabled: 'Disabled' };
const TABS = [['customers', '👥', 'Customers'], ['online', '📶', 'Online'], ['devices', '📱', 'Devices'], ['payments', '💳', 'Payments'], ['router', '📡', 'Router'], ['settings', '⚙️', 'Settings']];

export function render() {
  const d = this.d, c = this.counts(), r = d.router, up = r && r.last_sync && Date.now() - r.last_sync < 5 * 60e3;
  const seen = r && r.last_sync ? ` · synced ${Math.max(0, Math.round((Date.now() - r.last_sync) / 60e3))} min ago` : '';
  this.host.innerHTML = `<div class="nc">
    <div class="nc-hero"><div class="nc-hrow"><h2>Network Control</h2><span class="nc-live">${r ? (up ? '🟢 Router online' : '🔴 Router offline') : 'Router not set up'}</span></div>
      <small>Collected this month${esc(seen)}</small><strong>৳${esc(d.month?.total ?? 0)}</strong>
      <button class="nc-add" data-act="add">+ New customer</button></div>
    <div class="nc-kpis"><div><b>${c.active}</b>Active</div><div><b>${c.expired}</b>Expired</div><div><b>${c.blocked}</b>Blocked</div></div>
    <div class="nc-tabs">${TABS.map(([k, i, l]) => `<button class="nc-tab ${this.tab === k ? 'on' : ''}" data-tab-nc="${k}"><i>${i}</i>${l}</button>`).join('')}</div>
    <div id="nc-body">${this.body()}</div></div>`;
  if (this.tab === 'payments') this.loadPayments();
}

export function custCard(x) {
  const exact = Number(x.extend_until) < 0, sp = this.speeds.get(x.id);
  const net = !x.off_at ? (x.fee ? '-' : 'Always on') : when(exact ? x.off_at : x.off_at - 60e3);
  const bill = x.bill_count ? `৳${x.bill_total} due` : x.behind > 0 && x.fee && !exact ? `৳${x.behind * x.fee} due` : x.fee ? `৳${x.fee}/month` : 'Free';
  const btn = (act, label, cls = '') => `<button class="nc-btn ${cls}" data-act="${act}" data-id="${x.id}">${label}</button>`;
  return `<div class="nc-card nc-cust ${esc(x.status)}">
    <div class="nc-top"><span class="nc-av ${x.online ? 'on' : ''}">${esc([...x.name][0] || '?')}</span>
      <div class="nc-grow"><div class="nc-name">${esc(x.name)}</div><div class="nc-sub">${esc([x.phone, x.package].filter(Boolean).join(' · ') || (x.online ? 'Online' : 'Offline'))}</div></div>
      <span class="nc-pill ${esc(x.status)}">${NAMES[x.status]}</span></div>
    <div class="nc-facts"><div><small>${x.status === 'expired' ? 'Net off since' : 'Net on until'}</small>${esc(net)}</div><div><small>Bill</small>${esc(bill)}</div></div>
    <div class="nc-acts">${x.fee > 0 ? btn('pay', 'Mark paid', 'pri') : ''}${btn('expiry', 'Set time')}</div>
    <details><summary>More options</summary>
      ${x.fee && !exact ? `<div class="nc-sub">Paid through ${esc(month(x.paid_through))}</div>` : ''}
      ${sp && (sp.down > 0 || sp.up > 0) ? `<div class="nc-sub">⚡ ↓ ${esc(sp.down || '∞')} · ↑ ${esc(sp.up || '∞')} Mbps</div>` : ''}
      ${x.devices.length ? x.devices.map((v) => `<div class="nc-mac">${esc(v.mac)}${v.label ? ' · ' + esc(v.label) : ''}</div>`).join('') : '<div class="nc-sub">⚠️ No devices, so blocking will not work</div>'}
      <div class="nc-acts">${btn('bills', 'Bills')}${x.fee > 0 && !exact ? btn('extend', 'Extend') : ''}${btn('edit', 'Edit')}${btn('block', x.manual_block ? 'Unblock' : 'Block', x.manual_block ? '' : 'bad')}</div>
    </details></div>`;
}
