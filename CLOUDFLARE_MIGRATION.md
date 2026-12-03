# Cloudflare migration inventory

This document records the executable migration work needed to move ETH from Netlify to Cloudflare Workers.

## Add before the first deployment

- `src/worker.js` entrypoint with `env.DB`, `env.MEDIA`, and `env.ASSETS`
- D1 schema migration with additive statements only
- Password hashing and session handling
- Server-authorized owner routes
- R2 upload endpoints
- Public profile routes backed by D1

## Existing data preservation

Existing PostgreSQL/Netlify data must be exported and mapped before this repository's D1 migration is applied in production. No existing database is dropped or recreated.
