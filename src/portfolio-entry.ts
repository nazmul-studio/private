// Worker entry point (wrangler.jsonc "main"). Wraps entry.ts without changing it:
//  - /api/portfolio/* is the admin API of the portfolio site (itsnazmul.cv). It is handled by portfolio.ts, but only after the same session check
//    that entry.ts uses for the other panels (valid session, not locked down or held, and for non-GET requests the Origin and CSRF token).
//  - everything else goes to entry.ts exactly as before.
import worker from "./index";
import entry from "./entry";
import { handlePortfolio } from "./portfolio";
import { same } from "./crypto";
export { SecurityState } from "./security";

type Env = Parameters<typeof worker.fetch>[1];
const JSON_H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const deny = (error: string, status: number) => new Response(JSON.stringify({ error }), { status, headers: JSON_H });

async function gate(req: Request, env: Env, ctx: ExecutionContext): Promise<Response | null> {
  const url = new URL(req.url), cookie = req.headers.get("Cookie") ?? "";
  const me = await worker.fetch(new Request(url.origin + "/api/auth/me", { headers: { Cookie: cookie } }), env, ctx);
  if (me.status !== 200) return me;
  const info = (await me.json().catch(() => ({}))) as { csrf?: string; held?: boolean };
  if (!info.csrf || info.held) return deny(info.held ? "maintenance" : "unauthorized", info.held ? 503 : 401);
  if (req.method !== "GET") {
    if (req.headers.get("Origin") !== url.origin) return deny("bad_origin", 403);
    if (!same(req.headers.get("X-CSRF") ?? "", info.csrf)) return deny("bad_csrf", 403);
  }
  return null;
}

export default {
  scheduled: (e: ScheduledController, env: Env) => entry.scheduled(e, env),
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const p = new URL(req.url).pathname;
    if (p === "/api/portfolio" || p.startsWith("/api/portfolio/")) {
      const g = await gate(req, env, ctx);
      if (g) return g;
      try { return await handlePortfolio(req, env); }
      catch (e) { console.error("portfolio_error", (e as Error).message); return deny("server_error", 500); } // never echo details
    }
    return entry.fetch(req, env, ctx);
  },
};
