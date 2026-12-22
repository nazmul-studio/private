// Portfolio admin API (itsnazmul.cv). Called only through portfolio-entry.ts, after the vault's own session check
// (valid session, not locked down, and for every non-GET request the Origin and CSRF token). The portfolio site itself
// never sees a login: it only reads what is stored here and serves the images marked public.
type Env = { DB: D1Database };

const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: H });
const bad = (error: string, status = 400) => json({ error }, status);

const IMAGE_MIME = /^image\/(png|jpeg|webp|avif|gif)$/;
const ID = /^[A-Za-z0-9_-]{6,64}$/;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const flag = (v: unknown) => (v === true || v === 1 || v === "1" ? 1 : 0);

function link(v: unknown): string | null {
  const s = text(v, 500);
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

// A vault file may be shown on the public site only if it is a plain (not end-to-end encrypted) image that is not deleted.
async function usableImage(env: Env, id: string): Promise<boolean> {
  if (!ID.test(id)) return false;
  const m = await env.DB.prepare("SELECT mime FROM media_metadata WHERE id=? AND enc=0 AND deleted_at IS NULL").bind(id).first<{ mime: string }>();
  return !!m && IMAGE_MIME.test(m.mime);
}

async function makePublic(env: Env, id: string) {
  await env.DB.prepare("INSERT OR IGNORE INTO portfolio_public_media(media_id,added_at) VALUES(?,?)").bind(id, Date.now()).run();
}

async function state(env: Env) {
  const [projects, media, settings, contacts] = await Promise.all([
    env.DB.prepare("SELECT id,title,category,year,description,image_media_id,image_url,link_url,sort_order,published FROM portfolio_projects ORDER BY sort_order, created_at").all(),
    env.DB.prepare(
      `SELECT m.id, m.name, m.mime, m.size, CASE WHEN p.media_id IS NULL THEN 0 ELSE 1 END AS is_public
         FROM media_metadata m LEFT JOIN portfolio_public_media p ON p.media_id = m.id
        WHERE m.enc=0 AND m.deleted_at IS NULL AND m.mime LIKE 'image/%' ORDER BY m.created_at DESC LIMIT 300`,
    ).all(),
    env.DB.prepare("SELECT key,value FROM portfolio_settings").all<{ key: string; value: string }>(),
    env.DB.prepare("SELECT id,name,email,company,budget,message,created_at FROM portfolio_contacts ORDER BY created_at DESC LIMIT 100").all(),
  ]);
  const s: Record<string, string> = {};
  for (const r of settings.results) s[r.key] = r.value;
  return {
    projects: projects.results,
    media: (media.results as { mime: string }[]).filter((m) => IMAGE_MIME.test(m.mime)),
    settings: { hero_media: s.hero_media ?? "", about_media: s.about_media ?? "" },
    contacts: contacts.results,
  };
}

type Fields = { title: string; category: string; year: string; description: string; image_media_id: string | null; link_url: string; sort_order: number; published: number };

async function projectFields(env: Env, b: Record<string, unknown>): Promise<{ error: string } | { error?: undefined; fields: Fields }> {
  const title = text(b.title, 160);
  if (!title) return { error: "title_required" };
  const url = link(b.link_url);
  if (url === null) return { error: "bad_link" };
  const imageId = text(b.image_media_id, 64);
  if (imageId && !(await usableImage(env, imageId))) return { error: "bad_image" };
  return {
    fields: {
      title,
      category: text(b.category, 80),
      year: text(b.year, 12),
      description: text(b.description, 1000),
      image_media_id: imageId || null,
      link_url: url,
      sort_order: Math.max(-9999, Math.min(9999, Math.trunc(Number(b.sort_order) || 0))),
      published: flag(b.published),
    },
  };
}

export async function handlePortfolio(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url), m = req.method;
  const parts = url.pathname.split("/").filter(Boolean); // api, portfolio, <what>, <id>
  const what = parts[2] ?? "", id = parts[3] ?? "";
  const body = m === "GET" || m === "DELETE" ? {} : ((await req.json().catch(() => null)) as Record<string, unknown> | null);
  if (body === null || typeof body !== "object") return bad("bad_body");

  if (what === "state" && m === "GET") return json(await state(env));

  if (what === "projects") {
    if (m === "POST" && !id) {
      const r = await projectFields(env, body);
      if (r.error !== undefined) return bad(r.error);
      const f = r.fields, pid = crypto.randomUUID();
      if (f.image_media_id) await makePublic(env, f.image_media_id);
      await env.DB.prepare("INSERT INTO portfolio_projects(id,title,category,year,description,image_media_id,link_url,sort_order,published,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
        .bind(pid, f.title, f.category, f.year, f.description, f.image_media_id, f.link_url, f.sort_order, f.published, Date.now()).run();
      return json({ id: pid });
    }
    if (m === "PUT" && ID.test(id)) {
      const r = await projectFields(env, body);
      if (r.error !== undefined) return bad(r.error);
      const f = r.fields;
      if (f.image_media_id) await makePublic(env, f.image_media_id);
      const u = await env.DB.prepare("UPDATE portfolio_projects SET title=?,category=?,year=?,description=?,image_media_id=?,link_url=?,sort_order=?,published=? WHERE id=?")
        .bind(f.title, f.category, f.year, f.description, f.image_media_id, f.link_url, f.sort_order, f.published, id).run();
      return u.meta.changes ? json({ ok: true }) : bad("not_found", 404);
    }
    if (m === "DELETE" && ID.test(id)) {
      await env.DB.prepare("DELETE FROM portfolio_projects WHERE id=?").bind(id).run();
      return json({ ok: true });
    }
  }

  if (what === "media" && m === "PUT" && ID.test(id)) {
    if (flag(body.public)) {
      if (!(await usableImage(env, id))) return bad("bad_image");
      await makePublic(env, id);
    } else {
      // Taking an image off the public list also removes it from every place the site would still ask for it.
      await env.DB.batch([
        env.DB.prepare("DELETE FROM portfolio_public_media WHERE media_id=?").bind(id),
        env.DB.prepare("UPDATE portfolio_projects SET image_media_id=NULL WHERE image_media_id=?").bind(id),
        env.DB.prepare("DELETE FROM portfolio_settings WHERE value=?").bind(id),
      ]);
    }
    return json({ ok: true });
  }

  if (what === "settings" && m === "PUT") {
    for (const key of ["hero_media", "about_media"] as const) {
      if (!(key in body)) continue;
      const v = text(body[key], 64);
      if (!v) { await env.DB.prepare("DELETE FROM portfolio_settings WHERE key=?").bind(key).run(); continue; }
      if (!(await usableImage(env, v))) return bad("bad_image");
      await makePublic(env, v);
      await env.DB.prepare("INSERT INTO portfolio_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, v).run();
    }
    return json({ ok: true });
  }

  if (what === "contacts" && m === "DELETE" && id) {
    await env.DB.prepare("DELETE FROM portfolio_contacts WHERE id=?").bind(id.slice(0, 64)).run();
    return json({ ok: true });
  }

  return bad("not_found", 404);
}
