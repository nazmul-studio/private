import { Link } from "@tanstack/react-router";

import { MenuLinks } from "@/components/site/MenuLinks";
import { SocialLinks } from "@/components/site/SocialLinks";
import { Typed } from "@/components/site/Typed";
import { SITE } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="relative z-20 bg-background px-4 pt-32 pb-6 sm:px-6">
      <p className="eyebrow">
        <Typed text="Next" />
      </p>
      <Link
        to="/contact"
        className="font-display mt-4 block text-[13vw] leading-[0.9] text-foreground transition-opacity hover:opacity-70 sm:text-[9vw]"
      >
        <Typed text="Let’s talk" delay={200} />
      </Link>
      <SocialLinks />
      <div className="mt-24 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-[11px] text-muted-foreground">
        <p>
          {SITE.name} · {SITE.city}
        </p>
        <nav className="flex gap-6" aria-label="Footer">
          <MenuLinks list="menu" className="hover:text-foreground" />
        </nav>
      </div>
    </footer>
  );
}
