import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { SiteHeader } from '@/components/eth/site-header'
import { SiteFooter } from '@/components/eth/site-footer'
import { MemberRow } from '@/components/eth/member-row'
import { BADGES, getBadge, listedMembers } from '@/lib/fixtures'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/members')({
  head: () => ({ meta: [{ title: 'Members · ETH' }] }),
  component: MembersPage,
})

const sorts = [
  { id: 'recent', label: 'Recently joined' },
  { id: 'views', label: 'Most viewed' },
  { id: 'likes', label: 'Most liked' },
  { id: 'alpha', label: 'A to Z' },
] as const
type Sort = (typeof sorts)[number]['id']

function MembersPage() {
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [badge, setBadge] = useState<string | null>(null)
  const [sort, setSort] = useState<Sort>('recent')

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(q.trim().toLowerCase()), 180)
    return () => window.clearTimeout(t)
  }, [q])

  const results = useMemo(() => {
    let list = listedMembers()
    if (debounced) {
      list = list.filter((m) =>
        [m.username, m.displayName, m.bio, m.category, m.accent, ...m.badges.map((b) => getBadge(b)?.name ?? '')]
          .join(' ')
          .toLowerCase()
          .includes(debounced),
      )
    }
    if (badge) list = list.filter((m) => m.badges.includes(badge))
    return [...list].sort((a, b) => {
      if (sort === 'views') return b.stats.views - a.stats.views
      if (sort === 'likes') return b.stats.likes - a.stats.likes
      if (sort === 'alpha') return a.username.localeCompare(b.username)
      return b.joined.localeCompare(a.joined)
    })
  }, [debounced, badge, sort])

  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-xl font-semibold tracking-tight">Members</h1>
        <p className="mt-1 text-sm text-text-2">Everyone here was invited by someone who runs ETH.</p>

        <div className="mt-8 flex flex-col gap-3">
          <label className="relative block">
            <span className="sr-only">Search members</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-3" aria-hidden="true" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, username, badge or #hex"
              className="h-10 w-full rounded-lg border border-border bg-eth-bg-2 pr-9 pl-9 text-sm text-foreground placeholder:text-text-3 outline-none transition-colors focus:border-white/20 focus-visible:ring-2 focus-visible:ring-ring/40"
            />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-text-3 hover:text-foreground">
                <X className="size-3.5" />
              </button>
            )}
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by badge">
              <Chip active={!badge} onClick={() => setBadge(null)}>All</Chip>
              {BADGES.filter((b) => b.id !== 'owner').map((b) => (
                <Chip key={b.id} active={badge === b.id} onClick={() => setBadge(badge === b.id ? null : b.id)}>
                  <span className="size-1.5 rounded-full" style={{ background: b.color }} />
                  {b.name}
                </Chip>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-text-3">
              Sort
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="h-7 rounded-md border border-border bg-eth-bg-2 px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                {sorts.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-border bg-eth-bg-2/60 p-1">
          {results.length ? (
            <div className="divide-y divide-white/[0.05]">
              {results.map((m) => (
                <MemberRow
                  key={m.id}
                  m={m}
                  meta={sort === 'views' ? `${m.stats.views.toLocaleString('en')} views` : sort === 'likes' ? `${m.stats.likes} likes` : new Date(m.joined).toLocaleDateString('en', { timeZone: 'UTC', month: 'short', year: 'numeric' })}
                />
              ))}
            </div>
          ) : (
            <div className="px-4 py-12 text-center">
              <p className="text-sm text-foreground">No members match that.</p>
              <p className="mt-1 text-xs text-text-3">Try a different name or clear the filters.</p>
            </div>
          )}
        </div>
        <p className="mt-3 px-1 font-mono text-[11px] text-text-3">{results.length} shown</p>
      </main>
      <SiteFooter />
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
        active ? 'border-white/20 bg-white/[0.08] text-foreground' : 'border-border text-text-2 hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}
