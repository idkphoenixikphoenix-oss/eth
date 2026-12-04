import { useEffect, useState } from 'react'
import { X } from 'lucide-react'

type Announcement = { id: string; title: string; body: string; tone: 'info'|'success'|'warning' }

export function AnnouncementBanner() {
  const [announcement, setAnnouncement] = useState<Announcement | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/announcements', { cache: 'no-store' })
      .then(async response => response.ok ? await response.json() as { announcements?: Announcement[] } : null)
      .then(data => {
        if (!active) return
        const next = data?.announcements?.[0] ?? null
        if (!next) return
        let hidden = false
        try { hidden = sessionStorage.getItem('eth-announcement-dismissed:' + next.id) === '1' } catch { /* storage is optional */ }
        setAnnouncement(next)
        setDismissed(hidden)
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [])

  if (!announcement || dismissed) return null
  const tone = announcement.tone === 'warning'
    ? 'border-amber-300/20 bg-amber-300/[.07]'
    : announcement.tone === 'success'
      ? 'border-emerald-300/20 bg-emerald-300/[.07]'
      : 'border-[#758DEB]/20 bg-[#758DEB]/[.07]'

  return <aside role="status" aria-live="polite" className={'relative z-50 border-b px-4 py-3 ' + tone}>
    <div className="mx-auto flex max-w-content items-start gap-3 sm:px-2">
      <div className="min-w-0 flex-1"><p className="text-xs font-semibold">{announcement.title}</p><p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-text-2">{announcement.body}</p></div>
      <button type="button" onClick={() => { try { sessionStorage.setItem('eth-announcement-dismissed:' + announcement.id, '1') } catch { /* storage is optional */ } setDismissed(true) }} aria-label="Dismiss announcement" className="rounded-md p-1 text-text-3 hover:text-foreground"><X className="size-4"/></button>
    </div>
  </aside>
}
