import test from "node:test"; import assert from "node:assert/strict";
import { deriveKek, randomSalt, encryptCard, decryptPreview, decryptSecret, makeVerifier, checkVerifier, seal, open, b64uDec, b64uEnc } from "../public/assets/cards/cardcrypto.js";
import { validBlob } from "../src/cardpolicy.js";
const id = "11111111-1111-4111-8111-111111111111", I = 1000;
const P = { nickname: "Main", last4: "1234" }, S = { cardNumber: "4111111111111111", expiryMonth: "08", expiryYear: "2031" };
test("round trip + format", async () => {
  const kek = await deriveKek("pw", randomSalt(), I), e = await encryptCard(kek, id, P, S);
  assert.deepEqual(await decryptPreview(kek, id, e.wrapped_dek, e.preview), P);
  assert.deepEqual(await decryptSecret(kek, id, e.wrapped_dek, e.secret), S);
  assert.ok(validBlob(e.preview, 8192) && validBlob(e.secret, 16384) && validBlob(e.wrapped_dek, 512));
  assert.equal(new TextDecoder().decode(b64uDec(e.secret).slice(0, 4)), "PVC1");
  assert.ok(!Buffer.from(b64uDec(e.secret)).toString("latin1").includes("4111"));
});
test("IVs never repeat and DEK rotates every save", async () => {
  const kek = await deriveKek("pw", randomSalt(), I), ivs = new Set(), deks = new Set();
  for (let i = 0; i < 1500; i++) { const e = await encryptCard(kek, id, P, S); for (const b of [e.preview, e.secret, e.wrapped_dek]) ivs.add(Buffer.from(b64uDec(b).slice(4, 16)).toString("hex")); deks.add(e.wrapped_dek); }
  assert.equal(ivs.size, 4500); assert.equal(deks.size, 1500);
});
test("tamper detection on every part", async () => {
  const kek = await deriveKek("pw", randomSalt(), I), e = await encryptCard(kek, id, P, S);
  const flip = (x) => { const b = b64uDec(x); b[b.length - 1] ^= 1; return b64uEnc(b); };
  await assert.rejects(() => decryptPreview(kek, id, e.wrapped_dek, flip(e.preview)));
  await assert.rejects(() => decryptSecret(kek, id, e.wrapped_dek, flip(e.secret)));
  await assert.rejects(() => decryptSecret(kek, id, flip(e.wrapped_dek), e.secret));
  const h = b64uDec(e.secret); h[5] ^= 1; await assert.rejects(() => decryptSecret(kek, id, e.wrapped_dek, b64uEnc(h)));
});
test("blob bound to card id and part (no row swapping)", async () => {
  const kek = await deriveKek("pw", randomSalt(), I), e = await encryptCard(kek, id, P, S);
  await assert.rejects(() => decryptSecret(kek, "22222222-2222-4222-8222-222222222222", e.wrapped_dek, e.secret));
  await assert.rejects(() => decryptSecret(kek, id, e.wrapped_dek, e.preview));
});
test("key separation: wrong passphrase / other salt cannot decrypt; verifier works", async () => {
  const salt = randomSalt(), kek = await deriveKek("pw", salt, I), e = await encryptCard(kek, id, P, S);
  const k2 = await deriveKek("pw2", salt, I), k3 = await deriveKek("pw", randomSalt(), I);
  await assert.rejects(() => decryptSecret(k2, id, e.wrapped_dek, e.secret));
  await assert.rejects(() => decryptSecret(k3, id, e.wrapped_dek, e.secret));
  const v = await makeVerifier(kek);
  assert.equal(await checkVerifier(kek, v), true); assert.equal(await checkVerifier(k2, v), false);
});
test("seal/open basic + bad format", async () => {
  const kek = await deriveKek("pw", randomSalt(), I), s = await seal(kek, new Uint8Array([1, 2, 3]), "a");
  assert.deepEqual([...(await open(kek, s, "a"))], [1, 2, 3]); await assert.rejects(() => open(kek, s, "b")); await assert.rejects(() => open(kek, "AAAA", "a"));
});
