import { createFileRoute, Link } from "@tanstack/react-router";

import { PageShell, pageHead } from "@/components/site/PageShell";
import { Typed } from "@/components/site/Typed";
import { getPosts } from "@/lib/posts.functions";

export const Route = createFileRoute("/blogs")({
  loader: () => getPosts(),
  head: () =>
    pageHead("Blogs — Nazmul Hasan", "Notes on design, development and building brands, by Nazmul Hasan."),
  component: Blogs,
});

function Blogs() {
  const posts = Route.useLoaderData();
  return (
    <PageShell>
      <p className="eyebrow">
        <Typed text="Blogs" />
      </p>
      <h1 className="font-display mt-2 text-[15vw] leading-[0.9] text-foreground sm:text-[9vw]">
        <Typed text={posts.length ? "Notes" : "Notes, soon"} delay={200} />
      </h1>
      {posts.length === 0 ? (
        <>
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
        </>
      ) : (
        <div className="mt-14 max-w-2xl divide-y divide-border border-y border-border">
          {posts.map((post) => (
            <details key={post.id} className="py-6">
              <summary className="font-display cursor-pointer text-3xl text-foreground">{post.title}</summary>
              <p className="mt-2 text-[11px] text-muted-foreground">{new Date(post.created_at).toISOString().slice(0, 10)}</p>
              <p className="mt-4 text-base leading-relaxed whitespace-pre-line text-foreground/85">{post.body}</p>
            </details>
          ))}
        </div>
      )}
    </PageShell>
  );
}
