import { ArrowDown } from "lucide-react";

import { FitName } from "@/components/hero/FitName";
import { Squiggles } from "@/components/hero/Squiggles";
import { TileFace } from "@/components/hero/TileFace";
import { TopBar } from "@/components/site/TopBar";
import { Typed } from "@/components/site/Typed";
import { SITE } from "@/lib/site";

export function Hero({ portraitSrc = "/img/hero.png" }: { portraitSrc?: string }) {
  return (
    <div className="relative h-[160svh]">
      <section className="sticky top-0 flex h-svh flex-col overflow-hidden bg-background">
        {/* The signature lines sit behind the portrait: the scene above them is see-through
            except for the tiles and the portrait's own dark silhouette. */}
        <Squiggles className="absolute inset-0 size-full" />
        <TileFace src={portraitSrc} className="absolute inset-0" />

        <TopBar className="relative z-10" />

        {/* On phones the portrait stops above the intro; on wider screens above the name. */}
        <span data-face-limit aria-hidden="true" className="relative z-10 mt-auto block h-0 sm:hidden" />
        <div className="relative z-10 flex items-end justify-between gap-6 px-4 sm:mt-auto sm:px-6">
          <p className="rise-in max-w-[13rem] text-[11px] leading-[1.6] text-foreground/80 sm:max-w-[19rem]">
            <Typed text={`${SITE.intro} Scroll to fly through the work.`} delay={900} />
          </p>
          <a
            href="#work"
            className="rise-in group mb-1 inline-flex shrink-0 items-center gap-3 rounded-full border border-foreground/20 py-1 pr-1 pl-4 text-[11px] text-foreground transition-colors hover:border-foreground/60"
          >
            Explore the work
            <span className="flex size-6 items-center justify-center rounded-full border border-foreground/25 transition-transform duration-300 group-hover:translate-y-0.5">
              <ArrowDown className="size-3" />
            </span>
          </a>
        </div>

        <h1
          aria-label={SITE.name}
          data-face-limit
          className="font-script relative z-10 px-5 pt-4 pb-3 text-center leading-[0.95] text-foreground select-none sm:px-10 sm:pb-4"
        >
          <FitName text={SITE.name} />
        </h1>
      </section>
    </div>
  );
}
