import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// The panel was designed as a demo; these swaps plug in the pages and labels that work for real.
const LABELS: [string, string][] = [
  ['import { Dashboard, ProjectsPage', 'import { Dashboard } from "./dashboard";\nimport { Animation, MenuEditor } from "./extra";\nimport { ProjectsPage'],
  ['case "dashboard": return <Dashboard />;', 'case "dashboard": return <Dashboard />;\n    case "animation": return <Animation />;\n    case "navigation": return <MenuEditor />;'],
  ['"typography"];', '"typography", "animation"];'],
  ["Standalone demo · sample data · changes reset on reload", "Connected to your website. Upload new images in the vault."],
  ["Apply demo", "Save"],
  ["Demo changes applied for this session only.", "Saving…"],
  ["saved in this preview", "saved"],
  ["Independent demo · v1.0", "Portfolio admin"],
];
const labels = { name: "labels", enforce: "pre" as const, transform(code: string, id: string) {
  return id.endsWith(".tsx") ? LABELS.reduce((c, [a, b]) => c.replaceAll(a, b), code) : null;
} };

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  plugins: [labels, tailwindcss(), react()],
  build: { outDir: "../public/_admin", emptyOutDir: true },
});
