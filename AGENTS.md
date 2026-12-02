# ETH contributor guide

## Product and current architecture

ETH (`https://ethereums.me`) is an invite-only profile and community platform. It is not a crypto or financial product. The current application runtime is TanStack Start + React 19 + TypeScript + Vite on Cloudflare Workers, with D1 for relational data and R2 for media/audio objects. Netlify PostgreSQL is the legacy source for the still-pending data copy; do not treat it as the current application database.

- Public pages: `/`, `/members`, `/discover`, `/:username`, `/:username/projects`.
- Owner pages: `/owner/*`.
- Server API routes: `src/routes/api.*.ts`.
- D1 schema: `db/schema.ts`; D1 access: `db/index.ts`.
- Server member hydration and public filtering: `src/lib/server/member-data.ts`.
- Owner authentication/permissions: `src/lib/server/discord-admin.ts`.
- Member authentication, invitations, password hashing, sessions and rate limits: `src/lib/server/auth.ts`.
- Reusable profile renderer: `src/components/eth/profile.tsx`.
- Global platform settings are stored in `eth_platform_settings` and applied by `src/components/eth/platform-runtime.tsx`.
- `src/lib/fixtures.ts` contains shared types and safe static defaults only. Never add sample members, fake projects, simulated online users or pretend integration data.

## Safety and release rules

- Never deploy production or run a remote migration without explicit release approval.
- Never change production D1 data while developing. `pnpm dev` applies migrations locally.
- `wrangler.jsonc` targets production resources. `wrangler.staging.jsonc` targets staging resources. Keep the configurations separate.
- Migrations `0001`–`0005` represent the restored production history. Do not edit or reorder them. New production migrations must be additive and numbered after `0012`.
- `migrations-staging/` is a separate migration history for the staging database. Do not copy production migration files into it blindly.
- The Netlify PostgreSQL → D1/R2 copy is not complete until every source/destination row count, required profile field and media object has been reconciled. The migration workflow is manual and destructive-looking by design; require its explicit `YES` confirmation and verify its source/destination names before running.
- Verify Cloudflare Access issuer/audience, `ETH_OWNER_EMAILS`, Discord secrets, Gateway deployment, Worker route/custom domain and rollback plan before production cutover.
- Never commit `.dev.vars`, `.env*`, database URLs, API tokens, Discord bot tokens, Access secrets or session secrets. Never print secrets in logs.
- Keep the existing production site and production database unchanged until the release gate in `PLAN.md` passes.

## Authorization model

- Primary owners are determined server-side by `ETH_OWNER_EMAILS`; do not hardcode owner email addresses or trust client-provided roles.
- Cloudflare Access JWT validation is preferred and must fail closed when Access is configured.
- Delegated admins receive only their stored permissions. The server must check permission for every protected API action; hiding a navigation item is not authorization.
- Invitations, badge definitions, platform settings, and delegated-admin management are primary-owner-only.
- Discord Gateway presence is not Discord OAuth identity proof. If implementing member registration/linking, use Discord OAuth to identify the user and verify membership in the configured ETH guild; never trust a client-supplied Discord ID.
- Never allow delegated admins to grant the Owner badge or bypass account suspension/session revocation.
- Mutating browser requests must validate same-origin headers. Server-to-server Discord Gateway ingestion must validate its shared secret.

## Data and product behavior

- Public member/profile/project data comes from D1. Draft, hidden, disabled and suspended profiles must not leak through public endpoints.
- Discord presence must be real Gateway data. If the Gateway or presence integration is unavailable/disabled, show unknown/hidden rather than inventing online status.
- Profile views use a random first-party visitor token hashed before storage; do not store raw visitor tokens or IP addresses.
- Comments are disabled by default. When enabled, require signed-in accounts, rate-limit submissions/reports, and keep moderation actions owner-only.
- Media/audio uploads must enforce size and content-signature checks, store bytes in R2, and keep only metadata in D1.
- Validate user-controlled URLs before rendering them as links or media sources. Validate profile usernames against reserved routes.
- Keep reduced-motion preferences respected regardless of platform settings.

## Design and implementation rules

- Use theme variables in `src/styles.css` and existing shadcn/ui components where practical.
- Preserve the existing Earth entrance sequence and the public homepage copy unless the user explicitly requests a change.
- Keep public copy short, natural and human. Avoid fake metrics, fake presence, placeholder controls and "Soon" pages.
- Every data-driven page needs loading, empty and error states. Every control shown as active must have a real effect or be clearly disabled.
- Use UTC for stored dates and explicit locale/timezone formatting for displayed dates and numbers to avoid SSR/hydration mismatches.
- Keep focus indicators, keyboard access, responsive layouts and reduced-motion support.
- `src/routeTree.gen.ts` is generated. Do not edit it manually; route changes must be reflected by the router plugin during build/dev.

## Commands

Use Node 22.13+ or Node 24+ and pnpm 10.

```bash
pnpm install --frozen-lockfile
pnpm dev
pnpm lint
pnpm typecheck
pnpm test
pnpm format:check
pnpm build
pnpm exec wrangler deploy --dry-run
```

Run all checks and verify changed user flows locally before calling a change complete. A syntax parse or ZIP integrity check is not a substitute for typecheck, lint, tests and a production build. See `README.md`, `PLAN.md`, `docs/discord-and-global-music.md` and `migrations/README.md` for the current state and release gates.
