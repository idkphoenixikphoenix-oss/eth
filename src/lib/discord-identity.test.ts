import { describe, expect, it } from 'vitest'
import { discordAvatarUrl, isDiscordId, normalizeDiscordProfile, presenceLabel } from './discord-identity'

describe('Discord identity helpers', () => {
  const uid = '123456789012345678'
  it('accepts snowflakes and rejects arbitrary IDs', () => {
    expect(isDiscordId(uid)).toBe(true)
    expect(isDiscordId('123')).toBe(false)
  })
  it('uses the Discord avatar CDN and GIF for animated hashes', () => {
    expect(discordAvatarUrl(uid, 'a_hash')).toBe(`https://cdn.discordapp.com/avatars/${uid}/a_hash.gif?size=256`)
  })
  it('uses Discord default avatar URL when a custom image is absent', () => {
    expect(discordAvatarUrl(uid, null)).toMatch(/^https:\/\/cdn\.discordapp\.com\/embed\/avatars\/[0-5]\.png$/)
  })
  it('keeps global display name distinct from username', () => {
    const profile = normalizeDiscordProfile({ id: uid, username: 'rawdev', global_name: 'Raw', discriminator: '0' })
    expect(profile.username).toBe('rawdev')
    expect(profile.globalName).toBe('Raw')
    expect(profile.discriminator).toBeNull()
  })
  it('labels unknown presence honestly', () => expect(presenceLabel('unknown')).toBe('Presence unavailable'))
})
