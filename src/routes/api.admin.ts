import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { count, desc, eq } from 'drizzle-orm'
import { db } from '../../db'
import {
  discordIdentities,
  globalMusicAssets,
  globalMusicSettings,
  ownerAuditLog,
  profileReactions,
  profileViews,
  profiles,
  projects,
} from '../../db/schema'
import { normalizeDiscordProfile } from '@/lib/discord-identity'
import { discordRequest, getDiscordUser, json, originAllowed, verifyOwner } from '@/lib/server/discord-admin'

async function audit(actor: string, action: string, profileId: string | null, details: object) {
  await db.insert(ownerAuditLog).values({ actor, action, targetProfileId: profileId, details })
}

export const Route = createFileRoute('/api/admin')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const actor = await verifyOwner(request)
        if (!actor) return json({ error: 'Forbidden' }, 403)
        const query = new URL(request.url).searchParams
        if (query.get('action') === 'overview') {
          const [total, active, suspended, published, views, likes, projectCount, recent] = await Promise.all([
            db.select({ value: count() }).from(profiles),
            db.select({ value: count() }).from(profiles).where(eq(profiles.accountState, 'active')),
            db.select({ value: count() }).from(profiles).where(eq(profiles.accountState, 'suspended')),
            db.select({ value: count() }).from(profiles).where(eq(profiles.visibility, 'public')),
            db.select({ value: count() }).from(profileViews),
            db.select({ value: count() }).from(profileReactions).where(eq(profileReactions.kind, 'like')),
            db.select({ value: count() }).from(projects),
            db.select({ id: profiles.id, username: profiles.username, displayName: profiles.displayName, joinedAt: profiles.joinedAt })
              .from(profiles).orderBy(desc(profiles.joinedAt)).limit(5),
          ])
          return json({
            stats: {
              members: total[0]?.value ?? 0,
              active: active[0]?.value ?? 0,
              suspended: suspended[0]?.value ?? 0,
              published: published[0]?.value ?? 0,
              views: views[0]?.value ?? 0,
              likes: likes[0]?.value ?? 0,
              projects: projectCount[0]?.value ?? 0,
            },
            recent,
          })
        }
        if (query.get('action') !== 'members') return json({ error: 'Unknown action' }, 400)

        const rows = await db
          .select({
            id: profiles.id,
            username: profiles.username,
            displayName: profiles.displayName,
            joinedAt: profiles.joinedAt,
            accountState: profiles.accountState,
            visibility: profiles.visibility,
            badges: profiles.badges,
            discordId: discordIdentities.discordId,
            discordUsername: discordIdentities.username,
            globalName: discordIdentities.globalName,
            avatarUrl: discordIdentities.avatarUrl,
            verified: discordIdentities.verified,
            presenceStatus: discordIdentities.presenceStatus,
            lastSyncedAt: discordIdentities.lastSyncedAt,
            presenceUpdatedAt: discordIdentities.presenceUpdatedAt,
          })
          .from(profiles)
          .leftJoin(discordIdentities, eq(profiles.id, discordIdentities.profileId))
          .orderBy(profiles.username)
          .limit(500)
        return json({ members: rows })
      },
      POST: async ({ request }) => {
        if (!originAllowed(request)) return json({ error: 'Origin rejected' }, 403)
        const actor = await verifyOwner(request)
        if (!actor) return json({ error: 'Forbidden' }, 403)

        try {
          const contentType = request.headers.get('content-type') ?? ''
          if (contentType.includes('multipart/form-data')) {
            const form = await request.formData()
            const file = form.get('audio')
            if (
              !(file instanceof File) ||
              file.size < 1 ||
              file.size > 15 * 1024 * 1024 ||
              !['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/webm'].includes(file.type)
            ) return json({ error: 'Use a supported audio file smaller than 15 MB' }, 400)

            const id = crypto.randomUUID()
            const objectKey = `music/${id}`
            const bucket = (env as unknown as { MUSIC_BUCKET?: {
              put: (key: string, value: ReadableStream<Uint8Array>, options?: { httpMetadata?: { contentType?: string } }) => Promise<unknown>
            } }).MUSIC_BUCKET
            await db.insert(globalMusicAssets).values({
              id,
              fileName: file.name.slice(0, 180),
              contentType: file.type,
              objectKey: bucket ? objectKey : null,
              data: bucket ? null : Buffer.from(await file.arrayBuffer()),
            })
            if (bucket) {
              await bucket.put(objectKey, file.stream(), { httpMetadata: { contentType: file.type } })
            }
            await db.insert(globalMusicSettings)
              .values({ id: 1, assetKey: id, assetUrl: `/api/music/${id}`, enabled: true, updatedBy: actor })
              .onConflictDoUpdate({
                target: globalMusicSettings.id,
                set: {
                  assetKey: id,
                  assetUrl: `/api/music/${id}`,
                  enabled: true,
                  updatedAt: new Date(),
                  updatedBy: actor,
                },
              })
            await audit(actor, 'global_music.upload', null, {
              assetId: id,
              fileName: file.name.slice(0, 180),
              bytes: file.size,
            })
            return json({ ok: true, src: `/api/music/${id}` })
          }

          const body = await request.json() as Record<string, unknown>
          if (body.action === 'link' || body.action === 'resync') {
            const profileId = String(body.profileId ?? '')
            if (!/^[0-9a-f-]{36}$/i.test(profileId)) return json({ error: 'Invalid ETH profile' }, 400)
            const [profile] = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.id, profileId)).limit(1)
            if (!profile) return json({ error: 'ETH profile not found' }, 404)

            let user: Awaited<ReturnType<typeof getDiscordUser>>
            let method = 'discord_bot_user_lookup'
            if (typeof body.discordId === 'string' && body.discordId.trim()) {
              user = await getDiscordUser(body.discordId.trim())
            } else if (typeof body.username === 'string' && body.username.trim()) {
              const guildId = process.env.DISCORD_GUILD_ID
              if (!guildId) return json({ error: 'Guild member search is not configured; use an exact Discord UID' }, 503)
              const response = await discordRequest(
                `/guilds/${guildId}/members/search?query=${encodeURIComponent(body.username.trim())}&limit=25`,
              )
              if (!response.ok) return json({ error: `Guild search returned ${response.status}` }, 502)
              const members = await response.json() as Array<{ user: {
                id: string
                username: string
                global_name?: string | null
                discriminator?: string
                avatar?: string | null
              } }>
              const wanted = body.username.trim().replace(/^@/, '').toLowerCase()
              const matches = members
                .map((member) => normalizeDiscordProfile(member.user))
                .filter((candidate) => candidate.username.toLowerCase() === wanted)
              if (matches.length !== 1) {
                return json({
                  error: matches.length
                    ? 'Multiple guild matches. Use the exact Discord user ID.'
                    : 'No exact guild username match. Discord does not offer global username search; use a UID or guild member search.',
                }, 404)
              }
              user = matches[0]!
              method = 'discord_guild_member_search'
            } else {
              return json({ error: 'Provide a Discord user ID or username' }, 400)
            }

            const values = {
              profileId,
              discordId: user.id,
              username: user.username,
              globalName: user.globalName,
              discriminator: user.discriminator,
              avatarHash: user.avatarHash,
              avatarUrl: user.avatarUrl,
              verified: true,
              verificationMethod: method,
              lastSyncedAt: new Date(),
              presenceStatus: 'unknown',
              activities: [],
              presenceUpdatedAt: null,
            }
            await db.insert(discordIdentities).values(values).onConflictDoUpdate({
              target: discordIdentities.profileId,
              set: values,
            })
            await audit(actor, body.action === 'resync' ? 'discord.resync' : 'discord.link', profileId, {
              discordId: user.id,
              verificationMethod: method,
            })
            return json({ ok: true, identity: user, verified: true })
          }

          if (body.action === 'unlink') {
            const profileId = String(body.profileId ?? '')
            if (!/^[0-9a-f-]{36}$/i.test(profileId)) return json({ error: 'Invalid ETH profile' }, 400)
            await db.delete(discordIdentities).where(eq(discordIdentities.profileId, profileId))
            await audit(actor, 'discord.unlink', profileId, {})
            return json({ ok: true })
          }

          if (body.action === 'migrate-music-to-r2') {
            const bucket = (env as unknown as { MUSIC_BUCKET?: {
              put: (key: string, value: ReadableStream<Uint8Array>, options?: { httpMetadata?: { contentType?: string } }) => Promise<unknown>
            } }).MUSIC_BUCKET
            if (!bucket) return json({ error: 'Cloudflare R2 binding MUSIC_BUCKET is not configured.' }, 503)
            const legacyAssets = await db.select().from(globalMusicAssets)
            let migrated = 0
            for (const asset of legacyAssets) {
              if (asset.objectKey && !asset.data) continue
              if (!asset.data) continue
              const objectKey = `music/${asset.id}`
              await bucket.put(objectKey, new Blob([new Uint8Array(asset.data)]).stream(), {
                httpMetadata: { contentType: asset.contentType },
              })
              await db.update(globalMusicAssets).set({ objectKey, data: null }).where(eq(globalMusicAssets.id, asset.id))
              migrated += 1
            }
            await audit(actor, 'global_music.migrate_to_r2', null, { migrated })
            return json({ ok: true, migrated })
          }

          if (body.action === 'music-settings') {
            const enabled = body.enabled === true
            const autoplay = body.autoplay === true
            const volume = Number(body.volume)
            if (!Number.isInteger(volume) || volume < 0 || volume > 100) {
              return json({ error: 'Volume must be between 0 and 100' }, 400)
            }
            await db.insert(globalMusicSettings).values({ id: 1, enabled, autoplay, volume, updatedBy: actor })
              .onConflictDoUpdate({
                target: globalMusicSettings.id,
                set: { enabled, autoplay, volume, updatedAt: new Date(), updatedBy: actor },
              })
            await audit(actor, 'global_music.settings', null, { enabled, autoplay, volume })
            return json({ ok: true })
          }
          return json({ error: 'Unknown action' }, 400)
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : 'Request failed' }, 400)
        }
      },
    },
  },
})
