import { useState } from "react";
import { Download, CheckCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Bars, Card, Empty, PageHead, Seg, StatusDot } from "./bits";
import { AUDIT, BACKUPS, LOAD_TIMES, LOGINS, LOGS, SESSIONS, VISITS } from "./mock";
import { usePanel } from "./store";

export function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SystemPage({ id }: { id: "analytics" | "notifications" | "security" | "backup" | "logs" }) {
  switch (id) {
    case "analytics": return <Analytics />;
    case "notifications": return <Notifications />;
    case "security": return <Security />;
    case "backup": return <Backup />;
    case "logs": return <Logs />;
  }
}
function Analytics() {
  const [period, setPeriod] = useState("Daily");
  const data = period === "Weekly" ? VISITS.Weekly : period === "Monthly" ? VISITS.Monthly : VISITS.Daily;
  return <div className="space-y-(--p-gap)"><PageHead title="Analytics" desc="Sample traffic only. No tracking service is connected." /><Seg label="Traffic period" value={period} options={["Daily", "Weekly", "Monthly"]} onChange={setPeriod} />
    <div className="grid gap-4 sm:grid-cols-3">{([["Visits", data.reduce((sum, [, n]) => sum + n, 0).toLocaleString()], ["Bounce rate", "32.4%"], ["Average session", "2m 18s"]] as const).map(([label, value]) => <Card key={label} title={label}><p className="text-3xl font-semibold">{value}</p><p className="mt-2 text-xs text-muted-foreground">Demo metric</p></Card>)}</div>
    <Card title="Visitor trend"><Bars data={data} label="Sample visits" /></Card><div className="grid gap-4 md:grid-cols-2"><Card title="Top pages"><Bars data={[["Home", 584], ["Projects", 412], ["About", 218], ["Contact", 176]]} label="Sample page views" /></Card><Card title="Devices"><Bars data={[["Desktop", 52], ["Mobile", 39], ["Tablet", 9]]} label="Sample device share" unit="%" /></Card></div>
  </div>;
}
function Notifications() {
  const { notices, setNotices } = usePanel();
  const [filter, setFilter] = useState("All");
  const [email, setEmail] = useState(true);
  const rows = notices.filter((notice) => filter !== "Unread" || !notice.read);
  return <div className="space-y-(--p-gap)"><PageHead title="Notifications" desc="Demo alerts. Actions affect this session only."><Button variant="outline" onClick={() => setNotices((current) => current.map((notice) => ({ ...notice, read: true })))}><CheckCheck /> Mark all read</Button></PageHead><Seg label="Notification filter" value={filter} options={["All", "Unread"]} onChange={setFilter} />
    <Card title="Alerts">{!rows.length && <Empty>No notifications</Empty>}<ul className="divide-y divide-border">{rows.map((notice) => <li key={notice.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-4"><button className="min-w-0 text-left" onClick={() => setNotices((current) => current.map((n) => n.id === notice.id ? { ...n, read: !n.read } : n))}><p className={`text-sm ${notice.read ? "text-muted-foreground" : "font-semibold"}`}>{notice.title}</p><p className="mt-1 text-xs text-muted-foreground">{notice.text}</p><p className="mt-2 text-[10px] text-muted-foreground">{notice.time} · {notice.read ? "Read" : "Unread"}</p></button><Button variant="ghost" size="icon" aria-label={`Delete ${notice.title}`} onClick={() => setNotices((current) => current.filter((n) => n.id !== notice.id))}><Trash2 /></Button></li>)}</ul></Card>
    <Card title="Demo preferences"><label className="flex items-center justify-between gap-4 text-sm">Email notifications<Switch checked={email} onCheckedChange={setEmail} aria-label="Email notifications" /></label><p className="mt-3 text-xs text-muted-foreground">Preview only. No emails will be sent.</p></Card></div>;
}
function Security() {
  const [sessions, setSessions] = useState(SESSIONS);
  const [twoFactor, setTwoFactor] = useState(false);
  return <div className="space-y-(--p-gap)"><PageHead title="Security" desc="Security interface preview. No accounts, sessions or access rules are connected." />
    <Card title="Two-step verification"><label className="flex items-center justify-between gap-4 text-sm">Preview two-step verification<Switch checked={twoFactor} onCheckedChange={setTwoFactor} aria-label="Preview two-step verification" /></label><p className="mt-3 text-xs text-muted-foreground">This does not protect an account or enable real verification.</p></Card>
    <Card title="Sample devices">{sessions.map((session) => <div key={session.device} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-border py-4"><div><p className="text-sm">{session.device}</p><p className="text-xs text-muted-foreground">{session.place} · {session.when}</p></div><Button size="sm" variant="outline" disabled={session.current} onClick={() => setSessions((current) => current.filter((s) => s.device !== session.device))}>{session.current ? "Current demo" : "Remove demo device"}</Button></div>)}</Card>
    <Card title="Sample sign-in history">{LOGINS.map((login) => <div key={login.when} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-border py-3 text-xs"><p>{login.device} · {login.place}<span className="mt-1 block text-muted-foreground">{login.when}</span></p><span>{login.ok ? "Successful" : "Failed"}</span></div>)}</Card>
    <Card title="Sample audit trail">{AUDIT.map((entry) => <p key={entry.when} className="border-b border-border py-3 text-xs">{entry.what}<span className="mt-1 block text-muted-foreground">{entry.who} · {entry.when}</span></p>)}</Card></div>;
}
function Backup() {
  const state = usePanel();
  const snapshot = { version: 1, demo: true, values: state.values, projects: state.projects, blogs: state.blogs, messages: state.messages, media: state.media, sections: state.sections, notices: state.notices };
  return <div className="space-y-(--p-gap)"><PageHead title="Backup & export" desc="Download your current demo content. No scheduled or cloud backups are connected." />
    <Card title="Export demo content" desc="JSON downloads include your edits from this session."><div className="flex flex-wrap gap-3"><Button onClick={() => downloadJson("panel-demo-snapshot.json", snapshot)}><Download /> Export full demo</Button><Button variant="outline" onClick={() => downloadJson("projects.json", state.projects)}>Export projects</Button><Button variant="outline" onClick={() => downloadJson("messages.json", state.messages)}>Export messages</Button><Button variant="outline" onClick={() => downloadJson("settings.json", state.values)}>Export settings</Button></div></Card>
    <Card title="Sample backup history" desc="Illustrative records, not real backups.">{BACKUPS.map((backup) => <div key={backup.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-border py-3 text-xs"><div>{backup.when}<p className="mt-1 text-muted-foreground">{backup.kind} · {backup.size}</p></div><span className="flex items-center gap-2"><StatusDot tone={backup.ok ? "ok" : "bad"} />{backup.ok ? "Sample completed" : "Sample failed"}</span></div>)}</Card><Card title="Restore & automation"><p className="text-sm text-muted-foreground">Restore, scheduled backups and permanent storage need a separately connected service. They are deliberately not active in this standalone design.</p></Card></div>;
}
function Logs() {
  const [kind, setKind] = useState("Errors");
  const [query, setQuery] = useState("");
  const data = kind === "Application" ? LOGS.Application : kind === "Failed requests" ? LOGS["Failed requests"] : LOGS.Errors;
  const rows = data.filter((entry) => `${entry.text} ${entry.level}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="space-y-(--p-gap)"><PageHead title="Logs & speed" desc="Sample logs and performance metrics; no live monitoring is connected."><Button variant="outline" onClick={() => { downloadJson("sample-logs.json", rows); toast.success("Sample logs downloaded."); }}><Download /> Export sample logs</Button></PageHead>
    <Card title="Loading time"><Bars data={LOAD_TIMES} unit="s" label="Sample loading time" /></Card><Seg label="Log category" value={kind} options={["Errors", "Application", "Failed requests"]} onChange={setKind} /><Input aria-label="Search logs" placeholder="Search sample logs…" value={query} onChange={(event) => setQuery(event.target.value)} />
    <Card title="Sample log entries">{!rows.length && <Empty>No matching logs</Empty>}{rows.map((entry) => <div key={entry.when} className="border-b border-border py-4"><p className="break-words font-mono text-xs">{entry.text}</p><p className="mt-2 text-xs text-muted-foreground">{entry.when} · {entry.level}</p></div>)}</Card></div>;
}