// Blogs, Responsive, Notifications and Backup pages.
import { useEffect, useState } from "react";

const box = "panel-card space-y-3 p-(--p-card)";
const input = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground";
const button = "rounded-md border border-border px-3 py-2 text-xs text-foreground";
const call = async (path: string, method = "GET", body?: unknown) => {
  const r = await fetch(path, { method, ...(body ? { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } } : {}) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};
const Title = ({ children }: { children: string }) => <h1 className="font-display text-3xl text-foreground">{children}</h1>;

type Post = { id: string; title: string; body: string; published: number };

export function Blogs() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [edit, setEdit] = useState<Post | null>(null);
  const load = () => call("/api/files/posts").then(setPosts).catch(() => alert("Could not load posts"));
  useEffect(() => { load(); }, []);
  const run = (job: Promise<unknown>) => job.then(() => { setEdit(null); load(); }).catch(() => alert("Could not save"));
  return (
    <div className="space-y-(--p-gap)">
      <Title>Blogs</Title>
      {edit ? (
        <div className={box}>
          <input className={input} placeholder="Title" aria-label="Title" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
          <textarea className={input} rows={12} placeholder="Write your post" aria-label="Post" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
          <label className="flex gap-2 text-sm text-foreground"><input type="checkbox" checked={!!edit.published} onChange={(e) => setEdit({ ...edit, published: e.target.checked ? 1 : 0 })} />Published</label>
          <div className="flex gap-2">
            <button type="button" className={button} disabled={!edit.title.trim()} onClick={() => run(call(`/api/files/posts/${edit.id}`, "PUT", edit))}>Save</button>
            <button type="button" className={button} onClick={() => setEdit(null)}>Cancel</button>
          </div>
        </div>
      ) : <button type="button" className={button} onClick={() => setEdit({ id: crypto.randomUUID(), title: "", body: "", published: 0 })}>New post</button>}
      {posts.map((p) => (
        <div key={p.id} className={box}>
          <p className="text-sm text-foreground">{p.title}</p>
          <p className="text-xs text-muted-foreground">{p.published ? "Published" : "Draft"}</p>
          <div className="flex gap-2">
            <button type="button" className={button} onClick={() => setEdit(p)}>Edit</button>
            <button type="button" className={button} onClick={() => confirm("Delete this post?") && run(call(`/api/files/posts/${p.id}`, "DELETE"))}>Delete</button>
          </div>
        </div>
      ))}
    </div>
  );
}

const PARTS: Record<string, [string, string]> = {
  name: ["Big name on home", "h1.font-script"], intro: ["Intro text on home", "main section p.rise-in"], explore: ["“Explore the work” button", 'a.rise-in[href="#work"]'],
  lines: ["Drawn lines on home", "main section.sticky>svg:first-child"], work: ["Projects section", "main>#work"], footer: ["Footer", "footer"],
};
const DEVICES: [string, string, string][] = [["phone", "Phone", "(max-width:767px)"], ["computer", "Tablet and computer", "(min-width:768px)"]];

export function Responsive() {
  const [content, setContent] = useState<any>(null);
  const [data, setData] = useState<any>({});
  useEffect(() => { call("/api/content").then((c) => { setContent(c); setData(c.responsive ?? {}); }).catch(() => alert("Could not load")); }, []);
  if (!content) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const save = async () => {
    const rules = DEVICES.map(([id, , query]) => {
      const d = data[id] ?? {};
      const size = d.size && d.size !== 100 ? `html{font-size:${d.size}%}` : "";
      const hide = (d.hidden ?? []).map((k: string) => `${PARTS[k]?.[1]}{display:none!important}`).join("");
      return size || hide ? `@media ${query}{${size}${hide}}` : "";
    }).join("");
    try {
      const fresh = await call("/api/content");
      const own = String(fresh.css ?? "").replace(/\/\* devices \*\/[\s\S]*?\/\* end devices \*\//g, "").trim();
      await call("/api/content", "PUT", { ...fresh, responsive: data, css: [own, rules && `/* devices */\n${rules}\n/* end devices */`].filter(Boolean).join("\n") });
      alert("Saved");
    } catch { alert("Could not save"); }
  };
  return (
    <div className="space-y-(--p-gap)">
      <Title>Responsive</Title>
      {DEVICES.map(([id, label]) => {
        const d = data[id] ?? {};
        const hidden: string[] = d.hidden ?? [];
        const set = (part: object) => setData({ ...data, [id]: { ...d, ...part } });
        return (
          <div key={id} className={box}>
            <p className="text-sm text-foreground">{label}</p>
            <label className="block text-xs text-muted-foreground">Text size: {d.size ?? 100}%
              <input type="range" min={70} max={140} step={5} className="w-full" value={d.size ?? 100} onChange={(e) => set({ size: Number(e.target.value) })} />
            </label>
            {Object.entries(PARTS).map(([k, [name]]) => (
              <label key={k} className="flex gap-2 text-sm text-foreground">
                <input type="checkbox" checked={!hidden.includes(k)} onChange={(e) => set({ hidden: e.target.checked ? hidden.filter((x) => x !== k) : [...hidden, k] })} />{name}
              </label>
            ))}
          </div>
        );
      })}
      <button type="button" className={button} onClick={save}>Save</button>
    </div>
  );
}

export function Notifications() {
  const [items, setItems] = useState<any[]>([]);
  const [seen] = useState(() => Number(localStorage.getItem("seen") ?? 0));
  const [allowed, setAllowed] = useState(typeof Notification !== "undefined" && Notification.permission === "granted");
  useEffect(() => {
    let newest = Date.now();
    const load = () => call("/api/messages").then((m) => {
      setItems(m);
      if (typeof Notification !== "undefined" && Notification.permission === "granted")
        for (const x of m) if (x.created_at > newest) new Notification(`New message from ${x.name}`);
      newest = Math.max(newest, ...m.map((x: any) => x.created_at));
      localStorage.setItem("seen", String(Date.now()));
    }).catch(() => {});
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="space-y-(--p-gap)">
      <Title>Notifications</Title>
      {typeof Notification !== "undefined" && !allowed && <button type="button" className={button} onClick={() => Notification.requestPermission().then((p) => setAllowed(p === "granted"))}>Alert me while this page is open</button>}
      {!items.length && <p className="text-sm text-muted-foreground">No messages yet.</p>}
      {items.slice(0, 30).map((m) => (
        <div key={m.id} className={box}>
          <p className="text-sm text-foreground">{m.created_at > seen ? "● New · " : ""}Message from {m.name}</p>
          <p className="truncate text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()} · {m.message}</p>
        </div>
      ))}
    </div>
  );
}

export function Backup() {
  const [status, setStatus] = useState("");
  const download = async () => {
    try {
      const [content, projects, posts, messages] = await Promise.all(["/api/content", "/api/projects", "/api/files/posts", "/api/messages"].map((p) => call(p)));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ content, projects, posts, messages }, null, 2)], { type: "application/json" }));
      a.download = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setStatus("Backup downloaded");
    } catch { setStatus("Could not make the backup"); }
  };
  const restore = async (file?: File) => {
    if (!file || !confirm("Replace the site's texts and design, and add back projects and posts from this file?")) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data.content || !Array.isArray(data.projects) || !Array.isArray(data.posts)) throw new Error();
      setStatus("Restoring…");
      await call("/api/content", "PUT", data.content);
      for (const p of data.projects) await call(`/api/projects/${p.id}`, "PUT", p);
      for (const p of data.posts) await call(`/api/files/posts/${p.id}`, "PUT", p);
      setStatus("Restored");
    } catch { setStatus("Restore failed: check the file and try again"); }
  };
  return (
    <div className="space-y-(--p-gap)">
      <Title>Backup</Title>
      <div className={box}>
        <p className="text-xs text-muted-foreground">Texts, design, projects, posts and messages. Image files are not included.</p>
        <button type="button" className={button} onClick={download}>Download backup</button>
        <label className="block text-sm text-foreground">Restore from a backup file
          <input type="file" accept="application/json" className="mt-2 block w-full text-xs" onChange={(e) => restore(e.target.files?.[0])} />
        </label>
        {status && <p className="text-xs text-foreground">{status}</p>}
      </div>
    </div>
  );
}
