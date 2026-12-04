# ETH release readiness checkpoint

**Decision: not approved for production deployment.** The local application has started successfully on the owner's Mac and the latest local Discord badge migration applied. This is not evidence that production data, migrations, secrets, routing or legacy accounts are ready.

## Implemented in this snapshot

- Owner dashboard and primary-owner control panel routes, with primary-owner wildcard permissions enforced server-side.
- Delegated-admin permissions remain explicit and restricted; invitations, badges, platform settings and admin management remain primary-owner-only.
- D1-backed homepage, entrance, appearance, templates, effects, cursor, sounds, discovery and platform settings.
- D1/R2 media library with upload validation, inventory, URL copying and deletion.
- Profile reactions, comments, one-level replies, reports and owner moderation.
- Hashed visitor identifiers and one-view-per-profile-per-visitor-per-UTC-day analytics.
- Account suspension synchronized with account state and session revocation.
- Invitation redemption hardened with hashed tokens, expiry, use limits and revocation.
- Discord identity linking, username/avatar/public profile badges, and Gateway-fed presence/activity when fresh.
- Separate local, staging and production Wrangler configurations and migration histories.
- Local-only primary-owner bootstrap guarded by the local Wrangler variable, localhost hostname, same-origin check and one-time empty-database check.

## Audit checks completed in this workspace (2026-12-01)

- Parsed all 99 TypeScript/TSX files: zero syntax diagnostics.
- Ran `node --check` on the Discord Gateway service: passed.
- Ran Python syntax compilation on the Netlify-to-D1 migration utility: passed.
- Applied all 9 staging migrations to a fresh in-memory SQLite database: passed (24 tables).
- Applied production migrations 0006–0013 to a reconstructed legacy-baseline SQLite fixture: passed; confirmed `public_flags` and invitation `revoked` columns.
- Ran direct Node assertions for Discord identity normalization, avatar URL construction, public badge mapping, unknown presence labeling and music source priority: 8 assertions passed.
- Confirmed package.json dependency names are represented in the pnpm lockfile.
- Corrected local Gateway runner defaults to `http://localhost:3000/api/discord-presence`, added a `.dev.vars.example`, documented the shared local ingest secret, and added production migration 0013 to CI's SQLite migration validation.
- Tightened the Discord presence ingest request-size check so it also enforces 64 KiB when Content-Length is absent or inaccurate.
- Confirmed the project excludes `.dev.vars*` from Git except the explicitly safe example file.

## Checks not completed

The review container has no pnpm installation and cannot reach `registry.npmjs.org` (DNS/network failure). Therefore the following checks were **not** run successfully in this workspace:

- `pnpm install --frozen-lockfile`
- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`
- `pnpm exec wrangler deploy --dry-run`
- Discord Gateway connection against the real Discord application and real guild.

A TypeScript syntax parse is not a substitute for a typecheck, lint, tests or production build.

## Production blockers

- The Netlify PostgreSQL-to-D1 copy has not been run or reconciled against the actual source and destination databases.
- The migration utility copies only a limited media subset. Per-profile music, backgrounds, project images, Netlify Blobs and other legacy media still need inventory, transfer and URL verification.
- The live production D1 migration history has not been inspected. Do not apply migrations 0010–0013 until its exact history and schema are verified and backed up.
- Cloudflare Access issuer/audience/policy, `ETH_OWNER_EMAILS`, Worker secrets and R2 bindings have not been verified in the actual Cloudflare account.
- Discord bot token, guild, privileged intents, shared ingest secret, persistent Gateway hosting, reconnect behavior and real presence ingestion have not been verified in production.
- Discord OAuth identity proof and server-membership verification are not implemented. Owner linking currently verifies a Discord user through bot API lookup or exact guild username search; it is an owner-managed association, not proof that the ETH member controls that Discord account.
- Legacy account/password compatibility, account recovery and email verification remain unresolved.
- Production Worker route/custom domain, HTTPS, redirects, backups and rollback have not been verified.
- Owner tools are broad but not literally complete: profile version history/rollback, bulk actions, per-profile media assignment, gallery blocks, notifications, moderation appeals and detailed delegated-admin permission editing remain roadmap items.

## Release gate

Do not switch production traffic until dependency checks pass in CI, the production build and Wrangler dry run pass, staging end-to-end tests pass, legacy data and all media are reconciled, production D1 history is verified and backed up, all required secrets and Access policies are confirmed, Discord Gateway is running, and a rollback plan is tested.

**No production deployment or remote production database mutation was performed for this checkpoint.**

## Follow-up lint remediation (2026-12-01)

The owner ran `pnpm lint` on macOS and reported six errors in five files. This snapshot contains targeted source fixes:

- Reworked initial comments, badge and invitation loading effects to update React state from asynchronous promise continuations, with cancellation/active guards.
- Preserved control-character rejection in asset URLs using character-code checks instead of control-character regex ranges.
- Explicitly consumed the retained image-width argument until CDN resizing is implemented.

These changes address the six reported lint findings by inspection. The lint command has **not yet been rerun** in this review workspace; the owner must rerun `pnpm lint`, then continue with typecheck, tests, build and Wrangler dry run. Production remains not approved.


## Follow-up implementation work (2026-12-04)

The frontend-completion branch now adds the following release candidates; they are not production-deployed yet:

- Member moderation appeals with submission limits, account-scoped history, owner review states and member-visible staff responses (migration 0027).
- Email verification and password recovery with hashed, expiring, single-use tokens, password reset session revocation, and Resend delivery integration (migration 0028). Delivery remains disabled until `RESEND_API_KEY` and `ETH_EMAIL_FROM` are configured and a real inbox test succeeds.
- Account-backed profile version history with browser-local fallback and a 12-snapshot cap (migration 0029).
- A Profile Studio gallery manager, validated R2 uploads under the `gallery` media category, and responsive gallery rendering across all profile layouts.
- Profile onboarding, owner dashboard shortcuts, platform announcements and password-change UX from the earlier frontend-completion batch.

The Netlify migration remains a separate data-cutover task. The existing copy script transfers profile/social records and global music assets, but does not yet inventory and migrate all historical per-profile music, backgrounds, project artwork, Netlify Blobs or other remote media. Do not cut over until the source schema/storage is inventoried, every referenced media URL is reconciled, and source/destination row and object counts match.

The PR's CI checks now validate the added appeal, email-token and profile-version migrations. A passing CI run is necessary but does not replace production credential setup, email delivery testing, Netlify media reconciliation, signed-in route smoke tests or mobile end-to-end testing.
