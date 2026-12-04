import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { and, count, desc, eq } from 'drizzle-orm'
import { db } from '../../db'
import { accounts, commentReports, platformSettings, profileComments, profileReactions, profileViews } from '../../db/schema'
import { allowRateLimitedAction, currentAccount } from '@/lib/server/auth'
import { json, originAllowed } from '@/lib/server/discord-admin'
import { getPublicProfile } from '@/lib/server/member-data'

function randomVisitorToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function visitorCookie(request: Request) {
  const value = request.headers.get('cookie')?.match(/(?:^|;\s*)eth_visitor=([A-Za-z0-9_-]{32,100})(?:;|$)/)?.[1]
  return value ?? randomVisitorToken()
}

async function platformSetting(key: string) {
  const [row] = await db.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, key)).limit(1)
  return row?.value ?? {}
}

export const Route = createFileRoute('/api/profiles/$username')({
  server: { handlers: {
    GET: async ({ params, request }) => {
      const member = await getPublicProfile(params.username)
      if (!member) return json({ error: 'Profile not found' }, 404)
      const url = new URL(request.url)

      if (url.searchParams.get('highlights') === '1') {
        const raw = (env as unknown as { DB?: { prepare(query: string): { bind(...values: unknown[]): { first<T>(): Promise<T | null>; all<T>(): Promise<{ results?: T[] }> } } } }).DB
        if (!raw) return json({ highlights: [] })
        const owner = await raw.prepare('SELECT account_id AS accountId FROM profiles WHERE id = ? LIMIT 1').bind(member.id).first<{accountId:string}>()
        if (!owner) return json({ highlights: [] })
        const rows = await raw.prepare('SELECT h.id,h.title,i.id AS itemId,i.media_asset_id AS mediaAssetId,i.caption,i.original_created_at AS createdAt FROM eth_story_highlights h JOIN eth_story_highlight_items i ON i.highlight_id=h.id WHERE h.account_id=? ORDER BY h.created_at DESC,i.sort_order').bind(owner.accountId).all<Record<string,unknown>>()
        const highlights = new Map<string,{id:string;title:string;items:Array<Record<string,unknown>>}>()
        for (const row of rows.results ?? []) {
          const id=String(row.id)
          if (!highlights.has(id)) highlights.set(id,{id,title:String(row.title),items:[]})
          highlights.get(id)!.items.push({id:row.itemId,mediaAssetId:row.mediaAssetId,caption:row.caption,createdAt:row.createdAt})
        }
        return json({ highlights: [...highlights.values()] })
      }

      if (url.searchParams.get('comments') === '1') {
        const settings = await platformSetting('comments')
        if (settings.enabled !== true) return json({ enabled: false, comments: [] })
        const rows = await db.select({
          id: profileComments.id,
          body: profileComments.body,
          createdAt: profileComments.createdAt,
          authorName: accounts.displayName,
          authorUsername: accounts.username,
          parentId: profileComments.parentId,
        }).from(profileComments)
          .innerJoin(accounts, eq(profileComments.authorId, accounts.id))
          .where(and(eq(profileComments.profileId, member.id), eq(profileComments.status, 'approved')))
          .orderBy(desc(profileComments.createdAt)).limit(50)
        const displayComments = (member.customization?.fakeComments ?? []).map((body, index) => ({
          id: `display-${index}`,
          body,
          createdAt: new Date().toISOString(),
          authorName: member.displayName,
          authorUsername: member.username,
          parentId: null,
          displayOnly: true,
        }))
        return json({ enabled: true, comments: [...displayComments, ...rows].slice(0, 50) })
      }

      if (url.searchParams.get('reactions') === '1') {
        const settings = await platformSetting('reactions')
        const account = await currentAccount(request)
        const [mine] = account ? await db.select({ kind: profileReactions.kind }).from(profileReactions)
          .where(and(eq(profileReactions.profileId, member.id), eq(profileReactions.memberId, account.id))).limit(1) : []
        return json({ enabled: settings.enabled !== false, allowedKinds: typeof settings.allowedKinds === 'string' ? settings.allowedKinds.split(',').map((item) => item.trim()).filter(Boolean) : ['like', 'dislike'], stats: member.stats, mine: mine?.kind ?? null })
      }

      // Count one view per random browser token per UTC day. Skip crawlers and prefetches.
      const userAgent = request.headers.get('user-agent') ?? ''
      const purpose = `${request.headers.get('purpose') ?? ''} ${request.headers.get('sec-purpose') ?? ''}`
      const isBot = /bot|crawler|spider|slurp|preview|facebookexternalhit|whatsapp|telegram/i.test(userAgent)
      let setCookie: string | undefined
      if (!isBot && !/prefetch|prerender/i.test(purpose)) {
        const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)eth_visitor=([A-Za-z0-9_-]{32,100})(?:;|$)/)?.[1]
        const token = visitorCookie(request)
        const account = await currentAccount(request)
        if ((!account || account.role !== 'owner') && member.customization?.showProfileViews !== false) {
          const inserted = await db.insert(profileViews).values({ profileId: member.id, visitorHash: await digest(token), visitDate: new Date().toISOString().slice(0, 10) }).onConflictDoNothing().returning({ profileId: profileViews.profileId })
          if (inserted.length) member.stats.views += 1
        }
        if (!cookie) setCookie = `eth_visitor=${token}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`
      }
      return new Response(JSON.stringify({ member }), {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
          ...(setCookie ? { 'set-cookie': setCookie } : {}),
        },
      })
    },

    POST: async ({ params, request }) => {
      if (!originAllowed(request)) return json({ error: 'Origin rejected.' }, 403)
      const account = await currentAccount(request)
      if (!account) return json({ error: 'Sign in to use this feature.' }, 401)
      const member = await getPublicProfile(params.username)
      if (!member) return json({ error: 'Profile not found.' }, 404)
      let body: Record<string, unknown>
      try { body = await request.json() as Record<string, unknown> } catch { return json({ error: 'Invalid request.' }, 400) }

      if (body.action === 'reaction') {
        if (!(await allowRateLimitedAction('reaction', `${account.id}:${member.id}`, 30, 60 * 1000))) return json({ error: 'You are reacting too quickly. Try again in a minute.' }, 429)
        const settings = await platformSetting('reactions')
        if (settings.enabled === false) return json({ error: 'Reactions are disabled.' }, 403)
        const allowed = typeof settings.allowedKinds === 'string' ? settings.allowedKinds.split(',').map((item) => item.trim()).filter(Boolean) : ['like', 'dislike']
        const kind = body.kind === null ? null : String(body.kind ?? '')
        if (kind !== null && (!['like', 'dislike'].includes(kind) || !allowed.includes(kind))) return json({ error: 'That reaction is unavailable.' }, 400)
        if (kind === null) {
          await db.delete(profileReactions).where(and(eq(profileReactions.profileId, member.id), eq(profileReactions.memberId, account.id)))
        } else {
          await db.insert(profileReactions).values({ profileId: member.id, memberId: account.id, kind })
            .onConflictDoUpdate({ target: [profileReactions.profileId, profileReactions.memberId], set: { kind, createdAt: new Date() } })
        }
        const totals = await db.select({ kind: profileReactions.kind, total: count() }).from(profileReactions)
          .where(eq(profileReactions.profileId, member.id)).groupBy(profileReactions.kind)
        return json({ ok: true, stats: { ...member.stats, likes: totals.find((item) => item.kind === 'like')?.total ?? 0, dislikes: totals.find((item) => item.kind === 'dislike')?.total ?? 0 }, mine: kind })
      }

      if (body.action === 'comment') {
        const settings = await platformSetting('comments')
        if (settings.enabled !== true) return json({ error: 'Comments are disabled.' }, 403)
        const maxLength = typeof settings.maxLength === 'number' ? Math.max(20, Math.min(2000, Math.floor(settings.maxLength))) : 500
        const text = typeof body.body === 'string' ? body.body.trim() : ''
        if (!text || text.length > maxLength) return json({ error: `Comments must be between 1 and ${maxLength} characters.` }, 400)
        if (!(await allowRateLimitedAction('comment-global', account.id, 20, 60 * 60 * 1000))) return json({ error: 'You can post up to twenty comments per hour.' }, 429)
        if (!(await allowRateLimitedAction('comment', `${account.id}:${member.id}`, 5, 60 * 60 * 1000))) return json({ error: 'You can post up to five comments per hour on this profile.' }, 429)
        const parentId = typeof body.parentId === 'string' ? body.parentId : null
        if (parentId) {
          const [parent] = await db.select({ id: profileComments.id, parentId: profileComments.parentId }).from(profileComments)
            .where(and(eq(profileComments.id, parentId), eq(profileComments.profileId, member.id), eq(profileComments.status, 'approved'))).limit(1)
          if (!parent || parent.parentId) return json({ error: 'Replies must be attached to an existing top-level comment.' }, 404)
        }
        const id = crypto.randomUUID()
        const now = new Date()
        const status = settings.requireApproval === false ? 'approved' : 'pending'
        await db.insert(profileComments).values({ id, profileId: member.id, authorId: account.id, parentId, body: text, status, createdAt: now, updatedAt: now })
        return json({ ok: true, status, message: status === 'approved' ? 'Comment posted.' : 'Comment submitted for review.' }, 201)
      }

      if (body.action === 'report') {
        if (!(await allowRateLimitedAction('comment-report', account.id, 10, 24 * 60 * 60 * 1000))) return json({ error: 'You have reached the daily report limit.' }, 429)
        const commentId = String(body.commentId ?? '')
        const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : 'Reported by a member'
        const [comment] = await db.select({ id: profileComments.id }).from(profileComments)
          .where(and(eq(profileComments.id, commentId), eq(profileComments.profileId, member.id))).limit(1)
        if (!comment) return json({ error: 'Comment not found.' }, 404)
        try {
          await db.insert(commentReports).values({ id: crypto.randomUUID(), commentId, reporterId: account.id, reason, createdAt: new Date() })
        } catch {
          return json({ error: 'You have already reported this comment.' }, 409)
        }
        return json({ ok: true })
      }
      return json({ error: 'Unknown action.' }, 400)
    },
  } },
})
