// Editable site content (texts, fonts, colours, sizes). Reached only after the vault session check in portfolio-entry.ts.
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: H });

export async function handleContent(req: Request, env: { DB: D1Database }): Promise<Response> {
  if (req.method === "GET") {
    const r = await env.DB.prepare("SELECT value FROM portfolio_settings WHERE key='content'").first<{ value: string }>();
    return json(r ? JSON.parse(r.value) : {});
  }
  if (req.method === "PUT") {
    const b = await req.json().catch(() => null);
    const s = JSON.stringify(b);
    if (!b || typeof b !== "object" || s.length > 30000) return json({ error: "bad_body" }, 400);
    await env.DB.prepare("INSERT INTO portfolio_settings(key,value) VALUES('content',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(s).run();
    return json({ ok: true });
  }
  return json({ error: "not_found" }, 404);
}
