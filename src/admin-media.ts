// Vault images for the admin panel. Only reached after admin.ts has checked the Access token (and Origin for writes).
// Encrypted and deleted files are never listed or served.
type Env = { DB: D1Database; MEDIA_BUCKET: R2Bucket };
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: H });
const WHERE = "enc=0 AND deleted_at IS NULL AND mime LIKE 'image/%' AND mime<>'image/svg+xml'";

export async function handleAdminMedia(req: Request, env: Env): Promise<Response> {
  const [, , name, id] = new URL(req.url).pathname.split("/");
  const db = env.DB;
  if (name === "library" && req.method === "GET") {
    const rows = (await db.prepare(`SELECT * FROM media_metadata WHERE ${WHERE} LIMIT 300`).all<Record<string, unknown>>()).results;
    const set = (await db.prepare("SELECT key,value FROM portfolio_settings WHERE key IN ('hero_media','about_media')").all<{ key: string; value: string }>()).results;
    const slot = (k: string) => set.find((s) => s.key === k)?.value ?? null;
    return json({
      files: rows.map((r) => ({ id: r["id"], name: String(r["name"] ?? r["filename"] ?? String(r["id"]).slice(0, 8)), size: r["size"] })),
      hero: slot("hero_media"),
      about: slot("about_media"),
    });
  }
  if (name === "thumb" && id && req.method === "GET") {
    const r = await db.prepare(`SELECT r2_key,mime FROM media_metadata WHERE id=? AND ${WHERE}`).bind(id).first<{ r2_key: string; mime: string }>();
    const file = r && (await env.MEDIA_BUCKET.get(r.r2_key));
    if (!r || !file) return json({ error: "not_found" }, 404);
    return new Response(file.body, { headers: { "Content-Type": r.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox" } });
  }
  if (name === "images" && req.method === "PUT") {
    const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!b) return json({ error: "bad_body" }, 400);
    for (const slot of ["hero", "about"]) {
      const value = b[slot] ? String(b[slot]).slice(0, 64) : null;
      if (!value) {
        await db.prepare("DELETE FROM portfolio_settings WHERE key=?").bind(`${slot}_media`).run();
        continue;
      }
      await db.prepare(`INSERT OR IGNORE INTO portfolio_public_media(media_id,added_at) SELECT id,? FROM media_metadata WHERE id=? AND ${WHERE}`).bind(Date.now(), value).run();
      await db.prepare("INSERT INTO portfolio_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(`${slot}_media`, value).run();
    }
    return json({ ok: true });
  }
  return json({ error: "not_found" }, 404);
}
