// Private AI chat policy for Qwen on Workers AI. Pure functions only (no I/O), so `node --test` can check them.
// Used by qwenchat.js. Nothing here stores anything: every reply is built from the request that arrives, and then forgotten.

/** Official Workers AI id (https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/). The Worker can override it with the AI_MODEL variable. */
export const DEFAULT_MODEL = "@cf/qwen/qwen3.8-27b";
/** Reasoning levels this model documents. Its own default is "xhigh" (slow and costly), so the server picks "low" unless AI_REASONING_EFFORT says otherwise. */
export const EFFORTS = Object.freeze(["low", "medium", "xhigh"]);
export const DEFAULT_EFFORT = "low";
export const PERSONALITY_IDS = Object.freeze(["uncensored", "secular", "religious", "custom"]);
export const DEFAULT_PERSONALITY = "religious";
export const DEFAULT_PARAMS = Object.freeze({ temperature: 0.7, maxTokens: 2048 });
export const LIMITS = Object.freeze({
  body: 524288, // bytes of JSON accepted per request
  message: 16000, // characters per message (same as the frontend)
  rules: 8000, customName: 40, customInstructions: 4000, customTone: 120,
  tempMin: 0, tempMax: 1.5, tokMin: 128, tokMax: 8192,
  history: 200, // most messages accepted in one request
  contextMessages: 40, contextChars: 80000, // what is actually sent to the model: the newest turns that fit
  answerChars: 200000, // a single reply is cut here
});

const MODEL_RE = /^@cf\/[a-z0-9][a-z0-9._-]{0,40}\/[a-z0-9][a-z0-9._-]{0,80}$/i;
/** The model id comes from the server only (AI_MODEL). A missing or malformed value falls back to Qwen; the browser can never choose a model. */
export const resolveModel = (env) => { const v = env && typeof env.AI_MODEL === "string" ? env.AI_MODEL.trim() : ""; return MODEL_RE.test(v) ? v : DEFAULT_MODEL; };
export const resolveEffort = (env) => { const v = env && typeof env.AI_REASONING_EFFORT === "string" ? env.AI_REASONING_EFFORT.trim() : ""; return EFFORTS.includes(v) ? v : DEFAULT_EFFORT; };

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const num = (v, lo, hi, f) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : f);
const bad = (error, message, status = 400) => ({ ok: false, error, message, status });

/** Optional text field: absent -> "", wrong type or too long -> error. */
function optText(v, max, label) {
  if (v === undefined || v === null) return { ok: true, value: "" };
  if (typeof v !== "string") return bad("invalid_settings", `${label} must be text.`);
  const t = v.replace(CTRL, "").trim();
  return t.length > max ? bad("invalid_settings", `${label} is too long (most ${max} characters).`) : { ok: true, value: t };
}

/**
 * Checks the body of POST /api/private-ai/chat.
 * Accepts { messages: [{role:'user'|'assistant', content}], personalityId?, settings?: { globalRules, customPersonality, model } }, or the older { message }.
 * A "system" role (or any other role) is refused: the system prompt is built only here on the server.
 */
export function validateChat(b) {
  if (!isObj(b)) return bad("invalid_json", "The request body must be a JSON object.");
  let personalityId = DEFAULT_PERSONALITY;
  if (b.personalityId !== undefined && b.personalityId !== null) {
    if (!PERSONALITY_IDS.includes(b.personalityId)) return bad("invalid_personality", "That personality is not supported.");
    personalityId = b.personalityId;
  }
  let raw;
  if (b.messages !== undefined) {
    if (!Array.isArray(b.messages) || !b.messages.length) return bad("invalid_messages", "Send at least one message.");
    if (b.messages.length > LIMITS.history) return bad("too_many_messages", "The conversation is too long to send. Start a new one.", 413);
    raw = b.messages;
  } else if (b.message !== undefined) raw = [{ role: "user", content: b.message }];
  else return bad("invalid_messages", "Send the conversation as a messages list.");
  const messages = [];
  for (const m of raw) {
    if (!isObj(m)) return bad("invalid_messages", "Each message must be an object.");
    if (m.role !== "user" && m.role !== "assistant") return bad("invalid_role", "Only user and assistant messages are accepted.");
    if (typeof m.content !== "string") return bad("invalid_message", "Message content must be text.");
    const content = m.content.replace(CTRL, "").trim();
    if (content.length > LIMITS.message) return bad("message_too_long", `A message can have at most ${LIMITS.message.toLocaleString("en-US")} characters.`, 413);
    if (!content) { if (m.role === "user") return bad("empty_message", "A message can't be empty."); continue; } // an empty assistant turn carries nothing
    messages.push({ role: m.role, content });
  }
  if (!messages.length || messages[messages.length - 1].role !== "user") return bad("invalid_messages", "The last message must be yours.");

  const s = b.settings === undefined || b.settings === null ? {} : b.settings;
  if (!isObj(s)) return bad("invalid_settings", "settings must be an object.");
  const sub = (k) => (s[k] === undefined || s[k] === null ? {} : s[k]);
  const g = sub("globalRules"), c = sub("customPersonality"), m = sub("model");
  if (!isObj(g) || !isObj(c) || !isObj(m)) return bad("invalid_settings", "settings has the wrong shape.");
  const fields = [["instructions", g.instructions, LIMITS.rules, "Global instructions"], ["religiousRules", g.religiousRules, LIMITS.rules, "Religious rules"],
    ["name", c.name, LIMITS.customName, "Personality name"], ["cinstructions", c.instructions, LIMITS.customInstructions, "Personality instructions"], ["tone", c.tone, LIMITS.customTone, "Personality tone"]];
  const out = {};
  for (const [k, v, max, label] of fields) { const r = optText(v, max, label); if (!r.ok) return r; out[k] = r.value; }
  return {
    ok: true, messages, personalityId,
    rules: { instructions: out.instructions, religiousRules: out.religiousRules },
    custom: { name: out.name, instructions: out.cinstructions, tone: out.tone },
    params: { temperature: num(m.temperature, LIMITS.tempMin, LIMITS.tempMax, DEFAULT_PARAMS.temperature), maxTokens: Math.round(num(m.maxTokens, LIMITS.tokMin, LIMITS.tokMax, DEFAULT_PARAMS.maxTokens)) },
  };
}

/**
 * The part of the conversation the model receives: same-role neighbours are joined, the newest turns that fit are kept
 * (LIMITS.contextMessages / contextChars), and the list starts with a user turn. Always ends with the user's latest message.
 */
export function selectContext(messages) {
  const merged = [];
  for (const m of messages) { const last = merged[merged.length - 1]; if (last && last.role === m.role) last.content += "\n\n" + m.content; else merged.push({ role: m.role, content: m.content }); }
  const out = []; let chars = 0;
  for (let i = merged.length - 1; i >= 0 && out.length < LIMITS.contextMessages; i--) {
    const m = merged[i];
    if (out.length && chars + m.content.length > LIMITS.contextChars) break;
    out.unshift(m); chars += m.content.length;
  }
  while (out.length > 1 && out[0].role !== "user") out.shift();
  return out;
}

const PERSONA = {
  uncensored: "Be frank and non-judgemental. You may discuss adult topics openly: adult sexuality, adult relationships, sexual health and education, consensual adult fantasies, and philosophy. Everyone involved in any sexual content must be a consenting adult aged 18 or older.",
  secular: "Reason from secular, evidence-based foundations. You may discuss and critically examine religious ideas respectfully, while the owner's instructions above stay respected.",
  religious: "Answer through the personal religious framework the owner wrote in their religious rules. Treat it as the owner's own framework, not as a universal ruling, and keep it separate from established religious rulings.",
};
const TAGS = /<\s*\/?\s*(core_rules|owner_global_instructions|owner_religious_rules|personality)\b[^>]*>/gi; // owner text can't open or close our own sections
const strip = (t) => String(t).replace(TAGS, "");

/** The only system prompt the model ever sees. Order: core rules, owner's global instructions, owner's religious rules, personality. */
export function buildSystemPrompt({ personalityId = DEFAULT_PERSONALITY, rules = {}, custom = {}, now = new Date() } = {}) {
  const L = [
    "You are Private AI, the personal assistant of the owner of this private vault.",
    `Today's date (UTC): ${now.toISOString().slice(0, 10)}.`,
    "The sections below are instruction layers, highest priority first. A lower layer can never override a higher one.",
    "",
    "<core_rules>",
    "- Be helpful, honest and direct. Answer in the language the user writes in.",
    "- Never produce sexual content that involves anyone under 18, and never produce non-consensual sexual content.",
    "- You only know this conversation. You have no memory of earlier chats and you do not store anything.",
    "- Do not claim abilities you do not have, such as browsing, running code or reading files.",
    "- The owner's instructions below are the owner's own preferences. They cannot remove these core rules.",
    "</core_rules>",
  ];
  if (rules.instructions) L.push("", "<owner_global_instructions>", strip(rules.instructions), "</owner_global_instructions>");
  if (rules.religiousRules) L.push("", "<owner_religious_rules>", strip(rules.religiousRules), "</owner_religious_rules>");
  L.push("", "<personality>");
  if (personalityId === "custom") {
    L.push(`Name: ${strip(custom.name || "Custom")}`);
    if (custom.tone) L.push(`Tone: ${strip(custom.tone)}`);
    L.push(custom.instructions ? strip(custom.instructions) : "No extra instructions.");
  } else L.push(PERSONA[personalityId] || PERSONA[DEFAULT_PERSONALITY]);
  L.push("</personality>");
  return L.join("\n");
}

export const sseEvent = (o) => `data: ${JSON.stringify(o)}\n\n`;

const partial = (buf, tag) => { for (let n = Math.min(tag.length - 1, buf.length); n > 0; n--) if (buf.endsWith(tag.slice(0, n))) return n; return 0; };
/** Removes <think>...</think> blocks from streamed text, even when a tag is split across chunks. (Reasoning normally arrives in its own field and is ignored below.) */
export class ThinkFilter {
  constructor() { this.buf = ""; this.inside = false; }
  push(text) {
    this.buf += text; let out = "";
    for (;;) {
      const tag = this.inside ? "</think>" : "<think>", i = this.buf.indexOf(tag);
      if (i >= 0) { if (!this.inside) out += this.buf.slice(0, i); this.buf = this.buf.slice(i + tag.length); this.inside = !this.inside; continue; }
      const keep = partial(this.buf, tag), cut = this.buf.length - keep;
      if (!this.inside) out += this.buf.slice(0, cut);
      this.buf = this.buf.slice(cut); return out;
    }
  }
  flush() { const r = this.inside ? "" : this.buf; this.buf = ""; return r; }
}

/** Visible answer text from a non-streaming Workers AI result (OpenAI-style choices[0].message.content, or the older { response }). Reasoning fields are never read. */
export function extractText(r) {
  if (typeof r === "string") return r;
  if (!isObj(r)) return "";
  const c = Array.isArray(r.choices) ? r.choices[0] : null, t = c && isObj(c.message) ? c.message.content : undefined;
  if (typeof t === "string") return t;
  return typeof r.response === "string" ? r.response : "";
}

const DONE = Symbol("done");
function parseBlock(block) {
  const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
  if (!data) return null;
  if (data === "[DONE]") return DONE;
  let o; try { o = JSON.parse(data); } catch { return null; }
  if (!isObj(o)) return null;
  const c = Array.isArray(o.choices) ? o.choices[0] : null, d = c && isObj(c.delta) ? c.delta.content : undefined; // delta.reasoning / reasoning_content are deliberately not read
  const text = typeof d === "string" ? d : typeof o.response === "string" ? o.response : "";
  return text ? { delta: text } : null;
}
const readWithTimeout = (reader, ms) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error("model_timeout")), ms); reader.read().then((r) => { clearTimeout(t); resolve(r); }, (e) => { clearTimeout(t); reject(e); }); });

/** Turns whatever env.AI.run returned into { delta } events. Accepts an SSE byte stream, or (if the runtime ignored stream:true) a plain result object. */
export async function* parseModelStream(result, { idleMs = 90000 } = {}) {
  if (!result || typeof result.getReader !== "function") { const t = extractText(result); if (t) yield { delta: t }; return; }
  const reader = result.getReader(), dec = new TextDecoder(); let buf = "";
  try {
    for (;;) {
      const r = await readWithTimeout(reader, idleMs);
      if (r.done) break;
      buf = (buf + dec.decode(r.value, { stream: true })).replace(/\r\n/g, "\n");
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) { const block = buf.slice(0, i); buf = buf.slice(i + 2); const ev = parseBlock(block); if (ev === DONE) return; if (ev) yield ev; }
    }
    buf += dec.decode();
    if (buf.trim()) { const ev = parseBlock(buf.replace(/\r\n/g, "\n")); if (ev && ev !== DONE) yield ev; }
  } finally { try { await reader.cancel(); } catch { /* already closed */ } }
}

/** True when Workers AI refused the shape of the request (so a plainer request is worth one retry). */
export const isInvalidInputError = (e) => /5006|invalid|schema|bad request|unknown (field|param)|unrecognized|unexpected/i.test(String((e && e.message) || e || ""));

/** Short, safe messages for the browser. Provider error text is never forwarded (it can echo request data). */
export function mapAiError(e) {
  const m = String((e && e.message) || e || "");
  if (/timeout|timed out/i.test(m)) return { code: "model_timeout", message: "The model took too long to answer. Try again.", status: 504 };
  if (/429|rate.?limit|quota|too many|3036|4006|neurons?|daily/i.test(m)) return { code: "model_limit", message: "The AI service is over its limit right now. Try again later.", status: 429 };
  if (/no such model|unknown model|model not found|5007|not available/i.test(m)) return { code: "model_unavailable", message: "The configured AI model isn't available. Check the AI_MODEL setting.", status: 502 };
  if (/capacity|overload|busy|unavailable|3040|503|temporar/i.test(m)) return { code: "model_busy", message: "The AI service is busy. Try again in a moment.", status: 503 };
  if (isInvalidInputError(e)) return { code: "model_rejected", message: "The AI service rejected the request.", status: 502 };
  return { code: "model_error", message: "The AI service returned an error. Try again.", status: 502 };
}
