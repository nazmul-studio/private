import test from "node:test"; import assert from "node:assert/strict";
import { dhakaNow, addMonths, monthDiff, requiredMonth, customerStatus, normMac, parseLeases, validCustomer, validYm, escHtml, paidOffAt, extendBy, bnDateTime } from "../src/netpolicy.js";
const at = (iso) => Date.parse(iso);
test("Dhaka month and day (UTC+6)", () => { assert.deepEqual(dhakaNow(at("2026-12-31T18:30:00Z")), { ym: "2027-01", day: 1 }); assert.deepEqual(dhakaNow(at("2026-12-09T02:00:00Z")), { ym: "2026-12", day: 9 }); });
test("month math", () => { assert.equal(addMonths("2026-12", 1), "2027-01"); assert.equal(addMonths("2026-01", -1), "2025-12"); assert.equal(addMonths("2026-05", 12), "2027-05"); assert.equal(monthDiff("2027-01", "2026-11"), 2); });
test("required month flips on the due day", () => { assert.equal(requiredMonth(at("2026-12-09T17:00:00Z"), 10), "2026-11"); assert.equal(requiredMonth(at("2026-12-09T18:00:00Z"), 10), "2026-12"); });
test("status", () => {
  const ms = at("2026-12-15T06:00:00Z"), c = { enabled: 1, manual_block: 0, paid_through: "2026-12" };
  assert.deepEqual(customerStatus({ ...c, fee: 500 }, ms, 10), { status: "active", blocked: false, behind: 0, required: "2026-12", off_at: at("2027-01-09T18:00:00Z"), extended: false });
  assert.equal(customerStatus({ ...c, paid_through: "2026-10" }, ms, 10).behind, 2);
  assert.equal(customerStatus({ ...c, paid_through: "2026-11" }, ms, 10).status, "expired");
  assert.equal(customerStatus({ ...c, paid_through: "2026-11" }, at("2026-12-05T06:00:00Z"), 10).status, "active");
  assert.equal(customerStatus({ ...c, manual_block: 1 }, ms, 10).status, "blocked");
  assert.equal(customerStatus({ ...c, enabled: 0 }, ms, 10).blocked, true);
});
test("mac normalisation", () => {
  for (const [i, o] of [["AA:BB:CC:DD:EE:F0", "aa:bb:cc:dd:ee:f0"], ["aa-bb-cc-dd-ee-f0", "aa:bb:cc:dd:ee:f0"], ["aabb.ccdd.eef0", "aa:bb:cc:dd:ee:f0"], ["AABBCCDDEEF0", "aa:bb:cc:dd:ee:f0"]]) assert.equal(normMac(i), o);
  for (const b of ["", "aa:bb:cc:dd:ee", "gg:bb:cc:dd:ee:ff", "00:00:00:00:00:00", "ff:ff:ff:ff:ff:ff", "01:00:5e:00:00:01", "aa:bb:cc:dd:ee:ff;rm", null, 5]) assert.equal(normMac(b), null, String(b));
});
test("lease parsing drops junk", () => {
  const r = parseLeases("1700000000 AA:BB:CC:DD:EE:F0 192.168.1.20 Redmi-Note * \n bad line\n1700000000 aa:bb:cc:dd:ee:f2 192.168.1.21 * 01:aa\n1 zz 1.2.3.4 x\n1 aa:bb:cc:dd:ee:f4 192.168.1.22 <script>");
  assert.deepEqual(r, [{ mac: "aa:bb:cc:dd:ee:f0", ip: "192.168.1.20", host: "Redmi-Note" }, { mac: "aa:bb:cc:dd:ee:f2", ip: "192.168.1.21", host: "" }, { mac: "aa:bb:cc:dd:ee:f4", ip: "192.168.1.22", host: "script" }]);
});
test("customer validation", () => {
  const ok = validCustomer({ name: " Rahim ", phone: "01711-000000", fee: 500, paid_through: "2026-12", devices: [{ mac: "AA:BB:CC:DD:EE:F0", label: "phone" }] });
  assert.equal(ok.v.name, "Rahim"); assert.equal(ok.v.devices[0].mac, "aa:bb:cc:dd:ee:f0"); assert.equal(ok.v.enabled, 1);
  assert.equal(validCustomer({ name: "", paid_through: "2026-12" }).bad, "name");
  assert.equal(validCustomer({ name: "a", paid_through: "2026-13" }).bad, "paid_through");
  assert.equal(validCustomer({ name: "a", paid_through: "2026-12", fee: -1 }).bad, "fee");
  assert.equal(validCustomer({ name: "a", paid_through: "2026-12", devices: [{ mac: "aa:bb:cc:dd:ee:f0" }, { mac: "AA-BB-CC-DD-EE-F0" }] }).bad, "mac");
  assert.ok(validYm("2026-01") && !validYm("26-01") && !validYm("2026-1"));
  assert.equal(escHtml(`<a href="x">'&`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
});
test("fee 0 is a free connection that never expires", () => {
  const ms = Date.parse("2026-12-15T06:00:00Z");
  assert.equal(customerStatus({ enabled: 1, manual_block: 0, fee: 0, paid_through: "2025-01" }, ms, 10).status, "active");
  assert.equal(customerStatus({ enabled: 1, manual_block: 1, fee: 0, paid_through: "2025-01" }, ms, 10).status, "blocked");
  assert.equal(customerStatus({ enabled: 1, manual_block: 0, fee: 500, paid_through: "2025-01" }, ms, 10).status, "expired");
});
test("off time matches the moment the status flips", () => {
  const c = { enabled: 1, manual_block: 0, fee: 500, paid_through: "2026-12" }, off = paidOffAt("2026-12", 10);
  assert.equal(off, at("2027-01-09T18:00:00Z")); // 10 Jan 00:00 Dhaka
  assert.equal(customerStatus(c, off - 1, 10).status, "active");
  assert.equal(customerStatus(c, off, 10).status, "expired");
  assert.equal(customerStatus({ ...c, fee: 0 }, off, 10).off_at, null);
});
test("extra time keeps an unpaid customer on until it ends", () => {
  const ms = at("2027-01-12T06:00:00Z"), c = { enabled: 1, manual_block: 0, fee: 500, paid_through: "2026-12" };
  const until = extendBy(c, ms, 10, 3); assert.equal(until, ms + 3 * 86400e3); // already off: counted from now
  const s = customerStatus({ ...c, extend_until: until }, ms, 10);
  assert.equal(s.status, "active"); assert.equal(s.extended, true); assert.equal(s.off_at, until); assert.equal(s.behind, 1);
  assert.equal(customerStatus({ ...c, extend_until: until }, until, 10).status, "expired");
  assert.equal(customerStatus({ ...c, extend_until: until, manual_block: 1 }, ms, 10).status, "blocked");
  // still on: counted from the current off time
  assert.equal(extendBy(c, at("2027-01-05T06:00:00Z"), 10, 2), paidOffAt("2026-12", 10) + 2 * 86400e3);
});
test("Bangla date text", () => {
  assert.equal(bnDateTime(paidOffAt("2026-12", 10) - 60e3), "৯ জানুয়ারি ২০২৭, রাত ১১:৫৯");
  assert.equal(bnDateTime(at("2027-01-12T09:05:00Z")), "১২ জানুয়ারি ২০২৭, বিকাল ৩:০৫");
});
