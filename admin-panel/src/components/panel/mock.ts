// Sample content for the admin panel design. Nothing here is read from or
// written to the database yet.
import aurora from "@/assets/aurora-cover.jpg";
import fieldnotes from "@/assets/fieldnotes-cover.jpg";
import kite from "@/assets/kite-cover.jpg";
import meridian from "@/assets/meridian-cover.jpg";
import portrait from "@/assets/nazmul-portrait.jpg";
import nocturne from "@/assets/nocturne-cover.jpg";
import tiles from "@/assets/portrait-tiles.png";

export type Status = "Published" | "Draft";

export interface Project {
  id: string;
  title: string;
  category: string;
  year: string;
  description: string;
  image: string;
  images: string[];
  github: string;
  live: string;
  tech: string[];
  featured: boolean;
  status: Status;
  visible: boolean;
  seoTitle: string;
  seoDescription: string;
  ratio: string;
  radius: number;
  hover: string;
}

export interface Blog {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  body: string;
  image: string;
  images: string[];
  categories: string[];
  tags: string[];
  author: string;
  date: string;
  featured: boolean;
  status: Status;
  visible: boolean;
  seoTitle: string;
  seoDescription: string;
}

export interface Message {
  id: string;
  name: string;
  email: string;
  company: string;
  budget: string;
  message: string;
  date: string;
  read: boolean;
  starred: boolean;
  archived: boolean;
}

export interface MediaItem {
  id: string;
  name: string;
  url: string;
  kind: "image" | "video" | "pdf";
  category: string;
  sizeKb: number;
  width: number;
  height: number;
  alt: string;
  used: boolean;
}

export interface Notice {
  id: string;
  kind: "message" | "error" | "security" | "login" | "backup" | "storage" | "update";
  title: string;
  text: string;
  time: string;
  read: boolean;
}

const project = (
  id: string,
  title: string,
  category: string,
  year: string,
  image: string,
  status: Status,
  featured: boolean,
  tech: string[],
  description: string,
): Project => ({
  id,
  title,
  category,
  year,
  description,
  image,
  images: [image],
  github: "",
  live: "",
  tech,
  featured,
  status,
  visible: true,
  seoTitle: `${title} — Work — Nazmul Hasan`,
  seoDescription: description,
  ratio: "4 / 3",
  radius: 4,
  hover: "3D tilt",
});

export const PROJECTS: Project[] = [
  project("p1", "Aurora", "Brand identity", "2026", aurora, "Published", true, ["Figma", "Illustrator"], "A calm identity system for a sleep-tech startup."),
  project("p2", "Field Notes", "Editorial website", "2026", fieldnotes, "Published", true, ["React", "TypeScript", "Tailwind"], "A reading-first journal for a travel writer."),
  project("p3", "Kite", "Product design", "2025", kite, "Published", false, ["Figma", "React Native"], "A budgeting app that fits in one thumb."),
  project("p4", "Meridian", "Web design", "2025", meridian, "Draft", false, ["Webflow", "GSAP"], "Launch site for an architecture studio."),
  project("p5", "Nocturne", "Art direction", "2024", nocturne, "Draft", false, ["Photoshop", "Three.js"], "Album visuals and a small interactive site."),
];

const blog = (
  id: string,
  title: string,
  subtitle: string,
  image: string,
  date: string,
  status: Status,
  featured: boolean,
  categories: string[],
  tags: string[],
): Blog => ({
  id,
  title,
  subtitle,
  description: subtitle,
  body: `<h2>${title}</h2><p>${subtitle} This is sample text for the editor — replace it with the real article.</p><ul><li>First point</li><li>Second point</li></ul>`,
  image,
  images: [],
  categories,
  tags,
  author: "Nazmul Hasan",
  date,
  featured,
  status,
  visible: true,
  seoTitle: `${title} — Blog — Nazmul Hasan`,
  seoDescription: subtitle,
});

export const BLOGS: Blog[] = [
  blog("b1", "Designing with fewer colours", "Why a strict palette makes better work.", aurora, "2026-12-14", "Published", true, ["Design"], ["colour", "branding"]),
  blog("b2", "From sketch to launch day", "The steps I follow on every project.", fieldnotes, "2026-11-30", "Published", false, ["Process"], ["workflow"]),
  blog("b3", "Type that feels handwritten", "Choosing a script face that still reads well.", nocturne, "2026-11-08", "Draft", false, ["Typography"], ["fonts", "lettering"]),
  blog("b4", "Small sites, fast sites", "What I remove before I add anything.", meridian, "2026-10-21", "Draft", false, ["Development"], ["performance"]),
];

export const MESSAGES: Message[] = [
  { id: "m1", name: "Sadia Rahman", email: "sadia@northwind.studio", company: "Northwind Studio", budget: "$5k – $10k", message: "Hi Nazmul, we're rebranding our studio in February and loved the Aurora project. Could we talk next week about scope and timing?", date: "2026-12-22T06:40:00Z", read: false, starred: true, archived: false },
  { id: "m2", name: "Tanvir Ahmed", email: "tanvir@paperboat.app", company: "Paperboat", budget: "$10k+", message: "We need a marketing site and a small design system for our app launch. Are you available in January?", date: "2026-12-21T15:12:00Z", read: false, starred: false, archived: false },
  { id: "m3", name: "Maya Chen", email: "maya@lumenfilms.co", company: "Lumen Films", budget: "$2k – $5k", message: "Looking for a simple portfolio site for our production company with a showreel on the home page.", date: "2026-12-19T09:03:00Z", read: false, starred: false, archived: false },
  { id: "m4", name: "Imran Hossain", email: "imran.h@gmail.com", company: "", budget: "Under $2k", message: "Can you design a logo for my café? I have a few references I can send over.", date: "2026-12-16T11:47:00Z", read: true, starred: false, archived: false },
  { id: "m5", name: "Elena Petrova", email: "elena@fjordlabs.io", company: "Fjord Labs", budget: "$10k+", message: "Your work on Kite is excellent. We'd like help with our mobile onboarding flow — do you take on product work?", date: "2026-12-11T18:25:00Z", read: true, starred: true, archived: false },
  { id: "m6", name: "Rafiq Islam", email: "rafiq@deltaprint.bd", company: "Delta Print", budget: "$2k – $5k", message: "We want to refresh our packaging range. Please share your process and a rough timeline.", date: "2026-12-02T07:30:00Z", read: true, starred: false, archived: false },
  { id: "m7", name: "Jonas Weber", email: "jonas@weber-arch.de", company: "Weber Architekten", budget: "$5k – $10k", message: "Thank you for the proposal — we went with a local agency this time, but will keep you in mind.", date: "2026-11-18T13:05:00Z", read: true, starred: false, archived: true },
];

const media = (
  id: string,
  name: string,
  url: string,
  kind: MediaItem["kind"],
  category: string,
  sizeKb: number,
  width: number,
  height: number,
  used: boolean,
): MediaItem => ({ id, name, url, kind, category, sizeKb, width, height, alt: "", used });

export const MEDIA: MediaItem[] = [
  media("f1", "nazmul-portrait.jpg", portrait, "image", "Profile", 175, 1080, 1440, true),
  media("f2", "portrait-tiles.png", tiles, "image", "Profile", 90, 240, 320, true),
  media("f3", "aurora-cover.jpg", aurora, "image", "Projects", 133, 1472, 1104, true),
  media("f4", "fieldnotes-cover.jpg", fieldnotes, "image", "Projects", 178, 1472, 1104, true),
  media("f5", "kite-cover.jpg", kite, "image", "Projects", 184, 1472, 1104, true),
  media("f6", "meridian-cover.jpg", meridian, "image", "Projects", 145, 1472, 1104, false),
  media("f7", "nocturne-cover.jpg", nocturne, "image", "Projects", 228, 1472, 1104, false),
  media("f8", "showreel-2026.mp4", "", "video", "Videos", 18400, 1920, 1080, false),
  media("f9", "nazmul-hasan-cv.pdf", "", "pdf", "Documents", 412, 0, 0, true),
];

export const NOTICES: Notice[] = [
  { id: "n1", kind: "message", title: "New contact message", text: "Sadia Rahman wrote about a studio rebrand.", time: "12 min ago", read: false },
  { id: "n2", kind: "login", title: "New sign-in", text: "Chrome on Android, Dhaka.", time: "1 h ago", read: false },
  { id: "n3", kind: "backup", title: "Backup finished", text: "Nightly backup completed in 14 seconds.", time: "7 h ago", read: false },
  { id: "n4", kind: "storage", title: "Storage warning", text: "Media storage is 62% full.", time: "Yesterday", read: true },
  { id: "n5", kind: "error", title: "Website error", text: "3 visitors hit a missing page at /work/kite.", time: "Yesterday", read: true },
  { id: "n6", kind: "security", title: "Security alert", text: "5 failed sign-in attempts from one address.", time: "2 days ago", read: true },
  { id: "n7", kind: "update", title: "System update", text: "The panel was updated to a new version.", time: "4 days ago", read: true },
];

export const ACTIVITY = [
  { text: "Published project “Field Notes”", time: "Today, 11:20" },
  { text: "Changed the hero heading", time: "Today, 10:02" },
  { text: "Uploaded 2 images to Media", time: "Yesterday, 19:44" },
  { text: "Replied to Elena Petrova", time: "Yesterday, 16:10" },
  { text: "Saved blog draft “Type that feels handwritten”", time: "20 Dec, 21:35" },
  { text: "Updated footer links", time: "19 Dec, 09:12" },
];

export const VISITS = {
  Daily: [
    ["Mon", 182], ["Tue", 214], ["Wed", 198], ["Thu", 251], ["Fri", 240], ["Sat", 163], ["Sun", 176],
  ],
  Weekly: [
    ["W44", 1040], ["W45", 1180], ["W46", 1122], ["W47", 1310], ["W48", 1275], ["W49", 1402], ["W50", 1388], ["W51", 1424],
  ],
  Monthly: [
    ["Jul", 3620], ["Aug", 4105], ["Sep", 4480], ["Oct", 5012], ["Nov", 5390], ["Dec", 5844],
  ],
} as const satisfies Record<string, readonly (readonly [string, number])[]>;

export const SESSIONS = [
  { device: "Chrome on Android", place: "Dhaka, Bangladesh", when: "Active now", current: true },
  { device: "Safari on MacBook", place: "Dhaka, Bangladesh", when: "2 hours ago", current: false },
  { device: "Chrome on Windows", place: "Chattogram, Bangladesh", when: "3 days ago", current: false },
];

export const LOGINS = [
  { when: "22 Dec 2026, 14:58", device: "Chrome on Android", place: "Dhaka", ok: true },
  { when: "22 Dec 2026, 09:14", device: "Safari on MacBook", place: "Dhaka", ok: true },
  { when: "20 Dec 2026, 03:41", device: "Unknown browser", place: "Frankfurt", ok: false },
  { when: "20 Dec 2026, 03:40", device: "Unknown browser", place: "Frankfurt", ok: false },
  { when: "19 Dec 2026, 21:07", device: "Chrome on Windows", place: "Chattogram", ok: true },
];

export const AUDIT = [
  { when: "22 Dec, 11:20", who: "Nazmul", what: "Published a project" },
  { when: "22 Dec, 10:02", who: "Nazmul", what: "Edited Home page settings" },
  { when: "21 Dec, 19:44", who: "Nazmul", what: "Uploaded media" },
  { when: "21 Dec, 13:15", who: "Nazmul", what: "Exported projects and messages" },
  { when: "19 Dec, 09:12", who: "Nazmul", what: "Edited Footer settings" },
];

export const BACKUPS = [
  { id: "bk1", when: "22 Dec 2026, 03:00", kind: "Automatic", size: "4.2 MB", ok: true },
  { id: "bk2", when: "21 Dec 2026, 03:00", kind: "Automatic", size: "4.2 MB", ok: true },
  { id: "bk3", when: "20 Dec 2026, 17:31", kind: "Manual", size: "4.1 MB", ok: true },
  { id: "bk4", when: "20 Dec 2026, 03:00", kind: "Automatic", size: "—", ok: false },
];

export const LOGS = {
  Errors: [
    { when: "21 Dec, 22:14", level: "Error", text: "Page not found: /work/kite (3 visitors)" },
    { when: "20 Dec, 08:02", level: "Error", text: "Image failed to load: meridian-cover.jpg" },
    { when: "18 Dec, 16:40", level: "Warning", text: "Contact form submitted with an invalid email" },
  ],
  Application: [
    { when: "22 Dec, 11:20", level: "Info", text: "Project published: Field Notes" },
    { when: "22 Dec, 03:00", level: "Info", text: "Nightly backup completed" },
    { when: "21 Dec, 19:44", level: "Info", text: "2 files added to the media library" },
    { when: "21 Dec, 15:12", level: "Info", text: "Contact message received" },
  ],
  "Failed requests": [
    { when: "21 Dec, 22:14", level: "404", text: "GET /work/kite" },
    { when: "20 Dec, 03:41", level: "401", text: "POST /admin sign-in" },
    { when: "19 Dec, 12:30", level: "504", text: "GET /blogs (timed out after 10 s)" },
  ],
} as const;

export const LOAD_TIMES = [
  ["Mon", 1.4], ["Tue", 1.3], ["Wed", 1.6], ["Thu", 1.2], ["Fri", 1.3], ["Sat", 1.1], ["Sun", 1.2],
] as const;

export const SITE_SECTIONS = [
  { name: "Hero", visible: true },
  { name: "Work / Projects", visible: true },
  { name: "About teaser", visible: true },
  { name: "Latest blogs", visible: false },
  { name: "Contact call-out", visible: true },
  { name: "Footer", visible: true },
];
