// Card Vault API. Mounted from entry.ts AFTER the main Worker has validated the session, lockdown/hold state, Origin and CSRF.
// The server only ever sees ciphertext (PVC1 blobs). It gates delivery of that ciphertext behind a short-lived unlock and single-use grants,
// rate-limits and counts failures, and writes an append-only audit trail that never contains card data.
import { rand, sha256, hmacHex, verifySecret } from "./crypto";
import { sendMail } from "./mail";
import { generateAuthenticationOptions, verifyAuthenticationResponse } from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { UNLOCK_TTL, GRANT_TTL, GRANT_USES, LIMITS, RECOVERY_WAIT, COOLDOWN, validBlob, validId, validSalt, blockedState, recoveryState } from "./cardpolicy.js";
import { CARD_TYPES, CARD_NETWORKS, CARD_THEMES } from "../public/assets/cards/contracts.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Env = any;
const TYPES = new Map<string, string>((CARD_TYPES as { id: string; categoryId: string }[]).map((t) => [t.id, t.categoryId]));
const NETWORKS = new Set((CARD_NETWORKS as { id: string }[]).map((n) => n.id));
const THEMES = new Set((CARD_THEMES as { id: string }[]).map((t) => t.id));
const MAX_CARDS = 500, MAX_BODY = 65536, KDF_ITER = 600000;
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (d: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(d), { status, headers: { ...H, ...extra } });

export async function handleCards(req: Request, env: Env, a: { sh: string }): Promise<Response> {
  const url = new URL(req.url), p = url.pathname, m = req.method, now = Date.now();
  const ipH = (await hmacHex(env.AUDIT_SALT || env.SETUP_TOKEN || "private-vault", req.headers.get("CF-Connecting-IP") ?? "")).slice(0, 16);
  const secEmail: string | undefined = env.SECURITY_EMAIL || env.LOGIN_EMAIL;
  const mail = (subj: string, text: string) => (secEmail ? sendMail(env, secEmail, subj, text).catch(() => {}) : Promise.resolve());
  // Audit rows hold event names, the card id and short hashes only. A failed audit write fails the request (fail closed).
  const audit = (event: string, cardId: string | null = null, detail: string | null = null) => env.DB.prepare("INSERT INTO card_audit(at,event,card_id,session,ip_hash,detail) VALUES(?,?,?,?,?,?)").bind(now, event, cardId, a.sh.slice(0, 12), ipH, detail).run();
  const hit = async (name: string, limit: number, win: number) => ((await (await env.SECURITY.get(env.SECURITY.idFromName(name)).fetch(`https://do/hit?limit=${limit}&win=${win}`, { method: "POST" })).json()) as { ok: boolean }).ok;

  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return json({ error: "too_large" }, 413);
  if (!(await hit(`rl:card:${ipH}`, 240, 600e3))) return json({ error: "rate_limited", message: "Too many requests. Wait a few minutes." }, 429, { "Retry-After": "600" });
  const body = async () => ((m === "GET" ? {} : await req.json().catch(() => ({}))) ?? {}) as Record<string, any>;

  const state = async () => (await env.DB.prepare("SELECT fails, locked, locked_until lu FROM card_state WHERE id=1").first()) ?? { fails: 0, locked: 0, lu: 0 };
  const blockNow = async () => { const s = await state(); return { s, b: blockedState({ locked: !!s.locked, lockedUntil: s.lu }, now) }; };
  const cfg = () => env.DB.prepare("SELECT salt, verify, iter, version FROM card_vault_config WHERE id=1").first();
  const unlockRow = () => env.DB.prepare("SELECT expires_at e FROM card_grants WHERE id_hash=? AND session_hash=? AND purpose='unlock' AND expires_at>?").bind("unlock:" + a.sh, a.sh, now).first();
  const needUnlock = async () => ((await unlockRow()) ? null : json({ error: "vault_locked", message: "Unlock the Card Vault first." }, 403));
  const passkeyCount = async () => ((await env.DB.prepare("SELECT COUNT(*) n FROM auth_factors WHERE kind='passkey'").first()) as { n: number }).n;

  // One failed verification = one attempt. Single atomic UPDATE: 5 fails -> 15 min cooldown, 10 fails -> locked until recovery.
  const registerFail = async () => {
    const r = (await env.DB.prepare("UPDATE card_state SET fails=fails+1, locked_until=CASE WHEN fails+1>=10 THEN locked_until WHEN fails+1>=5 THEN ? ELSE locked_until END, locked=CASE WHEN fails+1>=10 THEN 1 ELSE locked END WHERE id=1 RETURNING fails, locked").bind(now + COOLDOWN).first()) as { fails: number; locked: number };
    await audit("stepup_failed", null, `fails=${r.fails}`);
    if (r.locked && r.fails === 10) { await audit("vault_locked_out"); await mail("Card Vault locked", "10 failed Card Vault verification attempts. The Card Vault is locked until you complete the 48-hour recovery."); }
    else if (r.fails === 5) { await audit("vault_cooldown"); await mail("Card Vault cooldown", "5 failed Card Vault verification attempts. Card Vault verification is paused for 15 minutes."); }
  };
  const secretCheck = async (v: unknown) => {
    const o = (await env.DB.prepare("SELECT secret_hash h FROM owner_config WHERE id=1").first()) as { h: string } | null;
    const ok = !!o && typeof v === "string" && v.length > 0 && v.length < 256 && (await verifySecret(v, o.h));
    if (!ok) await registerFail();
    return ok;
  };
  const passkeyCheck = async (cid: unknown, response: any) => {
    const ch = (await env.DB.prepare("DELETE FROM card_challenges WHERE id=? AND session_hash=? AND expires_at>? RETURNING challenge").bind(String(cid ?? ""), a.sh, now).first()) as { challenge: string } | null;
    const f = (await env.DB.prepare("SELECT id, cred_id, public_key, counter, transports FROM auth_factors WHERE kind='passkey' AND cred_id=?").bind(String(response?.id ?? "")).first()) as { id: string; cred_id: string; public_key: string; counter: number; transports: string } | null;
    const v = ch && f ? await verifyAuthenticationResponse({ response, expectedChallenge: ch.challenge, expectedOrigin: url.origin, expectedRPID: url.hostname, credential: { id: f.cred_id, publicKey: isoBase64URL.toBuffer(f.public_key), counter: f.counter, transports: JSON.parse(f.transports) }, requireUserVerification: true }).catch(() => null) : null;
    if (!v?.verified) { await registerFail(); return false; }
    await env.DB.prepare("UPDATE auth_factors SET counter=? WHERE id=?").bind(v.authenticationInfo.newCounter, f!.id).run();
    return true;
  };
  // A grant is a random 256-bit token (only its hash is stored), bound to this session, one card, one purpose, ~60 s, consumed atomically.
  const useGrant = async (token: unknown, cardId: string, purpose: string) => {
    if (typeof token !== "string" || token.length < 32 || token.length > 128) return false;
    return !!(await env.DB.prepare("UPDATE card_grants SET uses_left=uses_left-1 WHERE id_hash=? AND session_hash=? AND card_id=? AND purpose=? AND expires_at>? AND uses_left>0 RETURNING purpose").bind(await sha256(token), a.sh, cardId, purpose, now).first());
  };

  // ---------- status ----------
  if (p === "/api/cards/status" && m === "GET") {
    const [c, { s, b }, u, pk, rec] = await Promise.all([cfg(), blockNow(), unlockRow(), passkeyCount(), env.DB.prepare("SELECT id, status, requested_at, ready_at FROM card_recovery WHERE status='waiting' ORDER BY requested_at DESC LIMIT 1").first()]);
    const rs = recoveryState(rec as never, now);
    return json({ configured: !!c, kdf: c ? { salt: (c as any).salt, verify: (c as any).verify, iter: (c as any).iter, version: (c as any).version } : null, unlocked: !!u, unlockExpiresAt: u ? (u as any).e : null, block: b, cooldownUntil: b === "cooldown" ? s.lu : null, failedAttempts: s.fails, passkeys: pk, recovery: rec ? { state: rs, requestedAt: (rec as any).requested_at, readyAt: (rec as any).ready_at } : { state: "none" }, serverTime: now, limits: { maxCards: MAX_CARDS } });
  }

  // ---------- one-time setup ----------
  if (p === "/api/cards/setup" && m === "POST") {
    if (!(await hit(`rl:cardsu:${ipH}`, 12, 600e3))) return json({ error: "rate_limited" }, 429);
    const b = await body();
    if (await cfg()) return json({ error: "exists", message: "Card Vault encryption is already set up." }, 409);
    if (!validSalt(b.salt) || !validBlob(b.verify, 256)) return json({ error: "invalid" }, 400);
    const { b: blk } = await blockNow(); if (blk) return json({ error: "card_" + blk }, 423);
    if (!(await secretCheck(b.secret))) return json({ error: "invalid", message: "The secret code is wrong." }, 401);
    const r = await env.DB.prepare("INSERT OR IGNORE INTO card_vault_config(id,salt,verify,iter,version,created_at) VALUES(1,?,?,?,1,?)").bind(b.salt, b.verify, KDF_ITER, now).run();
    if (!r.meta.changes) return json({ error: "exists" }, 409);
    await env.DB.prepare("INSERT OR REPLACE INTO card_grants(id_hash,session_hash,purpose,card_id,uses_left,expires_at) VALUES(?,?,'unlock',NULL,1,?)").bind("unlock:" + a.sh, a.sh, now + UNLOCK_TTL).run();
    await audit("card_vault_setup"); await audit("vault_unlocked");
    return json({ ok: true }, 201);
  }

  // ---------- step-up authorization ----------
  if (p === "/api/cards/passkey/options" && m === "POST") {
    if (!(await hit(`rl:cardsu:${ipH}`, 12, 600e3))) return json({ error: "rate_limited" }, 429);
    const cr = (await env.DB.prepare("SELECT cred_id, transports FROM auth_factors WHERE kind='passkey'").all()).results as { cred_id: string; transports: string }[];
    if (!cr.length) return json({ required: false });
    const o = await generateAuthenticationOptions({ rpID: url.hostname, userVerification: "required", allowCredentials: cr.map((c) => ({ id: c.cred_id, transports: JSON.parse(c.transports) })) });
    const cid = rand(16);
    await env.DB.prepare("INSERT INTO card_challenges(id,challenge,session_hash,expires_at) VALUES(?,?,?,?)").bind(cid, o.challenge, a.sh, now + 120e3).run();
    return json({ required: true, options: o, cid });
  }
  if (p === "/api/cards/stepup" && m === "POST") {
    if (!(await hit(`rl:cardsu:${ipH}`, 12, 600e3))) return json({ error: "rate_limited", message: "Too many verification attempts. Wait a few minutes." }, 429);
    const b = await body(), purpose = String(b.purpose ?? ""), method = String(b.method ?? "");
    if (!["unlock", "reveal", "modify", "delete"].includes(purpose) || !["secret", "passkey"].includes(method)) return json({ error: "invalid" }, 400);
    const cardId = purpose === "unlock" ? null : String(b.card_id ?? "");
    if (cardId !== null) {
      if (!validId(cardId)) return json({ error: "invalid" }, 400);
      if (!(await unlockRow())) return json({ error: "vault_locked", message: "Unlock the Card Vault first." }, 403);
      if (!(await env.DB.prepare("SELECT 1 x FROM cards WHERE id=?").bind(cardId).first())) return json({ error: "not_found" }, 404);
    }
    const { b: blk } = await blockNow();
    if (blk) { await audit("stepup_denied", cardId, blk); return json({ error: "card_" + blk, message: blk === "locked" ? "The Card Vault is locked. Use recovery." : "Too many failed attempts. Try again later." }, 423); }
    const ok = method === "secret" ? await secretCheck(b.secret) : await passkeyCheck(b.cid, b.response);
    if (!ok) { if (purpose !== "unlock") await audit("card_reveal_denied", cardId, purpose); return json({ error: "invalid", message: "Verification failed." }, 401); }
    await env.DB.prepare("UPDATE card_state SET fails=0 WHERE id=1").run();
    if (purpose === "unlock") {
      await env.DB.prepare("INSERT OR REPLACE INTO card_grants(id_hash,session_hash,purpose,card_id,uses_left,expires_at) VALUES(?,?,'unlock',NULL,1,?)").bind("unlock:" + a.sh, a.sh, now + UNLOCK_TTL).run();
      await audit("vault_unlocked", null, method);
      return json({ ok: true, expiresAt: now + UNLOCK_TTL });
    }
    const grant = rand(32);
    await env.DB.prepare("INSERT INTO card_grants(id_hash,session_hash,purpose,card_id,uses_left,expires_at) VALUES(?,?,?,?,?,?)").bind(await sha256(grant), a.sh, purpose, cardId, (GRANT_USES as Record<string, number>)[purpose], now + GRANT_TTL).run();
    await audit("stepup_ok", cardId, purpose);
    return json({ ok: true, grant, expiresAt: now + GRANT_TTL });
  }
  if (p === "/api/cards/lock" && m === "POST") { await env.DB.prepare("DELETE FROM card_grants WHERE session_hash=?").bind(a.sh).run(); await audit("vault_locked"); return json({ ok: true }); }

  // ---------- audit (session only; never contains card data) ----------
  if (p === "/api/cards/audit" && m === "GET") {
    const card = (await env.DB.prepare("SELECT at, event, card_id, detail FROM card_audit ORDER BY id DESC LIMIT 100").all()).results;
    const account = (await env.DB.prepare("SELECT at, event FROM security_audit_logs ORDER BY at DESC LIMIT 40").all()).results;
    return json({ card, account });
  }

  // ---------- recovery: server-authoritative 48 h wait, secret code (+ passkey when registered) again at the end ----------
  if (p === "/api/cards/recovery/start" && m === "POST") {
    if (!(await hit(`rl:cardrec:${ipH}`, 5, 3600e3))) return json({ error: "rate_limited" }, 429);
    const b = await body(), cur = (await env.DB.prepare("SELECT id, status, requested_at, ready_at FROM card_recovery WHERE status='waiting' ORDER BY requested_at DESC LIMIT 1").first()) as { ready_at: number; status: string } | null;
    if (cur && recoveryState(cur as never, now) !== "expired") return json({ error: "exists", message: "A recovery is already in progress." }, 409);
    if (!(await secretCheck(b.secret))) return json({ error: "invalid", message: "The secret code is wrong." }, 401);
    const id = crypto.randomUUID(), ready = now + RECOVERY_WAIT;
    await env.DB.prepare("INSERT INTO card_recovery(id,status,requested_at,ready_at,ip_hash) VALUES(?,'waiting',?,?,?)").bind(id, now, ready, ipH).run();
    await audit("recovery_started");
    await mail("Card Vault recovery requested", `A Card Vault recovery was requested. It can be completed after ${new Date(ready).toUTCString()}. If this wasn't you, open Card Vault > Security Center and cancel it now.`);
    return json({ ok: true, readyAt: ready });
  }
  if (p === "/api/cards/recovery/cancel" && m === "POST") {
    const r = await env.DB.prepare("UPDATE card_recovery SET status='cancelled', finished_at=? WHERE status='waiting'").bind(now).run();
    if (r.meta.changes) { await audit("recovery_cancelled"); await mail("Card Vault recovery cancelled", "The pending Card Vault recovery was cancelled."); }
    return json({ ok: true });
  }
  if (p === "/api/cards/recovery/complete" && m === "POST") {
    if (!(await hit(`rl:cardrec:${ipH}`, 5, 3600e3))) return json({ error: "rate_limited" }, 429);
    const b = await body(), rec = (await env.DB.prepare("SELECT id, status, requested_at, ready_at FROM card_recovery WHERE status='waiting' ORDER BY requested_at DESC LIMIT 1").first()) as { id: string; status: string; ready_at: number } | null;
    if (recoveryState(rec as never, now) !== "ready") return json({ error: "not_ready", message: rec ? "The 48-hour wait is not over (or the window expired)." : "No recovery is pending." }, 409);
    if (b.confirm !== true) return json({ error: "confirm", message: "Confirm that you want to complete recovery." }, 400);
    if (!(await secretCheck(b.secret))) return json({ error: "invalid", message: "The secret code is wrong." }, 401);
    if ((await passkeyCount()) > 0 && !(await passkeyCheck(b.cid, b.response))) return json({ error: "invalid", message: "Passkey verification failed." }, 401);
    const reset = b.reset === true, stmts = [
      env.DB.prepare("UPDATE card_state SET fails=0, locked=0, locked_until=0 WHERE id=1"),
      env.DB.prepare("DELETE FROM card_grants"), env.DB.prepare("DELETE FROM card_challenges"),
      env.DB.prepare("DELETE FROM active_sessions"), // every session is revoked, including this one
      env.DB.prepare("UPDATE card_recovery SET status='done', finished_at=? WHERE id=?").bind(now, rec!.id),
    ];
    if (reset) stmts.push(env.DB.prepare("DELETE FROM cards"), env.DB.prepare("DELETE FROM card_vault_config"));
    await env.DB.batch(stmts);
    await audit("recovery_completed", null, reset ? "reset" : "unlock_only");
    await mail("Card Vault recovery completed", `Card Vault recovery was completed${reset ? " and the Card Vault was reset (all cards deleted)" : ""}. All sessions were revoked.`);
    return json({ ok: true, reset }, 200, { "Set-Cookie": "__Host-sid=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0" });
  }

  // ---------- cards ----------
  const parse = (b: Record<string, any>, create: boolean) => {
    if (create && (!validId(b.id) || !TYPES.has(String(b.type_id)))) return "invalid";
    if (!NETWORKS.has(String(b.network)) || !THEMES.has(String(b.theme)) || (b.is_favorite !== undefined && typeof b.is_favorite !== "boolean")) return "invalid";
    if (!validBlob(b.preview, LIMITS.preview) || !validBlob(b.secret, LIMITS.secret) || !validBlob(b.wrapped_dek, LIMITS.dek)) return "invalid_payload";
    return null;
  };
  if (p === "/api/cards" && m === "GET") {
    const lk = await needUnlock(); if (lk) return lk;
    const rows = (await env.DB.prepare("SELECT id, type_id, category_id, network, theme, is_favorite, archived_at, preview_blob, wrapped_dek, fmt, created_at, updated_at FROM cards ORDER BY created_at DESC LIMIT ?").bind(MAX_CARDS).all()).results; // secret_blob is never in a list response
    return json({ cards: rows });
  }
  if (p === "/api/cards" && m === "POST") {
    const lk = await needUnlock(); if (lk) return lk;
    const b = await body(), bad = parse(b, true); if (bad) return json({ error: bad, message: "The card data was not valid." }, 400);
    if (((await env.DB.prepare("SELECT COUNT(*) n FROM cards").first()) as { n: number }).n >= MAX_CARDS) return json({ error: "limit", message: `Card limit (${MAX_CARDS}) reached.` }, 409);
    const r = await env.DB.prepare("INSERT OR IGNORE INTO cards(id,type_id,category_id,network,theme,is_favorite,preview_blob,secret_blob,wrapped_dek,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(b.id, b.type_id, TYPES.get(b.type_id), b.network, b.theme, b.is_favorite ? 1 : 0, b.preview, b.secret, b.wrapped_dek, now, now).run();
    if (!r.meta.changes) return json({ error: "exists" }, 409);
    await audit("card_created", b.id);
    return json({ ok: true, created_at: now }, 201);
  }
  const cm = /^\/api\/cards\/([0-9a-f-]{36})(?:\/(reveal))?$/.exec(p);
  if (cm && validId(cm[1])) {
    const id = cm[1];
    const lk = await needUnlock(); if (lk) return lk;
    const row = (await env.DB.prepare("SELECT id, secret_blob, wrapped_dek, archived_at, is_favorite FROM cards WHERE id=?").bind(id).first()) as { secret_blob: string; wrapped_dek: string; archived_at: number | null; is_favorite: number } | null;
    if (!row) return json({ error: "not_found" }, 404);
    if (cm[2] === "reveal" && m === "POST") {
      const b = await body();
      if (!(await useGrant(b.grant, id, "reveal"))) { await audit("card_reveal_denied", id, "grant"); return json({ error: "grant_invalid", message: "Verification expired. Verify again." }, 403); }
      await audit("card_reveal_ok", id); // written BEFORE the ciphertext leaves the server
      return json({ secret_blob: row.secret_blob, wrapped_dek: row.wrapped_dek });
    }
    if (m === "PATCH") {
      const b = await body();
      if (typeof b.is_favorite === "boolean") { await env.DB.prepare("UPDATE cards SET is_favorite=?, updated_at=? WHERE id=?").bind(b.is_favorite ? 1 : 0, now, id).run(); await audit("card_favorite", id, b.is_favorite ? "on" : "off"); }
      if (typeof b.archived === "boolean") { await env.DB.prepare("UPDATE cards SET archived_at=?, updated_at=? WHERE id=?").bind(b.archived ? now : null, now, id).run(); await audit(b.archived ? "card_archived" : "card_restored", id); }
      return json({ ok: true });
    }
    if (m === "PUT") {
      const b = await body(), bad = parse(b, false); if (bad) return json({ error: bad, message: "The card data was not valid." }, 400);
      if (!(await useGrant(b.grant, id, "modify"))) { await audit("card_update_denied", id, "grant"); return json({ error: "grant_invalid", message: "Verification expired. Verify again." }, 403); }
      await env.DB.prepare("UPDATE cards SET network=?, theme=?, is_favorite=COALESCE(?, is_favorite), preview_blob=?, secret_blob=?, wrapped_dek=?, updated_at=? WHERE id=?").bind(b.network, b.theme, b.is_favorite === undefined ? null : b.is_favorite ? 1 : 0, b.preview, b.secret, b.wrapped_dek, now, id).run();
      await audit("card_updated", id);
      return json({ ok: true });
    }
    if (m === "DELETE") {
      const b = await body();
      if (!(await useGrant(b.grant, id, "delete"))) { await audit("card_delete_denied", id, "grant"); return json({ error: "grant_invalid", message: "Verification expired. Verify again." }, 403); }
      await env.DB.prepare("DELETE FROM cards WHERE id=?").bind(id).run(); // hard delete; see docs for the D1 Time Travel retention caveat
      await audit("card_deleted", id);
      return json({ ok: true });
    }
  }
  return json({ error: "not_found" }, 404);
}

export async function cardsCleanup(env: Env) {
  const t = Date.now();
  await env.DB.prepare("DELETE FROM card_grants WHERE expires_at<?").bind(t).run();
  await env.DB.prepare("DELETE FROM card_challenges WHERE expires_at<?").bind(t).run();
}
