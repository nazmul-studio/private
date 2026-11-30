// Pure NextDNS input rules (no I/O). Every value that reaches api.nextdns.io is validated here first.
export const SLOTS = { router_01: "R1", router_02: "R2" };
const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
// Denylist/Allowlist ids: lowercase ASCII domain or a bare TLD, no leading dot or wildcard, Punycode for IDN (per the official docs).
export const validDomain = (s) => typeof s === "string" && DOMAIN.test(s);
export const validId = (s) => typeof s === "string" && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(s);
export const validRewriteId = (s) => typeof s === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(s);
const V4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
export function validIp(s) {
  if (typeof s !== "string") return false;
  if (V4.test(s)) return true;
  if (!s.includes(":") || s.includes(":::") || !/^[0-9a-fA-F:.]{2,45}$/.test(s) || (s.match(/::/g) || []).length > 1) return false;
  const groups = (side) => { if (side === "") return 0; const g = side.split(":"); let n = 0; for (let i = 0; i < g.length; i++) { if (/^[0-9a-fA-F]{1,4}$/.test(g[i])) n += 1; else if (i === g.length - 1 && V4.test(g[i])) n += 2; else return -1; } return n; };
  const [l, r] = s.includes("::") ? s.split("::") : [s, null];
  const a = groups(l), b = r === null ? 0 : groups(r);
  if (a < 0 || b < 0) return false;
  return r === null ? a === 8 : a + b <= 7;
}
export const ANALYTICS = new Set(["status", "domains", "reasons", "ips", "devices", "protocols", "queryTypes", "ipVersions", "dnssec", "encryption", "destinations"]);
export const SECURITY_KEYS = ["threatIntelligenceFeeds", "aiThreatDetection", "googleSafeBrowsing", "cryptojacking", "dnsRebinding", "nrd", "ddns", "parking", "highRiskTlds"];
const DATE = /^(?:-?\d{1,4}[smhdwMy]|now|\d{4}-\d{2}-\d{2}(?:T[\d:.]{3,12}Z)?|\d{9,13})$/;
const TOKEN = /^[\w-]{1,64}$/;
const int = (min, max) => (v) => /^\d{1,5}$/.test(v) && +v >= min && +v <= max;
const oneOf = (...o) => (v) => o.includes(v);
const RULES = {
  analytics: { from: (v) => DATE.test(v), to: (v) => DATE.test(v), limit: int(1, 500), cursor: (v) => TOKEN.test(v), device: (v) => TOKEN.test(v), status: oneOf("default", "blocked", "allowed"), root: oneOf("0", "1", "true", "false"), reason: (v) => /^[\w:.-]{1,80}$/.test(v), type: oneOf("countries", "gafam"), interval: (v) => /^\d{1,7}[smhd]?$/.test(v), alignment: oneOf("start", "end", "clock"), timezone: (v) => /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(v), partials: oneOf("none", "start", "end", "all") },
  logs: { from: (v) => DATE.test(v), to: (v) => DATE.test(v), sort: oneOf("asc", "desc"), limit: int(10, 1000), cursor: (v) => TOKEN.test(v), device: (v) => TOKEN.test(v), status: oneOf("default", "error", "blocked", "allowed"), search: (v) => v.length > 0 && v.length <= 100 && !/[\u0000-\u001f\u007f]/.test(v), raw: oneOf("0", "1", "true", "false") },
  stream: { device: (v) => TOKEN.test(v), status: oneOf("default", "error", "blocked", "allowed"), search: (v) => v.length > 0 && v.length <= 100 && !/[\u0000-\u001f\u007f]/.test(v), raw: oneOf("0", "1", "true", "false"), id: (v) => TOKEN.test(v) },
};
// Only listed parameters are forwarded; anything unknown is dropped, anything malformed rejects the request.
export function pickQuery(kind, sp) {
  const rules = RULES[kind], qs = new URLSearchParams();
  for (const [k, v] of sp) { if (!rules[k]) continue; if (!rules[k](v)) return { qs, bad: k }; qs.set(k, v); }
  return { qs, bad: null };
}
export function bools(o, keys) {
  if (!o || typeof o !== "object") return null;
  const out = {};
  for (const k of keys) if (o[k] !== undefined) { if (typeof o[k] !== "boolean") return null; out[k] = o[k]; }
  return Object.keys(out).length ? out : null;
}
