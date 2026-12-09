// Private AI backend (/api/private-ai/*), Qwen on Cloudflare Workers AI.
// Mounted from entry.ts AFTER gate() has validated the session, lockdown/hold state, Origin and CSRF (same as Card Vault and DNS).
// Stateless by design: no conversation, message, setting or memory is written anywhere (no D1 table, no R2 object, no KV).
// The browser sends the recent conversation with each request; the system prompt is built here; message text is never logged.
import { LIMITS, DEFAULT_PARAMS, DEFAULT_PERSONALITY, resolveModel, resolveEffort, validateChat, selectContext, buildSystemPrompt, sseEvent, ThinkFilter, parseModelStream, mapAiError, isInvalidInputError } from "./qwenpolicy.js";

const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const SSE_H = { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Content-Type-Options": "nosniff", "X-Accel-Buffering": "no" };
const json = (d, status = 200, extra = {}) => new Response(JSON.stringify(d), { status, headers: { ...H, ...extra } });
const fail = (error, message, status = 400, extra = {}) => json({ error, message }, status, extra);
const unavailable = () => fail("ai_unavailable", "The Workers AI binding is missing. Add the \"ai\" binding to wrangler.jsonc and deploy.", 503);
const MODEL_IDLE_MS = 90000;

class ClientGone extends Error {}

async function ipHash(env, req) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.AUDIT_SALT || env.SETUP_TOKEN || "private-vault"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(req.headers.get("CF-Connecting-IP") ?? "")));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
const hit = async (env, name, limit, win) => (await (await env.SECURITY.get(env.SECURITY.idFromName(name)).fetch(`https://do/hit?limit=${limit}&win=${win}`, { method: "POST" })).json()).ok;

/** What GET /settings reports. Nothing is stored, so these are the server's defaults; "persisted: false" says so. */
const defaultSettings = (env) => ({
  personalityId: DEFAULT_PERSONALITY,
  customPersonality: { name: "", instructions: "", tone: "" },
  globalRules: { instructions: "", religiousRules: "", enabled: true },
  model: { id: resolveModel(env), temperature: DEFAULT_PARAMS.temperature, maxTokens: DEFAULT_PARAMS.maxTokens },
  privacy: { historyEnabled: false, encryptedStorage: false },
  persisted: false,
});

async function runModel(env, model, params) {
  try { return await env.AI.run(model, params); }
  catch (e) { // some runtimes reject newer parameter names: retry once with the plainer ones
    if (!isInvalidInputError(e)) throw e;
    const { reasoning_effort, max_completion_tokens, ...rest } = params; // eslint-disable-line no-unused-vars
    return env.AI.run(model, { ...rest, max_tokens: max_completion_tokens });
  }
}

export async function handleQwenChat(req, env, a, ctx) {
  const url = new URL(req.url), p = url.pathname, m = req.method;
  // gate() already did this for the live Worker; repeated so the handler is safe on its own.
  if (m !== "GET" && req.headers.get("Origin") !== url.origin) return fail("bad_origin", "Request refused.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > LIMITS.body) return fail("too_large", "That request is too large.", 413);

  if (p === "/api/private-ai/settings") {
    if (m === "GET") return env.AI ? json(defaultSettings(env)) : unavailable(); // a successful answer is what the page treats as "connected"
    if (m === "PUT") return fail("settings_not_persisted", "Settings aren't stored on the server. They apply to this tab until you reload.", 409);
    return fail("method_not_allowed", "Method not allowed.", 405);
  }
  if (p === "/api/private-ai/usage") {
    if (m !== "GET") return fail("method_not_allowed", "Method not allowed.", 405);
    return json({ today: null, quota: null, status: "unavailable", history: [] }); // no usage is counted, so none is shown
  }
  if (p === "/api/private-ai/chats") {
    if (m !== "GET") return fail("method_not_allowed", "Method not allowed.", 405);
    return json([]); // conversations are not stored
  }
  if (/^\/api\/private-ai\/chats\/[^/]+$/.test(p)) {
    if (m !== "GET" && m !== "DELETE") return fail("method_not_allowed", "Method not allowed.", 405);
    return fail("chat_not_found", "Conversations aren't stored on the server.", 404); // specific code on purpose: the generic "not_found" means "not connected" to the page
  }
  if (p === "/api/private-ai/chat") {
    if (m !== "POST") return fail("method_not_allowed", "Method not allowed.", 405);
    return chat(req, env, ctx);
  }
  return json({ error: "not_found" }, 404);
}

async function chat(req, env, ctx) {
  if (!env.AI) return unavailable();
  if (!(await hit(env, `rl:qwen:chat:${await ipHash(env, req)}`, 30, 600e3))) return fail("rate_limited", "You're sending messages too fast. Wait a few minutes.", 429, { "Retry-After": "600" });
  const text = await req.text();
  if (new TextEncoder().encode(text).length > LIMITS.body) return fail("too_large", "That request is too large.", 413);
  let body; try { body = JSON.parse(text); } catch { return fail("invalid_json", "The request body is not valid JSON."); }
  const v = validateChat(body); if (!v.ok) return fail(v.error, v.message, v.status);

  const model = resolveModel(env);
  const messages = [{ role: "system", content: buildSystemPrompt({ personalityId: v.personalityId, rules: v.rules, custom: v.custom }) }, ...selectContext(v.messages)];
  let result;
  try { result = await runModel(env, model, { messages, stream: true, temperature: v.params.temperature, max_completion_tokens: v.params.maxTokens, reasoning_effort: resolveEffort(env) }); }
  catch (e) { const f = mapAiError(e); console.error("qwen_model_error", f.code); return fail(f.code, f.message, f.status, f.status === 429 || f.status === 503 ? { "Retry-After": "30" } : {}); }

  const { readable, writable } = new TransformStream(), w = writable.getWriter(), te = new TextEncoder();
  const send = async (o) => { try { await w.write(te.encode(sseEvent(o))); } catch { throw new ClientGone(); } };
  const job = (async () => {
    let failure = null, shown = "";
    const think = new ThinkFilter();
    const emit = async (t) => { // visible text only, capped
      if (!t) return false;
      const room = LIMITS.answerChars - shown.length, d = t.length > room ? t.slice(0, room) : t;
      if (!shown && !d.trim()) return false; // no leading blank lines
      shown += d; await send({ type: "delta", text: d }); return d.length < t.length;
    };
    try {
      await send({ type: "meta" }); // no conversation id: nothing is stored
      for await (const ev of parseModelStream(result, { idleMs: MODEL_IDLE_MS })) { if (await emit(think.push(ev.delta))) break; }
      await emit(think.flush());
      if (!shown.trim()) failure = { code: "empty_response", message: "The model returned no visible text. Try again." };
    } catch (e) { failure = e instanceof ClientGone ? { code: "client_gone" } : mapAiError(e); }
    try {
      if (failure) { console.error("qwen_stream_failed", failure.code); if (failure.code === "client_gone") await w.abort(); else { await send({ type: "error", code: failure.code, message: failure.message }); await w.close(); } }
      else { await send({ type: "done" }); await w.close(); }
    } catch { /* the browser has already gone */ }
  })();
  if (ctx && ctx.waitUntil) ctx.waitUntil(job);
  return new Response(readable, { headers: SSE_H });
}
