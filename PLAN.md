# ETH roadmap

ETH is a private, invitation-only bio and digital identity platform at https://ethereums.me. The product is built in milestones. Each milestone is self-contained and leaves the site deployable.

Status key: [x] done, [ ] to do.

## Milestone 1: Product surface [x]

The visible product, running on sample data from `src/lib/fixtures.ts`.

- [x] ETH design system (near-black palette, restrained glass, Geist type, grain, vignette, reduced motion)
- [x] Cinematic entrance: staged connection sequence, skip, click to enter, once per session
- [x] Homepage with full-viewport background and a compact featured roster
- [x] `/members` directory with debounced search, badge filters and sorting
- [x] `/discover` with profile of the day, project spotlight, trending tabs, collections and random profile
- [x] `/:username` profile renderer with three layouts (default, portfolio, minimal), badges with tooltips, links, reactions preview, share link
- [x] `/:username/projects` with category filters
- [x] `/login` and `/invite/:token` screens (forms present, submission disabled until milestone 2)
- [x] `/terms`, `/privacy`, custom 404
- [x] Owner panel shell with full section navigation, dashboard, member table, profile list and profile editor with live desktop and mobile preview

## Milestone 2: Data model and storage

- [ ] Netlify Database schema in `db/schema.ts` (Drizzle): profiles, profile_settings, profile_sections, social_links, projects, gallery_items, badges, profile_badges, profile_aliases, media_assets, platform_settings, audit_logs
- [ ] Case-insensitive unique usernames and reserved-route check enforced in the database and server
- [ ] Seed ETH templates and starter badges (no fake members)
- [ ] Replace fixture accessors with TanStack Start server functions (`getPublicMember`, `listedMembers`, and friends)
- [ ] Netlify Blobs store for avatars, banners, backgrounds, gallery, audio, badge art, with metadata rows in `media_assets`

## Milestone 3: Identity, owners and invitations

- [ ] Netlify Identity in invite-only mode via `@netlify/identity`, then run the Identity enable script
- [ ] Owner allowlist from a server-side environment variable (`ETH_OWNER_EMAILS`), normalized and checked against confirmed Identity users on every owner request
- [ ] `owner_roles` table and documented first-owner provisioning procedure
- [ ] `invitations` and `invitation_redemptions` tables: hashed tokens, expiry, max uses, revocation, atomic reservation and redemption
- [ ] Wire `/invite/:token` and `/login` to real server functions; recovery and logout
- [ ] `/account` page (read-only account details)
- [ ] Audit log for every owner mutation

## Milestone 4: Owner tools

- [ ] Persist the profile editor: drafts, publish, discard, restore previous version
- [ ] Invitation manager, badge studio, member actions (suspend, disable, rename with alias, delete with confirmation)
- [ ] Media library backed by Blobs
- [ ] Template studio and global website editor (homepage copy, entrance stages and timing, navigation, footer, SEO, legal pages)
- [ ] Effects, cursor and sound studios

## Milestone 5: Community and engagement

- [ ] Reactions: one per member per profile, unique constraint, atomic switch and remove
- [ ] Comments, replies, reports and moderation center
- [ ] Notifications and owner announcements
- [ ] Featured collections, profile of the day and spotlight managed from the database
- [ ] Gallery and music player blocks, widget blocks with honest unavailable states
- [ ] Visitor sound preferences, click and hover sounds with cooldowns

## Milestone 6: Analytics

- [ ] First-party random visitor ID, hashed server-side
- [ ] `profile_views` with unique (profile_id, visitor_hash, visit_date) and insert on conflict do nothing
- [ ] Owner preview exclusion, bot filtering, rate limiting
- [ ] Link click tracking, trending weights, platform and profile analytics with date ranges

## Milestone 7: Production hardening and launch

- [ ] Authorization and invitation race tests, upload validation tests, route refresh tests
- [ ] Mobile and accessibility review of every screen
- [ ] Add ethereums.me as the custom domain in Netlify, HTTPS, www redirect, Identity redirect URLs
- [ ] Usage review against the Netlify plan's monthly credit limit
