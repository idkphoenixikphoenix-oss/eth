import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { and, count, desc, eq, inArray, ne, sql } from 'drizzle-orm'
import { db } from '../../db'
import {
  badges,
  discordIdentities,
  globalMusicAssets,
  globalMusicSettings,
  ownerAuditLog,
  profileReactions,
  profileViews,
  platformSettings,
  profiles,
  projects,
  socialLinks,
  usernameSlots,
} from '../../db/schema'
import { discordPublicBadges, normalizeDiscordProfile } from '@/lib/discord-identity'
import { discordRequest, getDiscordUser, getOwnerPermissions, hasOwnerPermission, isPrimaryOwnerEmail, json, originAllowed, verifyOwner } from '@/lib/server/discord-admin'
import { getAdminProfileById } from '@/lib/server/member-data'

async function audit(actor: string, action: string, profileId: string | null, details: Record<string, unknown>) {
  await db.insert(ownerAuditLog).values({ actor, action, targetProfileId: profileId, details })
}

function safeWebUrl(value: string) {
  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password ? value : null
  } catch { return null }
}

function safeAssetUrl(value: string) {
  if (!value || [...value].some((character) => { const code = character.charCodeAt(0); return code <= 31 || code === 127 })) return null
  return safeWebUrl(value) ?? (/^\/(?!\/)/.test(value) ? value : null)
}


async function validAudioFile(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  const ascii = (start: number, length: number) => String.fromCharCode(...bytes.slice(start, start + length))
  if (file.type === 'audio/mpeg') return ascii(0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)
  if (file.type === 'audio/ogg') return ascii(0, 4) === 'OggS'
  if (file.type === 'audio/wav') return ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE'
  if (file.type === 'audio/mp4') return ascii(4, 4) === 'ftyp'
  if (file.type === 'audio/aac') return bytes[0] === 0xff && (bytes[1]! & 0xf6) === 0xf0
  if (file.type === 'audio/webm') return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3
  return false
}


type RawD1Statement = {
  bind(...values: unknown[]): RawD1Statement
  first<T>(): Promise<T | null>
}
type RawD1Database = {
  prepare(query: string): RawD1Statement
  batch(statements: RawD1Statement[]): Promise<unknown>
}

export const Route = createFileRoute('/api/admin')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const actor = await verifyOwner(request)
        if (!actor) return json({ error: 'Forbidden' }, 403)
        const query = new URL(request.url).searchParams
        if (query.get('action') === 'me') return json({ email: actor, primaryOwner: isPrimaryOwnerEmail(actor), permissions: await getOwnerPermissions(actor) })
        if (query.get('action') === 'overview') {
          if (!(await hasOwnerPermission(actor, 'dashboard'))) return json({ error: 'You do not have dashboard permission.' }, 403)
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
          if (!(await hasOwnerPermission(actor, 'profiles'))) return json({ error: 'You do not have profile permission.' }, 403)
          const id = query.get('id') ?? ''
          if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Invalid profile ID' }, 400)
          const member = await getAdminProfileById(id)
          return member ? json({ member }) : json({ error: 'Profile not found' }, 404)
        }
        if (query.get('action') !== 'members') return json({ error: 'Unknown action' }, 400)
        if (!(await hasOwnerPermission(actor, 'members'))) return json({ error: 'You do not have member permission.' }, 403)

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
            publicFlags: discordIdentities.publicFlags,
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
            if (!(await hasOwnerPermission(actor, 'music'))) return json({ error: 'You do not have music permission.' }, 403)
            const [integration] = await db.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, 'integrations')).limit(1)
            if (integration?.value.musicEnabled === false) return json({ error: 'Global music is disabled in Integrations.' }, 403)
            const form = await request.formData()
            const file = form.get('audio')
            if (
              !(file instanceof File) ||
              file.size < 1 ||
              file.size > 15 * 1024 * 1024 ||
              !['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/webm'].includes(file.type)
            ) return json({ error: 'Use a supported audio file smaller than 15 MB' }, 400)
            if (!(await validAudioFile(file))) return json({ error: 'The file contents do not match the selected audio type.' }, 400)

            const id = crypto.randomUUID()
            const objectKey = `music/${id}`
            const bucket = (env as unknown as { MUSIC_BUCKET?: {
              put: (key: string, value: ReadableStream<Uint8Array>, options?: { httpMetadata?: { contentType?: string } }) => Promise<unknown>
              delete: (key: string) => Promise<void>
            } }).MUSIC_BUCKET
            if (!bucket) return json({ error: 'Cloudflare R2 binding MUSIC_BUCKET is not configured.' }, 503)

            const fileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180)
            await bucket.put(objectKey, file.stream(), { httpMetadata: { contentType: file.type } })
            try {
              await db.batch([
                db.insert(globalMusicAssets).values({ id, fileName, contentType: file.type, objectKey }),
                db.insert(globalMusicSettings)
                  .values({ id: 1, assetKey: id, assetUrl: `/api/music/${id}`, enabled: true, updatedBy: actor })
                  .onConflictDoUpdate({
                    target: globalMusicSettings.id,
                    set: { assetKey: id, assetUrl: `/api/music/${id}`, enabled: true, updatedAt: new Date(), updatedBy: actor },
                  }),
                db.insert(ownerAuditLog).values({ actor, action: 'global_music.upload', details: { assetId: id, fileName, bytes: file.size } }),
              ] as never)
            } catch (error) {
              await bucket.delete(objectKey).catch(() => undefined)
              throw error
            }
            return json({ ok: true, src: `/api/music/${id}` })
          }

          const body = await request.json() as Record<string, unknown>
          const requiredPermission = body.action === 'profile-update' ? 'profiles' : ['link', 'resync', 'unlink'].includes(String(body.action)) ? 'discord' : body.action === 'music-settings' ? 'music' : null
          if (!requiredPermission || !(await hasOwnerPermission(actor, requiredPermission))) return json({ error: 'You do not have permission for this action.' }, 403)
          if (body.action === 'music-settings') {
            const [integration] = await db.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, 'integrations')).limit(1)
            if (integration?.value.musicEnabled === false) return json({ error: 'Global music is disabled in Integrations.' }, 403)
          }
          if (['link', 'resync', 'unlink'].includes(String(body.action))) {
            const [integration] = await db.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, 'integrations')).limit(1)
            if (integration?.value.discordEnabled === false) return json({ error: 'Discord integration is disabled.' }, 403)
          }
          if (body.action === 'profile-update') {
            const profileId = String(body.profileId ?? '')
            const profile = body.profile as Record<string, unknown> | undefined
            if (!/^[0-9a-f-]{36}$/i.test(profileId) || !profile) return json({ error: 'Invalid profile update' }, 400)
            const username = String(profile.username ?? '').trim().toLowerCase()
            const displayName = String(profile.displayName ?? '').trim()
            const bio = String(profile.bio ?? '')
            const visibility = String(profile.visibility ?? '')
            const accountState = String(profile.account ?? 'active')
            const layout = String(profile.layout ?? 'default')
            const accent = String(profile.accent ?? '#758DEB')
            const rawVolume = Number((profile.music as Record<string, unknown> | undefined)?.volume ?? 0.25)
            const volume = Math.round(rawVolume <= 1 ? rawVolume * 100 : rawVolume)
            const reservedUsernames = new Set(['owner', 'admin', 'api', 'login', 'invite', 'discover', 'members', 'account', 'settings', 'terms', 'privacy', 'assets', 'support', '404', 'img'])
            if (!/^[a-z0-9_]{2,20}$/.test(username.toLowerCase()) || reservedUsernames.has(username.toLowerCase())) return json({ error: 'Username must be 2–20 letters, numbers or underscores and cannot use a reserved route name.' }, 400)
            if (!displayName || displayName.length > 80 || bio.length > 280) return json({ error: 'Name or bio is outside the allowed length.' }, 400)
            const [usernameOwner] = await db.select({ id: profiles.id }).from(profiles).where(and(sql`lower(${profiles.username}) = ${username.toLowerCase()}`, ne(profiles.id, profileId))).limit(1)
            if (usernameOwner) return json({ error: 'That username is already in use (usernames are case-insensitive).' }, 409)
            const [claimedUsername] = await db.select({ id: usernameSlots.id }).from(usernameSlots).where(eq(usernameSlots.usernameLower, username)).limit(1)
            if (claimedUsername) return json({ error: 'That username is currently reserved in a member username slot.' }, 409)
            if (!['public', 'unlisted', 'hidden', 'disabled', 'draft'].includes(visibility)) return json({ error: 'Invalid visibility.' }, 400)
            if (!['active', 'suspended', 'disabled'].includes(accountState)) return json({ error: 'Invalid account state.' }, 400)
            if (!['default', 'minimal', 'portfolio'].includes(layout)) return json({ error: 'Invalid profile layout.' }, 400)
            const [templateRow] = await db.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, 'templates')).limit(1)
            const configuredLayouts = typeof templateRow?.value.enabledLayouts === 'string'
              ? templateRow.value.enabledLayouts.split(',').map((value) => value.trim()).filter((value) => ['default', 'minimal', 'portfolio'].includes(value))
              : []
            const enabledLayouts = configuredLayouts.length ? configuredLayouts : ['default', 'minimal', 'portfolio']
            if (!enabledLayouts.includes(layout)) return json({ error: 'That profile layout is currently unavailable.' }, 400)
            if (!/^#[0-9a-f]{6}$/i.test(accent)) return json({ error: 'Invalid accent color.' }, 400)
            const backgroundUrl = safeAssetUrl(String(profile.background ?? '').slice(0, 500))
            const [existingProfile] = await db.select({ accent: profiles.accent, backgroundUrl: profiles.backgroundUrl }).from(profiles).where(eq(profiles.id, profileId)).limit(1)
            if (!existingProfile) return json({ error: 'Profile not found.' }, 404)
            if (!isPrimaryOwnerEmail(actor) && templateRow?.value.allowCustomAccent === false && accent !== existingProfile.accent) return json({ error: 'Accent changes are disabled for delegated admins.' }, 403)
            if (!isPrimaryOwnerEmail(actor) && templateRow?.value.allowCustomBackground === false && (backgroundUrl ?? null) !== existingProfile.backgroundUrl) return json({ error: 'Background changes are disabled for delegated admins.' }, 403)
            if (!Number.isInteger(volume) || volume < 0 || volume > 100) return json({ error: 'Music volume must be between 0 and 100.' }, 400)

            const links = Array.isArray(profile.links) ? profile.links.slice(0, 30) : []
            const skills = Array.isArray(profile.skills) ? profile.skills.slice(0, 40).map(String).filter((value) => value.length <= 60) : []
            const badgeIds = Array.isArray(profile.badges) ? [...new Set(profile.badges.slice(0, 30).map(String).filter((value) => value.length <= 80))] : []
            const rawDatabase = (env as unknown as { DB?: RawD1Database }).DB
            const linkedAccount = rawDatabase ? await rawDatabase.prepare('SELECT a.id, a.email, a.username FROM profiles p JOIN accounts a ON a.id = p.account_id WHERE p.id = ?').bind(profileId).first<{ id: string; email: string; username: string }>() : null
            if (badgeIds.includes('owner') && !isPrimaryOwnerEmail(actor) && (!linkedAccount || !isPrimaryOwnerEmail(linkedAccount.email) || username.toLowerCase() !== linkedAccount.username.toLowerCase())) return json({ error: 'The Owner badge is reserved for the primary owner profile.' }, 403)
            if (badgeIds.length) {
              const knownBadges = await db.select({ id: badges.id }).from(badges).where(inArray(badges.id, badgeIds))
              if (knownBadges.length !== badgeIds.length) return json({ error: 'One or more selected badges are unavailable.' }, 400)
            }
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
              fakeStats: (() => {
                const raw = rawCustomization.fakeStats && typeof rawCustomization.fakeStats === 'object' ? rawCustomization.fakeStats as Record<string, unknown> : {}
                const safe = (key: string) => {
                  if (raw[key] === undefined || raw[key] === null || raw[key] === '') return null
                  const value = Number(raw[key])
                  return Number.isFinite(value) ? Math.max(0, Math.min(1_000_000_000, Math.floor(value))) : null
                }
                return { views: safe('views'), likes: safe('likes'), dislikes: safe('dislikes'), followers: safe('followers') }
              })(),
              fakeComments: Array.isArray(rawCustomization.fakeComments) ? rawCustomization.fakeComments.slice(0, 50).map((item) => String(item).trim().slice(0, 500)).filter(Boolean) : [],
            }

            const statements: unknown[] = [
              db.update(profiles).set({
                username,
                displayName,
                title: String(profile.title ?? '').slice(0, 100) || null,
                bio,
                status: String(profile.status ?? '').slice(0, 80) || null,
                location: String(profile.location ?? '').slice(0, 100) || null,
                accent,
                layout,
                backgroundUrl: backgroundUrl ?? null,
                category: String(profile.category ?? '').slice(0, 80) || null,
                skills,
                badges: badgeIds,
                featured: profile.featured === true,
                usernameSlotLimit: Math.max(1, Math.min(100, Math.floor(Number(profile.usernameSlotLimit ?? 3) || 3))),
                customization,
                visibility,
                accountState,
                musicEnabled: music?.enabled === true,
                musicUrl: safeAssetUrl(String(music?.src ?? '').slice(0, 500)) ?? null,
                musicVolume: volume,
                updatedAt: new Date(),
              }).where(eq(profiles.id, profileId)),
              db.delete(socialLinks).where(eq(socialLinks.profileId, profileId)),
              db.delete(projects).where(eq(projects.profileId, profileId)),
            ]

            const validLinks = links.map((item) => {
              const link = item as Record<string, unknown>
              return {
                id: crypto.randomUUID(),
                profileId,
                platform: String(link.platform ?? 'website').slice(0, 40),
                title: String(link.title ?? '').slice(0, 80),
                url: String(link.url ?? '').slice(0, 500),
                sortOrder: Number.isInteger(link.sortOrder) ? Number(link.sortOrder) : 0,
              }
            }).filter((link) => link.title && /^https?:\/\//i.test(link.url))

            if (validLinks.length) {
              statements.push(db.insert(socialLinks).values(validLinks))
            }

            const usedProjectSlugs = new Set<string>()
            const validProjects = projectRows.map((item, index) => {
              const project = item as Record<string, unknown>
              const baseSlug = String(project.slug ?? project.title ?? `project-${index + 1}`).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || `project-${index + 1}`
              let slug = baseSlug
              let suffix = 2
              while (usedProjectSlugs.has(slug)) slug = `${baseSlug.slice(0, 58)}-${suffix++}`
              usedProjectSlugs.add(slug)
              return {
                id: crypto.randomUUID(),
                profileId,
                slug,
                title: String(project.title ?? '').slice(0, 100),
                summary: String(project.summary ?? '').slice(0, 500),
                category: String(project.category ?? 'Other').slice(0, 60),
                status: String(project.status ?? 'Active').slice(0, 40),
                technologies: Array.isArray(project.technologies) ? project.technologies.slice(0, 20).map(String) : [],
                imageUrl: safeAssetUrl(String(project.image ?? '').slice(0, 500)) ?? null,
                url: safeWebUrl(String(project.url ?? '').slice(0, 500)) ?? null,
                repo: safeWebUrl(String(project.repo ?? '').slice(0, 500)) ?? null,
                featured: project.featured === true,
                sortOrder: index,
              }
            }).filter((project) => project.title)

            if (validProjects.length) {
              statements.push(db.insert(projects).values(validProjects))
            }

            await db.batch(statements as never)
            if (rawDatabase && linkedAccount) {
              const accountId = linkedAccount.id
              await rawDatabase.batch([
                  rawDatabase.prepare('UPDATE accounts SET username = ?, display_name = ?, account_status = ?, updated_at = ? WHERE id = ?').bind(username, displayName, accountState, new Date().toISOString(), accountId),
                  rawDatabase.prepare('UPDATE profiles SET username = ?, display_name = ?, layout = ? WHERE id = ?').bind(username, displayName, layout, profileId),
                  rawDatabase.prepare('UPDATE users SET username = ?, state = ? WHERE id = ?').bind(username, accountState, accountId),
                  ...(accountState !== 'active' ? [rawDatabase.prepare('DELETE FROM sessions WHERE account_id = ?').bind(accountId)] : []),
              ])
            }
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
              const guildId = (env as unknown as Record<string, string | undefined>).DISCORD_GUILD_ID ?? (typeof process !== 'undefined' ? process.env.DISCORD_GUILD_ID : undefined)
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
                public_flags?: number
                flags?: number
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
              publicFlags: user.publicFlags,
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
            return json({ ok: true, identity: { ...user, publicBadges: discordPublicBadges(user.publicFlags) }, verified: true })
          }

          if (body.action === 'unlink') {
            const profileId = String(body.profileId ?? '')
            if (!/^[0-9a-f-]{36}$/i.test(profileId)) return json({ error: 'Invalid ETH profile' }, 400)
            await db.delete(discordIdentities).where(eq(discordIdentities.profileId, profileId))
            await audit(actor, 'discord.unlink', profileId, {})
            return json({ ok: true })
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
