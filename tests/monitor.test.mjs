import test from "node:test"; import assert from "node:assert/strict";
import { APPS, appById, appFromNdpi, appOf, CATEGORIES } from "../public/assets/monitor/apps.js";
import { DEFAULT_PROTECTION, PROTECTION_KEYS } from "../public/assets/monitor/contracts.js";
import { createHttp } from "../public/assets/monitor/http.js";
import { createMock } from "../public/assets/monitor/mock.js";
import { PROVIDERS } from "../public/assets/monitor/provider.js";
import { buildUsers, cleanPattern, decide, inSchedule, isRandomMac, matchesFilter, matchPattern, ruleDomains, toCsv, validMac, validProtection, validRule } from "../public/assets/monitor/rules.js";

const MAC = "3c:06:30:11:20:01", bd = (s) => Date.parse(`2026-12-24T${s}:00+06:00`), rule = (x) => ({ id: "1", type: "domain", target: "example.com", scope: { kind: "all", id: null }, schedule: null, enabled: true, ...x });

test("domain patterns: cleaning, wildcards and lookalikes", () => {
  assert.equal(cleanPattern(" Example.COM. "), "example.com"); assert.equal(cleanPattern("*.example.com"), "*.example.com");
  for (const x of ["com", "*", "*.com", "1.2.3.4", "https://a.com", "a b.com", "<img>.com", "a..com", "", null, 5, "x".repeat(260) + ".com"]) assert.equal(cleanPattern(x), null, String(x));
  assert.ok(matchPattern("example.com", "example.com") && matchPattern("example.com", "a.b.EXAMPLE.com")); assert.ok(!matchPattern("example.com", "badexample.com") && !matchPattern("example.com", "example.com.evil.net"));
  assert.ok(matchPattern("*.example.com", "a.example.com") && !matchPattern("*.example.com", "example.com") && !matchPattern("*.example.com", "badexample.com"));
});
test("schedule uses Bangladesh time and can cross midnight", () => {
  const night = { from: "22:00", to: "06:00" }, day = { from: "09:00", to: "17:30" };
  assert.ok(inSchedule(null, 0)); for (const [t, on] of [["22:00", 1], ["23:59", 1], ["00:00", 1], ["05:59", 1], ["06:00", 0], ["12:00", 0], ["21:59", 0]]) assert.equal(inSchedule(night, bd(t)), !!on, t);
  for (const [t, on] of [["08:59", 0], ["09:00", 1], ["17:29", 1], ["17:30", 0]]) assert.equal(inSchedule(day, bd(t)), !!on, t);
});
test("validRule accepts good input and names the bad field", () => {
  assert.deepEqual(validRule({ type: "domain", target: "*.Example.com" }).v, { type: "domain", target: "*.example.com", scope: { kind: "all", id: null }, schedule: null, enabled: true });
  assert.ok(validRule({ type: "app", target: "tiktok", scope: { kind: "user", id: "c:12" }, schedule: { from: "22:00", to: "06:00" } }).v); assert.ok(validRule({ type: "category", target: "gaming", scope: { kind: "device", id: MAC } }).v);
  const bad = { type: [{ type: "x" }, {}, null], target: [{ type: "domain", target: "nope" }, { type: "app", target: "nope" }, { type: "app", target: "nordvpn" }, { type: "category", target: "vpn" }],
    scope: [{ type: "internet" }, { type: "domain", target: "a.com", scope: { kind: "device", id: "zz" } }, { type: "domain", target: "a.com", scope: { kind: "user", id: "1 OR 1=1" } }, { type: "domain", target: "a.com", scope: { kind: "all", id: "x" } }, { type: "domain", target: "a.com", scope: { kind: "group", id: "x" } }],
    schedule: [{ type: "domain", target: "a.com", schedule: { from: "25:00", to: "06:00" } }, { type: "domain", target: "a.com", schedule: { from: "06:00", to: "06:00" } }, { type: "domain", target: "a.com", schedule: { from: "06:00" } }], enabled: [{ type: "domain", target: "a.com", enabled: "yes" }] };
  for (const [field, list] of Object.entries(bad)) for (const b of list) assert.equal(validRule(b).bad, field, JSON.stringify(b));
});
test("MAC checks and the private MAC flag", () => {
  assert.ok(validMac(MAC)); for (const m of ["01:00:5e:00:00:01", "ff:ff:ff:ff:ff:ff", "00:00:00:00:00:00", "3C:06:30:11:20:01", "3c0630112001", null]) assert.ok(!validMac(m), String(m));
  assert.ok(isRandomMac("da:a1:19:11:20:05") && !isRandomMac(MAC));
});
test("protection settings: only known switches and real booleans", () => {
  assert.deepEqual(validProtection({ tor: false, evil: 1, mode: "strict" }).v, { tor: false, mode: "strict" });
  assert.equal(validProtection({ tor: "no" }).bad, "tor"); assert.equal(validProtection({ mode: "x" }).bad, "mode"); assert.equal(validProtection({}).bad, "body"); assert.equal(validProtection(null).bad, "body");
  assert.equal(DEFAULT_PROTECTION.enabled, false); for (const k of PROTECTION_KEYS) assert.equal(typeof DEFAULT_PROTECTION[k], "boolean", k);
});
test("app catalog: longest suffix wins, ids are unique, every domain is a valid pattern", () => {
  assert.equal(appOf("edge-chat.facebook.com").id, "messenger"); assert.equal(appOf("graph.facebook.com").id, "facebook"); assert.equal(appOf("rr1.googlevideo.com").id, "youtube"); assert.equal(appOf("notfacebook.com"), null); assert.equal(appOf("1.2.3.4"), null); assert.equal(appOf(null), null);
  assert.equal(appFromNdpi("netify.youtube").id, "youtube"); assert.equal(appFromNdpi("TikTok").id, "tiktok"); assert.equal(appFromNdpi("netify.disney-plus").id, "disney"); assert.equal(appFromNdpi("DNS"), null);
  assert.equal(new Set(APPS.map((a) => a.id)).size, APPS.length); const d = APPS.flatMap((a) => a.domains); assert.equal(new Set(d).size, d.length);
  for (const a of APPS) { assert.ok(CATEGORIES.some((c) => c.id === a.category)); for (const x of a.domains) assert.equal(cleanPattern(x), x); }
});
test("decide: scope, schedule, switched off, category and internet rules", () => {
  const c = { mac: MAC, userId: "c:1", domain: "v16.tiktokcdn.com" }, noon = bd("12:00");
  assert.equal(decide([rule({ type: "app", target: "tiktok" })], c, noon).id, "1"); assert.equal(decide([rule({ type: "app", target: "tiktok", enabled: false })], c, noon), null);
  assert.ok(decide([rule({ type: "category", target: "social", scope: { kind: "user", id: "c:1" } })], c, noon)); assert.equal(decide([rule({ type: "category", target: "social", scope: { kind: "user", id: "c:2" } })], c, noon), null);
  assert.equal(decide([rule({ type: "app", target: "tiktok", schedule: { from: "22:00", to: "06:00" } })], c, noon), null); assert.ok(decide([rule({ type: "internet", target: "", scope: { kind: "device", id: MAC } })], { ...c, domain: "anything.org" }, noon));
  assert.deepEqual(ruleDomains(rule({})), ["example.com"]); assert.deepEqual(ruleDomains(rule({ type: "internet" })), []);
});
test("log filters", () => {
  const e = { mac: MAC, app: "youtube", action: "blocked", domain: "www.YouTube.com", timestamp: 1000 };
  assert.ok(matchesFilter(e, {})); assert.ok(matchesFilter(e, { q: "youtube", app: "youtube", action: "blocked", mac: MAC, from: 1000, to: 1000 })); assert.ok(matchesFilter(e, { user: "c:1" }, [MAC]));
  for (const f of [{ q: "face" }, { app: "facebook" }, { action: "allowed" }, { mac: "aa" }, { from: 1001 }, { to: 999 }]) assert.ok(!matchesFilter(e, f), JSON.stringify(f)); assert.ok(!matchesFilter(e, { user: "c:1" }, [])); assert.ok(!matchesFilter(e, { user: "c:1" }));
});
test("CSV: quoting and no spreadsheet formulas", () => {
  const e = { timestamp: 0, userName: '=HYPERLINK("http://x")', deviceIp: "1.2.3.4", mac: MAC, domain: "a.com", app: "tiktok", category: "social", protocol: "HTTPS", action: "allowed" };
  const l = toCsv([e, { ...e, userName: "Rahim, Uddin", app: null, category: null }]).split("\r\n"); assert.equal(l.length, 4);
  assert.ok(l[1].includes(`"'=HYPERLINK(""http://x"")"`)); assert.ok(l[1].startsWith("1970-01-01T00:00:00.000Z,") && l[1].includes(",TikTok,Social,HTTPS,allowed,1")); assert.ok(l[2].includes('"Rahim, Uddin"') && l[2].includes(",a.com,,,HTTPS"));
});
test("buildUsers: typed names win over the customer list and join a customer of the same name", () => {
  const d = { customers: [{ id: 1, name: "Rahim" }, { id: 2, name: "Karim" }], devices: [{ mac: "a", customer_id: 1 }, { mac: "b", customer_id: 1 }, { mac: "c", customer_id: 9 }], names: [{ mac: "b", name: "karim" }, { mac: "d", name: "Guest" }] }, { users, byMac } = buildUsers(d);
  assert.deepEqual(users.map((u) => [u.id, u.macs.join()]), [["c:1", "a"], ["c:2", "b"], ["n:guest", "d"]]); assert.deepEqual(byMac.get("b"), { id: "c:2", name: "Karim", own: true }); assert.equal(byMac.get("c"), undefined);
});

const METHODS = ["streamLogs", "getLogs", "getDevices", "getRules", "addRule", "updateRule", "deleteRule", "getProtectionSettings", "updateProtectionSettings", "getVpnAttempts", "getAudit", "getOverview", "getStatus"];
test("both providers implement the whole contract", () => {
  assert.deepEqual(Object.keys(PROVIDERS).sort(), ["http", "mock"]);
  for (const make of Object.values(PROVIDERS)) { const { provider, directory } = make({ csrf: "x" }); for (const m of METHODS) assert.equal(typeof provider[m], "function", m); for (const m of ["resolveUser", "listUsers", "setUserName"]) assert.equal(typeof directory[m], "function", m); }
});
test("mock provider: rules change what the live stream shows", async () => {
  const { provider: p } = createMock({ pace: 1 }); await assert.rejects(p.addRule({ type: "domain", target: "nope" }), { error: "invalid", field: "target" });
  await p.updateProtectionSettings({ enabled: false }); for (const r of await p.getRules()) await p.deleteRule(r.id);
  const read = async (f, n) => { const ac = new AbortController(), out = []; for await (const e of p.streamLogs(f, ac.signal)) if (out.push(e) === n) ac.abort(); return out; };
  assert.ok((await read({ q: "youtube" }, 3)).every((e) => e.action === "allowed"));
  const r = await p.addRule({ type: "app", target: "youtube" }); await assert.rejects(p.addRule({ type: "app", target: "youtube" }), { error: "duplicate" });
  assert.ok((await read({ q: "youtube" }, 3)).every((e) => e.action === "blocked" && e.ruleId === r.id)); await p.updateRule(r.id, { enabled: false }); assert.ok((await read({ q: "youtube" }, 2)).every((e) => e.action === "allowed"));
  assert.deepEqual((await p.getAudit()).slice(0, 2).map((a) => a.action), ["rule_edit", "rule_add"]); await assert.rejects(p.deleteRule("999"), { error: "not_found" });
});
test("mock provider: pages do not overlap and filters hold; names can be edited", async () => {
  const { provider: p, directory: d } = createMock(), a = await p.getLogs({ action: "blocked" }, { limit: 20 }), b = await p.getLogs({ action: "blocked" }, { limit: 20, before: a.next });
  assert.equal(a.entries.length, 20); assert.equal(new Set([...a.entries, ...b.entries].map((e) => e.id)).size, 40); assert.ok([...a.entries, ...b.entries].every((e, i, l) => e.action === "blocked" && (!i || l[i - 1].timestamp >= e.timestamp)));
  const dev = (await p.getDevices()).find((x) => !x.userName); await d.setUserName(dev.mac, "Guest"); assert.equal(await d.resolveUser(dev.mac), "Guest"); assert.ok((await d.listUsers()).some((u) => u.name === "Guest" && u.macs.includes(dev.mac))); await d.setUserName(dev.mac, ""); assert.equal(await d.resolveUser(dev.mac), null);
  const o = await p.getOverview(); assert.equal(o.hours.length, 24); assert.ok(o.activeDevices <= o.totalDevices);
});
test("http provider: paths, CSRF header, errors, and polling when the event stream is refused", async (t) => {
  const calls = [], reply = (d, status = 200) => ({ ok: status < 400, status, json: async () => d }), old = { fetch: globalThis.fetch, ES: globalThis.EventSource };
  t.after(() => { globalThis.fetch = old.fetch; globalThis.EventSource = old.ES; });
  globalThis.fetch = async (u, o) => { calls.push([o.method, u, o.headers["X-CSRF"], o.body]); if (u.includes("/logs/tail")) return reply({ last: 7, entries: [{ id: "7-0", mac: MAC, domain: "a.com", timestamp: 5 }, { id: "7-1", mac: MAC, domain: "b.com", timestamp: 5 }] }); if (o.method === "POST") return reply({ error: "invalid", field: "target" }, 400); return reply({ rules: [], entries: [], next: null }); };
  globalThis.EventSource = class { static CLOSED = 2; constructor() { this.readyState = 2; setTimeout(() => this.onerror()); } close() {} };
  const { provider: p } = createHttp({ csrf: "tok" }); await p.getLogs({ q: "a b", user: "c:1", mac: undefined }, { before: "9-1", limit: 50 }); assert.deepEqual(calls[0].slice(0, 3), ["GET", "/api/monitor/logs?q=a+b&user=c%3A1&before=9-1&limit=50", "tok"]);
  await assert.rejects(p.addRule({ type: "domain" }), { error: "invalid", field: "target", status: 400 });
  const ac = new AbortController(); for await (const e of p.streamLogs({ q: "b.com" }, ac.signal)) { assert.equal(e.id, "7-1"); ac.abort(); } assert.ok(calls.some((c) => c[1].startsWith("/api/monitor/logs/tail")));
});
