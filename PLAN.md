# ETH roadmap

ETH is an invite-only profile and community platform. The application runtime is TanStack Start on Cloudflare Workers, D1 and R2. Netlify PostgreSQL is the legacy source that still needs a reconciled data copy before production traffic is switched.

Status key: [x] implemented in the codebase, [ ] not yet implemented or not yet verified in the target environment.

## Milestone 1: Product surface [x]

- [x] ETH design system and responsive public shell
- [x] Earth entrance sequence with session skip
- [x] Homepage, members directory, discovery and public profiles
- [x] Default, portfolio and minimal profile layouts
- [x] Project directory with category filters
- [x] Login and invitation redemption screens wired to server APIs
- [x] Terms, privacy and custom error pages
- [x] Owner panel navigation, dashboard, members, profiles and editor
- [x] Public pages read member/profile/project data from D1; no sample member or collection records ship in the UI

## Milestone 2: D1 and R2 data model [x in code]

- [x] Drizzle schema for ETH profiles, social links, projects, collections, reactions, views, Discord identities, global music, owner audit, delegated admins, platform settings and media
- [x] D1 migrations for profile application tables, owner settings, media, comments, rate limits, invite auth support and built-in badge definitions
- [x] Separate staging migration history and staging D1/R2 bindings
- [x] R2 object delivery for global music and media library assets
- [ ] Copy legacy Netlify PostgreSQL records and media objects, then reconcile every source/destination count and URL

## Milestone 3: Identity, owners and invitations [x in code; production config unverified]

- [x] Cloudflare Access JWT verification with issuer, audience, expiry and JWKS signature checks
- [x] Primary-owner allowlist from `ETH_OWNER_EMAILS`
- [x] Delegated-admin permission checks for dashboard, members, profiles, Discord and music
- [x] Primary-owner-only access for invitations, badges, platform settings and admin access
- [x] Invite tokens stored as hashes, expiry/max-use/revocation checks and atomic redemption
- [x] Password-based invite registration, PBKDF2 hashing, hashed sessions, logout and session revocation
- [x] Same-origin mutation checks and D1-backed authentication rate limits
- [ ] Verify Cloudflare Access policy, owner allowlist secret, token audience and all deployment secrets in the actual Cloudflare account
- [ ] Configure Discord OAuth client credentials/redirect URI and test guild-membership verification with real accounts
- [ ] Verify legacy account/password compatibility; the Netlify source migrations currently do not define an existing password-account system
- [ ] Implement Discord OAuth identity proof and verify membership in the configured ETH Discord guild before invite registration or account linking
- [ ] Add account recovery and email verification

## Milestone 4: Owner tools [x for listed controls; advanced workflows remain]

- [x] Database-backed dashboard, member table, profile editor, Discord identity tools, invitation manager and badge studio
- [x] Homepage, entrance, appearance, templates, effects, cursor, sounds and discovery settings
- [x] Settings for sign-in/invitation pause, default profile visibility, support contact and site label
- [x] Integration toggles enforced for Discord, presence, global/profile music and R2 uploads
- [x] Analytics, audit-log viewer, comments moderation and R2 media inventory/upload/delete
- [ ] Profile version history, rollback and bulk actions
- [ ] Per-profile media assignment, asset replacement and gallery blocks
- [ ] Complete delegated-admin permission editor and detailed audit filters

## Milestone 5: Community and engagement [x for reactions/comments]

- [x] Member-authenticated profile reactions, one per member/profile, switch/remove and aggregate counts
- [x] Comments, one-level replies, reports, approval queue and owner approve/hide/remove actions
- [x] Comments disabled by default and enabled by an owner setting
- [ ] Notifications, announcements and moderation appeal flow
- [ ] Database-managed collections, profile of the day and featured project curation
- [ ] Gallery and richer profile content blocks

## Milestone 6: Analytics [x for profile views]

- [x] Random first-party visitor cookie; SHA-256 visitor hash stored in D1
- [x] One profile view per visitor/profile/UTC day with conflict-safe insertion
- [x] Skip basic crawlers and prefetches; exclude accounts with owner role
- [x] Daily view totals and owner analytics view
- [ ] Link click tracking, more bot filtering, date-range reports and trending weights

## Milestone 7: Production release gate [ ]

- [ ] Install dependencies and pass lint, typecheck, tests and production build in CI
- [ ] Pass Wrangler deployment dry run
- [ ] Apply additive D1 migrations to staging and test all auth, owner, member and community flows
- [ ] Copy legacy PostgreSQL data and verify counts, constraints and media URLs
- [ ] Reconcile R2 object counts, metadata and content types
- [ ] Verify production D1 migration history before applying anything
- [ ] Verify Cloudflare Access, `ETH_OWNER_EMAILS`, Discord secrets and Gateway deployment
- [ ] Verify Worker custom domain/route, HTTPS, redirects and production rollback plan
- [ ] Complete mobile, accessibility, reduced-motion and cross-browser review

**Release rule:** do not switch production traffic until the complete release gate passes. A successful local ZIP build or a successful Wrangler dry run is not proof that production data, secrets, DNS or integrations are ready.
