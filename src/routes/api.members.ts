import { createFileRoute } from '@tanstack/react-router'
import { asc, eq, inArray } from 'drizzle-orm'
import { db } from '../../db'
import { badges, platformSettings } from '../../db/schema'
import { json } from '@/lib/server/discord-admin'
import { listPublicMembers } from '@/lib/server/member-data'
export const Route = createFileRoute('/api/members')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const members = url.searchParams.get('settings') === '1' ? [] : await listPublicMembers()
        let rows: { key: string; value: Record<string, unknown> }[] = []
        let badgeDefinitions: { id: string; name: string; description: string; color: string; variant: string }[] = []
        try {
          rows = await db.select({ key: platformSettings.key, value: platformSettings.value })
            .from(platformSettings)
            .where(inArray(platformSettings.key, ['homepage', 'discovery', 'appearance', 'entrance', 'templates', 'effects', 'cursor', 'sounds', 'integrations', 'settings', 'arcade']))
          badgeDefinitions = await db.select({ id: badges.id, name: badges.name, description: badges.description, color: badges.color, variant: badges.variant }).from(badges).where(eq(badges.visible, true)).orderBy(asc(badges.name))
        } catch {
          // Keep the public directory available while a deployment is awaiting its settings migration.
        }
        const saved = Object.fromEntries(rows.map((row) => [row.key, row.value])) as Record<string, Record<string, unknown>>
        const homepage = saved.homepage ?? {}
        const discovery = saved.discovery ?? {}
        const appearance = saved.appearance ?? {}
        const entrance = saved.entrance ?? {}
        const templates = saved.templates ?? {}
        const effects = saved.effects ?? {}
        const cursor = saved.cursor ?? {}
        const sounds = saved.sounds ?? {}
        const integrations = saved.integrations ?? {}
        const siteSettings = saved.settings ?? {}
        const arcade = saved.arcade ?? {}
        const supportCandidate = typeof siteSettings.supportContact === 'string' ? siteSettings.supportContact.trim().slice(0, 254) : ''
        let supportContact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportCandidate) ? supportCandidate : ''
        if (!supportContact) {
          try { const url = new URL(supportCandidate); if (url.protocol === 'https:' && !url.username && !url.password) supportContact = url.toString() } catch { /* invalid support URL */ }
        }
        const safeHex = (value: unknown, fallback: string) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback
        const safeString = (value: unknown, fallback: string, max: number) => typeof value === 'string' ? value.slice(0, max) : fallback
        return json({
          members,
          badgeDefinitions,
          settings: {
            homepage: {
              eyebrow: typeof homepage.eyebrow === 'string' ? homepage.eyebrow.slice(0, 40) : 'ETH',
              headline: typeof homepage.headline === 'string' ? homepage.headline.slice(0, 100) : 'A private network.',
              description: typeof homepage.description === 'string' ? homepage.description.slice(0, 240) : 'Invite-only profiles and projects.',
              primaryLabel: typeof homepage.primaryLabel === 'string' ? homepage.primaryLabel.slice(0, 32) : 'Discover',
              primaryUrl: typeof homepage.primaryUrl === 'string' && /^\/(?!\/)/.test(homepage.primaryUrl) ? homepage.primaryUrl.slice(0, 120) : '/discover',
              showCommunityStats: homepage.showCommunityStats !== false,
              showFeaturedMembers: homepage.showFeaturedMembers !== false,
            },
            discovery: {
              enabled: discovery.enabled !== false,
              showNewMembers: discovery.showNewMembers !== false,
              showFeatured: discovery.showFeatured !== false,
              showProjects: discovery.showProjects !== false,
              maxFeatured: typeof discovery.maxFeatured === 'number' ? Math.max(1, Math.min(24, Math.floor(discovery.maxFeatured))) : 6,
            },
            appearance: {
              accent: safeHex(appearance.accent, '#758DEB'),
              surface: ['near-black', 'soft-black', 'midnight'].includes(String(appearance.surface)) ? appearance.surface : 'near-black',
              density: appearance.density === 'compact' ? 'compact' : 'comfortable',
              grain: appearance.grain !== false,
              vignette: appearance.vignette !== false,
            },
            entrance: {
              enabled: entrance.enabled !== false,
              duration: typeof entrance.duration === 'number' ? Math.max(250, Math.min(10000, Math.floor(entrance.duration))) : 1200,
              title: safeString(entrance.title, 'Establishing connection', 80),
              subtitle: safeString(entrance.subtitle, 'A private network.', 120),
              skipLabel: safeString(entrance.skipLabel, 'Enter ETH', 24),
            },
            templates: {
              defaultLayout: ['default', 'portfolio', 'minimal'].includes(String(templates.defaultLayout)) ? templates.defaultLayout : 'default',
              enabledLayouts: safeString(templates.enabledLayouts, 'default, portfolio, minimal', 100),
              allowCustomAccent: templates.allowCustomAccent !== false,
              allowCustomBackground: templates.allowCustomBackground !== false,
            },
            effects: {
              defaultEffect: ['none', 'glow', 'scanlines', 'grain'].includes(String(effects.defaultEffect)) ? effects.defaultEffect : 'none',
              allowProfileEffects: effects.allowProfileEffects !== false,
              transitions: effects.transitions !== false,
            },
            cursor: {
              defaultCursor: ['default', 'crosshair', 'glow'].includes(String(cursor.defaultCursor)) ? cursor.defaultCursor : 'default',
              allowCustomCursor: cursor.allowCustomCursor !== false,
              allowTrails: cursor.allowTrails !== false,
            },
            sounds: {
              enabled: sounds.enabled !== false,
              defaultVolume: typeof sounds.defaultVolume === 'number' ? Math.max(0, Math.min(100, sounds.defaultVolume)) : 35,
              allowClickSounds: sounds.allowClickSounds !== false,
              allowHoverSounds: sounds.allowHoverSounds !== false,
              cooldownMs: typeof sounds.cooldownMs === 'number' ? Math.max(0, Math.min(5000, sounds.cooldownMs)) : 180,
            },
            site: {
              name: safeString(siteSettings.siteName, 'ETH', 40),
              supportContact,
              defaultProfileVisibility: ['draft', 'public', 'unlisted'].includes(String(siteSettings.defaultProfileVisibility)) ? siteSettings.defaultProfileVisibility : 'draft',
            },
            integrations: {
              discordEnabled: integrations.discordEnabled !== false,
              presenceEnabled: integrations.presenceEnabled !== false,
              musicEnabled: integrations.musicEnabled !== false,
              mediaEnabled: integrations.mediaEnabled !== false,
            },
            arcade: {
              enabled: arcade.enabled !== false,
              tabLabel: safeString(arcade.tabLabel, 'Arcade', 24),
              pageTitle: safeString(arcade.pageTitle, 'ETH Arcade', 48),
              subtitle: safeString(arcade.subtitle, 'A little risk. Absolutely nothing at stake.', 120),
              games: Object.fromEntries(['mines', 'coinflip', 'dice', 'slots', 'crash', 'market'].map((key) => [key, (arcade.games as Record<string, unknown> | undefined)?.[key] !== false])),
              gameTitles: Object.fromEntries(['mines', 'coinflip', 'dice', 'slots', 'crash', 'market'].map((key) => [key, safeString((arcade.gameTitles as Record<string, unknown> | undefined)?.[key], '', 32)])),
              badges: Array.isArray(arcade.badges) ? arcade.badges.slice(0, 3).map((badge, index) => {
                const item = badge && typeof badge === 'object' ? badge as Record<string, unknown> : {};
                return { id: ['arcade-member', 'high-roller', 'market-maker'][index], name: safeString(item.name, ['Arcade Member', 'High Roller', 'Market Maker'][index], 32), icon: safeString(item.icon, ['🎮', '💎', '📈'][index], 160) };
              }) : [{ id: 'arcade-member', name: 'Arcade Member', icon: '🎮' }, { id: 'high-roller', name: 'High Roller', icon: '💎' }, { id: 'market-maker', name: 'Market Maker', icon: '📈' }],
            },
          },
        })
      },
    },
  },
})