// Pure Router Monitor logic for the Worker: checks the router's report, stores it compactly, adds up the day and builds the router's policy.
// Shared rule logic (validation, scopes, matching) lives in public/assets/monitor/rules.js, because the page uses it too.
import { appFromNdpi, appById, appOf, APPS, DOH_DOMAINS } from "../public/assets/monitor/apps.js";
import { rootDomain } from "../public/assets/monitor/domains.js";
import { PROTECTION_KEYS, PROTECTION_SWITCHES } from "../public/assets/monitor/contracts.js";
import { ruleDomains, validMac } from "../public/assets/monitor/rules.js";
import { cleanText } from "./netpolicy.js";

const DAY = 86400e3, TZ = 6 * 3600e3;
export const dayOf = (ms) => Math.floor((ms + TZ) / DAY); // Bangladesh day number
export const dayStart = (day) => day * DAY - TZ;
export const MAX_LOG = 500, MAX_BODY = 131072;

const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;
const HOSTCHARS = /^[a-z0-9_.:-]{1,253}$/; // host names and IP addresses; everything else is dropped, so markup never gets into the database
const RULE = /^(?:\d{1,9}|[a-zA-Z0-9]{1,20})$/;
const PROTO = { s: "HTTPS", h: "HTTP", q: "QUIC" };
const KINDS = new Set(PROTECTION_SWITCHES.filter((s) => s.vpn).map((s) => s.id));
// Advertising and analytics domains: still logged, but left out of the "top sites" list because nobody opens them on purpose.
const BACKGROUND = new Set(["doubleclick.net", "googleadservices.com", "googlesyndication.com", "app-measurement.com", "app-analytics-services.com", "taboola.com", "pubmatic.com", "smartadserver.com", "indexww.com"]);
const int = (v, max) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(0, Math.round(Number(v)))) : 0);
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const ip4 = (v) => (typeof v === "string" && IPV4.test(v) ? v : "");
/** One number from the environment, kept inside sane limits. */
export const envInt = (v, def, min, max) => { const n = Math.round(Number(v)); return v !== undefined && v !== "" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };

/**
 * The router's report (router/rmon-sync.uc). Bad rows are skipped, not fatal. The router may have a wrong clock after a reboot, so times are shifted to ours.
 *   log   [time, mac, ip, host, "s"|"h"|"q", rule ("" = allowed), hits, nDPI app name?]
 *   usage [mac, ip, hostname, bytes down, bytes up]   since the last report
 *   vpn   [mac, kind, attempts]                       since the last report
 */
export function parseReport(b, now) {
  if (!b || typeof b !== "object") return null;
  const shift = Number.isFinite(b.now) ? now - b.now : 0, off = Math.abs(shift) > 5000 ? shift : 0;
  const log = [];
  for (const r of list(b.log, MAX_LOG)) {
    if (!Array.isArray(r)) continue;
    const [t, mac, ip, host, proto, rule, hits, ndpi] = r, h = String(host ?? "").toLowerCase().replace(/\.$/, "");
    if (!Number.isFinite(t) || !validMac(mac) || !HOSTCHARS.test(h) || !PROTO[proto] || (rule && !RULE.test(rule))) continue;
    const app = ndpi ? appFromNdpi(ndpi)?.id : "";
    log.push([Math.min(now, Math.max(now - DAY, Math.round(t + off))), mac, ip4(ip), h, proto, rule ? String(rule) : "", Math.max(1, int(hits, 1e6)), ...(app ? [app] : [])]);
  }
  log.sort((a, c) => a[0] - c[0]);
  const usage = list(b.usage, 256).filter((r) => Array.isArray(r) && validMac(r[0])).map(([mac, ip, host, down, up]) => [mac, ip4(ip), cleanText(host, 60), int(down, 1e13), int(up, 1e13)]);
  const vpn = list(b.vpn, 256).filter((r) => Array.isArray(r) && validMac(r[0]) && KINDS.has(r[1])).map(([mac, kind, n]) => [mac, kind, Math.max(1, int(n, 1e5))]);
  return { log, usage, vpn, batch: typeof b.batch === "string" && /^[\w-]{1,40}$/.test(b.batch) ? b.batch : "", policy: typeof b.policy === "string" ? b.policy : "" };
}

/** @returns {import("../public/assets/monitor/contracts.js").LogEntry} */
export function toEntry(row, index, r, nameOf) {
  const app = r[7] ? appById(r[7]) : appOf(r[3]);
  return { id: `${row}-${index}`, timestamp: r[0], userName: nameOf(r[1]), deviceIp: r[2], mac: r[1], domain: r[3], app: app?.id ?? null, category: app?.category ?? null, protocol: PROTO[r[4]], action: r[5] ? "blocked" : "allowed", ...(r[5] ? { ruleId: r[5] } : {}), hits: r[6] };
}
/** "123-4" -> { row, index }. Entries before it are older. */
export const parseCursor = (s) => { const m = /^(\d{1,15})-(\d{1,4})$/.exec(s ?? ""); return m ? { row: Number(m[1]), index: Number(m[2]) } : null; };

export const emptyDay = () => ({ req: 0, blk: 0, hours: Array.from({ length: 24 }, () => [0, 0]), dom: {}, app: {}, use: {}, vpn: {} });
const add = (o, k, n) => { if (Object.hasOwn(o, k)) o[k] += n; else if (k !== "__proto__") o[k] = n; };
const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
/** Adds one report to the totals of its day (one JSON row per day, so a report costs one write). */
export function addToDay(d, rep, now) {
  const vpn = [...rep.vpn];
  for (const r of rep.log) {
    // A refused QUIC packet is not a blocked site: the app opens the same server again over HTTPS, which is counted then.
    if (r[5] === "quic") continue;
    const n = r[6], blocked = r[5] ? 1 : 0, app = r[7] || appOf(r[3])?.id;
    d.req += n; if (blocked) d.blk += n; d.hours[Math.floor(((r[0] + TZ) % DAY) / 3600e3)][blocked] += n; add(d.dom, r[3], n); if (app) add(d.app, app, n);
    // A blocked VPN service counts as an attempt too; the other kinds come from the firewall in rep.vpn.
    if (r[5] === "vpnServices") vpn.push([r[1], "vpnServices", 1]);
  }
  if (Object.keys(d.dom).length > 600) d.dom = Object.fromEntries(top(d.dom, 400)); // rare names are forgotten, the top list stays right
  for (const [mac, ip, host, down, up] of rep.usage) { const u = d.use[mac] ?? [0, 0, "", "", 0]; d.use[mac] = [u[0] + down, u[1] + up, ip || u[2], host || u[3], now]; }
  for (const [mac, kind, n] of vpn) { const k = `${mac}|${kind}`, v = d.vpn[k] ?? [0, now, now]; d.vpn[k] = [v[0] + n, v[1], now]; }
  return d;
}

export const ONLINE_MS = 5 * 60e3;
/** Overview from today's and yesterday's totals. */
export function overview(today, yesterday, total, now) {
  const h = Math.floor((now + TZ) / 3600e3) % 24, base = Math.floor(now / 3600e3);
  const hours = Array.from({ length: 24 }, (_, i) => { const k = h - 23 + i, [allowed, blocked] = (k >= 0 ? today : yesterday).hours[(k + 24) % 24]; return { hour: base - 23 + i, allowed, blocked }; });
  const t = (o) => top(o, 8).map(([name, count]) => ({ name, count })), roots = {};
  // Summed per main domain; server addresses without a name and ad/analytics domains are left out.
  for (const [k, n] of Object.entries(today.dom)) if (!/^[\d.]+$|:/.test(k)) { const root = rootDomain(k); if (!BACKGROUND.has(root)) add(roots, root, n); }
  return { activeDevices: Object.values(today.use).filter((u) => now - u[4] < ONLINE_MS).length, totalDevices: total, requestsToday: today.req, blockedToday: today.blk, vpnAttemptsToday: Object.values(today.vpn).reduce((n, v) => n + v[0], 0), topDomains: t(roots), topApps: t(today.app), hours };
}

/**
 * What the router enforces. Rules carry MAC addresses (null = everybody), so no names leave the vault. A rule for a user without devices is left out.
 * `cidrs` is for apps that connect to fixed addresses without a site name (Telegram).
 */
export function buildPolicy(rules, protection, users) {
  const macsOf = (s) => (s.kind === "all" ? null : s.kind === "device" ? [s.id] : [...(users.find((u) => u.id === s.id)?.macs ?? [])].sort());
  const out = [];
  for (const r of rules) {
    const macs = r.enabled ? macsOf(r.scope) : [];
    if (macs && !macs.length) continue;
    const apps = r.type === "app" ? [appById(r.target)] : r.type === "category" ? APPS.filter((a) => a.category === r.target) : [];
    out.push({ id: r.id, all: r.type === "internet", macs, domains: ruleDomains(r), cidrs: apps.flatMap((a) => a?.cidrs ?? []), ...(r.schedule ?? {}) });
  }
  const on = (k) => protection.enabled && protection[k];
  return {
    rules: out, strict: protection.enabled && protection.mode === "strict", on: PROTECTION_KEYS.filter(on),
    vpnDomains: on("vpnServices") ? APPS.filter((a) => a.category === "vpn").flatMap((a) => a.domains) : [], dohDomains: on("doh") ? DOH_DOMAINS : [],
  };
}
