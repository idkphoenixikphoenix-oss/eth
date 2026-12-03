import { env } from 'cloudflare:workers'
import { createFileRoute } from '@tanstack/react-router'
import { allowRateLimitedAction, currentAccount } from '@/lib/server/auth'
import { json, originAllowed } from '@/lib/server/discord-admin'

type Statement = {
  bind(...values: (string | number | null)[]): Statement
  first<T>(): Promise<T | null>
  run(): Promise<unknown>
}

type Database = { prepare(query: string): Statement }

function database() {
  const db = (env as unknown as { DB?: Database }).DB
  if (!db) throw new Error('Database is not configured.')
  return db
}

async function profile(username: string) {
  return database().prepare(
    `SELECT p.id, p.username, p.customization,
       (SELECT a.id FROM accounts a WHERE lower(a.username) = lower(p.username) LIMIT 1) AS owner_id
     FROM eth_profiles p
     WHERE lower(p.username) = lower(?) AND p.account_state = 'active'
       AND p.visibility IN ('public', 'unlisted')
     LIMIT 1`,
  ).bind(username).first<{ id: string; username: string; owner_id: string | null; customization: string | null }>()
}

export const Route = createFileRoute('/api/community/follow')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const username = url.searchParams.get('username')?.trim()
          if (!username || username.length > 32) return json({ error: 'Invalid username.' }, 400)

          const target = await profile(username)
          if (!target) return json({ error: 'Profile not found.' }, 404)

          const [count, account] = await Promise.all([
            database().prepare(
              'SELECT COUNT(*) AS total FROM eth_profile_follows WHERE profile_id = ?',
            ).bind(target.id).first<{ total: number }>(),
            currentAccount(request),
          ])

          let following = false
          if (account) {
            const row = await database().prepare(
              'SELECT 1 AS found FROM eth_profile_follows WHERE follower_id = ? AND profile_id = ?',
            ).bind(account.id, target.id).first<{ found: number }>()
            following = !!row
          }

          let fakeFollowers: number | null = null
          try {
            const settings = typeof target.customization === 'string' ? JSON.parse(target.customization) as { fakeStats?: { followers?: number } } : {}
            const value = settings.fakeStats?.followers
            if (value !== undefined && value !== null) fakeFollowers = Math.max(0, Math.min(1_000_000_000, Math.floor(Number(value) || 0)))
          } catch { fakeFollowers = null }
          return json({ followers: fakeFollowers ?? (count?.total ?? 0), following, authenticated: !!account })
        } catch (error) {
          console.error('Follow status failed:', error)
          return json({ error: 'Could not load follow status.' }, 500)
        }
      },

      POST: async ({ request }) => {
        try {
          if (!originAllowed(request)) return json({ error: 'Invalid request origin.' }, 403)
          const account = await currentAccount(request)
          if (!account) return json({ error: 'Sign in to follow members.' }, 401)

          let body: { username?: unknown; action?: unknown }
          try {
            body = await request.json() as typeof body
          } catch {
            return json({ error: 'Invalid request body.' }, 400)
          }

          const username = typeof body.username === 'string' ? body.username.trim() : ''
          const action = body.action
          if (!username || username.length > 32 || !['follow', 'unfollow'].includes(String(action))) {
            return json({ error: 'Invalid follow request.' }, 400)
          }

          if (!(await allowRateLimitedAction('profile-follow', account.id, 60, 60 * 60 * 1000))) {
            return json({ error: 'You are doing that too quickly. Try again later.' }, 429)
          }

          const target = await profile(username)
          if (!target) return json({ error: 'Profile not found.' }, 404)
          if (target.owner_id === account.id) return json({ error: 'You cannot follow your own profile.' }, 400)

          const db = database()
          if (action === 'follow') {
            const inserted = await db.prepare(
              'INSERT OR IGNORE INTO eth_profile_follows (follower_id, profile_id) VALUES (?, ?) RETURNING follower_id',
            ).bind(account.id, target.id).first<{ follower_id: string }>()

            if (inserted && target.owner_id) {
              await db.prepare(
                'INSERT INTO eth_notifications (id, recipient_id, actor_id, type, profile_id) VALUES (?, ?, ?, ?, ?)',
              ).bind(crypto.randomUUID(), target.owner_id, account.id, 'new_follower', target.id).run()
            }
          } else {
            await db.prepare(
              'DELETE FROM eth_profile_follows WHERE follower_id = ? AND profile_id = ?',
            ).bind(account.id, target.id).run()
          }

          const count = await db.prepare(
            'SELECT COUNT(*) AS total FROM eth_profile_follows WHERE profile_id = ?',
          ).bind(target.id).first<{ total: number }>()

          let fakeFollowers: number | null = null
          try {
            const current = await db.prepare('SELECT customization FROM eth_profiles WHERE id = ?').bind(target.id).first<{ customization: string | null }>()
            const settings = current?.customization ? JSON.parse(current.customization) as { fakeStats?: { followers?: number } } : {}
            const value = settings.fakeStats?.followers
            if (value !== undefined && value !== null) fakeFollowers = Math.max(0, Math.min(1_000_000_000, Math.floor(Number(value) || 0)))
          } catch { fakeFollowers = 0 }
          return json({ ok: true, following: action === 'follow', followers: fakeFollowers ?? (count?.total ?? 0) })
        } catch (error) {
          console.error('Follow update failed:', error)
          return json({ error: 'Could not update follow.' }, 500)
        }
      },
    },
  },
})
