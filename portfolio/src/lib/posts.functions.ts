import { createServerFn } from "@tanstack/react-start";

import { getEnv } from "@/lib/env";

export type Post = { id: string; title: string; body: string; created_at: number };

// Published posts, newest first.
export const getPosts = createServerFn({ method: "GET" }).handler(async (): Promise<Post[]> => {
  try {
    const r = await getEnv().DB.prepare("SELECT id,title,body,created_at FROM portfolio_posts WHERE published=1 ORDER BY created_at DESC LIMIT 100").all<Post>();
    return r.results;
  } catch (error) {
    console.error("Could not read posts", (error as Error).message);
    return [];
  }
});
