import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { isPrimaryOwnerEmail, json, originAllowed, verifyOwner } from '@/lib/server/discord-admin'

type Statement = {
  bind(...values: unknown[]): Statement
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>
  run(): Promise<{ meta?: { changes?: number } }>
}

const database = () =>
  (env as unknown as { DB: { prepare(query: string): Statement } }).DB

function token() {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)

  return `ETH-${btoa(binary)
    .replaceAll('+', '')
    .replaceAll('/', '')
    .replaceAll('=', '')
    .slice(0, 16)
    .toUpperCase()}`
}

async function hash(value: string) {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  )

  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export const Route = createFileRoute('/api/invitations')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const actor = await verifyOwner(request)
        if (!actor || !isPrimaryOwnerEmail(actor)) return json({ error: 'Only a primary owner can manage this section.' }, 403)

        const result = await database()
          .prepare(`
            SELECT
              i.id,
              i.recipient_email,
              i.expires_at,
              i.max_uses,
              i.uses,
              i.revoked_at,
              i.created_at,
              a.email AS creator_email
            FROM invitations i
            LEFT JOIN accounts a ON a.id = i.created_by
            ORDER BY i.created_at DESC
            LIMIT 200
          `)
          .all()

        return json({ invitations: result.results ?? [] })
      },

      POST: async ({ request }) => {
        if (!originAllowed(request)) {
          return json({ error: 'Origin rejected' }, 403)
        }

        const actor = await verifyOwner(request)
        if (!actor || !isPrimaryOwnerEmail(actor)) return json({ error: 'Only a primary owner can manage this section.' }, 403)

        let body: Record<string, unknown>
        try {
          body = await request.json() as Record<string, unknown>
        } catch {
          return json({ error: 'Invalid request' }, 400)
        }

        const count = Math.max(
          1,
          Math.min(20, Math.floor(Number(body.count) || 1)),
        )
        const maxUses = Math.max(
          1,
          Math.min(100, Math.floor(Number(body.maxUses) || 1)),
        )
        const days =
          body.days === '' || body.days == null
            ? null
            : Math.max(1, Math.min(365, Math.floor(Number(body.days) || 1)))

        const email = String(body.email ?? '').trim().toLowerCase() || null

        if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
          return json({ error: 'Invalid recipient email.' }, 400)
        }

        const creator = await database()
          .prepare('SELECT a.id FROM accounts a INNER JOIN users u ON u.id = a.id WHERE lower(a.email) = lower(?)')
          .bind(actor)
          .first<{ id: string }>()
        // Cloudflare Access owners do not need a password-auth account just to
        // issue invites. The schema allows created_by to remain NULL.
        const creatorId = creator?.id ?? null

        const codes: string[] = []

        for (let i = 0; i < count; i++) {
          const code = token()
          const expires = days
            ? new Date(Date.now() + days * 86400000).toISOString()
            : null

          await database()
            .prepare(`
              INSERT INTO invitations (
                id,
                token_hash,
                created_by,
                recipient_email,
                expires_at,
                max_uses
              )
              VALUES (?, ?, ?, ?, ?, ?)
            `)
            .bind(
              crypto.randomUUID(),
              await hash(code),
              creatorId,
              email,
              expires,
              maxUses,
            )
            .run()

          codes.push(code)
        }

        await database().prepare('INSERT INTO eth_owner_audit_log (id, actor, action, target_profile_id, details, created_at) VALUES (?, ?, ?, NULL, ?, ?)')
          .bind(crypto.randomUUID(), actor, 'invitation.create', JSON.stringify({ count, maxUses, days, recipientEmail: email }), Date.now()).run()
        return json({ ok: true, codes })
      },

      DELETE: async ({ request }) => {
        if (!originAllowed(request)) {
          return json({ error: 'Origin rejected' }, 403)
        }

        const actor = await verifyOwner(request)
        if (!actor || !isPrimaryOwnerEmail(actor)) return json({ error: 'Only a primary owner can manage this section.' }, 403)

        let body: Record<string, unknown>
        try {
          body = await request.json() as Record<string, unknown>
        } catch {
          return json({ error: 'Invalid request' }, 400)
        }

        const id = String(body.id ?? '')
        if (!id) return json({ error: 'Missing invitation ID' }, 400)

        const result = await database()
          .prepare(`
            UPDATE invitations
            SET revoked = 1, revoked_at = CURRENT_TIMESTAMP
            WHERE id = ? AND revoked = 0 AND revoked_at IS NULL
          `)
          .bind(id)
          .run()

        if (!(result.meta?.changes ?? 0)) return json({ error: 'Invitation not found or already revoked.' }, 404)
        await database().prepare('INSERT INTO eth_owner_audit_log (id, actor, action, target_profile_id, details, created_at) VALUES (?, ?, ?, NULL, ?, ?)')
          .bind(crypto.randomUUID(), actor, 'invitation.revoke', JSON.stringify({ invitationId: id }), Date.now()).run()
        return json({ ok: true })
      },
    },
  },
})
