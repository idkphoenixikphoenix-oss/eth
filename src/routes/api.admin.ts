import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { and, count, desc, eq, isNotNull, ne, sql } from 'drizzle-orm'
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
  socialLinks,
} from '../../db/schema'
import { normalizeDiscordProfile } from '@/lib/discord-identity'
import { discordRequest, getDiscordUser, isPrimaryOwnerEmail, json, originAllowed, verifyOwner } from '@/lib/server/discord-admin'
import { getAdminProfileById } from '@/lib/server/member-data'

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
        if (query.get('action') === 'me') return json({ email: actor, primaryOwner: isPrimaryOwnerEmail(actor) })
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
        if (query.get('action') === 'profile') {
          const id = query.get('id') ?? ''
          if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Invalid profile ID' }, 400)
          const member = await getAdminProfileById(id)
          return member ? json({ member }) : json({ error: 'Profile not found' }, 404)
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
            if (bucket) {
              await bucket.put(objectKey, file.stream(), { httpMetadata: { contentType: file.type } })
            }
            await db.insert(globalMusicAssets).values({
              id,
              fileName: file.name.slice(0, 180),
              contentType: file.type,
              objectKey: bucket ? objectKey : null,
              data: bucket ? null : Buffer.from(await file.arrayBuffer()),
            })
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
          if (body.action === 'profile-update') {
            const profileId = String(body.profileId ?? '')
            const profile = body.profile as Record<string, unknown> | undefined
            if (!/^[0-9a-f-]{36}$/i.test(profileId) || !profile) return json({ error: 'Invalid profile update' }, 400)
            const username = String(profile.username ?? '').trim()
            const displayName = String(profile.displayName ?? '').trim()
            const bio = String(profile.bio ?? '')
            const visibility = String(profile.visibility ?? '')
            const accountState = String(profile.account ?? 'active')
            const layout = String(profile.layout ?? 'default')
            const accent = String(profile.accent ?? '#758DEB')
            const rawVolume = Number((profile.music as Record<string, unknown> | undefined)?.volume ?? 0.25)
            const volume = Math.round(rawVolume <= 1 ? rawVolume * 100 : rawVolume)
            const usernameLength = Array.from(username).length
            const hasInvalidUsernameCharacter = Array.from(username).some((character) => {
              const codePoint = character.codePointAt(0) ?? 0
              return codePoint === 47 || codePoint === 92 || codePoint === 63 || codePoint === 35 || codePoint <= 31 || codePoint === 127 || /\\s/u.test(character)
            })
            if (!usernameLength || usernameLength > 32 || hasInvalidUsernameCharacter) return json({ error: 'Username must be 1–32 characters and cannot contain spaces, slashes, or URL control characters.' }, 400)
            if (!displayName || displayName.length > 80 || bio.length > 280) return json({ error: 'Name or bio is outside the allowed length.' }, 400)
            const [usernameOwner] = await db.select({ id: profiles.id }).from(profiles).where(and(sql`lower(${profiles.username}) = ${username.toLowerCase()}`, ne(profiles.id, profileId))).limit(1)
            if (usernameOwner) return json({ error: 'That username is already in use (usernames are case-insensitive).' }, 409)
            if (!['public', 'unlisted', 'hidden', 'disabled', 'draft'].includes(visibility)) return json({ error: 'Invalid visibility.' }, 400)
            if (!['active', 'suspended', 'disabled'].includes(accountState)) return json({ error: 'Invalid account state.' }, 400)
            if (!['default', 'minimal', 'portfolio'].includes(layout)) return json({ error: 'Invalid profile layout.' }, 400)
            if (!/^#[0-9a-f]{6}$/i.test(accent)) return json({ error: 'Invalid accent color.' }, 400)
            if (!Number.isInteger(volume) || volume < 0 || volume > 100) return json({ error: 'Music volume must be between 0 and 100.' }, 400)

            const links = Array.isArray(profile.links) ? profile.links.slice(0, 30) : []
            const skills = Array.isArray(profile.skills) ? profile.skills.slice(0, 40).map(String).filter((value) => value.length <= 60) : []
            const badges = Array.isArray(profile.badges) ? profile.badges.slice(0, 30).map(String).filter((value) => value.length <= 40) : []
            const projectRows = Array.isArray(profile.projects) ? profile.projects.slice(0, 50) : []
            const music = profile.music as Record<string, unknown> | undefined
            const rawCustomization = profile.customization && typeof profile.customization === 'object'
              ? profile.customization as Record<string, unknown>
              : {}
            const customization = {
              clickSound: ['off', 'soft', 'click', 'pop', 'retro'].includes(String(rawCustomization.clickSound)) ? String(rawCustomization.clickSound) : 'off',
              soundVolume: Math.max(0, Math.min(1, Number(rawCustomization.soundVolume ?? 0.35))),
              hoverSound: rawCustomization.hoverSound === true,
              cursor: ['default', 'crosshair', 'glow'].includes(String(rawCustomization.cursor)) ? String(rawCustomization.cursor) : 'default',
              cursorTrail: rawCustomization.cursorTrail === true,
              effect: ['none', 'glow', 'scanlines', 'grain'].includes(String(rawCustomization.effect)) ? String(rawCustomization.effect) : 'none',
              entrance: ['none', 'fade', 'rise', 'glitch'].includes(String(rawCustomization.entrance)) ? String(rawCustomization.entrance) : 'fade',
            }

            await db.transaction(async (tx) => {
              await tx.update(profiles).set({
                username,
                displayName,
                title: String(profile.title ?? '').slice(0, 100) || null,
                bio,
                status: String(profile.status ?? '').slice(0, 80) || null,
                location: String(profile.location ?? '').slice(0, 100) || null,
                accent,
                layout,
                backgroundUrl: String(profile.background ?? '').slice(0, 500) || null,
                category: String(profile.category ?? '').slice(0, 80) || null,
                skills,
                badges,
                featured: profile.featured === true,
                customization,
                visibility,
                accountState,
                musicEnabled: music?.enabled === true,
                musicUrl: String(music?.src ?? '').slice(0, 500) || null,
                musicVolume: volume,
                updatedAt: new Date(),
              }).where(eq(profiles.id, profileId))
              await tx.delete(socialLinks).where(eq(socialLinks.profileId, profileId))
              if (links.length) {
                await tx.insert(socialLinks).values(links.map((item) => {
                  const link = item as Record<string, unknown>
                  return {
                    id: crypto.randomUUID(), profileId,
                    platform: String(link.platform ?? 'website').slice(0, 40),
                    title: String(link.title ?? '').slice(0, 80),
                    url: String(link.url ?? '').slice(0, 500),
                    sortOrder: Number.isInteger(link.sortOrder) ? Number(link.sortOrder) : 0,
                  }
                }).filter((link) => link.title && /^https?:\/\//i.test(link.url)))
              }
              await tx.delete(projects).where(eq(projects.profileId, profileId))
              if (projectRows.length) {
                await tx.insert(projects).values(projectRows.map((item, index) => {
                  const project = item as Record<string, unknown>
                  return {
                    id: crypto.randomUUID(), profileId,
                    slug: String(project.slug ?? `project-${index + 1}`).slice(0, 80),
                    title: String(project.title ?? '').slice(0, 100),
                    summary: String(project.summary ?? '').slice(0, 500),
                    category: String(project.category ?? 'Other').slice(0, 60),
                    status: String(project.status ?? 'Active').slice(0, 40),
                    technologies: Array.isArray(project.technologies) ? project.technologies.slice(0, 20).map(String) : [],
                    imageUrl: String(project.image ?? '').slice(0, 500) || null,
                    url: String(project.url ?? '').slice(0, 500) || null,
                    repo: String(project.repo ?? '').slice(0, 500) || null,
                    featured: project.featured === true,
                    sortOrder: index,
                  }
                }).filter((project) => project.title))
              }
            })
            await audit(actor, 'profile.update', profileId, { username, displayName, visibility, accountState })
            const updated = await getAdminProfileById(profileId)
            return json({ ok: true, member: updated })
          }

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
              const guildId = (env as unknown as Record<string, string | undefined>).DISCORD_GUILD_ID ?? process.env.DISCORD_GUILD_ID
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
            const legacyAssets = await db.select().from(globalMusicAssets).where(isNotNull(globalMusicAssets.data)).limit(25)
            let migrated = 0
            for (const asset of legacyAssets) {
              if (!asset.data) continue
              const objectKey = `music/${asset.id}`
              await bucket.put(objectKey, new Blob([new Uint8Array(asset.data)]).stream(), {
                httpMetadata: { contentType: asset.contentType },
              })
              await db.update(globalMusicAssets).set({ objectKey, data: null }).where(eq(globalMusicAssets.id, asset.id))
              migrated += 1
            }
            await audit(actor, 'global_music.migrate_to_r2', null, { migrated })
            return json({ ok: true, migrated, hasMore: legacyAssets.length === 25 })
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
