// New Worker entry point (wrangler.jsonc "main"). It wraps the existing Worker without changing it:
//  - every /api/ response that is a sign-in, a failed attempt or a blocked request is written to the append-only access_logs table
//  - GET /api/security/access-log returns the records, but only for a valid signed-in session
//  - /api/cards/* is handled by cards.ts, but only after the main Worker has confirmed a valid session and Origin/CSRF are checked here
import worker from "./index";
import { classify, record, list } from "./accesslog";
import { handleCards, cardsCleanup } from "./cards";
import { sha256, same } from "./crypto";
export { SecurityState } from "./security";

type Env = Parameters<typeof worker.fetch>[1];
const JSON_H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export default {
  async scheduled(e: ScheduledController, env: Env): Promise<void> {
    await worker.scheduled(e, env);
    await cardsCleanup(env).catch((x) => console.error("cards_cleanup_failed", (x as Error).message)); // best effort, never blocks the main cleanup
  },
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url), p = url.pathname, m = req.method;
    if (p === "/api/security/access-log" && m === "GET") {
      // Reuse the main Worker's own session check: /api/auth/me answers 200 only for a valid session that is not locked down.
      const me = await worker.fetch(new Request(url.origin + "/api/auth/me", { headers: { Cookie: req.headers.get("Cookie") ?? "" } }), env, ctx);
      if (me.status !== 200) return me;
      const info = (await me.json().catch(() => ({}))) as { csrf?: string; held?: boolean };
      if (!info.csrf || info.held) return new Response(JSON.stringify({ error: info.held ? "maintenance" : "unauthorized" }), { status: info.held ? 503 : 401, headers: JSON_H });
      try { return new Response(JSON.stringify(await list(env, Math.min(500, Number(url.searchParams.get("limit")) || 200), Math.max(0, Number(url.searchParams.get("offset")) || 0))), { headers: JSON_H }); }
      catch (e) { console.error("access_log_read_failed", (e as Error).message); return new Response(JSON.stringify({ error: "not_ready" }), { headers: JSON_H }); } // 200 on purpose: the app treats 503 as "maintenance"
    }
    if (p === "/api/cards" || p.startsWith("/api/cards/")) {
      const cookie = req.headers.get("Cookie") ?? "";
      const me = await worker.fetch(new Request(url.origin + "/api/auth/me", { headers: { Cookie: cookie } }), env, ctx); // valid session, not locked down
      if (me.status !== 200) return me;
      const info = (await me.json().catch(() => ({}))) as { csrf?: string; held?: boolean };
      if (!info.csrf || info.held) return new Response(JSON.stringify({ error: info.held ? "maintenance" : "unauthorized" }), { status: info.held ? 503 : 401, headers: JSON_H });
      if (m !== "GET") {
        if (req.headers.get("Origin") !== url.origin) return new Response(JSON.stringify({ error: "bad_origin" }), { status: 403, headers: JSON_H });
        if (!same(req.headers.get("X-CSRF") ?? "", info.csrf)) return new Response(JSON.stringify({ error: "bad_csrf" }), { status: 403, headers: JSON_H });
      }
      const sid = /(?:^|; )__Host-sid=([a-f0-9]+)/.exec(cookie)?.[1];
      if (!sid) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: JSON_H });
      try { return await handleCards(req, env, { sh: await sha256(sid) }); }
      catch (e) { console.error("cards_error", (e as Error).message); return new Response(JSON.stringify({ error: "server_error", message: "Something went wrong. Try again." }), { status: 500, headers: JSON_H }); } // never echo details
    }
    const res = await worker.fetch(req, env, ctx);
    if (p.startsWith("/api/")) {
      const copy = res.status >= 400 && (res.headers.get("Content-Type") ?? "").includes("json") ? res.clone() : null; // cloned now, read later, so the visitor's response is never delayed
      ctx.waitUntil((async () => {
        try {
          const code = copy ? (((await copy.json().catch(() => ({}))) as { error?: string }).error ?? "") : "", ev = classify(m, p, res.status, code);
          if (ev) await record(env, req, ev, res.status, p);
        } catch (e) { console.error("access_log_failed", (e as Error).message); } // logging must never break the vault
      })());
    }
    return res;
  },
};
