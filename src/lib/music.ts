export type SiteMusic = { enabled: boolean; src: string | null; volume: number; autoplay: boolean }
export type ProfileMusic = { enabled: boolean; src: string | null; volume?: number }

/** Profile audio has priority; global audio never mutates profile settings. */
export function resolveMusicSource(global: SiteMusic, profile?: ProfileMusic | null) {
  if (profile?.enabled && profile.src) return { src: profile.src, volume: Math.max(0, Math.min(1, profile.volume ?? global.volume / 100)), priority: 'profile' as const }
  if (global.enabled && global.src) return { src: global.src, volume: Math.max(0, Math.min(1, global.volume / 100)), priority: 'global' as const }
  return { src: null, volume: 0, priority: 'none' as const }
}
