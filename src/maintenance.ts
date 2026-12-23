// Maintenance mode. The portfolio (with its admin) and the vault close separately, and each is reopened
// with a one-time link sent to its owner's email. Only the hash of a link's token is stored.
import { sendMail, type MailEnv } from "./mail";

export type Target = "portfolio" | "vault";
export type MaintEnv = MailEnv & { DB: D1Database; LOGIN_EMAIL: string };
export type State = { h: string; sent: number };

const ADMIN_EMAIL = "mohammadnazmulhasan245@gmail.com"; // the Cloudflare Access login
const SITES: Record<Target, string> = { portfolio: "https://itsnazmul.cv", vault: "https://vault.itsnazmul.cv" };
const WAIT = 10 * 60 * 1000;

const sha256 = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function html(body: string, status: number): Response {
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Maintenance</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#fff;font:18px system-ui;text-align:center;padding:24px}button{margin-top:24px;padding:12px 24px;border-radius:99px;border:1px solid #666;background:#000;color:#fff;font:14px system-ui}</style><body><div>${body}</div>`, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY" },
  });
}

// Sends a new link first and closes (or keeps closed) only if the email was accepted, so nobody is locked out.
export async function sendLink(env: MaintEnv, target: Target): Promise<void> {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
  const to = target === "vault" ? env.LOGIN_EMAIL : ADMIN_EMAIL;
  await sendMail(env, to, `Maintenance mode: ${target}`, `The ${target} is in maintenance mode. To open it again, use this link (it works once):\n\n${SITES[target]}/reopen?t=${token}\n\nDo not forward this email.`);
  await env.DB.prepare("INSERT INTO portfolio_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
    .bind(`maint_${target}`, JSON.stringify({ h: await sha256(token), sent: Date.now() })).run();
}

// Every request to a closed site ends here.
export async function closed(req: Request, env: MaintEnv, target: Target, state: State, message: string | undefined): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === "/reopen") {
    // A GET only shows a button: mail scanners open links, and that must not reopen the site.
    if (req.method === "GET") {
      const t = url.searchParams.get("t") ?? "";
      if (/^[0-9a-f]{64}$/.test(t)) return html(`Open the ${target} again?<form method="post"><input type="hidden" name="t" value="${t}"><button>Turn maintenance off</button></form>`, 200);
    }
    if (req.method === "POST") {
      const form = await req.formData().catch(() => null);
      const t = String(form?.get("t") ?? "");
      if (t) {
        if (!state.h || (await sha256(t)) !== state.h) return html("This link is no longer valid. Use the newest email.", 403);
        await env.DB.prepare("DELETE FROM portfolio_settings WHERE key=?").bind(`maint_${target}`).run();
        return new Response(null, { status: 303, headers: { Location: "/", "Cache-Control": "no-store" } });
      }
      if (Date.now() - state.sent < WAIT) return html("A link was sent a moment ago. Check your email, or try again in 10 minutes.", 429);
      try {
        await sendLink(env, target);
      } catch {
        return html("The email could not be sent. Try again later.", 502);
      }
      return html("A new link was sent to the owner’s email.", 200);
    }
  }
  return html(`${escape(message || "The site is being updated. Please come back soon.")}<form method="post" action="/reopen"><button>Owner: email me the link</button></form>`, 503);
}
