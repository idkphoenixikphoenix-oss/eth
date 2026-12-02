import { env } from 'cloudflare:workers'
import { createFileRoute } from '@tanstack/react-router'
import { currentAccount } from '@/lib/server/auth'
import { json } from '@/lib/server/discord-admin'

type Statement = {
  bind(...values: (string | number | null)[]): Statement
  all<T>(): Promise<{ results: T[] }>
}
type Database = { prepare(query: string): Statement }

function database() {
  const db = (env as unknown as { DB?: Database }).DB
  if (!db) throw new Error('Database is not configured.')
  return db
}

export const Route = createFileRoute('/api/community/feed')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const account = await currentAccount(request)
          if (!account) return json({ error: 'Sign in to view your feed.' }, 401)
          const result = await database().prepare(`
            SELECT p.id, p.username, p.display_name AS displayName,
                   p.title, p.bio, p.avatar_url AS avatarUrl, p.accent,
                   p.updated_at AS updatedAt, f.created_at AS followedAt,
                   (SELECT COUNT(*) FROM eth_projects ep WHERE ep.profile_id = p.id) AS projectCount
            FROM eth_profile_follows f
            INNER JOIN eth_profiles p ON p.id = f.profile_id
            WHERE f.follower_id = ? AND p.account_state = 'active'
              AND p.visibility IN ('public', 'unlisted')
            ORDER BY p.updated_at DESC, f.created_at DESC
            LIMIT 50
          `).bind(account.id).all<{
            id: string; username: string; displayName: string; title: string | null;
            bio: string; avatarUrl: string | null; accent: string;
            updatedAt: number | string; followedAt: string; projectCount: number;
          }>()
          return json({ feed: result.results ?? [] })
        } catch (error) {
          console.error('Community feed load failed:', error)
          return json({ error: 'Could not load your feed.' }, 500)
        }
      },
    },
  },
})
