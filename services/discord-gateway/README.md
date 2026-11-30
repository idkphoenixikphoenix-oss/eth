# ETH Discord Gateway service

This is a separate, always-on Node.js process. Cloudflare Workers request handlers cannot keep a Discord Gateway WebSocket alive between requests. The service uses Discord's official Gateway and bot REST API only; it never uses user tokens or unofficial endpoints.

## Deploy to Railway

1. Create a Railway project and add a service from this repository.
2. Set the service root directory to `/services/discord-gateway`. Railway will build the included Dockerfile and apply `railway.json` restart-on-failure settings.
3. Add these variables as Railway service secrets:
   - `DISCORD_BOT_TOKEN`
   - `DISCORD_GUILD_ID`
   - `ETH_GATEWAY_INGEST_URL` — production URL ending in `/api/discord-presence`
   - `ETH_GATEWAY_INGEST_SECRET` — the same high-entropy secret configured on the Cloudflare Worker
4. In Discord Developer Portal → Bot → Privileged Gateway Intents, enable **Server Members Intent** and **Presence Intent**.
5. Invite the bot to the configured guild. Confirm the bot has joined the exact guild configured in `DISCORD_GUILD_ID`.
6. Deploy and inspect logs for **Discord Gateway ready; session established**.

## Runtime behavior

- Node.js 22+ with the built-in WebSocket client.
- Requests GUILDS, GUILD_MEMBERS, and GUILD_PRESENCES Gateway intents.
- Sends initial guild presence snapshots and subsequent PRESENCE_UPDATE events.
- Resumes Gateway sessions when Discord allows it; otherwise identifies a new session.
- Reconnects with bounded exponential backoff and retries transient presence-ingest failures.
- Bounds activity counts and text lengths before sending data to ETH.
- Gracefully closes on SIGINT/SIGTERM.

## Local run

```sh
DISCORD_BOT_TOKEN=... \
DISCORD_GUILD_ID=... \
ETH_GATEWAY_INGEST_URL=https://ethereums.me/api/discord-presence \
ETH_GATEWAY_INGEST_SECRET=... \
node bot.mjs
```

## Verification

The service logs Gateway readiness and reports failed presence deliveries. After deployment, link a test Discord account in the ETH owner Discord panel and verify its status and activity update on the profile/member record. A successful container build is not proof of live presence: the bot must be running with the privileged intents enabled, and the Cloudflare endpoint must accept the matching secret.
