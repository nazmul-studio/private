// Contact form fields editor, and the Analytics page.
import { useEffect, useState } from "react";

type Row = { id: string; title: string; long?: boolean; required?: boolean };
const box = "panel-card space-y-3 p-(--p-card)";
const input = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground";
const button = "rounded-md border border-border px-3 py-2 text-xs text-foreground";
const FIXED = ["name", "email", "message"];
const BASE: [string, string][] = [["name", "Your name"], ["email", "Email"], ["company", "Company (optional)"], ["budget", "Budget"], ["message", "About the project"]];
const get = () => fetch("/api/content").then((r) => (r.ok ? r.json() : Promise.reject()));

export function FormEditor() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => { get().then((c) => setRows(c.form ?? BASE.map(([id, title]) => ({ id, title: c.contact?.[id] ?? title })))).catch(() => setRows(null)); }, []);
  if (!rows) return null;
  const change = (i: number, part: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...part } : r)));
  const move = (i: number, to: number) => { const next = [...rows]; const [x] = next.splice(i, 1); next.splice(to, 0, x!); setRows(next); };
  const save = async () => {
    try {
      const content = await get();
      const r = await fetch("/api/content", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...content, form: rows.filter((x) => x.title.trim()) }) });
      if (!r.ok) throw new Error();
      location.reload();
    } catch { alert("Could not save"); }
  };
  return (
    <div className={box + " mb-(--p-gap)"}>
      <p className="text-sm text-foreground">Form fields and their order</p>
      {rows.map((row, i) => (
        <div key={row.id} className="space-y-2 border-b border-border pb-3">
          <input className={input} aria-label="Field name" value={row.title} onChange={(e) => change(i, { title: e.target.value })} />
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <button type="button" className={button} disabled={i === 0} onClick={() => move(i, i - 1)}>↑</button>
            <button type="button" className={button} disabled={i === rows.length - 1} onClick={() => move(i, i + 1)}>↓</button>
            {!BASE.some(([id]) => id === row.id) && <>
              <label><input type="checkbox" checked={!!row.long} onChange={(e) => change(i, { long: e.target.checked })} /> Large box</label>
              <label><input type="checkbox" checked={!!row.required} onChange={(e) => change(i, { required: e.target.checked })} /> Required</label>
            </>}
            {!FIXED.includes(row.id) && <button type="button" className={button} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>}
          </div>
        </div>
      ))}
      <div className="flex gap-2">
        <button type="button" className={button} onClick={() => setRows([...rows, { id: "x" + Date.now(), title: "" }])}>Add field</button>
        <button type="button" className={button} onClick={save}>Save form</button>
      </div>
    </div>
  );
}

type Hit = { day: string; kind: string; name: string; n: number };

export function Analytics() {
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [range, setRange] = useState(7);
  useEffect(() => { fetch("/api/analytics").then((r) => r.json()).then((d) => setHits(Array.isArray(d) ? d : [])).catch(() => setHits([])); }, []);
  if (!hits) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const from = new Date(Date.now() - (range - 1) * 864e5).toISOString().slice(0, 10);
  const table = (title: string, kind: string, key: "name" | "day" = "name") => {
    const sum = new Map<string, number>();
    for (const h of hits) if (h.kind === kind && h.day >= from) sum.set(h[key], (sum.get(h[key]) ?? 0) + h.n);
    const list = [...sum].sort((a, b) => (key === "day" ? b[0].localeCompare(a[0]) : b[1] - a[1]));
    const max = Math.max(1, ...list.map((x) => x[1]));
    return (
      <div className={box}>
        <p className="text-sm text-foreground">{title}</p>
        {!list.length && <p className="text-xs text-muted-foreground">Nothing yet.</p>}
        {list.map(([name, n]) => (
          <div key={name} className="text-xs text-muted-foreground">
            <div className="flex justify-between gap-3"><span className="truncate">{name}</span><span className="text-foreground">{n}</span></div>
            <div className="mt-1 h-1 rounded bg-primary" style={{ width: `${(n / max) * 100}%` }} />
          </div>
        ))}
      </div>
    );
  };
  return (
    <div className="space-y-(--p-gap)">
      <h1 className="font-display text-3xl text-foreground">Analytics</h1>
      <div className="flex gap-2">{[1, 7, 30].map((d) => <button type="button" key={d} className={button + (range === d ? " bg-primary" : "")} onClick={() => setRange(d)}>{d === 1 ? "Today" : `${d} days`}</button>)}</div>
      {table("Views by day", "device", "day")}
      {table("Pages", "page")}
      {table("Came from", "from")}
      {table("Device", "device")}
    </div>
  );
}
