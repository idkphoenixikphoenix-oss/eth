export type DiscordStatus = 'online' | 'idle' | 'dnd' | 'offline' | 'unknown'
export type DiscordActivity = { name: string; type: number; details?: string | null; state?: string | null; url?: string | null; created_at?: number }
export type DiscordIdentity = {
  id: string
  username: string
  globalName: string | null
  discriminator: string | null
  avatarHash: string | null
  avatarUrl: string
  publicFlags: number
  verified: boolean
  presenceStatus: DiscordStatus
  activities: DiscordActivity[]
  presenceUpdatedAt: string | null
}

const SNOWFLAKE = /^[0-9]{17,20}$/
export function isDiscordId(value: string) { return SNOWFLAKE.test(value) }

/** Construct an official CDN URL, preserving animated GIF avatar hashes. */
export function discordAvatarUrl(id: string, hash: string | null, discriminator: string | null = null, size = 256) {
  if (!isDiscordId(id)) throw new Error('Invalid Discord user ID')
  const safeSize = Math.min(4096, Math.max(16, 2 ** Math.round(Math.log2(size))))
  if (hash) {
    const format = hash.startsWith('a_') ? 'gif' : 'png'
    return `https://cdn.discordapp.com/avatars/${id}/${encodeURIComponent(hash)}.${format}?size=${safeSize}`
  }
  // Discord's default-avatar index uses the legacy discriminator where present;
  // modern accounts use the low bits of the snowflake.
  const index = discriminator && discriminator !== '0'
    ? Number(discriminator) % 5
    : Number((BigInt(id) >> 22n) % 6n)
  return `https://cdn.discordapp.com/embed/avatars/${index}.png`
}

export function presenceLabel(status: DiscordStatus) {
  return ({ online: 'Online', idle: 'Idle', dnd: 'Do Not Disturb', offline: 'Offline', unknown: 'Presence unavailable' } as const)[status]
}

export function normalizeDiscordProfile(user: { id: string; username: string; global_name?: string | null; discriminator?: string; avatar?: string | null; public_flags?: number; flags?: number }) {
  if (!isDiscordId(user.id)) throw new Error('Invalid Discord user ID')
  return {
    id: user.id,
    username: user.username,
    globalName: user.global_name ?? null,
    discriminator: user.discriminator && user.discriminator !== '0' ? user.discriminator : null,
    avatarHash: user.avatar ?? null,
    avatarUrl: discordAvatarUrl(user.id, user.avatar ?? null, user.discriminator ?? null),
    publicFlags: Number.isSafeInteger(user.public_flags ?? user.flags) ? Math.max(0, Number(user.public_flags ?? user.flags)) : 0,
  }
}


const DISCORD_PUBLIC_BADGES = [
  { bit: 1 << 0, label: 'Discord Staff' },
  { bit: 1 << 1, label: 'Discord Partner' },
  { bit: 1 << 2, label: 'HypeSquad Events' },
  { bit: 1 << 3, label: 'Bug Hunter' },
  { bit: 1 << 6, label: 'House Bravery' },
  { bit: 1 << 7, label: 'House Brilliance' },
  { bit: 1 << 8, label: 'House Balance' },
  { bit: 1 << 9, label: 'Early Supporter' },
  { bit: 1 << 14, label: 'Bug Hunter Level 2' },
  { bit: 1 << 16, label: 'Verified Bot' },
  { bit: 1 << 17, label: 'Early Verified Bot Developer' },
  { bit: 1 << 18, label: 'Discord Certified Moderator' },
  { bit: 1 << 19, label: 'Bot HTTP Interactions' },
  { bit: 1 << 22, label: 'Active Developer' },
] as const

/** Public Discord profile badges represented by Discord's public_flags bitfield. */
export function discordPublicBadges(flags: number) {
  return DISCORD_PUBLIC_BADGES.filter((badge) => (flags & badge.bit) === badge.bit).map((badge) => badge.label)
}
