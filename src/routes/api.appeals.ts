import { env } from 'cloudflare:workers'
import { createFileRoute } from '@tanstack/react-router'
import { currentAccount, allowRateLimitedAction } from '@/lib/server/auth'
import { isPrimaryOwnerEmail, json, originAllowed, verifyOwner } from '@/lib/server/discord-admin'

type Statement = { bind(...values: (string | number | null)[]): Statement; first<T>(): Promise<T | null>; all<T>(): Promise<{ results?: T[] }>; run(): Promise<unknown> }
type Database = { prepare(query: string): Statement }
function database() { const db = (env as unknown as { DB?: Database }).DB; if (!db) throw new Error('Database is not configured.'); return db }

export const Route = createFileRoute('/api/appeals')({ server: { handlers: {
  GET: async ({ request }) => {
    try {
      const account = await currentAccount(request)
      if (!account) return json({ error: 'Sign in to view your appeals.' }, 401)
      const rows = await database().prepare(`
        SELECT id, category, reference_id AS referenceId, subject, explanation, status,
               staff_response AS staffResponse, reviewed_at AS reviewedAt, created_at AS createdAt
        FROM eth_moderation_appeals WHERE account_id = ? ORDER BY created_at DESC LIMIT 30
      `).bind(account.id).all<Record<string, unknown>>()
      return json({ appeals: rows.results ?? [] })
    } catch (error) { console.error('Appeals load failed:', error); return json({ error: 'Could not load appeals.' }, 500) }
  },
  POST: async ({ request }) => {
    try {
      if (!originAllowed(request)) return json({ error: 'Invalid request origin.' }, 403)
      const account = await currentAccount(request)
      if (!account) return json({ error: 'Sign in to submit an appeal.' }, 401)
      if (!(await allowRateLimitedAction('moderation-appeal', account.id, 3, 24 * 60 * 60 * 1000))) return json({ error: 'You can submit up to 3 appeals per day.' }, 429)
      const body = await request.json() as Record<string, unknown>
      const category = String(body.category ?? 'other')
      const subject = typeof body.subject === 'string' ? body.subject.trim() : ''
      const explanation = typeof body.explanation === 'string' ? body.explanation.trim() : ''
      const referenceId = typeof body.referenceId === 'string' ? body.referenceId.trim().slice(0, 100) : ''
      if (!['account','content','community','other'].includes(category)) return json({ error: 'Choose a valid appeal category.' }, 400)
      if (subject.length < 4 || subject.length > 120 || explanation.length < 30 || explanation.length > 4000) return json({ error: 'Use a subject of 4–120 characters and an explanation of 30–4,000 characters.' }, 400)
      const pending = await database().prepare("SELECT COUNT(*) AS total FROM eth_moderation_appeals WHERE account_id = ? AND status IN ('open','reviewing')").bind(account.id).first<{ total: number }>()
      if ((pending?.total ?? 0) >= 3) return json({ error: 'You already have 3 appeals awaiting review.' }, 409)
      const id = crypto.randomUUID(), now = Date.now()
      await database().prepare('INSERT INTO eth_moderation_appeals (id,account_id,category,reference_id,subject,explanation,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').bind(id, account.id, category, referenceId, subject, explanation, now, now).run()
      return json({ ok: true, id }, 201)
    } catch (error) { console.error('Appeal submit failed:', error); return json({ error: 'Could not submit your appeal.' }, 500) }
  },
  PUT: async ({ request }) => {
    try {
      if (!originAllowed(request)) return json({ error: 'Invalid request origin.' }, 403)
      const actor = await verifyOwner(request)
      if (!actor || !isPrimaryOwnerEmail(actor)) return json({ error: 'Primary owner access required.' }, 403)
      const body = await request.json() as Record<string, unknown>
      const id = String(body.id ?? ''), status = String(body.status ?? '')
      const response = typeof body.staffResponse === 'string' ? body.staffResponse.trim().slice(0, 2000) : ''
      if (!/^[0-9a-f-]{36}$/i.test(id) || !['reviewing','accepted','denied','open'].includes(status)) return json({ error: 'Choose a valid appeal and status.' }, 400)
      const result = await database().prepare('UPDATE eth_moderation_appeals SET status=?,staff_response=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=?').bind(status,response,actor,status==='open'||status==='reviewing'?null:actor,status==='open'||status==='reviewing'?null:Date.now(),Date.now(),id).run()
      await database().prepare('INSERT INTO eth_owner_audit_log (id,actor,action,details,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),actor,'moderation.appeal.'+status,JSON.stringify({appealId:id}),Date.now()).run()
      return json({ ok: true, result })
    } catch (error) { console.error('Appeal review failed:', error); return json({ error: 'Could not update appeal.' }, 500) }
  },
  PATCH: async ({ request }) => {
    try {
      const actor = await verifyOwner(request)
      if (!actor || !isPrimaryOwnerEmail(actor)) return json({ error: 'Primary owner access required.' }, 403)
      const rows = await database().prepare(`
        SELECT x.id,x.category,x.reference_id AS referenceId,x.subject,x.explanation,x.status,
               x.staff_response AS staffResponse,x.created_at AS createdAt,a.username,a.email
        FROM eth_moderation_appeals x JOIN accounts a ON a.id=x.account_id
        ORDER BY CASE x.status WHEN 'open' THEN 0 WHEN 'reviewing' THEN 1 ELSE 2 END,x.created_at DESC LIMIT 200
      `).all<Record<string, unknown>>()
      return json({ appeals: rows.results ?? [] })
    } catch (error) { console.error('Owner appeals load failed:', error); return json({ error: 'Could not load appeals.' }, 500) }
  },
} } })
