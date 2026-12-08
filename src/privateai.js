// Private AI backend (/api/private-ai/*). Mounted from entry.ts AFTER gate() has validated the session, lockdown/hold state, Origin and CSRF.
// Private data handled here: conversations, messages, settings. Never logged. Counters in private_ai_usage hold numbers only.
import { importKey, encryptText, decryptText } from "./aicrypto.js";
import {
  LIMITS, PERSONALITY_IDS, DEFAULT_SETTINGS, cloneSettings, isObj, validId, dayKey, validateMessage, applySettingsPatch, normalizeStored,
  buildSystemPrompt, selectContext, makeTitle, sseEvent, parseModelStream, mapAiError,
} from "./aipolicy.js";

const OWNER = "owner";
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const SSE_H = { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Content-Type-Options": "nosniff", "X-Accel-Buffering": "no" };
const json = (d, status = 200, extra = {}) => new Response(JSON.stringify(d), { status, headers: { ...H, ...extra } });
const fail = (error, message, status = 400, extra = {}) => json({ error, message }, status, extra);
const chatNotFound = () => fail("chat_not_found", "That conversation doesn't exist.", 404); // specific code on purpose: the frontend treats the generic "not_found" as "not connected"
const MODEL_IDLE_MS = 60000;

class KeyMissing extends Error {}
class ClientGone extends Error {}
let keyCache = { raw: null, key: null };
/** The AES key from the PRIVATE_AI_KEY secret, or null when it is missing or invalid (then nothing is encrypted, and the settings say so). */
async function getKey(env) {
  const raw = env.PRIVATE_AI_KEY; if (typeof raw !== "string" || !raw) return null;
  if (keyCache.raw === raw) return keyCache.key;
  let key = null; try { key = await importKey(raw); } catch { console.error("private_ai_key_invalid"); }
  keyCache = { raw, key }; return key;
}
const seal = (key, on, text, aad) => (key && on ? encryptText(key, text, aad) : Promise.resolve(text));
const unseal = async (key, enc, blob, aad) => { if (!enc) return blob; if (!key) throw new KeyMissing(); return decryptText(key, blob, aad); };
const aadMsg = (owner, conv, id, role) => `m|${owner}|${conv}|${id}|${role}`;
const aadTitle = (owner, conv) => `t|${owner}|${conv}`;
const aadSettings = (owner) => `s|${owner}`;

async function readJson(req) {
  const text = await req.text();
  if (new TextEncoder().encode(text).length > LIMITS.body) return { err: fail("too_large", "That request is too large.", 413) };
  try { const v = JSON.parse(text); return isObj(v) ? { value: v } : { err: fail("invalid_json", "The request body must be a JSON object.") }; }
  catch { return { err: fail("invalid_json", "The request body is not valid JSON.") }; }
}

async function ipHash(env, req) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.AUDIT_SALT || env.SETUP_TOKEN || "private-vault"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(req.headers.get("CF-Connecting-IP") ?? "")));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
const hitLimit = async (env, name, limit, win) => ((await (await env.SECURITY.get(env.SECURITY.idFromName(name)).fetch(`https://do/hit?limit=${limit}&win=${win}`, { method: "POST" })).json()).ok);

/* ---------- settings ---------- */
async function loadSettings(env, owner, key) {
  const row = await env.DB.prepare("SELECT data, enc FROM private_ai_settings WHERE owner_id=?").bind(owner).first();
  if (!row) return cloneSettings(DEFAULT_SETTINGS);
  let obj = null; try { obj = JSON.parse(await unseal(key, row.enc, row.data, aadSettings(owner))); } catch (e) { if (e instanceof KeyMissing) throw e; throw new Error("settings_unreadable"); }
  return normalizeStored(obj);
}
const settingsView = (s, key) => ({
  ...s,
  privacy: { historyEnabled: s.privacy.historyEnabled, encryptedStorage: s.privacy.encryptedStorage && !!key }, // what is really happening, not just the wish
  status: { encryption: key ? "server-side AES-256-GCM, key held in a Worker secret (not end-to-end)" : "unavailable: PRIVATE_AI_KEY is not configured, data is stored as plain text", endToEnd: false },
});

/* ---------- usage ---------- */
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : null; };
async function recordUsage(env, owner, usage) {
  const rep = usage ? 1 : 0;
  await env.DB.prepare("INSERT INTO private_ai_usage(owner_id,day,requests,input_tokens,output_tokens,reported_requests) VALUES(?,?,1,?,?,?) ON CONFLICT(owner_id,day) DO UPDATE SET requests=requests+1, input_tokens=input_tokens+excluded.input_tokens, output_tokens=output_tokens+excluded.output_tokens, reported_requests=reported_requests+excluded.reported_requests")
    .bind(owner, dayKey(Date.now()), usage ? usage.inputTokens : 0, usage ? usage.outputTokens : 0, rep).run();
}
async function overDailyCap(env, owner) {
  const capR = num(env.PRIVATE_AI_DAILY_REQUESTS), capT = num(env.PRIVATE_AI_DAILY_TOKENS); if (!capR && !capT) return null;
  const u = await env.DB.prepare("SELECT requests, input_tokens, output_tokens FROM private_ai_usage WHERE owner_id=? AND day=?").bind(owner, dayKey(Date.now())).first();
  if (capR && (u?.requests ?? 0) >= capR) return "requests";
  if (capT && (u?.input_tokens ?? 0) + (u?.output_tokens ?? 0) >= capT) return "tokens";
  return null;
}

export async function handlePrivateAI(req, env, a, ctx) {
  const url = new URL(req.url), p = url.pathname, m = req.method, owner = (a && a.owner) || OWNER;
  // gate() already did this for the live Worker; it is repeated here so the handler is safe on its own.
  if (m !== "GET" && req.headers.get("Origin") !== url.origin) return fail("bad_origin", "Request refused.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > LIMITS.body) return fail("too_large", "That request is too large.", 413);
  const ipH = await ipHash(env, req);
  if (!(await hitLimit(env, `rl:pai:${ipH}`, 240, 600e3))) return fail("rate_limited", "Too many requests. Wait a few minutes.", 429, { "Retry-After": "600" });
  const key = await getKey(env);
  try {
    if (p === "/api/private-ai/settings") {
      if (m === "GET") return json(settingsView(await loadSettings(env, owner, key), key));
      if (m === "PUT") {
        const b = await readJson(req); if (b.err) return b.err;
        const r = applySettingsPatch(await loadSettings(env, owner, key), b.value); if (!r.ok) return fail(r.error.code, r.error.message);
        const wantEnc = r.settings.privacy.encryptedStorage && !!key, now = Date.now();
        await env.DB.prepare("INSERT INTO private_ai_settings(owner_id,data,enc,updated_at) VALUES(?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET data=excluded.data, enc=excluded.enc, updated_at=excluded.updated_at")
          .bind(owner, await seal(key, wantEnc, JSON.stringify(r.settings), aadSettings(owner)), wantEnc ? 1 : 0, now).run();
        return json(settingsView(r.settings, key));
      }
      return fail("method_not_allowed", "Method not allowed.", 405);
    }

    if (p === "/api/private-ai/usage") {
      if (m !== "GET") return fail("method_not_allowed", "Method not allowed.", 405);
      const from = dayKey(Date.now() - (LIMITS.historyDays - 1) * 86400e3), today = dayKey(Date.now());
      const rows = (await env.DB.prepare("SELECT day, requests, input_tokens, output_tokens, reported_requests FROM private_ai_usage WHERE owner_id=? AND day>=? ORDER BY day").bind(owner, from).all()).results;
      const t = rows.find((r) => r.day === today) ?? { requests: 0, input_tokens: 0, output_tokens: 0, reported_requests: 0 };
      const capR = num(env.PRIVATE_AI_DAILY_REQUESTS), capT = num(env.PRIVATE_AI_DAILY_TOKENS);
      return json({
        today: { requests: t.requests, tokens: t.input_tokens + t.output_tokens, inputTokens: t.input_tokens, outputTokens: t.output_tokens, unreportedRequests: t.requests - t.reported_requests },
        quota: capR || capT ? { requests: capR, tokens: capT } : null, // only limits you configured yourself; Cloudflare's own allowance isn't readable from a Worker
        status: "Counted by this vault. Cloudflare applies its own limits.",
        history: rows.map((r) => ({ day: r.day, requests: r.requests, tokens: r.input_tokens + r.output_tokens })),
      });
    }

    if (p === "/api/private-ai/chats") {
      if (m !== "GET") return fail("method_not_allowed", "Method not allowed.", 405);
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 200);
      const limit = Math.min(LIMITS.listMax, Math.max(1, Number(url.searchParams.get("limit")) || LIMITS.listMax)), offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
      const rows = (await env.DB.prepare("SELECT id, title, title_enc, updated_at, message_count FROM private_ai_conversations WHERE owner_id=? ORDER BY updated_at DESC LIMIT ? OFFSET ?").bind(owner, q ? LIMITS.searchScan : limit, q ? 0 : offset).all()).results;
      let list = await Promise.all(rows.map(async (r) => ({ id: r.id, title: await unseal(key, r.title_enc, r.title, aadTitle(owner, r.id)), updatedAt: r.updated_at, messageCount: r.message_count })));
      if (q) list = list.filter((c) => c.title.toLowerCase().includes(q)).slice(offset, offset + limit); // titles only; they may be encrypted, so the match happens here
      return json(list);
    }

    const cm = /^\/api\/private-ai\/chats\/([^/]+)$/.exec(p);
    if (cm) {
      const id = decodeURIComponent(cm[1]); if (!validId(id)) return chatNotFound();
      const conv = await env.DB.prepare("SELECT id, title, title_enc, updated_at FROM private_ai_conversations WHERE id=? AND owner_id=?").bind(id, owner).first();
      if (!conv) return chatNotFound();
      if (m === "GET") {
        const rows = (await env.DB.prepare("SELECT id, role, content, enc, created_at FROM private_ai_messages WHERE conversation_id=? AND owner_id=? ORDER BY seq").bind(id, owner).all()).results;
        return json({ id, title: await unseal(key, conv.title_enc, conv.title, aadTitle(owner, id)), updatedAt: conv.updated_at, messages: await Promise.all(rows.map(async (r) => ({ id: r.id, role: r.role, content: await unseal(key, r.enc, r.content, aadMsg(owner, id, r.id, r.role)), createdAt: r.created_at }))) });
      }
      if (m === "DELETE") {
        await env.DB.batch([env.DB.prepare("DELETE FROM private_ai_messages WHERE conversation_id=? AND owner_id=?").bind(id, owner), env.DB.prepare("DELETE FROM private_ai_conversations WHERE id=? AND owner_id=?").bind(id, owner)]);
        return json({ ok: true });
      }
      return fail("method_not_allowed", "Method not allowed.", 405);
    }

    if (p === "/api/private-ai/chat") {
      if (m !== "POST") return fail("method_not_allowed", "Method not allowed.", 405);
      return await chat({ req, env, ctx, owner, key, ipH });
    }
    return json({ error: "not_found" }, 404);
  } catch (e) {
    if (e instanceof KeyMissing) return fail("encryption_key_missing", "Some Private AI data is encrypted but PRIVATE_AI_KEY is not configured on the Worker.", 503);
    throw e; // entry.ts logs only the message and answers 500 server_error
  }
}

/* ---------- chat ---------- */
async function chat({ req, env, ctx, owner, key, ipH }) {
  const rb = await readJson(req); if (rb.err) return rb.err; const b = rb.value;
  if (b.regenerate !== undefined && typeof b.regenerate !== "boolean") return fail("invalid_request", "regenerate must be true or false.");
  const regenerate = b.regenerate === true, editId = b.editMessageId ?? null;
  if (editId !== null && !validId(editId)) return fail("invalid_edit", "That message can't be edited.");
  if (regenerate && editId) return fail("invalid_request", "Choose either regenerate or edit.");
  const convId = b.conversationId ?? null; if (convId !== null && typeof convId !== "string") return fail("invalid_request", "conversationId must be text or null.");
  if (b.personalityId != null && !PERSONALITY_IDS.includes(b.personalityId)) return fail("invalid_personality", "That personality is not supported.");
  let userText = "";
  if (!regenerate) { const v = validateMessage(b.message); if (!v.ok) return fail(v.error.code, v.error.message); userText = v.text; } // anything else in the body (a "system" field, "messages", ...) is ignored

  if (!(await hitLimit(env, `rl:pai:chat:${ipH}`, 30, 600e3))) return fail("rate_limited", "You're sending messages too fast. Wait a few minutes.", 429, { "Retry-After": "600" });
  const settings = await loadSettings(env, owner, key), keep = settings.privacy.historyEnabled;
  const cap = await overDailyCap(env, owner);
  if (cap) return fail("daily_limit", `Your configured daily ${cap} limit is reached. It resets at 00:00 UTC.`, 429);

  let conv = null, msgs = [], history = [], userSeq = 1, userId = crypto.randomUUID(), reuseUser = false, deleteFrom = null;
  if (keep) {
    if (convId !== null) {
      if (!validId(convId)) return chatNotFound();
      conv = await env.DB.prepare("SELECT id FROM private_ai_conversations WHERE id=? AND owner_id=?").bind(convId, owner).first(); if (!conv) return chatNotFound();
      const rows = (await env.DB.prepare("SELECT id, seq, role, content, enc FROM private_ai_messages WHERE conversation_id=? AND owner_id=? ORDER BY seq").bind(convId, owner).all()).results;
      msgs = await Promise.all(rows.map(async (r) => ({ id: r.id, seq: r.seq, role: r.role, content: await unseal(key, r.enc, r.content, aadMsg(owner, convId, r.id, r.role)) })));
    } else {
      if (regenerate || editId) return fail("invalid_request", "There is no conversation to regenerate or edit.", 409);
      if ((await env.DB.prepare("SELECT COUNT(*) n FROM private_ai_conversations WHERE owner_id=?").bind(owner).first()).n >= LIMITS.chats) return fail("limit", `You can keep at most ${LIMITS.chats} conversations. Delete some first.`, 409);
    }
    if (regenerate) {
      const last = [...msgs].reverse().find((x) => x.role === "user"); if (!last) return fail("nothing_to_regenerate", "There is no message to answer again.", 409);
      history = msgs.filter((x) => x.seq < last.seq); userText = last.content; userSeq = last.seq; userId = last.id; reuseUser = true; deleteFrom = last.seq + 1;
    } else if (editId) {
      const i = msgs.findIndex((x) => x.id === editId); if (i < 0) return fail("message_not_found", "That message no longer exists.", 404);
      if (msgs[i].role !== "user") return fail("invalid_edit", "Only your own messages can be edited.");
      history = msgs.slice(0, i); userSeq = msgs[i].seq; deleteFrom = userSeq;
    } else {
      if (msgs.length + 2 > LIMITS.messagesPerChat) return fail("conversation_full", "This conversation is full. Start a new one.", 409);
      history = msgs; userSeq = (msgs.length ? msgs[msgs.length - 1].seq : 0) + 1;
    }
  } else if (regenerate || editId) return fail("history_disabled", "History is turned off, so earlier messages aren't kept and can't be regenerated or edited.", 409);
  // With history off the model only sees the current message: nothing from earlier turns is stored anywhere.

  const messages = [{ role: "system", content: buildSystemPrompt(settings, b.personalityId) }, ...selectContext(history, userText), { role: "user", content: userText }];
  const params = { messages, stream: true, temperature: settings.model.temperature, max_tokens: settings.model.maxTokens };
  let result;
  try {
    try { result = await env.AI.run(settings.model.id, { ...params, stream_options: { include_usage: true } }); }
    catch (e) { if (/5006|invalid|schema/i.test(String(e && e.message))) result = await env.AI.run(settings.model.id, params); else throw e; } // older runtimes may reject stream_options
  } catch (e) {
    const f = mapAiError(e); console.error("private_ai_model_error", f.code);
    return fail(f.code, f.message, f.status, f.status === 429 || f.status === 503 ? { "Retry-After": "30" } : {});
  }

  const isNew = keep && !conv, newConvId = isNew ? crypto.randomUUID() : null, assistantId = crypto.randomUUID();
  let newTitle;
  const { readable, writable } = new TransformStream(), w = writable.getWriter(), te = new TextEncoder();
  const send = async (o) => { try { await w.write(te.encode(sseEvent(o))); } catch { throw new ClientGone(); } };
  const job = (async () => {
    let text = "", usage = null, failure = null;
    try {
      await send({ type: "meta", conversationId: conv ? conv.id : undefined, userMessageId: userId, messageId: assistantId });
      for await (const ev of parseModelStream(result, { idleMs: MODEL_IDLE_MS })) {
        if (ev.usage) usage = ev.usage;
        if (!ev.delta) continue;
        const room = LIMITS.assistantChars - text.length, d = ev.delta.length > room ? ev.delta.slice(0, room) : ev.delta;
        text += d; await send({ type: "delta", text: d }); if (d.length < ev.delta.length) break;
      }
      if (!text.trim()) failure = { code: "empty_response", message: "The model returned no visible text. Try again, or raise Max tokens." };
    } catch (e) { failure = e instanceof ClientGone ? { code: "client_gone" } : mapAiError(e); }
    // A reply is saved only when it finished cleanly. Failed, empty or interrupted replies are never stored, and neither is the message that caused them.
    if (!failure && keep) {
      try {
        const id = isNew ? newConvId : conv.id, now = Date.now(), enc = !!(key && settings.privacy.encryptedStorage), st = [];
        if (isNew) { const title = makeTitle(userText); st.push(env.DB.prepare("INSERT INTO private_ai_conversations(id,owner_id,title,title_enc,personality_id,message_count,created_at,updated_at) VALUES(?,?,?,?,?,0,?,?)").bind(id, owner, await seal(key, enc, title, aadTitle(owner, id)), enc ? 1 : 0, b.personalityId ?? settings.personalityId, now, now)); newTitle = title; }
        if (deleteFrom !== null) st.push(env.DB.prepare("DELETE FROM private_ai_messages WHERE conversation_id=? AND owner_id=? AND seq>=?").bind(id, owner, deleteFrom));
        const ins = "INSERT INTO private_ai_messages(id,conversation_id,owner_id,seq,role,content,enc,created_at) VALUES(?,?,?,?,?,?,?,?)";
        if (!reuseUser) st.push(env.DB.prepare(ins).bind(userId, id, owner, userSeq, "user", await seal(key, enc, userText, aadMsg(owner, id, userId, "user")), enc ? 1 : 0, now));
        st.push(env.DB.prepare(ins).bind(assistantId, id, owner, userSeq + 1, "assistant", await seal(key, enc, text, aadMsg(owner, id, assistantId, "assistant")), enc ? 1 : 0, now + 1));
        st.push(env.DB.prepare("UPDATE private_ai_conversations SET updated_at=?, personality_id=?, message_count=(SELECT COUNT(*) FROM private_ai_messages WHERE conversation_id=? AND owner_id=?) WHERE id=? AND owner_id=?").bind(now + 1, b.personalityId ?? settings.personalityId, id, owner, id, owner));
        await env.DB.batch(st);
      } catch { console.error("private_ai_save_failed"); failure = { code: "save_failed", message: "The reply was generated but could not be saved. Try again." }; }
    }
    try { await recordUsage(env, owner, usage); } catch { console.error("private_ai_usage_failed"); } // counters must never break a reply
    try {
      if (failure) { console.error("private_ai_stream_failed", failure.code); if (failure.code === "client_gone") await w.abort(); else { await send({ type: "error", code: failure.code, message: failure.message }); await w.close(); } }
      else {
        if (isNew) await send({ type: "meta", conversationId: newConvId, title: newTitle });
        await send({ type: "done", messageId: assistantId, usage: usage ?? undefined });
        await w.close();
      }
    } catch { /* the browser has already gone */ }
  })();
  if (ctx && ctx.waitUntil) ctx.waitUntil(job);
  return new Response(readable, { headers: SSE_H });
}
/** Called from the hourly cron: drops usage counters older than 90 days. */
export async function privateAiCleanup(env) {
  await env.DB.prepare("DELETE FROM private_ai_usage WHERE day<?").bind(dayKey(Date.now() - 90 * 86400e3)).run();
}
