import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { eq, sql } from 'drizzle-orm'
import { db } from '../../db'
import { arcadeGrants } from '../../db/schema'
import { currentAccount } from '@/lib/server/auth'
import { json } from '@/lib/server/discord-admin'

export const Route = createFileRoute('/api/arcade-wallet')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const account = await currentAccount(request)
        if (!account) return json({ error: 'Sign in to access your saved Arcade wallet.' }, 401)
        const [row] = await db.select({ total: sql<number>`coalesce(sum(${arcadeGrants.amount}), 0)` })
          .from(arcadeGrants).where(eq(arcadeGrants.accountId, account.id))
        const raw = (env as unknown as { DB?: { prepare(query: string): { bind(...values: unknown[]): { first<T>(): Promise<T | null> } } } }).DB
        const rewards = raw ? await raw.prepare('SELECT COALESCE(SUM(amount),0) AS total FROM eth_arcade_daily_claims WHERE account_id = ?').bind(account.id).first<{ total: number }>() : null
        return json({ totalGranted: Number(row?.total ?? 0), totalRewards: Number(rewards?.total ?? 0) })
      },
    },
  },
})
