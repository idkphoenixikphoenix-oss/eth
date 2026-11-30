# Discord, storage, and owner authentication

The web application is configured for Cloudflare Workers through `@cloudflare/vite-plugin` and Wrangler. The database is not migrated yet: the current Drizzle schema and adapter still target Netlify Database/PostgreSQL. The Cloudflare Worker currently has no D1 or R2 bindings. Do not deploy production until the database/storage migration and external service setup below are complete.

## Cloudflare Worker

- Wrangler configuration: `wrangler.jsonc`
- Worker entry: `@tanstack/react-start/server-entry`
- Build: `pnpm build`
- Dry-run deployment: `pnpm exec wrangler deploy --dry-run`
- Production deployment: `pnpm deploy` (do not run until D1/R2, secrets, auth, and Gateway are verified)

The Cloudflare Vite plugin is first in `vite.config.ts`. The old Netlify Vite deployment adapter has been removed.

## Database and media migration — still required

The active adapter is still `drizzle-orm/netlify-db`, with PostgreSQL-specific types in `db/schema.ts` and migrations under `netlify/database/migrations`. Public member/profile APIs and owner dashboard/member listing use those live database records; this is not yet D1.

Required next steps:
1. Convert PostgreSQL schema types (UUID, arrays, JSONB, bytea, timestamps) to D1/SQLite-compatible Drizzle types.
2. Create and apply versioned D1 migrations, then migrate existing profile, project, social-link, view, reaction, and Discord-cache records without losing data.
3. Add the D1 binding to `wrangler.jsonc` after the real database is provisioned.
4. Move audio bytes out of PostgreSQL and into an R2 bucket. D1 should store only asset metadata and object keys.
5. Add the R2 binding and migrate existing audio objects before enabling global music on the Worker.

The current global music upload still stores bytes in the PostgreSQL table. Do not assume R2 storage is active.

## Owner authentication

`src/lib/server/discord-admin.ts` supports Cloudflare Access JWT verification. Configure these Worker environment values/secrets:

- `CF_ACCESS_TEAM_DOMAIN` — the Access team hostname, e.g. `team-name.cloudflareaccess.com`
- `CF_ACCESS_AUD` — the Access application's exact audience tag
- `ETH_OWNER_EMAILS` — comma-separated primary-owner email allowlist

Create a Cloudflare Access application/policy that protects the owner interface and allows only the intended owners. The server independently validates the JWT signature against the Access JWKS, issuer, audience, and expiration, then checks the email against the primary-owner allowlist or delegated-admin table. Primary owners can grant/revoke delegated admin access at `/owner/admins`; delegated admins cannot manage the allowlist. Cloudflare Access must still permit each delegated admin's email to reach the app. If Cloudflare Access settings are present but the token is missing or invalid, owner verification fails closed. The legacy Netlify Identity HS256 verifier remains only as a migration fallback when Cloudflare Access is not configured.

Do not put secrets in `VITE_*` variables or commit them to the repository.

## Discord Gateway

Run `services/discord-gateway/bot.mjs` as a persistent Node.js 22+ service. Cloudflare Workers request handlers are not a persistent Gateway process.

Configure service secrets:
- `DISCORD_BOT_TOKEN`
- `DISCORD_GUILD_ID`
- `ETH_GATEWAY_INGEST_URL`
- `ETH_GATEWAY_INGEST_SECRET`

Enable Discord Developer Portal **Server Members Intent** and **Presence Intent**. The bot uses Discord's official Gateway and REST API; it does not use user tokens or unofficial endpoints.

The ingest endpoint authenticates the shared bearer secret and checks the configured guild, Discord user ID, status, and activity-array bounds before updating linked identity records. Before production, add rate limiting and stricter activity payload validation, deploy the Gateway on a persistent host, and verify real presence events end-to-end.

## Production release checklist

- [ ] D1 database provisioned, schema converted, migrations applied, and existing records migrated
- [ ] R2 bucket provisioned, audio objects migrated, and Worker binding configured
- [ ] Apply the delegated-admin migration to the active PostgreSQL database before using `/owner/admins`
- [ ] Cloudflare Access application and owner-only policy configured
- [ ] `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, and `ETH_OWNER_EMAILS` configured
- [ ] Discord bot secrets configured and privileged intents enabled
- [ ] Gateway deployed to a persistent host and live presence verified
- [x] Owner profile editing is database-backed (general, identity, appearance, links, projects, and profile music)
- [ ] Remaining preview-only owner screens completed
- [ ] Worker preview smoke-tested against real bindings
- [ ] Lint, typecheck, tests, production build, and Wrangler dry run all pass

Until every item is complete, keep the production deployment unchanged.
