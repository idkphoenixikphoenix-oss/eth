# Cloudflare data migration runbook

## Target resources

The initial D1 schema is `migrations/0001_eth_d1.sql`. It covers profiles, social links, projects, collections, profile views/reactions, Discord identities/presence, global music settings, R2 object metadata, audit events, and delegated admins.

The D1 schema intentionally stores UUIDs as text, booleans as SQLite integers, dates/timestamps as text or millisecond integers, and arrays/JSON objects as JSON text. Audio bytes are not stored in D1; `global_music_assets.object_key` points to the corresponding R2 object.

## Provisioning (Cloudflare account required)

From the repository root, with a Cloudflare account authenticated in Wrangler:

```sh
pnpm exec wrangler d1 create eth-db
pnpm exec wrangler r2 bucket create eth-music-assets
```

Copy the returned D1 database ID into `wrangler.jsonc` under a `d1_databases` binding named `DB`, and add an `r2_buckets` binding named `MUSIC_BUCKET` with bucket name `eth-music-assets`. Do not invent a database ID or commit credentials. The runtime code only uses R2 when the `MUSIC_BUCKET` binding is actually configured.

Apply the schema only after the database is created:

```sh
pnpm exec wrangler d1 execute eth-db --remote --file=migrations/0001_eth_d1.sql
```

## Data copy and cutover safety

The existing application database is Netlify Database/PostgreSQL. The schema file is a D1 target schema, not proof that existing records have been copied. A data export from the live PostgreSQL database and access to the Cloudflare account are required to complete the copy. Keep the source database intact throughout migration.

A guarded manual GitHub Action is provided at **Actions → Migrate Netlify PostgreSQL to Cloudflare D1 and R2**. Before running it, configure repository secrets `NETLIFY_DATABASE_URL`, `CLOUDFLARE_API_TOKEN` (D1 edit + R2 write permissions), and `CLOUDFLARE_ACCOUNT_ID`. The D1 database and R2 bucket must already exist, and the PostgreSQL delegated-admin migration should be applied if you want those grants copied. The workflow requires an explicit `YES` confirmation and uses insert-or-ignore semantics; it never deletes source records. It also uploads each legacy audio blob to R2 and prints source/destination table counts.

Copy the following tables in dependency order, preserving IDs and foreign-key relationships:

1. `profiles`
2. `social_links`, `projects`, `collections`
3. `collection_members`, `profile_views`, `profile_reactions`
4. `discord_identities`
5. `global_music_settings`, `global_music_assets` metadata
6. `owner_audit_log`, `delegated_admins`

For each legacy `global_music_assets` row, upload its `data` bytes to R2 at `music/<asset id>`, then write the object key and metadata into D1. Verify every R2 object exists and its content length matches the source bytes before switching the global music setting to the R2-backed URL.

Before changing the application database adapter, compare row counts for every table, check profile/project/link foreign keys, verify lower-case username uniqueness, and test a sample public profile, owner profile update, Discord identity, and audio stream against D1/R2. Keep a tested rollback path to the untouched PostgreSQL source.

## Current state

- [x] D1 schema migration file created.
- [x] PostgreSQL migration for delegated-admin records created.
- [x] R2-aware upload/read code added with legacy database-byte fallback.
- [x] Owner control added to migrate existing music rows to R2 once the binding exists.
- [ ] D1 database provisioned and bound.
- [ ] Run the guarded GitHub migration workflow and reconcile every printed table count.
- [ ] Existing PostgreSQL records copied and reconciled.
- [ ] Application Drizzle schema and adapter switched from PostgreSQL to D1.
- [ ] R2 bucket provisioned and bound.
- [ ] Legacy audio objects copied and verified.
- [ ] Cloudflare preview smoke tests against real D1/R2 bindings passed.

Do not deploy a production cutover while any unchecked item remains.
