// Passkey step at sign-in is OPTIONAL unless the owner sets PASSKEY_REQUIRED=true.
// index.ts asks for a single-use passkey "proof" whenever a passkey is registered. When the passkey is optional and the visitor skipped it,
// entry.ts issues that proof itself, so password + secret code (then the emailed code) are enough.
export function proofNeeded({ required, hasPasskey, body }) {
  if (required || !hasPasskey) return false; // mandatory: index.ts decides; no passkey registered: index.ts asks for no proof
  if (!body || typeof body !== "object" || !body.turnstile) return false; // not a sign-in form
  return !(typeof body.proof === "string" && body.proof.length > 0); // visitor did the optional passkey step: keep their proof
}
export const passkeyRequired = (v) => String(v ?? "false").toLowerCase() === "true";
