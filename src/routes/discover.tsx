import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { ArrowUpRight, Search, Shuffle, X } from 'lucide-react'
import { SiteHeader } from '@/components/eth/site-header'
import { SiteFooter } from '@/components/eth/site-footer'
import { Avatar } from '@/components/eth/avatar'
import { BadgeRow } from '@/components/eth/badges'
import { MemberRow } from '@/components/eth/member-row'
import { type Member } from '@/lib/fixtures'
import { cdn } from '@/lib/img'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/discover')({
  head: () => ({ meta: [{ title: 'Discover · ETH' }] }),
  component: Discover,
})

const tabs = [
  { id: 'trending', label: 'Trending' },
  { id: 'recent', label: 'Recently joined' },
  { id: 'liked', label: 'Most liked' },
  { id: 'builders', label: 'Project creators' },
] as const
type Tab = (typeof tabs)[number]['id']

function Discover() {
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [discovery, setDiscovery] = useState({ enabled: true, showNewMembers: true, showFeatured: true, showProjects: true, maxFeatured: 6 })
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('trending')
  const [search, setSearch] = useState('')
  const [lastProfileId, setLastProfileId] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    fetch('/api/members', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load members')
        return await response.json() as { members: Member[]; settings?: { discovery?: typeof discovery } }
      })
      .then((data) => { if (active) { setMembers(data.members); if (data.settings?.discovery) setDiscovery((current) => ({ ...current, ...data.settings!.discovery })) } })
      .catch(() => { if (active) setMembers([]) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const spotlight = discovery.showFeatured ? members.find((m) => m.featured) ?? members[0] : undefined
  const project = discovery.showProjects ? members.flatMap((m) => m.projects.filter((p) => p.featured).map((p) => ({ p, m })))[0] : undefined
  const featuredMembers = members.filter((member) => member.featured).slice(0, discovery.maxFeatured)
  const visibleTabs = tabs.filter((item) => item.id !== 'recent' || discovery.showNewMembers).filter((item) => item.id !== 'builders' || discovery.showProjects)

  if (!discovery.enabled) return <div className="min-h-svh bg-background"><SiteHeader /><main className="mx-auto grid min-h-[60vh] max-w-content place-items-center px-4 text-center"><div><h1 className="text-lg font-medium">Discovery is unavailable</h1><p className="mt-2 text-sm text-text-3">The ETH team has temporarily disabled discovery.</p></div></main><SiteFooter /></div>

  const normalizedSearch = search.trim().toLowerCase()
  const list = members.filter((member) => {
    if (!normalizedSearch) return true
    const searchable = [
      member.username,
      member.displayName,
      member.bio,
      member.status ?? '',
      ...member.badges,
      ...member.projects.flatMap((item) => [item.title, item.summary]),
    ].join(' ').toLowerCase()
    return searchable.includes(normalizedSearch)
  })
  if (tab === 'trending') {
    list.sort((a, b) => b.stats.views + b.stats.likes * 4 - (a.stats.views + a.stats.likes * 4))
  } else if (tab === 'recent') {
    if (!discovery.showNewMembers) list.length = 0
    list.sort((a, b) => b.joined.localeCompare(a.joined))
  } else if (tab === 'liked') {
    list.sort((a, b) => b.stats.likes - a.stats.likes)
  } else {
    list.splice(0, list.length, ...list.filter((member) => member.projects.length > 0))
  }


  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-content flex-1 px-4 py-12 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Discover</h1>
            <p className="mt-1 text-sm text-text-2">Profiles and projects worth a look.</p>
          </div>
          <button type="button" onClick={() => {
              const candidates = members.filter((member) => member.id !== lastProfileId)
              const pool = candidates.length ? candidates : members
              const pick = pool[Math.floor(Math.random() * pool.length)]
              if (pick) setLastProfileId(pick.id)
              if (pick) void navigate({ to: '/$username', params: { username: pick.username } })
            }} disabled={members.length === 0} className="glass inline-flex h-8 items-center gap-2 rounded-md px-3 text-xs text-foreground transition-colors hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40">
            <Shuffle className="size-3.5" aria-hidden="true" /> Next profile
          </button>
        </div>

        <div className="mt-8 grid gap-3 lg:grid-cols-5">
          {spotlight && <Spotlight m={spotlight} />}
          {project && (
            <Link
              to="/$username/projects"
              params={{ username: project.m.username }}
              className="group relative overflow-hidden rounded-xl border border-border lg:col-span-2"
            >
              <img src={cdn(project.p.image, 900)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-70 transition duration-500 group-hover:scale-[1.02] group-hover:opacity-80 motion-reduce:transition-none" />
              <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" />
              <div className="relative flex h-full min-h-56 flex-col justify-end p-5">
                <span className="text-[11px] uppercase tracking-[0.18em] text-text-2">Project spotlight</span>
                <span className="mt-2 text-base font-medium">{project.p.title}</span>
                <span className="mt-1 text-xs text-text-2">{project.p.summary}</span>
                <span className="mt-3 font-mono text-[11px] text-text-3">by @{project.m.username}</span>
              </div>
            </Link>
          )}
        </div>

        <div className="mt-12 grid gap-10 lg:grid-cols-5">
          <section className="lg:col-span-3" aria-labelledby="browse">
            <h2 id="browse" className="sr-only">Browse</h2>
            <label className="relative mb-4 block">
              <span className="sr-only">Search profiles and projects</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-text-3" aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search people, usernames, badges or projects…"
                className="h-11 w-full rounded-xl border border-border bg-white/[0.025] pl-10 pr-10 text-sm outline-none transition placeholder:text-text-3 focus:border-white/25 focus:bg-white/[0.045]"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} aria-label="Clear search" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-3 transition hover:text-foreground">
                  <X className="size-4" />
                </button>
              )}
            </label>
            <div className="flex items-center justify-between gap-3 pb-2 text-[11px] text-text-3">
              <span>{loading ? 'Loading directory…' : `${list.length} ${list.length === 1 ? 'profile' : 'profiles'} found`}</span>
              {normalizedSearch && <span className="truncate">Results for “{search.trim()}”</span>}
            </div>
            <div role="tablist" className="flex gap-4 overflow-x-auto border-b border-border text-sm">
              {visibleTabs.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={cn('-mb-px shrink-0 border-b py-2.5 transition-colors', tab === t.id ? 'border-foreground text-foreground' : 'border-transparent text-text-3 hover:text-text-2')}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="mt-2 divide-y divide-white/[0.05]">
              {loading ? (
                <p className="py-8 text-sm text-text-3">Loading members…</p>
              ) : list.length ? (
                list.map((m) => <MemberRow key={m.id} m={m} />)
              ) : (
                <div className="rounded-xl border border-dashed border-border px-5 py-12 text-center">
                  <Search className="mx-auto size-5 text-text-3" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium">No matching profiles</p>
                  <p className="mt-1 text-xs text-text-3">Try another name, username, badge or project.</p>
                  {search && <button type="button" onClick={() => setSearch('')} className="mt-4 text-xs text-text-2 underline underline-offset-4 transition hover:text-foreground">Clear search</button>}
                </div>
              )}
            </div>
          </section>

          <aside className="space-y-8 lg:col-span-2">
            {discovery.showFeatured && <section aria-labelledby="featured-members">
              <h2 id="featured-members" className="py-2.5 text-sm text-text-2">Featured members</h2>
              <div className="mt-2 divide-y divide-border rounded-xl border border-border bg-eth-bg-2/50 px-3">
                {featuredMembers.map((member) => <MemberRow key={member.id} m={member} />)}
                {!loading && featuredMembers.length === 0 && <p className="py-8 text-center text-xs text-text-3">No featured profiles yet.</p>}
              </div>
            </section>}
            {discovery.showProjects && <section aria-labelledby="builders">
              <h2 id="builders" className="py-2.5 text-sm text-text-2">Building on ETH</h2>
              <div className="mt-2 divide-y divide-border rounded-xl border border-border bg-eth-bg-2/50 px-3">
                {members.filter((member) => member.projects.length > 0).slice(0, 5).map((member) => <MemberRow key={member.id} m={member} />)}
                {!loading && members.every((member) => member.projects.length === 0) && <p className="py-8 text-center text-xs text-text-3">Projects will appear here as members publish them.</p>}
              </div>
            </section>}
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}

function Spotlight({ m }: { m: Member }) {
  return (
    <Link to="/$username" params={{ username: m.username }} className="group relative overflow-hidden rounded-xl border border-border lg:col-span-3">
      {m.background && (
        <img src={cdn(m.background, 1200)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60 transition duration-500 group-hover:scale-[1.02] motion-reduce:transition-none" />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-background via-background/70 to-background/20" />
      <div className="relative flex min-h-56 flex-col justify-between gap-6 p-5 sm:p-6">
        <span className="text-[11px] uppercase tracking-[0.18em] text-text-2">Featured profile</span>
        <div className="flex items-end justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar name={m.displayName} accent={m.accent} size="lg" ring />
            <div className="min-w-0">
              <div className="text-lg font-medium">{m.displayName}</div>
              <div className="font-mono text-xs text-text-3">@{m.username}</div>
              <p className="mt-2 max-w-sm text-sm text-text-2">{m.bio}</p>
              <BadgeRow ids={m.badges} definitions={m.badgeDetails} className="mt-3" compact />
            </div>
          </div>
          <ArrowUpRight className="hidden size-5 shrink-0 text-text-3 transition-colors group-hover:text-foreground sm:block" aria-hidden="true" />
        </div>
      </div>
    </Link>
  )
}
