# Netlify data and media migration

The Netlify-to-D1 workflow now has two explicit modes:

1. **Inventory (read-only):** inspects source table counts and media-like URL/key columns. It requires only the GitHub Actions secret `NETLIFY_DB_URL` and does not write to D1 or R2.
2. **Copy (production writes):** requires `confirm=YES`, `NETLIFY_DB_URL`, `CLOUDFLARE_API_TOKEN`, and `CLOUDFLARE_ACCOUNT_ID`. It copies the known profile/social tables and global music bytes to D1/R2.

Run inventory only after this workflow is available on `community-upgrade` or `integration/eth-production`:

- Open GitHub Actions → “Migrate Netlify PostgreSQL to Cloudflare D1 and R2” → Run workflow.
- Select the production-upgrade branch.
- Choose `inventory` mode and leave confirmation as `NO`.
- Review the source table counts and media candidate columns in the job output.

The copy mode is not a complete historical media migration. It currently handles global music bytes; it does not automatically download every per-profile music URL, background, project image, Netlify Blob or external asset. Inventory those sources, map each referenced object to an owner/profile and category, transfer bytes to R2, update D1 URLs, and reconcile source/destination counts before authorizing copy or cutover. Never run copy mode as an exploratory inventory.
