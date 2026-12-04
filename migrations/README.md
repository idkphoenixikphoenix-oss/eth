# ETH Cloudflare D1 migrations

Migrations 0001–0005 are the restored production migration history. Keep these files unchanged and in order so Wrangler recognizes the existing remote history. Migration 0003 is a one-time compatibility migration against the pre-existing legacy production schema; it must not be replayed against an empty database.

- `0006` creates the new ETH application tables using `eth_`-prefixed names.
- `0007` adds the `eth_platform_settings` key/value store for owner controls.
- `0008` adds the R2-backed `eth_media_assets` inventory.
- `0009` adds persisted profile comments, comment reports and hashed authentication rate-limit counters.
- `0010` creates the legacy `users` authentication table only when it is absent.
- `0011` seeds seven built-in badge definitions with `INSERT OR IGNORE`, preserving owner edits.
- `0012` adds the explicit `revoked` flag to the legacy invitations table and reconciles existing `revoked_at` values.

Migrations 0006–0009 do not alter legacy profile data. Migrations 0010–0012 intentionally add authentication/badge support to the legacy tables; inspect their SQL before applying them. The archived files in `archive/` are retained for reference and must not be applied.

Do not switch production traffic until the Netlify-to-D1 data copy, R2 verification and full release gate are complete.

- `0013_discord_public_flags.sql` adds the Discord public profile badge bitfield to linked identities. It is additive and must be applied only after verifying the live production migration history.

- `0027` adds member-submitted moderation appeals and owner review responses.
- `0028` adds hashed, expiring, single-use email verification and password-reset tokens. Email delivery requires the Worker secrets documented in `docs/email-delivery.md`.
- `0029` adds account-scoped profile version snapshots for cross-device history.
