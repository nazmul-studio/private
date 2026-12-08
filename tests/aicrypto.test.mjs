import test from "node:test";
import assert from "node:assert/strict";
import { importKey, encryptText, decryptText } from "../src/aicrypto.js";
import { KEY, KEY2 } from "./aihelpers.mjs";

test("round trip, fresh IV every time, versioned format", async () => {
  const k = await importKey(KEY), a = await encryptText(k, "hello \u09AC\u09BE\u0982\u09B2\u09BE", "aad"), b = await encryptText(k, "hello \u09AC\u09BE\u0982\u09B2\u09BE", "aad");
  assert.match(a, /^v1\.[\w-]+\.[\w-]+$/); assert.notEqual(a, b);
  assert.equal(await decryptText(k, a, "aad"), "hello \u09AC\u09BE\u0982\u09B2\u09BE");
});
test("wrong key, wrong AAD (blob moved to another record) and tampering all fail", async () => {
  const k = await importKey(KEY), k2 = await importKey(KEY2), blob = await encryptText(k, "secret", "m|owner|c1|m1|user");
  await assert.rejects(decryptText(k2, blob, "m|owner|c1|m1|user"));
  await assert.rejects(decryptText(k, blob, "m|owner|c1|m2|user"));
  const [v, iv, ct] = blob.split("."), flipped = ct.slice(0, -2) + (ct.endsWith("AA") ? "BB" : "AA");
  await assert.rejects(decryptText(k, [v, iv, flipped].join("."), "m|owner|c1|m1|user"));
  await assert.rejects(decryptText(k, "garbage", "x"));
});
test("a key that is not exactly 32 bytes is rejected", async () => {
  await assert.rejects(importKey("c2hvcnQ="));
  await assert.rejects(importKey(""));
});
