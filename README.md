# ETH

ETH is an invite-only member and profile platform built with TanStack Start, React, TypeScript, and Tailwind CSS. The application is now configured for Cloudflare Workers using the official Cloudflare Vite plugin and Wrangler.

## Current implementation status

- Public Members, Discover, and public profile pages read live profile, project, social-link, Discord-cache, view, and reaction records from the database.
- The owner dashboard and owner Members list read live database records.
- Owner Discord identity management and global music controls are implemented behind server-side owner verification.
- Primary owners can grant/revoke delegated admin-panel access by email at `/owner/admins`; delegated admins cannot manage the admin allowlist.
- Cloudflare Access JWT verification is supported for owner routes and APIs.
- Profile music takes priority over global music through the site-wide audio controller.
- The Discord Gateway service has a Node 22 Dockerfile and Railway deployment configuration; live presence still requires deploying it with secrets and privileged intents.

## Remaining production work

The current database adapter and schema are still Netlify Database/PostgreSQL. The D1 migration and R2 audio storage migration are not complete, and the Cloudflare Worker does not yet have D1/R2 bindings configured. The profile editor and some other owner screens still contain preview-only behavior. The Discord Gateway has not been deployed to a persistent host, and production secrets/Cloudflare Access policies have not been configured.

Do not treat the application as production-ready or deploy it to the production domain until those remaining items are completed and verified.

## Development

- `pnpm dev` — Vite development server
- `pnpm lint` — ESLint
- `pnpm typecheck` — TypeScript
- `pnpm test` — Vitest
- `pnpm build` — production build
- `pnpm deploy` — build and deploy with Wrangler
- `pnpm cf-typegen` — generate Cloudflare binding types

See [Discord, storage, and owner-auth deployment notes](docs/discord-and-global-music.md) before configuring a deployment.
