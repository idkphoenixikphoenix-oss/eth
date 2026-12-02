# Cloudflare, storage and owner authentication

The current application runtime uses the Cloudflare Vite plugin, Wrangler, Drizzle D1 and an R2 bucket binding. `db/index.ts` lazily initializes the D1 adapter from the Worker `DB` binding. The Worker configuration is in `wrangler.jsonc`; staging uses `wrangler.staging.jsonc` and the separate `migrations-staging/` history.

## Cloudflare resources

- Worker entry: `@tanstack/react-start/server-entry`
- Production D1 binding: `DB` → `eth-production`
- Production R2 binding: `MUSIC_BUCKET` → `eth-media`
- Staging D1 binding: `DB` → `eth-staging`
- Staging R2 binding: `MUSIC_BUCKET` → `eth-media-staging`
- Build: `pnpm build`
- Safe build-only check: `pnpm exec wrangler deploy --dry-run`

The presence of resource IDs in Wrangler configuration does not prove that the resources, secrets, Access policy, custom domain or route are correctly configured in the Cloudflare account. Verify those in the Cloudflare dashboard before cutover.

## Netlify PostgreSQL → D1/R2 data copy

`scripts/migrate-netlify-to-d1.py` reads the source PostgreSQL database and writes destination D1/R2 records. It does not intentionally modify the source database. The GitHub workflow `.github/workflows/migrate-netlify-to-d1.yml` is manually gated by an explicit `YES` confirmation and requires the source database URL and Cloudflare credentials as GitHub secrets.

The copy is **not complete until** every source table count has been compared with the corresponding D1 count, global music objects have been checked in R2, profile/media URLs have been verified, and a rollback/cutover plan has been approved. Re-running the copy uses `INSERT OR IGNORE` for database rows and stable R2 object keys, but it is not a substitute for reconciliation.

**Important scope limit:** the script copies binary data from `global_music_assets` only. It copies profile background/music URLs as metadata, but it does not migrate Netlify Blobs, per-profile music files, background images, project images or other legacy media binaries. Inventory those sources separately, copy required objects to R2, update URLs/keys, and verify every public asset before cutover.

Do not run the migration workflow without first confirming the exact source and destination resources. Never paste database URLs or API tokens into chat or commit them to the repository.

## Owner authentication

`src/lib/server/discord-admin.ts` validates Cloudflare Access JWT signatures using the Access JWKS, issuer, audience and expiry. It then checks the normalized email against `ETH_OWNER_EMAILS` or the delegated-admin table. When Access is configured, an absent or invalid Access token fails closed. The legacy Netlify Identity HS256 verifier is only a fallback when Cloudflare Access is not configured. Local account-session authorization requires the explicit `ETH_LOCAL_OWNER_SESSION_AUTH=true` flag and a localhost hostname.

Configure these Worker secrets/variables in Cloudflare:

- `CF_ACCESS_TEAM_DOMAIN`
- `CF_ACCESS_AUD`
- `ETH_OWNER_EMAILS` (primary-owner email allowlist; keep it limited to currently authorized owners)
- `DISCORD_BOT_TOKEN`
- `DISCORD_GUILD_ID`
- `ETH_GATEWAY_INGEST_SECRET`

Do not place secrets in `VITE_*` variables or commit them. Apply a Cloudflare Access application and policy that permits only the intended owner identities. Test both primary-owner and delegated-admin permissions against staging.

## Discord Gateway

For local development, keep the ETH site running in one terminal, then run `pnpm discord:gateway` from the project directory in a second terminal. The command loads the local-only `.dev.vars` file and starts the Gateway process. Set `ETH_GATEWAY_INGEST_URL` in `.dev.vars` to the local Worker endpoint (the example uses `http://localhost:8788/api/discord-presence`) and set a long random `ETH_GATEWAY_INGEST_SECRET`; the same secret is read by the local Worker.

For production, run `services/discord-gateway/bot.mjs` as a persistent Node.js 22+ service. Configure `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`, `ETH_GATEWAY_INGEST_URL` and `ETH_GATEWAY_INGEST_SECRET`. Enable Server Members and Presence intents in the Discord Developer Portal. The Gateway has not been declared production-live until connection, reconnect, presence ingest, stale-presence expiry and secret rotation have been tested end-to-end.

## Release gate

- [ ] Source PostgreSQL data copied and all table counts reconciled
- [ ] Legacy profile, project, collection, engagement, Discord and music records reconciled in D1
- [ ] D1 users, invitations and badge definitions verified; invitation ownership and revocation behavior tested
- [ ] Global music R2 object count and checksums/content types reconciled
- [ ] Netlify Blobs and per-profile/background/project media inventoried, migrated to R2 where required, and all URLs verified
- [ ] D1 migrations checked against the actual production migration history
- [ ] `ETH_OWNER_EMAILS`, Cloudflare Access domain/audience and all required secrets verified
- [ ] Primary-owner and delegated-admin permission matrix tested
- [ ] Login, invitation redemption, session expiry/revocation and rate limiting tested
- [ ] Public profile, reactions, comments, moderation, analytics and media tested on staging
- [ ] Discord Gateway deployed and real presence verified, or presence explicitly disabled
- [ ] Custom domain/Worker route, HTTPS and redirects verified
- [ ] Mobile, keyboard accessibility, reduced motion and error/empty states reviewed
- [ ] Lint, typecheck, tests, production build and Wrangler dry run pass
- [ ] Rollback procedure and production data backup confirmed

Keep the existing production site unchanged until every applicable gate is complete.

## Discord identity fields shown on ETH

Linked ETH profiles show the linked Discord username, a link to the Discord user profile, the latest available presence/activity, and public profile badges derived from Discord's `public_flags` bitfield. These are Discord-issued public profile flags (for example HypeSquad, Early Supporter, Bug Hunter and Active Developer), not server roles or private account data. Discord may omit some flags from API responses, and an account with no returned public flags is shown without Discord badges.

Presence is time-sensitive and is displayed only while the most recent Gateway update is fresh. If the Gateway is stopped, the bot lacks the privileged Presence/Server Members intents, or the user is not in the configured guild, ETH reports presence as unavailable rather than inventing a status.
