# ETH

ETH is a private, invitation-only bio and digital identity platform hosted at https://ethereums.me. Members get a curated public profile at `ethereums.me/username`; the two owners control every profile and the whole site from an owner panel. ETH is a community brand, not a cryptocurrency product.

## What is live

- Cinematic entrance sequence and homepage
- Member directory (`/members`) and discovery (`/discover`)
- Member profiles (`/:username`) with three layouts, and project pages (`/:username/projects`)
- Sign-in and invitation screens (submission opens in a later milestone)
- Owner panel (`/owner`): dashboard, members, profiles and a profile editor with live preview

All content currently comes from sample data in `src/lib/fixtures.ts`.

## Tech

- TanStack Start (React 19, TypeScript, Vite) on Netlify
- Tailwind CSS 4 with ETH tokens in `src/styles.css`
- Radix-based UI components, lucide icons
- Netlify Image CDN for imagery
- Planned: Netlify Database (Postgres + Drizzle), Netlify Identity, Netlify Blobs

## Run locally

```bash
pnpm install
netlify dev   # or: pnpm dev
```

## Roadmap

See [PLAN.md](PLAN.md). Next up are the database schema and storage, followed by Identity, owner authorization and invitations.
