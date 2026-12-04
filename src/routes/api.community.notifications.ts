import { env } from 'cloudflare:workers'
import { createFileRoute } from '@tanstack/react-router'
import { currentAccount } from '@/lib/server/auth'
import { json, originAllowed } from '@/lib/server/discord-admin'

type Statement = {
  bind(...values: (string | number | null)[]): Statement
  all<T>(): Promise<{ results: T[] }>
  first<T>(): Promise<T | null>
  run(): Promise<unknown>
}
type Database = { prepare(query: string): Statement }

function database() {
  const db = (env as unknown as { DB?: Database }).DB
  if (!db) throw new Error('Database is not configured.')
  return db
}

export const Route = createFileRoute('/api/community/notifications')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const account = await currentAccount(request)
          if (!account) return json({ error: 'Sign in to view notifications.' }, 401)
          const db = database()
          const prefRow = await db.prepare('SELECT preferences FROM eth_user_preferences WHERE account_id = ?').bind(account.id).first<{ preferences: string }>()
          let notificationPrefs: Record<string, boolean> = {}
          try { notificationPrefs = JSON.parse(prefRow?.preferences ?? '{}').notifications ?? {} } catch { notificationPrefs = {} }
          const [result, unread] = await Promise.all([
            db.prepare(`
              SELECT n.id, n.type, n.read_at AS readAt, n.created_at AS createdAt,
                     a.username AS actorUsername, a.display_name AS actorName,
                     p.username AS profileUsername
              FROM eth_notifications n
              LEFT JOIN accounts a ON a.id = n.actor_id
              LEFT JOIN eth_profiles p ON p.id = n.profile_id
              WHERE n.recipient_id = ?
              ORDER BY n.created_at DESC
              LIMIT 50
            `).bind(account.id).all<{
              id: string; type: string; readAt: string | null; createdAt: string;
              actorUsername: string | null; actorName: string | null; profileUsername: string | null;
            }>(),
            db.prepare('SELECT COUNT(*) AS total FROM eth_notifications WHERE recipient_id = ? AND read_at IS NULL')
              .bind(account.id).first<{ total: number }>(),
          ])
          const category: Record<string, string> = { new_follower: 'follows', profile_updated: 'product', new_project: 'product', new_comment: 'comments', mention: 'mentions', reaction: 'reactions', message: 'messages', community: 'community', story_reply: 'stories' }
          const notifications = (result.results ?? []).filter(item => notificationPrefs[category[item.type] ?? 'product'] !== false)
          const unreadCount = notifications.filter(item => !item.readAt).length
          return json({ notifications, unreadCount })
        } catch (error) {
          console.error('Notifications load failed:', error)
          return json({ error: 'Could not load notifications.' }, 500)
        }
      },

      POST: async ({ request }) => {
        try {
          if (!originAllowed(request)) return json({ error: 'Invalid request origin.' }, 403)
          const account = await currentAccount(request)
          if (!account) return json({ error: 'Sign in to update notifications.' }, 401)
          let body: { action?: unknown }
          try { body = await request.json() as { action?: unknown } } catch { body = {} }
          if (body.action !== 'read_all') return json({ error: 'Unknown notification action.' }, 400)
          await database().prepare(
            "UPDATE eth_notifications SET read_at = datetime('now') WHERE recipient_id = ? AND read_at IS NULL",
          ).bind(account.id).run()
          return json({ ok: true, unreadCount: 0 })
        } catch (error) {
          console.error('Notifications update failed:', error)
          return json({ error: 'Could not update notifications.' }, 500)
        }
      },
    },
  },
})
