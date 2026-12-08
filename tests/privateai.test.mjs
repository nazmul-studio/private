import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { handlePrivateAI, privateAiCleanup } from "../src/privateai.js";
import { makeEnv, makeCtx, rq, aiStream, usageChunk, parseSSE, KEY, KEY2 } from "./aihelpers.mjs";

const A = { sh: "session" }; // what gate() hands over
const run = (env, ctx, method, path, body, opt, a = A) => handlePrivateAI(rq(method, path, body, opt), env, a, ctx);
const j = async (res) => res.json();
/** Sends a chat message and returns { res, events } once the stream has finished and the background job is done. */
async function chat(env, body, a = A) {
  const ctx = makeCtx(), res = await run(env, ctx, "POST", "/api/private-ai/chat", body, undefined, a);
  if (!(res.headers.get("Content-Type") || "").includes("text/event-stream")) return { res, events: [], ctx };
  const events = parseSSE(await res.text()); await ctx.flush(); return { res, events, ctx };
}
const convIdOf = (events) => events.map((e) => e.conversationId).filter(Boolean).pop();
const twoTurns = async (env) => { const r1 = await chat(env, { conversationId: null, message: "first question", personalityId: "secular" }); const id = convIdOf(r1.events); const r2 = await chat(env, { conversationId: id, message: "second question", personalityId: "secular" }); return { id, r1, r2 }; };
const quiet = async (fn) => { const orig = console.error, logs = []; console.error = (...a) => logs.push(a.join(" ")); try { return { out: await fn(), logs }; } finally { console.error = orig; } };

test("write requests with a foreign or missing Origin are refused; reads need none", async () => {
  const env = makeEnv(), ctx = makeCtx();
  assert.equal((await run(env, ctx, "POST", "/api/private-ai/chat", { message: "hi" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await run(env, ctx, "PUT", "/api/private-ai/settings", { personalityId: "secular" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await run(env, ctx, "DELETE", "/api/private-ai/chats/" + crypto.randomUUID(), undefined, { origin: "https://evil.example" })).status, 403);
  assert.equal((await run(env, ctx, "GET", "/api/private-ai/settings")).status, 200);
  assert.equal(env.calls.length, 0); assert.equal(env.DB.count("private_ai_messages"), 0);
});

test("entry.ts mounts every /api/private-ai route behind gate() (session, lockdown/hold, Origin, CSRF), like Cards and DNS", () => {
  const src = fs.readFileSync(new URL("../src/entry.ts", import.meta.url), "utf8");
  const i = src.indexOf('p === "/api/private-ai"'); assert.ok(i > 0, "route is mounted");
  const block = src.slice(i, src.indexOf("const res = await worker.fetch(req, env, ctx);", i)); assert.ok(block.length > 100, "block found");
  assert.ok(block.indexOf("await gate(") > 0 && block.indexOf("await gate(") < block.indexOf("handlePrivateAI("), "gate() runs before the handler");
  assert.ok(/g instanceof Response\) return g/.test(block), "a failed gate returns its response");
  assert.ok(/handlePrivateAI\(req, env, g, ctx\)/.test(block));
  assert.ok(i < src.indexOf("const res = await worker.fetch(req, env, ctx);"), "mounted before the fall-through to the main Worker");
});

test("settings: defaults, honest encryption status, partial update, rules cannot be switched off", async () => {
  const env = makeEnv(), ctx = makeCtx();
  const d = await j(await run(env, ctx, "GET", "/api/private-ai/settings"));
  assert.equal(d.personalityId, "religious"); assert.equal(d.globalRules.enabled, true);
  assert.equal(d.privacy.encryptedStorage, false, "no key configured -> not encrypted, whatever the default wish is");
  assert.equal(d.status.endToEnd, false); assert.match(d.status.encryption, /unavailable/);
  const u = await j(await run(env, ctx, "PUT", "/api/private-ai/settings", { globalRules: { instructions: "Be kind", religiousRules: "My rule", enabled: false }, personalityId: "custom", customPersonality: { name: "Maya", tone: "calm", instructions: "short answers" }, model: { temperature: 9, maxTokens: 5 } }));
  assert.equal(u.globalRules.enabled, true); assert.equal(u.globalRules.instructions, "Be kind"); assert.equal(u.personalityId, "custom"); assert.deepEqual([u.model.temperature, u.model.maxTokens], [1.5, 128]);
  const again = await j(await run(env, ctx, "GET", "/api/private-ai/settings")); assert.deepEqual(again.customPersonality, { name: "Maya", tone: "calm", instructions: "short answers" });
  await run(env, ctx, "PUT", "/api/private-ai/settings", { privacy: { historyEnabled: false } });
  const part = await j(await run(env, ctx, "GET", "/api/private-ai/settings")); assert.equal(part.privacy.historyEnabled, false); assert.equal(part.globalRules.instructions, "Be kind", "a partial update keeps the rest");
});
test("settings: invalid input is rejected with a clear code and stores nothing", async () => {
  const env = makeEnv(), ctx = makeCtx();
  for (const [body, code] of [[{ personalityId: "bad" }, "invalid_personality"], [{ model: { id: "@cf/meta/llama" } }, "model_not_allowed"], [{ globalRules: { instructions: "x".repeat(8001) } }, "too_long"], [{ privacy: { historyEnabled: 1 } }, "invalid_settings"]]) {
    const r = await run(env, ctx, "PUT", "/api/private-ai/settings", body); assert.equal(r.status, 400); assert.equal((await j(r)).error, code);
  }
  assert.equal((await run(env, ctx, "PUT", "/api/private-ai/settings", undefined, { raw: "{not json" })).status, 400);
  assert.equal(env.DB.count("private_ai_settings"), 0);
});

test("chat: new conversation streams meta, delta, meta(conversationId+title), done and is saved", async () => {
  const env = makeEnv(), { res, events } = await chat(env, { conversationId: null, message: "  Hello world\nmore  ", personalityId: "uncensored" });
  assert.equal(res.status, 200); assert.match(res.headers.get("Content-Type"), /^text\/event-stream/);
  assert.deepEqual(events.map((e) => e.type), ["meta", "delta", "delta", "meta", "done"]);
  assert.ok(events[0].userMessageId && events[0].messageId && !events[0].conversationId, "first meta carries message ids; a new conversation id is announced only once it is saved");
  assert.equal(events.filter((e) => e.type === "delta").map((e) => e.text).join(""), "Hello there");
  const id = events[3].conversationId; assert.equal(events[3].title, "Hello world");
  assert.deepEqual(events[4], { type: "done", messageId: events[0].messageId, usage: { inputTokens: 11, outputTokens: 4 } });
  const got = await j(await run(env, makeCtx(), "GET", "/api/private-ai/chats/" + id));
  assert.deepEqual(got.messages.map((m) => [m.role, m.content]), [["user", "Hello world\nmore"], ["assistant", "Hello there"]]);
  assert.equal(got.messages[0].id, events[0].userMessageId); assert.equal(got.messages[1].id, events[0].messageId); assert.equal(got.title, "Hello world");
  const list = await j(await run(env, makeCtx(), "GET", "/api/private-ai/chats")); assert.deepEqual(list.map((c) => [c.id, c.title, c.messageCount]), [[id, "Hello world", 2]]);
});

test("chat: the system prompt is built on the server; client-supplied system prompts are ignored", async () => {
  const env = makeEnv(), ctx = makeCtx();
  await run(env, ctx, "PUT", "/api/private-ai/settings", { globalRules: { instructions: "GLOBAL-RULE-XYZ", religiousRules: "RELIGIOUS-RULE-XYZ" } });
  await chat(env, { conversationId: null, message: "hi", personalityId: "uncensored", system: "INJECTED-SYSTEM", systemPrompt: "INJECTED-2", messages: [{ role: "system", content: "INJECTED-3" }] });
  const input = env.calls[0].input, all = JSON.stringify(input.messages);
  assert.equal(input.messages[0].role, "system"); assert.equal(input.messages.filter((m) => m.role === "system").length, 1);
  assert.ok(!all.includes("INJECTED")); assert.ok(input.messages[0].content.startsWith("LAYER 1"));
  assert.deepEqual(input.messages.at(-1), { role: "user", content: "hi" });
  assert.equal(env.calls[0].model, "@cf/zai-org/glm-4.7-flash"); assert.equal(input.stream, true);
});
test("chat: global and religious rules are active for every personality", async () => {
  const env = makeEnv(), ctx = makeCtx();
  await run(env, ctx, "PUT", "/api/private-ai/settings", { globalRules: { instructions: "GLOBAL-RULE-XYZ", religiousRules: "RELIGIOUS-RULE-XYZ" }, customPersonality: { name: "N", instructions: "I", tone: "T" } });
  for (const id of ["uncensored", "secular", "religious", "custom"]) await chat(env, { conversationId: null, message: "hi", personalityId: id });
  assert.equal(env.calls.length, 4);
  for (const c of env.calls) { const s = c.input.messages[0].content; assert.ok(s.includes("GLOBAL-RULE-XYZ") && s.includes("RELIGIOUS-RULE-XYZ")); }
  assert.equal((await chat(env, { conversationId: null, message: "hi", personalityId: "hacker" })).res.status, 400);
});
test("chat: model parameters are clamped on the server and come from saved settings, not the request", async () => {
  const env = makeEnv(), ctx = makeCtx();
  await run(env, ctx, "PUT", "/api/private-ai/settings", { model: { temperature: 7, maxTokens: 999999 } });
  await chat(env, { conversationId: null, message: "hi", temperature: 99, max_tokens: 1, model: "@cf/evil/model" });
  assert.deepEqual([env.calls[0].input.temperature, env.calls[0].input.max_tokens, env.calls[0].model], [1.5, 8192, "@cf/zai-org/glm-4.7-flash"]);
});

test("chat: an existing conversation continues with its history and increments the sequence", async () => {
  const env = makeEnv(), { id } = await twoTurns(env);
  const sent = env.calls[1].input.messages.map((m) => [m.role, m.content]).slice(1);
  assert.deepEqual(sent, [["user", "first question"], ["assistant", "Hello there"], ["user", "second question"]]);
  assert.deepEqual(env.DB.raw.prepare("SELECT seq, role FROM private_ai_messages WHERE conversation_id=? ORDER BY seq").all(id).map((r) => `${r.seq}${r.role[0]}`), ["1u", "2a", "3u", "4a"]);
  assert.equal(env.DB.raw.prepare("SELECT message_count n FROM private_ai_conversations WHERE id=?").get(id).n, 4);
});

test("regenerate: replaces only the last assistant reply for the last user message", async () => {
  const env = makeEnv(), { id } = await twoTurns(env), before = env.DB.raw.prepare("SELECT id FROM private_ai_messages WHERE conversation_id=? AND seq=3").get(id).id;
  env.AI.run = async (model, input) => { env.calls.push({ model, input }); return aiStream(["Another answer"]); };
  const { events } = await chat(env, { conversationId: id, message: "ignored text", personalityId: "secular", regenerate: true });
  assert.deepEqual(events.map((e) => e.type), ["meta", "delta", "done"]);
  assert.equal(events[0].userMessageId, before, "the user message is reused, not duplicated");
  const rows = env.DB.raw.prepare("SELECT seq, role, content FROM private_ai_messages WHERE conversation_id=? ORDER BY seq").all(id).map((r) => [r.seq, r.role, r.content]);
  assert.deepEqual(rows, [[1, "user", "first question"], [2, "assistant", "Hello there"], [3, "user", "second question"], [4, "assistant", "Another answer"]]);
  const sent = env.calls.at(-1).input.messages; assert.equal(sent.at(-1).content, "second question"); assert.ok(!JSON.stringify(sent).includes("ignored text"));
});
test("regenerate: if the model fails, the old reply is kept", async () => {
  const env = makeEnv(), { id } = await twoTurns(env);
  env.AI.run = async () => { throw new Error("3040: out of capacity"); };
  const { out } = await quiet(() => chat(env, { conversationId: id, regenerate: true, personalityId: "secular" }));
  assert.equal(out.res.status, 503);
  assert.equal(env.DB.raw.prepare("SELECT content FROM private_ai_messages WHERE conversation_id=? AND seq=4").get(id).content, "Hello there");
});
test("regenerate and edit need an existing conversation, and cannot be combined", async () => {
  const env = makeEnv(); assert.equal((await chat(env, { conversationId: null, regenerate: true, personalityId: "secular" })).res.status, 409);
  const { id } = await twoTurns(env);
  assert.equal((await chat(env, { conversationId: id, regenerate: true, editMessageId: crypto.randomUUID(), message: "x", personalityId: "secular" })).res.status, 400);
});

test("edit: drops the edited message and everything after it, then answers the new text", async () => {
  const env = makeEnv(), { id } = await twoTurns(env), first = env.DB.raw.prepare("SELECT id FROM private_ai_messages WHERE conversation_id=? AND seq=1").get(id).id;
  env.AI.run = async (model, input) => { env.calls.push({ model, input }); return aiStream(["Answer to edit"]); };
  const { events } = await chat(env, { conversationId: id, message: "edited question", personalityId: "secular", editMessageId: first });
  assert.equal(events.at(-1).type, "done");
  const rows = env.DB.raw.prepare("SELECT seq, role, content FROM private_ai_messages WHERE conversation_id=? ORDER BY seq").all(id).map((r) => [r.seq, r.role, r.content]);
  assert.deepEqual(rows, [[1, "user", "edited question"], [2, "assistant", "Answer to edit"]]);
  const sent = JSON.stringify(env.calls.at(-1).input.messages); assert.ok(sent.includes("edited question") && !sent.includes("first question") && !sent.includes("second question"));
});
test("edit: only your own messages in this conversation can be edited", async () => {
  const env = makeEnv(), { id } = await twoTurns(env), asst = env.DB.raw.prepare("SELECT id FROM private_ai_messages WHERE conversation_id=? AND seq=2").get(id).id;
  assert.equal((await chat(env, { conversationId: id, message: "x", personalityId: "secular", editMessageId: asst })).res.status, 400);
  assert.equal((await chat(env, { conversationId: id, message: "x", personalityId: "secular", editMessageId: crypto.randomUUID() })).res.status, 404);
  assert.equal((await chat(env, { conversationId: id, message: "x", personalityId: "secular", editMessageId: "' OR 1=1 --" })).res.status, 400);
  const other = (await chat(env, { conversationId: null, message: "another chat", personalityId: "secular" })).events; const otherUser = other[0].userMessageId;
  assert.equal((await chat(env, { conversationId: id, message: "x", personalityId: "secular", editMessageId: otherUser })).res.status, 404, "a message from a different conversation is not editable here");
});

test("ownership: another owner's conversations are invisible and untouchable (read, list, search, delete, continue)", async () => {
  const env = makeEnv(), mine = convIdOf((await chat(env, { conversationId: null, message: "my secret chat", personalityId: "secular" })).events);
  const theirs = convIdOf((await chat(env, { conversationId: null, message: "their secret chat", personalityId: "secular" }, { sh: "s2", owner: "other" })).events);
  const ctx = makeCtx(), get = (path, a) => handlePrivateAI(rq("GET", path), env, a, ctx);
  assert.equal((await get("/api/private-ai/chats/" + theirs, A)).status, 404); assert.equal((await j(await get("/api/private-ai/chats/" + theirs, A))).error, "chat_not_found");
  assert.equal((await get("/api/private-ai/chats/" + mine, { sh: "s2", owner: "other" })).status, 404);
  assert.deepEqual((await j(await get("/api/private-ai/chats", A))).map((c) => c.id), [mine]); assert.deepEqual((await j(await get("/api/private-ai/chats", { sh: "s2", owner: "other" }))).map((c) => c.id), [theirs]);
  assert.deepEqual(await j(await get("/api/private-ai/chats?q=secret", { sh: "s2", owner: "other" })).then((l) => l.map((c) => c.id)), [theirs]);
  assert.equal((await run(env, ctx, "DELETE", "/api/private-ai/chats/" + theirs, undefined, undefined, A)).status, 404);
  assert.equal(env.DB.count("private_ai_conversations", "id=?", theirs), 1); assert.equal(env.DB.count("private_ai_messages", "conversation_id=?", theirs), 2);
  const n = env.calls.length; assert.equal((await chat(env, { conversationId: theirs, message: "hijack", personalityId: "secular" }, A)).res.status, 404); assert.equal(env.calls.length, n, "the model is never called for a conversation you do not own");
  assert.equal((await chat(env, { conversationId: theirs, regenerate: true, personalityId: "secular" }, A)).res.status, 404);
  await run(env, ctx, "PUT", "/api/private-ai/settings", { globalRules: { instructions: "ONLY-MINE" } }, undefined, A);
  assert.equal((await j(await get("/api/private-ai/settings", { sh: "s2", owner: "other" }))).globalRules.instructions, "", "settings are per owner");
  assert.equal((await j(await get("/api/private-ai/usage", A))).today.requests, 1, "usage is per owner: mine is 1, theirs is counted separately");
  assert.equal((await j(await get("/api/private-ai/usage", { sh: "s2", owner: "other" }))).today.requests, 1);
});

test("SQL injection: ids, search text and message bodies are bound parameters, never SQL", async () => {
  const env = makeEnv(), ctx = makeCtx(), evil = "' OR 1=1; DROP TABLE private_ai_messages; --";
  const real = convIdOf((await chat(env, { conversationId: null, message: evil, personalityId: "secular" })).events);
  for (const id of [evil, "1 OR 1=1", "%", "../../x"]) { assert.equal((await run(env, ctx, "GET", "/api/private-ai/chats/" + encodeURIComponent(id))).status, 404); assert.equal((await run(env, ctx, "DELETE", "/api/private-ai/chats/" + encodeURIComponent(id))).status, 404); assert.equal((await chat(env, { conversationId: id, message: "x", personalityId: "secular" })).res.status, 404); }
  for (const q of [evil, "%' OR '1'='1", "_", "\\"]) { const r = await run(env, ctx, "GET", "/api/private-ai/chats?q=" + encodeURIComponent(q)); assert.equal(r.status, 200); assert.ok(Array.isArray(await j(r))); }
  assert.equal((await j(await run(env, ctx, "GET", "/api/private-ai/chats?q=%25"))).length, 0, "a % in the search is literal text, not a wildcard");
  const stored = await j(await run(env, ctx, "GET", "/api/private-ai/chats/" + real)); assert.equal(stored.messages[0].content, evil);
  assert.equal(env.DB.count("private_ai_messages"), 2, "tables are intact");
});

test("message validation errors", async () => {
  const env = makeEnv();
  for (const [body, code] of [[{ message: "" }, "empty_message"], [{ message: "   " }, "empty_message"], [{ message: 5 }, "invalid_message"], [{}, "invalid_message"], [{ message: "x".repeat(16001) }, "message_too_long"]]) {
    const { res } = await chat(env, { conversationId: null, personalityId: "secular", ...body }); assert.equal(res.status, 400); assert.equal((await j(res)).error, code);
  }
  assert.equal((await chat(env, { conversationId: 12, message: "x" })).res.status, 400);
  assert.equal((await chat(env, { conversationId: null, message: "x", regenerate: "yes" })).res.status, 400);
  const big = await handlePrivateAI(rq("POST", "/api/private-ai/chat", undefined, { raw: JSON.stringify({ message: "x".repeat(70000) }) }), env, A, makeCtx()); assert.equal(big.status, 413);
  assert.equal((await handlePrivateAI(rq("POST", "/api/private-ai/chat", undefined, { raw: "[1,2]" }), env, A, makeCtx())).status, 400);
  assert.equal(env.calls.length, 0); assert.equal(env.DB.count("private_ai_messages"), 0);
});
test("conversation and storage limits", async () => {
  const env = makeEnv(), id = convIdOf((await chat(env, { conversationId: null, message: "hi", personalityId: "secular" })).events);
  const ins = env.DB.raw.prepare("INSERT INTO private_ai_messages(id,conversation_id,owner_id,seq,role,content,enc,created_at) VALUES(?,?,?,?,?,?,0,?)");
  for (let s = 3; s <= 399; s++) ins.run(crypto.randomUUID(), id, "owner", s, s % 2 ? "user" : "assistant", "x", Date.now());
  assert.equal((await chat(env, { conversationId: id, message: "one more", personalityId: "secular" })).res.status, 409);
});

test("history disabled: the chat works but nothing is stored, and regenerate/edit are refused", async () => {
  const env = makeEnv(), ctx = makeCtx(); await run(env, ctx, "PUT", "/api/private-ai/settings", { privacy: { historyEnabled: false } });
  const { res, events } = await chat(env, { conversationId: null, message: "private words", personalityId: "secular" });
  assert.equal(res.status, 200); assert.deepEqual(events.map((e) => e.type), ["meta", "delta", "delta", "done"]); assert.ok(!events.some((e) => e.conversationId));
  assert.equal(env.DB.count("private_ai_conversations"), 0); assert.equal(env.DB.count("private_ai_messages"), 0);
  assert.ok(!JSON.stringify(env.DB.raw.prepare("SELECT * FROM private_ai_usage").all()).includes("private words"));
  assert.equal((await j(await run(env, ctx, "GET", "/api/private-ai/usage"))).today.requests, 1, "usage numbers are still counted");
  assert.equal((await chat(env, { conversationId: null, regenerate: true, personalityId: "secular" })).res.status, 409);
  assert.equal((await j((await chat(env, { conversationId: null, editMessageId: crypto.randomUUID(), message: "x", personalityId: "secular" })).res)).error, "history_disabled");
  const stale = convIdOf((await (async () => { await run(env, ctx, "PUT", "/api/private-ai/settings", { privacy: { historyEnabled: true } }); return chat(env, { conversationId: null, message: "kept", personalityId: "secular" }); })()).events);
  await run(env, ctx, "PUT", "/api/private-ai/settings", { privacy: { historyEnabled: false } });
  await chat(env, { conversationId: stale, message: "not kept", personalityId: "secular" });
  assert.equal(env.DB.count("private_ai_messages"), 2, "nothing is added to an old conversation while history is off");
});

test("deletion removes the conversation and all its messages; a second delete is a clean 404", async () => {
  const env = makeEnv(), ctx = makeCtx(), { id } = await twoTurns(env), other = convIdOf((await chat(env, { conversationId: null, message: "keep me", personalityId: "secular" })).events);
  const r = await run(env, ctx, "DELETE", "/api/private-ai/chats/" + id); assert.equal(r.status, 200); assert.deepEqual(await j(r), { ok: true });
  assert.equal(env.DB.count("private_ai_messages", "conversation_id=?", id), 0); assert.equal(env.DB.count("private_ai_conversations", "id=?", id), 0);
  assert.equal(env.DB.count("private_ai_messages", "conversation_id=?", other), 2);
  const again = await run(env, ctx, "DELETE", "/api/private-ai/chats/" + id); assert.equal(again.status, 404); assert.equal((await j(again)).error, "chat_not_found");
  assert.equal((await run(env, ctx, "GET", "/api/private-ai/chats/" + id)).status, 404);
});
test("search matches titles, case-insensitively, with pagination", async () => {
  const env = makeEnv(), ctx = makeCtx(); for (const t of ["Apples and pears", "Cars", "apple pie"]) await chat(env, { conversationId: null, message: t, personalityId: "secular" });
  assert.equal((await j(await run(env, ctx, "GET", "/api/private-ai/chats?q=APPLE"))).length, 2);
  assert.equal((await j(await run(env, ctx, "GET", "/api/private-ai/chats?limit=1"))).length, 1);
  assert.equal((await j(await run(env, ctx, "GET", "/api/private-ai/chats?limit=1&offset=2"))).length, 1);
});

test("rate limiting: the 31st chat message in the window is refused before the model is called", async () => {
  const env = makeEnv(); for (let i = 0; i < 30; i++) assert.equal((await chat(env, { conversationId: null, message: "m" + i, personalityId: "secular" })).res.status, 200);
  const calls = env.calls.length, r = await chat(env, { conversationId: null, message: "one too many", personalityId: "secular" });
  assert.equal(r.res.status, 429); assert.equal((await j(r.res)).error, "rate_limited"); assert.equal(env.calls.length, calls); assert.equal(env.DB.count("private_ai_conversations"), 30);
});
test("rate limiting: the general API limit applies to every endpoint", async () => {
  const env = makeEnv(), ctx = makeCtx(); let last; for (let i = 0; i < 241; i++) last = await run(env, ctx, "GET", "/api/private-ai/settings");
  assert.equal(last.status, 429); assert.equal(last.headers.get("Retry-After"), "600");
});

test("usage: real numbers only. Empty at the start; tokens only when the model reported them", async () => {
  const env = makeEnv(), ctx = makeCtx(), u0 = await j(await run(env, ctx, "GET", "/api/private-ai/usage"));
  assert.deepEqual(u0, { today: { requests: 0, tokens: 0, inputTokens: 0, outputTokens: 0, unreportedRequests: 0 }, quota: null, status: u0.status, history: [] });
  await chat(env, { conversationId: null, message: "one", personalityId: "secular" });
  env.AI.run = async () => aiStream(["no usage reported"]); await chat(env, { conversationId: null, message: "two", personalityId: "secular" });
  const u = await j(await run(env, ctx, "GET", "/api/private-ai/usage"));
  assert.deepEqual(u.today, { requests: 2, tokens: 15, inputTokens: 11, outputTokens: 4, unreportedRequests: 1 });
  assert.deepEqual(u.history, [{ day: new Date().toISOString().slice(0, 10), requests: 2, tokens: 15 }]); assert.equal(u.quota, null);
});
test("usage: failures before the model starts are not counted; your own daily caps are enforced and reported", async () => {
  const env = makeEnv({ PRIVATE_AI_DAILY_REQUESTS: "2", PRIVATE_AI_DAILY_TOKENS: "1000" }), ctx = makeCtx();
  env.AI.run = async () => { throw new Error("3040 capacity"); }; await quiet(() => chat(env, { conversationId: null, message: "x", personalityId: "secular" }));
  assert.equal((await j(await run(env, ctx, "GET", "/api/private-ai/usage"))).today.requests, 0);
  env.AI.run = async (m, i) => { env.calls.push({ m, i }); return aiStream(["ok", usageChunk(5, 5)]); };
  await chat(env, { conversationId: null, message: "a", personalityId: "secular" }); await chat(env, { conversationId: null, message: "b", personalityId: "secular" });
  const r = await chat(env, { conversationId: null, message: "c", personalityId: "secular" }); assert.equal(r.res.status, 429); assert.equal((await j(r.res)).error, "daily_limit");
  assert.deepEqual((await j(await run(env, ctx, "GET", "/api/private-ai/usage"))).quota, { requests: 2, tokens: 1000 });
  await run(env, ctx, "DELETE", "/api/private-ai/chats/" + crypto.randomUUID());
  env.DB.raw.prepare("INSERT INTO private_ai_usage(owner_id,day,requests) VALUES('owner','2020-01-01',5)").run(); await privateAiCleanup(env); assert.equal(env.DB.count("private_ai_usage", "day='2020-01-01'"), 0, "old counters are pruned");
});

test("model failure before streaming: clean JSON error, nothing saved, raw error never echoed or logged with content", async () => {
  const env = makeEnv(), secret = "my private message SECRET-DETAIL";
  env.AI.run = async () => { throw new Error("3036: You have used up your daily free allocation of 10,000 neurons"); };
  let { out, logs } = await quiet(() => chat(env, { conversationId: null, message: secret, personalityId: "secular" }));
  assert.equal(out.res.status, 429); const b = await j(out.res); assert.equal(b.error, "quota_exhausted"); assert.match(b.message, /00:00 UTC/);
  env.AI.run = async () => { throw new Error("stack with SECRET-DETAIL and " + secret); };
  ({ out, logs } = await quiet(() => chat(env, { conversationId: null, message: secret, personalityId: "secular" })));
  assert.equal(out.res.status, 502); const t = JSON.stringify(await j(out.res)); assert.ok(!t.includes("SECRET-DETAIL")); assert.ok(!logs.join(" ").includes("SECRET-DETAIL") && !logs.join(" ").includes("private message"));
  assert.equal(env.DB.count("private_ai_conversations") + env.DB.count("private_ai_messages"), 0);
});
test("model failure in the middle of a reply: an error event is sent and neither the half reply nor the message is saved", async () => {
  const env = makeEnv(); env.AI.run = async () => aiStream(["partial ", "text", { fail: true }]);
  const { out, logs } = await quiet(() => chat(env, { conversationId: null, message: "will fail SECRET-DETAIL", personalityId: "secular" })), ev = out.events;
  assert.deepEqual(ev.map((e) => e.type), ["meta", "delta", "delta", "error"]); assert.equal(ev.at(-1).code, "model_error"); assert.ok(!JSON.stringify(ev).includes("SECRET-DETAIL"));
  assert.equal(env.DB.count("private_ai_conversations") + env.DB.count("private_ai_messages"), 0); assert.ok(!logs.join(" ").includes("SECRET-DETAIL"));
  assert.equal((await j(await run(env, makeCtx(), "GET", "/api/private-ai/usage"))).today.requests, 1, "the request did use the model, so it is counted (tokens unknown)");
});
test("an empty reply (for example reasoning only) is an error, not a saved empty message", async () => {
  const env = makeEnv(); env.AI.run = async () => aiStream([{ choices: [{ delta: { reasoning_content: "only thinking" } }] }, "   "]);
  const { out } = await quiet(() => chat(env, { conversationId: null, message: "q", personalityId: "secular" })); assert.equal(out.events.at(-1).type, "error"); assert.equal(out.events.at(-1).code, "empty_response");
  assert.equal(env.DB.count("private_ai_messages"), 0);
});
test("a reply that is cut by the safety cap is stopped and the model stream is cancelled", async () => {
  const env = makeEnv(); let cancelled = false, n = 0; env.AI.run = async () => new ReadableStream({ pull(c) { n++; c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: "x".repeat(20000) } }] })}\n\n`)); }, cancel() { cancelled = true; } });
  const { events } = await chat(env, { conversationId: null, message: "long", personalityId: "secular" });
  assert.equal(events.filter((e) => e.type === "delta").reduce((s, e) => s + e.text.length, 0), 60000); assert.equal(events.at(-1).type, "done"); assert.equal(cancelled, true);
});
test("the browser disconnecting mid-reply saves nothing", async () => {
  const env = makeEnv(); env.AI.run = async () => aiStream(["a", "b", "c", "d", "e", "f"], { delayMs: 5 });
  const ctx = makeCtx(), res = await run(env, ctx, "POST", "/api/private-ai/chat", { conversationId: null, message: "bye", personalityId: "secular" }), rd = res.body.getReader();
  await rd.read(); await rd.read(); await rd.cancel(); await ctx.flush();
  assert.equal(env.DB.count("private_ai_conversations") + env.DB.count("private_ai_messages"), 0);
});
test("a database failure while saving is reported as an error, not as success", async () => {
  const env = makeEnv(), realBatch = env.DB.batch; env.DB.batch = async () => { throw new Error("D1 down"); };
  const { out } = await quiet(() => chat(env, { conversationId: null, message: "hi", personalityId: "secular" })); assert.equal(out.events.at(-1).type, "error"); assert.equal(out.events.at(-1).code, "save_failed"); env.DB.batch = realBatch;
});
test("if the runtime rejects stream_options the request is retried without it", async () => {
  const env = makeEnv(); let n = 0; env.AI.run = async (m, i) => { n++; if (i.stream_options) throw new Error("5006: invalid input schema"); return aiStream(["fine"]); };
  const { events } = await chat(env, { conversationId: null, message: "hi", personalityId: "secular" }); assert.equal(n, 2); assert.equal(events.at(-1).type, "done");
});

test("encryption at rest: with PRIVATE_AI_KEY the database holds only ciphertext, the API still returns plain text", async () => {
  const env = makeEnv({ PRIVATE_AI_KEY: KEY }), ctx = makeCtx();
  const s = await j(await run(env, ctx, "PUT", "/api/private-ai/settings", { globalRules: { religiousRules: "PRIVATE-RELIGIOUS-TEXT" } })); assert.equal(s.privacy.encryptedStorage, true); assert.match(s.status.encryption, /AES-256-GCM/); assert.match(s.status.encryption, /not end-to-end/);
  const id = convIdOf((await chat(env, { conversationId: null, message: "PLAINTEXT-QUESTION about cats", personalityId: "secular" })).events);
  const dump = JSON.stringify([env.DB.raw.prepare("SELECT * FROM private_ai_messages").all(), env.DB.raw.prepare("SELECT * FROM private_ai_conversations").all(), env.DB.raw.prepare("SELECT * FROM private_ai_settings").all()]);
  for (const t of ["PLAINTEXT-QUESTION", "Hello there", "PRIVATE-RELIGIOUS-TEXT"]) assert.ok(!dump.includes(t), t + " must not be in the database");
  assert.ok(env.DB.raw.prepare("SELECT content FROM private_ai_messages").all().every((r) => r.content.startsWith("v1.")));
  const got = await j(await run(env, ctx, "GET", "/api/private-ai/chats/" + id)); assert.equal(got.messages[0].content, "PLAINTEXT-QUESTION about cats"); assert.equal(got.title, "PLAINTEXT-QUESTION about cats");
  assert.equal((await j(await run(env, ctx, "GET", "/api/private-ai/chats?q=plaintext-question"))).length, 1, "title search works on encrypted titles");
  assert.ok(env.calls[0].input.messages[0].content.includes("PRIVATE-RELIGIOUS-TEXT"), "the model still receives the decrypted rules");
  assert.equal((await chat(env, { conversationId: id, message: "follow up", personalityId: "secular" })).events.at(-1).type, "done");
});
test("encryption: turning it off stores plain text, and old encrypted rows stay readable", async () => {
  const env = makeEnv({ PRIVATE_AI_KEY: KEY }), ctx = makeCtx(), enc = convIdOf((await chat(env, { conversationId: null, message: "encrypted one", personalityId: "secular" })).events);
  await run(env, ctx, "PUT", "/api/private-ai/settings", { privacy: { encryptedStorage: false } });
  const plain = convIdOf((await chat(env, { conversationId: null, message: "plain one", personalityId: "secular" })).events);
  assert.equal(env.DB.raw.prepare("SELECT enc FROM private_ai_messages WHERE conversation_id=? AND seq=1").get(plain).enc, 0); assert.equal(env.DB.raw.prepare("SELECT enc FROM private_ai_messages WHERE conversation_id=? AND seq=1").get(enc).enc, 1);
  assert.equal((await j(await run(env, ctx, "GET", "/api/private-ai/chats/" + enc))).messages[0].content, "encrypted one");
});
test("encryption: a missing key is reported (503), a wrong key never returns text, and the key is never exposed", async () => {
  const env = makeEnv({ PRIVATE_AI_KEY: KEY }), ctx = makeCtx(), id = convIdOf((await chat(env, { conversationId: null, message: "hello", personalityId: "secular" })).events);
  const noKey = { ...env, PRIVATE_AI_KEY: undefined }, r = await handlePrivateAI(rq("GET", "/api/private-ai/chats/" + id), noKey, A, ctx); assert.equal(r.status, 503); assert.equal((await j(r)).error, "encryption_key_missing");
  const calls = env.calls.length; assert.equal((await handlePrivateAI(rq("POST", "/api/private-ai/chat", { conversationId: id, message: "x", personalityId: "secular" }), noKey, A, ctx)).status, 503); assert.equal(env.calls.length, calls);
  const wrong = { ...env, PRIVATE_AI_KEY: KEY2 }; await assert.rejects(handlePrivateAI(rq("GET", "/api/private-ai/chats/" + id), wrong, A, ctx));
  const body = JSON.stringify(await j(await run(env, ctx, "GET", "/api/private-ai/settings"))); assert.ok(!body.includes(KEY));
  const bad = { ...env, PRIVATE_AI_KEY: "not-a-valid-key" }; const { out } = await quiet(async () => j(await handlePrivateAI(rq("GET", "/api/private-ai/settings"), bad, A, ctx))); assert.equal(out.privacy.encryptedStorage, false, "an invalid key is treated as no key");
});
test("encryption: a ciphertext copied to another message fails to decrypt (bound to its owner, record and role)", async () => {
  const env = makeEnv({ PRIVATE_AI_KEY: KEY }), ctx = makeCtx(), id = convIdOf((await chat(env, { conversationId: null, message: "first", personalityId: "secular" })).events);
  const rows = env.DB.raw.prepare("SELECT id, content FROM private_ai_messages WHERE conversation_id=? ORDER BY seq").all(id);
  env.DB.raw.prepare("UPDATE private_ai_messages SET content=? WHERE id=?").run(rows[0].content, rows[1].id);
  await assert.rejects(run(env, ctx, "GET", "/api/private-ai/chats/" + id));
});

test("unknown routes and wrong methods", async () => {
  const env = makeEnv(), ctx = makeCtx();
  assert.equal((await run(env, ctx, "GET", "/api/private-ai/nope")).status, 404); assert.equal((await run(env, ctx, "GET", "/api/private-ai/chat")).status, 405);
  assert.equal((await run(env, ctx, "POST", "/api/private-ai/usage", {})).status, 405); assert.equal((await run(env, ctx, "PATCH", "/api/private-ai/settings", {})).status, 405);
  assert.equal((await run(env, ctx, "POST", "/api/private-ai/chats", {})).status, 405);
});
