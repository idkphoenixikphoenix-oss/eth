import { useEffect, useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowUpRight, Search, Users, UserRound, ShieldCheck, Megaphone } from 'lucide-react'
import { Avatar } from '@/components/eth/avatar'

export const Route = createFileRoute('/owner/')({ component: Dashboard })

type Overview = {
  stats: { members: number; active: number; suspended: number; published: number; views: number; likes: number; projects: number }
  recent: { id: string; username: string; displayName: string; joinedAt: string }[]
}
type Member = {
  id: string
  username: string
  displayName: string
  joinedAt: string
  accountState: string
}
const empty: Overview = {
  stats: { members: 0, active: 0, suspended: 0, published: 0, views: 0, likes: 0, projects: 0 },
  recent: [],
}

function Dashboard() {
  const [overview, setOverview] = useState<Overview>(empty)
  const [members, setMembers] = useState<Member[]>([])
  const [canSearchMembers, setCanSearchMembers] = useState(false)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      fetch('/api/admin?action=overview', { cache: 'no-store' }).then(async (response) => {
        const body = await response.json() as Overview & { error?: string }
        if (!response.ok) throw new Error(body.error ?? 'Could not load dashboard data.')
        return body
      }),
      fetch('/api/admin?action=members', { cache: 'no-store' }).then(async (response) => {
        if (!response.ok) return null
        return await response.json() as { members?: Member[] }
      }).catch(() => null),
    ])
      .then(([data, memberData]) => {
        if (!active) return
        setOverview(data)
        if (memberData?.members) {
          setMembers(memberData.members)
          setCanSearchMembers(true)
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load dashboard data.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const matchingMembers = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (term.length < 2) return []
    return members.filter((member) =>
      `${member.username} ${member.displayName}`.toLowerCase().includes(term),
    ).slice(0, 6)
  }, [members, search])

  const stats = [
    { label: 'Members', value: overview.stats.members },
    { label: 'Active members', value: overview.stats.active },
    { label: 'Profile views', value: overview.stats.views },
    { label: 'Projects', value: overview.stats.projects },
  ]

  return (
    <div className="space-y-7">
      <header>
        <p className="text-xs text-text-3">ETH control</p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-sm text-text-2">The important things, all in one place.</p>
      </header>

      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-sm text-rose-200">{error}</p>}

      <section aria-label="Platform totals" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-eth-bg-2 p-4">
            <p className="text-xs text-text-3">{stat.label}</p>
            <p className="mt-2 font-mono text-2xl tabular-nums">{loading ? '—' : stat.value.toLocaleString('en')}</p>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-border bg-eth-bg-2 p-4">
        <div className="flex items-center gap-2">
          <Search className="size-4 text-text-3" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Find a member</h2>
        </div>
        {canSearchMembers ? (
          <>
            <label className="mt-3 block">
              <span className="sr-only">Search by member name or username</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
                placeholder="Type a name or @username…"
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none placeholder:text-text-3 focus:border-white/25"
              />
            </label>
            {search.trim().length >= 2 && (
              <div className="mt-2 divide-y divide-white/[0.06]">
                {matchingMembers.map((member) => (
                  <Link key={member.id} to="/owner/profiles/$id" params={{ id: member.id }} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-white/[0.04]">
                    <Avatar name={member.displayName} accent="#758DEB" size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{member.displayName}</span>
                      <span className="block font-mono text-[11px] text-text-3">@{member.username}</span>
                    </span>
                    <span className="text-xs text-text-3">Open profile <ArrowUpRight className="ml-1 inline size-3" /></span>
                  </Link>
                ))}
                {matchingMembers.length === 0 && <p className="px-2 py-4 text-xs text-text-3">No members found. Try another name.</p>}
              </div>
            )}
            <p className="mt-2 text-[11px] text-text-3">Search member names and usernames, then open their profile directly.</p>
          </>
        ) : (
          <p className="mt-2 text-xs text-text-3">Member search is not included in your admin access. Use the member tools if you have permission.</p>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Go to a tool</h2>
            <p className="mt-1 text-xs text-text-3">Four useful places to manage ETH.</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { title: 'Members', description: 'Find accounts and manage access.', href: '/owner/members', icon: Users },
            { title: 'Profiles', description: 'Edit a member’s public page.', href: '/owner/profiles', icon: UserRound },
            { title: 'Reports', description: 'Review problems reported by members.', href: '/owner/community', icon: ShieldCheck },
            { title: 'Announcements', description: 'Post updates for everyone.', href: '/owner/announcements', icon: Megaphone },
          ].map((item) => (
            <Link key={item.href} to={item.href as never} className="group rounded-xl border border-border bg-eth-bg-2 p-4 transition-colors hover:border-white/20 hover:bg-white/[.035]">
              <div className="flex items-center justify-between gap-3">
                <item.icon className="size-4 text-text-3" aria-hidden="true" />
                <ArrowUpRight className="size-3.5 text-text-3 transition group-hover:text-foreground" aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-semibold">{item.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-text-3">{item.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-eth-bg-2">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">New members</h2>
            <p className="mt-0.5 text-xs text-text-3">The latest people to join ETH.</p>
          </div>
          <Link to="/owner/members" className="text-xs text-text-2 hover:text-foreground">See all <ArrowUpRight className="ml-1 inline size-3" /></Link>
        </div>
        {loading ? <p className="px-4 py-8 text-sm text-text-3">Loading members…</p> : overview.recent.length ? (
          <ul className="divide-y divide-white/[0.05]">
            {overview.recent.map((member) => (
              <li key={member.id}>
                <Link to="/owner/profiles/$id" params={{ id: member.id }} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/[0.025]">
                  <Avatar name={member.displayName} accent="#758DEB" size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{member.displayName}</span>
                    <span className="block font-mono text-[11px] text-text-3">@{member.username}</span>
                  </span>
                  <span className="text-[11px] text-text-3">{new Date(member.joinedAt).toLocaleDateString('en', { timeZone: 'UTC', month: 'short', day: 'numeric' })}</span>
                  <ArrowUpRight className="size-3.5 text-text-3" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="px-4 py-8 text-sm text-text-3">No member records yet.</p>}
      </section>

      <p className="text-[11px] text-text-3">
        {loading ? 'Loading platform totals…' : `${overview.stats.suspended.toLocaleString('en')} suspended · ${overview.stats.published.toLocaleString('en')} public profiles · ${overview.stats.likes.toLocaleString('en')} likes`}
      </p>
    </div>
  )
}
