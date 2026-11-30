// Pure Card Vault rules (no I/O) so they can be unit-tested with node --test.
export const UNLOCK_TTL = 10 * 60e3, GRANT_TTL = 60e3, COOLDOWN = 15 * 60e3;
export const RECOVERY_WAIT = 48 * 3600e3, RECOVERY_WINDOW = 7 * 86400e3;
export const LIMITS = { preview: 8192, secret: 16384, dek: 512 };
export const GRANT_USES = { reveal: 1, modify: 1, delete: 1 };
const B64U = /^[A-Za-z0-9_-]+$/;
const dec = (s) => { try { let t = s.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); } catch { return null; } };
// A valid blob is base64url of: "PVC1" | 12-byte IV | AES-GCM ciphertext+16-byte tag
export function validBlob(s, maxBytes) {
  if (typeof s !== "string" || !s || !B64U.test(s) || s.length > Math.ceil((maxBytes * 4) / 3) + 4) return false;
  const b = dec(s);
  return !!b && b.length >= 32 && b.length <= maxBytes && b[0] === 0x50 && b[1] === 0x56 && b[2] === 0x43 && b[3] === 0x31;
}
export const validId = (s) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s);
export const validSalt = (s) => typeof s === "string" && B64U.test(s) && s.length >= 21 && s.length <= 86;
export const blockedState = (s, now) => (s.locked ? "locked" : now < s.lockedUntil ? "cooldown" : null);
// Mirrors the atomic SQL UPDATE in cards.ts: 5 fails -> 15 min cooldown, 10 fails -> locked until recovery.
export function failState(s, now) {
  const n = { ...s, fails: s.fails + 1 };
  if (n.fails >= 10) n.locked = true; else if (n.fails >= 5) n.lockedUntil = now + COOLDOWN;
  return n;
}
export function recoveryState(r, now) {
  if (!r) return "none";
  if (r.status !== "waiting") return r.status;
  if (now < r.ready_at) return "waiting";
  return now > r.ready_at + RECOVERY_WINDOW ? "expired" : "ready";
}
