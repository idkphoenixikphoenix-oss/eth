import { useCallback, useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { BellRing, CalendarClock, Megaphone, RefreshCw } from 'lucide-react'

export const Route = createFileRoute('/owner/announcements')({
  head: () => ({ meta: [{ title: 'Announcements · ETH' }, { name: 'robots', content: 'noindex,nofollow' }] }),
  component: AnnouncementsPage,
})

type Announcement = { id: string; title: string; body: string; tone: 'info'|'success'|'warning'; status: 'draft'|'published'|'archived'; startsAt: number|null; endsAt: number|null; createdAt: number; updatedAt: number }
type AnnouncementDraft = { id: string; title: string; body: string; tone: 'info'|'success'|'warning'; status: 'draft'|'published'; startsAt: string; endsAt: string }
const emptyDraft: AnnouncementDraft = { id: '', title: '', body: '', tone: 'info', status: 'draft', startsAt: '', endsAt: '' }

function toLocal(value: number|null) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,16)
}

function AnnouncementsPage() {
  const [items, setItems] = useState<Announcement[]>([])
  const [draft, setDraft] = useState<AnnouncementDraft>(emptyDraft)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    const response = await fetch('/api/announcements?manage=1', { cache: 'no-store' })
    const data = await response.json() as { announcements?: Announcement[]; error?: string }
    if (!response.ok) throw new Error(data.error || 'Could not load announcements.')
    setItems(data.announcements ?? [])
  }, [])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      load().catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load announcements.') }).finally(() => { if (active) setLoading(false) })
    }, 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [load])

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true); setError(''); setNotice('')
    try {
      const response = await fetch('/api/announcements', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        action: 'save', id: draft.id || undefined, title: draft.title, body: draft.body, tone: draft.tone, status: draft.status,
        startsAt: draft.startsAt ? new Date(draft.startsAt).getTime() : null,
        endsAt: draft.endsAt ? new Date(draft.endsAt).getTime() : null,
      }) })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || 'Could not save announcement.')
      setDraft(emptyDraft); setNotice('Announcement saved.'); await load()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save announcement.') }
    finally { setSaving(false) }
  }

  const archive = async (id: string) => {
    setError(''); setNotice('')
    try {
      const response = await fetch('/api/announcements', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'archive', id }) })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || 'Could not archive announcement.')
      if (draft.id === id) setDraft(emptyDraft)
      setNotice('Announcement archived.'); await load()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not archive announcement.') }
  }

  const edit = (item: Announcement) => setDraft({ id: item.id, title: item.title, body: item.body, tone: item.tone, status: item.status === 'published' ? 'published' : 'draft', startsAt: toLocal(item.startsAt), endsAt: toLocal(item.endsAt) })
  const toneClass = (tone: string) => tone === 'warning' ? 'border-amber-300/20 bg-amber-300/[.06]' : tone === 'success' ? 'border-emerald-300/20 bg-emerald-300/[.06]' : 'border-[#758DEB]/20 bg-[#758DEB]/[.06]'

  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="font-mono text-[10px] uppercase tracking-[.18em] text-text-3">Platform communication</p><h1 className="mt-1 text-lg font-semibold">Announcements</h1><p className="mt-1 text-sm text-text-2">Publish service updates and important notices across ETH.</p></div><button type="button" onClick={() => void load()} className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-xs"><RefreshCw className="size-3.5"/>Refresh</button></header>
    {error && <p role="alert" className="rounded-lg border border-rose-400/20 p-3 text-sm text-rose-200">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-400/20 p-3 text-sm text-emerald-200">{notice}</p>}
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <form onSubmit={save} className="h-fit space-y-4 rounded-xl border border-border bg-eth-bg-2 p-4">
        <div className="flex items-center gap-2"><Megaphone className="size-4 text-text-3"/><h2 className="text-sm font-medium">{draft.id ? 'Edit announcement' : 'New announcement'}</h2></div>
        <label className="block text-xs text-text-2">Title<input required maxLength={100} value={draft.title} onChange={e=>setDraft(v=>({...v,title:e.target.value}))} placeholder="Scheduled maintenance" className="mt-1.5 h-10 w-full rounded-md border border-border bg-background px-3 text-sm"/></label>
        <label className="block text-xs text-text-2">Message<textarea required maxLength={2000} rows={5} value={draft.body} onChange={e=>setDraft(v=>({...v,body:e.target.value}))} placeholder="Tell members what's changing…" className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"/></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-text-2">Style<select value={draft.tone} onChange={e=>setDraft(v=>({...v,tone:e.target.value as Announcement['tone']}))} className="mt-1.5 h-9 w-full rounded-md border border-border bg-background px-3"><option value="info">Information</option><option value="success">Success</option><option value="warning">Warning</option></select></label><label className="text-xs text-text-2">Visibility<select value={draft.status} onChange={e=>setDraft(v=>({...v,status:e.target.value as 'draft'|'published'}))} className="mt-1.5 h-9 w-full rounded-md border border-border bg-background px-3"><option value="draft">Save as draft</option><option value="published">Publish</option></select></label></div>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-text-2">Starts (optional)<input type="datetime-local" value={draft.startsAt} onChange={e=>setDraft(v=>({...v,startsAt:e.target.value}))} className="mt-1.5 h-9 w-full rounded-md border border-border bg-background px-2"/></label><label className="text-xs text-text-2">Ends (optional)<input type="datetime-local" value={draft.endsAt} onChange={e=>setDraft(v=>({...v,endsAt:e.target.value}))} className="mt-1.5 h-9 w-full rounded-md border border-border bg-background px-2"/></label></div>
        <div className="rounded-lg border border-border p-3"><p className="mb-2 text-[10px] uppercase tracking-wider text-text-3">Preview</p><div className={'rounded-lg border p-3 '+toneClass(draft.tone)}><p className="text-sm font-medium">{draft.title || 'Announcement title'}</p><p className="mt-1 whitespace-pre-wrap text-xs text-text-2">{draft.body || 'Your message will appear here.'}</p></div></div>
        <div className="flex flex-wrap gap-2"><button disabled={saving} className="h-9 rounded-md bg-foreground px-4 text-xs font-medium text-background disabled:opacity-40">{saving ? 'Saving…' : draft.status === 'published' ? 'Publish announcement' : 'Save draft'}</button><button type="button" onClick={()=>{setDraft(emptyDraft);setError('');setNotice('')}} className="h-9 rounded-md border border-border px-3 text-xs">Clear</button></div>
      </form>
      <section className="space-y-3"><div className="flex items-center justify-between"><div><h2 className="text-sm font-medium">Announcement history</h2><p className="mt-1 text-xs text-text-3">Drafts, scheduled notices, published notices and archived items.</p></div><span className="font-mono text-xs text-text-3">{items.length}</span></div>
        {loading ? <div className="h-40 animate-pulse rounded-xl border border-border"/> : !items.length ? <div className="rounded-xl border border-dashed border-border p-10 text-center"><BellRing className="mx-auto size-6 text-text-3"/><p className="mt-3 text-sm">No announcements yet</p><p className="mt-1 text-xs text-text-3">Create one to share an update with ETH members.</p></div> : items.map(item=><article key={item.id} className="rounded-xl border border-border bg-eth-bg-2 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><span className={'rounded-md border px-2 py-1 text-[10px] capitalize '+toneClass(item.tone)}>{item.tone}</span><span className="text-[10px] capitalize text-text-3">{item.status}</span></div><h3 className="mt-3 text-sm font-medium">{item.title}</h3><p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-text-2">{item.body}</p><div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-[10px] text-text-3"><CalendarClock className="size-3.5"/>{item.startsAt ? 'Starts '+new Date(item.startsAt).toLocaleString() : 'Immediately'}{item.endsAt ? ' · Ends '+new Date(item.endsAt).toLocaleString() : ''}</div><div className="mt-3 flex gap-2"><button type="button" onClick={()=>edit(item)} disabled={item.status==='archived'} className="rounded-md border border-border px-3 py-1.5 text-[10px] hover:text-foreground disabled:opacity-40">Edit</button>{item.status!=='archived'&&<button type="button" onClick={()=>void archive(item.id)} className="rounded-md border border-border px-3 py-1.5 text-[10px] text-rose-300">Archive</button>}</div></article>)}
      </section>
    </div>
  </div>
}
