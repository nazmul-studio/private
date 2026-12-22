import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { PageShell, pageHead } from "@/components/site/PageShell";
import { Typed } from "@/components/site/Typed";
import { CONTENT } from "@/lib/content";
import { siteImagesQuery } from "@/lib/projects";
import { SITE } from "@/lib/site";

export const Route = createFileRoute("/about")({
  loader: ({ context }) => context.queryClient.ensureQueryData(siteImagesQuery),
  head: () =>
    pageHead(
      "About — Nazmul Hasan",
      "About Nazmul Hasan, a designer and developer making brand identities, websites and digital products.",
    ),
  component: About,
});

const SERVICES = "Brand identity\nWeb design\nWeb development\nProduct design\nMotion";
const BODY =
  "I like projects where the idea, the look and the build are shaped together, so what gets launched is as sharp as what was sketched.";

function About() {
  const { data: images } = useSuspenseQuery(siteImagesQuery);
  const about = CONTENT.about ?? {};
  const services = (about["services"] || SERVICES).split("\n").filter((s) => s.trim());
  return (
    <PageShell>
      <p className="eyebrow">
        <Typed text="About" />
      </p>
      <h1 className="font-display mt-2 text-[15vw] leading-[0.9] text-foreground sm:text-[9vw]">
        <Typed text={about["title"] || "Design with a point of view"} delay={200} />
      </h1>

      <div className="mt-14 grid gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16">
        <img
          src={images.about}
          alt={`Portrait of ${SITE.name}`}
          width={1080}
          height={1440}
          className="aspect-[3/4] w-full max-w-md rounded-sm object-cover grayscale"
        />
        <div className="max-w-xl space-y-6 text-base leading-relaxed text-foreground/85">
          <p className="text-xl leading-snug text-foreground sm:text-2xl">
            {about["lead"] || `I’m ${SITE.name}, a ${SITE.role.toLowerCase()} based in ${SITE.city}.`}
          </p>
          <p>{SITE.intro}</p>
          {(about["body"] || BODY).split(/\n\s*\n/).map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <div className="pt-6">
            <p className="eyebrow">What I do</p>
            <ul className="mt-3 divide-y divide-border border-y border-border">
              {services.map((service) => (
                <li key={service} className="font-display py-3 text-3xl text-foreground">
                  {service}
                </li>
              ))}
            </ul>
          </div>
          <Link
            to="/contact"
            className="inline-flex items-center rounded-full border border-foreground/30 px-5 py-2 text-xs text-foreground transition-colors hover:border-foreground"
          >
            Start a project
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
