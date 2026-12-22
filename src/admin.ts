// Portfolio admin API (admin.itsnazmul.cv). Every request needs a valid Cloudflare Access token.
// Closed until the Worker secrets ACCESS_TEAM_DOMAIN (name.cloudflareaccess.com) and ACCESS_AUD are set.
type Env = { DB: D1Database; ACCESS_TEAM_DOMAIN?: string; ACCESS_AUD?: string };

const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: H });
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const part = (s: string) => JSON.parse(new TextDecoder().decode(bytes(s)));

async function accessEmail(req: Request, env: Env): Promise<string | null> {
  const token = req.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  try {
    const [h, p, s] = token.split(".") as [string, string, string];
    const head = part(h), body = part(p), issuer = `https://${env.ACCESS_TEAM_DOMAIN}`;
    const aud = ([] as string[]).concat(body.aud);
    if (head.alg !== "RS256" || body.iss !== issuer || !aud.includes(env.ACCESS_AUD) || !(body.exp > Date.now() / 1000)) return null;
    const certs = (await (await fetch(`${issuer}/cdn-cgi/access/certs`)).json()) as { keys: (JsonWebKey & { kid: string })[] };
    const jwk = certs.keys.find((k) => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, bytes(s), new TextEncoder().encode(`${h}.${p}`));
    return ok && typeof body.email === "string" ? body.email : null;
  } catch {
    return null;
  }
}

export async function handleAdmin(req: Request, env: Env): Promise<Response> {
  const email = await accessEmail(req, env);
  if (!email) return json({ error: "unauthorized" }, 401);
  const url = new URL(req.url), m = req.method, db = env.DB;
  if (m !== "GET" && m !== "HEAD" && req.headers.get("Origin") !== url.origin) return json({ error: "bad_origin" }, 403);
  const [, api, name, id] = url.pathname.split("/");
  if (api !== "api") return new Response("Signed in. The admin panel screens are not installed yet.", { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
  const all = async (sql: string) => (await db.prepare(sql).all()).results;
  const body = async () => (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const text = (v: unknown, max: number) => String(v ?? "").slice(0, max);
  const link = (v: unknown) => (/^https:\/\//.test(String(v)) ? text(v, 500) : null);

  if (name === "me") return json({ email });
  if (name === "projects") {
    if (m === "GET") return json(await all("SELECT * FROM portfolio_projects ORDER BY sort_order, created_at"));
    if (m === "DELETE" && id) {
      await db.prepare("DELETE FROM portfolio_projects WHERE id=?").bind(id).run();
      return json({ ok: true });
    }
    const b = m === "PUT" ? await body() : null;
    if (!b || !text(b["title"], 160)) return json({ error: "bad_body" }, 400);
    const key = id || crypto.randomUUID(), image = b["image_media_id"] ? text(b["image_media_id"], 64) : null;
    await db.prepare("INSERT INTO portfolio_projects(id,title,category,year,description,image_media_id,link_url,sort_order,published,created_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,category=excluded.category,year=excluded.year,description=excluded.description,image_media_id=excluded.image_media_id,link_url=excluded.link_url,sort_order=excluded.sort_order,published=excluded.published")
      .bind(key, text(b["title"], 160), text(b["category"], 80), text(b["year"], 12), text(b["description"], 1000), image, link(b["link_url"]), Number(b["sort_order"]) || 0, b["published"] ? 1 : 0, Date.now()).run();
    if (image) await db.prepare("INSERT OR IGNORE INTO portfolio_public_media(media_id,added_at) SELECT id,? FROM media_metadata WHERE id=? AND enc=0 AND deleted_at IS NULL").bind(Date.now(), image).run();
    return json({ id: key });
  }
  if (name === "messages") {
    if (m === "GET") return json(await all("SELECT * FROM portfolio_contacts ORDER BY created_at DESC LIMIT 200"));
    if (m === "DELETE" && id) {
      await db.prepare("DELETE FROM portfolio_contacts WHERE id=?").bind(id).run();
      return json({ ok: true });
    }
  }
  // Only images already marked public are listed, so vault files stay private.
  if (name === "media" && m === "GET") return json(await all("SELECT m.id, m.mime, m.size FROM portfolio_public_media p JOIN media_metadata m ON m.id=p.media_id WHERE m.enc=0 AND m.deleted_at IS NULL"));
  if (name === "content") {
    if (m === "GET") {
      const r = await db.prepare("SELECT value FROM portfolio_settings WHERE key='content'").first<{ value: string }>();
      return json(r ? JSON.parse(r.value) : {});
    }
    const b = m === "PUT" ? await body() : null;
    const s = JSON.stringify(b);
    if (!b || s.length > 30000) return json({ error: "bad_body" }, 400);
    await db.prepare("INSERT INTO portfolio_settings(key,value) VALUES('content',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(s).run();
    return json({ ok: true });
  }
  return json({ error: "not_found" }, 404);
}
