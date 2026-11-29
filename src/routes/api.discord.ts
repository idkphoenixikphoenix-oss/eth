import { createFileRoute } from '@tanstack/react-router'
import { and, eq, ilike, or } from 'drizzle-orm'
import { db } from '../../db'
import { discordIdentities, globalMusicAssets, globalMusicSettings, ownerAuditLog, profiles } from '../../db/schema'
import { isDiscordId, normalizeDiscordProfile } from '@/lib/discord-identity'

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
const env = (key: string) => (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[key]
function decode(value: string) { return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) }
async function verifyOwner(request: Request) {
  const secret = env('NETLIFY_IDENTITY_JWT_SECRET')
  const ownerEmails = (env('ETH_OWNER_EMAILS') ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? request.headers.get('cookie')?.match(/(?:^|;\s*)nf_jwt=([^;]+)/)?.[1]
  if (!secret || !ownerEmails.length || !token) return null
  try {
    const [head, payload, signature] = token.split('.')
    const data = new TextEncoder().encode(`${head}.${payload}`)
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
    if (!await crypto.subtle.verify('HMAC', key, decode(signature), data)) return null
    const claims = JSON.parse(new TextDecoder().decode(decode(payload))) as { exp?: number; email?: string; sub?: string }
    if (!claims.exp || claims.exp <= Date.now() / 1000 || !claims.email || !ownerEmails.includes(claims.email.toLowerCase())) return null
    return claims.email.toLowerCase()
  } catch { return null }
}
function originAllowed(request: Request) { const origin = request.headers.get('origin'); return !origin || new URL(origin).host === new URL(request.url).host }
function discordRequest(path: string) {
  const token = env('DISCORD_BOT_TOKEN')
  if (!token) throw new Error('Discord bot integration is not configured')
  return fetch(`https://discord.com/api/v10${path}`, { headers: { authorization: `Bot ${token}`, 'user-agent': 'ETH-Discord-Integration/1.0' } })
}
async function getDiscordUser(id: string) {
  if (!isDiscordId(id)) throw new Error('Enter a valid Discord user ID')
  const response = await discordRequest(`/users/${id}`)
  if (!response.ok) throw new Error(response.status === 404 ? 'Discord user was not found' : `Discord API returned ${response.status}`)
  return normalizeDiscordProfile(await response.json() as { id: string; username: string; global_name?: string | null; discriminator?: string; avatar?: string | null })
}
async function audit(actor: string, action: string, profileId: string | null, details: object) {
  await db.insert(ownerAuditLog).values({ actor, action, targetProfileId: profileId, details })
}

export const Route = createFileRoute('/api/admin')({ server: { handlers: {
  GET: async ({ request }) => {
    const actor = await verifyOwner(request)
    if (!actor) return json({ error: 'Forbidden' }, 403)
    const query = new URL(request.url).searchParams
    if (query.get('action') === 'members') {
      const rows = await db.select({ id: profiles.id, username: profiles.username, displayName: profiles.displayName, discordId: discordIdentities.discordId, discordUsername: discordIdentities.username, globalName: discordIdentities.globalName, avatarUrl: discordIdentities.avatarUrl, verified: discordIdentities.verified, presenceStatus: discordIdentities.presenceStatus, lastSyncedAt: discordIdentities.lastSyncedAt }).from(profiles).leftJoin(discordIdentities, eq(profiles.id, discordIdentities.profileId)).limit(200)
      return json({ members: rows })
    }
    return json({ error: 'Unknown action' }, 400)
  },
  POST: async ({ request }) => {
    if (!originAllowed(request)) return json({ error: 'Origin rejected' }, 403)
    const actor = await verifyOwner(request)
    if (!actor) return json({ error: 'Forbidden' }, 403)
    try {
      const type = request.headers.get('content-type') ?? ''
      if (type.includes('multipart/form-data')) {
        const form = await request.formData()
        const file = form.get('audio')
        if (!(file instanceof File) || file.size < 1 || file.size > 15 * 1024 * 1024 || !['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/webm'].includes(file.type)) return json({ error: 'Use a supported audio file smaller than 15 MB' }, 400)
        const id = crypto.randomUUID()
        await db.insert(globalMusicAssets).values({ id, fileName: file.name.slice(0, 180), contentType: file.type, data: Buffer.from(await file.arrayBuffer()) })
        await db.insert(globalMusicSettings).values({ id: 1, assetKey: id, assetUrl: `/api/music/${id}`, enabled: true, updatedBy: actor }).onConflictDoUpdate({ target: globalMusicSettings.id, set: { assetKey: id, assetUrl: `/api/music/${id}`, enabled: true, updatedAt: new Date(), updatedBy: actor } })
        await audit(actor, 'global_music.upload', null, { assetId: id, fileName: file.name.slice(0, 180), bytes: file.size })
        return json({ ok: true, src: `/api/music/${id}` })
      }
      const body = await request.json() as Record<string, unknown>
      if (body.action === 'link' || body.action === 'resync') {
        const profileId = String(body.profileId ?? '')
        if (!/^[0-9a-f-]{36}$/i.test(profileId)) return json({ error: 'Invalid ETH profile' }, 400)
        const [profile] = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.id, profileId)).limit(1)
        if (!profile) return json({ error: 'ETH profile not found' }, 404)
        let user: Awaited<ReturnType<typeof getDiscordUser>>
        let verified = false
        let method = 'owner_manual'
        if (typeof body.discordId === 'string' && body.discordId.trim()) { user = await getDiscordUser(body.discordId.trim()); verified = true; method = 'discord_bot_user_lookup' }
        else if (typeof body.username === 'string' && body.username.trim()) {
          const guild = env('DISCORD_GUILD_ID')
          if (!guild) return json({ error: 'Guild member search is not configured; search by exact Discord UID instead' }, 503)
          const response = await discordRequest(`/guilds/${guild}/members/search?query=${encodeURIComponent(body.username.trim())}&limit=25`)
          if (!response.ok) return json({ error: `Guild search returned ${response.status}` }, 502)
          const members = await response.json() as Array<{ user: { id: string; username: string; global_name?: string | null; discriminator?: string; avatar?: string | null } }>
          const candidates = members.map((m) => normalizeDiscordProfile(m.user)).filter((m) => m.username.toLowerCase() === String(body.username).trim().replace(/^@/, '').toLowerCase())
          if (candidates.length !== 1) return json({ error: candidates.length ? 'More than one guild match; select/enter the exact Discord user ID' : 'No exact guild username match. Discord usernames are not globally searchable; use a UID or guild member search.' }, 404)
          user = candidates[0]!; verified = true; method = 'discord_guild_member_search'
        } else return json({ error: 'Provide a Discord user ID or username' }, 400)
        const values = { profileId, discordId: user.id, username: user.username, globalName: user.globalName, discriminator: user.discriminator, avatarHash: user.avatarHash, avatarUrl: user.avatarUrl, verified, verificationMethod: method, lastSyncedAt: new Date(), presenceStatus: 'unknown', activities: [], presenceUpdatedAt: null }
        await db.insert(discordIdentities).values(values).onConflictDoUpdate({ target: discordIdentities.profileId, set: values })
        await audit(actor, body.action === 'resync' ? 'discord.resync' : 'discord.link', profileId, { discordId: user.id, verificationMethod: method })
        return json({ ok: true, identity: user, verified })
      }
      if (body.action === 'unlink') {
        const profileId = String(body.profileId ?? '')
        await db.delete(discordIdentities).where(eq(discordIdentities.profileId, profileId)); await audit(actor, 'discord.unlink', profileId, {})
        return json({ ok: true })
      }
      if (body.action === 'music-settings') {
        const enabled = body.enabled === true, autoplay = body.autoplay === true, volume = Number(body.volume)
        if (!Number.isInteger(volume) || volume < 0 || volume > 100) return json({ error: 'Volume must be between 0 and 100' }, 400)
        await db.insert(globalMusicSettings).values({ id: 1, enabled, autoplay, volume, updatedBy: actor }).onConflictDoUpdate({ target: globalMusicSettings.id, set: { enabled, autoplay, volume, updatedAt: new Date(), updatedBy: actor } })
        await audit(actor, 'global_music.settings', null, { enabled, autoplay, volume })
        return json({ ok: true })
      }
      return json({ error: 'Unknown action' }, 400)
    } catch (error) { return json({ error: error instanceof Error ? error.message : 'Request failed' }, 400) }
  },
} } })

export const MusicRoute = createFileRoute('/api/music')({ server: { handlers: { GET: async () => {
  const [settings] = await db.select({ enabled: globalMusicSettings.enabled, assetKey: globalMusicSettings.assetKey, assetUrl: globalMusicSettings.assetUrl, volume: globalMusicSettings.volume, autoplay: globalMusicSettings.autoplay }).from(globalMusicSettings).where(eq(globalMusicSettings.id, 1)).limit(1)
  return json({ enabled: settings?.enabled ?? false, src: settings?.assetUrl ?? null, volume: settings?.volume ?? 25, autoplay: settings?.autoplay ?? false })
} } } })

export const MusicAssetRoute = createFileRoute('/api/music/$assetId')({ server: { handlers: { GET: async ({ params }) => {
  const [asset] = await db.select({ contentType: globalMusicAssets.contentType, data: globalMusicAssets.data }).from(globalMusicAssets).where(eq(globalMusicAssets.id, params.assetId)).limit(1)
  if (!asset) return new Response('Not found', { status: 404 })
  return new Response(asset.data, { headers: { 'content-type': asset.contentType, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } })
} } } })

export const PresenceRoute = createFileRoute('/api/discord-presence')({ server: { handlers: { POST: async ({ request }) => {
  const secret = env('ETH_GATEWAY_INGEST_SECRET')
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return json({ error: 'Forbidden' }, 403)
  const body = await request.json() as { guildId?: string; user?: { id?: string; username?: string; global_name?: string | null; discriminator?: string; avatar?: string | null }; status?: string; activities?: unknown; observedAt?: string }
  if (!body.user?.id || !isDiscordId(body.user.id) || !body.user.username || !['online', 'idle', 'dnd', 'offline'].includes(body.status ?? '') || !Array.isArray(body.activities) || body.activities.length > 20) return json({ error: 'Invalid presence payload' }, 400)
  const configuredGuild = env('DISCORD_GUILD_ID')
  if (!configuredGuild || body.guildId !== configuredGuild) return json({ error: 'Guild mismatch' }, 403)
  const user = normalizeDiscordProfile(body.user as { id: string; username: string; global_name?: string | null; discriminator?: string; avatar?: string | null })
  const identity = await db.select({ profileId: discordIdentities.profileId }).from(discordIdentities).where(eq(discordIdentities.discordId, user.id)).limit(1)
  if (!identity.length) return json({ ok: true, ignored: true })
  await db.update(discordIdentities).set({ username: user.username, globalName: user.globalName, discriminator: user.discriminator, avatarHash: user.avatarHash, avatarUrl: user.avatarUrl, lastSyncedAt: new Date(), presenceStatus: body.status!, activities: body.activities, presenceUpdatedAt: new Date() }).where(eq(discordIdentities.discordId, user.id))
  return json({ ok: true })
} } } })
