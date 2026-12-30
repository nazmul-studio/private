// Connects the panel to the admin API (src/admin.ts and src/admin-media.ts in the repo root).
import { toast } from "sonner";
import { type Row, type Value } from "./config";
import type { MediaItem, Message, Project } from "./mock";

const SITE_URL = "/api/thumb/";
type Group = Record<string, string>;
export type Content = Record<string, Group | string>;

async function api(path: string, method = "GET", body?: unknown) {
  const r = await fetch(`/api/${path}`, { method, ...(body ? { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } } : {}) });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}
export const failed = (e: unknown) => { toast.error(`Could not save or load (${(e as Error).message}). Reload the page.`); };

// panel setting -> [site content group, key]
const MAP: Record<string, [string, string]> = {
  "contact.title": ["contact", "title"], "contact.name": ["contact", "name"], "contact.email": ["contact", "email"], "contact.company": ["contact", "company"], "contact.budget": ["contact", "budget"], "contact.message": ["contact", "message"], "contact.button": ["contact", "button"], "contact.sent": ["contact", "sent"], "contact.thanks": ["contact", "thanks"],
  "nav.work": ["nav", "work"], "nav.about": ["nav", "about"], "nav.contact": ["nav", "contact"], "footer.next": ["footer", "next"], "footer.cta": ["footer", "cta"],
  "footer.email": ["footer", "email"], "footer.facebook": ["footer", "facebook"], "footer.whatsapp": ["footer", "whatsapp"], "footer.github": ["footer", "github"],
  "type.base": ["size", "base"], "type.name": ["size", "name"], "type.heading": ["size", "heading"],
  "home.hero.name": ["site", "name"], "home.hero.profession": ["site", "role"], "home.hero.subtitle": ["site", "company"],
  "home.hero.location": ["site", "city"], "home.hero.description": ["site", "intro"],
  "about.heading": ["about", "title"], "about.intro": ["about", "lead"], "about.description": ["about", "body"],
  "design.background": ["color", "background"], "design.text": ["color", "foreground"],
  "design.font": ["font", "body"], "design.fontPrimary": ["font", "display"], "design.fontSecondary": ["font", "script"],
};
const IMAGES = [["home.hero.profile", "hero"], ["about.image", "about"]] as const;
const idOf = (url: unknown) => (String(url).startsWith(SITE_URL) ? String(url).slice(SITE_URL.length) : null);

export async function load() {
  const [p, m, lib, content] = await Promise.all([api("projects"), api("messages"), api("library"), api("content")]);
  const projects: Project[] = p.map((x: any) => ({
    id: x.id, title: x.title, category: x.category, year: x.year, description: x.description,
    image: x.image_media_id ? SITE_URL + x.image_media_id : "", images: [], github: "", live: x.link_url ?? "", tech: [], featured: false,
    status: x.published ? "Published" : "Draft", visible: true, seoTitle: "", seoDescription: "", ratio: "4 / 3", radius: 4, hover: "3D tilt",
  }));
  const messages: Message[] = m.map((x: any) => ({ ...x, date: new Date(x.created_at).toISOString(), read: false, starred: false, archived: false }));
  const media: MediaItem[] = lib.files.map((x: any) => ({ id: x.id, name: x.name, url: SITE_URL + x.id, kind: "image", category: "Projects", sizeKb: Math.round(x.size / 1024), width: 0, height: 0, alt: "", used: true }));
  const values: Record<string, Value> = {};
  for (const [key, [g, k]] of Object.entries(MAP)) {
    const v = (content as any)[g]?.[k];
    if (v) values[key] = g === "size" ? Number(v) : v;
  }
  const services = (content.about as Group | undefined)?.["services"];
  if (services) values["about.services"] = services.split("\n").map((title, i) => ({ id: `s${i}`, title }));
  for (const [key, slot] of IMAGES) if (lib[slot]) values[key] = SITE_URL + lib[slot];
  if (content.css) values["design.css"] = content.css;
  return { projects, messages, media, values, content: content as Content };
}

const row = (p: Project, i: number) => ({
  title: p.title, category: p.category, year: p.year, description: p.description,
  image_media_id: idOf(p.image),
  link_url: p.live, sort_order: i, published: p.status === "Published" && p.visible,
});

let queue: Promise<unknown> = Promise.resolve();
const later = (job: () => Promise<unknown>) => { queue = queue.then(job).catch(failed); };

export function saveProjects(before: Project[], after: Project[]) {
  const old = new Map(before.map((p, i) => [p.id, JSON.stringify(row(p, i))]));
  after.forEach((p, i) => { const r = row(p, i); if (old.get(p.id) !== JSON.stringify(r)) later(() => api(`projects/${p.id}`, "PUT", r)); });
  for (const p of before) if (!after.some((a) => a.id === p.id)) later(() => api(`projects/${p.id}`, "DELETE"));
}
export function deleteMessages(before: Message[], after: Message[]) {
  for (const m of before) if (!after.some((a) => a.id === m.id)) later(() => api(`messages/${m.id}`, "DELETE"));
}

// Only settings that differ from the panel's defaults are written, so untouched ones keep the site's own look.
export function saveValues(values: Record<string, Value>, saved: Record<string, Value>, content: Content) {
  const next: any = structuredClone(content);
  const changed = (k: string) => JSON.stringify(values[k]) !== JSON.stringify(saved[k]);
  for (const [key, [g, k]] of Object.entries(MAP)) if (changed(key)) {
    const v = String(values[key]).trim();
    if (v) (next[g] ||= {})[k] = v; else delete next[g]?.[k];
  }
  if (changed("design.css")) next.css = String(values["design.css"]);
  if (changed("about.services")) (next.about ||= {}).services = (values["about.services"] as Row[]).map((r) => String(r["title"])).join("\n");
  later(async () => { await api("content", "PUT", next); Object.assign(content, next); toast.success("Saved to the website."); });
  if (IMAGES.some(([k]) => changed(k))) later(() => api("images", "PUT", Object.fromEntries(IMAGES.map(([k, slot]) => [slot, idOf(values[k])]))));
}
