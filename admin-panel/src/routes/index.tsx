import { createFileRoute } from "@tanstack/react-router";
import { PanelApp } from "@/components/panel/PanelApp";
import { isSectionId } from "@/components/panel/nav";

const title = "Independent Admin Panel — Design Studio";
const description = "Standalone 23-section admin panel demo. No live website or account is connected.";
export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { section?: string } =>
    typeof search["section"] === "string" ? { section: search["section"] } : {},
  head: () => ({ meta: [
    { title }, { name: "description", content: description },
    { property: "og:title", content: title }, { property: "og:description", content: description },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: PanelRoute,
});
function PanelRoute() {
  const { section } = Route.useSearch();
  const navigate = Route.useNavigate();
  return <PanelApp section={isSectionId(section) ? section : "dashboard"}
    onSection={(next) => { void navigate({ search: { section: next } }); }} />;
}