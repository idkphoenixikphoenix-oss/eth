import { env } from 'cloudflare:workers'
import { createFileRoute } from '@tanstack/react-router'
import { currentAccount } from '@/lib/server/auth'
import { json, originAllowed } from '@/lib/server/discord-admin'
import { getAdminProfileById } from '@/lib/server/member-data'

type D1Statement = {
  bind(...values: (string | number | null)[]): D1Statement
  first<T>(): Promise<T | null>
}

type D1DatabaseLike = {
  prepare(query: string): D1Statement & { run(): Promise<unknown> }
  batch(statements: D1Statement[]): Promise<unknown[]>
}

function database() {
  const db = (env as unknown as { DB?: D1DatabaseLike }).DB
  if (!db) throw new Error('Database is not configured.')
  return db
}

function safeAsset(value: unknown): string | null {
  if (typeof value !== 'string' || !value || value.length > 500) return null
  if ([...value].some((character) => {
    const code = character.charCodeAt(0)
    return code <= 31 || code === 127
  })) return null
  if (/^https?:\/\/\S+$/i.test(value)) {
    try {
      const url = new URL(value)
      return url.username || url.password ? null : value
    } catch {
      return null
    }
  }
  return /^\/(?!\/)/.test(value) ? value : null
}

function safeWeb(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500) return null
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      ? value
      : null
  } catch {
    return null
  }
}

function socialUrl(platform: string, value: unknown): string | null {
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (!raw || raw.length > 500) return null
  const direct = safeWeb(raw)
  if (direct) return direct
  if (platform === 'discord') {
    const invite = raw.match(/^(?:https?:\/\/)?(?:www\.)?discord(?:\.gg|\.com\/invite)\/([a-zA-Z0-9-]{2,32})$/i)
    if (invite) return `https://discord.gg/${invite[1]}`
    if (/^[a-zA-Z0-9-]{2,32}$/.test(raw)) return `https://discord.gg/${raw}`
  }
  if (platform === 'roblox' && /^[0-9]{5,25}$/.test(raw)) {
    return `https://www.roblox.com/users/${raw}/profile`
  }
  const handle = raw.replace(/^@/, '')
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(handle)) return null
  const urls: Record<string, string> = {
    github: `https://github.com/${handle}`,
    youtube: `https://www.youtube.com/@${handle}`,
    twitch: `https://www.twitch.tv/${handle}`,
    x: `https://x.com/${handle}`,
    instagram: `https://www.instagram.com/${handle}`,
    tiktok: `https://www.tiktok.com/@${handle}`,
    soundcloud: `https://soundcloud.com/${handle}`,
  }
  return urls[platform] ?? null
}

const reserved = new Set([
  'owner', 'admin', 'api', 'login', 'invite', 'discover', 'members',
  'account', 'settings', 'terms', 'privacy', 'assets', 'support', '404', 'img',
])

async function ownedProfileId(accountId: string) {
  return database()
    .prepare('SELECT id FROM profiles WHERE account_id = ? LIMIT 1')
    .bind(accountId)
    .first<{ id: string }>()
}

export const Route = createFileRoute('/api/member/profile')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const account = await currentAccount(request)
          if (!account) return json({ error: 'Please sign in to edit your profile.' }, 401)

          const owned = await ownedProfileId(account.id)
          if (!owned) return json({ error: 'No profile is linked to this account.' }, 404)

          const member = await getAdminProfileById(owned.id)
          if (!member) return json({ error: 'Your profile could not be found.' }, 404)
          return json({ member })
        } catch (error) {
          console.error('Member profile load failed:', error)
          return json({ error: 'Could not load your profile.' }, 500)
        }
      },

      POST: async ({ request }) => {
        try {
          if (!originAllowed(request)) return json({ error: 'Invalid request origin.' }, 403)

          const account = await currentAccount(request)
          if (!account) return json({ error: 'Please sign in to save profile changes.' }, 401)

          const owned = await ownedProfileId(account.id)
          if (!owned) return json({ error: 'No profile is linked to this account.' }, 404)

          let body: { profile?: Record<string, unknown> }
          try {
            body = await request.json() as { profile?: Record<string, unknown> }
          } catch {
            return json({ error: 'Invalid request body.' }, 400)
          }

          const profile = body.profile
          if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
            return json({ error: 'Invalid profile update.' }, 400)
          }

          // The profile ID is derived from the authenticated account, never from the request.
          const profileId = owned.id
          const username = String(profile.username ?? '').trim().toLowerCase()
          const displayName = String(profile.displayName ?? '').trim()
          const bio = String(profile.bio ?? '')
          const visibility = String(profile.visibility ?? '')
          const layout = String(profile.layout ?? 'default')
          const accent = String(profile.accent ?? '#758DEB')

          if (!/^[a-z0-9_]{2,20}$/.test(username) || reserved.has(username)) {
            return json({ error: 'Username must be 2–20 lowercase letters, numbers or underscores and cannot use a reserved route name.' }, 400)
          }
          if (!displayName || displayName.length > 80 || bio.length > 280) {
            return json({ error: 'Display name or bio is outside the allowed length.' }, 400)
          }
          if (!['public', 'unlisted', 'hidden'].includes(visibility)) {
            return json({ error: 'Invalid profile visibility.' }, 400)
          }
          if (!['default', 'minimal', 'portfolio'].includes(layout)) {
            return json({ error: 'Invalid profile layout.' }, 400)
          }
          if (!/^#[0-9a-f]{6}$/i.test(accent)) {
            return json({ error: 'Invalid accent color.' }, 400)
          }

          const db = database()
          const projects = Array.isArray(profile.projects) ? profile.projects.slice(0, 50) : []
          const previous = await db.prepare(
            'SELECT username, display_name, title, bio, status, accent, avatar_url, banner_url, background_url FROM eth_profiles WHERE id = ? LIMIT 1'
          ).bind(profileId).first<{
            username: string; display_name: string; title: string | null; bio: string;
            status: string | null; accent: string; avatar_url: string | null;
            banner_url: string | null; background_url: string | null;
          }>()
          const existingProjectCount = await db.prepare(
            'SELECT COUNT(*) AS total FROM eth_projects WHERE profile_id = ?'
          ).bind(profileId).first<{ total: number }>()
          const meaningfulProfileChange = !!previous && (
            previous.username !== username ||
            previous.display_name !== displayName ||
            (previous.title ?? '') !== String(profile.title ?? '') ||
            previous.bio !== bio ||
            (previous.status ?? '') !== String(profile.status ?? '') ||
            previous.accent !== accent ||
            (previous.avatar_url ?? '') !== (safeAsset(profile.avatarUrl) ?? '') ||
            (previous.banner_url ?? '') !== (safeAsset(profile.bannerUrl) ?? '') ||
            (previous.background_url ?? '') !== (safeAsset(profile.background) ?? '')
          )
          const validProjectCount = projects.filter((item) => {
            if (!item || typeof item !== 'object') return false
            return Boolean(String((item as Record<string, unknown>).title ?? '').trim())
          }).length
          const addedProjects = validProjectCount > (existingProjectCount?.total ?? 0)
          const usernameOwner = await db.prepare(
            'SELECT id FROM eth_profiles WHERE lower(username) = ? AND id != ? LIMIT 1'
          ).bind(username, profileId).first<{ id: string }>()
          if (usernameOwner) return json({ error: 'That username is already in use.' }, 409)

          const accountUsernameOwner = await db.prepare(
            'SELECT id FROM accounts WHERE lower(username) = ? AND id != ? LIMIT 1'
          ).bind(username, account.id).first<{ id: string }>()
          if (accountUsernameOwner) return json({ error: 'That username is already in use.' }, 409)
          const claimedUsername = await database().prepare('SELECT id FROM eth_username_slots WHERE username_lower = ? LIMIT 1').bind(username).first<{ id: string }>()
          if (claimedUsername) return json({ error: 'That username is reserved by a member username slot.' }, 409)

          const music = profile.music && typeof profile.music === 'object'
            ? profile.music as Record<string, unknown>
            : {}
          const rawVolume = Number(music.volume ?? 0.25)
          const volume = Math.round(rawVolume * 100)
          if (!Number.isFinite(rawVolume) || rawVolume < 0 || rawVolume > 1) {
            return json({ error: 'Music volume must be between 0 and 100%.' }, 400)
          }

          const rawCustomization = profile.customization && typeof profile.customization === 'object'
            ? profile.customization as Record<string, unknown>
            : {}
          const storedSettings = await database().prepare('SELECT customization FROM eth_profiles WHERE id = ?').bind(profileId).first<{ customization: string | null }>()
          let ownerSettings: Record<string, unknown> = {}
          try { ownerSettings = storedSettings?.customization ? JSON.parse(storedSettings.customization) as Record<string, unknown> : {} } catch { ownerSettings = {} }
          const customization = {
            clickSound: ['off', 'soft', 'click', 'pop', 'retro'].includes(String(rawCustomization.clickSound))
              ? String(rawCustomization.clickSound) : 'off',
            soundVolume: Number.isFinite(Number(rawCustomization.soundVolume))
              ? Math.max(0, Math.min(1, Number(rawCustomization.soundVolume))) : 0.35,
            hoverSound: rawCustomization.hoverSound === true,
            cursor: ['default', 'crosshair', 'glow'].includes(String(rawCustomization.cursor))
              ? String(rawCustomization.cursor) : 'default',
            cursorTrail: rawCustomization.cursorTrail === true,
            effect: ['none', 'glow', 'scanlines', 'grain'].includes(String(rawCustomization.effect))
              ? String(rawCustomization.effect) : 'none',
            entrance: ['none', 'fade', 'rise', 'glitch'].includes(String(rawCustomization.entrance))
              ? String(rawCustomization.entrance) : 'fade',
            ...(ownerSettings.fakeStats ? { fakeStats: ownerSettings.fakeStats } : {}),
            ...(ownerSettings.fakeComments ? { fakeComments: ownerSettings.fakeComments } : {}),
            discordServerId: /^[0-9]{17,20}$/.test(String(rawCustomization.discordServerId ?? ''))
              ? String(rawCustomization.discordServerId) : '',
            discordWidgetEnabled: rawCustomization.discordWidgetEnabled === true,
            cursorSize: Number.isFinite(Number(rawCustomization.cursorSize))
              ? Math.max(0.7, Math.min(1.5, Number(rawCustomization.cursorSize))) : 1,
            cursorColor: /^#[0-9a-f]{6}$/i.test(String(rawCustomization.cursorColor ?? ""))
              ? String(rawCustomization.cursorColor) : "#FFFFFF",
            cursorTrailStyle: ["dots", "ring", "spark"].includes(String(rawCustomization.cursorTrailStyle))
              ? String(rawCustomization.cursorTrailStyle) : "dots",
            cursorTrailDensity: Number.isFinite(Number(rawCustomization.cursorTrailDensity))
              ? Math.round(Math.max(1, Math.min(5, Number(rawCustomization.cursorTrailDensity)))) : 2,
            effectIntensity: Number.isFinite(Number(rawCustomization.effectIntensity))
              ? Math.max(0, Math.min(1, Number(rawCustomization.effectIntensity))) : 0.35,
            effectColor: /^#[0-9a-f]{6}$/i.test(String(rawCustomization.effectColor ?? ""))
              ? String(rawCustomization.effectColor) : "#FFFFFF",
            entranceDuration: Number.isFinite(Number(rawCustomization.entranceDuration))
              ? Math.round(Math.max(250, Math.min(2000, Number(rawCustomization.entranceDuration)))) : 650,
            entranceDelay: Number.isFinite(Number(rawCustomization.entranceDelay))
              ? Math.round(Math.max(0, Math.min(1000, Number(rawCustomization.entranceDelay)))) : 0,
            avatarShape: ["circle", "rounded", "square"].includes(String(rawCustomization.avatarShape))
              ? String(rawCustomization.avatarShape) : "circle",
            avatarFit: ["cover", "contain"].includes(String(rawCustomization.avatarFit))
              ? String(rawCustomization.avatarFit) : "cover",
            avatarZoom: Number.isFinite(Number(rawCustomization.avatarZoom))
              ? Math.max(0.8, Math.min(1.4, Number(rawCustomization.avatarZoom))) : 1,
            avatarBorder: rawCustomization.avatarBorder !== false,
            avatarGlow: rawCustomization.avatarGlow === true,
            bannerFit: ["cover", "contain"].includes(String(rawCustomization.bannerFit)) ? String(rawCustomization.bannerFit) : "cover",
            bannerPositionX: Number.isFinite(Number(rawCustomization.bannerPositionX)) ? Math.max(0, Math.min(100, Number(rawCustomization.bannerPositionX))) : 50,
            bannerPositionY: Number.isFinite(Number(rawCustomization.bannerPositionY)) ? Math.max(0, Math.min(100, Number(rawCustomization.bannerPositionY))) : 50,
            bannerBrightness: Number.isFinite(Number(rawCustomization.bannerBrightness)) ? Math.max(10, Math.min(100, Number(rawCustomization.bannerBrightness))) : 32,
            bannerBlur: Number.isFinite(Number(rawCustomization.bannerBlur)) ? Math.max(0, Math.min(12, Number(rawCustomization.bannerBlur))) : 2,
            backgroundFit: ["cover", "contain"].includes(String(rawCustomization.backgroundFit)) ? String(rawCustomization.backgroundFit) : "cover",
            backgroundPositionX: Number.isFinite(Number(rawCustomization.backgroundPositionX)) ? Math.max(0, Math.min(100, Number(rawCustomization.backgroundPositionX))) : 50,
            backgroundPositionY: Number.isFinite(Number(rawCustomization.backgroundPositionY)) ? Math.max(0, Math.min(100, Number(rawCustomization.backgroundPositionY))) : 50,
            backgroundBrightness: Number.isFinite(Number(rawCustomization.backgroundBrightness)) ? Math.max(10, Math.min(100, Number(rawCustomization.backgroundBrightness))) : 32,
            backgroundBlur: Number.isFinite(Number(rawCustomization.backgroundBlur)) ? Math.max(0, Math.min(12, Number(rawCustomization.backgroundBlur))) : 2,
            layoutAlignment: ["center", "left"].includes(String(rawCustomization.layoutAlignment)) ? String(rawCustomization.layoutAlignment) : "center",
            linkStyle: ["icons", "list"].includes(String(rawCustomization.linkStyle)) ? String(rawCustomization.linkStyle) : "icons",
            projectColumns: [1, 2, 3].includes(Number(rawCustomization.projectColumns)) ? Number(rawCustomization.projectColumns) : 2,
            sectionSpacing: ["compact", "normal", "relaxed"].includes(String(rawCustomization.sectionSpacing)) ? String(rawCustomization.sectionSpacing) : "normal",
            showBio: rawCustomization.showBio !== false,
            showLinks: rawCustomization.showLinks !== false,
            showProjects: rawCustomization.showProjects !== false,
            showSkills: rawCustomization.showSkills !== false,
            showMeta: rawCustomization.showMeta !== false,
            showStatus: rawCustomization.showStatus !== false,
            showReactions: rawCustomization.showReactions !== false,
            showDiscordWidget: rawCustomization.showDiscordWidget !== false,
            showGallery: rawCustomization.showGallery !== false,
            showGuestbook: rawCustomization.showGuestbook !== false,
            galleryImages: Array.isArray(rawCustomization.galleryImages) ? [...new Set(rawCustomization.galleryImages.slice(0,12).map(safeAsset).filter((value): value is string => Boolean(value)))] : [],
            discordWidgetTheme: ["dark", "light"].includes(String(rawCustomization.discordWidgetTheme)) ? String(rawCustomization.discordWidgetTheme) : "dark",
            discordWidgetHeight: Number.isFinite(Number(rawCustomization.discordWidgetHeight)) ? Math.round(Math.max(200, Math.min(500, Number(rawCustomization.discordWidgetHeight)))) : 350,
          }

          const skills = Array.isArray(profile.skills)
            ? [...new Set(profile.skills.slice(0, 40).map((value) => String(value).trim()).filter((value) => value && value.length <= 60))]
            : []
          const links = Array.isArray(profile.links) ? profile.links.slice(0, 30) : []
          const avatarUrl = safeAsset(profile.avatarUrl)
          const bannerUrl = safeAsset(profile.bannerUrl)
          const backgroundUrl = safeAsset(profile.background)
          const musicUrl = safeAsset(music.src)

          const statements: D1Statement[] = [
            db.prepare(`
              UPDATE eth_profiles SET
                username = ?, display_name = ?, title = ?, bio = ?, status = ?,
                location = ?, accent = ?, layout = ?, avatar_url = ?, banner_url = ?, background_url = ?,
                category = ?, skills = ?, customization = ?, visibility = ?,
                music_enabled = ?, music_url = ?, music_volume = ?, updated_at = ?
              WHERE id = ?
            `).bind(
              username,
              displayName,
              String(profile.title ?? '').slice(0, 100) || null,
              bio,
              String(profile.status ?? '').slice(0, 80) || null,
              String(profile.location ?? '').slice(0, 100) || null,
              accent,
              layout,
              avatarUrl,
              bannerUrl,
              backgroundUrl,
              String(profile.category ?? '').slice(0, 80) || null,
              JSON.stringify(skills),
              JSON.stringify(customization),
              visibility,
              music.enabled === true ? 1 : 0,
              musicUrl,
              volume,
              Date.now(),
              profileId,
            ),
            db.prepare('DELETE FROM eth_social_links WHERE profile_id = ?').bind(profileId),
            db.prepare('DELETE FROM eth_projects WHERE profile_id = ?').bind(profileId),
            db.prepare('UPDATE accounts SET username = ?, display_name = ?, updated_at = ? WHERE id = ?')
              .bind(username, displayName, new Date().toISOString(), account.id),
            db.prepare('UPDATE profiles SET username = ?, display_name = ?, layout = ? WHERE id = ? AND account_id = ?')
              .bind(username, displayName, layout, profileId, account.id),
          ]

          for (const [index, item] of links.entries()) {
            if (!item || typeof item !== 'object') continue
            const link = item as Record<string, unknown>
            const title = String(link.title ?? '').trim().slice(0, 80)
            const platform = String(link.platform ?? 'website').trim().toLowerCase()
            const url = socialUrl(platform, link.url)
            const allowedPlatforms = new Set(['website', 'discord', 'github', 'youtube', 'twitch', 'roblox', 'x', 'instagram', 'tiktok', 'spotify', 'soundcloud'])
            if (!title || !url || !allowedPlatforms.has(platform)) continue
            statements.push(db.prepare(`
              INSERT INTO eth_social_links (id, profile_id, platform, title, url, sort_order)
              VALUES (?, ?, ?, ?, ?, ?)
            `).bind(
              crypto.randomUUID(),
              profileId,
              platform,
              title,
              url,
              index,
            ))
          }

          const usedSlugs = new Set<string>()
          for (const [index, item] of projects.entries()) {
            if (!item || typeof item !== 'object') continue
            const project = item as Record<string, unknown>
            const title = String(project.title ?? '').trim().slice(0, 100)
            if (!title) continue

            const base = String(project.slug ?? title)
              .toLowerCase().replace(/[^a-z0-9-]+/g, '-')
              .replace(/^-+|-+$/g, '').slice(0, 64) || `project-${index + 1}`
            let slug = base
            let suffix = 2
            while (usedSlugs.has(slug)) slug = `${base.slice(0, 58)}-${suffix++}`
            usedSlugs.add(slug)

            const technologies = Array.isArray(project.technologies)
              ? project.technologies.slice(0, 20).map((value) => String(value).slice(0, 60))
              : []

            statements.push(db.prepare(`
              INSERT INTO eth_projects
                (id, profile_id, slug, title, summary, category, status, technologies,
                 image_url, url, repo, featured, sort_order)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
              crypto.randomUUID(),
              profileId,
              slug,
              title,
              String(project.summary ?? '').slice(0, 500),
              String(project.category ?? 'Other').slice(0, 60),
              String(project.status ?? 'Active').slice(0, 40),
              JSON.stringify(technologies),
              safeAsset(project.image),
              safeWeb(project.url),
              safeWeb(project.repo),
              project.featured === true ? 1 : 0,
              index,
            ))
          }

          if (meaningfulProfileChange) {
            statements.push(db.prepare(`
              INSERT INTO eth_notifications (id, recipient_id, actor_id, type, profile_id)
              SELECT lower(hex(randomblob(16))), f.follower_id, ?, 'profile_updated', ?
              FROM eth_profile_follows f WHERE f.profile_id = ?
            `).bind(account.id, profileId, profileId))
          }
          if (addedProjects) {
            statements.push(db.prepare(`
              INSERT INTO eth_notifications (id, recipient_id, actor_id, type, profile_id)
              SELECT lower(hex(randomblob(16))), f.follower_id, ?, 'new_project', ?
              FROM eth_profile_follows f WHERE f.profile_id = ?
            `).bind(account.id, profileId, profileId))
          }

          await db.batch(statements)
          const updated = await getAdminProfileById(profileId)
          if (!updated) return json({ error: 'Profile saved, but could not reload it.' }, 500)
          return json({ ok: true, member: updated })
        } catch (error) {
          console.error('Member profile save failed:', error)
          return json({ error: 'Could not save your profile changes.' }, 500)
        }
      },
    },
  },
})
