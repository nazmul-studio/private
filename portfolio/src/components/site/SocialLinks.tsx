import { CONTENT } from "@/lib/content";

const web = (v: string, base: string) =>
  /^https?:\/\//i.test(v) ? v : /^(www\.|[^/]+\.com\/)/i.test(v) ? `https://${v}` : base + v.replace(/^@/, "");

// Bangladeshi numbers typed as 01XXXXXXXXX get the country code.
const whatsapp = (v: string) =>
  /^[+\d\s()-]+$/.test(v) ? `https://wa.me/${v.replace(/\D/g, "").replace(/^01/, "8801")}` : web(v, "https://");

const LINKS: [string, string, (v: string) => string, string][] = [
  ["email", "Email", (v) => `mailto:${v.replace(/^mailto:/i, "")}`, "M3 5h18v14H3z M3 6l9 7 9-7"],
  ["facebook", "Facebook", (v) => web(v, "https://facebook.com/"), "M15 3h-2a4 4 0 0 0-4 4v3H6v4h3v7h4v-7h3l1-4h-4V7.5c0-.6.4-1 1-1h2z"],
  ["whatsapp", "WhatsApp", whatsapp, "M3 21l1.7-4.6A9 9 0 1 1 8 19.5z M9 8c-1 3 4 8 7 7l.5-1.7-2.3-1-1 1c-1.3-.5-2.3-1.6-2.8-2.8l1-1-1-2.2z"],
  ["github", "GitHub", (v) => web(v, "https://github.com/"), "M9 19c-4.5 1.4-4.5-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"],
];

// Only the links filled in from the admin panel are shown.
export function SocialLinks() {
  const shown = LINKS.flatMap(([key, label, href, path]) => {
    const v = CONTENT.footer?.[key]?.trim();
    return v ? [{ key, label, href: href(v), path }] : [];
  });
  if (!shown.length) return null;
  return (
    <ul className="mt-10 flex flex-wrap gap-3">
      {shown.map(({ key, label, href, path }) => (
        <li key={key}>
          <a
            href={href}
            aria-label={label}
            title={label}
            {...(key === "email" ? {} : { target: "_blank", rel: "noreferrer" })}
            className="flex size-11 items-center justify-center rounded-full border border-border text-foreground transition-opacity hover:opacity-70"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={path} />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  );
}
