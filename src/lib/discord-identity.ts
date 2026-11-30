export type DiscordStatus = 'online' | 'idle' | 'dnd' | 'offline' | 'unknown'
export type DiscordActivity = { name: string; type: number; details?: string | null; state?: string | null; url?: string | null; created_at?: number }
export type DiscordIdentity = {
  id: string
  username: string
  globalName: string | null
  discriminator: string | null
  avatarHash: string | null
  avatarUrl: string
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

export function normalizeDiscordProfile(user: { id: string; username: string; global_name?: string | null; discriminator?: string; avatar?: string | null }) {
  if (!isDiscordId(user.id)) throw new Error('Invalid Discord user ID')
  return {
    id: user.id,
    username: user.username,
    globalName: user.global_name ?? null,
    discriminator: user.discriminator && user.discriminator !== '0' ? user.discriminator : null,
    avatarHash: user.avatar ?? null,
    avatarUrl: discordAvatarUrl(user.id, user.avatar ?? null, user.discriminator ?? null),
  }
}
