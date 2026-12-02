# Discord identity update

- Linked profiles now expose the Discord username/handle and link to the Discord user profile.
- Discord public profile badges are decoded from Discord's `public_flags` field and displayed separately from ETH-issued badges.
- The Discord Gateway forwards public flags along with live presence updates.
- Presence/activity is displayed only while the last Gateway update is fresh (five-minute window); otherwise ETH labels it unavailable.
- Local Gateway runner: `pnpm discord:gateway` in a second terminal while the local ETH Worker is running. It loads `.dev.vars` and uses the configured local ingest URL/secret.
- New additive migrations: `migrations-staging/0009_discord_public_flags.sql` for local/staging and `migrations/0013_discord_public_flags.sql` for production. Production migration has not been applied.

Validation performed: TypeScript/TSX parser checks on all modified source files; Node syntax check for the Gateway; JSON parse check for package.json; full staging migration chain applied to in-memory SQLite; additive production migration tested against an existing identity table. Full typecheck/build/test suite not run because project dependencies are not installed in this workspace.
