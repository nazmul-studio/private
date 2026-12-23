// Pure domain helpers for the Router Monitor (no DOM, no network) so they can be unit-tested with node --test.
// extractDomains: picks valid domain names out of any pasted text (lists, URLs, wildcards, messy prose). With wild=true, "*.example.com" keeps its "*.".
// rootDomain: the registrable ("main") domain of a host name, e.g. cdn.example.co.uk -> example.co.uk.
export const MAX_BULK = 50;
const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const SPLIT = /[\s,;|]+/;
const LEAD = /^[\s"'`(\[{<*\u2022\u2013\u2014\u00b7-]+/;
const TRAIL = /[\s"'`)\]}>.,;:!?]+$/;

export function extractDomains(text, wild = false) {
  const domains = [], seen = new Set();
  let ignored = 0, duplicates = 0, truncated = false;
  for (let tok of String(text ?? "").split(SPLIT)) {
    const star = wild && /^[^a-z0-9]*\*\./i.test(tok) ? "*." : "";
    tok = tok.replace(LEAD, "").replace(TRAIL, "").replace(/^\.+/, "");
    if (!tok) continue;
    let host;
    try { host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(tok) ? tok : "http://" + tok).hostname; } catch { ignored++; continue; }
    host = host.replace(/\.$/, "").replace(/^www\./, "");
    const tld = host.slice(host.lastIndexOf(".") + 1);
    if (!DOMAIN.test(host) || tld.length < 2 || !/[a-z]/.test(tld)) { ignored++; continue; }
    host = star + host;
    if (seen.has(host)) { duplicates++; continue; }
    if (domains.length >= MAX_BULK) { truncated = true; break; }
    seen.add(host); domains.push(host);
  }
  return { domains, ignored, duplicates, truncated };
}

// Second-level labels that act like a public suffix under a country code (co.uk, com.bd, org.au ...). A small heuristic, not the full Public Suffix List.
const SLD = new Set(["co", "com", "net", "org", "gov", "edu", "ac", "or", "ne", "go", "mil"]);
export function rootDomain(host) {
  const h = String(host ?? "").toLowerCase().replace(/\.$/, "");
  if (!h || h.includes(":") || /^\d+(?:\.\d+){3}$/.test(h)) return h;
  const l = h.split(".");
  if (l.length <= 2) return h;
  const tld = l[l.length - 1], sld = l[l.length - 2];
  return (tld.length === 2 && SLD.has(sld) ? l.slice(-3) : l.slice(-2)).join(".");
}
