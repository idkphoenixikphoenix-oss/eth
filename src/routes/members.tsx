import { useEffect, useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Search, X, ArrowUpRight, Users, ChevronDown, Activity } from 'lucide-react'
import { SiteHeader } from '@/components/eth/site-header'
import { SiteFooter } from '@/components/eth/site-footer'
import { Avatar } from '@/components/eth/avatar'
import { BadgeRow } from '@/components/eth/badges'
import { type BadgeDef, type Member } from '@/lib/fixtures'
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

function presenceLabel(status?: string) {
  if (!status) return 'Not linked'
  if (status === 'unknown') return 'Hidden'
  if (status === 'online') return 'Online'
  if (status === 'idle') return 'Idle'
  if (status === 'dnd') return 'Do Not Disturb'
  return 'Offline'
}

function presenceColor(status?: string) {
  if (status === 'online') return 'bg-emerald-400'
  if (status === 'idle') return 'bg-amber-300'
  if (status === 'dnd') return 'bg-rose-400'
  return 'bg-white/20'
}

function MembersPage() {
  const [members, setMembers] = useState<Member[]>([])
  const [badgeDefinitions, setBadgeDefinitions] = useState<BadgeDef[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [badge, setBadge] = useState<string | null>(null)
  const [sort, setSort] = useState<Sort>('recent')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  useEffect(() => {
    let active = true

    const load = async () => {
      try {
        const response = await fetch('/api/members', { cache: 'no-store' })
        if (!response.ok) throw new Error('Could not load members')
        const data = await response.json() as { members: Member[]; badgeDefinitions?: { id: string; name: string; description: string; color: string }[] }
        if (active) {
          setMembers(data.members)
          setBadgeDefinitions((data.badgeDefinitions ?? []).map((item) => ({ id: item.id, name: item.name, tooltip: item.description, color: item.color, category: item.name })))
          setLastUpdated(new Date())
        }
      } catch {
        if (active) setMembers([])
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    const interval = window.setInterval(() => void load(), 30_000)

    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(q.trim().toLowerCase()), 180)
    return () => window.clearTimeout(timer)
  }, [q])

  const results = useMemo(() => {
    let list = members

    if (debounced) {
      list = list.filter((m) => {
        const badgeText = m.badges.map((id) => {
          const item = badgeDefinitions.find((definition) => definition.id === id)
          return `${item?.name ?? ''} ${item?.id ?? ''} ${item?.color ?? ''}`
        }).join(' ')

        const searchable = [
          m.username,
          m.discord?.username ?? '',
          m.discord?.globalName ?? '',
          m.displayName,
          m.bio,
          m.accent,
          badgeText,
        ].join(' ').toLowerCase()

        return searchable.includes(debounced)
      })
    }

    if (badge) list = list.filter((m) => m.badges.includes(badge))

    return [...list].sort((a, b) =>
      sort === 'views' ? b.stats.views - a.stats.views
        : sort === 'likes' ? b.stats.likes - a.stats.likes
          : sort === 'alpha' ? a.username.localeCompare(b.username)
            : b.joined.localeCompare(a.joined),
    )
  }, [members, badgeDefinitions, debounced, badge, sort])

  const onlineMembers = members.filter((m) => m.discord?.presenceStatus === 'online')
  const featured = [...members]
    .sort((a, b) => b.stats.views - a.stats.views)
    .slice(0, 5)

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <SiteHeader />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-16 pt-7 sm:px-6 lg:px-10">
        {/* Compact server identity */}
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl border border-white/10 bg-white/[0.045] font-semibold tracking-tight">
              ETH
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight">ETH Network</p>
              <p className="font-mono text-[10px] uppercase tracking-[.16em] text-text-3">
                Private community
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-text-3">
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              {members.length} {members.length === 1 ? 'member' : 'members'}
            </span>
            <a
              href="https://discord.gg/Zgfnu3j4h"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 transition hover:text-foreground"
            >
              Discord <ArrowUpRight className="size-3.5" />
            </a>
          </div>
        </div>

        {/* Page introduction */}
        <section className="mb-8">
          <p className="mb-3 font-mono text-[10px] uppercase tracking-[.24em] text-text-3">
            The network <span className="px-1.5 text-text-3/50">/</span> 01
          </p>

          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-4xl font-semibold tracking-[-.055em] sm:text-5xl">
                Members<span className="text-text-3">.</span>
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-text-2">
                People, projects, and the work behind ETH. Find the people who make up the network.
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex -space-x-3">
                {featured.map((m) => (
                  <Link
                    key={m.id}
                    to="/$username"
                    params={{ username: m.username }}
                    title={m.displayName}
                    className="rounded-full ring-2 ring-background transition hover:z-10 hover:-translate-y-1"
                  >
                    <Avatar
                      name={m.discord?.globalName ?? m.displayName}
                      accent={m.accent}
                      url={m.avatarUrl || m.discord?.avatarUrl}
                      size="lg"
                    />
                  </Link>
                ))}
                {members.length > 5 && (
                  <span className="grid size-10 place-items-center rounded-full border-2 border-background bg-white/[0.08] text-[11px] font-medium">
                    +{members.length - 5}
                  </span>
                )}
              </div>
              <div className="border-l border-border pl-4">
                <p className="font-mono text-xl tabular-nums">{members.length.toString().padStart(2, '0')}</p>
                <p className="text-[10px] uppercase tracking-wider text-text-3">In the network</p>
              </div>
            </div>
          </div>
        </section>

        {/* Network activity */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-y border-border py-3">
          <div className="flex items-center gap-5 text-xs">
            <span className="flex items-center gap-2 text-text-2">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              <span className="font-medium text-foreground">{onlineMembers.length}</span> online
            </span>
            <span className="hidden text-text-3 sm:inline">
              {members.length - onlineMembers.length} offline or unavailable
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-text-3">
            <Activity className="size-3.5 text-emerald-400" />
            <span>Live directory</span>
            <span className="size-1 rounded-full bg-emerald-400" />
          </div>
        </div>

        {/* Search and filters */}
        <section className="mb-5">
          <div className="flex flex-col gap-3 lg:flex-row">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Search members</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-text-3" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Name, username, badge or color (#hex)"
                className="h-12 w-full rounded-xl border border-border bg-white/[0.025] pl-11 pr-11 text-sm outline-none transition placeholder:text-text-3 focus:border-white/25 focus:bg-white/[0.045]"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ('')}
                  aria-label="Clear search"
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-text-3 hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              )}
            </label>

            <label className="flex h-12 items-center gap-3 rounded-xl border border-border bg-white/[0.025] px-4 text-xs text-text-3 lg:w-[240px]">
              <span className="shrink-0 font-mono uppercase tracking-wider">/ Filter by badge</span>
              <span className="h-4 w-px bg-border" />
              <select
                value={badge ?? ''}
                onChange={(e) => setBadge(e.target.value || null)}
                className="min-w-0 flex-1 appearance-none bg-transparent text-right text-xs text-foreground outline-none"
                aria-label="Filter by badge"
              >
                <option value="">All badges</option>
                {badgeDefinitions.filter((item) => item.id !== 'owner').map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
              <ChevronDown className="size-3.5 shrink-0" />
            </label>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {sorts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSort(item.id)}
                  className={cn(
                    'rounded-md px-2.5 py-1.5 text-[11px] transition',
                    sort === item.id
                      ? 'bg-white/[0.09] text-foreground'
                      : 'text-text-3 hover:bg-white/[0.04] hover:text-text-2',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-text-3">
              {results.length} / {members.length} listed
            </p>
          </div>
        </section>

        {/* Member cards */}
        {loading ? (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-36 animate-pulse rounded-xl border border-border bg-white/[0.02]" />
            ))}
          </div>
        ) : results.length ? (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {results.map((m) => (
              <Link
                key={m.id}
                to="/$username"
                params={{ username: m.username }}
                className="group relative flex min-h-[148px] flex-col rounded-xl border border-border bg-white/[0.018] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.045] focus-visible:outline-2 focus-visible:outline-ring"
              >
                <div className="flex items-start gap-3">
                  <div className="relative shrink-0">
                    <Avatar
                      name={m.discord?.globalName ?? m.displayName}
                      accent={m.accent}
                      url={m.avatarUrl || m.discord?.avatarUrl}
                      size="lg"
                    />
                    <span
                      className={cn(
                        'absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-background',
                        presenceColor(m.discord?.presenceStatus),
                      )}
                      title={presenceLabel(m.discord?.presenceStatus)}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold tracking-tight group-hover:text-white">
                        {m.displayName}
                      </p>
                      <ArrowUpRight className="size-3.5 shrink-0 text-text-3 opacity-0 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                    </div>
                    <p className="mt-1 truncate font-mono text-[11px] text-text-3">@{m.username}</p>
                    {m.discord && <p className="mt-0.5 truncate font-mono text-[10px] text-indigo-200/80">Discord · @{m.discord.username}</p>}
                    <p className="mt-2 truncate text-[11px] text-text-2">
                      {m.discord ? `Discord · @${m.discord.username}` : (m.bio || 'ETH member')}
                    </p>
                  </div>
                </div>

                <div className="mt-auto flex min-h-7 items-end justify-between gap-2 pt-3">
                  <BadgeRow ids={m.badges} definitions={m.badgeDetails} max={4} compact />
                  <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-text-3">
                    {presenceLabel(m.discord?.presenceStatus)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-white/[0.02] px-6 py-20 text-center">
            <Users className="mx-auto size-6 text-text-3" />
            <p className="mt-4 text-sm">
              {q || badge ? 'No members match those filters.' : 'The directory is waiting for its first members.'}
            </p>
            <p className="mt-1 text-xs text-text-3">Try another search or clear the selected filters.</p>
            {(q || badge) && (
              <button
                type="button"
                onClick={() => { setQ(''); setBadge(null) }}
                className="mt-4 text-xs text-text-2 underline underline-offset-4 hover:text-foreground"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        <p className="mt-5 font-mono text-[10px] text-text-3">
          Presence is shown only when Discord data is available.
          {lastUpdated ? ` Updated ${lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : ''}
        </p>
      </main>

      <SiteFooter />
    </div>
  )
}
