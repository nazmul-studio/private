// Worker entry (wrangler.jsonc "main"). Applies the admin's SEO, Sections and maintenance settings,
// adds security headers to the portfolio and admin, and passes everything to portfolio-entry.ts.
// Maintenance mode closes the portfolio and the vault. The admin stays open so it can be switched off.
import base from "./portfolio-entry";
export { SecurityState } from "./security";

type Env = Parameters<typeof base.fetch>[1];
type Rules = { seo?: Record<string, string | boolean>; settings?: { maintenance?: boolean; message?: string }; sections?: { order?: string[]; hidden?: string[] } };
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

async function rules(env: Env): Promise<Rules> {
  try {
    const r = await (env as unknown as { DB: D1Database }).DB.prepare("SELECT value FROM portfolio_settings WHERE key='content'").first<{ value: string }>();
    return r ? (JSON.parse(r.value) as Rules) : {};
  } catch {
    return {}; // the site still works without its settings
  }
}

function closed(message: string | undefined): Response {
  const text = escape(message || "The site is being updated. Please come back soon.");
  return secure(new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Back soon</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#fff;font:18px system-ui;text-align:center;padding:24px">${text}`, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "3600" } }));
}

function sectionCss(s: Rules["sections"]): string {
  const css = (s?.hidden ?? []).map((id) => (HIDE[id] ? `${HIDE[id]}{display:none!important}` : ""));
  if (s?.order?.length) css.push("main:has(>#work){display:flex;flex-direction:column}", ...s.order.map((id, i) => (ORDER[id] ? `${ORDER[id]}{order:${i}}` : "")));
  return css.join("");
}

export default {
  scheduled: base.scheduled,
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const { hostname, pathname } = new URL(req.url);
    if (hostname === "admin.itsnazmul.cv") return secure(await base.fetch(req, env, ctx));
    const r = await rules(env);
    // Every request to the portfolio and the vault (pages, files and API) is refused while this is on.
    if (r.settings?.maintenance) return closed(r.settings.message);
    if (!SITE.has(hostname)) return base.fetch(req, env, ctx);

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
