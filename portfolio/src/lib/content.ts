import { SITE, DEFAULT_SITE } from "@/lib/site";

type Group = Record<string, string | undefined>;
export type Content = { site?: Group; about?: Group; contact?: Group; nav?: Group; footer?: Group; font?: Group; color?: Group; size?: Group; replace?: string; css?: string };

export let CONTENT: Content = {};

export function applyContent(json: string): Content {
  try {
    CONTENT = JSON.parse(json) as Content;
  } catch {
    CONTENT = {};
  }
  const site = { ...DEFAULT_SITE, ...CONTENT.site };
  // A wrong time zone would break the clock.
  try {
    new Intl.DateTimeFormat("en", { timeZone: site.timeZone });
  } catch {
    site.timeZone = DEFAULT_SITE.timeZone;
  }
  Object.assign(SITE, site);
  return CONTENT;
}

// Headings that are typed out are swapped before typing starts.
export function typedLabel(text: string): string {
  if (text === "Next") return CONTENT.footer?.["next"] || text;
  if (text === "Let’s talk") return CONTENT.footer?.["cta"] || text;
  if (text === "Let’s make something") return CONTENT.contact?.["title"] || text;
  return text;
}

export function contentCss(c: Content): string {
  const imports: string[] = [];
  const rules: string[] = [];
  const font = (name: string | undefined, selector: string) => {
    if (!name || !/^[A-Za-z0-9 ]{2,60}$/.test(name)) return;
    imports.push(`@import url("https://fonts.googleapis.com/css2?family=${name.trim().replace(/ +/g, "+")}&display=swap");`);
    rules.push(`${selector}{font-family:"${name.trim()}",sans-serif}`);
  };
  font(c.font?.["body"], "body,.font-sans");
  font(c.font?.["display"], ".font-display");
  font(c.font?.["script"], ".font-script");
  const colors: Record<string, string> = { background: "--background", foreground: "--foreground", muted: "--muted-foreground", line: "--line" };
  for (const [key, variable] of Object.entries(colors)) {
    const v = c.color?.[key];
    if (v && /^#[0-9a-fA-F]{3,8}$/.test(v)) rules.push(`:root{${variable}:${v}}`);
  }
  const size = (v: string | undefined) => (Number(v) >= 50 && Number(v) <= 200 ? Number(v) : 0);
  const base = size(c.size?.["base"]);
  const name = size(c.size?.["name"]);
  const heading = size(c.size?.["heading"]);
  if (base) rules.push(`html{font-size:${base}%}`);
  if (name) rules.push(`h1.font-script{zoom:${name / 100}}`);
  if (heading) rules.push(`h1.font-display,h2.font-display{zoom:${heading / 100}}`);
  return [...imports, ...rules, c.css ?? ""].join("\n").replace(/</g, "");
}

// [group, key, the site's text, where it is, only on this page]
const NAV_AT = "header a, nav a, [role=dialog] a";
const LABELS: ["nav" | "contact", string, string, string, string?][] = [
  ["nav", "work", "Work", NAV_AT],
  ["nav", "about", "About", NAV_AT],
  ["nav", "contact", "Contact", NAV_AT],
  ["contact", "name", "Your name", "main label", "/contact"],
  ["contact", "email", "Email", "main label", "/contact"],
  ["contact", "company", "Company (optional)", "main label", "/contact"],
  ["contact", "budget", "Budget", "main legend", "/contact"],
  ["contact", "message", "About the project", "main label", "/contact"],
  ["contact", "button", "Send message", "main button", "/contact"],
  ["contact", "sent", "Message sent", "main p", "/contact"],
  ["contact", "thanks", "Thank you. Your message has been received.", "main p", "/contact"],
];

// Applies the menu and contact form names, and "old text => new text" lines, to the page.
export function replaceTexts(list: string): () => void {
  const map = new Map<string, string>();
  for (const line of list.split("\n")) {
    const [from, ...to] = line.split("=>");
    if (from?.trim() && to.length) map.set(from.trim(), to.join("=>").trim());
  }
  const labels = LABELS.filter(([group, key]) => CONTENT[group]?.[key]);
  if (!map.size && !labels.length) return () => {};
  const run = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const old = n.nodeValue?.trim() ?? "";
      const label = labels.find(([, , from, at, page]) => from === old && (!page || location.pathname === page) && n.parentElement?.closest(at));
      const next = label ? CONTENT[label[0]]?.[label[1]] : map.get(old);
      if (next !== undefined && next !== old) n.nodeValue = (n.nodeValue ?? "").replace(old, next);
    }
  };
  const observer = new MutationObserver(run);
  const timer = window.setTimeout(() => {
    run();
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }, 300);
  return () => {
    window.clearTimeout(timer);
    observer.disconnect();
  };
}
