import { describe, expect, it } from 'vitest'
import { resolveMusicSource } from './music'

describe('music priority', () => {
  const global = { enabled: true, src: '/global.mp3', volume: 35, autoplay: false }
  it('uses profile audio over global audio', () => expect(resolveMusicSource(global, { enabled: true, src: '/profile.mp3', volume: 0.6 })).toEqual({ src: '/profile.mp3', volume: 0.6, priority: 'profile' }))
  it('returns to global audio when profile has no enabled track', () => expect(resolveMusicSource(global, { enabled: false, src: '/profile.mp3' }).src).toBe('/global.mp3'))
  it('plays nothing when both sources are disabled', () => expect(resolveMusicSource({ ...global, enabled: false }).priority).toBe('none'))
})
