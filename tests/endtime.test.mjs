import test from "node:test";
import assert from "node:assert/strict";
import { shiftEnd, validEnd } from "../src/endtime.js";
import { customerStatus } from "../src/netpolicy.js";
const now = Date.parse("2026-12-11T12:00:00+06:00"), D = 86400e3;
test("adding time counts from the current end, or from now when it has passed", () => {
  assert.equal(shiftEnd(now + D, now, 60), now + D + 3600e3);
  assert.equal(shiftEnd(now - 5 * D, now, 1440), now + D);
  assert.equal(shiftEnd(null, now, 60), now + 3600e3);
});
test("reducing time counts from the current end and may reach the past", () => {
  assert.equal(shiftEnd(now + 2 * D, now, -1440), now + D);
  assert.equal(shiftEnd(now + 3600e3, now, -120), now - 3600e3);
});
test("out of range is refused", () => { assert.equal(shiftEnd(now, now, 1e12), null); assert.equal(validEnd(1000), false); assert.equal(validEnd(now), true); });
test("an end earlier than the paid month turns the net off at that moment", () => {
  const c = { fee: 500, paid_through: "2026-12", enabled: 1, manual_block: 0 };
  const end = shiftEnd(customerStatus(c, now, 10).off_at, now, -(20 * 1440)); // Jan 10 minus 20 days
  const on = customerStatus({ ...c, extend_until: -end }, end - 1000, 10), off = customerStatus({ ...c, extend_until: -end }, end, 10);
  assert.equal(on.status, "active"); assert.equal(off.status, "expired"); assert.equal(off.blocked, true);
});
