import { Link } from "@tanstack/react-router";

import { CONTENT } from "@/lib/content";

type Item = { title: string; link: string };
const DEFAULTS: Record<"menu" | "side", Item[]> = {
  menu: [{ title: "Work", link: "/#work" }, { title: "About", link: "/about" }, { title: "Contact", link: "/contact" }],
  side: [{ title: "Home", link: "/" }, { title: "About", link: "/about" }, { title: "Projects", link: "/#work" }, { title: "Blogs", link: "/blogs" }, { title: "Contact", link: "/contact" }],
};

// A menu as set in the admin panel. Only site paths, https, mailto and tel links are followed.
export function MenuLinks({ list, className, onClick }: { list: "menu" | "side"; className: string; onClick?: () => void }) {
  const saved = (CONTENT as unknown as Record<string, Item[] | undefined>)[list];
  return (
    <>
      {(saved ?? DEFAULTS[list]).map(({ title, link }, i) => {
        if (link.startsWith("/") && !link.startsWith("//")) {
          const [path, hash] = link.split("#");
          return (
            <Link key={i} to={path || "/"} {...(hash ? { hash } : {})} onClick={onClick} className={className}>
              {title}
            </Link>
          );
        }
        if (!/^(https:\/\/|mailto:|tel:)/.test(link)) return null;
        return (
          <a key={i} href={link} onClick={onClick} className={className} rel="noopener">
            {title}
          </a>
        );
      })}
    </>
  );
}
