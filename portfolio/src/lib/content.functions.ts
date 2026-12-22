import { createServerFn } from "@tanstack/react-start";

import { getEnv } from "@/lib/env";

// The admin panel's saved content, as a JSON string.
export const getContent = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const r = await getEnv().DB.prepare("SELECT value FROM portfolio_settings WHERE key='content'").first<{ value: string }>();
    return r?.value ?? "{}";
  } catch (error) {
    console.error("Could not read content", (error as Error).message);
    return "{}";
  }
});
