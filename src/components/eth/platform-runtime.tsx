import { useEffect } from 'react'

type RuntimeSettings = {
  appearance?: { accent?: string; surface?: string; density?: string; grain?: boolean; vignette?: boolean }
  effects?: { defaultEffect?: string; allowProfileEffects?: boolean; transitions?: boolean }
  cursor?: { defaultCursor?: string; allowCustomCursor?: boolean; allowTrails?: boolean }
  sounds?: { enabled?: boolean; defaultVolume?: number; allowClickSounds?: boolean; allowHoverSounds?: boolean; cooldownMs?: number }
  integrations?: { discordEnabled?: boolean; presenceEnabled?: boolean; musicEnabled?: boolean; mediaEnabled?: boolean }
  site?: { name?: string; supportContact?: string }
}

export function PlatformRuntime() {
  useEffect(() => {
    let active = true
    fetch('/api/members?settings=1', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Platform settings unavailable')
        return await response.json() as { settings?: RuntimeSettings }
      })
      .then(({ settings }) => {
        if (!active || !settings) return
        const root = document.documentElement
        const appearance = settings.appearance ?? {}
        if (typeof appearance.accent === 'string' && /^#[0-9a-f]{6}$/i.test(appearance.accent)) {
          root.style.setProperty('--eth-accent', appearance.accent)
          root.style.setProperty('--primary', appearance.accent)
          root.style.setProperty('--ring', appearance.accent)
        }
        const surfaces: Record<string, [string, string, string]> = {
          'near-black': ['#000000', '#030303', '#070707'],
          'soft-black': ['#080809', '#0b0b0d', '#111114'],
          midnight: ['#070b14', '#0b1020', '#111a2d'],
        }
        const surface = surfaces[String(appearance.surface ?? 'near-black')]
        if (surface) {
          root.style.setProperty('--background', surface[0])
          root.style.setProperty('--eth-bg-2', surface[1])
          root.style.setProperty('--eth-raised', surface[2])
        }
        root.dataset.ethDensity = appearance.density === 'compact' ? 'compact' : 'comfortable'
        root.classList.toggle('eth-no-grain', appearance.grain === false)
        root.classList.toggle('eth-no-vignette', appearance.vignette === false)

        const effects = settings.effects ?? {}
        root.dataset.ethDefaultEffect = ['none', 'glow', 'scanlines', 'grain'].includes(String(effects.defaultEffect)) ? String(effects.defaultEffect) : 'none'
        root.dataset.ethTransitions = effects.transitions === false ? 'false' : 'true'
        root.dataset.ethProfileEffects = effects.allowProfileEffects === false ? 'false' : 'true'

        const cursor = settings.cursor ?? {}
        root.dataset.ethDefaultCursor = ['default', 'crosshair', 'glow'].includes(String(cursor.defaultCursor)) ? String(cursor.defaultCursor) : 'default'
        root.dataset.ethCustomCursor = cursor.allowCustomCursor === false ? 'false' : 'true'
        root.dataset.ethCursorTrails = cursor.allowTrails === false ? 'false' : 'true'

        const site = settings.site ?? {}
        root.dataset.ethSiteName = typeof site.name === 'string' ? site.name : 'ETH'
        root.dataset.ethSupportContact = typeof site.supportContact === 'string' ? site.supportContact : ''
        const applySiteName = () => {
          const title = document.title
          if (title === 'ETH') document.title = root.dataset.ethSiteName || 'ETH'
          else if (title.endsWith(' · ETH')) document.title = `${title.slice(0, -6)} · ${root.dataset.ethSiteName || 'ETH'}`
          const socialTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]')
          if (socialTitle?.content === 'ETH') socialTitle.content = root.dataset.ethSiteName || 'ETH'
        }
        applySiteName()
        const titleElement = document.querySelector('title')
        if (titleElement && typeof MutationObserver !== 'undefined') {
          const observer = new MutationObserver(applySiteName)
          observer.observe(titleElement, { childList: true, characterData: true, subtree: true })
          window.addEventListener('pagehide', () => observer.disconnect(), { once: true })
        }

        const integrations = settings.integrations ?? {}
        root.dataset.ethDiscord = integrations.discordEnabled === false ? 'false' : 'true'
        root.dataset.ethPresence = integrations.presenceEnabled === false ? 'false' : 'true'
        root.dataset.ethMusic = integrations.musicEnabled === false ? 'false' : 'true'
        root.dataset.ethMedia = integrations.mediaEnabled === false ? 'false' : 'true'

        const sounds = settings.sounds ?? {}
        root.dataset.ethSounds = sounds.enabled === false ? 'false' : 'true'
        root.dataset.ethSoundVolume = String(Math.max(0, Math.min(100, Number(sounds.defaultVolume ?? 35))) / 100)
        root.dataset.ethClickSounds = sounds.allowClickSounds === false ? 'false' : 'true'
        root.dataset.ethHoverSounds = sounds.allowHoverSounds === false ? 'false' : 'true'
        root.dataset.ethSoundCooldown = String(Math.max(0, Math.min(5000, Number(sounds.cooldownMs ?? 180))))
        window.dispatchEvent(new CustomEvent('eth:platform-settings'))
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [])
  return null
}
