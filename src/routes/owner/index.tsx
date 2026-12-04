import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowUpRight, UserRound } from 'lucide-react'
import { Avatar } from '@/components/eth/avatar'

export const Route = createFileRoute('/owner/')({ component: Dashboard })

type Overview = {
  stats: { members: number; active: number; suspended: number; published: number; views: number; likes: number; projects: number }
  recent: { id: string; username: string; displayName: string; joinedAt: string }[]
}

const empty: Overview = {
  stats: { members: 0, active: 0, suspended: 0, published: 0, views: 0, likes: 0, projects: 0 },
  recent: [],
}

function Dashboard() {
  const [overview, setOverview] = useState<Overview>(empty)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/admin?action=overview', { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json() as Overview & { error?: string }
        if (!response.ok) throw new Error(body.error ?? 'Could not load dashboard data.')
        return body
      })
      .then((data) => { if (active) setOverview(data) })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load dashboard data.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const stats = [
    { label: 'Members', value: overview.stats.members },
    { label: 'Active', value: overview.stats.active },
    { label: 'Suspended', value: overview.stats.suspended },
    { label: 'Published', value: overview.stats.published },
    { label: 'Profile views', value: overview.stats.views },
    { label: 'Likes', value: overview.stats.likes },
    { label: 'Projects', value: overview.stats.projects },
  ]

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-0.5 text-sm text-text-2">Live ETH database overview.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-sm text-rose-200">{error}</p>}
      <dl className="grid grid-cols-2 overflow-hidden rounded-xl border border-border sm:grid-cols-4">
        {stats.map((stat, index) => (
          <div key={stat.label} className={`border-border bg-eth-bg-2 p-4 ${index % 2 === 0 ? 'border-r' : ''} ${index < 4 ? 'border-b' : ''} sm:border-r`}>
            <dt className="text-[11px] text-text-3">{stat.label}</dt>
            <dd className="mt-1 font-mono text-xl tabular-nums text-foreground">{loading ? '—' : stat.value.toLocaleString('en')}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <Link to="/owner/profiles" className="inline-flex h-8 items-center gap-2 rounded-md bg-foreground px-3 text-xs font-medium text-background">
          <UserRound className="size-3.5" aria-hidden="true" /> Open profile editor
        </Link>
        <Link to="/owner/discord" className="inline-flex h-8 items-center gap-2 rounded-md border border-border px-3 text-xs text-text-2 hover:text-foreground">
          Manage Discord identities <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
      <section className="space-y-3">
        <div><h2 className="text-sm font-medium">Quick access</h2><p className="mt-1 text-xs text-text-3">Jump directly into the tools you use to run ETH.</p></div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { title: 'Member management', description: 'Search accounts, review status and manage access.', href: '/owner/members' },
            { title: 'Profile management', description: 'Review and update member profiles.', href: '/owner/profiles' },
            { title: 'Reports & moderation', description: 'Review reports and moderation decisions.', href: '/owner/community' },
            { title: 'Member appeals', description: 'Review appeals and send member-facing decisions.', href: '/owner/appeals' },
            { title: 'Announcements', description: 'Publish platform updates and scheduled notices.', href: '/owner/announcements' },
            { title: 'Platform analytics', description: 'Inspect member growth and engagement.', href: '/owner/tools/analytics' },
            { title: 'Audit log', description: 'Review administrative actions and changes.', href: '/owner/tools/audit' },
            { title: 'Media library', description: 'Inspect stored assets and manage uploads.', href: '/owner/tools/media' },
            { title: 'Platform appearance', description: 'Tune the global visual experience.', href: '/owner/tools/appearance' },
            { title: 'Integrations', description: 'Check Discord, presence, music and storage.', href: '/owner/tools/integrations' },
            { title: 'Community discovery', description: 'Configure featured members and discovery.', href: '/owner/tools/discovery' },
          ].map(item => <Link key={item.href} to={item.href as never} className="group rounded-xl border border-border bg-eth-bg-2 p-4 transition-colors hover:border-white/20 hover:bg-white/[.035]"><div className="flex items-center justify-between gap-3"><p className="text-sm font-medium">{item.title}</p><ArrowUpRight className="size-3.5 text-text-3 transition group-hover:text-foreground" /></div><p className="mt-1.5 text-xs leading-relaxed text-text-3">{item.description}</p></Link>)}
        </div>
      </section>
      <section className="rounded-xl border border-border bg-eth-bg-2">
        <h2 className="border-b border-border px-4 py-3 text-xs font-medium text-text-2">Recent registrations</h2>
        {loading ? <p className="px-4 py-8 text-sm text-text-3">Loading records…</p> : overview.recent.length ? (
          <ul className="divide-y divide-white/[0.05]">
            {overview.recent.map((member) => (
              <li key={member.id} className="flex items-center gap-3 px-4 py-2.5">
                <Avatar name={member.displayName} accent="#758DEB" size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{member.displayName}</p>
                  <p className="font-mono text-[11px] text-text-3">@{member.username}</p>
                </div>
                <span className="text-[11px] text-text-3">{new Date(member.joinedAt).toLocaleDateString('en', { timeZone: 'UTC', month: 'short', day: 'numeric' })}</span>
              </li>
            ))}
          </ul>
        ) : <p className="px-4 py-8 text-sm text-text-3">No member records yet.</p>}
      </section>
    </div>
  )
}
