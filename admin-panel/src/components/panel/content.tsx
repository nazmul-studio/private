// Content pages of the admin panel design: dashboard, projects, blogs,
// messages, media and section order. All of it edits sample content in memory.
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Bold,
  Copy,
  FileText,
  Film,
  Heading2,
  Italic,
  List,
  Mail,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { Bars, Card, Empty, ImagePick, PageHead, Pill, Seg, StatusDot, TagInput } from "./bits";
import { ACTIVITY, VISITS, type Blog, type MediaItem, type Message, type Project } from "./mock";
import { asBool, asText, move, usePanel } from "./store";

const day = (value: string) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const newId = () => `x${Date.now().toString(36)}${Math.round(Math.random() * 1e4).toString(36)}`;

// ---------------------------------------------------------------- Dashboard

export function Dashboard() {
  const { projects, blogs, messages, values, go } = usePanel();
  const [range, setRange] = useState<keyof typeof VISITS>("Daily");
  const unread = messages.filter((message) => !message.read && !message.archived);
  const online = asText(values["site.status"]) === "Online" && !asBool(values["site.maintenance"]);
  const visits = VISITS[range];
  const total = visits.reduce((sum, [, amount]) => sum + amount, 0);

  const stats: { label: string; value: string; note: string; to: Parameters<typeof go>[0] }[] = [
    { label: "Projects", value: String(projects.length), note: `${projects.filter((p) => p.status === "Published").length} published`, to: "projects" },
    { label: "Blog posts", value: String(blogs.length), note: `${blogs.filter((b) => b.status === "Draft").length} drafts`, to: "blogs" },
    { label: "Unread messages", value: String(unread.length), note: `${messages.length} in total`, to: "messages" },
    { label: "Visits this week", value: VISITS.Daily.reduce((sum, [, amount]) => sum + amount, 0).toLocaleString("en"), note: "Sample numbers", to: "analytics" },
  ];

  return (
    <div className="space-y-(--p-gap)">
      <PageHead title="Dashboard" desc="Your independent demo at a glance. All traffic and activity are sample data.">
        <Button variant="outline" size="sm" onClick={() => go("projects")}>
          <Plus /> New project
        </Button>
        <Button variant="outline" size="sm" onClick={() => go("blogs")}>
          <Plus /> New post
        </Button>
      </PageHead>

      <ul className="grid grid-cols-2 gap-(--p-gap) lg:grid-cols-4">
        {stats.map((stat) => (
          <li key={stat.label}>
            <button type="button" onClick={() => go(stat.to)} className="panel-card block w-full p-(--p-card) text-left transition-colors hover:border-primary/60">
              <p className="truncate text-xs text-muted-foreground">{stat.label}</p>
              <p className="font-display mt-2 text-4xl leading-none text-foreground tabular-nums">{stat.value}</p>
              <p className="mt-2 truncate text-xs text-muted-foreground">{stat.note}</p>
            </button>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-1 gap-(--p-gap) lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card
          title="Visitors"
          desc={`${total.toLocaleString("en")} visits in this period (sample numbers)`}
          action={<Seg label="Period" value={range} options={["Daily", "Weekly", "Monthly"]} onChange={(next) => setRange(next as keyof typeof VISITS)} />}
        >
          <Bars label="Visits" data={visits} />
        </Card>

        <Card title="Sample website status">
          <ul className="space-y-3 text-sm">
            <li className="flex items-center gap-2 text-foreground">
              <StatusDot tone={online ? "ok" : "warn"} />
              {online ? "Demo status: online" : "Demo status: offline"}
            </li>
            <li className="flex items-center gap-2 text-muted-foreground">
              <StatusDot tone="ok" /> Contact form {asBool(values["contact.enabled"]) ? "is on" : "is off"}
            </li>
            <li className="flex items-center gap-2 text-muted-foreground">
              <StatusDot tone="ok" /> Sample backup: today, 03:00
            </li>
            <li className="flex items-center gap-2 text-muted-foreground">
              <StatusDot tone="warn" /> Sample media storage: 62% full
            </li>
          </ul>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => go("settings", 1)}>
            Change status
          </Button>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-(--p-gap) lg:grid-cols-2">
        <Card
          title="Latest messages"
          action={
            <Button variant="ghost" size="sm" onClick={() => go("messages")}>
              View all
            </Button>
          }
        >
          {unread.length === 0 ? (
            <Empty>No unread messages.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {unread.slice(0, 3).map((message) => (
                <li key={message.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {message.name}
                    {message.company !== "" && <span className="font-normal text-muted-foreground"> · {message.company}</span>}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{message.message}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent activity">
          <ul className="space-y-3">
            {ACTIVITY.map((entry) => (
              <li key={entry.text} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 text-sm">
                <span className="mt-1.5 size-1.5 rounded-full bg-primary" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate text-foreground">{entry.text}</span>
                  <span className="block text-xs text-muted-foreground">{entry.time}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

// ------------------------------------------------------ Projects and blogs

type Spec<T> = {
  k: keyof T & string;
  l: string;
  t: "text" | "textarea" | "toggle" | "select" | "tags" | "image" | "range" | "rich" | "date";
  o?: readonly string[];
  max?: number;
};

interface Entry {
  id: string;
  title: string;
  image: string;
  status: "Published" | "Draft";
  featured: boolean;
  visible: boolean;
}

function RichText({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  // The starting text is written once; after that the box owns its content.
  useEffect(() => {
    if (box.current) box.current.innerHTML = value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const run = (command: string, argument?: string) => {
    box.current?.focus();
    document.execCommand(command, false, argument);
    if (box.current) onChange(box.current.innerHTML);
  };
  const tools: [string, ReactNode, () => void][] = [
    ["Bold", <Bold key="b" />, () => run("bold")],
    ["Italic", <Italic key="i" />, () => run("italic")],
    ["Heading", <Heading2 key="h" />, () => run("formatBlock", "h2")],
    ["Bullet list", <List key="l" />, () => run("insertUnorderedList")],
  ];
  return (
    <div className="rounded-md border border-input">
      <div className="flex gap-0.5 border-b border-border p-1">
        {tools.map(([name, icon, action]) => (
          <Button key={name} type="button" variant="ghost" size="icon-sm" aria-label={name} onMouseDown={(event) => event.preventDefault()} onClick={action}>
            {icon}
          </Button>
        ))}
      </div>
      <div
        ref={box}
        role="textbox"
        aria-multiline="true"
        aria-label="Article text"
        contentEditable
        suppressContentEditableWarning
        onInput={(event) => onChange(event.currentTarget.innerHTML)}
        className="min-h-40 px-3 py-2 text-sm leading-relaxed text-foreground outline-hidden [&_h2]:mt-2 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:mt-2"
      />
    </div>
  );
}

function EntryForm<T extends Entry>({ item, specs, onChange }: { item: T; specs: Spec<T>[]; onChange: (item: T) => void }) {
  const put = (key: string, value: unknown) => onChange({ ...item, [key]: value });
  return (
    <div className="space-y-4">
      {specs.map((spec) => {
        const raw: unknown = item[spec.k];
        const text = typeof raw === "string" ? raw : "";
        const field = `e-${spec.k}`;
        if (spec.t === "toggle") {
          return (
            <div key={spec.k} className="flex items-center gap-2">
              <Switch id={field} checked={raw === true} onCheckedChange={(next) => put(spec.k, next)} />
              <Label htmlFor={field}>{spec.l}</Label>
            </div>
          );
        }
        return (
          <div key={spec.k} className="space-y-1.5">
            <Label htmlFor={field}>{spec.l}</Label>
            {spec.t === "text" && <Input id={field} value={text} onChange={(event) => put(spec.k, event.target.value)} />}
            {spec.t === "date" && <Input id={field} type="date" value={text} onChange={(event) => put(spec.k, event.target.value)} />}
            {spec.t === "textarea" && <Textarea id={field} rows={3} value={text} onChange={(event) => put(spec.k, event.target.value)} />}
            {spec.t === "rich" && <RichText value={text} onChange={(next) => put(spec.k, next)} />}
            {spec.t === "image" && <ImagePick label={spec.l} value={text} onChange={(next) => put(spec.k, next)} />}
            {spec.t === "tags" && (
              <TagInput label={spec.l} placeholder="Type and press Enter" value={Array.isArray(raw) ? raw.filter((tag): tag is string => typeof tag === "string") : []} onChange={(next) => put(spec.k, next)} />
            )}
            {spec.t === "select" && (
              <Select value={text} onValueChange={(next) => put(spec.k, next)}>
                <SelectTrigger id={field}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(spec.o ?? []).map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {spec.t === "range" && (
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <Slider aria-label={spec.l} value={[typeof raw === "number" ? raw : 0]} min={0} max={spec.max ?? 40} step={1} onValueChange={([next]) => next !== undefined && put(spec.k, next)} />
                <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">{typeof raw === "number" ? raw : 0}px</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Collection<T extends Entry>({ title, desc, noun, items, setItems, specs, blank, detail }: {
  title: string;
  desc: string;
  noun: string;
  items: T[];
  setItems: (next: T[] | ((current: T[]) => T[])) => void;
  specs: Spec<T>[];
  blank: () => T;
  detail: (item: T) => string;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [editing, setEditing] = useState<{ item: T; isNew: boolean } | null>(null);

  const shown = items.filter(
    (item) =>
      (filter === "All" || (filter === "Featured" ? item.featured : item.status === filter)) &&
      `${item.title} ${detail(item)}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const patch = (id: string, change: Partial<Entry>) => setItems((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));

  const save = () => {
    if (!editing) return;
    if (editing.item.title.trim() === "") {
      toast.error("Add a title first");
      return;
    }
    setItems((current) => (editing.isNew ? [editing.item, ...current] : current.map((item) => (item.id === editing.item.id ? editing.item : item))));
    setEditing(null);
    toast.success(`${noun} saved in this preview`);
  };

  return (
    <div className="space-y-(--p-gap)">
      <PageHead title={title} desc={desc}>
        <Button onClick={() => setEditing({ item: blank(), isNew: true })}>
          <Plus /> Add {noun.toLowerCase()}
        </Button>
      </PageHead>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label={`Search ${title.toLowerCase()}`} placeholder={`Search ${title.toLowerCase()}`} value={query} onChange={(event) => setQuery(event.target.value)} className="pl-9" />
        </div>
        <Seg label="Filter" value={filter} options={["All", "Published", "Draft", "Featured"]} onChange={setFilter} />
      </div>

      {shown.length === 0 ? (
        <Empty>Nothing matches. Try another search or filter.</Empty>
      ) : (
        <ul className="panel-card divide-y divide-border">
          {shown.map((item) => {
            const index = items.indexOf(item);
            return (
              <li key={item.id} className="panel-row grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2">
                <div className="h-12 w-16 shrink-0 overflow-hidden rounded-sm bg-muted">
                  {item.image !== "" && <img src={item.image} alt="" loading="lazy" className="size-full object-cover" />}
                </div>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-medium text-foreground">
                    <span className="truncate">{item.title}</span>
                    {item.featured && <Star className="size-3.5 shrink-0 fill-warning text-warning" aria-label="Featured" />}
                  </p>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                    <Pill tone={item.status === "Published" ? "ok" : "idle"}>{item.status}</Pill>
                    <span className="truncate">{item.visible ? detail(item) : `Hidden · ${detail(item)}`}</span>
                  </p>
                </div>
                <div className="flex shrink-0 items-center">
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ${item.title}`} onClick={() => setEditing({ item, isNew: false })}>
                    <Pencil />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${item.title}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => patch(item.id, { status: item.status === "Published" ? "Draft" : "Published" })}>
                        {item.status === "Published" ? "Move to drafts" : "Publish"}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => patch(item.id, { featured: !item.featured })}>
                        {item.featured ? "Remove from featured" : "Mark as featured"}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => patch(item.id, { visible: !item.visible })}>{item.visible ? "Hide on the site" : "Show on the site"}</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem disabled={index === 0} onSelect={() => setItems((current) => move(current, index, index - 1))}>
                        <ArrowUp /> Move up
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={index === items.length - 1} onSelect={() => setItems((current) => move(current, index, index + 1))}>
                        <ArrowDown /> Move down
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setItems((current) => [...current, { ...item, id: newId(), title: `${item.title} (copy)`, status: "Draft" }])}>
                        <Copy /> Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive"
                        onSelect={() => {
                          if (window.confirm(`Delete "${item.title}"?`)) setItems((current) => current.filter((entry) => entry.id !== item.id));
                        }}
                      >
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent aria-describedby={undefined} className="max-h-[90svh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.isNew ? `Add ${noun.toLowerCase()}` : `Edit ${noun.toLowerCase()}`}</DialogTitle>
          </DialogHeader>
          {editing && (
            <>
              <EntryForm key={editing.item.id} item={editing.item} specs={specs} onChange={(item) => setEditing({ ...editing, item })} />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button onClick={save}>Save {noun.toLowerCase()}</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const STATUS = ["Published", "Draft"] as const;

const PROJECT_SPECS: Spec<Project>[] = [
  { k: "title", l: "Title", t: "text" },
  { k: "category", l: "Category", t: "text" },
  { k: "year", l: "Year", t: "text" },
  { k: "description", l: "Short description", t: "textarea" },
  { k: "image", l: "Thumbnail", t: "image" },
  { k: "tech", l: "Tools and technology", t: "tags" },
  { k: "live", l: "Live link", t: "text" },
  { k: "github", l: "GitHub link", t: "text" },
  { k: "status", l: "Status", t: "select", o: STATUS },
  { k: "featured", l: "Featured project", t: "toggle" },
  { k: "visible", l: "Show on the site", t: "toggle" },
  { k: "ratio", l: "Image ratio", t: "select", o: ["1 / 1", "4 / 3", "3 / 2", "16 / 9", "3 / 4"] },
  { k: "radius", l: "Corner radius", t: "range", max: 40 },
  { k: "hover", l: "Hover effect", t: "select", o: ["None", "Lift", "Zoom image", "3D tilt", "Glow"] },
  { k: "seoTitle", l: "Search title", t: "text" },
  { k: "seoDescription", l: "Search description", t: "textarea" },
];

const BLOG_SPECS: Spec<Blog>[] = [
  { k: "title", l: "Title", t: "text" },
  { k: "subtitle", l: "Subtitle", t: "text" },
  { k: "description", l: "Short description", t: "textarea" },
  { k: "body", l: "Article", t: "rich" },
  { k: "image", l: "Cover image", t: "image" },
  { k: "categories", l: "Categories", t: "tags" },
  { k: "tags", l: "Tags", t: "tags" },
  { k: "author", l: "Author", t: "text" },
  { k: "date", l: "Publish date", t: "date" },
  { k: "status", l: "Status", t: "select", o: STATUS },
  { k: "featured", l: "Featured post", t: "toggle" },
  { k: "visible", l: "Show on the site", t: "toggle" },
  { k: "seoTitle", l: "Search title", t: "text" },
  { k: "seoDescription", l: "Search description", t: "textarea" },
];

export function ProjectsPage() {
  const { projects, setProjects } = usePanel();
  return (
    <Collection
      title="Projects"
      desc="The work shown on your home page, in this order."
      noun="Project"
      items={projects}
      setItems={setProjects}
      specs={PROJECT_SPECS}
      detail={(project) => [project.category, project.year].filter((part) => part !== "").join(" · ")}
      blank={() => ({
        id: newId(),
        title: "",
        category: "",
        year: String(new Date().getFullYear()),
        description: "",
        image: "",
        images: [],
        github: "",
        live: "",
        tech: [],
        featured: false,
        status: "Draft",
        visible: true,
        seoTitle: "",
        seoDescription: "",
        ratio: "4 / 3",
        radius: 4,
        hover: "3D tilt",
      })}
    />
  );
}

export function BlogsPage() {
  const { blogs, setBlogs } = usePanel();
  return (
    <Collection
      title="Blogs"
      desc="Articles for the Blogs page."
      noun="Post"
      items={blogs}
      setItems={setBlogs}
      specs={BLOG_SPECS}
      detail={(blog) => [blog.categories.join(", "), blog.date === "" ? "" : day(blog.date)].filter((part) => part !== "").join(" · ")}
      blank={() => ({
        id: newId(),
        title: "",
        subtitle: "",
        description: "",
        body: "",
        image: "",
        images: [],
        categories: [],
        tags: [],
        author: "Nazmul Hasan",
        date: new Date().toISOString().slice(0, 10),
        featured: false,
        status: "Draft",
        visible: true,
        seoTitle: "",
        seoDescription: "",
      })}
    />
  );
}

// ----------------------------------------------------------------- Messages

export function MessagesPage() {
  const { messages, setMessages } = usePanel();
  const [box, setBox] = useState("Inbox");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const open = messages.find((message) => message.id === openId);

  const patch = (id: string, change: Partial<Message>) => setMessages((current) => current.map((message) => (message.id === id ? { ...message, ...change } : message)));
  const inBox = (message: Message) =>
    box === "Archived" ? message.archived : !message.archived && (box === "Inbox" || (box === "Unread" ? !message.read : message.starred));
  const shown = messages.filter(
    (message) => inBox(message) && `${message.name} ${message.email} ${message.company} ${message.message}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const unread = messages.filter((message) => !message.read && !message.archived).length;

  return (
    <div className="space-y-(--p-gap)">
      <PageHead title="Messages" desc={unread === 0 ? "Everything has been read." : `${unread} unread from your contact form.`}>
        <Button variant="outline" size="sm" disabled={unread === 0} onClick={() => setMessages((current) => current.map((message) => ({ ...message, read: true })))}>
          Mark all as read
        </Button>
      </PageHead>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Search messages" placeholder="Search messages" value={query} onChange={(event) => setQuery(event.target.value)} className="pl-9" />
        </div>
        <Seg label="Mailbox" value={box} options={["Inbox", "Unread", "Starred", "Archived"]} onChange={setBox} />
      </div>

      {shown.length === 0 ? (
        <Empty>No messages here.</Empty>
      ) : (
        <ul className="panel-card divide-y divide-border">
          {shown.map((message) => (
            <li key={message.id} className="panel-row grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2">
              <span className={cn("size-2 rounded-full", message.read ? "bg-transparent" : "bg-primary")} aria-label={message.read ? undefined : "Unread"} />
              <button
                type="button"
                className="min-w-0 text-left"
                onClick={() => {
                  setOpenId(message.id);
                  patch(message.id, { read: true });
                }}
              >
                <span className={cn("block truncate text-foreground", !message.read && "font-semibold")}>
                  {message.name}
                  {message.company !== "" && <span className="font-normal text-muted-foreground"> · {message.company}</span>}
                </span>
                <span className="block truncate text-xs text-muted-foreground">{message.message}</span>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <span className="hidden text-xs text-muted-foreground sm:inline">{day(message.date)}</span>
                <Button variant="ghost" size="icon-sm" aria-label={message.starred ? `Remove star from ${message.name}` : `Star ${message.name}`} onClick={() => patch(message.id, { starred: !message.starred })}>
                  <Star className={message.starred ? "fill-warning text-warning" : ""} />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open !== undefined} onOpenChange={(next) => !next && setOpenId(null)}>
        <DialogContent aria-describedby={undefined} className="max-h-[90svh] overflow-y-auto">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="truncate text-left">{open.name}</DialogTitle>
              </DialogHeader>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="truncate text-foreground">{open.email}</dd>
                {open.company !== "" && (
                  <>
                    <dt className="text-muted-foreground">Company</dt>
                    <dd className="truncate text-foreground">{open.company}</dd>
                  </>
                )}
                <dt className="text-muted-foreground">Budget</dt>
                <dd className="text-foreground">{open.budget}</dd>
                <dt className="text-muted-foreground">Received</dt>
                <dd className="text-foreground">{new Date(open.date).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</dd>
              </dl>
              <p className="rounded-md bg-muted p-3 text-sm leading-relaxed whitespace-pre-wrap text-foreground">{open.message}</p>
              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <a href={`mailto:${open.email}`}>
                    <Mail /> Reply
                  </a>
                </Button>
                <Button variant="outline" onClick={() => patch(open.id, { read: false })}>
                  Mark unread
                </Button>
                <Button variant="outline" onClick={() => patch(open.id, { archived: !open.archived })}>
                  <Archive /> {open.archived ? "Move to inbox" : "Archive"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    if (!window.confirm("Delete this message?")) return;
                    setMessages((current) => current.filter((message) => message.id !== open.id));
                    setOpenId(null);
                  }}
                >
                  <Trash2 /> Delete
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// -------------------------------------------------------------------- Media

const size = (kb: number) => (kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);

export function MediaPage() {
  const { media, setMedia } = usePanel();
  const [category, setCategory] = useState("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const open = media.find((file) => file.id === openId);
  const categories = ["All", ...new Set(media.map((file) => file.category))];
  const shown = media.filter((file) => category === "All" || file.category === category);
  const used = media.reduce((sum, file) => sum + file.sizeKb, 0);

  const add = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: MediaItem[] = [...files].map((file) => ({
      id: newId(),
      name: file.name,
      url: file.type.startsWith("image/") ? URL.createObjectURL(file) : "",
      kind: file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : "pdf",
      category: "Uploads",
      sizeKb: Math.max(Math.round(file.size / 1024), 1),
      width: 0,
      height: 0,
      alt: "",
      used: false,
    }));
    setMedia((current) => [...added, ...current]);
    toast.success(`${added.length} file${added.length === 1 ? "" : "s"} added in this preview`);
  };

  return (
    <div className="space-y-(--p-gap)">
      <PageHead title="Media library" desc={`${media.length} files · ${size(used)} used`}>
        <Button asChild>
          <label className="cursor-pointer">
            <Upload /> Upload files
            <input type="file" multiple accept="image/*,video/*,application/pdf" className="sr-only" onChange={(event) => { add(event.target.files); event.target.value = ""; }} />
          </label>
        </Button>
      </PageHead>

      <Seg label="Category" value={category} options={categories} onChange={setCategory} />

      {shown.length === 0 ? (
        <Empty>No files in this category.</Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((file) => (
            <li key={file.id}>
              <button type="button" onClick={() => setOpenId(file.id)} className="panel-card block w-full overflow-hidden text-left transition-colors hover:border-primary/60">
                <div className="grid aspect-4/3 place-items-center bg-muted text-muted-foreground">
                  {file.url !== "" ? <img src={file.url} alt={file.alt} loading="lazy" className="size-full object-cover" /> : file.kind === "video" ? <Film className="size-7" aria-hidden /> : <FileText className="size-7" aria-hidden />}
                </div>
                <div className="p-2.5">
                  <p className="truncate text-xs font-medium text-foreground">{file.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {size(file.sizeKb)} · {file.used ? "In use" : "Not used"}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open !== undefined} onOpenChange={(next) => !next && setOpenId(null)}>
        <DialogContent aria-describedby={undefined} className="max-h-[90svh] overflow-y-auto">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="truncate text-left">{open.name}</DialogTitle>
              </DialogHeader>
              {open.url !== "" && <img src={open.url} alt={open.alt} className="max-h-64 w-full rounded-md bg-muted object-contain" />}
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Type</dt>
                <dd className="text-foreground capitalize">{open.kind}</dd>
                <dt className="text-muted-foreground">Size</dt>
                <dd className="text-foreground">{size(open.sizeKb)}</dd>
                {open.width > 0 && (
                  <>
                    <dt className="text-muted-foreground">Dimensions</dt>
                    <dd className="text-foreground">
                      {open.width} × {open.height}px
                    </dd>
                  </>
                )}
                <dt className="text-muted-foreground">Folder</dt>
                <dd className="text-foreground">{open.category}</dd>
              </dl>
              <div className="space-y-1.5">
                <Label htmlFor="media-alt">Description for screen readers</Label>
                <Input id="media-alt" value={open.alt} onChange={(event) => setMedia((current) => current.map((file) => (file.id === open.id ? { ...file, alt: event.target.value } : file)))} />
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  if (!window.confirm(open.used ? "This file is in use on the site. Delete it anyway?" : "Delete this file?")) return;
                  setMedia((current) => current.filter((file) => file.id !== open.id));
                  setOpenId(null);
                }}
              >
                <Trash2 /> Delete file
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ------------------------------------------------------------ Section order

export function SectionsPage() {
  const { sections, setSections } = usePanel();
  return (
    <div className="space-y-(--p-gap)">
      <PageHead title="Section order" desc="Choose which parts of the home page appear, and in what order." />
      <ul className="panel-card divide-y divide-border">
        {sections.map((section, index) => (
          <li key={section.name} className="panel-row grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2">
            <span className="w-5 text-center text-xs text-muted-foreground tabular-nums">{index + 1}</span>
            <span className={cn("truncate", section.visible ? "text-foreground" : "text-muted-foreground line-through")}>{section.name}</span>
            <div className="flex shrink-0 items-center gap-1">
              <Button variant="ghost" size="icon-sm" aria-label={`Move ${section.name} up`} disabled={index === 0} onClick={() => setSections((current) => move(current, index, index - 1))}>
                <ArrowUp />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Move ${section.name} down`} disabled={index === sections.length - 1} onClick={() => setSections((current) => move(current, index, index + 1))}>
                <ArrowDown />
              </Button>
              <Switch
                aria-label={`Show ${section.name}`}
                checked={section.visible}
                onCheckedChange={(visible) => setSections((current) => current.map((entry, at) => (at === index ? { ...entry, visible } : entry)))}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
