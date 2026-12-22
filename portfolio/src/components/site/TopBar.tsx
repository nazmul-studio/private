import { Link } from "@tanstack/react-router";
import { Mail } from "lucide-react";

import { LocalClock } from "@/components/site/LocalClock";
import { NHMark } from "@/components/site/NHMark";
import { SidePanel } from "@/components/site/SidePanel";
import { SITE } from "@/lib/site";

const linkClass =
  "text-foreground/80 transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-hidden";

// The bar at the top of every page. Phones get the mark and two icons only;
// wider screens also show status, city + clock and text links.
export function TopBar({ className = "" }: { className?: string }) {
  return (
    <header
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 px-4 pt-4 text-[11px] leading-[1.5] sm:px-6 sm:pt-5 md:grid-cols-[25%_32%_minmax(0,1fr)_auto] md:items-start ${className}`}
    >
      <Link to="/" aria-label="Nazmul Hasan, home" className="w-fit text-foreground">
        <NHMark className="h-6 w-auto" />
      </Link>

      <div className="hidden min-w-0 md:block">
        <p className="eyebrow">Currently</p>
        <p className="mt-1 text-foreground">
          {SITE.role}, {SITE.company}
        </p>
      </div>

      <div className="hidden min-w-0 md:block">
        <p className="eyebrow">Based in</p>
        <p className="mt-1 text-foreground">
          {SITE.city} <LocalClock timeZone={SITE.timeZone} />
        </p>
      </div>

      <div className="flex items-center gap-5 md:gap-8">
        <nav className="hidden items-center gap-6 md:flex" aria-label="Main">
          <Link to="/" hash="work" className={linkClass}>
            Work
          </Link>
          <Link to="/about" className={linkClass}>
            About
          </Link>
          <Link to="/contact" className={linkClass}>
            Contact
          </Link>
        </nav>
        <Link
          to="/contact"
          aria-label="Contact"
          className="flex size-9 items-center justify-center text-foreground/80 transition-colors hover:text-foreground md:hidden"
        >
          <Mail className="size-5" strokeWidth={1.25} />
        </Link>
        <SidePanel />
      </div>
    </header>
  );
}
