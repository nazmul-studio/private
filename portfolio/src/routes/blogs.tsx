import { createFileRoute, Link } from "@tanstack/react-router";

import { PageShell, pageHead } from "@/components/site/PageShell";
import { Typed } from "@/components/site/Typed";

export const Route = createFileRoute("/blogs")({
  head: () =>
    pageHead("Blogs — Nazmul Hasan", "Notes on design, development and building brands, by Nazmul Hasan."),
  component: Blogs,
});

function Blogs() {
  return (
    <PageShell>
      <p className="eyebrow">
        <Typed text="Blogs" />
      </p>
      <h1 className="font-display mt-2 text-[15vw] leading-[0.9] text-foreground sm:text-[9vw]">
        <Typed text="Notes, soon" delay={200} />
      </h1>
      <p className="mt-10 max-w-md text-base leading-relaxed text-foreground/80">
        Writing on design, development and building brands will be published here. Nothing is out yet.
      </p>
      <Link
        to="/"
        hash="work"
        className="mt-8 inline-flex items-center rounded-full border border-foreground/30 px-5 py-2 text-xs text-foreground transition-colors hover:border-foreground"
      >
        See the work instead
      </Link>
    </PageShell>
  );
}
