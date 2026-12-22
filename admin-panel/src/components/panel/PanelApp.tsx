import { useEffect, useState, type CSSProperties } from "react";
import { Bell, Menu, PanelLeftClose, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingsPage } from "./SettingsPage";
import { SETTINGS, type SettingsId } from "./config";
import { Dashboard, ProjectsPage, BlogsPage, MessagesPage, MediaPage, SectionsPage } from "./content";
import { SystemPage } from "./SystemPage";
import { NAV, NAV_ITEMS, type SectionId } from "./nav";
import { family } from "./previews";
import { PanelProvider, asBool, asNumber, asText, usePanel } from "./store";

export function PanelApp({ section, onSection }: { section: SectionId; onSection: (section: SectionId) => void }) {
  return <PanelProvider section={section} onSection={onSection}><PanelShell /></PanelProvider>;
}

function PanelShell() {
  const { section, go, values, set, changed, markSaved, notices } = usePanel();
  const [mobile, setMobile] = useState(false);
  const [query, setQuery] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const collapsed = asBool(values["adminui.collapsed"]);
  const entry = NAV_ITEMS.find((item) => item.id === section);
  const color = (name: string) => asText(values[`adminui.${name}`]);
  const style = {
    "--background": color("bg"), "--foreground": color("text"), "--card": color("card"),
    "--card-foreground": color("text"), "--popover": color("card"), "--popover-foreground": color("text"),
    "--border": color("border"), "--input": color("border"), "--primary": color("accent"),
    "--primary-foreground": "#101010", "--ring": color("accent"), "--muted": color("card"),
    "--muted-foreground": asText(values["adminui.mode"]) === "Light" ? "#666660" : "#a3a3a3",
    "--accent": color("border"), "--accent-foreground": color("text"),
    "--radius": `${asNumber(values["adminui.radius"], 12)}px`,
    "--p-heading": `${asNumber(values["adminui.headingSize"], 36)}px`,
    "--p-card": `${asText(values["adminui.cardSize"]) === "Small" ? 16 : asText(values["adminui.cardSize"]) === "Large" ? 32 : 24}px`,
    "--p-gap": `${24 * asNumber(values["adminui.spacing"], 100) / 100}px`,
    "--p-button": `${asText(values["adminui.buttonSize"]) === "Small" ? 30 : asText(values["adminui.buttonSize"]) === "Large" ? 44 : 36}px`,
    "--p-button-radius": `${asNumber(values["adminui.buttonRadius"], 8)}px`,
    "--p-input": `${asNumber(values["adminui.inputHeight"], 36)}px`,
    "--p-row": `${asNumber(values["adminui.rowHeight"], 52)}px`,
    "--p-table": `${asNumber(values["adminui.tableFont"], 14)}px`,
    "--panel-width": `${collapsed ? 76 : asNumber(values["adminui.sidebarWidth"], 256)}px`,
    fontFamily: family(asText(values["adminui.font"])), fontSize: `${asNumber(values["adminui.fontSize"], 16)}px`,
    colorScheme: asText(values["adminui.mode"]) === "Light" ? "light" : "dark",
  } as CSSProperties;
  const choose = (id: SectionId, tab?: number) => { go(id, tab); setMobile(false); setQuery(""); };
  const matches = NAV_ITEMS.filter((item) => `${item.label} ${item.hint}`.toLowerCase().includes(query.toLowerCase()));
  const fields = Object.entries(SETTINGS).flatMap(([id, tabs]) => tabs.flatMap((tab, index) => tab.groups.flatMap((group) => group.fields
    .filter((field) => field.l.toLowerCase().includes(query.toLowerCase()))
    .map((field) => ({ id: id as SettingsId, tab: index, label: field.l, key: field.k }))))).slice(0, 12);
  return <div data-testid="panel-app" data-ready={ready} style={style} className={`panel-scope min-h-screen bg-background text-foreground ${asBool(values["adminui.animations"]) ? "" : "panel-still"}`}>
    {mobile && <button aria-label="Close navigation overlay" className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setMobile(false)} />}
    <aside aria-label="Panel sidebar" className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border transition-transform lg:w-(--panel-width) lg:translate-x-0 ${mobile ? "translate-x-0" : "-translate-x-full"}`} style={{ background: color("sidebar") }}>
      <div className="flex h-20 items-center justify-between px-5"><span className="font-semibold tracking-tight">{collapsed ? "DS" : "Design Studio"}</span><Button variant="ghost" size="icon" aria-label="Close navigation" className="lg:hidden" onClick={() => setMobile(false)}><X /></Button></div>
      <nav aria-label="Panel sections" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {NAV.map((group) => <div key={group.title} className="mb-5"><p className="px-3 pb-2 text-[10px] tracking-[.18em] text-muted-foreground uppercase">{collapsed ? "·" : group.title}</p>{group.items.map(({ id, label, icon: Icon }) => <button key={id} title={label} aria-label={label} aria-current={section === id ? "page" : undefined} onClick={() => choose(id)} className={`mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs transition-colors ${section === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}><Icon className="shrink-0" size={asNumber(values["adminui.iconSize"], 16)} />{!collapsed && label}</button>)}</div>)}
      </nav><div className="border-t border-border p-4 text-xs text-muted-foreground">{collapsed ? "DEMO" : "Independent demo · v1.0"}</div>
    </aside>
    <div className="lg:ml-(--panel-width)">
      <header className="sticky top-0 z-30 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 sm:px-8" style={{ height: asNumber(values["adminui.headerHeight"], 60), background: color("header") }}>
        <Button aria-label="Open navigation" variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobile(true)}><Menu /></Button>
        <Button aria-label="Collapse sidebar" variant="ghost" size="icon" className="hidden lg:inline-flex" onClick={() => set("adminui.collapsed", !collapsed)}><PanelLeftClose /></Button>
        <div className="relative min-w-0"><div className="flex items-center gap-2"><Search size={16} className="shrink-0 text-muted-foreground" /><Input aria-label="Search panel" placeholder="Search sections & settings…" value={query} onChange={(event) => setQuery(event.target.value)} className="max-w-md border-0 bg-transparent shadow-none" /></div>
          {query.trim() && <div className="absolute inset-x-0 top-full max-h-96 overflow-auto rounded-lg border border-border bg-popover p-2 shadow-xl">{matches.map((item) => <button key={item.id} onClick={() => choose(item.id)} className="block w-full rounded p-3 text-left text-sm hover:bg-accent">{item.label}</button>)}{fields.map((field) => <button key={field.key} onClick={() => choose(field.id, field.tab)} className="block w-full rounded p-3 text-left text-xs text-muted-foreground hover:bg-accent">{field.label}</button>)}{!matches.length && !fields.length && <p className="p-3 text-sm">No results</p>}</div>}
        </div><Button aria-label="View notifications" variant="ghost" size="icon" onClick={() => choose("notifications")} className="relative"><Bell />{notices.some((notice) => !notice.read) && <span className="absolute top-1 right-1 size-2 rounded-full bg-primary" />}</Button>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-3 text-xs sm:px-8"><p className="text-muted-foreground">Standalone demo · sample data · changes reset on reload</p><Button size="sm" disabled={!changed || !ready} onClick={() => { markSaved(); toast.success("Demo changes applied for this session only."); }}>Apply demo{changed ? ` (${changed})` : ""}</Button></div>
      <main aria-label={entry?.label} className="mx-auto max-w-7xl p-4 sm:p-8"><PanelContent section={section} /></main>
    </div>
  </div>;
}
function PanelContent({ section }: { section: SectionId }) {
  switch (section) {
    case "dashboard": return <Dashboard />;
    case "projects": return <ProjectsPage />;
    case "blogs": return <BlogsPage />;
    case "messages": return <MessagesPage />;
    case "media": return <MediaPage />;
    case "sections": return <SectionsPage />;
    case "analytics": case "notifications": case "security": case "backup": case "logs": return <SystemPage id={section} />;
    default: return <SettingsPage id={section} />;
  }
}