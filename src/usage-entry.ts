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
    // The app page gets one extra script, which adds the "Online" tab to Network Control.
    if (req.method === "GET" && (url.pathname === "/app" || url.pathname === "/app.html")) {
      const headers = new Headers(req.headers);
      headers.delete("If-None-Match"); // a 304 would keep a cached copy without the script
      headers.delete("If-Modified-Since");
      const res = await base.fetch(new Request(req, { headers }) as typeof req, env, ctx);
      if (res.status !== 200 || !(res.headers.get("content-type") ?? "").includes("text/html")) return res;
      return new HTMLRewriter().on("body", { element(el) { el.append('<script type="module" src="/assets/net/online-tab.js"></script>', { html: true }); } }).transform(res);
    }
    return base.fetch(req, env, ctx);
  },
};
