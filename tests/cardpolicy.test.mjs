import test from "node:test"; import assert from "node:assert/strict";
import { validBlob, validId, validSalt, blockedState, failState, recoveryState, RECOVERY_WAIT, RECOVERY_WINDOW, COOLDOWN, GRANT_USES } from "../src/cardpolicy.js";
test("blob validation rejects junk", () => {
  assert.equal(validBlob("", 100), false); assert.equal(validBlob("not base64!", 100), false); assert.equal(validBlob(Buffer.from("XXXX" + "a".repeat(40)).toString("base64url"), 100), false);
  assert.equal(validBlob(Buffer.concat([Buffer.from("PVC1"), Buffer.alloc(40)]).toString("base64url"), 1000), true);
  assert.equal(validBlob(Buffer.concat([Buffer.from("PVC1"), Buffer.alloc(40)]).toString("base64url"), 20), false);
});
test("id/salt validation", () => { assert.ok(validId("11111111-1111-4111-8111-111111111111")); assert.ok(!validId("1' OR 1=1")); assert.ok(!validSalt("x")); assert.ok(validSalt("A".repeat(22))); });
test("failed attempts: cooldown at 5, locked at 10", () => {
  let s = { fails: 0, lockedUntil: 0, locked: false }; const t = 1e6;
  for (let i = 0; i < 4; i++) s = failState(s, t); assert.equal(blockedState(s, t), null);
  s = failState(s, t); assert.equal(blockedState(s, t), "cooldown"); assert.equal(blockedState(s, t + COOLDOWN + 1), null);
  for (let i = 0; i < 5; i++) s = failState(s, t); assert.equal(blockedState(s, t + 1e12), "locked");
});
test("recovery is server-timed: no early completion, expires", () => {
  const r = { status: "waiting", ready_at: 1000 + RECOVERY_WAIT };
  assert.equal(recoveryState(r, 1000), "waiting"); assert.equal(recoveryState(r, r.ready_at - 1), "waiting");
  assert.equal(recoveryState(r, r.ready_at), "ready"); assert.equal(recoveryState(r, r.ready_at + RECOVERY_WINDOW + 1), "expired");
  assert.equal(recoveryState({ status: "cancelled", ready_at: 0 }, 5), "cancelled"); assert.equal(recoveryState(null, 5), "none");
});
test("grants are single-use", () => { for (const k of ["reveal", "modify", "delete"]) assert.equal(GRANT_USES[k], 1); });
