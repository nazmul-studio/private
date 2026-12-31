// New layout for Network Control: compact list with a bottom menu.
const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/assets/net/ui.css'; document.head.appendChild(css);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = (ms) => new Date(ms).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
const month = (s) => (s ? new Date(s + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '-');
const NAMES = { active: 'Active', expired: 'Expired', blocked: 'Blocked', disabled: 'Disabled' };
const TABS = [['customers', '👥', 'Customers'], ['online', '📶', 'Online'], ['devices', '📱', 'Devices'], ['payments', '💳', 'Payments'], ['router', '📡', 'Router'], ['settings', '⚙️', 'Settings']];

export function render() {
  const d = this.d, c = this.counts(), r = d.router, up = r && r.last_sync && Date.now() - r.last_sync < 5 * 60e3;
  const all = d.customers.length || 1, bar = (n, cls) => (n ? `<rect class="${cls}" x="${n.from}" width="${n.w}" height="8"/>` : '');
  let from = 0;
  const parts = [[c.active, 'a'], [c.expired, 'e'], [c.blocked, 'b']].map(([n, cls]) => { const w = (n / all) * 100, p = bar(n && { from, w }, cls); from += w; return p; }).join('');
  this.host.innerHTML = `<div class="nc">
    <header class="nc-hd"><div><h2>Network</h2><span class="nc-dot ${up ? 'on' : ''}">${r ? (up ? 'Router online' : 'Router offline') : 'Router not set up'}</span></div><button class="nc-fab" data-act="add" aria-label="New customer">+</button></header>
    ${this.tab === 'customers' ? `<section class="nc-sum"><small>Collected this month</small><strong>৳${esc(d.month?.total ?? 0)}</strong>
      <svg viewBox="0 0 100 8" preserveAspectRatio="none">${parts}</svg>
      <p><span class="a">${c.active} Active</span><span class="e">${c.expired} Expired</span><span class="b">${c.blocked} Blocked</span></p></section>` : `<h3 class="nc-page">${TABS.find(([k]) => k === this.tab)[2]}</h3>`}
    <div id="nc-body">${this.body()}</div>
    <nav class="nc-tabs">${TABS.map(([k, i, l]) => `<button class="nc-tab ${this.tab === k ? 'on' : ''}" data-tab-nc="${k}"><i>${i}</i>${l}</button>`).join('')}</nav></div>`;
  if (this.tab === 'payments') this.loadPayments();
}

export function custCard(x) {
  const exact = Number(x.extend_until) < 0, sp = this.speeds.get(x.id);
  const end = x.off_at ? (exact ? x.off_at : x.off_at - 60e3) : 0;
  const days = Math.ceil((x.off_at - Date.now()) / 86400e3);
  const chip = x.status !== 'active' ? NAMES[x.status] : !x.off_at ? '∞' : days > 1 ? `${days} days` : 'Today';
  const tone = x.status === 'active' ? (x.off_at && days <= 3 ? 'e' : 'a') : x.status === 'expired' ? 'e' : 'b';
  const due = x.bill_count ? x.bill_total : x.behind > 0 && x.fee && !exact ? x.behind * x.fee : 0;
  const btn = (act, label, cls = '') => `<button class="nc-btn ${cls}" data-act="${act}" data-id="${x.id}">${label}</button>`;
  return `<details class="nc-cust"><summary><span class="nc-av ${x.online ? 'on' : ''}">${esc([...x.name][0] || '?')}</span>
      <span class="nc-who"><b>${esc(x.name)}</b><small>${due ? `<em>৳${esc(due)} due</em>` : x.fee ? `৳${esc(x.fee)}/month` : 'Free'}</small></span>
      <span class="nc-chip ${tone}">${esc(chip)}</span></summary>
    <div class="nc-more">
      <dl><dt>${x.status === 'expired' ? 'Net off since' : 'Net on until'}</dt><dd>${esc(end ? when(end) : x.fee ? '-' : 'Always on')}</dd>
      ${x.phone ? `<dt>Phone</dt><dd>${esc(x.phone)}</dd>` : ''}
      ${x.fee && !exact ? `<dt>Paid through</dt><dd>${esc(month(x.paid_through))}</dd>` : ''}
      ${sp && (sp.down > 0 || sp.up > 0) ? `<dt>Speed</dt><dd>↓ ${esc(sp.down || '∞')} · ↑ ${esc(sp.up || '∞')} Mbps</dd>` : ''}
      <dt>Devices</dt><dd>${x.devices.length ? x.devices.map((v) => esc(v.mac + (v.label ? ' · ' + v.label : ''))).join('<br>') : '⚠️ None, so blocking will not work'}</dd></dl>
      <div class="nc-acts">${x.fee > 0 ? btn('pay', 'Mark paid', 'pri') : ''}${btn('expiry', 'Set time', x.fee > 0 ? '' : 'pri')}${btn('bills', 'Bills')}${x.fee > 0 && !exact ? btn('extend', 'Extend') : ''}${btn('edit', 'Edit')}${btn('block', x.manual_block ? 'Unblock' : 'Block', x.manual_block ? '' : 'bad')}</div>
    </div></details>`;
}
import { mountOnline } from './online.js';
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const ICONS = [
  'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M18 14a7 7 0 0 1 4 7',
  'M3 12h4l3-8 4 16 3-8h4',
  'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
  'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM2 10h20M6 15h4',
  'M4 14h16a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2zM6 17.5h.01M10 17.5h.01M15 14v-4M11.5 7a5 5 0 0 1 7 0M9 4.5a9 9 0 0 1 12 0',
  'M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0M16 4v4M8 10v4M18 16v4'];
TABS.forEach((t, i) => { t[1] = svg(ICONS[i]); });
const draw = render;
render = function () { draw.call(this); if (this.tab === 'online') mountOnline(this.host.querySelector('#nc-body')); };
