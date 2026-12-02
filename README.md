# ETH

ETH is an invite-only member and profile platform built with TanStack Start, React, TypeScript, Tailwind CSS, Cloudflare Workers, D1 and R2.

## Current implementation

- Public member, discovery and profile data are read from the ETH-prefixed D1 tables. The homepage and discovery directory no longer use fixture members.
- The owner panel includes profile management, Discord identity tools, invitations, badge studio, global music, platform settings, analytics, audit history and the R2 media library.
- Owner authorization is enforced server-side through Cloudflare Access JWT verification or the explicitly configured local/legacy auth path. Primary-owner-only tools are restricted separately from delegated admin permissions.
- Profile reactions require a signed-in member and are stored once per member/profile. Profile views use a random browser identifier hashed server-side and are counted once per profile per UTC day.
- Comments, replies, reports and owner moderation use D1 storage. Comments remain off until enabled by a primary owner.
- Media uploads are size-limited, content-signature checked and stored in R2. D1 stores metadata only.
- The Discord Gateway runs as a separate persistent Node service; presence is only real when that service is deployed and configured.

## Production status

The application code and D1/R2 bindings are configured, and additive D1 migrations are present. **Production is not approved for cutover yet.** The Netlify PostgreSQL-to-D1 data copy has not been run and reconciled, production secrets and Cloudflare Access policies have not been independently verified, the Discord Gateway has not been confirmed live, and the `ethereums.me` Worker route/custom-domain cutover has not been verified.

Do not deploy or switch production traffic until the source-to-D1 record counts, R2 object inventory, authentication, owner permissions, public routes, mobile behavior and rollback plan have been verified against staging.

## Development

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

`pnpm dev` uses `wrangler.local.jsonc` and the clean `migrations-staging/` schema for an isolated local D1 database. It does not use the production migration history or mutate either remote database. Staging and production deployments continue to use their own Wrangler configurations.

See [the deployment and migration notes](docs/discord-and-global-music.md) and [the D1 migration history](migrations/README.md) before any release.

## Local Discord integration

The owner panel's **Integrations** page reports whether local integration variables are present without exposing their values. Discord identity lookup by numeric user ID requires `DISCORD_BOT_TOKEN`; username lookup additionally requires `DISCORD_GUILD_ID`. Presence ingestion uses the separate Gateway service and `ETH_GATEWAY_INGEST_SECRET` / `ETH_GATEWAY_INGEST_URL`. For local development, the Gateway command defaults to `http://localhost:3000/api/discord-presence`; it does not send local events to production. Enable Server Members and Presence privileged intents.

For local development, copy `.dev.vars.example` to `.dev.vars`, replace the placeholders locally, and restart `pnpm dev`. Obtain the bot token from the Discord Developer Portal and keep it private. Never paste it into the browser, source code, GitHub, or ChatGPT. The owner UI intentionally cannot read back or edit secret values; use `.dev.vars` locally and Cloudflare Worker secrets for deployed environments.
