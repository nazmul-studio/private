# Portfolio (itsnazmul.cv)

TanStack Start site on Cloudflare Workers. It has no login of its own.

- Projects, portraits and contact messages live in the vault's D1 database (`private`); see `migrations/0012_portfolio.sql` in the repo root.
- Images are served from the vault's R2 bucket at `/media/<id>`, only for files marked public in the vault's portfolio page (`/portfolio.html` on the vault).
- Admin: sign in to the vault, open `/portfolio.html`.

Build: `npm install && npm run build`. Deploy: `npx wrangler deploy` (Workers Builds: root directory `portfolio`).
