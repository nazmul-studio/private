/**
 * PRIVATE VOLT — NEXTDNS CONTROL CENTER (live backend)
 *
 * Two fully independent NextDNS accounts (Router 01 / Router 02). Every request goes to /api/dns/<router>/..., which uses that router's own
 * API key and configuration id stored as Worker secrets. No API key is ever requested, shown, or held in the browser.
 * Only features that exist in the official NextDNS API are wired. Nothing is simulated: if data is missing, the panel says why.
 *
 * NOTE: app.js has a page-wide click handler for [data-sel], [data-act], [data-open], [data-del], [data-add], [data-fav] ... and the file
 * selection bar owns the ids #sel-bar, #sel-count, #sel-del. Nothing in this file may reuse those names (use data-a / data-dsel / dns-sel-*).
 */
import { DNS_MODULES, SECURITY_CONTROLS_CATALOG, APPS_CATALOG } from './contracts.js';
import { extractDomains, rootDomain, MAX_BULK } from './domains.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (d) => `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;
const ICONS = {
  overview: ic('M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6'),
  configurations: ic('M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4'),
  security: ic('M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z'),
  privacy: ic('M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z'),
  parental: ic('M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z'),
  denylist: ic('M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636'),
  allowlist: ic('M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z'),
  analytics: ic('M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z'),
  logs: ic('M4 6h16M4 10h16M4 14h16M4 18h16'),
  rewrites: ic('M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4'),
  settings: ic('M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4'),
  refresh: ic('M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15'),
};
const SLOT_LABEL = { router_01: 'Router 01 (Physical Gateway)', router_02: 'Router 02 (Mesh Node)' };
const PANEL = 'p-3.5 rounded-xl bg-[#242B39] border border-[#343E50]';
const IN = 'h-8 px-2.5 rounded-lg bg-[#171B25] border border-[#343E50] text-xs text-white placeholder-[#A5AFBF]/60 focus:outline-none focus:border-[#3985FF]';
const BTN = 'px-3 py-1.5 rounded-lg bg-[#3985FF] hover:bg-[#3985FF]/90 text-white text-xs font-medium transition-colors';
const BTN2 = 'px-2.5 py-1 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-[#A5AFBF] hover:text-white text-xs font-medium transition-colors';
// field name in the NextDNS profile for each security card of the existing catalog
const SEC_FIELD = { threat_intel: 'threatIntelligenceFeeds', ai_detection: 'aiThreatDetection', google_safe_browsing: 'googleSafeBrowsing', cryptojacking: 'cryptojacking', dns_rebinding: 'dnsRebinding', nrd_protection: 'nrd', ddns_protection: 'ddns', parked_domains: 'parking', high_risk_tlds: 'highRiskTlds' };
const DEPRECATED = ['idn_homographs', 'typosquatting', 'dga_protection'];
// IDs that appear in the official docs. Others can be typed; NextDNS validates and the error is shown.
const DOC_BLOCKLISTS = ['nextdns-recommended', 'oisd'], DOC_SERVICES = ['tiktok', 'facebook'], DOC_CATEGORIES = ['porn', 'social-networks'];
const RETENTION_DAYS = [1, 7, 30, 90, 180, 365];
const n = (v) => (typeof v === 'number' ? v.toLocaleString() : '—');
const sum = (rows, key, val) => { const r = (rows || []).find((x) => x[key] === val); return r ? r.queries : 0; };

class Dns {
  constructor(host) {
    this.host = host; this.csrf = ''; this.es = null;
    this.s = { acc: 'router_01', mod: 'overview', tf: '24h', status: null, d: { router_01: {}, router_02: {} }, comb: null, loading: false, notice: null, logs: { rows: [], status: '', search: '', streaming: false }, bulk: { text: '', busy: false }, sel: new Set() };
    if (!document.getElementById('pv-extra-css')) { const l = document.createElement('link'); l.id = 'pv-extra-css'; l.rel = 'stylesheet'; l.href = '/assets/extra.css'; document.head.appendChild(l); }
    host.addEventListener('click', (e) => { const t = e.target.closest('[data-a]'); if (t) { e.preventDefault(); this.act(t.dataset.a, t.dataset); } });
    host.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset?.enter) this.act(e.target.dataset.enter, e.target.dataset); });
    host.addEventListener('input', (e) => { if (e.target.id === 'dom-bulk') { this.s.bulk.text = e.target.value; const c = this.host.querySelector('#dom-bulk-count'); if (c) c.textContent = this.bulkSummary(); } });
    // Selection checkboxes are updated in place (no re-render), so the list keeps its scroll position while you tick many rows.
    host.addEventListener('change', (e) => {
      const t = e.target, sel = this.s.sel;
      if (t.dataset?.dsel === 'one') { if (t.checked) sel.add(t.dataset.id); else sel.delete(t.dataset.id); this.syncSel(); }
      else if (t.id === 'dns-sel-all') { this.host.querySelectorAll('input[data-dsel="one"]').forEach((b) => { b.checked = t.checked; if (t.checked) sel.add(b.dataset.id); else sel.delete(b.dataset.id); }); this.syncSel(); }
    });
  }
  async init() {
    this.render();
    const me = await fetch('/api/auth/me', { credentials: 'same-origin' }); const d = await me.json().catch(() => ({}));
    if (!me.ok || !d.csrf) { this.s.status = { error: true }; return this.render(); }
    this.csrf = d.csrf;
    const r = await this.call('/api/dns/status'); this.s.status = r.ok ? r.d : { error: true };
    await this.load(); this.render();
  }
  async call(path, method = 'GET', body) {
    try {
      const r = await fetch(path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': this.csrf }, body: body === undefined ? undefined : JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 && d.error === 'unauthorized') location.reload();
      return { ok: r.ok, status: r.status, d };
    } catch { return { ok: false, status: 0, d: { error: 'network' } }; }
  }
  err(r) {
    const d = r.d || {};
    if (d.errors?.length) return d.errors.map((e) => e.detail || e.code).join('; ');
    return { not_configured: 'This router is not configured on the server.', upstream_auth: 'NextDNS rejected the API key stored on the server.', upstream_unreachable: 'NextDNS is not reachable right now.', rate_limited: 'Too many requests. Wait a moment.', network: 'Network error.' }[d.error] || d.message || 'The request failed.';
  }
  note(t, bad = false) { this.s.notice = { t, bad }; clearTimeout(this.nt); this.nt = setTimeout(() => { this.s.notice = null; this.render(); }, 7000); this.render(); }
  from() { const tf = this.s.tf; return tf === 'Today' ? new Date(new Date().setHours(0, 0, 0, 0)).toISOString().replace(/\.\d+Z$/, 'Z') : '-' + tf; }
  slot() { return this.s.acc === 'combined' ? null : this.s.acc; }
  cfg(slot) { return this.s.status?.[slot]?.configured; }

  // ---------- data loading (each router is loaded separately) ----------
  async load(force) {
    const m = this.s.mod, slot = this.slot();
    this.s.loading = true; this.render();
    try {
      if (!slot) { if (m === 'overview') { const r = await this.call(`/api/dns/overview?from=${encodeURIComponent(this.from())}`); this.s.comb = r.ok ? r.d : { error: this.err(r) }; } return; }
      if (!this.cfg(slot)) return;
      const D = this.s.d[slot], f = encodeURIComponent(this.from()), base = `/api/dns/${slot}`;
      const need = (k, p) => (force || D[k] === undefined ? this.call(base + p).then((r) => { D[k] = r.ok ? { data: r.d.data, meta: r.d.meta, configId: r.d.configId } : { error: this.err(r) }; }) : null);
      const jobs = [need('profile', '/profile')];
      if (m === 'overview') jobs.push(need('ov_status', `/analytics/status?from=${f}`), need('ov_series', `/analytics/status?series=1&from=${f}`), need('ov_enc', `/analytics/encryption?from=${f}`), need('ov_dev', `/analytics/devices?limit=100&from=${f}`));
      if (m === 'analytics') jobs.push(need('an_status', `/analytics/status?from=${f}`), need('an_enc', `/analytics/encryption?from=${f}`), need('an_dev', `/analytics/devices?limit=20&from=${f}`), need('an_blocked', `/analytics/domains?status=blocked&limit=10&from=${f}`), need('an_domains', `/analytics/domains?limit=10&from=${f}`), need('an_reasons', `/analytics/reasons?limit=10&from=${f}`), need('an_proto', `/analytics/protocols?from=${f}`), need('an_types', `/analytics/queryTypes?limit=10&from=${f}`));
      if (m === 'rewrites') jobs.push(need('rewrites', '/rewrites'));
      if (m === 'logs' && (force || D.logs === undefined)) { const q = new URLSearchParams({ limit: '50', from: this.from() }); if (this.s.logs.status) q.set('status', this.s.logs.status); if (this.s.logs.search) q.set('search', this.s.logs.search); jobs.push(this.call(`${base}/logs?${q}`).then((r) => { D.logs = r.ok ? { data: r.d.data } : { error: this.err(r) }; this.s.logs.rows = r.ok ? r.d.data || [] : []; })); }
      await Promise.all(jobs.filter(Boolean));
    } finally { this.s.loading = false; this.render(); }
  }

  // ---------- shell ----------
  nav(cls) { return DNS_MODULES.map((m) => { const a = this.s.mod === m.id; return `<button data-a="nav" data-id="${m.id}" class="${cls} ${a ? 'bg-[#3985FF] text-white shadow-xs' : 'text-[#A5AFBF] hover:text-[#F1F3F7] hover:bg-[#242B39]'}"><span class="shrink-0 ${a ? 'text-white' : 'text-[#3985FF]'}">${ICONS[m.icon] || ICONS.overview}</span><span class="whitespace-nowrap truncate">${esc(m.label)}</span></button>`; }).join(''); }
  render() {
    const s = this.s, slot = this.slot(), mod = DNS_MODULES.find((m) => m.id === s.mod) || DNS_MODULES[0];
    const online = slot ? this.cfg(slot) : this.cfg('router_01') || this.cfg('router_02');
    const accBtns = (cls) => ['router_01', 'router_02'].map((a) => `<button data-a="acc" data-id="${a}" class="${cls} ${s.acc === a ? 'bg-[#3985FF] text-white' : 'text-[#A5AFBF] hover:text-white'}">${a === 'router_01' ? 'Router 01' : 'Router 02'}</button>`).join('') + `<button data-a="acc" data-id="combined" class="${cls} ${s.acc === 'combined' ? 'bg-[#795CFF] text-white' : 'text-[#A5AFBF] hover:text-white'}">Both</button>`;
    this.host.innerHTML = `<div class="w-full min-h-[calc(100vh-5rem)] text-[#F1F3F7] bg-[#171B25] flex flex-col md:flex-row antialiased font-sans rounded-xl border border-[#343E50]/70 overflow-hidden">
      <aside class="hidden md:flex w-52 bg-[#1C2230] border-r border-[#343E50] shrink-0 flex-col justify-between select-none p-3 space-y-4"><div class="space-y-3">
        <div class="p-2.5 rounded-lg bg-[#242B39] border border-[#343E50] space-y-2"><div class="flex items-center justify-between text-[10px] font-mono text-[#A5AFBF] px-0.5"><span>GATEWAYS</span><span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full ${online ? 'bg-[#20C982]' : 'bg-[#ED727C]'}"></span><span class="text-[9px]">${online ? 'Configured' : 'Not configured'}</span></span></div>
        <div class="grid grid-cols-3 gap-1 bg-[#171B25] p-0.5 rounded-md border border-[#343E50]">${accBtns('py-1 px-1 rounded text-[10px] font-medium transition-all')}</div></div>
        <nav class="space-y-0.5 text-xs">${this.nav('w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-all')}</nav></div>
        <div class="pt-2 border-t border-[#343E50]/70 text-[10px] font-mono text-[#A5AFBF]/70 px-1">Keys stay on the server</div></aside>
      <main class="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <div class="md:hidden w-full bg-[#1C2230] border-b border-[#343E50] p-2.5 space-y-2 shrink-0"><div class="flex items-center justify-between gap-2"><div class="flex items-center gap-1.5 min-w-0"><span class="w-2 h-2 rounded-full ${online ? 'bg-[#20C982]' : 'bg-[#ED727C]'} shrink-0"></span><span class="text-xs font-semibold text-white truncate">${esc(mod.label)}</span></div><div class="flex items-center gap-1 shrink-0 bg-[#171B25] p-0.5 rounded-lg border border-[#343E50]">${accBtns('px-2 py-0.5 rounded text-[10px] font-medium transition-all')}</div></div>
        <div class="flex items-center gap-1 overflow-x-auto no-scrollbar py-1 px-1 bg-[#171B25] rounded-lg border border-[#343E50]/70">${this.nav('shrink-0 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all flex items-center gap-1.5')}</div></div>
        <header class="hidden md:flex h-11 px-4 bg-[#1C2230]/90 border-b border-[#343E50] items-center justify-between shrink-0"><div class="flex items-center gap-2 min-w-0"><span class="w-2 h-2 rounded-full ${online ? 'bg-[#20C982]' : 'bg-[#ED727C]'} shrink-0"></span><h1 class="text-xs font-semibold text-[#F1F3F7] truncate">${esc(mod.label)}</h1><span class="text-[10px] font-mono px-2 py-0.5 rounded bg-[#171B25] text-[#16B8D4] border border-[#343E50]">${slot ? SLOT_LABEL[slot] : 'Combined (read-only)'}</span></div>
        <div class="flex items-center gap-2"><div class="flex items-center gap-1 bg-[#171B25] p-0.5 rounded-lg border border-[#343E50] text-[10px] font-mono">${['Today', '24h', '7d', '30d'].map((t) => `<button data-a="tf" data-id="${t}" class="px-2 py-0.5 rounded transition-all ${s.tf === t ? 'bg-[#3985FF] text-white' : 'text-[#A5AFBF] hover:text-white'}">${t}</button>`).join('')}</div><button data-a="refresh" title="Reload from NextDNS" class="p-1 rounded-lg bg-[#242B39] text-[#A5AFBF] hover:text-white border border-[#343E50]">${ICONS.refresh}</button></div></header>
        <div class="p-3 sm:p-4 max-w-7xl w-full mx-auto space-y-3 min-w-0">${s.notice ? `<div class="p-2.5 rounded-lg text-xs ${s.notice.bad ? 'pv-tint-bad' : 'pv-tint-ok'}">${esc(s.notice.t)}</div>` : ''}${s.loading ? '<div class="text-[11px] font-mono text-[#A5AFBF]">Loading from NextDNS…</div>' : ''}${this.body()}</div></main></div>`;
    this.syncSel();
  }
  head(title, sub, right = '') { return `<div class="${PANEL} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"><div><h2 class="text-xs sm:text-sm font-semibold text-white">${esc(title)}</h2><p class="text-[11px] text-[#A5AFBF]">${esc(sub)}</p></div>${right}</div>`; }
  empty(t, sub) { return `<div class="p-8 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-1"><div class="text-xs font-medium text-white">${esc(t)}</div><p class="text-[11px] text-[#A5AFBF] max-w-sm mx-auto">${esc(sub)}</p></div>`; }
  sw(on, a, id, extra = '') { return `<button role="switch" aria-checked="${on ? 'true' : 'false'}" data-a="${a}" data-id="${esc(id)}" ${extra} class="pv-sw"></button>`; }
  prof(slot) { const p = this.s.d[slot].profile; return p?.data || null; }
  body() {
    const slot = this.slot(), m = this.s.mod;
    if (this.s.status?.error) return this.empty('Control Center unavailable', 'Could not reach the server. Reload the page.');
    if (!this.s.status) return '';
    if (!slot) return m === 'overview' ? this.combined() : this.empty('Pick a router', 'Settings are managed one router at a time. Choose Router 01 or Router 02 above. Only the Overview can show both.');
    if (!this.cfg(slot)) return `<div class="${PANEL} space-y-2"><div class="text-sm font-semibold text-white">${SLOT_LABEL[slot]} is not configured</div><p class="text-xs text-[#A5AFBF]">The server has no NextDNS credentials for this router yet. The API key is never entered here. An administrator sets two Worker secrets for it: <span class="font-mono text-[#16B8D4]">NEXTDNS_API_KEY_${slot === 'router_01' ? 'R1' : 'R2'}</span> and <span class="font-mono text-[#16B8D4]">NEXTDNS_PROFILE_${slot === 'router_01' ? 'R1' : 'R2'}</span> (the Configuration ID). Then reload.</p></div>`;
    const D = this.s.d[slot];
    if (D.profile?.error) return `<div class="p-3 rounded-lg text-xs pv-tint-bad">${esc(D.profile.error)}</div>`;
    return ({ overview: () => this.overview(slot), configurations: () => this.configs(slot), security: () => this.security(slot), privacy: () => this.privacy(slot), parental: () => this.parental(slot), denylist: () => this.list(slot, 'denylist'), allowlist: () => this.list(slot, 'allowlist'), analytics: () => this.analytics(slot), logs: () => this.logs(slot), rewrites: () => this.rewrites(slot), settings: () => this.settings(slot) }[m] || (() => ''))();
  }
  stat(l, v, sub, c) { return `<div class="rounded-xl p-3 bg-[#242B39] border border-[#343E50] space-y-1"><div class="text-[10px] font-medium text-[#A5AFBF] uppercase tracking-wider">${l}</div><div class="text-sm sm:text-base font-bold ${c}">${v}</div><div class="text-[10px] font-mono text-[#A5AFBF]">${sub}</div></div>`; }
  totals(rows) { const t = (rows || []).reduce((a, r) => a + (r.queries || 0), 0), b = sum(rows, 'status', 'blocked'), al = sum(rows, 'status', 'allowed'); return { t, b, al, def: sum(rows, 'status', 'default') }; }
  encPct(rows) { const t = (rows || []).reduce((a, r) => a + (r.queries || 0), 0); return t ? Math.round((sum(rows, 'encrypted', true) / t) * 100) + '%' : '—'; }
  chart(series, meta) {
    if (!series?.length || !meta?.series?.times?.length) return `<div class="text-[11px] text-[#A5AFBF] py-8 text-center">No query activity in this range.</div>`;
    const len = meta.series.times.length, tot = Array(len).fill(0), blk = Array(len).fill(0);
    series.forEach((r) => (r.queries || []).forEach((q, i) => { tot[i] += q; if (r.status === 'blocked') blk[i] += q; }));
    const max = Math.max(...tot, 1), pts = (a) => a.map((v, i) => `${len > 1 ? Math.round((i / (len - 1)) * 600) : 300},${Math.round(110 - (v / max) * 100)}`).join(' ');
    return `<svg viewBox="0 0 600 120" class="w-full h-32" preserveAspectRatio="none"><polyline points="${pts(tot)}" fill="none" stroke="#3985FF" stroke-width="2"/><polyline points="${pts(blk)}" fill="none" stroke="#20C982" stroke-width="2"/></svg><div class="flex gap-3 text-[10px] font-mono text-[#A5AFBF]"><span class="text-[#3985FF]">● all queries</span><span class="text-[#20C982]">● blocked</span><span>peak ${n(max)} / interval</span></div>`;
  }
  overview(slot) {
    const D = this.s.d[slot], p = this.prof(slot), st = D.ov_status, e = [D.ov_status, D.ov_series, D.ov_enc, D.ov_dev].find((x) => x?.error), t = this.totals(st?.data);
    return `<div class="space-y-3"><div class="${PANEL} flex items-center justify-between gap-3"><div class="min-w-0"><div class="flex items-center gap-2"><span class="text-sm font-semibold text-white truncate">${SLOT_LABEL[slot]}</span><span class="px-2 py-0.5 rounded text-[10px] font-mono pv-tint-ok">Connected</span></div><div class="text-[11px] font-mono text-[#A5AFBF] truncate">Profile: ${esc(p?.name || '—')} · ID ${esc(D.profile?.configId || '—')}</div></div></div>
      ${e ? `<div class="p-2.5 rounded-lg text-xs pv-tint-bad">${esc(e.error)}</div>` : ''}
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">${this.stat('Total Queries', n(t.t), this.s.tf, 'text-white')}${this.stat('Blocked', n(t.b), t.t ? Math.round((t.b / t.t) * 100) + '% of total' : '—', 'text-[#20C982]')}${this.stat('Allowed', n(t.al), 'allowlist hits', 'text-[#795CFF]')}${this.stat('Encrypted', this.encPct(D.ov_enc?.data), 'DoH / DoT / DoQ', 'text-[#16B8D4]')}</div>
      <div class="${PANEL} space-y-2"><div class="flex items-center justify-between"><span class="text-xs font-semibold text-white">Query Activity</span><span class="text-[10px] font-mono text-[#A5AFBF]">${(D.ov_dev?.data || []).filter((d) => d.id !== '__UNIDENTIFIED__').length} named device(s)</span></div>${this.chart(D.ov_series?.data, D.ov_series?.meta)}</div></div>`;
  }
  combined() {
    const c = this.s.comb; if (!c) return '';
    if (c.error) return `<div class="p-3 rounded-lg text-xs pv-tint-bad">${esc(c.error)}</div>`;
    const card = (slot) => { const r = c[slot]; if (!r?.configured) return `<div class="${PANEL} space-y-1"><div class="text-xs font-semibold text-white">${SLOT_LABEL[slot]}</div><span class="px-2 py-0.5 rounded text-[10px] font-mono pv-tint-warn">Not configured</span></div>`; const t = this.totals(r.status); return `<div class="${PANEL} space-y-2"><div class="flex items-center justify-between"><span class="text-xs font-semibold text-white">${SLOT_LABEL[slot]}</span><span class="px-2 py-0.5 rounded text-[10px] font-mono ${r.error ? 'pv-tint-bad' : 'pv-tint-ok'}">${r.error ? esc(r.error) : 'Connected'}</span></div>${[['Total queries', n(t.t)], ['Blocked', n(t.b)], ['Allowed', n(t.al)], ['Encrypted', this.encPct(r.encryption)], ['Devices', (r.devices || []).length]].map(([a, b]) => `<div class="flex justify-between text-[11px]"><span class="text-[#A5AFBF]">${a}</span><span class="font-mono text-white">${esc(b)}</span></div>`).join('')}<button data-a="acc" data-id="${slot}" class="${BTN2} w-full">Manage ${slot === 'router_01' ? 'Router 01' : 'Router 02'}</button></div>`; };
    return `<div class="space-y-3">${this.head('Combined Overview', 'Read-only side by side view. The two accounts stay completely separate: separate keys, profiles, settings and data.')}<div class="grid grid-cols-1 md:grid-cols-2 gap-3">${card('router_01')}${card('router_02')}</div></div>`;
  }
  configs(slot) {
    const D = this.s.d[slot], p = this.prof(slot), id = D.profile?.configId;
    return `<div class="space-y-3">${this.head('DNS Configuration', `Endpoints for ${SLOT_LABEL[slot]}. Put one of these into the router.`)}<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"><div class="${PANEL} space-y-1"><span class="text-[10px] font-mono text-[#16B8D4]">DNS-OVER-HTTPS</span><div class="font-mono text-[#F1F3F7] text-[11px] break-all bg-[#171B25] p-2 rounded border border-[#343E50]">https://dns.nextdns.io/${esc(id)}</div></div><div class="${PANEL} space-y-1"><span class="text-[10px] font-mono text-[#16B8D4]">DNS-OVER-TLS</span><div class="font-mono text-[#F1F3F7] text-[11px] break-all bg-[#171B25] p-2 rounded border border-[#343E50]">${esc(id)}.dns.nextdns.io</div></div></div>
      <div class="${PANEL} space-y-1.5 text-xs">${[['Profile name', p?.name], ['Configuration ID', id], ['Denylist entries', (p?.denylist || []).length], ['Allowlist entries', (p?.allowlist || []).length], ['Blocklists', (p?.privacy?.blocklists || []).length]].map(([a, b]) => `<div class="flex justify-between"><span class="text-[#A5AFBF]">${a}</span><span class="font-mono text-white">${esc(b ?? '—')}</span></div>`).join('')}</div></div>`;
  }
  security(slot) {
    const p = this.prof(slot) || {}, sec = p.security || {}, row = (name, desc, on, k) => `<div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex items-start justify-between gap-3"><div class="min-w-0"><div class="text-xs font-medium text-white">${esc(name)}</div><div class="text-[11px] text-[#A5AFBF] mt-0.5 leading-relaxed">${esc(desc)}</div></div>${this.sw(on, 'sec', k)}</div>`;
    const live = SECURITY_CONTROLS_CATALOG.filter((c) => SEC_FIELD[c.id]).map((c) => row(c.name, c.description, !!sec[SEC_FIELD[c.id]], SEC_FIELD[c.id]));
    const csam = SECURITY_CONTROLS_CATALOG.find((c) => c.id === 'csam_protection');
    live.push(row(csam.name, csam.description, !!(p.settings?.csam ?? sec.csam), 'csam'));
    const dep = SECURITY_CONTROLS_CATALOG.filter((c) => DEPRECATED.includes(c.id)).map((c) => c.name).join(', ');
    return `<div class="space-y-3">${this.head('Security & Threat Intelligence', `Live settings of ${SLOT_LABEL[slot]}`)}<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${live.join('')}</div><div class="${PANEL} text-[11px] text-[#A5AFBF] space-y-1"><div class="text-xs font-semibold text-white">Retired controls</div><p>${esc(dep)}: NextDNS folded these into AI-driven threat detection. The API always reports them off and ignores writes, so no toggle is shown.</p><p>TLD blocking: use the <button data-a="nav" data-id="denylist" class="text-[#3985FF] underline">Denylist</button> with a bare TLD such as <span class="font-mono">zip</span>.</p></div></div>`;
  }
  privacy(slot) {
    const p = this.prof(slot) || {}, pr = p.privacy || {}, lists = pr.blocklists || [];
    return `<div class="space-y-3">${this.head('Privacy & Blocklists', `Live settings of ${SLOT_LABEL[slot]}`)}<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${[['Block disguised third-party trackers', 'disguisedTrackers'], ['Allow affiliate & tracking links', 'allowAffiliate']].map(([l, k]) => `<div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex items-center justify-between gap-3"><span class="text-xs text-white">${l}</span>${this.sw(!!pr[k], 'priv', k)}</div>`).join('')}</div>
      <div class="${PANEL} space-y-2"><div class="text-xs font-semibold text-white">Active blocklists (${lists.length})</div>${lists.length ? lists.map((b) => `<div class="flex items-center justify-between text-xs p-2 rounded-lg bg-[#171B25] border border-[#343E50]"><span class="font-mono text-white">${esc(b.id)}</span><button data-a="bl-del" data-id="${esc(b.id)}" class="${BTN2}">Remove</button></div>`).join('') : '<div class="text-[11px] text-[#A5AFBF]">No blocklists are active.</div>'}
      <div class="flex flex-wrap items-center gap-1.5 pt-1"><input id="bl-id" data-enter="bl-add" class="${IN}" placeholder="blocklist id, e.g. oisd" maxlength="64"><button data-a="bl-add" class="${BTN}">Add</button>${DOC_BLOCKLISTS.filter((x) => !lists.some((b) => b.id === x)).map((x) => `<button data-a="bl-pick" data-id="${x}" class="pv-chip">${x}</button>`).join('')}</div><p class="text-[10px] text-[#A5AFBF]">Ids are the NextDNS blocklist ids. NextDNS rejects unknown ids and the reason is shown.</p></div></div>`;
  }
  parental(slot) {
    const p = this.prof(slot) || {}, pc = p.parentalControl || {};
    const group = (kind, title, items, docs) => `<div class="${PANEL} space-y-2"><div class="text-xs font-semibold text-white">${title} (${items.length})</div>${items.length ? items.map((x) => `<div class="flex items-center justify-between gap-2 text-xs p-2 rounded-lg bg-[#171B25] border border-[#343E50]"><span class="font-mono text-white truncate">${esc(x.id)}</span><div class="flex items-center gap-2">${this.sw(!!x.active, 'pc-tg', x.id, `data-kind="${kind}"`)}<button data-a="pc-del" data-kind="${kind}" data-id="${esc(x.id)}" class="${BTN2}">Remove</button></div></div>`).join('') : '<div class="text-[11px] text-[#A5AFBF]">None configured.</div>'}<div class="flex flex-wrap items-center gap-1.5 pt-1"><input id="pc-${kind}" data-enter="pc-add" data-kind="${kind}" class="${IN}" placeholder="${kind === 'services' ? 'app id, e.g. tiktok' : 'category id, e.g. porn'}" maxlength="64"><button data-a="pc-add" data-kind="${kind}" class="${BTN}">Block</button>${docs.map((x) => `<button data-a="pc-pick" data-kind="${kind}" data-id="${x}" class="pv-chip">${x}</button>`).join('')}</div></div>`;
    return `<div class="space-y-3">${this.head('Parental Controls', `Live settings of ${SLOT_LABEL[slot]}`)}<div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">${[['SafeSearch', 'safeSearch'], ['YouTube Restricted Mode', 'youtubeRestrictedMode'], ['Block bypass methods', 'blockBypass']].map(([l, k]) => `<div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex items-center justify-between gap-3"><span class="text-xs text-white">${l}</span>${this.sw(!!pc[k], 'parent', k)}</div>`).join('')}</div>${group('categories', 'Categories', pc.categories || [], DOC_CATEGORIES)}${group('services', 'Apps & services', pc.services || [], DOC_SERVICES)}
      <div class="${PANEL} space-y-1.5"><div class="text-xs font-semibold text-white">Quick add apps</div><div class="flex flex-wrap gap-1.5">${APPS_CATALOG.map((a) => `<button data-a="pc-pick" data-kind="services" data-id="${esc(a.id)}" class="pv-chip">${esc(a.name)}</button>`).join('')}</div><p class="text-[10px] text-[#A5AFBF]">Fills the app box. NextDNS checks the id; if it does not exist the error is shown.</p></div></div>`;
  }
  bulkSummary() {
    const r = extractDomains(this.s.bulk.text);
    return r.domains.length ? `${r.domains.length} domain${r.domains.length > 1 ? 's' : ''} found${r.truncated ? ` (first ${MAX_BULK} only)` : ''}` : 'No domains found yet';
  }
  // Keeps the "Select all" box and the "Delete selected" button in step with the selection without re-rendering the list.
  syncSel() {
    const k = this.s.sel.size, boxes = this.host.querySelectorAll('input[data-dsel="one"]'), all = this.host.querySelector('#dns-sel-all'), del = this.host.querySelector('#dns-sel-del');
    if (del) { del.disabled = !k || this.s.bulk.busy; del.textContent = `Delete selected (${k})`; }
    if (all) { all.checked = boxes.length > 0 && k === boxes.length; all.indeterminate = k > 0 && k < boxes.length; }
  }
  list(slot, kind) {
    const items = (this.prof(slot) || {})[kind] || [], q = (this.s.q || '').toLowerCase(), shown = items.filter((x) => !q || x.id.includes(q)), deny = kind === 'denylist', sel = this.s.sel, busy = this.s.bulk.busy;
    const have = new Set(items.map((x) => x.id)); for (const id of [...sel]) if (!have.has(id)) sel.delete(id);
    return `<div class="space-y-3">${this.head(deny ? 'Denylist' : 'Allowlist', `${deny ? 'Blocks' : 'Always allows'} each domain and all its subdomains · ${items.length} / 5,000`, `<div class="flex items-center gap-1.5"><input id="dom" data-enter="dom-add" data-kind="${kind}" class="${IN}" placeholder="example.com or a TLD" maxlength="253"><button data-a="dom-add" data-kind="${kind}" class="${BTN}">${deny ? 'Block' : 'Allow'}</button></div>`)}
      <div class="${PANEL} space-y-2"><div class="text-xs font-semibold text-white">Add many at once</div><p class="text-[11px] text-[#A5AFBF]">Paste a list, links or any text. Domain names are picked out automatically (links are reduced to their domain, <span class="font-mono">www.</span> and <span class="font-mono">*.</span> are removed). Duplicates and domains already in the list are skipped. Up to ${MAX_BULK} per paste.</p><textarea id="dom-bulk" class="pv-bulk" placeholder="terabox.com&#10;https://www.example.com/page&#10;*.another-site.net" maxlength="30000" spellcheck="false" autocomplete="off">${esc(this.s.bulk.text)}</textarea><div class="flex items-center justify-between gap-2"><span id="dom-bulk-count" class="text-[11px] font-mono text-[#A5AFBF]">${esc(this.bulkSummary())}</span><button data-a="dom-bulk" data-kind="${kind}" class="${BTN}" ${busy ? 'disabled' : ''}>${deny ? 'Block all' : 'Allow all'}</button></div></div>
      ${items.length ? `<div class="${PANEL} space-y-1.5"><input id="dom-q" data-enter="dom-filter" class="${IN} w-full" placeholder="Filter (press Enter)" value="${esc(this.s.q || '')}">
        <div class="flex items-center justify-between gap-2 py-1"><label class="flex items-center gap-2 text-[11px] text-[#A5AFBF] cursor-pointer"><input type="checkbox" id="dns-sel-all" class="w-4 h-4 rounded" ${shown.length ? '' : 'disabled'}><span>Select all shown (${shown.length})</span></label><button id="dns-sel-del" data-a="dom-del-sel" data-kind="${kind}" class="${BTN2}" ${sel.size && !busy ? '' : 'disabled'}>Delete selected (${sel.size})</button></div>
        <div class="pv-scroll space-y-1">${shown.map((x) => `<div class="flex items-center justify-between gap-2 text-xs p-2 rounded-lg bg-[#171B25] border border-[#343E50]"><label class="flex items-center gap-2 min-w-0 cursor-pointer"><input type="checkbox" data-dsel="one" data-id="${esc(x.id)}" class="w-4 h-4 shrink-0 rounded" ${sel.has(x.id) ? 'checked' : ''}><span class="font-mono truncate ${x.active ? 'text-white' : 'text-[#A5AFBF] line-through'}">${esc(x.id)}</span></label><div class="flex items-center gap-2">${this.sw(!!x.active, 'dom-tg', x.id, `data-kind="${kind}"`)}<button data-a="dom-del" data-kind="${kind}" data-id="${esc(x.id)}" class="${BTN2}">Delete</button></div></div>`).join('')}</div></div>` : this.empty(deny ? 'No blocked domains' : 'No allowed domains', 'Entries you add are stored in your NextDNS profile.')}<p class="text-[10px] text-[#A5AFBF]">Lowercase ASCII only, no wildcard or leading dot. Use Punycode (xn--) for international names.</p></div>`;
  }
  top(title, rows, label, key) { return `<div class="${PANEL} space-y-1.5"><div class="text-xs font-semibold text-white">${title}</div>${rows?.length ? rows.map((r) => `<div class="flex justify-between gap-2 text-[11px]"><span class="font-mono text-[#F1F3F7] truncate">${esc(label(r))}</span><span class="font-mono text-[#A5AFBF]">${n(r.queries)}</span></div>`).join('') : '<div class="text-[11px] text-[#A5AFBF]">No data in this range.</div>'}</div>`; }
  analytics(slot) {
    const D = this.s.d[slot], t = this.totals(D.an_status?.data), e = ['an_status', 'an_enc', 'an_dev', 'an_blocked', 'an_domains', 'an_reasons', 'an_proto', 'an_types'].map((k) => D[k]).find((x) => x?.error);
    return `<div class="space-y-3">${this.head('DNS Traffic Analytics', `${SLOT_LABEL[slot]} · range ${this.s.tf}`)}${e ? `<div class="p-2.5 rounded-lg text-xs pv-tint-bad">${esc(e.error)}</div>` : ''}<div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">${this.stat('Total Queries', n(t.t), '', 'text-white')}${this.stat('Blocked', n(t.b), '', 'text-[#20C982]')}${this.stat('Encrypted', this.encPct(D.an_enc?.data), '', 'text-[#16B8D4]')}${this.stat('Devices', (D.an_dev?.data || []).length, '', 'text-[#795CFF]')}</div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">${this.top('Top blocked domains', D.an_blocked?.data, (r) => r.domain)}${this.top('Top domains', D.an_domains?.data, (r) => r.domain)}${this.top('Why queries were blocked', D.an_reasons?.data, (r) => r.name || r.id)}${this.top('Devices', D.an_dev?.data, (r) => r.name || r.model || (r.id === '__UNIDENTIFIED__' ? 'Unidentified' : r.id))}${this.top('Protocols', D.an_proto?.data, (r) => r.protocol)}${this.top('Query types', D.an_types?.data, (r) => r.name || r.type)}</div></div>`;
  }
  // Main ("root") domain shown next to every logged site. Uses NextDNS's own `root` field when it is consistent with the domain, else a local fallback.
  rootOf(r) { const d = String(r.domain || '').toLowerCase(), rt = typeof r.root === 'string' ? r.root.toLowerCase() : ''; return rt && (d === rt || d.endsWith('.' + rt)) ? rt : rootDomain(d); }
  logRows() { return this.s.logs.rows.map((r) => `<tr><td class="p-2 text-[#A5AFBF] whitespace-nowrap">${esc(r.timestamp ? new Date(r.timestamp).toLocaleTimeString() : '')}</td><td class="p-2 font-mono text-white">${esc(r.domain)}</td><td class="p-2 font-mono text-[#16B8D4]">${esc(this.rootOf(r))}</td><td class="p-2"><span class="px-1.5 py-0.5 rounded text-[10px] font-mono ${r.status === 'blocked' ? 'pv-tint-bad' : r.status === 'allowed' ? 'pv-tint-ok' : 'text-[#A5AFBF]'}">${esc(r.status || '')}</span></td><td class="p-2 text-[#A5AFBF]">${esc(r.protocol || '')}</td><td class="p-2 text-[#A5AFBF]">${esc(r.device?.name || r.clientIp || '')}</td></tr>`).join('') || '<tr><td class="p-4 text-[#A5AFBF]" colspan="6">No log entries.</td></tr>'; }
  logs(slot) {
    const L = this.s.logs, D = this.s.d[slot];
    return `<div class="space-y-3">${this.head('Live DNS Logs', `${SLOT_LABEL[slot]} · ${L.streaming ? 'streaming' : 'not streaming'}`, `<div class="flex flex-wrap items-center gap-1.5"><select id="lg-status" class="${IN}">${['', 'default', 'blocked', 'allowed', 'error'].map((v) => `<option value="${v}" ${L.status === v ? 'selected' : ''}>${v || 'all statuses'}</option>`).join('')}</select><input id="lg-search" data-enter="lg-apply" class="${IN}" placeholder="search domain" maxlength="100" value="${esc(L.search)}"><button data-a="lg-apply" class="${BTN2}">Apply</button><button data-a="${L.streaming ? 'lg-stop' : 'lg-start'}" class="${BTN}">${L.streaming ? 'Stop stream' : 'Start stream'}</button></div>`)}
      ${D.logs?.error ? `<div class="p-2.5 rounded-lg text-xs pv-tint-bad">${esc(D.logs.error)}</div>` : ''}<div class="rounded-xl bg-[#242B39] border border-[#343E50] overflow-hidden"><div class="pv-scroll"><table class="w-full text-left text-[11px]"><thead class="bg-[#1C2230] text-[#A5AFBF] sticky top-0"><tr><th class="p-2">Time</th><th class="p-2">Domain</th><th class="p-2">Root domain</th><th class="p-2">Status</th><th class="p-2">Protocol</th><th class="p-2">Device / IP</th></tr></thead><tbody id="log-body" class="divide-y divide-[#343E50]">${this.logRows()}</tbody></table></div></div>
      <div class="flex items-center gap-2"><button data-a="lg-dl" class="${BTN2}">Download logs</button><button data-a="lg-clear" class="px-2.5 py-1 rounded-lg text-xs font-medium border border-[#ED727C]/40 text-[#ED727C] hover:bg-[#ED727C]/10">Clear all logs</button></div></div>`;
  }
  rewrites(slot) {
    const r = this.s.d[slot].rewrites;
    return `<div class="space-y-3">${this.head('DNS Rewrites', `Custom answers for ${SLOT_LABEL[slot]} · up to 500`, `<div class="flex flex-wrap items-center gap-1.5"><input id="rw-name" data-enter="rw-add" class="${IN}" placeholder="name.example.com" maxlength="253"><input id="rw-content" data-enter="rw-add" class="${IN}" placeholder="IPv4 or IPv6" maxlength="45"><button data-a="rw-add" class="${BTN}">Add</button></div>`)}${r?.error ? `<div class="p-2.5 rounded-lg text-xs pv-tint-bad">${esc(r.error)}</div>` : ''}${r?.data?.length ? `<div class="${PANEL} space-y-1">${r.data.map((x) => `<div class="flex items-center justify-between gap-2 text-xs p-2 rounded-lg bg-[#171B25] border border-[#343E50]"><span class="font-mono text-white truncate">${esc(x.name)} → ${esc(x.content)}</span>${x.id ? `<button data-a="rw-del" data-id="${esc(x.id)}" class="${BTN2}">Delete</button>` : ''}</div>`).join('')}</div>` : r?.error ? '' : this.empty('No DNS rewrites', 'Rewrites you add are stored in your NextDNS profile.')}<p class="text-[10px] text-[#A5AFBF]">The rewrite request format is not documented on the official page, so NextDNS replies are shown as they are.</p></div>`;
  }
  settings(slot) {
    const st = (this.prof(slot) || {}).settings || {}, lg = st.logs || {}, pf = st.performance || {}, days = lg.retention ? Math.round(lg.retention / 86400) : null;
    const row = (l, sub, on, a, id) => `<div class="flex items-center justify-between gap-3"><div><div class="text-white font-medium text-xs">${l}</div><div class="text-[10px] text-[#A5AFBF]">${sub}</div></div>${this.sw(!!on, a, id)}</div>`;
    return `<div class="space-y-3">${this.head('Settings & Setup', `Live settings of ${SLOT_LABEL[slot]}`)}<div class="grid grid-cols-1 md:grid-cols-2 gap-3"><div class="${PANEL} space-y-2.5"><span class="text-xs font-semibold text-white">Query logging</span>${row('Enable logs', 'Record DNS queries', lg.enabled, 'lg-set', 'enabled')}${row('Do not store client IP', 'Drop IPs from logs', lg.drop?.ip, 'lg-set', 'drop.ip')}${row('Do not store domain', 'Drop domains from logs', lg.drop?.domain, 'lg-set', 'drop.domain')}<div class="flex items-center justify-between gap-3"><span class="text-xs text-white">Retention</span><select id="lg-ret" class="${IN}">${(days && !RETENTION_DAYS.includes(days) ? [days, ...RETENTION_DAYS] : RETENTION_DAYS).map((d) => `<option value="${d}" ${d === days ? 'selected' : ''}>${d} day${d > 1 ? 's' : ''}</option>`).join('')}</select></div><div class="text-[10px] text-[#A5AFBF]">Storage location: <span class="font-mono text-white">${esc(lg.location || '—')}</span> (set by NextDNS)</div></div>
      <div class="${PANEL} space-y-2.5"><span class="text-xs font-semibold text-white">Performance & other</span>${row('EDNS Client Subnet', 'Route to the nearest CDN edge', pf.ecs, 'pf-set', 'ecs')}${row('Cache Boost', 'Longer caching for speed', pf.cacheBoost, 'pf-set', 'cacheBoost')}${row('CNAME Flattening', 'Fewer round trips', pf.cnameFlattening, 'pf-set', 'cnameFlattening')}${row('Block page', 'Show a page when a site is blocked', st.blockPage?.enabled, 'bp-set', 'enabled')}${row('Web3 domains', 'Resolve blockchain domains', st.web3, 'st-set', 'web3')}</div></div></div>`;
  }

  // ---------- actions ----------
  val(id) { return (this.host.querySelector('#' + id)?.value ?? '').trim(); }
  stopStream() { if (this.es) { this.es.close(); this.es = null; } this.s.logs.streaming = false; }
  async write(path, method, body, ok) {
    const slot = this.slot(); if (!slot) return;
    const r = await this.call(`/api/dns/${slot}${path}`, method, body);
    if (!r.ok) { this.note(this.err(r), true); await this.load(true); return false; }
    await this.load(true); if (ok) this.note(ok); return true;
  }
  // Adds every domain found in the pasted text one by one through the normal single-add endpoint (so all server checks and audit logging still apply).
  async bulkAdd(kind) {
    const s = this.s, slot = this.slot(); if (!slot || s.bulk.busy) return;
    const parsed = extractDomains(s.bulk.text);
    if (!parsed.domains.length) return this.note('No domain names were found in the pasted text.', true);
    const have = new Set(((this.prof(slot) || {})[kind] || []).map((x) => x.id)), todo = parsed.domains.filter((x) => !have.has(x));
    let present = parsed.domains.length - todo.length, added = 0, stopped = '';
    const failed = [];
    s.bulk.busy = true; this.render();
    try {
      for (let i = 0; i < todo.length; i++) {
        const r = await this.call(`/api/dns/${slot}/${kind}`, 'POST', { id: todo[i] });
        if (r.ok) { added++; continue; }
        if (r.status === 429 || r.status === 0 || r.status === 409 || r.status === 502 || r.status === 504) { stopped = r.status === 429 ? 'Too many requests. Wait a few minutes, then press the button again for the rest.' : this.err(r); failed.push(...todo.slice(i)); break; }
        if ((r.d?.errors || []).some((e) => /duplicate|exist/i.test(`${e.code} ${e.detail}`))) present++; else failed.push(todo[i]);
      }
    } finally { s.bulk.busy = false; }
    s.bulk.text = failed.join('\n');
    await this.load(true);
    const parts = [`Added ${added}`]; if (present) parts.push(`${present} already there`); if (failed.length) parts.push(`${failed.length} not added (left in the box)`);
    this.note(parts.join(', ') + '.' + (stopped ? ' ' + stopped : ''), failed.length > 0);
  }
  // Deletes every ticked entry one by one through the normal single-delete endpoint. Entries that could not be deleted stay ticked so you can retry.
  async delSelected(kind) {
    const s = this.s, slot = this.slot(); if (!slot || s.bulk.busy || !s.sel.size) return;
    const ids = [...s.sel];
    if (!window.confirm(`Delete ${ids.length} selected ${ids.length > 1 ? 'entries' : 'entry'} from the ${kind}? This cannot be undone.`)) return;
    let done = 0, stopped = '', failed = 0;
    s.bulk.busy = true; this.render();
    try {
      for (let i = 0; i < ids.length; i++) {
        const r = await this.call(`/api/dns/${slot}/${kind}/${encodeURIComponent(ids[i])}`, 'DELETE');
        if (r.ok || r.status === 404) { s.sel.delete(ids[i]); done++; continue; }
        if (r.status === 429 || r.status === 0 || r.status === 409 || r.status === 502 || r.status === 504) { stopped = r.status === 429 ? 'Too many requests. Wait a few minutes, then press Delete selected again for the rest.' : this.err(r); failed += ids.length - i; break; }
        failed++;
      }
    } finally { s.bulk.busy = false; }
    await this.load(true);
    this.note(`Deleted ${done}${failed ? `, ${failed} not deleted (still selected)` : ''}.${stopped ? ' ' + stopped : ''}`, failed > 0);
  }
  async act(a, d) {
    const s = this.s, slot = this.slot(), prof = slot ? this.prof(slot) || {} : {};
    if (a === 'nav') { this.stopStream(); s.mod = d.id; s.q = ''; s.sel.clear(); return this.load(); }
    if (a === 'acc') { this.stopStream(); s.acc = d.id; s.sel.clear(); return this.load(); }
    if (a === 'tf') { s.tf = d.id; this.s.d.router_01 = {}; this.s.d.router_02 = {}; return this.load(true); }
    if (a === 'refresh') { this.s.d.router_01 = {}; this.s.d.router_02 = {}; const r = await this.call('/api/dns/status'); if (r.ok) s.status = r.d; return this.load(true); }
    if (a === 'sec') { const cur = d.id === 'csam' ? !!(prof.settings?.csam ?? prof.security?.csam) : !!prof.security?.[d.id]; return d.id === 'csam' ? this.write('/settings', 'PATCH', { csam: !cur }) : this.write('/security', 'PATCH', { [d.id]: !cur }); }
    if (a === 'priv') return this.write('/privacy', 'PATCH', { [d.id]: !prof.privacy?.[d.id] });
    if (a === 'parent') return this.write('/parental', 'PATCH', { [d.id]: !prof.parentalControl?.[d.id] });
    if (a === 'bl-pick') { const el = this.host.querySelector('#bl-id'); if (el) el.value = d.id; return; }
    if (a === 'bl-add') { const id = this.val('bl-id'); return id ? this.write('/privacy/blocklists', 'POST', { id }, 'Blocklist added.') : undefined; }
    if (a === 'bl-del') return this.write('/privacy/blocklists/' + encodeURIComponent(d.id), 'DELETE', undefined, 'Blocklist removed.');
    if (a === 'pc-pick') { const el = this.host.querySelector('#pc-' + d.kind); if (el) el.value = d.id; return; }
    if (a === 'pc-add') { const id = this.val('pc-' + d.kind); return id ? this.write('/parental/' + d.kind, 'POST', { id }, 'Added.') : undefined; }
    if (a === 'pc-tg') { const it = (prof.parentalControl?.[d.kind] || []).find((x) => x.id === d.id); return this.write(`/parental/${d.kind}/${encodeURIComponent(d.id)}`, 'PATCH', { active: !it?.active }); }
    if (a === 'pc-del') return this.write(`/parental/${d.kind}/${encodeURIComponent(d.id)}`, 'DELETE', undefined, 'Removed.');
    if (a === 'dom-add') { const id = this.val('dom').toLowerCase(); return id ? this.write('/' + d.kind, 'POST', { id }, 'Added.') : undefined; }
    if (a === 'dom-bulk') return this.bulkAdd(d.kind);
    if (a === 'dom-del-sel') return this.delSelected(d.kind);
    if (a === 'dom-filter') { s.q = this.val('dom-q').toLowerCase(); s.sel.clear(); return this.render(); }
    if (a === 'dom-tg') { const it = (prof[d.kind] || []).find((x) => x.id === d.id); return this.write(`/${d.kind}/${encodeURIComponent(d.id)}`, 'PATCH', { active: !it?.active }); }
    if (a === 'dom-del') return this.write(`/${d.kind}/${encodeURIComponent(d.id)}`, 'DELETE', undefined, 'Deleted.');
    if (a === 'rw-add') { const name = this.val('rw-name').toLowerCase(), content = this.val('rw-content'); return name && content ? this.write('/rewrites', 'POST', { name, content }, 'Rewrite added.') : undefined; }
    if (a === 'rw-del') return this.write('/rewrites/' + encodeURIComponent(d.id), 'DELETE', undefined, 'Rewrite deleted.');
    if (a === 'lg-set') { const st = prof.settings?.logs || {}, [k, sub] = d.id.split('.'); return this.write('/settings/logs', 'PATCH', sub ? { drop: { [sub]: !st.drop?.[sub] } } : { [k]: !st[k] }); }
    if (a === 'pf-set') return this.write('/settings/performance', 'PATCH', { [d.id]: !prof.settings?.performance?.[d.id] });
    if (a === 'bp-set') return this.write('/settings/blockPage', 'PATCH', { enabled: !prof.settings?.blockPage?.enabled });
    if (a === 'st-set') return this.write('/settings', 'PATCH', { web3: !prof.settings?.web3 });
    if (a === 'lg-apply') { s.logs.status = this.host.querySelector('#lg-status')?.value || ''; s.logs.search = this.val('lg-search'); this.stopStream(); return this.load(true); }
    if (a === 'lg-start') {
      this.stopStream(); const q = new URLSearchParams(); if (s.logs.status) q.set('status', s.logs.status); if (s.logs.search) q.set('search', s.logs.search);
      this.es = new EventSource(`/api/dns/${slot}/logs/stream${q.toString() ? '?' + q : ''}`); s.logs.streaming = true;
      this.es.onmessage = (e) => { try { s.logs.rows.unshift(JSON.parse(e.data)); s.logs.rows.length = Math.min(s.logs.rows.length, 200); const tb = this.host.querySelector('#log-body'); if (tb) tb.innerHTML = this.logRows(); } catch { /* ignore a malformed event */ } };
      this.es.onerror = () => { this.stopStream(); this.note('The log stream disconnected.', true); };
      return this.render();
    }
    if (a === 'lg-stop') { this.stopStream(); return this.render(); }
    if (a === 'lg-dl') { const r = await this.call(`/api/dns/${slot}/logs/download`); const u = r.ok && r.d.data?.url; if (typeof u === 'string' && /^https:\/\//.test(u)) window.open(u, '_blank', 'noopener'); else this.note(r.ok ? 'No download link was returned.' : this.err(r), true); return; }
    if (a === 'lg-clear') { if (!window.confirm('Clear ALL DNS logs of this router? This cannot be undone.')) return; return this.write('/logs', 'DELETE', { confirm: true }, 'Logs cleared.'); }
  }
}

export function initDnsControlCenter(hostElement) {
  if (!hostElement) return;
  const c = new Dns(hostElement);
  c.init();
  return c;
}
