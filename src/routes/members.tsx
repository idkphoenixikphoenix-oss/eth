import { useEffect, useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Search, X, ArrowUpRight, Users } from 'lucide-react'
import { SiteHeader } from '@/components/eth/site-header'
import { SiteFooter } from '@/components/eth/site-footer'
import { Avatar } from '@/components/eth/avatar'
import { BadgeRow } from '@/components/eth/badges'
import { BADGES, getBadge, type Member } from '@/lib/fixtures'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/members')({ head: () => ({ meta: [{ title: 'Members · ETH' }] }), component: MembersPage })
const sorts = [{ id: 'recent', label: 'Recently joined' }, { id: 'views', label: 'Most viewed' }, { id: 'likes', label: 'Most liked' }, { id: 'alpha', label: 'A to Z' }] as const
type Sort = (typeof sorts)[number]['id']
function MembersPage() {
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [badge, setBadge] = useState<string | null>(null)
  const [sort, setSort] = useState<Sort>('recent')
  useEffect(() => {
    let active = true
    fetch('/api/members', { cache: 'no-store' }).then(async (response) => {
      if (!response.ok) throw new Error('Could not load members')
      return await response.json() as { members: Member[] }
    }).then((data) => { if (active) setMembers(data.members) }).catch(() => { if (active) setMembers([]) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  useEffect(() => { const t = window.setTimeout(() => setDebounced(q.trim().toLowerCase()), 180); return () => window.clearTimeout(t) }, [q])
  const results = useMemo(() => {
    let list = members
    if (debounced) list = list.filter((m) => [m.username, m.discord?.username ?? '', m.discord?.globalName ?? '', m.displayName, m.bio, ...m.badges.map((b) => getBadge(b)?.name ?? '')].join(' ').toLowerCase().includes(debounced))
    if (badge) list = list.filter((m) => m.badges.includes(badge))
    return [...list].sort((a, b) => sort === 'views' ? b.stats.views - a.stats.views : sort === 'likes' ? b.stats.likes - a.stats.likes : sort === 'alpha' ? a.username.localeCompare(b.username) : b.joined.localeCompare(a.joined))
  }, [members, debounced, badge, sort])
  return <div className="flex min-h-svh flex-col"><SiteHeader /><main className="mx-auto w-full max-w-content flex-1 px-4 py-12 sm:px-6 lg:py-16">
    <div className="mb-9 flex flex-wrap items-end justify-between gap-5"><div><p className="font-mono text-[10px] uppercase tracking-[.25em] text-text-3">The network / 01</p><h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Members</h1><p className="mt-2 max-w-lg text-sm text-text-2">People who make ETH what it is. Search ETH and connected Discord identities.</p></div><div className="glass rounded-xl px-4 py-3"><span className="font-mono text-xl tabular-nums">{results.length.toString().padStart(2, '0')}</span><span className="ml-2 text-xs text-text-3">listed</span></div></div>
    <section className="glass rounded-2xl p-4 sm:p-5"><div className="flex flex-col gap-4"><label className="relative block"><span className="sr-only">Search members</span><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-3" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ETH username, Discord username, display name…" className="h-11 w-full rounded-xl border border-border bg-black/20 pr-10 pl-10 text-sm outline-none placeholder:text-text-3 focus:border-white/20" />{q && <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="absolute top-1/2 right-3 -translate-y-1/2"><X className="size-4" /></button>}</label>
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-1.5" aria-label="Filter by badge"><Chip active={!badge} onClick={() => setBadge(null)}>All</Chip>{BADGES.filter((b) => b.id !== 'owner').map((b) => <Chip key={b.id} active={badge === b.id} onClick={() => setBadge(badge === b.id ? null : b.id)}><span className="size-1.5 rounded-full" style={{ background: b.color }} />{b.name}</Chip>)}</div><label className="flex items-center gap-2 text-xs text-text-3">Sort<select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground">{sorts.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label></div></div></section>
    {loading ? <div className="glass mt-5 rounded-2xl px-6 py-16 text-center text-sm text-text-3">Loading members…</div> : results.length ? <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{results.map((m) => <Link key={m.id} to="/$username" params={{ username: m.username }} className="glass group relative flex min-h-44 flex-col rounded-2xl p-5 transition duration-300 hover:-translate-y-1 hover:border-white/20 hover:bg-white/[.07] focus-visible:outline-2 focus-visible:outline-ring"><div className="flex items-start gap-3"><Avatar name={m.discord?.globalName ?? m.displayName} accent={m.accent} url={m.discord?.avatarUrl} size="lg" /><div className="min-w-0 flex-1"><p className="truncate text-base font-medium">{m.displayName}</p><p className="mt-1 truncate font-mono text-xs text-text-3">ETH · @{m.username}</p>{m.discord ? <p className="mt-1 truncate text-xs text-text-2">Discord · @{m.discord.username}</p> : <p className="mt-1 text-xs text-text-3">Discord not linked</p>}</div><span className="mt-1 flex items-center gap-1.5" title={m.discord ? m.discord.presenceStatus : 'Presence unavailable'}><span className={cn('size-2 rounded-full', m.discord?.presenceStatus === 'online' ? 'bg-emerald-400' : m.discord?.presenceStatus === 'idle' ? 'bg-amber-300' : m.discord?.presenceStatus === 'dnd' ? 'bg-rose-400' : 'bg-white/15')} /><span className="sr-only">{m.discord?.presenceStatus ?? 'Presence unavailable'}</span></span></div><div className="mt-auto flex items-end justify-between gap-2 pt-5"><BadgeRow ids={m.badges} max={3} compact /><ArrowUpRight className="size-4 shrink-0 text-text-3 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></div>{m.discord?.activities?.[0] && <p className="mt-2 truncate text-[11px] text-text-3">{m.discord.activities[0].name}</p>}</Link>)}</div> : <div className="glass mt-5 rounded-2xl px-6 py-16 text-center"><Users className="mx-auto size-6 text-text-3" /><p className="mt-3 text-sm">{q || badge ? 'No members match those filters.' : 'The directory is waiting for its first members.'}</p><p className="mt-1 text-xs text-text-3">Try another search or clear the selected filters.</p></div>}
    <p className="mt-4 px-1 font-mono text-[11px] text-text-3">{results.length} shown · presence is displayed only when Discord data is available</p></main><SiteFooter /></div>
}
function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) { return <button type="button" aria-pressed={active} onClick={onClick} className={cn('inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors', active ? 'border-white/20 bg-white/[0.08] text-foreground' : 'border-border text-text-2 hover:text-foreground')}>{children}</button> }
