import { isDiscordId, normalizeDiscordProfile } from '@/lib/discord-identity'

const env = (key: string) => process.env[key]

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

function decodeBase64Url(value: string) {
  return Uint8Array.from(
    atob(value.replace(/-/g, '+').replace(/_/g, '/')),
    (character) => character.charCodeAt(0),
  )
}

export async function verifyOwner(request: Request) {
  const secret = env('NETLIFY_IDENTITY_JWT_SECRET')
  const ownerEmails = (env('ETH_OWNER_EMAILS') ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
  const token =
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ??
    request.headers.get('cookie')?.match(/(?:^|;\s*)nf_jwt=([^;]+)/)?.[1]

  if (!secret || ownerEmails.length === 0 || !token) return null

  try {
    const [header, payload, signature, extra] = token.split('.')
    if (!header || !payload || !signature || extra) return null
    const metadata = JSON.parse(new TextDecoder().decode(decodeBase64Url(header))) as {
      alg?: string
      typ?: string
    }
    if (metadata.alg !== 'HS256') return null

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    )
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      decodeBase64Url(signature),
      new TextEncoder().encode(`${header}.${payload}`),
    )
    if (!valid) return null

    const claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(payload))) as {
      exp?: number
      email?: string
      sub?: string
      iss?: string
    }
    if (
      !claims.exp ||
      claims.exp <= Date.now() / 1000 ||
      !claims.email ||
      !ownerEmails.includes(claims.email.toLowerCase())
    ) return null

    return claims.email.toLowerCase()
  } catch {
    return null
  }
}

export function originAllowed(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).origin === new URL(request.url).origin
  } catch {
    return false
  }
}

export function discordRequest(path: string) {
  const token = env('DISCORD_BOT_TOKEN')
  if (!token) throw new Error('Discord bot integration is not configured')
  return fetch(`https://discord.com/api/v10${path}`, {
    headers: {
      authorization: `Bot ${token}`,
      'user-agent': 'ETH-Discord-Integration/1.0',
    },
  })
}

export async function getDiscordUser(id: string) {
  if (!isDiscordId(id)) throw new Error('Enter a valid Discord user ID')
  const response = await discordRequest(`/users/${id}`)
  if (!response.ok) {
    throw new Error(response.status === 404 ? 'Discord user was not found' : `Discord API returned ${response.status}`)
  }
  return normalizeDiscordProfile(await response.json() as {
    id: string
    username: string
    global_name?: string | null
    discriminator?: string
    avatar?: string | null
  })
}
