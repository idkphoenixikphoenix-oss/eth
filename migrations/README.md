# ETH Cloudflare D1 migrations

Migrations 0001–0005 are the original production migrations restored from the production baseline commit. Keep these files unchanged so Wrangler recognizes the existing remote migration history.

Migration 0006 creates the new ETH application tables using exclusively `eth_`-prefixed names. It does not alter the legacy production tables.

The archived files in `archive/` are retained for reference and must not be applied.
Do not switch production traffic until the Netlify-to-D1 data copy and verification are complete.
