import type { ReactNode } from "react";

import { SiteFooter } from "@/components/site/SiteFooter";
import { TopBar } from "@/components/site/TopBar";

// Frame for the inner pages: the same top bar and footer as the home page.
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh bg-background">
      <TopBar />
      <main className="px-4 pt-24 sm:px-6 sm:pt-32">{children}</main>
      <SiteFooter />
    </div>
  );
}

export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}
