import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Bell, CheckCheck } from 'lucide-react'

export const Route = createFileRoute('/notifications')({ component: NotificationsPage })

type Notification = {
  id: string
  type: string
  readAt: string | null
  createdAt: string
  actorUsername: string | null
  actorName: string | null
  profileUsername: string | null
}

function notificationText(item: Notification) {
  const actor = item.actorName || (item.actorUsername ? '@' + item.actorUsername : 'A member')
  switch (item.type) {
    case 'new_follower': return actor + ' started following you.'
    case 'profile_updated': return actor + ' updated their profile.'
    case 'new_project': return actor + ' published a new project.'
    case 'new_comment': return actor + ' commented on your profile.'
    case 'mention': return actor + ' mentioned you.'
    case 'reaction': return actor + ' reacted to your profile.'
    case 'message': return actor + ' sent you a message.'
    case 'community': return actor + ' shared an update in a community.'
    case 'story_reply': return actor + ' replied to your story.'
    default: return actor + ' sent you an update.'
  }
}

function NotificationsPage() {
  const [items, setItems] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    let active = true
    fetch('/api/community/notifications', { cache: 'no-store' })
      .then(async response => {
        const data = await response.json() as { notifications?: Notification[]; unreadCount?: number; error?: string }
        if (!response.ok) throw new Error(data.error || 'Could not load notifications.')
        if (active) { setItems(data.notifications ?? []); setUnreadCount(data.unreadCount ?? 0) }
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load notifications.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const markRead = async () => {
    if (saving || !items.some(item => !item.readAt)) return
    setSaving(true)
    try {
      const response = await fetch('/api/community/notifications', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'read_all' }) })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || 'Could not update notifications.')
      setItems(current => current.map(item => ({ ...item, readAt: item.readAt || new Date().toISOString() })))
      setUnreadCount(0)
      window.dispatchEvent(new Event('eth:notifications-read'))
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update notifications.') }
    finally { setSaving(false) }
  }
  const unread = unreadCount
  return (
    <main className="mx-auto min-h-[70vh] w-full max-w-3xl space-y-6 px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <p className="font-mono text-[10px] uppercase tracking-[.2em] text-text-3">Community</p>
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="text-sm text-text-3">{unread} unread · latest 50 updates</p>
        </div>
        <button type="button" disabled={!unread || saving} onClick={() => void markRead()} className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-xs text-text-2 hover:text-foreground disabled:opacity-40">
          <CheckCheck className="size-3.5" /> {saving ? 'Saving…' : 'Mark all read'}
        </button>
      </div>
      {loading && <p className="text-sm text-text-3">Loading notifications…</p>}
      {error && <p role="alert" className="rounded-lg border border-border p-4 text-sm text-text-2">{error} <Link to="/login" className="underline">Sign in</Link></p>}
      {!loading && !error && items.length === 0 && <div className="rounded-xl border border-border p-8 text-center"><Bell className="mx-auto mb-3 size-6 text-text-3" /><p className="text-sm">You're all caught up.</p><p className="mt-1 text-xs text-text-3">New followers and profile activity will appear here.</p></div>}
      <div className="space-y-2">
        {items.map(item => <div key={item.id} className="flex items-start gap-3 rounded-lg border border-border p-4">
          <span className={item.readAt ? 'mt-1.5 size-2 shrink-0 rounded-full bg-white/10' : 'mt-1.5 size-2 shrink-0 rounded-full bg-[#758DEB]'} />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-foreground">{notificationText(item)}</p>
            <p className="mt-1 font-mono text-[10px] text-text-3">{new Date(item.createdAt).toLocaleString()}</p>
            {item.type === 'message' ? <Link to="/social" className="mt-2 inline-block text-xs text-text-2 underline underline-offset-4">Open messages</Link> : item.type === 'community' ? <Link to="/communities" className="mt-2 inline-block text-xs text-text-2 underline underline-offset-4">Open communities</Link> : item.type === 'story_reply' ? <Link to="/social" className="mt-2 inline-block text-xs text-text-2 underline underline-offset-4">Open Social</Link> : (item.actorUsername || item.profileUsername) ? <Link to="/$username" params={{ username: item.actorUsername || item.profileUsername! }} className="mt-2 inline-block text-xs text-text-2 underline underline-offset-4">View profile</Link> : null}
          </div>
        </div>)}
      </div>
    </main>
  )
}
