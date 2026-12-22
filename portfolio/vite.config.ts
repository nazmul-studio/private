// @lovable.dev/vite-tanstack-config already includes TanStack Start, React, Tailwind, tsconfig paths and
// nitro (build-only, cloudflare target). Do not add them again, or the build breaks.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    server: { entry: "server" },
  },
});
