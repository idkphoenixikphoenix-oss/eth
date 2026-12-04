import { env } from 'cloudflare:workers'
import { createFileRoute } from '@tanstack/react-router'
import { isPrimaryOwnerEmail, json, originAllowed, verifyOwner } from '@/lib/server/discord-admin'

type Statement = { bind(...values: (string | number | null)[]): Statement; all<T>(): Promise<{ results?: T[] }>; first<T>(): Promise<T | null>; run(): Promise<unknown> }
type Database = { prepare(query: string): Statement }
function database() {
  const db = (env as unknown as { DB?: Database }).DB
  if (!db) throw new Error('Database is not configured.')
  return db
}
type Announcement = { id: string; title: string; body: string; tone: string; status: string; startsAt: number | null; endsAt: number | null; createdAt: number; updatedAt: number }

export const Route = createFileRoute('/api/announcements')({
  server: { handlers: {
    GET: async ({ request }) => {
      try {
        const url = new URL(request.url)
        const manage = url.searchParams.get('manage') === '1'
        let actor: string | null = null
        if (manage) {
          actor = await verifyOwner(request)
          if (!actor || !isPrimaryOwnerEmail(actor)) return json({ error: 'Primary owner access required.' }, 403)
        }
        const now = Date.now()
        const rows = await database().prepare(manage
          ? 'SELECT id,title,body,tone,status,starts_at AS startsAt,ends_at AS endsAt,created_at AS createdAt,updated_at AS updatedAt FROM eth_announcements ORDER BY updated_at DESC LIMIT 100'
          : "SELECT id,title,body,tone,status,starts_at AS startsAt,ends_at AS endsAt,created_at AS createdAt,updated_at AS updatedAt FROM eth_announcements WHERE status='published' AND (starts_at IS NULL OR starts_at<=?) AND (ends_at IS NULL OR ends_at>?) ORDER BY updated_at DESC LIMIT 10"
        ).bind(...(manage ? [] : [now, now])).all<Announcement>()
        return json({ announcements: rows.results ?? [] })
      } catch (error) {
        console.error('Announcements load failed:', error)
        return json({ error: 'Could not load announcements.' }, 500)
      }
    },
    POST: async ({ request }) => {
      if (!originAllowed(request)) return json({ error: 'Invalid request origin.' }, 403)
      const actor = await verifyOwner(request)
      if (!actor || !isPrimaryOwnerEmail(actor)) return json({ error: 'Primary owner access required.' }, 403)
      try {
        const body = await request.json() as Record<string, unknown>
        const action = String(body.action ?? 'save')
        const db = database()
        const now = Date.now()
        const id = String(body.id ?? '')
        if (action === 'archive') {
          if (!id) return json({ error: 'Choose an announcement.' }, 400)
          await db.prepare("UPDATE eth_announcements SET status='archived',updated_at=? WHERE id=?").bind(now, id).run()
          await db.prepare('INSERT INTO eth_owner_audit_log (id,actor,action,details,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(), actor, 'announcement.archive', JSON.stringify({ id }), now).run()
          return json({ ok: true })
        }
        const title = typeof body.title === 'string' ? body.title.trim() : ''
        const content = typeof body.body === 'string' ? body.body.trim() : ''
        const tone = String(body.tone ?? 'info')
        const status = String(body.status ?? 'draft')
        const startsAt = body.startsAt == null || body.startsAt === '' ? null : Number(body.startsAt)
        const endsAt = body.endsAt == null || body.endsAt === '' ? null : Number(body.endsAt)
        if (!title || title.length > 100 || !content || content.length > 2000) return json({ error: 'Add a title (1–100 characters) and message (1–2,000 characters).' }, 400)
        if (!['info','success','warning'].includes(tone) || !['draft','published'].includes(status)) return json({ error: 'Choose a valid announcement style and status.' }, 400)
        if ((startsAt !== null && !Number.isFinite(startsAt)) || (endsAt !== null && !Number.isFinite(endsAt)) || (startsAt !== null && endsAt !== null && endsAt <= startsAt)) return json({ error: 'The end time must be later than the start time.' }, 400)
        const announcementId = id || crypto.randomUUID()
        if (id) {
          await db.prepare('UPDATE eth_announcements SET title=?,body=?,tone=?,status=?,starts_at=?,ends_at=?,updated_at=? WHERE id=?')
            .bind(title, content, tone, status, startsAt, endsAt, now, id).run()
        } else {
          await db.prepare('INSERT INTO eth_announcements (id,title,body,tone,status,starts_at,ends_at,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
            .bind(announcementId, title, content, tone, status, startsAt, endsAt, actor, now, now).run()
        }
        await db.prepare('INSERT INTO eth_owner_audit_log (id,actor,action,details,created_at) VALUES (?,?,?,?,?)')
          .bind(crypto.randomUUID(), actor, id ? 'announcement.update' : 'announcement.create', JSON.stringify({ id: announcementId, status, tone }), now).run()
        return json({ ok: true, id: announcementId })
      } catch (error) {
        console.error('Announcement save failed:', error)
        return json({ error: 'Could not save announcement.' }, 500)
      }
    },
  } },
})
