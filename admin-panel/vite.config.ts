import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// The panel was designed as a demo; these swaps plug in the pages and labels that work for real.
const LABELS: [string, string][] = [
  // Contact field names are set in the form editor.
  ['["contact.name", "Name label", "Your name"], ["contact.email", "Email label", "Email"], ["contact.company", "Company label", "Company (optional)"], ["contact.budget", "Budget label", "Budget"], ["contact.message", "Message label", "About the project"], ', ''],
  ['import { Dashboard, ProjectsPage', 'import { Dashboard } from "./dashboard";\nimport { Animation, MenuEditor } from "./extra";\nimport { FormEditor, Analytics } from "./form";\nimport { ProjectsPage'],
  ['case "dashboard": return <Dashboard />;', 'case "dashboard": return <Dashboard />;\n    case "animation": return <Animation />;\n    case "navigation": return <MenuEditor />;\n    case "analytics": return <Analytics />;\n    case "contact": return <><FormEditor /><SettingsPage id={section} /></>;'],
  ['"typography"];', '"typography", "animation", "analytics"];'],
  // Media and Logs pages; Admin UI choices are saved with the site content.
  ['import { FormEditor, Analytics } from "./form";', 'import { FormEditor, Analytics } from "./form";\nimport { Media, Logs } from "./tools";'],
  ['case "media": return <MediaPage />;', 'case "media": return <Media />;\n    case "logs": return <Logs />;'],
  ['"animation", "analytics"];', '"animation", "analytics", "media", "logs", "adminui"];'],
  ['group.fields.filter((f) => FIELDS.includes(f.k))', 'group.fields.filter((f) => FIELDS.includes(f.k) || f.k.startsWith("adminui."))'],
  ['if (content.css) values["design.css"]', 'Object.assign(values, content.adminui ?? {});\n  if (content.css) values["design.css"]'],
  ['if (changed("design.css"))', 'for (const k of Object.keys(values)) if (k.startsWith("adminui.") && changed(k)) (next.adminui ||= {})[k] = values[k];\n  if (changed("design.css"))'],
  ['import { Media, Logs } from "./tools";', 'import { Media, Logs } from "./tools";\nimport { Sections, Seo, Settings, Security } from "./more";'],
  ['return <Analytics />;', 'return <Analytics />;\n    case "sections": return <Sections />;\n    case "seo": return <Seo />;\n    case "settings": return <Settings />;\n    case "security": return <Security />;'],
  ['"logs", "adminui"];', '"logs", "adminui", "sections", "seo", "settings", "security"];'],
  ['import { Sections, Seo, Settings, Security } from "./more";', 'import { Sections, Seo, Settings, Security } from "./more";\nimport { Blogs, Responsive, Notifications, Backup } from "./last";'],
  ['return <Security />;', 'return <Security />;\n    case "blogs": return <Blogs />;\n    case "responsive": return <Responsive />;\n    case "notifications": return <Notifications />;\n    case "backup": return <Backup />;'],
  ['"settings", "security"];', '"settings", "security", "blogs", "responsive", "notifications", "backup"];'],
  ['public: "image visibility"', 'public: "image visibility", files: "a blog post"'],
  // Picked images are uploaded to the vault (the design only previewed them in the browser).
  ['if (file) onChange(URL.createObjectURL(file));', 'if (file) fetch(`/api/upload?name=${encodeURIComponent(file.name)}`, { method: "POST", headers: { "Content-Type": file.type }, body: file }).then(async (r) => { const d = (await r.json()) as { id?: string; error?: string }; if (r.ok) onChange(`/api/thumb/${d.id}`); else alert(d.error ?? "Upload failed"); }).catch(() => alert("Upload failed"));'],
  ["Standalone demo · sample data · changes reset on reload", "Connected to your website. Upload new images in Media."],
  ["Apply demo", "Save"],
  ["Demo changes applied for this session only.", "Saving…"],
  ["saved in this preview", "saved"],
  ["Independent demo · v1.0", "Portfolio admin"],
];
const labels = { name: "labels", enforce: "pre" as const, transform(code: string, id: string) {
  return /\.tsx?$/.test(id) ? LABELS.reduce((c, [a, b]) => c.replaceAll(a, b), code) : null;
} };

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  plugins: [labels, tailwindcss(), react()],
  build: { outDir: "../public/_admin", emptyOutDir: true },
});
