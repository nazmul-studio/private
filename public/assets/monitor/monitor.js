/**
 * ROUTER MONITOR: who uses which sites and apps (from the router's own traffic, not DNS), block rules, VPN protection and device names.
 * This file only knows RouterMonitorProvider and UserDirectory (contracts.js); provider.js picks mock or http.
 * Every dynamic value is escaped with esc(). Buttons use data-a: data-act and friends belong to the page-wide handler in app.js.
 */
import { APPS, CATEGORIES, appById } from './apps.js';
import { PROTECTION_SWITCHES, VPN_ALERT_AT } from './contracts.js';
import { extractDomains, MAX_BULK, rootDomain } from './domains.js';
import { LogView } from './logs.js';
import { createProvider } from './provider.js';
import { cleanPattern, inSchedule, internetRule, protectionLabel, ruleName } from './rules.js';
import { ago, bytes, dialog, empty, errText, esc, failed, loading, num, sw, toast, when } from './ui.js';

const TABS = [['overview', 'Overview'], ['logs', 'Live logs'], ['rules', 'Block rules'], ['vpn', 'VPN protection'], ['devices', 'Devices & users']];
const REFRESH = { overview: 30e3, vpn: 30e3, devices: 30e3 }, STATUS_MS = 30e3, OFFLINE_MS = 3 * 60e3; // the router reports every 20 seconds, the vault notes it at least once a minute
const LOGO = '<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="14" width="20" height="7" rx="2"/><path d="M6 17.5h.01M10 17.5h.01M8.5 10a5 5 0 017 0M5.5 6.5a9.5 9.5 0 0113 0"/><path class="rm-cut" d="M3 3l18 18"/></svg>';
const AUDIT = { rule_add: 'Rule added', rule_edit: 'Rule changed', rule_delete: 'Rule deleted', protection: 'Protection changed', name: 'Name changed' };
const LIMITS = ['A VPN that disguises itself as normal HTTPS cannot be recognised every time.', 'A VPN on someone\'s own server (VPS) is not on any list.', 'Mobile data does not pass through this router, so it is not monitored or blocked.'];

class RouterMonitor {
  constructor(host) { this.host = host; this.tab = 'overview'; this.scope = 'all'; this.q = ''; this.open = new Set(); this.rules = []; this.users = []; this.devices = []; }

  async init() {
    if (this.shell) { this.show(this.tab); return; }
    this.host.innerHTML = `<div class="nc rm">${loading('Router Monitor')}</div>`;
    try {
      const d = await (await fetch('/api/auth/me', { credentials: 'same-origin' })).json();
      const { provider, directory, status } = await createProvider({ csrf: d.csrf }); this.p = provider; this.dir = directory; this.status = status; this.checked = Date.now();
    } catch { this.host.innerHTML = `<div class="nc rm">${failed('Router Monitor')}</div>`; this.host.querySelector('[data-a=retry]').addEventListener('click', () => this.init()); return; }
    this.logs = new LogView({ provider: this.p, act: { blockDomain: (e) => this.quickBlock('domain', e.domain.replace(/^www\./, '')), blockApp: (e) => this.quickBlock('app', e.app), unblock: (e) => this.quickUnblock(e.ruleId) } });
    this.shell = true;
    this.host.innerHTML = `<div class="nc rm"><div class="nc-card nc-head"><div class="rm-brand" data-brand><span class="rm-logo">${LOGO}</span><div><h2 class="nc-title">Router Monitor</h2><p class="rm-state" role="status" data-state></p><p class="nc-sub" data-sub></p></div></div>${this.status.provider === 'mock' ? '<span class="nc-pill rm-warn">Demo data</span>' : ''}</div>
      <div class="nc-tabs" role="tablist" aria-label="Router Monitor">${TABS.map(([k, l]) => `<button type="button" class="nc-tab" role="tab" id="rm-tab-${k}" aria-controls="rm-panel" data-a="tab" data-id="${k}">${esc(l)}</button>`).join('')}</div>
      <div id="rm-panel" role="tabpanel" tabindex="-1"></div></div>`;
    this.host.querySelector('.nc-head').insertAdjacentHTML('beforeend', `<span class="nc-row">Logging ${sw('logging', 'logging', false, 'Router logging')}</span>`);
    this.host.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) this.onClick(b); });
    this.host.addEventListener('change', (e) => this.onChange(e.target));
    this.host.addEventListener('toggle', (e) => { const c = e.target.dataset?.cat; if (c) this.open[e.target.open ? 'add' : 'delete'](c); }, true); // toggle does not bubble
    this.host.addEventListener('input', (e) => { if (e.target.dataset.i === 'q') { this.q = e.target.value; this.drawDevices(); } });
    this.host.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.dataset.f === 'domains') this.addDomains(e.target); });
    this.host.querySelector('[role=tablist]').addEventListener('keydown', (e) => {
      const i = TABS.findIndex(([k]) => k === this.tab), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key]; if (n === undefined) return;
      e.preventDefault(); this.show(TABS[(n + TABS.length) % TABS.length][0]); this.host.querySelector('[aria-selected=true]').focus();
    });
    // Leaving the section or hiding the browser tab closes the stream and the refresh timer.
    addEventListener('hashchange', () => { if (location.hash !== '#monitor') this.leave(); });
    document.addEventListener('visibilitychange', () => { if (location.hash !== '#monitor') return; if (document.hidden) this.leave(); else this.show(this.tab); });
    this.show(this.tab);
  }
  leave() { clearInterval(this.timer); clearInterval(this.poll); this.logs?.unmount(); this.shown = null; }
  drawStatus() {
    const s = this.status, mock = s.provider === 'mock', on = mock || (!!s.agentLast && Date.now() - s.agentLast < OFFLINE_MS), state = this.host.querySelector('[data-state]'), text = on ? 'Connected' : 'Disconnected';
    this.host.querySelector('[data-brand]').classList.toggle('on', on); if (state.textContent !== text) state.textContent = text;
    this.host.querySelector('[data-sub]').textContent = mock ? 'Sample data made in this browser. Changes are not saved and nothing is blocked.' : `${s.agentLast ? `Last report ${ago(s.agentLast)}` : 'No report from the router yet'} · site names are kept for ${num(s.retentionDays)} days${s.dayFull ? '. Today\'s log limit is reached: new entries are only counted.' : ''}`;
  }
  checkStatus() { this.checked = Date.now(); this.checkLogging(); this.p.getStatus().then((s) => { this.status = s; }).catch(() => undefined).then(() => this.drawStatus()); }
  checkLogging() { this.p.getProtectionSettings().then((v) => { this.prot = v; this.host.querySelector('[data-a=logging]').setAttribute('aria-checked', !!v.logging); }).catch(() => undefined); }

  async show(tab) {
    if (this.shown === tab) return; this.leave(); this.shown = this.tab = tab;
    this.drawStatus(); if (this.status.provider !== 'mock') { this.poll = setInterval(() => this.checkStatus(), STATUS_MS); if (Date.now() - this.checked > STATUS_MS) this.checkStatus(); }
    this.host.querySelectorAll('[role=tab]').forEach((b) => { const on = b.dataset.id === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on) this.panel().setAttribute('aria-labelledby', b.id); });
    this.panel().innerHTML = loading(TABS.find(([k]) => k === tab)[1].toLowerCase());
    if (REFRESH[tab]) this.timer = setInterval(() => this.load(tab, true), REFRESH[tab]);
    await this.load(tab);
  }
  panel() { return this.host.querySelector('#rm-panel'); }
  // quiet = background refresh: a failure keeps what is on screen, and nothing is redrawn while a field is being edited.
  async load(tab, quiet = false) {
    try {
      const need = { overview: () => [this.p.getOverview().then((v) => { this.ov = v; }), this.dir.listUsers().then((v) => { this.users = v; })], logs: () => [this.lists(), this.p.getRules().then((v) => { this.rules = v; })], rules: () => [this.lists(), this.p.getRules().then((v) => { this.rules = v; }), this.p.getAudit().then((v) => { this.audit = v; })], vpn: () => [this.p.getProtectionSettings().then((v) => { this.prot = v; }), this.p.getVpnAttempts().then((v) => { this.attempts = v; })], devices: () => [this.lists(), this.p.getRules().then((v) => { this.rules = v; })] }[tab]();
      await Promise.all(need); if (this.shown !== tab) return;
      if (tab === 'logs') { const d = document.createElement('div'); this.panel().replaceChildren(d); this.logs.mount(d, this.users, this.devices); return; }
      if (quiet && this.panel().contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
      this.draw();
    } catch (e) { if (this.shown === tab && !quiet) { console.error('router_monitor', e?.message); this.panel().innerHTML = failed('this tab'); } }
  }
  async lists() { [this.users, this.devices] = await Promise.all([this.dir.listUsers(), this.p.getDevices()]); }
  // Redraw and put the keyboard focus back on the same control.
  draw() {
    const a = document.activeElement, key = this.panel().contains(a) && a.dataset?.a ? `[data-a="${a.dataset.a}"][data-id="${CSS.escape(a.dataset.id ?? '')}"]` : null;
    this.panel().innerHTML = { overview: () => this.vOverview(), rules: () => this.vRules(), vpn: () => this.vVpn(), devices: () => this.vDevices() }[this.tab]();
    if (this.tab === 'devices') this.drawDevices(); if (key) this.panel().querySelector(key)?.focus();
  }

  // ---------- overview ----------
  vOverview() {
    const o = this.ov, max = Math.max(1, ...o.hours.map((h) => h.allowed + h.blocked)), W = 24 * 12;
    const hh = (h) => `${String((h + 6) % 24).padStart(2, '0')}:00`;
    const bars = o.hours.map((h, i) => { const a = (h.allowed / max) * 100, b = (h.blocked / max) * 100; return `<g><title>${hh(h.hour)}: ${num(h.allowed)} allowed, ${num(h.blocked)} blocked</title><rect class="rm-hit" x="${i * 12}" y="0" width="12" height="100"/><rect class="rm-a" x="${i * 12 + 2}" y="${(100 - a - b).toFixed(1)}" width="8" height="${a.toFixed(1)}"/><rect class="rm-b" x="${i * 12 + 2}" y="${(100 - b).toFixed(1)}" width="8" height="${b.toFixed(1)}"/></g>`; }).join('');
    const top = (list, name) => (list.length ? `<ol class="rm-top">${list.map((x) => `<li><span class="rm-top-n" title="${esc(name(x))}">${esc(name(x))}</span><b>${num(x.count)}</b><svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect class="rm-hit" width="100" height="4"/><rect class="rm-a" width="${((x.count / list[0].count) * 100).toFixed(1)}" height="4"/></svg></li>`).join('')}</ol>` : empty('Nothing yet today.'));
    const stat = (n, l, x = '') => `<div class="nc-stat"><b class="${x}">${n}</b>${l}</div>`;
    return `<div class="nc-list"><div class="nc-stats">${stat(`${num(o.activeDevices)}<small> / ${num(o.totalDevices)}</small>`, 'Active devices')}${stat(num(o.requestsToday), 'Connections today')}${stat(num(o.blockedToday), 'Blocked today', o.blockedToday ? 'rm-bad' : '')}${stat(num(o.vpnAttemptsToday), 'VPN attempts today', o.vpnAttemptsToday ? 'rm-bad' : '')}</div>
      <section class="nc-card"><h3 class="nc-name">Last 24 hours</h3>${o.hours.some((h) => h.allowed + h.blocked) ? `<svg class="rm-chart" viewBox="0 0 ${W} 100" preserveAspectRatio="none" role="img" aria-label="Connections per hour. Busiest hour: ${num(max)}. ${num(o.hours.reduce((n, h) => n + h.blocked, 0))} blocked in 24 hours.">${bars}</svg>
        <div class="rm-axis" aria-hidden="true">${[0, 6, 12, 18, 23].map((i) => `<span>${hh(o.hours[i].hour)}</span>`).join('')}</div><p class="nc-sub rm-legend"><i class="rm-ka"></i>Allowed <i class="rm-kb"></i>Blocked</p>` : empty('No traffic in the last 24 hours.')}</section>
      <div class="rm-two"><section class="nc-card"><h3 class="nc-name">Top domains today</h3>${top(o.topDomains, (x) => x.name)}</section><section class="nc-card"><h3 class="nc-name">Top apps today</h3>${top(o.topApps, (x) => appById(x.name)?.name ?? x.name)}</section></div></div>`;
  }

  // ---------- rules ----------
  scopeOptions(cur) {
    const o = (v, l) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`, known = cur === 'all' || this.users.some((u) => `user|${u.id}` === cur) || this.devices.some((d) => `device|${d.mac}` === cur);
    return `${o('all', 'Everyone')}${known ? '' : o(cur, cur.split('|')[1])}<optgroup label="Users">${this.users.map((u) => o(`user|${u.id}`, u.name)).join('')}</optgroup><optgroup label="Devices">${this.devices.map((d) => o(`device|${d.mac}`, `${d.hostname || 'Unnamed device'} (${d.userName ?? d.mac})`)).join('')}</optgroup>`;
  }
  scopeOf(v) { const i = v.indexOf('|'); return i < 0 ? { kind: 'all', id: null } : { kind: v.slice(0, i), id: v.slice(i + 1) }; }
  scopeKey(s) { return s.kind === 'all' ? 'all' : `${s.kind}|${s.id}`; }
  scopeName(s) { return s.kind === 'all' ? 'Everyone' : s.kind === 'user' ? this.users.find((u) => u.id === s.id)?.name ?? s.id.slice(2) : this.devices.find((d) => d.mac === s.id)?.hostname || s.id; }
  times(s) { return `<fieldset class="nc-grid2 rm-fs"><legend class="nc-sub">Only at these times (empty = always)</legend><label class="nc-lbl">From<input class="nc-in" type="time" name="from" value="${esc(s?.from)}"></label><label class="nc-lbl">To<input class="nc-in" type="time" name="to" value="${esc(s?.to)}"></label></fieldset>`; }
  readTimes(f) { const from = f.elements.from.value, to = f.elements.to.value; return from || to ? { from, to } : null; }
  hits(type, target) { const k = this.scope; return this.rules.filter((r) => r.type === type && r.target === target && this.scopeKey(r.scope) === k); }
  vRules() {
    const on = (t, id) => this.hits(t, id).some((r) => r.enabled);
    const cats = CATEGORIES.filter((c) => c.id !== 'vpn').map((c) => { const apps = APPS.filter((a) => a.category === c.id), n = apps.filter((a) => on('app', a.id)).length, all = on('category', c.id); return `<details class="rm-cat" data-cat="${c.id}" ${this.open.has(c.id) ? 'open' : ''}><summary><span class="nc-grow">${esc(c.name)} <small>${all ? 'all blocked' : n ? `${n} of ${apps.length} blocked` : `${apps.length} apps`}</small></span></summary>
        <div class="rm-app rm-all"><span class="nc-grow">Block all of ${esc(c.name)}</span>${sw('cat', c.id, all, `Block all ${c.name}`)}</div><div class="rm-apps">${apps.map((a) => `<div class="rm-app"><span class="nc-grow">${esc(a.name)}</span>${sw('app', a.id, on('app', a.id), `Block ${a.name}`)}</div>`).join('')}</div></details>`; }).join('');
    const now = Date.now(), list = [...this.rules].sort((a, b) => b.createdAt - a.createdAt);
    return `<div class="nc-list"><form class="nc-card nc-list" data-f="domains"><h3 class="nc-name">Block a domain</h3>
        <label class="nc-lbl">Domains<textarea class="nc-in" name="domains" rows="2" required spellcheck="false" autocapitalize="off" placeholder="example.com or *.example.com"></textarea></label>
        <p class="nc-sub">example.com blocks the site and its subdomains. *.example.com blocks only the subdomains. You can paste up to ${MAX_BULK} at once.</p>
        <div class="rm-two"><label class="nc-lbl">Applies to<select name="scope">${this.scopeOptions('all')}</select></label>${this.times(null)}</div>
        <div class="nc-row"><button class="nc-btn rm-pri" type="submit">Block domains</button><span class="rm-err" role="alert" data-err></span></div></form>
      <section class="nc-card nc-list"><div class="nc-row"><h3 class="nc-name nc-grow">Block apps and games</h3><label class="nc-lbl rm-inline">Applies to<select data-c="scope">${this.scopeOptions(this.scope)}</select></label></div>${cats}</section>
      <section class="nc-card nc-list"><h3 class="nc-name">All rules (${num(list.length)})</h3>${list.length ? `<ul class="rm-rows">${list.map((r) => `<li class="rm-line ${r.enabled ? '' : 'rm-off'}"><div class="nc-grow"><b class="rm-brk">${esc(ruleName(r))}</b><div class="nc-sub">${esc(this.scopeName(r.scope))} · ${r.schedule ? `${esc(r.schedule.from)}–${esc(r.schedule.to)}${r.enabled ? (inSchedule(r.schedule, now) ? ', active now' : ', not active now') : ''}` : 'always'}${r.enabled ? '' : ' · off'}</div></div>
        ${sw('rule', r.id, r.enabled, `Rule ${ruleName(r)}`)}<button type="button" class="nc-btn" data-a="edit" data-id="${esc(r.id)}">Edit</button><button type="button" class="nc-btn" data-a="delete" data-id="${esc(r.id)}">Delete</button></li>`).join('')}</ul>` : empty('No rules yet. Block a domain or an app above.')}</section>
      <section class="nc-card nc-list"><h3 class="nc-name">Change history</h3>${this.audit?.length ? `<ul class="rm-rows rm-hist">${this.audit.map((a) => `<li class="rm-line"><div class="nc-grow"><b class="rm-brk">${esc(AUDIT[a.action] ?? a.action)}: ${esc(a.target)}</b><div class="nc-sub rm-brk">${esc(a.detail ? `${a.detail} · ` : '')}${esc(a.actor)}</div></div><time class="nc-sub" datetime="${new Date(a.at).toISOString()}">${esc(when(a.at))}</time></li>`).join('')}</ul>` : empty('No changes yet.')}</section></div>`;
  }
  async addDomains(f) {
    const er = f.querySelector('[data-err]'), b = f.querySelector('[type=submit]'), { domains, truncated } = extractDomains(f.elements.domains.value, true), schedule = this.readTimes(f), scope = this.scopeOf(f.elements.scope.value); er.textContent = '';
    if (!domains.length) { er.textContent = errText({ error: 'invalid', field: 'target' }); f.elements.domains.focus(); return; }
    b.disabled = true; let added = 0, dup = 0;
    try { for (const target of domains) { try { await this.p.addRule({ type: 'domain', target, scope, schedule, enabled: true }); added++; } catch (e) { if (e.error !== 'duplicate') throw e; dup++; } } }
    catch (e) { er.textContent = `${added ? `${added} added, then it stopped. ` : ''}${errText(e)}`; b.disabled = false; return; }
    toast(`${added ? `${added} ${added === 1 ? 'domain' : 'domains'} blocked.` : ''}${dup ? ` ${dup} already on the list.` : ''}${truncated ? ` Only the first ${MAX_BULK} were read.` : ''}`.trim()); await this.load('rules');
  }
  /** Edit form for one rule. */
  editRule(r) {
    const root = r.type === 'domain' ? rootDomain(r.target.replace(/^\*\./, '')) : null;
    const d = dialog({ title: `Edit rule: ${ruleName(r)}`, body: `${r.type === 'domain' ? `<label class="nc-lbl">Domain<input class="nc-in" name="target" value="${esc(r.target)}" spellcheck="false" autocapitalize="off"></label>${root !== r.target ? `<button type="button" class="nc-btn" data-root>Block all of ${esc(root)}</button>` : ''}` : ''}<label class="nc-lbl">Applies to<select name="scope">${this.scopeOptions(this.scopeKey(r.scope))}</select></label>${this.times(r.schedule)}`,
      onOk: async (f) => { await this.p.updateRule(r.id, { ...(r.type === 'domain' ? { target: f.elements.target.value } : {}), scope: this.scopeOf(f.elements.scope.value), schedule: this.readTimes(f) }); toast('Rule saved.'); await this.refresh(); } });
    d.querySelector('[data-root]')?.addEventListener('click', () => { d.querySelector('[name=target]').value = root; });
  }
  async refresh() { if (this.tab === 'logs') this.rules = await this.p.getRules().catch(() => this.rules); else await this.load(this.tab, false); }
  /** Runs a change, shows the result, redraws. A failure puts the switch back. */
  async run(b, fn, msg, undo) { b.disabled = true; try { const r = await fn(); toast(msg, undo ? { actions: [['Undo', () => this.run(b, () => undo(r), 'Undone.')]] } : {}); } catch (e) { toast(errText(e), { err: true }); } b.disabled = false; await this.refresh(); }

  // One click from a log row: blocks for everyone at once, with Undo and Edit in the message.
  async quickBlock(type, target) {
    if (type === 'domain' && !cleanPattern(target)) return toast('This address cannot be blocked as a domain.', { err: true });
    try {
      const r = await this.p.addRule({ type, target, scope: { kind: 'all', id: null }, schedule: null, enabled: true }); this.rules.push(r);
      toast(`${ruleName(r)} blocked for everyone.`, { actions: [['Undo', () => this.p.deleteRule(r.id).then(() => toast('Undone.')).catch((e) => toast(errText(e), { err: true }))], ['Edit rule', () => this.editRule(r)]] });
    } catch (e) { toast(errText(e), { err: e.error !== 'duplicate' }); }
  }
  async quickUnblock(id) {
    try { const r = await this.p.updateRule(id, { enabled: false }); toast(`${ruleName(r)} unblocked: the rule is off.`, { actions: [['Undo', () => this.p.updateRule(id, { enabled: true }).then(() => toast('Undone.')).catch((e) => toast(errText(e), { err: true }))]] }); }
    catch (e) { toast(e.error === 'not_found' ? 'The rule behind this block was already deleted.' : errText(e), { err: true }); }
  }

  // ---------- VPN protection ----------
  vVpn() {
    const s = this.prot, groups = [...new Set(PROTECTION_SWITCHES.map((x) => x.group))], today = Date.now() - 86400e3, per = new Map(); for (const a of this.attempts) if (a.lastAt > today) per.set(a.mac, (per.get(a.mac) ?? 0) + a.count);
    const alerts = [...per].filter(([, n]) => n >= VPN_ALERT_AT).length, mode = (id, name, text) => `<label class="rm-mode ${s.mode === id ? 'on' : ''}"><input type="radio" name="rm-mode" value="${id}" data-c="mode" ${s.mode === id ? 'checked' : ''} ${s.enabled ? '' : 'disabled'}><span><b>${name}</b><span class="nc-sub">${text}</span></span></label>`;
    return `<div class="nc-list"><section class="nc-card nc-list"><div class="nc-row"><div class="nc-grow"><h3 class="nc-name">VPN, proxy and Tor protection</h3><p class="nc-sub">${s.enabled ? 'On. The switches below are active.' : 'Off. Nothing below is blocked.'}</p></div>${sw('prot', 'enabled', s.enabled, 'VPN, proxy and Tor protection')}</div>
        <fieldset class="rm-two rm-fs"><legend class="nc-sub">Mode</legend>${mode('blocklist', 'Blocklist', 'Blocks what is switched on below. Everything else works as usual.')}${mode('strict', 'Strict', 'Allows only websites (TCP 80 and 443), time sync and the router\'s DNS. Games, calls and many apps stop working.')}</fieldset></section>
      ${groups.map((g) => `<section class="nc-card"><h3 class="nc-name">${esc(g)}</h3><ul class="rm-rows">${PROTECTION_SWITCHES.filter((x) => x.group === g).map((x) => `<li class="rm-line ${s.enabled ? '' : 'rm-off'}"><div class="nc-grow"><b>${esc(x.label)}</b><div class="nc-sub">${esc(x.hint)}</div></div>${sw('prot', x.id, s[x.id], `Block ${x.label}`).replace('type="button"', `type="button" ${s.enabled ? '' : 'disabled'}`)}</li>`).join('')}</ul></section>`).join('')}
      <section class="nc-card pv-tint-warn" role="note"><h3 class="nc-name">What this cannot block</h3><ul class="nc-steps">${LIMITS.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>
      <section class="nc-card nc-list"><div class="nc-row"><h3 class="nc-name nc-grow">VPN attempts, last 7 days</h3>${alerts ? `<span class="nc-pill rm-bad">${alerts} ${alerts === 1 ? 'device keeps' : 'devices keep'} trying</span>` : ''}</div>${this.attempts.length ? `<ul class="rm-rows rm-hist">${this.attempts.map((a) => `<li class="rm-line"><div class="nc-grow"><b>${esc(a.userName ?? 'No name')}</b> · ${esc(protectionLabel(a.kind) ?? a.kind)}<div class="nc-sub"><span class="nc-mac">${esc(a.mac)}</span> · last ${esc(when(a.lastAt))}</div></div><span class="nc-pill ${a.count >= VPN_ALERT_AT ? 'rm-bad' : ''}">${num(a.count)} ${a.count === 1 ? 'attempt' : 'attempts'}</span></li>`).join('')}</ul>` : empty('No VPN attempts in the last 7 days.')}</section></div>`;
  }
  setProtection(b, patch, msg) { const old = Object.fromEntries(Object.keys(patch).map((k) => [k, this.prot[k]])); return this.run(b, () => this.p.updateProtectionSettings(patch), msg, () => this.p.updateProtectionSettings(old)); }

  // ---------- devices ----------
  vDevices() { return `<div class="nc-list"><div class="nc-card"><label class="nc-lbl">Search name, hostname, MAC or IP<input type="search" data-i="q" maxlength="80" value="${esc(this.q)}" autocomplete="off"></label></div><section class="nc-card nc-list"><h3 class="nc-name">Devices</h3><div data-devs></div></section><section class="nc-card nc-list"><h3 class="nc-name">Users</h3><div data-users></div></section></div>`; }
  drawDevices() {
    const q = this.q.trim().toLowerCase(), hit = (...v) => !q || v.some((x) => String(x ?? '').toLowerCase().includes(q)), cut = (kind, id) => { const r = internetRule(this.rules, kind, id); return !!r?.enabled; };
    const btn = (kind, id, name) => { const on = cut(kind, id); return `<button type="button" class="nc-btn ${on ? '' : 'rm-danger'}" data-a="cut" data-id="${esc(`${kind}|${id}`)}" data-name="${esc(name)}">${on ? 'Unblock internet' : 'Block internet'}</button>`; };
    const ds = this.devices.filter((d) => hit(d.userName, d.hostname, d.mac, d.ip)).sort((a, b) => b.online - a.online || (b.lastSeen ?? 0) - (a.lastSeen ?? 0)), us = this.users.filter((u) => hit(u.name, ...u.macs));
    this.panel().querySelector('[data-devs]').innerHTML = ds.length ? `<ul class="rm-rows">${ds.map((d) => `<li class="rm-line rm-dev"><div class="nc-grow"><div class="nc-row"><b class="rm-brk">${esc(d.userName ?? 'No name')}</b><button type="button" class="nc-btn" data-a="name" data-id="${esc(d.mac)}" aria-label="Edit name of ${esc(d.mac)}">Edit name</button>
        <span class="nc-pill ${d.online ? 'rm-ok' : ''}">${d.online ? 'Online' : 'Offline'}</span>${d.randomMac ? '<span class="nc-pill rm-warn" title="This phone uses a private Wi-Fi address that can change, and then the device loses its name and rules. Turn off Private / Random MAC for this Wi-Fi.">Private MAC</span>' : ''}${d.billingBlocked ? '<span class="nc-pill rm-bad">Blocked in Network Control</span>' : ''}${cut('device', d.mac) || (d.userId && cut('user', d.userId)) ? '<span class="nc-pill rm-bad">No internet</span>' : ''}</div>
        <dl class="rm-dl"><div><dt>Hostname</dt><dd>${esc(d.hostname || '–')}</dd></div><div><dt>MAC</dt><dd class="nc-mac">${esc(d.mac)}</dd></div><div><dt>IP</dt><dd>${esc(d.ip || '–')}</dd></div><div><dt>Last seen</dt><dd>${esc(ago(d.lastSeen))}</dd></div><div><dt>Data today</dt><dd>${esc(bytes(d.bytesDown + d.bytesUp))} <small>(↓ ${esc(bytes(d.bytesDown))}, ↑ ${esc(bytes(d.bytesUp))})</small></dd></div></dl></div>${btn('device', d.mac, d.hostname || d.mac)}</li>`).join('')}</ul>` : empty(this.devices.length ? 'No devices match.' : 'The router has not reported any devices yet.');
    this.panel().querySelector('[data-users]').innerHTML = us.length ? `<ul class="rm-rows">${us.map((u) => `<li class="rm-line"><div class="nc-grow"><b class="rm-brk">${esc(u.name)}</b><div class="nc-sub">${u.macs.length} ${u.macs.length === 1 ? 'device' : 'devices'} · ${u.source === 'customer' ? 'Network Control customer' : 'named here'}</div></div>${btn('user', u.id, u.name)}</li>`).join('')}</ul>` : empty(this.users.length ? 'No users match.' : 'No users yet. Give a device a name above.');
  }
  editName(mac) {
    const d = this.devices.find((x) => x.mac === mac);
    dialog({ title: `Name for ${d.hostname || mac}`, body: `<label class="nc-lbl">User name<input class="nc-in" name="name" maxlength="60" list="rm-names" autocomplete="off" value="${esc(d.userName)}"></label><datalist id="rm-names">${this.users.map((u) => `<option value="${esc(u.name)}"></option>`).join('')}</datalist><p class="nc-sub"><span class="nc-mac">${esc(mac)}</span><br>Used only in Router Monitor: the customer and the bill in Network Control stay the same. Leave it empty to go back to the Network Control name.</p>`,
      onOk: async (f) => { await this.dir.setUserName(mac, f.elements.name.value.trim()); toast('Name saved.'); await this.refresh(); } });
  }
  cut(b) {
    const { kind, id } = this.scopeOf(b.dataset.id), r = internetRule(this.rules, kind, id), name = b.dataset.name;
    if (r?.enabled) return this.run(b, () => this.p.updateRule(r.id, { enabled: false }), `${name} has internet again.`);
    dialog({ title: `Block internet for ${name}?`, ok: 'Block internet', danger: true, body: `<p>${kind === 'user' ? 'All devices of this user' : 'This device'} will have no internet until you unblock ${kind === 'user' ? 'them' : 'it'}. Local network access stays.</p>`,
      onOk: async () => { await (r ? this.p.updateRule(r.id, { enabled: true, schedule: null }) : this.p.addRule({ type: 'internet', target: '', scope: { kind, id }, schedule: null, enabled: true })); toast(`${name} is blocked.`); await this.refresh(); } });
  }

  // ---------- events ----------
  onClick(b) {
    const { a, id } = b.dataset, r = this.rules.find((x) => x.id === id), on = b.getAttribute('aria-checked') !== 'true';
    if (a === 'logging') return this.setProtection(b, { logging: on }, `Logging is ${on ? 'on' : 'off'}.`).then(() => this.checkLogging());
    if (a === 'tab') return this.show(id);
    if (a === 'retry') { this.shown = null; return this.show(this.tab); }
    if (a === 'name') return this.editName(id);
    if (a === 'cut') return this.cut(b);
    if (a === 'edit' && r) return this.editRule(r);
    if (a === 'rule' && r) return this.run(b, () => this.p.updateRule(id, { enabled: on }), `${ruleName(r)}: rule ${on ? 'on' : 'off'}.`);
    if (a === 'delete' && r) return dialog({ title: 'Delete this rule?', ok: 'Delete rule', danger: true, body: `<p><b class="rm-brk">${esc(ruleName(r))}</b> will no longer be blocked for ${esc(this.scopeName(r.scope))}. To keep the rule for later, switch it off instead.</p>`, onOk: async () => { await this.p.deleteRule(id); toast('Rule deleted.'); await this.refresh(); } });
    if (a === 'app' || a === 'cat') {
      const type = a === 'app' ? 'app' : 'category', scope = this.scopeOf(this.scope), old = this.hits(type, id), name = ruleName({ type, target: id });
      return this.run(b, async () => { if (on && !old.length) await this.p.addRule({ type, target: id, scope, schedule: null, enabled: true }); else for (const x of old) if (x.enabled !== on) await this.p.updateRule(x.id, { enabled: on }); }, `${name} ${on ? 'blocked' : 'allowed'} for ${this.scopeName(scope)}.`);
    }
    if (a === 'prot') return this.setProtection(b, { [id]: on }, id === 'enabled' ? `Protection is ${on ? 'on' : 'off'}.` : `${protectionLabel(id)}: ${on ? 'blocked' : 'allowed'}.`);
  }
  onChange(t) {
    if (t.dataset.c === 'scope') { this.scope = t.value; this.draw(); this.panel().querySelector('[data-c=scope]').focus(); }
    if (t.dataset.c !== 'mode') return;
    if (t.value === 'blocklist') { this.setProtection(t, { mode: 'blocklist' }, 'Blocklist mode is on.'); return; }
    this.draw(); // stays on Blocklist until it is confirmed
    dialog({ title: 'Switch to Strict mode?', ok: 'Switch to Strict', danger: true, body: '<p>Only websites (TCP ports 80 and 443), time sync and the router\'s own DNS will work.</p><ul class="nc-steps"><li>Online games, WhatsApp and Messenger calls, Zoom and many apps stop working or get slow.</li><li>Smart TVs, cameras and work VPNs can stop working.</li><li>It applies to every customer on this router.</li></ul>',
      onOk: async () => { this.prot = await this.p.updateProtectionSettings({ mode: 'strict' }); toast('Strict mode is on.', { actions: [['Undo', () => this.p.updateProtectionSettings({ mode: 'blocklist' }).then(() => this.refresh())]] }); await this.refresh(); } });
  }
}

let view = null;
export function initRouterMonitor(host) { view ??= new RouterMonitor(host); view.init(); }
