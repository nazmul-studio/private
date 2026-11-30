import test from "node:test"; import assert from "node:assert/strict";
import { validDomain, validId, validRewriteId, validIp, pickQuery, bools, ANALYTICS, SECURITY_KEYS } from "../src/dnspolicy.js";
test("domains: only lowercase ASCII, TLD ok, no wildcard/dot/path/injection", () => {
  for (const ok of ["example.com", "zip", "a-b.example.co.uk", "xn--bcher-kva.example"]) assert.ok(validDomain(ok), ok);
  for (const bad of ["", "*.example.com", ".example.com", "Example.com", "a..b", "-a.com", "a-.com", "a.com/", "a.com/../x", "a.com?x=1", "a b.com", "a.com\n", "x".repeat(64) + ".com", "a".repeat(254), "http://a.com", "../etc", 5, null, "a.com#x", "a.com;DROP"]) assert.ok(!validDomain(bad), String(bad));
});
test("ids and rewrite ids", () => { assert.ok(validId("nextdns-recommended") && validId("social-networks") && !validId("../x") && !validId("A") && !validId("")); assert.ok(validRewriteId("abc_12-X") && !validRewriteId("a/b") && !validRewriteId("a?b")); });
test("ips", () => { for (const ok of ["1.2.3.4", "255.255.255.255", "::1", "2001:db8::1", "fe80::1:2"]) assert.ok(validIp(ok), ok); for (const bad of ["256.1.1.1", "1.2.3", "1.2.3.4.5", "abc", "1::2::3", ":::", "1.2.3.4/24", "01.2.3.4", "2001:db8:::1", 7]) assert.ok(!validIp(bad), String(bad)); });
test("query allowlist: unknown dropped, malformed rejected", () => {
  let r = pickQuery("analytics", new URLSearchParams("from=-24h&limit=20&evil=1&status=blocked")); assert.equal(r.bad, null); assert.equal(r.qs.toString(), "from=-24h&limit=20&status=blocked");
  for (const q of ["limit=9999", "limit=0", "status=x", "from=javascript:1", "device=a/b", "from=-24h%0d%0aX:1", "timezone=../../x"]) assert.ok(pickQuery("analytics", new URLSearchParams(q)).bad, q);
  assert.ok(pickQuery("logs", new URLSearchParams("limit=5")).bad); assert.equal(pickQuery("logs", new URLSearchParams("limit=50&sort=asc&raw=1")).bad, null); assert.ok(pickQuery("logs", new URLSearchParams("search=a%0Ab")).bad);
  assert.equal(pickQuery("stream", new URLSearchParams("limit=5&status=blocked")).qs.toString(), "status=blocked");
});
test("bools whitelist", () => { assert.deepEqual(bools({ nrd: true, junk: 1 }, SECURITY_KEYS), { nrd: true }); assert.equal(bools({ nrd: "true" }, SECURITY_KEYS), null); assert.equal(bools({}, SECURITY_KEYS), null); assert.equal(bools(null, SECURITY_KEYS), null); });
test("analytics names match the official docs", () => { for (const n of ["status", "domains", "reasons", "ips", "devices", "protocols", "queryTypes", "ipVersions", "dnssec", "encryption", "destinations"]) assert.ok(ANALYTICS.has(n)); assert.ok(!ANALYTICS.has("../logs")); });
