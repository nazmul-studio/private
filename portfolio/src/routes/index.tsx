import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";

import { Hero } from "@/components/hero/Hero";
import { SiteFooter } from "@/components/site/SiteFooter";
import { WorkRail } from "@/components/work/WorkRail";
import { publishedProjectsQuery, siteImagesQuery } from "@/lib/projects";

const TITLE = "Nazmul Hasan — Designer & Developer";
const DESCRIPTION =
  "Brand identities, websites and digital products by Nazmul Hasan. Scroll to fly through the work.";

export const Route = createFileRoute("/")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(publishedProjectsQuery),
      context.queryClient.ensureQueryData(siteImagesQuery),
    ]),
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
  errorComponent: IndexError,
  notFoundComponent: () => null,
});

function Index() {
  const { data: projects } = useSuspenseQuery(publishedProjectsQuery);
  const { data: images } = useSuspenseQuery(siteImagesQuery);
  return (
    <main>
      <Hero portraitSrc={images.hero} />
      <WorkRail projects={projects} />
      <SiteFooter />
    </main>
  );
}

// The hero still shows when the projects cannot be read.
function IndexError({ error }: ErrorComponentProps) {
  console.error(error);
  return (
    <main>
      <Hero />
      <WorkRail projects={[]} />
      <SiteFooter />
    </main>
  );
}
