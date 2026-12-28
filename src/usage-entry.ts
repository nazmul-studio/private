// Worker entry (wrangler.jsonc "main"). Adds the Online page's data: per-device download / upload for the current month.
//  POST /api/net/router/usage  called by router/usage.sh with the router key
//  GET  /api/net/usage         for the signed-in owner
// Everything else goes to site-rules.ts unchanged.
import base from "./site-rules";
import { ingestUsage, readUsage } from "./netusage";
export { SecurityState } from "./security";

type Env = Parameters<typeof base.fetch>[1];

export default {
  scheduled: base.scheduled,
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname === "/api/net/router/usage" && req.method === "POST") return await ingestUsage(req, env);
      if (url.pathname === "/api/net/usage" && req.method === "GET") {
        // Same session check as the rest of the vault (expiry, lockdown, maintenance hold).
        const me = await base.fetch(new Request(url.origin + "/api/auth/me", { headers: { Cookie: req.headers.get("Cookie") ?? "" } }) as typeof req, env, ctx);
        if (me.status !== 200) return me;
        const info = (await me.json().catch(() => ({}))) as { csrf?: string; held?: boolean };
        if (!info.csrf || info.held) return new Response('{"error":"unauthorized"}', { status: 401, headers: { "Content-Type": "application/json" } });
        return await readUsage(env);
      }
    } catch (e) {
      console.error("net_usage_error", (e as Error).message);
      return new Response('{"error":"server_error"}', { status: 500, headers: { "Content-Type": "application/json" } });
    }
    return base.fetch(req, env, ctx);
  },
};
