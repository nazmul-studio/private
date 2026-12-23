// Admin uploads, public/private switch, activity log and blog posts. Only reached after admin.ts has
// checked the Access token (and Origin for writes).
type Env = { DB: D1Database; MEDIA_BUCKET: R2Bucket; TOTAL_CAP_BYTES?: string };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
const WHERE = "enc=0 AND deleted_at IS NULL AND mime LIKE 'image/%' AND mime<>'image/svg+xml'";
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX = 10 * 1024 * 1024;

export async function handleAdminTools(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url), db = env.DB, m = req.method;
  const [, , name, id, postId] = url.pathname.split("/");
  if (name === "files" && id === "posts") {
    if (m === "GET") return json((await db.prepare("SELECT id,title,body,published FROM portfolio_posts ORDER BY created_at DESC").all()).results);
    if (m === "DELETE" && postId) {
      await db.prepare("DELETE FROM portfolio_posts WHERE id=?").bind(postId).run();
      return json({ ok: true });
    }
    const b = m === "PUT" ? ((await req.json().catch(() => null)) as Record<string, unknown> | null) : null;
    if (!b || !postId || !String(b["title"] ?? "").trim()) return json({ error: "bad_body" }, 400);
    await db.prepare("INSERT INTO portfolio_posts(id,title,body,published,created_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,published=excluded.published")
      .bind(postId.slice(0, 64), String(b["title"]).slice(0, 200), String(b["body"] ?? "").slice(0, 50000), b["published"] ? 1 : 0, Date.now()).run();
    return json({ ok: true });
  }
  if (name === "files" && m === "GET") {
    const r = await db.prepare(`SELECT id,name,size,EXISTS(SELECT 1 FROM portfolio_public_media p WHERE p.media_id=media_metadata.id) AS public FROM media_metadata WHERE ${WHERE} ORDER BY created_at DESC LIMIT 300`).all();
    return json(r.results);
  }
  if (name === "upload" && m === "POST") {
    const mime = req.headers.get("Content-Type") ?? "";
    if (!TYPES.includes(mime)) return json({ error: "Only JPG, PNG, WebP or GIF" }, 400);
    if (Number(req.headers.get("Content-Length") ?? 0) > MAX) return json({ error: "Larger than 10 MB" }, 413);
    const bytes = await req.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > MAX) return json({ error: "Larger than 10 MB or empty" }, 413);
    const used = await db.prepare("SELECT COALESCE(SUM(size),0) AS n FROM media_metadata").first<{ n: number }>();
    if ((used?.n ?? 0) + bytes.byteLength > Number(env.TOTAL_CAP_BYTES || 8589934592)) return json({ error: "Vault storage is full" }, 413);
    const fileId = crypto.randomUUID(), key = crypto.randomUUID();
    await env.MEDIA_BUCKET.put(key, bytes, { httpMetadata: { contentType: mime } });
    try {
      await db.prepare("INSERT INTO media_metadata(id,r2_key,name,mime,size,created_at,serial) VALUES(?,?,?,?,?,?,(SELECT COALESCE(MAX(serial),0)+1 FROM media_metadata))")
        .bind(fileId, key, (url.searchParams.get("name") || "image").slice(0, 200), mime, bytes.byteLength, Date.now()).run();
    } catch (e) {
      await env.MEDIA_BUCKET.delete(key);
      throw e;
    }
    return json({ id: fileId });
  }
  if (name === "public" && id && m === "PUT") {
    const b = (await req.json().catch(() => null)) as { on?: boolean } | null;
    if (b?.on) await db.prepare(`INSERT OR IGNORE INTO portfolio_public_media(media_id,added_at) SELECT id,? FROM media_metadata WHERE id=? AND ${WHERE}`).bind(Date.now(), id).run();
    else await db.prepare("DELETE FROM portfolio_public_media WHERE media_id=?").bind(id).run();
    return json({ ok: true });
  }
  if (name === "logs" && m === "GET") return json((await db.prepare("SELECT at,email,action FROM portfolio_logs ORDER BY at DESC LIMIT 200").all()).results);
  return json({ error: "not_found" }, 404);
}
