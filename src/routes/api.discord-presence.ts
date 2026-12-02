import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { db } from '../../db'
import { discordIdentities, platformSettings } from '../../db/schema'
import { isDiscordId, normalizeDiscordProfile } from '@/lib/discord-identity'
import { json } from '@/lib/server/discord-admin'

export const Route = createFileRoute('/api/discord-presence')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const runtimeEnv = env as unknown as Record<string, string | undefined>
        const processEnv = typeof process !== 'undefined' ? process.env : undefined
        const secret = runtimeEnv.ETH_GATEWAY_INGEST_SECRET ?? processEnv?.ETH_GATEWAY_INGEST_SECRET
        if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
          return json({ error: 'Forbidden' }, 403)
        }
        const contentLength = Number(request.headers.get('content-length') ?? 0)
        if (contentLength > 64 * 1024) return json({ error: 'Presence payload too large' }, 413)
        if (!request.body) return json({ error: 'Invalid presence payload' }, 400)
        const reader = request.body.getReader()
        const chunks: Uint8Array[] = []
        let totalBytes = 0
        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            totalBytes += value.byteLength
            if (totalBytes > 64 * 1024) {
              await reader.cancel()
              return json({ error: 'Presence payload too large' }, 413)
            }
            chunks.push(value)
          }
        } catch {
          await reader.cancel().catch(() => undefined)
          return json({ error: 'Invalid presence payload' }, 400)
        }
        const bytes = new Uint8Array(totalBytes)
        let offset = 0
        for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
        const rawBody = new TextDecoder().decode(bytes)
        let body: {
          guildId?: string
          user?: {
            id?: string
            username?: string
            global_name?: string | null
            discriminator?: string
            avatar?: string | null
            public_flags?: number
            flags?: number
          }
          status?: string
          activities?: unknown
        }
        try { body = JSON.parse(rawBody) as typeof body } catch { return json({ error: 'Invalid presence payload' }, 400) }
        if (
          !body.user?.id ||
          !isDiscordId(body.user.id) ||
          !body.user.username ||
          !['online', 'idle', 'dnd', 'offline', 'unknown'].includes(body.status ?? '') ||
          !Array.isArray(body.activities) ||
          body.activities.length > 20
        ) return json({ error: 'Invalid presence payload' }, 400)

        const [integration] = await db.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, 'integrations')).limit(1)
        if (integration?.value.discordEnabled === false || integration?.value.presenceEnabled === false) return json({ error: 'Discord presence integration is disabled.' }, 403)

        const guildId = runtimeEnv.DISCORD_GUILD_ID ?? processEnv?.DISCORD_GUILD_ID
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
          public_flags?: number
          flags?: number
        })
        const updated = await db.update(discordIdentities).set({
          username: user.username,
          globalName: user.globalName,
          discriminator: user.discriminator,
          avatarHash: user.avatarHash,
          avatarUrl: user.avatarUrl,
          publicFlags: user.publicFlags,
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
