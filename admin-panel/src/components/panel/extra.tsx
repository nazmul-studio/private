// Animation and menu pages. Each reads and writes the site content, then reloads the panel.
import { useEffect, useState } from "react";

type Item = { title: string; link: string };
const box = "panel-card space-y-3 p-(--p-card)";
const input = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground";
const button = "rounded-md border border-border px-3 py-2 text-xs text-foreground";

function useContent() {
  const [content, setContent] = useState<any>(null);
  useEffect(() => { fetch("/api/content").then((r) => (r.ok ? r.json() : null)).then(setContent).catch(() => setContent(null)); }, []);
  const save = async (next: any) => {
    const r = await fetch("/api/content", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
    if (r.ok) location.reload(); else alert("Could not save (" + r.status + ")");
  };
  return { content, save };
}

const on = (sel: string, name: string, frames: string, how = "both") => `@keyframes ${name}{${frames}}${sel}{animation:${name} calc(.9s * var(--speed)) ease ${how}}`;
const MOTION: Record<string, Record<string, string>> = {
  page: {
    "Fade in": on("main", "pf", "from{opacity:0}", "backwards"), "Slide up": on("main", "pu", "from{opacity:0;transform:translateY(60px)}", "backwards"),
    "Slide from left": on("main", "pl", "from{opacity:0;transform:translateX(-60px)}", "backwards"), "Zoom in": on("main", "pz", "from{opacity:0;transform:scale(.92)}", "backwards"),
    "Blur in": on("main", "pb", "from{opacity:0;filter:blur(16px)}", "backwards"), "Flip in": on("main", "pp", "from{opacity:0;transform:perspective(900px) rotateX(14deg)}", "backwards"),
  },
  heading: {
    "Rise": on("h1,h2", "hr", "from{opacity:0;translate:0 40px}"), "Blur": on("h1,h2", "hb", "from{filter:blur(14px)}"),
    "Slide in": on("h1,h2", "hs", "from{opacity:0;translate:-50px 0}"), "Spacing": on("h1,h2", "hw", "from{letter-spacing:.2em;opacity:0}"),
    "Glow pulse": "@keyframes hg{50%{text-shadow:0 0 24px currentColor}}h1,h2{animation:hg calc(3s * var(--speed)) ease infinite}",
    "Float": "@keyframes hf{50%{translate:0 -10px}}h1,h2{animation:hf calc(4s * var(--speed)) ease-in-out infinite}",
  },
  hover: {
    "Lift": "a,button{transition:translate .25s}a:hover,button:hover{translate:0 -3px}", "Grow": "a,button{transition:scale .25s}a:hover,button:hover{scale:1.08}",
    "Glow": "a:hover,button:hover{text-shadow:0 0 12px currentColor}", "Tilt": "a,button{transition:rotate .25s}a:hover,button:hover{rotate:-3deg}",
    "Underline": "a:hover{text-decoration:underline;text-underline-offset:6px}",
  },
  image: {
    "Zoom on hover": "main img{transition:scale .6s}main img:hover{scale:1.05}", "Float": "@keyframes if{50%{translate:0 -12px}}main img{animation:if calc(5s * var(--speed)) ease-in-out infinite}",
    "Color on hover": "main img{transition:filter .6s}main img:hover{filter:grayscale(0)}", "Reveal": on("main img", "ir", "from{clip-path:inset(0 0 100% 0)}", "backwards"),
    "Tilt on hover": "main img{transition:rotate .4s}main img:hover{rotate:2deg}",
  },
};
const SPEEDS: Record<string, number> = { Slow: 1.8, Normal: 1, Fast: 0.5 };
const START = "/* animations: set on the Animation page */", END = "/* end animations */";

export function Animation() {
  const { content, save } = useContent();
  const [pick, setPick] = useState<Record<string, string>>({});
  useEffect(() => { setPick(content?.anim ?? {}); }, [content]);
  if (!content) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const apply = () => {
    const rules = Object.keys(MOTION).map((k) => MOTION[k]?.[pick[k] ?? ""] ?? "").join("");
    const own = String(content.css ?? "").replace(/\/\* animations: [\s\S]*?\/\* end animations \*\//g, "").trim();
    const block = rules ? `${START}\n@media (prefers-reduced-motion:no-preference){:root{--speed:${SPEEDS[pick["speed"] ?? ""] ?? 1}}${rules}}\n${END}` : "";
    save({ ...content, anim: pick, css: [own, block].filter(Boolean).join("\n") });
  };
  const choices: [string, string, string[]][] = [["page", "Page entrance", Object.keys(MOTION["page"]!)], ["heading", "Headings", Object.keys(MOTION["heading"]!)],
    ["hover", "Links and buttons", Object.keys(MOTION["hover"]!)], ["image", "Images", Object.keys(MOTION["image"]!)], ["speed", "Speed", Object.keys(SPEEDS)]];
  return (
    <div className="space-y-(--p-gap)">
      <h1 className="font-display text-3xl text-foreground">Animation</h1>
      <div className={box}>
        {choices.map(([key, label, options]) => (
          <label key={key} className="block text-xs text-muted-foreground">{label}
            <select className={input} value={pick[key] ?? ""} onChange={(e) => setPick({ ...pick, [key]: e.target.value })}>
              <option value="">{key === "speed" ? "Normal" : "Site default"}</option>
              {options.map((o) => <option key={o}>{o}</option>)}
            </select>
          </label>
        ))}
        <button type="button" className={button} onClick={apply}>Save</button>
      </div>
    </div>
  );
}

const MENUS: [string, string, string][] = [
  ["menu", "Top and footer menu", "Work|/#work,About|/about,Contact|/contact"],
  ["side", "Side menu (the two-line button)", "Home|/,About|/about,Projects|/#work,Blogs|/blogs,Contact|/contact"],
];

export function MenuEditor() {
  const { content, save } = useContent();
  const [lists, setLists] = useState<Record<string, Item[]>>({});
  useEffect(() => {
    if (content) setLists(Object.fromEntries(MENUS.map(([k, , d]) => [k, content[k] ?? d.split(",").map((s) => { const [title, link] = s.split("|"); return { title, link }; })])));
  }, [content]);
  if (!content) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const set = (key: string, list: Item[]) => setLists({ ...lists, [key]: list });
  return (
    <div className="space-y-(--p-gap)">
      <h1 className="font-display text-3xl text-foreground">Navigation</h1>
      {MENUS.map(([key, label]) => {
        const list = lists[key] ?? [];
        const move = (i: number, to: number) => { const next = [...list]; const [x] = next.splice(i, 1); next.splice(to, 0, x!); set(key, next); };
        return (
          <div key={key} className={box}>
            <p className="text-sm text-foreground">{label}</p>
            {list.map((item, i) => (
              <div key={i} className="space-y-2 border-b border-border pb-3">
                <input className={input} aria-label="Name" placeholder="Name" value={item.title} onChange={(e) => set(key, list.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <input className={input} aria-label="Link" placeholder="/about or https://…" value={item.link} onChange={(e) => set(key, list.map((x, j) => (j === i ? { ...x, link: e.target.value } : x)))} />
                <div className="flex gap-2">
                  <button type="button" className={button} disabled={i === 0} onClick={() => move(i, i - 1)}>↑</button>
                  <button type="button" className={button} disabled={i === list.length - 1} onClick={() => move(i, i + 1)}>↓</button>
                  <button type="button" className={button} onClick={() => set(key, list.filter((_, j) => j !== i))}>Remove</button>
                </div>
              </div>
            ))}
            <button type="button" className={button} onClick={() => set(key, [...list, { title: "", link: "/" }])}>Add item</button>
          </div>
        );
      })}
      <button type="button" className={button} onClick={() => save({ ...content, ...Object.fromEntries(Object.entries(lists).map(([k, l]) => [k, l.filter((x) => x.title.trim() && /^(\/|https:\/\/|mailto:|tel:)/.test(x.link))])) })}>Save menus</button>
    </div>
  );
}
