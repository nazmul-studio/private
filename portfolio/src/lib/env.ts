// The Worker's bindings (D1 "DB", R2 "MEDIA_BUCKET"), handed over by src/server.ts on every request.
export type Env = {
  DB: D1Database;
  MEDIA_BUCKET: R2Bucket;
};

export function getEnv(): Env {
  const env = (globalThis as { __PORTFOLIO_ENV__?: Env }).__PORTFOLIO_ENV__;
  if (!env) throw new Error("Worker bindings are not available");
  return env;
}
