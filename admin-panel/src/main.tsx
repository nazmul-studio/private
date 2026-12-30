import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { PanelApp } from "@/components/panel/PanelApp";
import { DEFAULTS, SETTINGS } from "@/components/panel/config";
import { NAV, NAV_ITEMS, type SectionId } from "@/components/panel/nav";
import "./styles.css";

// Only what really saves to the website is shown; the rest of the design stays in the code until it is connected.
const PAGES = ["dashboard", "projects", "messages", "home", "about", "design", "contact", "navigation", "footer", "typography"];
const FIELDS = ["home.hero.name", "home.hero.profession", "home.hero.subtitle", "home.hero.location", "home.hero.description", "home.hero.profile",
  "about.heading", "about.intro", "about.description", "about.services", "about.image",
  "design.background", "design.text", "design.font", "design.fontPrimary", "design.fontSecondary", "design.css"];

// Pages whose fields match what the website really shows. d is the website's current text.
const text = (title: string, list: [string, string, string][]) => [{ label: title, groups: [{ title, fields: list.map(([k, l, d]) => ({ t: "text" as const, k, l, d })) }] }];
const size = (k: string, l: string) => ({ t: "range" as const, k, l, d: 100, min: 60, max: 160, unit: "%", step: 5 });
const OWN = {
  contact: text("Contact page", [["contact.title", "Heading", "Let’s make something"], ["contact.name", "Name label", "Your name"], ["contact.email", "Email label", "Email"], ["contact.company", "Company label", "Company (optional)"], ["contact.budget", "Budget label", "Budget"], ["contact.message", "Message label", "About the project"], ["contact.button", "Button", "Send message"], ["contact.sent", "Success title", "Message sent"], ["contact.thanks", "Success text", "Thank you. Your message has been received."]]),
  navigation: text("Menu names", [["nav.work", "Work", "Work"], ["nav.about", "About", "About"], ["nav.contact", "Contact", "Contact"]]),
  footer: text("Footer", [["footer.next", "Small title", "Next"], ["footer.cta", "Big link", "Let’s talk"], ["footer.email", "Email address", ""], ["footer.facebook", "Facebook link", ""], ["footer.whatsapp", "WhatsApp number", ""], ["footer.github", "GitHub link", ""]]),
  typography: [{ label: "Sizes", groups: [{ title: "Text size", fields: [size("type.base", "Whole site"), size("type.name", "Name on home page"), size("type.heading", "Headings")] }] }],
};
for (const [id, tabs] of Object.entries(OWN)) {
  (SETTINGS as Record<string, unknown>)[id] = tabs;
  for (const f of tabs.flatMap((t) => t.groups.flatMap((g) => g.fields))) { DEFAULTS[f.k] = f.d; FIELDS.push(f.k); }
}

for (const group of NAV) group.items = group.items.filter((i) => PAGES.includes(i.id));
NAV.splice(0, NAV.length, ...NAV.filter((g) => g.items.length));
NAV_ITEMS.splice(0, NAV_ITEMS.length, ...NAV.flatMap((g) => g.items));
for (const tabs of Object.values(SETTINGS)) {
  for (const tab of tabs) {
    for (const group of tab.groups) group.fields = group.fields.filter((f) => FIELDS.includes(f.k));
    tab.groups = tab.groups.filter((g) => g.fields.length);
  }
  tabs.splice(0, tabs.length, ...tabs.filter((t) => t.groups.length));
}
// The website's own texts, instead of the design's sample texts.
const intro = "Brand identities, websites and digital products for founders and growing teams, from the first sketch to launch day.";
Object.assign(DEFAULTS, {
  "home.hero.name": "Nazmul Hasan", "home.hero.profession": "Designer & Developer", "home.hero.subtitle": "Independent",
  "home.hero.location": "Dhaka, Bangladesh", "home.hero.description": intro, "home.hero.profile": "",
  "about.heading": "Design with a point of view", "about.intro": "I’m Nazmul Hasan, a designer & developer based in Dhaka, Bangladesh.",
  "about.description": "I like projects where the idea, the look and the build are shaped together, so what gets launched is as sharp as what was sketched.",
  "about.services": ["Brand identity", "Web design", "Web development", "Product design", "Motion"].map((title, i) => ({ id: `s${i}`, title })),
  "about.image": "",
});

function App() {
  const start = location.hash.slice(1);
  const [section, setSection] = useState<SectionId>(PAGES.includes(start) ? (start as SectionId) : "dashboard");
  return <>
    <style>{`[aria-label="View notifications"]{display:none}`}</style>
    <PanelApp section={section} onSection={(next) => { location.hash = next; setSection(next); }} />
    <a href="https://vault.itsnazmul.cv" className="fixed right-4 bottom-4 z-40 rounded-full border border-border bg-popover px-4 py-2 text-xs text-foreground">Vault</a>
    <Toaster theme="dark" position="bottom-center" />
  </>;
}
createRoot(document.getElementById("root")!).render(<App />);
