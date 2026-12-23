// Worker entry (wrangler.jsonc "main"). Applies the admin's SEO, Sections and maintenance settings,
// adds security headers to the portfolio and admin, and passes everything to portfolio-entry.ts.
// Portfolio maintenance also closes the admin. The vault closes on its own.
import base from "./portfolio-entry";
import { closed, sendLink, type MaintEnv, type State, type Target } from "./maintenance";
export { SecurityState } from "./security";

type Env = Parameters<typeof base.fetch>[1];
type Rules = { seo?: Record<string, string | boolean>; settings?: { message?: string }; sections?: { order?: string[]; hidden?: string[] } };
const SITE = new Set(["itsnazmul.cv", "www.itsnazmul.cv"]);
const PAGES: Record<string, string> = { "/": "home", "/about": "about", "/contact": "contact", "/blogs": "blogs" };
const HIDE: Record<string, string> = {
  name: "h1.font-script", intro: "main section p.rise-in", explore: 'a.rise-in[href="#work"]', lines: "main section.sticky>svg:first-child",
  work: "main>#work", services: "main ul.divide-y,main ul.divide-y~*,main div.pt-6>.eyebrow", footer: "footer",
};
const ORDER: Record<string, string> = { hero: "main>div:first-child", work: "main>#work", footer: "main>footer" };
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function secure(res: Response): Response {
  const out = new Response(res.body, res);
  out.headers.set("X-Content-Type-Options", "nosniff");
  out.headers.set("X-Frame-Options", "DENY");
  out.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  out.headers.set("Strict-Transport-Security", "max-age=31536000");
  return out;
}

async function load(env: Env): Promise<{ rules: Rules; portfolio?: State; vault?: State }> {
  try {
    const r = await (env as unknown as { DB: D1Database }).DB.prepare("SELECT key,value FROM portfolio_settings WHERE key IN ('content','maint_portfolio','maint_vault')").all<{ key: string; value: string }>();
    const get = (key: string) => {
      const row = r.results.find((x) => x.key === key);
      return row ? JSON.parse(row.value) : undefined;
    };
    return { rules: (get("content") ?? {}) as Rules, portfolio: get("maint_portfolio"), vault: get("maint_vault") };
  } catch {
    return { rules: {} }; // the site still works without its settings
  }
}

function sectionCss(s: Rules["sections"]): string {
  const css = (s?.hidden ?? []).map((id) => (HIDE[id] ? `${HIDE[id]}{display:none!important}` : ""));
  if (s?.order?.length) css.push("main:has(>#work){display:flex;flex-direction:column}", ...s.order.map((id, i) => (ORDER[id] ? `${ORDER[id]}{order:${i}}` : "")));
  return css.join("");
}

// GET: which sites are closed. POST {target}: email the reopen link, then close. The Access check is done first.
async function maintenanceApi(req: Request, env: Env, ctx: ExecutionContext, state: { portfolio?: State; vault?: State }): Promise<Response> {
  const check = await base.fetch(req.clone() as typeof req, env, ctx);
  if (check.status !== 404) return check;
  const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "GET") return json({ portfolio: !!state.portfolio, vault: !!state.vault });
  const target = ((await req.json().catch(() => null)) as { target?: Target } | null)?.target;
  if (req.method !== "POST" || (target !== "portfolio" && target !== "vault")) return json({ error: "bad_body" }, 400);
  try {
    await sendLink(env as unknown as MaintEnv, target);
  } catch {
    return json({ error: "mail_failed" }, 502);
  }
  return json({ ok: true });
}

export default {
  scheduled: base.scheduled,
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const { hostname, pathname } = new URL(req.url);
    const { rules: r, portfolio, vault } = await load(env);
    const mail = env as unknown as MaintEnv;
    if (hostname === "admin.itsnazmul.cv") {
      if (portfolio) return closed(req, mail, "portfolio", portfolio, "The admin panel is in maintenance. Open the link sent to your email.");
      if (pathname === "/api/maintenance") return secure(await maintenanceApi(req, env, ctx, { ...(vault ? { vault } : {}) }));
      return secure(await base.fetch(req, env, ctx));
    }
    if (!SITE.has(hostname)) return vault ? closed(req, mail, "vault", vault, undefined) : base.fetch(req, env, ctx);
    if (portfolio) return closed(req, mail, "portfolio", portfolio, r.settings?.message);

    const page = req.method === "GET" && (req.headers.get("Accept") ?? "").includes("text/html");
    const res = secure(await base.fetch(req, env, ctx));
    if (!page || !(res.headers.get("content-type") ?? "").includes("text/html")) return res;

    const seo = r.seo ?? {};
    const key = PAGES[pathname];
    const title = key ? String(seo[`${key}Title`] ?? "") : "";
    const description = key ? String(seo[`${key}Description`] ?? "") : "";
    const image = String(seo["image"] ?? "");
    const css = sectionCss(r.sections);
    let head = css ? `<style>${css.replace(/</g, "")}</style>` : "";
    if (/^https:\/\//.test(image)) head += `<meta property="og:image" content="${escape(image)}">`;
    if (seo["noindex"]) head += '<meta name="robots" content="noindex">';

    const rewriter = new HTMLRewriter().on("head", { element(el) { el.append(head, { html: true }); } });
    if (title) {
      rewriter.on("head>title", { element(el) { el.setInnerContent(title); } });
      rewriter.on('meta[property="og:title"]', { element(el) { el.setAttribute("content", title); } });
    }
    if (description) rewriter.on('meta[name="description"],meta[property="og:description"]', { element(el) { el.setAttribute("content", description); } });
    return rewriter.transform(res);
  },
};
