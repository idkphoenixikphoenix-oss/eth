import { env } from 'cloudflare:workers'
import { createFileRoute } from '@tanstack/react-router'
import { currentAccount } from '@/lib/server/auth'
import { json, originAllowed } from '@/lib/server/discord-admin'

type Statement = { bind(...values: (string | number | null)[]): Statement & { first<T>(): Promise<T | null>; all<T>(): Promise<{ results?: T[] }>; run(): Promise<unknown> } }
type Database = { prepare(query: string): Statement; batch(statements: Statement[]): Promise<unknown[]> }

function database() {
  const db = (env as unknown as { DB?: Database }).DB
  if (!db) throw new Error('Database is not configured.')
  return db
}

const reserved = new Set(['owner', 'admin', 'api', 'login', 'invite', 'discover', 'members', 'account', 'settings', 'terms', 'privacy', 'assets', 'support', '404', 'img'])

export const Route = createFileRoute('/api/member/usernames')({
  server: { handlers: {
    GET: async ({ request }) => {
      try {
        const account = await currentAccount(request)
        if (!account) return json({ error: 'Sign in to manage username slots.' }, 401)
        const db = database()
        const profile = await db.prepare('SELECT ep.id, ep.username, ep.username_slot_limit FROM profiles p INNER JOIN eth_profiles ep ON ep.id = p.id WHERE p.account_id = ? LIMIT 1').bind(account.id).first<{ id: string; username: string; username_slot_limit: number }>()
        if (!profile) return json({ error: 'No profile is linked to this account.' }, 404)
        const rows = await db.prepare('SELECT id, username, is_public, created_at FROM eth_username_slots WHERE profile_id = ? ORDER BY created_at ASC').bind(profile.id).all<{ id: string; username: string; is_public: number; created_at: number }>()
        return json({ slots: rows.results ?? [], limit: Math.max(1, Math.min(100, profile.username_slot_limit || 3)), primaryUsername: profile.username })
      } catch (error) {
        console.error('Username slots load failed:', error)
        return json({ error: 'Could not load username slots.' }, 500)
      }
    },
    POST: async ({ request }) => {
      try {
        if (!originAllowed(request)) return json({ error: 'Invalid request origin.' }, 403)
        const account = await currentAccount(request)
        if (!account) return json({ error: 'Sign in to manage username slots.' }, 401)
        const body = await request.json() as { action?: string; username?: string; id?: string; isPublic?: boolean }
        const db = database()
        const profile = await db.prepare('SELECT ep.id, ep.username, ep.username_slot_limit FROM profiles p INNER JOIN eth_profiles ep ON ep.id = p.id WHERE p.account_id = ? LIMIT 1').bind(account.id).first<{ id: string; username: string; username_slot_limit: number }>()
        if (!profile) return json({ error: 'No profile is linked to this account.' }, 404)
        if (body.action === 'claim') {
          const username = String(body.username ?? '').trim().replace(/^@/, '').toLowerCase()
          if (!/^[a-z0-9_]{2,20}$/.test(username) || reserved.has(username)) return json({ error: 'Use 2–20 lowercase letters, numbers or underscores. Reserved names cannot be claimed.' }, 400)
          if (username === profile.username.toLowerCase()) return json({ error: 'Your primary username is already attached to your profile.' }, 409)
          const existingProfile = await db.prepare('SELECT id FROM eth_profiles WHERE lower(username) = ? LIMIT 1').bind(username).first<{ id: string }>()
          if (existingProfile) return json({ error: 'That username is already a primary profile username.' }, 409)
          const count = await db.prepare('SELECT COUNT(*) AS total FROM eth_username_slots WHERE profile_id = ?').bind(profile.id).first<{ total: number }>()
          const limit = Math.max(1, Math.min(100, profile.username_slot_limit || 3))
          if ((count?.total ?? 0) >= limit) return json({ error: `You have reached your ${limit}-username slot limit.` }, 403)
          const id = crypto.randomUUID()
          try {
            await db.prepare('INSERT INTO eth_username_slots (id, profile_id, username, username_lower, is_public) VALUES (?, ?, ?, ?, 0)').bind(id, profile.id, username, username).run()
          } catch {
            return json({ error: 'That username is already claimed.' }, 409)
          }
          return json({ ok: true, id, username, isPublic: false })
        }
        if (body.action === 'visibility') {
          if (typeof body.isPublic !== 'boolean' || typeof body.id !== 'string') return json({ error: 'Invalid visibility update.' }, 400)
          const result = await db.prepare('UPDATE eth_username_slots SET is_public = ? WHERE id = ? AND profile_id = ?').bind(body.isPublic ? 1 : 0, body.id, profile.id).run()
          return json({ ok: true, updated: true, result })
        }
        if (body.action === 'release') {
          if (typeof body.id !== 'string') return json({ error: 'Choose a username slot to release.' }, 400)
          await db.prepare('DELETE FROM eth_username_slots WHERE id = ? AND profile_id = ?').bind(body.id, profile.id).run()
          return json({ ok: true })
        }
        return json({ error: 'Unknown username slot action.' }, 400)
      } catch (error) {
        console.error('Username slot update failed:', error)
        return json({ error: 'Could not update username slots.' }, 500)
      }
    },
  } },
})
