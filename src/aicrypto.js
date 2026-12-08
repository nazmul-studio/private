// Application-layer encryption for Private AI data at rest (conversation titles, messages, settings).
//
// Honest description: this is server-side encryption. The AES-256-GCM key is a Worker secret (PRIVATE_AI_KEY). D1 only ever holds
// ciphertext, but the Worker must decrypt to talk to the model and to the browser, so anyone who controls the Worker or the secret can
// read the data. It is NOT end-to-end encryption (unlike the Card Vault, whose key never leaves the browser).
//
// Format: "v1.<iv>.<ciphertext+tag>" with base64url parts. The IV is 12 random bytes per value. The additional authenticated data (AAD)
// binds each blob to its owner, record and field, so a blob copied to another row or field fails to decrypt.
const te = new TextEncoder(), td = new TextDecoder();
const b64u = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = (s) => { const t = String(s).replace(/-/g, "+").replace(/_/g, "/"), pad = t + "=".repeat((4 - (t.length % 4)) % 4), bin = atob(pad), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };

/** Imports a base64 / base64url encoded 32-byte key. Throws if the secret is not exactly 32 bytes. */
export async function importKey(secret) {
  const raw = unb64u(String(secret).trim());
  if (raw.length !== 32) throw new Error("PRIVATE_AI_KEY must be 32 random bytes, base64 encoded");
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptText(key, plain, aad) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode(aad) }, key, te.encode(plain)));
  return `v1.${b64u(iv)}.${b64u(ct)}`;
}

export async function decryptText(key, blob, aad) {
  const [v, iv, ct] = String(blob).split(".");
  if (v !== "v1" || !iv || !ct) throw new Error("bad_blob");
  return td.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv), additionalData: te.encode(aad) }, key, unb64u(ct)));
}
