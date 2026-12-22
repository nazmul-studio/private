import type { Env } from "@/lib/env";

// Serves a file from the vault's R2 bucket, but only if it was marked "public" for the portfolio
// in the vault's admin page, is not deleted and is not end-to-end encrypted. Everything else is a 404.
const ID = /^[A-Za-z0-9_-]{6,64}$/;

export async function serveMedia(request: Request, env: Env, id: string): Promise<Response> {
  const none = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!ID.test(id)) return none();
  const row = await env.DB.prepare(
    `SELECT m.r2_key AS k, m.mime AS mime FROM portfolio_public_media p
       JOIN media_metadata m ON m.id = p.media_id
      WHERE p.media_id = ? AND m.deleted_at IS NULL AND m.enc = 0`,
  )
    .bind(id)
    .first<{ k: string; mime: string }>();
  if (!row || !/^image\/(png|jpeg|webp|avif|gif)$/.test(row.mime)) return none();
  const obj = await env.MEDIA_BUCKET.get(row.k);
  if (!obj) return none();
  const etag = `"${obj.etag}"`;
  const headers = new Headers({
    "Content-Type": row.mime,
    "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    ETag: etag,
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-site",
  });
  if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers });
  headers.set("Content-Length", String(obj.size));
  return new Response(request.method === "HEAD" ? null : obj.body, { headers });
}
