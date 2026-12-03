import { createFileRoute } from '@tanstack/react-router'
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
        return json({ totalGranted: Number(row?.total ?? 0) })
      },
    },
  },
})
