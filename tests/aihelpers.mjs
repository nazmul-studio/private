// Test helpers for Private AI: a D1-compatible wrapper over node:sqlite (so the real migration SQL runs), a fake Workers AI binding and a fake rate-limit Durable Object.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";

export function makeDB() {
  const db = new DatabaseSync(":memory:");
  db.exec(fs.readFileSync(new URL("../migrations/0011_private_ai.sql", import.meta.url), "utf8"));
  class Stmt {
    constructor(sql) { this.sql = sql; this.v = []; }
    bind(...v) { this.v = v; return this; }
    async first(col) { const r = db.prepare(this.sql).get(...this.v); const o = r ? { ...r } : null; return o && col ? o[col] : o; }
    async all() { return { results: db.prepare(this.sql).all(...this.v).map((r) => ({ ...r })) }; }
    async run() { const r = db.prepare(this.sql).run(...this.v); return { meta: { changes: Number(r.changes) } }; }
  }
  return {
    raw: db,
    prepare: (sql) => new Stmt(sql),
    async batch(stmts) { db.exec("BEGIN"); try { const out = []; for (const s of stmts) out.push(await s.run()); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; } },
    count: (table, where = "1=1", ...v) => Number(db.prepare(`SELECT COUNT(*) n FROM ${table} WHERE ${where}`).get(...v).n),
  };
}

/** Builds a Workers AI style SSE byte stream. Items: strings (visible text), objects (raw chunk) or { fail: true } (the stream errors). */
export function aiStream(items, { delayMs = 0 } = {}) {
  const enc = new TextEncoder(); let i = 0;
  return new ReadableStream({
    async pull(c) {
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      if (i >= items.length) { c.enqueue(enc.encode("data: [DONE]\n\n")); c.close(); return; }
      const it = items[i++];
      if (it && it.fail) { c.error(new Error("upstream exploded with SECRET-DETAIL")); return; }
      const obj = typeof it === "string" ? { choices: [{ delta: { content: it } }] } : it;
      c.enqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));
    },
  });
}
export const usageChunk = (p, c) => ({ choices: [], usage: { prompt_tokens: p, completion_tokens: c, total_tokens: p + c } });

export function makeEnv(over = {}) {
  const hits = new Map(), calls = [];
  const env = {
    DB: makeDB(), hits, calls,
    SECURITY: { idFromName: (n) => n, get: (id) => ({ fetch: async (u) => { const lim = Number(new URL(u).searchParams.get("limit")), c = (hits.get(id) || 0) + 1; hits.set(id, c); return Response.json({ ok: c <= lim }); } }) },
    AI: { run: async (model, input) => { calls.push({ model, input }); return aiStream(["Hello", " there", usageChunk(11, 4)]); } },
    ...over,
  };
  return env;
}
export const makeCtx = () => ({ pending: [], waitUntil(p) { this.pending.push(p); }, flush() { return Promise.all(this.pending); } });
export const ORIGIN = "https://vault.test";
export const rq = (method, path, body, { origin = ORIGIN, raw } = {}) => new Request(ORIGIN + path, { method, headers: { "Content-Type": "application/json", ...(method !== "GET" ? { Origin: origin } : {}) }, body: raw !== undefined ? raw : body === undefined ? undefined : JSON.stringify(body) });
export const KEY = Buffer.from(new Uint8Array(32).map((_, i) => i + 1)).toString("base64");
export const KEY2 = Buffer.from(new Uint8Array(32).map((_, i) => 200 - i)).toString("base64");

/** Parses the same way public/assets/ai/api.js does (events end with a blank line, payload on data: lines). */
export function parseSSE(text) {
  const out = [];
  for (const block of text.split("\n\n")) { const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n"); if (data && data !== "[DONE]") out.push(JSON.parse(data)); }
  return out;
}
