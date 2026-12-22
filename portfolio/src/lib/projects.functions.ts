import { createServerFn } from "@tanstack/react-start";

import { getEnv } from "@/lib/env";

type Row = {
  id: string;
  title: string;
  category: string;
  year: string;
  description: string;
  image_media_id: string | null;
  image_url: string | null;
  link_url: string | null;
};

// Published projects for the public site, in the order set in the vault's portfolio admin page.
export const getPublishedProjects = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const { results } = await getEnv()
      .DB.prepare(
        `SELECT id, title, category, year, description, image_media_id, image_url, link_url
           FROM portfolio_projects WHERE published = 1
          ORDER BY sort_order, created_at LIMIT 60`,
      )
      .all<Row>();
    return {
      projects: results.map((r: Row) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        year: r.year,
        description: r.description,
        image_url: r.image_media_id ? `/media/${r.image_media_id}` : (r.image_url ?? ""),
        link_url: r.link_url ?? "",
      })),
      error: null,
    };
  } catch (error) {
    console.error("Could not read projects", (error as Error).message);
    return { projects: [], error: "Projects are unavailable" };
  }
});

// The two portraits. They come from vault files marked public; until one is chosen, the bundled photo is used.
export const getSiteImages = createServerFn({ method: "GET" }).handler(async () => {
  const fallback = { hero: "/img/hero.png", about: "/img/about.jpg" };
  try {
    const { results } = await getEnv()
      .DB.prepare(
        `SELECT s.key AS k, s.value AS v FROM portfolio_settings s
           JOIN portfolio_public_media p ON p.media_id = s.value
          WHERE s.key IN ('hero_media','about_media')`,
      )
      .all<{ k: string; v: string }>();
    const out = { ...fallback };
    for (const r of results) {
      if (r.k === "hero_media") out.hero = `/media/${r.v}`;
      if (r.k === "about_media") out.about = `/media/${r.v}`;
    }
    return out;
  } catch (error) {
    console.error("Could not read site images", (error as Error).message);
    return fallback;
  }
});
