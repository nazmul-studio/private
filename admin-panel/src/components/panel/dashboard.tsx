// Dashboard with real numbers only: data from the store, page views from /api/stats.
import { useEffect, useState } from "react";
import { usePanel } from "./store";

export function Dashboard() {
  const { projects, messages, media, go } = usePanel();
  const [days, setDays] = useState<{ day: string; n: number }[] | null>(null);
  useEffect(() => {
    fetch("/api/stats").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => setDays(Array.isArray(d) ? d : null)).catch(() => setDays(null));
  }, []);
  const week = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * 864e5).toISOString().slice(0, 10))
    .map((day) => ({ day, n: days?.find((d) => d.day === day)?.n ?? 0 }));
  const max = Math.max(1, ...week.map((d) => d.n));
  const stats = [
    { label: "Projects", value: projects.length, note: `${projects.filter((p) => p.status === "Published").length} published`, open: () => go("projects") },
    { label: "Messages", value: messages.length, note: "from the contact form", open: () => go("messages") },
    { label: "Vault images", value: media.length, note: "available to use", open: () => window.open("https://vault.itsnazmul.cv") },
    { label: "Page views", value: days ? week.reduce((s, d) => s + d.n, 0) : "–", note: "last 7 days", open: () => window.open("https://itsnazmul.cv") },
  ];
  return (
    <div className="space-y-(--p-gap)">
      <h1 className="font-display text-3xl text-foreground">Dashboard</h1>
      <ul className="grid grid-cols-2 gap-(--p-gap) lg:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label}>
            <button type="button" onClick={s.open} className="panel-card block w-full p-(--p-card) text-left">
              <p className="truncate text-xs text-muted-foreground">{s.label}</p>
              <p className="font-display mt-2 text-4xl leading-none text-foreground tabular-nums">{s.value}</p>
              <p className="mt-2 truncate text-xs text-muted-foreground">{s.note}</p>
            </button>
          </li>
        ))}
      </ul>
      <div className="panel-card p-(--p-card)">
        <p className="text-sm text-foreground">Page views, last 7 days</p>
        {days ? (
          <div className="mt-4 flex h-40 items-end gap-2">
            {week.map((d) => (
              <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-xs text-muted-foreground">
                <span>{d.n}</span>
                <div className="w-full rounded-sm bg-primary" style={{ height: `${(d.n / max) * 75}%` }} />
                <span>{d.day.slice(8)}</span>
              </div>
            ))}
          </div>
        ) : <p className="mt-3 text-sm text-muted-foreground">Not available right now.</p>}
      </div>
      <div className="panel-card p-(--p-card)">
        <p className="text-sm text-foreground">Latest messages</p>
        {messages.length === 0 && <p className="mt-3 text-sm text-muted-foreground">No messages yet.</p>}
        {messages.slice(0, 5).map((m) => (
          <button type="button" key={m.id} onClick={() => go("messages")} className="mt-3 block w-full text-left">
            <p className="truncate text-sm text-foreground">{m.name}</p>
            <p className="truncate text-xs text-muted-foreground">{m.message}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
