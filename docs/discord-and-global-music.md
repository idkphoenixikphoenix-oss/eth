Add an additive Discord cache and separate global-music configuration. Discord bot presence must be supplied by the separately hosted Gateway service; avatar, identity, and presence data are never invented. Global audio is resolved independently from profile audio, and browser playback always requires a user gesture unless browser policy permits autoplay.

## Runtime and release prerequisites

The checked-in app currently uses TanStack Start + Netlify Database (Postgres), not Cloudflare Workers/D1/R2. There is no existing authentication/session or owner authorization layer and no upload service in this branch. For that reason no owner mutation API is exposed as public or trusted: the UI must not be used to link Discords or publish music until authorization and persistent storage APIs are implemented. The migration is PostgreSQL-specific, matching `db/schema.ts` and the existing Netlify migration.

### Discord Gateway

Run `services/discord-gateway/bot.mjs` as a persistent Node 22+ service. Configure secrets `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`, `ETH_GATEWAY_INGEST_URL`, `ETH_GATEWAY_INGEST_SECRET`; enable Discord Developer Portal privileged **Server Members Intent** and **Presence Intent**. The configured ingest endpoint must validate the bearer secret, rate-limit, validate guild/user IDs and activities, update `discord_identities`, and append owner audit records for administrative mutations. That endpoint does not exist yet, therefore do not deploy the bot and do not claim presence ingestion is live.

### Storage and media

Apply `netlify/database/migrations/20261129000000_discord_identity_and_global_music/migration.sql` with the repository's migration runner before enabling feature routes. Global music requires an authenticated owner upload API and private/public audio asset policy (the current app has neither R2 bindings nor a media upload service). Do not put bot credentials, database URLs, or owner secrets in `VITE_*` variables.

### Owner/session protection

Before enabling owner Discord linking or global music management, implement Netlify Identity/session validation on every server handler, set `ETH_OWNER_EMAILS` server-side, verify the authenticated identity on each request, and write all sensitive actions to `owner_audit_log`. A hidden frontend control is not authorization. The current repository has no usable production owner auth, so these operations remain deliberately unavailable until this is addressed.
