// Pure Router Monitor logic (no DOM, no network). The same code runs in the page, in the Worker and in the tests.
import { APPS, CATEGORIES, appById, categoryName } from './apps.js';
import { DEFAULT_PROTECTION, PROTECTION_KEYS, PROTECTION_SWITCHES } from './contracts.js';

const DHAKA = 6 * 3600e3; // UTC+6, no daylight saving
const HOST = /^(?=.{4,253}$)(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])$/;
const MAC = /^(?:[0-9a-f]{2}:){5}[0-9a-f]{2}$/;
const USER = /^(?:c:\d{1,9}|n:[^\u0000-\u001f\u007f]{1,60})$/;
const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export const validMac = (s) => typeof s === 'string' && MAC.test(s) && !(parseInt(s.slice(0, 2), 16) & 1) && s !== '00:00:00:00:00:00';
/** Phones with "Private / Random MAC" use a locally administered address: bit 1 of the first byte is set. */
export const isRandomMac = (mac) => (parseInt(String(mac).slice(0, 2), 16) & 2) !== 0;

/** "Example.com" -> "example.com", "*.example.com" stays. Returns null when it is not a usable pattern ("com", "*", an IP, a URL). */
export function cleanPattern(s) {
  if (typeof s !== 'string') return null;
  const t = s.trim().toLowerCase().replace(/\.$/, ''), wild = t.startsWith('*.'), host = wild ? t.slice(2) : t;
  return HOST.test(host) ? (wild ? '*.' : '') + host : null;
}
/** example.com = the site and all its subdomains. *.example.com = only the subdomains. */
export function matchPattern(pattern, host) {
  const h = String(host ?? '').toLowerCase();
  return pattern.startsWith('*.') ? h.endsWith(pattern.slice(1)) : h === pattern || h.endsWith('.' + pattern);
}

const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
/** No schedule = always. 22:00-06:00 crosses midnight. */
export function inSchedule(s, ms) {
  if (!s) return true;
  const now = Math.floor((ms + DHAKA) / 60e3) % 1440, a = mins(s.from), b = mins(s.to);
  return a < b ? now >= a && now < b : now >= a || now < b;
}

/** Checks rule input from the form or the API. Returns { v } or { bad: fieldName }. */
export function validRule(b) {
  const type = b?.type;
  let target = '';
  if (type === 'domain') { target = cleanPattern(b.target) ?? ''; if (!target) return { bad: 'target' }; }
  else if (type === 'app') { if (!appById(b.target) || appById(b.target).category === 'vpn') return { bad: 'target' }; target = b.target; }
  else if (type === 'category') { if (b.target === 'vpn' || !CATEGORIES.some((c) => c.id === b.target)) return { bad: 'target' }; target = b.target; }
  else if (type !== 'internet') return { bad: 'type' };
  const kind = b.scope?.kind ?? 'all', id = b.scope?.id ?? null;
  if (kind === 'all' ? id !== null || type === 'internet' : kind === 'user' ? !USER.test(id ?? '') : kind === 'device' ? !validMac(id) : true) return { bad: 'scope' }; // internet + everyone would cut off the whole network
  let schedule = null;
  if (b.schedule) {
    const { from, to } = b.schedule;
    if (!HHMM.test(from ?? '') || !HHMM.test(to ?? '') || from === to) return { bad: 'schedule' };
    schedule = { from, to };
  }
  if (b.enabled !== undefined && typeof b.enabled !== 'boolean') return { bad: 'enabled' };
  return { v: { type, target, scope: { kind, id }, schedule, enabled: b.enabled !== false } };
}
export const sameRule = (a, b) => a.type === b.type && a.target === b.target && a.scope.kind === b.scope.kind && a.scope.id === b.scope.id && JSON.stringify(a.schedule) === JSON.stringify(b.schedule);

/** Texts for lists and for the change history. */
export const ruleName = (r) => (r.type === 'app' ? appById(r.target)?.name ?? r.target : r.type === 'category' ? `All ${categoryName(r.target) ?? r.target}` : r.type === 'internet' ? 'All internet' : r.target);
export const ruleDetail = (r, users) => [r.scope.kind === 'all' ? 'Everyone' : r.scope.kind === 'user' ? users.find((u) => u.id === r.scope.id)?.name ?? r.scope.id.slice(2) : r.scope.id, r.schedule ? `${r.schedule.from}–${r.schedule.to}` : 'always', r.enabled ? 'on' : 'off'].join(' · ');
export const protectionLabel = (id) => (id === 'logging' ? 'Logging' : id === 'enabled' ? 'Protection' : id === 'mode' ? 'Mode' : PROTECTION_SWITCHES.find((x) => x.id === id)?.label ?? null);
export const protectionDetail = (patch) => Object.entries(patch).map(([k, v]) => `${protectionLabel(k)}: ${v === true ? 'on' : v === false ? 'off' : v}`).join(', ');

/** Checks a partial settings change. Unknown keys are dropped, wrong types reject the request. */
export function validProtection(b) {
  if (!b || typeof b !== 'object') return { bad: 'body' };
  const v = {};
  for (const k of ['enabled', 'logging', ...PROTECTION_KEYS]) if (b[k] !== undefined) { if (typeof b[k] !== 'boolean') return { bad: k }; v[k] = b[k]; }
  if (b.mode !== undefined) { if (b.mode !== 'blocklist' && b.mode !== 'strict') return { bad: 'mode' }; v.mode = b.mode; }
  return Object.keys(v).length ? { v } : { bad: 'body' };
}
export const withDefaults = (p) => ({ ...DEFAULT_PROTECTION, ...(p ?? {}) });

const inScope = (r, mac, userId) => r.scope.kind === 'all' || (r.scope.kind === 'user' ? r.scope.id === userId : r.scope.id === mac);
/** Domain patterns a rule stands for ("internet" has none). */
export const ruleDomains = (r) => (r.type === 'domain' ? [r.target] : r.type === 'app' ? appById(r.target)?.domains ?? [] : r.type === 'category' ? APPS.filter((a) => a.category === r.target).flatMap((a) => a.domains) : []);
/** The rule that blocks this connection right now, or null. */
export function decide(rules, { mac, userId = null, domain }, ms) {
  return rules.find((r) => r.enabled && inScope(r, mac, userId) && inSchedule(r.schedule, ms) && (r.type === 'internet' || ruleDomains(r).some((p) => matchPattern(p, domain)))) ?? null;
}
/** The "no internet" rule of a device or user, whether or not its schedule is active now. */
export const internetRule = (rules, kind, id) => rules.find((r) => r.type === 'internet' && r.scope.kind === kind && r.scope.id === id) ?? null;

/**
 * Who owns which MAC. Names typed in the Router Monitor win over the Network Control customer; a typed name that equals a customer's name joins that customer.
 * @param {{customers: {id: number|string, name: string}[], devices: {mac: string, customer_id: number|string}[], names: {mac: string, name: string}[]}} d
 * @returns {{users: import('./contracts.js').User[], byMac: Map<string, {id: string, name: string, own: boolean}>}}
 */
export function buildUsers({ customers, devices, names }) {
  const users = new Map(customers.map((c) => [`c:${c.id}`, { id: `c:${c.id}`, name: c.name, source: 'customer', macs: [] }])), byName = new Map(customers.map((c) => [c.name.toLowerCase(), `c:${c.id}`])), byMac = new Map();
  const put = (mac, id, own) => { const u = users.get(id); if (!u) return; const old = byMac.get(mac); if (old) users.get(old.id).macs = users.get(old.id).macs.filter((m) => m !== mac); u.macs.push(mac); byMac.set(mac, { id, name: u.name, own }); };
  for (const d of devices) put(d.mac, `c:${d.customer_id}`, false);
  for (const n of names) {
    const key = n.name.toLowerCase(), id = byName.get(key) ?? `n:${key}`;
    if (!users.has(id)) users.set(id, { id, name: n.name, source: 'monitor', macs: [] });
    put(n.mac, id, true);
  }
  return { users: [...users.values()], byMac };
}

/**
 * @param {import('./contracts.js').LogEntry} e
 * @param {import('./contracts.js').LogFilter} f
 * @param {string[]|null} [macs] the devices of f.user (the entry itself only carries the MAC)
 */
export function matchesFilter(e, f, macs = null) {
  return (!f.mac || e.mac === f.mac) && (!f.user || !!macs?.includes(e.mac)) && (!f.app || e.app === f.app) && (!f.action || e.action === f.action)
    && (!f.q || e.domain.toLowerCase().includes(f.q.toLowerCase())) && (!f.from || e.timestamp >= f.from) && (!f.to || e.timestamp <= f.to);
}

// A domain or user name that starts with = + - @ would run as a formula when the file is opened in Excel, so it gets a leading '.
const cell = (v) => { const s = String(v ?? ''), t = /^[=+\-@\t\r]/.test(s) ? "'" + s : s; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export function toCsv(entries) {
  const rows = entries.map((e) => [new Date(e.timestamp).toISOString(), e.userName, e.deviceIp, e.mac, e.domain, appById(e.app)?.name ?? '', CATEGORIES.find((c) => c.id === e.category)?.name ?? '', e.protocol, e.action, e.hits ?? 1]);
  return [['Time (UTC)', 'User', 'Device IP', 'MAC', 'Domain', 'App', 'Category', 'Protocol', 'Action', 'Connections'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
