# Discord Gateway service (separate persistent process)

This service is deliberately separate from the web runtime: Cloudflare Workers/Netlify request handlers are not permanent Gateway clients. It uses Discord's official Gateway and REST API only; no user tokens or unofficial endpoints.

## Runtime configuration

Provide `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`, `ETH_GATEWAY_INGEST_URL`, and `ETH_GATEWAY_INGEST_SECRET` as service-manager secrets. Enable the **Server Members Intent** and **Presence Intent** in Discord Developer Portal > Bot > Privileged Gateway Intents, and invite the bot to the guild with appropriate permissions. If either privileged intent is unavailable, the service must not claim presence is complete.

`ETH_GATEWAY_INGEST_URL` must be a server-side authenticated endpoint that accepts signed bot presence events and updates the database; it must never be exposed to a browser. Current repository deployment has no such authenticated API/session implementation yet, so the worker intentionally refuses to start without this endpoint. Deployment must wait until that endpoint is implemented and reviewed.

Run under a persistent process manager (systemd, container orchestrator, or equivalent) using Node.js 22+:

```sh
node services/discord-gateway/bot.mjs
```

The bot handles Gateway heartbeats, reconnects and session resume, guild presence events, and sends authenticated updates to the configured endpoint. Payloads contain only supported presence/activity fields.
