import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { db } from '../../db'
import { discordIdentities } from '../../db/schema'
import { isDiscordId, normalizeDiscordProfile } from '@/lib/discord-identity'
import { json } from '@/lib/server/discord-admin'

export const Route = createFileRoute('/api/discord-presence')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const runtimeEnv = env as unknown as Record<string, string | undefined>
        const secret = runtimeEnv.ETH_GATEWAY_INGEST_SECRET ?? process.env.ETH_GATEWAY_INGEST_SECRET
        if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
          return json({ error: 'Forbidden' }, 403)
        }
        const contentLength = Number(request.headers.get('content-length') ?? 0)
        if (contentLength > 64 * 1024) return json({ error: 'Presence payload too large' }, 413)
        const body = await request.json() as {
          guildId?: string
          user?: {
            id?: string
            username?: string
            global_name?: string | null
            discriminator?: string
            avatar?: string | null
          }
          status?: string
          activities?: unknown
        }
        if (
          !body.user?.id ||
          !isDiscordId(body.user.id) ||
          !body.user.username ||
          !['online', 'idle', 'dnd', 'offline'].includes(body.status ?? '') ||
          !Array.isArray(body.activities) ||
          body.activities.length > 20
        ) return json({ error: 'Invalid presence payload' }, 400)

        const guildId = runtimeEnv.DISCORD_GUILD_ID ?? process.env.DISCORD_GUILD_ID
        if (!guildId || body.guildId !== guildId) return json({ error: 'Guild mismatch' }, 403)

        const activities = (body.activities as unknown[]).flatMap((item) => {
          if (!item || typeof item !== 'object') return []
          const activity = item as Record<string, unknown>
          if (typeof activity.name !== 'string' || !Number.isInteger(activity.type)) return []
          return [{
            name: activity.name.slice(0, 128),
            type: Math.max(0, Math.min(5, Number(activity.type))),
            details: typeof activity.details === 'string' ? activity.details.slice(0, 128) : null,
            state: typeof activity.state === 'string' ? activity.state.slice(0, 128) : null,
            url: typeof activity.url === 'string' && /^https:\/\//i.test(activity.url) ? activity.url.slice(0, 500) : null,
          }]
        })
        const user = normalizeDiscordProfile(body.user as {
          id: string
          username: string
          global_name?: string | null
          discriminator?: string
          avatar?: string | null
        })
        const updated = await db.update(discordIdentities).set({
          username: user.username,
          globalName: user.globalName,
          discriminator: user.discriminator,
          avatarHash: user.avatarHash,
          avatarUrl: user.avatarUrl,
          lastSyncedAt: new Date(),
          presenceStatus: body.status!,
          activities,
          presenceUpdatedAt: new Date(),
        }).where(eq(discordIdentities.discordId, user.id)).returning({ profileId: discordIdentities.profileId })
        return json({ ok: true, linkedProfilesUpdated: updated.length })
      },
    },
  },
})
