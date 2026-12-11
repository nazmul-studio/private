import test from "node:test";
import assert from "node:assert/strict";
import { proofNeeded, passkeyRequired } from "../src/passkeypolicy.js";
const form = { turnstile: "t", password: "p", secret: "s" };
test("optional passkey: proof is issued when a passkey exists and the visitor skipped it", () => {
  assert.equal(proofNeeded({ required: false, hasPasskey: true, body: form }), true);
});
test("no proof when a passkey is mandatory, or none is registered, or the body is not a sign-in form", () => {
  assert.equal(proofNeeded({ required: true, hasPasskey: true, body: form }), false);
  assert.equal(proofNeeded({ required: false, hasPasskey: false, body: form }), false);
  assert.equal(proofNeeded({ required: false, hasPasskey: true, body: {} }), false);
  assert.equal(proofNeeded({ required: false, hasPasskey: true, body: null }), false);
});
test("a proof from the optional passkey step is kept", () => {
  assert.equal(proofNeeded({ required: false, hasPasskey: true, body: { ...form, proof: "abc" } }), false);
  assert.equal(proofNeeded({ required: false, hasPasskey: true, body: { ...form, proof: "" } }), true);
});
test("PASSKEY_REQUIRED parsing: only 'true' makes it mandatory", () => {
  assert.equal(passkeyRequired(undefined), false); assert.equal(passkeyRequired("false"), false); assert.equal(passkeyRequired("1"), false); assert.equal(passkeyRequired("TRUE"), true);
});
