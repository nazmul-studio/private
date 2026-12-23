// Sections, SEO, Settings and Security pages.
import { useEffect, useState, type ReactNode } from "react";

const box = "panel-card space-y-3 p-(--p-card)";
const input = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground";
const button = "rounded-md border border-border px-3 py-2 text-xs text-foreground";
const get = (path: string) => fetch(path).then((r) => (r.ok ? r.json() : Promise.reject()));
type Data = Record<string, any>;

// One group of the saved site content. Saving re-reads the rest first, so nothing else is overwritten.
function useGroup(group: string) {
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => { get("/api/content").then((c) => setData(c[group] ?? {})).catch(() => setData(null)); }, [group]);
  const set = (key: string, value: unknown) => setData((d) => ({ ...d, [key]: value }));
  const save = async () => {
    try {
      const content = await get("/api/content");
      const r = await fetch("/api/content", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...content, [group]: data }) });
      if (!r.ok) throw new Error();
      alert("Saved");
    } catch { alert("Could not save"); }
  };
  return { data, set, save };
}

const Page = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="space-y-(--p-gap)"><h1 className="font-display text-3xl text-foreground">{title}</h1>{children}</div>
);
const Loading = () => <p className="text-sm text-muted-foreground">Loading…</p>;
const Text = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
  <label className="block text-xs text-muted-foreground">{label}<input className={input} value={value} onChange={(e) => onChange(e.target.value)} /></label>
);
const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>
);

const HOME: Record<string, string> = { hero: "Top (photo and name)", work: "Projects", footer: "Footer" };
const PARTS: [string, string][] = [["name", "Big name on home"], ["intro", "Intro text on home"], ["explore", "“Explore the work” button"], ["lines", "Drawn lines on home"], ["work", "Projects section"], ["services", "Services list on About"], ["footer", "Footer on every page"]];

export function Sections() {
  const { data, set, save } = useGroup("sections");
  if (!data) return <Loading />;
  const order: string[] = data["order"] ?? Object.keys(HOME);
  const hidden: string[] = data["hidden"] ?? [];
  const move = (i: number, to: number) => { const next = [...order]; const [x] = next.splice(i, 1); next.splice(to, 0, x!); set("order", next); };
  return (
    <Page title="Sections">
      <div className={box}>
        <p className="text-sm text-foreground">Home page order</p>
        {order.map((id, i) => (
          <div key={id} className="flex items-center justify-between gap-2 text-sm text-foreground">
            <span>{HOME[id]}</span>
            <span className="flex gap-2">
              <button type="button" className={button} disabled={i === 0} onClick={() => move(i, i - 1)}>↑</button>
              <button type="button" className={button} disabled={i === order.length - 1} onClick={() => move(i, i + 1)}>↓</button>
            </span>
          </div>
        ))}
      </div>
      <div className={box}>
        <p className="text-sm text-foreground">Show on the website</p>
        {PARTS.map(([id, label]) => <Check key={id} label={label} checked={!hidden.includes(id)} onChange={(show) => set("hidden", show ? hidden.filter((x) => x !== id) : [...hidden, id])} />)}
        <button type="button" className={button} onClick={save}>Save</button>
      </div>
    </Page>
  );
}

export function Seo() {
  const { data, set, save } = useGroup("seo");
  if (!data) return <Loading />;
  return (
    <Page title="SEO">
      {[["home", "Home"], ["about", "About"], ["contact", "Contact"], ["blogs", "Blogs"]].map(([id, label]) => (
        <div key={id} className={box}>
          <p className="text-sm text-foreground">{label} page</p>
          <Text label="Title (empty = current)" value={data[`${id}Title`] ?? ""} onChange={(v) => set(`${id}Title`, v)} />
          <Text label="Description" value={data[`${id}Description`] ?? ""} onChange={(v) => set(`${id}Description`, v)} />
        </div>
      ))}
      <div className={box}>
        <Text label="Share image link (https://…, copy from Media)" value={data["image"] ?? ""} onChange={(v) => set("image", v)} />
        <Check label="Hide the site from search engines" checked={!!data["noindex"]} onChange={(v) => set("noindex", v)} />
        <button type="button" className={button} onClick={save}>Save</button>
      </div>
    </Page>
  );
}

export function Settings() {
  const { data, set, save } = useGroup("settings");
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  useEffect(() => { get("/api/maintenance").then(setClosed).catch(() => {}); }, []);
  if (!data) return <Loading />;
  const close = async (target: "portfolio" | "vault") => {
    const also = target === "portfolio" ? " This admin panel closes too." : "";
    if (!confirm(`Put the ${target} in maintenance?${also} You can only reopen it with the link sent to your email.`)) return;
    const r = await fetch("/api/maintenance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target }) });
    if (r.ok) location.reload(); else alert("The email could not be sent, so nothing was closed.");
  };
  return (
    <Page title="Settings">
      <div className={box}>
        <p className="text-sm text-foreground">Maintenance mode</p>
        <Text label="Message visitors see on the portfolio (save it first)" value={data["message"] ?? ""} onChange={(v) => set("message", v)} />
        <button type="button" className={button} onClick={save}>Save message</button>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => close("portfolio")}>Close portfolio and admin</button>
          <button type="button" className={button} disabled={closed["vault"]} onClick={() => close("vault")}>{closed["vault"] ? "Vault is closed" : "Close vault"}</button>
        </div>
      </div>
    </Page>
  );
}

export function Security() {
  const [email, setEmail] = useState("…");
  const [last, setLast] = useState<{ at: number; email: string }[]>([]);
  useEffect(() => {
    get("/api/me").then((d) => setEmail(d.email)).catch(() => setEmail("unknown"));
    get("/api/logs").then((d) => setLast(d.slice(0, 5))).catch(() => {});
  }, []);
  return (
    <Page title="Security">
      <div className={box}>
        <p className="text-sm text-foreground">Signed in as {email}</p>
        <p className="text-xs text-muted-foreground">Login: a one-time code by email (Cloudflare Access). A session lasts 24 hours.</p>
        <a className={button + " inline-block"} href="/cdn-cgi/access/logout">Sign out</a>
      </div>
      <div className={box}>
        <p className="text-sm text-foreground">Protection</p>
        {["Every admin request is checked against your login.", "Changes are accepted only from this panel.", "Encrypted vault files are never shown here or on the website.", "The admin and website refuse to be framed by other sites."].map((t) => <p key={t} className="text-xs text-muted-foreground">✓ {t}</p>)}
      </div>
      <div className={box}>
        <p className="text-sm text-foreground">Latest changes</p>
        {!last.length && <p className="text-xs text-muted-foreground">None recorded yet.</p>}
        {last.map((r, i) => <p key={i} className="text-xs text-muted-foreground">{new Date(r.at).toLocaleString()} · {r.email}</p>)}
      </div>
    </Page>
  );
}
