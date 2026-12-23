import test from "node:test"; import assert from "node:assert/strict";
import { DEFAULT_PROTECTION } from "../public/assets/monitor/contracts.js";
import { addToDay, buildPolicy, dayOf, dayStart, emptyDay, envInt, MAX_LOG, overview, parseCursor, parseReport, toEntry } from "../src/monitorpolicy.js";
const MAC = "3c:06:30:11:20:01", M2 = "a4:83:e7:11:20:02", now = Date.parse("2026-12-24T15:30:00+06:00"), row = (x = {}) => Object.values({ t: now - 5000, mac: MAC, ip: "192.168.1.5", host: "www.youtube.com", p: "s", r: "", n: 2, ...x });

test("parseReport keeps good rows and drops broken or hostile ones", () => {
  const r = parseReport({ now, batch: "ab12-7", policy: "x", log: [row(), row({ host: "<img src=x>" }), row({ mac: "nope" }), row({ p: "z" }), row({ r: "1;drop" }), row({ t: "x" }), "junk", null, row({ host: "Tiktok.COM.", r: "3", ip: "999.1.1.1", n: -4 })], usage: [[MAC, "192.168.1.5", "Rahim\u0000-iPhone", 1000.4, -5], ["x"], 4], vpn: [[MAC, "wireguard", 3], [MAC, "quic", 1], [MAC, "nope", 1]] }, now);
  assert.deepEqual(r.log, [[now - 5000, MAC, "192.168.1.5", "www.youtube.com", "s", "", 2], [now - 5000, MAC, "", "tiktok.com", "s", "3", 1]]); assert.deepEqual(r.usage, [[MAC, "192.168.1.5", "Rahim -iPhone", 1000, 0]]); assert.deepEqual(r.vpn, [[MAC, "wireguard", 3]]); assert.equal(r.batch, "ab12-7");
  assert.equal(parseReport(null, now), null); assert.deepEqual(parseReport({}, now), { log: [], usage: [], vpn: [], batch: "", policy: "" }); assert.equal(parseReport({ batch: "a b", log: Array(MAX_LOG + 50).fill(row()) }, now).log.length, MAX_LOG); assert.equal(parseReport({ batch: "a b" }, now).batch, "");
});
test("a router with a wrong clock gets the vault's time, future times are capped", () => {
  assert.equal(parseReport({ now: 60e3, log: [row({ t: 50e3 })] }, now).log[0][0], now - 10e3); assert.equal(parseReport({ now, log: [row({ t: now + 9e9 })] }, now).log[0][0], now); assert.equal(parseReport({ now: now - 900, log: [row()] }, now).log[0][0], now - 5000);
});
test("nDPI names from netifyd are mapped to the app list", () => { const r = parseReport({ now, log: [row({ host: "1.2.3.4", app: "netify.whatsapp" }), row({ app: "netify.unknown-thing" })] }, now); assert.equal(r.log[0][7], "whatsapp"); assert.equal(r.log[1].length, 7); assert.equal(toEntry(1, 0, r.log[0], () => null).category, "messaging"); });
test("toEntry and cursors", () => {
  const e = toEntry(12, 3, [now, MAC, "192.168.1.5", "v.tiktokcdn.com", "s", "7", 4], (m) => (m === MAC ? "Rahim" : null)); assert.deepEqual(e, { id: "12-3", timestamp: now, userName: "Rahim", deviceIp: "192.168.1.5", mac: MAC, domain: "v.tiktokcdn.com", app: "tiktok", category: "social", protocol: "HTTPS", action: "blocked", ruleId: "7", hits: 4 });
  assert.equal(toEntry(1, 0, [now, MAC, "", "a.com", "q", "", 1], () => null).action, "allowed"); assert.deepEqual(parseCursor("12-3"), { row: 12, index: 3 }); for (const x of [null, "", "12", "a-1", "1-1;"]) assert.equal(parseCursor(x), null);
});
test("days start at midnight in Bangladesh", () => { const d = dayOf(now); assert.equal(new Date(dayStart(d)).toISOString(), "2026-12-23T18:00:00.000Z"); assert.equal(dayOf(dayStart(d)), d); assert.equal(dayOf(dayStart(d) - 1), d - 1); });
test("day totals and overview", () => {
  const rep = parseReport({ now, log: [row(), row({ r: "3" }), row({ host: "api.nordvpn.com", r: "vpnServices", n: 1 })], usage: [[MAC, "192.168.1.5", "phone", 100, 50]], vpn: [[MAC, "wireguard", 2]] }, now), d = emptyDay(); addToDay(d, rep, now); addToDay(d, rep, now); assert.equal(rep.vpn.length, 1);
  const o = overview(d, emptyDay(), 9, now); assert.equal(o.requestsToday, 10); assert.equal(o.blockedToday, 6); assert.equal(o.vpnAttemptsToday, 6); assert.equal(o.activeDevices, 1); assert.deepEqual(o.topDomains[0], { name: "www.youtube.com", count: 8 }); assert.deepEqual(o.hours[23], { hour: Math.floor(now / 3600e3), allowed: 4, blocked: 6 }); assert.deepEqual(d.use[MAC], [200, 100, "192.168.1.5", "phone", now]);
  assert.equal(overview(d, emptyDay(), 9, now + 6 * 60e3).activeDevices, 0); const y = emptyDay(); y.hours[16][0] = 5; assert.equal(overview(emptyDay(), y, 0, now).hours[0].allowed, 5);
  const big = emptyDay(); addToDay(big, { log: Array.from({ length: 700 }, (_, i) => [now, MAC, "", `d${i}.com`, "s", "", i + 1]), usage: [], vpn: [] }, now); assert.equal(Object.keys(big.dom).length, 400); assert.equal(big.dom["d699.com"], 700); addToDay(big, { log: [[now, MAC, "", "__proto__", "s", "", 1]], usage: [], vpn: [] }, now); assert.equal({}.polluted, undefined);
});
test("policy: MACs instead of names, disabled rules left out, protection only when it is on", () => {
  const R = (x) => ({ id: "1", type: "domain", target: "a.com", scope: { kind: "all", id: null }, schedule: null, enabled: true, ...x }), users = [{ id: "c:1", name: "Rahim", macs: [M2, MAC] }, { id: "c:2", name: "Empty", macs: [] }];
  const p = buildPolicy([R({}), R({ id: "2", enabled: false }), R({ id: "3", type: "app", target: "telegram", scope: { kind: "user", id: "c:1" }, schedule: { from: "22:00", to: "06:00" } }), R({ id: "4", scope: { kind: "user", id: "c:2" } }), R({ id: "5", scope: { kind: "user", id: "c:404" } }), R({ id: "6", type: "internet", target: "", scope: { kind: "device", id: MAC } })], DEFAULT_PROTECTION, users);
  assert.deepEqual(p.rules.map((r) => r.id), ["1", "3", "6"]); assert.deepEqual(p.rules[1].macs, [MAC, M2]); assert.equal(p.rules[1].from, "22:00"); assert.ok(p.rules[1].cidrs.includes("149.154.160.0/20") && p.rules[1].domains.includes("t.me")); assert.ok(p.rules[2].all && !p.rules[2].domains.length); assert.ok(!JSON.stringify(p).includes("Rahim"));
  assert.deepEqual([p.on, p.strict, p.vpnDomains, p.dohDomains], [[], false, [], []]); const s = buildPolicy([], { ...DEFAULT_PROTECTION, enabled: true, mode: "strict", tor: false }, []); assert.ok(s.strict && s.on.includes("wireguard") && !s.on.includes("tor") && s.vpnDomains.includes("nordvpn.com") && s.dohDomains.includes("dns.google"));
});
test("envInt", () => { assert.equal(envInt(undefined, 30, 1, 365), 30); assert.equal(envInt("", 30, 1, 365), 30); assert.equal(envInt("7", 30, 1, 365), 7); assert.equal(envInt("0", 30, 1, 365), 1); assert.equal(envInt("abc", 30, 1, 365), 30); });
