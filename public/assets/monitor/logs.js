// Live Logs tab: filters, live stream, virtual list (only the visible rows are in the page) and CSV export. Newest entry on top.
import { APPS, CATEGORIES, appById, categoryName } from './apps.js';
import { rootDomain } from './domains.js';
import { protectionLabel, toCsv } from './rules.js';
import { clock, day, errText, esc, num, toast, when } from './ui.js';

const MAX_ROWS = 5000, MAX_EXPORT = 10000, OVER = 6;
const RANGES = [['', 'Any time'], ['15', 'Last 15 minutes'], ['60', 'Last hour'], ['1440', 'Last 24 hours'], ['10080', 'Last 7 days'], ['custom', 'Custom range']];
const local = (v) => (v ? Date.parse(v + ':00+06:00') : undefined); // datetime-local value, Bangladesh time
const reason = (id) => (/^\d+$/.test(id ?? '') ? 'rule' : (id === 'strict' ? 'Strict mode' : protectionLabel(id) ?? '').replace(/ \(.*/, ''));

export class LogView {
  /** act: { blockDomain(entry), blockApp(entry), unblock(ruleId) } */
  constructor({ provider, act }) { this.p = provider; this.act = act; this.f = {}; this.range = ''; this.paused = false; this.auto = true; this.reset(); }
  reset() { this.rows = []; this.ids = new Set(); this.queue = []; this.next = null; this.busy = false; }

  mount(el, users, devices) {
    this.el = el; this.users = users; const f = this.f, opt = (v, l, cur) => `<option value="${esc(v)}" ${v === (cur ?? '') ? 'selected' : ''}>${esc(l)}</option>`;
    el.innerHTML = `<div class="nc-card nc-list">
      <form class="rm-filters" role="search" aria-label="Log filters">
        <label class="nc-lbl">User<select name="user">${opt('', 'All users', f.user)}${users.map((u) => opt(u.id, u.name, f.user)).join('')}</select></label>
        <label class="nc-lbl">Device<select name="mac">${opt('', 'All devices', f.mac)}${devices.map((d) => opt(d.mac, `${d.hostname || d.mac} (${d.ip || 'no IP'})`, f.mac)).join('')}</select></label>
        <label class="nc-lbl">Domain contains<input type="search" name="q" maxlength="80" autocomplete="off" spellcheck="false" value="${esc(f.q)}"></label>
        <label class="nc-lbl">App<select name="app">${opt('', 'All apps', f.app)}${CATEGORIES.map((c) => `<optgroup label="${esc(c.name)}">${APPS.filter((a) => a.category === c.id).map((a) => opt(a.id, a.name, f.app)).join('')}</optgroup>`).join('')}</select></label>
        <label class="nc-lbl">Action<select name="action">${opt('', 'Allowed and blocked', f.action)}${opt('allowed', 'Allowed', f.action)}${opt('blocked', 'Blocked', f.action)}</select></label>
        <label class="nc-lbl">Time<select name="range">${RANGES.map(([v, l]) => opt(v, l, this.range)).join('')}</select></label>
        <label class="nc-lbl rm-custom" hidden>From<input type="datetime-local" name="from"></label><label class="nc-lbl rm-custom" hidden>To<input type="datetime-local" name="to"></label>
      </form>
      <div class="nc-row"><span class="nc-sub nc-grow" role="status" data-status></span>
        <button type="button" class="nc-btn" data-l="pause"></button>
        <label class="rm-check"><input type="checkbox" data-l="auto" ${this.auto ? 'checked' : ''}> Auto-scroll</label>
        <button type="button" class="nc-btn" data-l="csv">Export CSV</button></div>
      <div class="rm-table" role="table" aria-label="Traffic log, newest first">
        <div role="rowgroup"><div class="rm-tr rm-th" role="row">${['Time', 'User', 'Device IP', 'MAC', 'Domain', 'App', 'Protocol', 'Action', 'Block'].map((h) => `<span role="columnheader">${h}</span>`).join('')}</div></div>
        <div class="rm-body" role="rowgroup" tabindex="0" aria-label="Log entries, scroll with the arrow keys"><div class="rm-space"></div></div>
        <button type="button" class="nc-btn rm-new" data-l="show" hidden></button>
      </div>
      <div class="nc-row"><span class="nc-sub nc-grow" data-count></span><button type="button" class="nc-btn" data-l="older" hidden>Load older entries</button></div></div>`;
    this.body = el.querySelector('.rm-body'); el.querySelector('.rm-th').style.paddingRight = `${12 + this.body.offsetWidth - this.body.clientWidth}px`; // same width as the rows beside the scroll bar
    this.space = el.querySelector('.rm-space'); this.els = new Map();
    this.mq = matchMedia('(max-width:900px)'); this.onMq = () => { this.clearRows(); this.paint(); }; this.mq.addEventListener('change', this.onMq);
    this.body.addEventListener('scroll', () => this.onScroll(), { passive: true });
    this.table = el.querySelector('.rm-table'); this.table.addEventListener('pointerleave', () => this.flush());
    const form = el.querySelector('form'); let t = 0;
    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => this.setFilter(form), e.target.name === 'q' ? 300 : 0); });
    el.addEventListener('click', (e) => this.onClick(e));
    this.sync(); this.start();
  }
  unmount() { this.stop(); this.mq?.removeEventListener('change', this.onMq); this.el = null; }

  setFilter(form) {
    if (!this.el) return;
    const v = Object.fromEntries(new FormData(form)); this.range = v.range;
    this.el.querySelectorAll('.rm-custom').forEach((x) => { x.hidden = v.range !== 'custom'; });
    this.f = { user: v.user || undefined, mac: v.mac || undefined, q: v.q.trim() || undefined, app: v.app || undefined, action: v.action || undefined, ...(v.range === 'custom' ? { from: local(v.from), to: local(v.to) } : v.range ? { from: Date.now() - Number(v.range) * 60e3 } : {}) };
    this.start();
  }

  // Loads the newest page and opens the stream. The stream starts first, so nothing is lost in between; duplicates are dropped by id.
  async start() {
    this.stop(); this.reset(); this.clearRows(); this.msg('Loading log entries…');
    const ac = this.ac = new AbortController(); this.live = 'connecting'; this.sync();
    if (!this.paused) this.follow(ac);
    try { const r = await this.p.getLogs(this.f, { limit: 100 }); if (ac.signal.aborted) return; this.append(r); this.msg(''); this.flush(true); }
    catch { if (!ac.signal.aborted) this.msg('Could not load the log.', true); }
  }
  stop() { this.ac?.abort(); clearTimeout(this.timer); this.timer = 0; }
  async follow(ac) {
    let wait = 2000;
    while (!ac.signal.aborted) {
      try {
        this.live = 'live'; this.sync();
        for await (const e of this.p.streamLogs(this.f, ac.signal)) { wait = 2000; this.queue.push(e); if (this.queue.length > MAX_ROWS) this.queue.shift(); this.timer ||= setTimeout(() => { this.timer = 0; this.flush(); }, 250); }
        if (ac.signal.aborted) return;
      } catch { if (ac.signal.aborted) return; }
      this.live = 'retrying'; this.sync(); await new Promise((r) => setTimeout(r, wait)); wait = Math.min(wait * 2, 30000);
    }
  }
  append({ entries, next }) { for (const e of entries) if (!this.ids.has(e.id)) { this.ids.add(e.id); this.rows.push(e); } this.next = next; this.paint(); }

  // While somebody points at the top of the list, new rows wait behind a button: otherwise the row under the pointer would change just before a click.
  flush(force = false) {
    if (!this.el) return;
    const fresh = this.queue.filter((e) => !this.ids.has(e.id)), hold = !force && this.auto && (this.table.matches(':hover') || this.space.querySelector(':focus-visible')), b = this.el.querySelector('[data-l=show]');
    b.hidden = !(hold && fresh.length); if (hold) { if (fresh.length) b.textContent = `Show ${num(fresh.length)} new`; return; }
    this.queue = []; if (!fresh.length) return;
    for (const e of fresh) this.ids.add(e.id);
    this.rows.unshift(...fresh.reverse());
    while (this.rows.length > MAX_ROWS) { const e = this.rows.pop(); this.ids.delete(e.id); this.next = this.rows.at(-1).id; }
    this.space.style.height = `${this.rows.length * this.rowH()}px`;
    this.body.scrollTop = this.auto ? 0 : this.body.scrollTop + fresh.length * this.rowH(); // auto-scroll off: the rows being read stay where they are
    this.paint();
  }
  async older() {
    if (this.busy || !this.next) return; this.busy = true; const ac = this.ac;
    try { const r = await this.p.getLogs(this.f, { before: this.next, limit: 200 }); if (!ac.signal.aborted) this.append(r); } catch (e) { toast(errText(e), { err: true }); }
    this.busy = false; this.paint();
  }

  rowH() { return this.mq.matches ? 88 : 40; }
  clearRows() { for (const el of this.els?.values() ?? []) el.remove(); this.els?.clear(); }
  paint() {
    if (!this.el) return;
    const H = this.rowH(), n = this.rows.length; this.space.style.height = `${n * H}px`;
    const from = Math.max(0, Math.floor(this.body.scrollTop / H) - OVER), to = Math.min(n, Math.ceil((this.body.scrollTop + this.body.clientHeight) / H) + OVER), keep = new Set(); let ref = null;
    for (let i = to - 1; i >= from; i--) {
      const e = this.rows[i]; let el = this.els.get(e.id);
      if (!el) { el = this.row(e); this.els.set(e.id, el); this.space.insertBefore(el, ref); }
      el.style.transform = `translateY(${i * H}px)`; el.setAttribute('aria-rowindex', i + 2); keep.add(e.id); ref = el;
    }
    for (const [id, el] of this.els) if (!keep.has(id)) { el.remove(); this.els.delete(id); }
    this.table.setAttribute('aria-rowcount', this.next ? -1 : n + 1);
    this.el.querySelector('[data-count]').textContent = n ? `${num(n)} entries loaded${this.next ? '' : ', no older entries'}` : '';
    this.el.querySelector('[data-l=older]').hidden = !this.next;
    if (!n && !this.space.querySelector('.nc-empty') && this.loaded) this.msg(this.next ? 'No matches in the newest entries. Load older entries to keep searching.' : Object.values(this.f).some(Boolean) ? 'No entries match these filters.' : 'No traffic yet.');
    else if (n) this.space.querySelector('.nc-empty')?.remove();
  }
  row(e) {
    const el = document.createElement('div'); el.className = 'rm-tr'; el.setAttribute('role', 'row');
    const app = appById(e.app), ip = /^[\d.]+$|:/.test(e.domain), blocked = e.action === 'blocked', why = blocked ? reason(e.ruleId) : '', c = (k, html, title = '') => `<span role="cell" class="rm-c-${k}" ${title ? `title="${esc(title)}"` : ''}>${html}</span>`;
    const root = ip ? e.domain : rootDomain(e.domain), full = root !== e.domain && e.domain !== `www.${root}`; // main domain first, the full host name small behind it
    const chip = (a, label, aria) => `<button type="button" class="pv-chip" data-l="${a}" data-id="${esc(e.id)}" aria-label="${esc(aria)}">${label}</button>`;
    el.innerHTML = c('time', `<time datetime="${new Date(e.timestamp).toISOString()}">${esc(when(e.timestamp))}</time>`, `${day(e.timestamp)}, ${clock(e.timestamp)}`)
      + c('user', e.userName ? esc(e.userName) : '<i>No name</i>', e.userName ?? '') + c('ip', esc(e.deviceIp)) + c('mac', esc(e.mac))
      + c('domain', esc(root) + (e.hits > 1 ? ` <small>×${num(e.hits)}</small>` : '') + (full ? ` <small>${esc(e.domain)}</small>` : ''), ip ? `${e.domain} (server address: this connection hides the site name)` : e.protocol === 'QUIC' ? `${e.domain} (name from this device's HTTPS connection to the same server)` : e.domain)
      + c('app', app ? `${esc(app.name)} <small>${esc(categoryName(e.category))}</small>` : '<i>Other</i>', app ? `${app.name}, ${categoryName(e.category)}` : '') + c('proto', esc(e.protocol))
      + c('act', `<b class="${blocked ? 'rm-bad' : 'rm-ok'}">${blocked ? 'Blocked' : 'Allowed'}</b>${why ? ` <small>${esc(why)}</small>` : ''}`, why)
      + c('btn', blocked && /^\d+$/.test(e.ruleId ?? '') ? chip('unblock', 'Unblock', `Unblock ${e.domain}`) : blocked ? '' : (ip ? '' : chip('domain', 'Domain', `Block domain ${e.domain}`)) + (app && app.category !== 'vpn' ? chip('app', 'App', `Block app ${app.name}`) : ''));
    return el;
  }

  onScroll() {
    const H = this.rowH(); if (this.auto && this.body.scrollTop > H * 2) { this.auto = false; this.sync(); this.flush(); }
    this.paint(); if (this.next && this.body.scrollTop + this.body.clientHeight > (this.rows.length - 10) * H) this.older();
  }
  onClick(ev) {
    const b = ev.target.closest('[data-l]'); if (!b) return; const a = b.dataset.l, e = b.dataset.id && this.rows.find((x) => x.id === b.dataset.id);
    if (a === 'pause') { this.paused = !this.paused; if (this.paused) { this.stop(); this.ac = new AbortController(); this.flush(true); this.sync(); } else this.start(); }
    else if (a === 'auto') { this.auto = b.checked; if (this.auto) this.top(); }
    else if (a === 'show') this.top();
    else if (a === 'older') this.older();
    else if (a === 'csv') this.csv(b);
    else if (a === 'retry') this.start();
    else if (e) this.act[{ domain: 'blockDomain', app: 'blockApp', unblock: 'unblock' }[a]](e);
  }
  top() { this.body.scrollTop = 0; this.flush(true); if (document.activeElement?.dataset?.l === 'show') this.body.focus(); }
  sync() {
    if (!this.el) return;
    this.el.querySelector('[data-l=auto]').checked = this.auto;
    const p = this.el.querySelector('[data-l=pause]'); p.textContent = this.paused ? 'Resume live' : 'Pause'; p.setAttribute('aria-pressed', this.paused);
    this.el.querySelector('[data-status]').innerHTML = this.paused ? 'Paused. New entries are not shown.' : this.live === 'live' ? '<i class="rm-dot" aria-hidden="true"></i>Live' : this.live === 'retrying' ? 'Connection lost, trying again…' : 'Connecting…';
  }
  msg(text, retry = false) { this.loaded = !text || text.startsWith('No'); const old = this.space.querySelector('.nc-empty'); old?.remove(); if (!text) return this.paint(); const d = document.createElement('div'); d.className = 'nc-empty'; d.textContent = text; if (retry) { const b = document.createElement('button'); b.type = 'button'; b.className = 'nc-btn'; b.dataset.l = 'retry'; b.textContent = 'Try again'; d.append(' ', b); } this.space.append(d); }

  async csv(b) {
    b.disabled = true; const all = []; let before = null, cut = false;
    try {
      do { const r = await this.p.getLogs(this.f, { before, limit: 500 }); all.push(...r.entries); before = r.next; } while (before && all.length < MAX_EXPORT);
      cut = !!before; if (!all.length) { toast('No entries to export.'); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + toCsv(all)], { type: 'text/csv;charset=utf-8' })); a.download = `router-log-${new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); toast(cut ? `Exported the newest ${num(all.length)} entries. Narrow the time range for older ones.` : `Exported ${num(all.length)} entries.`);
    } catch (e) { toast(errText(e), { err: true }); } finally { b.disabled = false; }
  }
}
