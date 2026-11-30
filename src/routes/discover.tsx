import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { ArrowUpRight, Shuffle } from 'lucide-react'
import { SiteHeader } from '@/components/eth/site-header'
import { SiteFooter } from '@/components/eth/site-footer'
import { Avatar } from '@/components/eth/avatar'
import { BadgeRow } from '@/components/eth/badges'
import { MemberRow } from '@/components/eth/member-row'
import { COLLECTIONS, type Member } from '@/lib/fixtures'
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
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('trending')
  useEffect(() => {
    let active = true
    fetch('/api/members', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load members')
        return await response.json() as { members: Member[] }
      })
      .then((data) => { if (active) setMembers(data.members) })
      .catch(() => { if (active) setMembers([]) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const [profileIndex, setProfileIndex] = useState(0)
  const spotlight = members.find((m) => m.featured) ?? members[0]
  const project = members.flatMap((m) => m.projects.filter((p) => p.featured).map((p) => ({ p, m })))[0]

  const list = [...members]
  if (tab === 'trending') {
    list.sort((a, b) => b.stats.views + b.stats.likes * 4 - (a.stats.views + a.stats.likes * 4))
  } else if (tab === 'recent') {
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
              const pick = members[profileIndex % Math.max(members.length, 1)]
              setProfileIndex((index) => index + 1)
              if (pick) void navigate({ to: '/$username', params: { username: pick.username } })
            }} className="glass inline-flex h-8 items-center gap-2 rounded-md px-3 text-xs text-foreground transition-colors hover:bg-white/[0.08]">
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
            <div role="tablist" className="flex gap-4 overflow-x-auto border-b border-border text-sm">
              {tabs.map((t) => (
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
              {loading ? <p className="py-8 text-sm text-text-3">Loading members…</p> : list.map((m) => <MemberRow key={m.id} m={m} />)}
            </div>
          </section>

          <aside className="lg:col-span-2" aria-labelledby="collections">
            <h2 id="collections" className="py-2.5 text-sm text-text-2">Collections</h2>
            <ul className="mt-2 space-y-2">
              {COLLECTIONS.map((c) => {
                const ms = c.members.map((u) => members.find((m) => m.username === u)).filter(Boolean) as Member[]
                return (
                  <li key={c.id} className="rounded-xl border border-border bg-eth-bg-2/60 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{c.name}</span>
                      <div className="flex -space-x-2">
                        {ms.map((m) => <Avatar key={m.id} name={m.displayName} accent={m.accent} size="xs" className="ring-2 ring-eth-bg-2" />)}
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-text-3">{c.description}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {ms.map((m) => (
                        <Link key={m.id} to="/$username" params={{ username: m.username }} className="rounded-md border border-border px-2 py-1 font-mono text-[11px] text-text-2 hover:border-white/15 hover:text-foreground">
                          @{m.username}
                        </Link>
                      ))}
                    </div>
                  </li>
                )
              })}
            </ul>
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
        <span className="text-[11px] uppercase tracking-[0.18em] text-text-2">Profile of the day</span>
        <div className="flex items-end justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar name={m.displayName} accent={m.accent} size="lg" ring />
            <div className="min-w-0">
              <div className="text-lg font-medium">{m.displayName}</div>
              <div className="font-mono text-xs text-text-3">@{m.username}</div>
              <p className="mt-2 max-w-sm text-sm text-text-2">{m.bio}</p>
              <BadgeRow ids={m.badges} className="mt-3" compact />
            </div>
          </div>
          <ArrowUpRight className="hidden size-5 shrink-0 text-text-3 transition-colors group-hover:text-foreground sm:block" aria-hidden="true" />
        </div>
      </div>
    </Link>
  )
}
