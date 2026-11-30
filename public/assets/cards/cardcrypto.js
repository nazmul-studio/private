// Card Vault crypto (browser + Node). AES-256-GCM, envelope encryption, versioned "PVC1" payloads.
// Independent of file E2EE: separate random salt + HKDF domain label; never touches the file key.
export const ITER = 600000;
const MAGIC = [0x50, 0x56, 0x43, 0x31];
const te = new TextEncoder(), td = new TextDecoder();
export const b64uEnc = (u) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
export const b64uDec = (s) => { let t = s.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); };
export const randomSalt = () => b64uEnc(crypto.getRandomValues(new Uint8Array(16)));
export async function deriveKek(pass, saltB64u, iter = ITER) {
  const base = await crypto.subtle.importKey("raw", te.encode(String(pass).normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: b64uDec(saltB64u), iterations: iter }, base, 256);
  const hk = await crypto.subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: te.encode("private-vault/card-vault/v1"), info: te.encode("card-kek") }, hk, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function seal(key, bytes, aad) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode(aad) }, key, bytes));
  const out = new Uint8Array(4 + 12 + ct.length);
  out.set(MAGIC, 0); out.set(iv, 4); out.set(ct, 16);
  return b64uEnc(out);
}
export async function open(key, blob, aad) {
  const b = b64uDec(blob);
  if (b.length < 32 || MAGIC.some((v, i) => b[i] !== v)) throw new Error("bad_format");
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(4, 16), additionalData: te.encode(aad) }, key, b.slice(16)));
}
const dekKey = (raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
export const makeVerifier = (kek) => seal(kek, te.encode("pv-card-verify-v1"), "PVC1|verify|0");
export async function checkVerifier(kek, blob) { try { return td.decode(await open(kek, blob, "PVC1|verify|0")) === "pv-card-verify-v1"; } catch { return false; } }
// A fresh random DEK is generated on EVERY save, so a (key, IV) pair is never reused.
export async function encryptCard(kek, id, preview, secret) {
  const raw = crypto.getRandomValues(new Uint8Array(32)), key = await dekKey(raw);
  const out = {
    wrapped_dek: await seal(kek, raw, `PVC1|dek|${id}`),
    preview: await seal(key, te.encode(JSON.stringify(preview)), `PVC1|preview|${id}`),
    secret: await seal(key, te.encode(JSON.stringify(secret)), `PVC1|secret|${id}`),
  };
  raw.fill(0);
  return out;
}
const unwrap = async (kek, wrapped, id) => dekKey(await open(kek, wrapped, `PVC1|dek|${id}`));
export async function decryptPreview(kek, id, wrapped, blob) { return JSON.parse(td.decode(await open(await unwrap(kek, wrapped, id), blob, `PVC1|preview|${id}`))); }
export async function decryptSecret(kek, id, wrapped, blob) { return JSON.parse(td.decode(await open(await unwrap(kek, wrapped, id), blob, `PVC1|secret|${id}`))); }
