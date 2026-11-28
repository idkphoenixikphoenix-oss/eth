import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowUpRight, Award, Film, Ticket, UserRound } from 'lucide-react'
import { Avatar } from '@/components/eth/avatar'
import { MEMBERS } from '@/lib/fixtures'

export const Route = createFileRoute('/owner/')({
  component: Dashboard,
})

function Dashboard() {
  const published = MEMBERS.filter((m) => m.visibility === 'public' || m.visibility === 'unlisted')
  const stats = [
    { label: 'Members', value: MEMBERS.length },
    { label: 'Active', value: MEMBERS.filter((m) => m.account === 'active').length },
    { label: 'Suspended', value: MEMBERS.filter((m) => m.account === 'suspended').length },
    { label: 'Published', value: published.length },
    { label: 'Profile views', value: MEMBERS.reduce((n, m) => n + m.stats.views, 0) },
    { label: 'Likes', value: MEMBERS.reduce((n, m) => n + m.stats.likes, 0) },
    { label: 'Projects', value: MEMBERS.reduce((n, m) => n + m.projects.length, 0) },
    { label: 'Invitations', value: 0 },
  ]
  const recent = [...MEMBERS].sort((a, b) => b.joined.localeCompare(a.joined)).slice(0, 5)
  const top = [...MEMBERS].sort((a, b) => b.stats.views - a.stats.views).slice(0, 5)
  const maxViews = top[0]?.stats.views ?? 1

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-0.5 text-sm text-text-2">Everything on ETH at a glance.</p>
      </div>

      <dl className="grid grid-cols-2 overflow-hidden rounded-xl border border-border sm:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label} className={`bg-eth-bg-2 p-4 ${i % 4 !== 3 ? 'sm:border-r' : ''} ${i % 2 === 0 ? 'border-r sm:border-r' : ''} ${i < 4 ? 'border-b' : ''} border-border`}>
            <dt className="text-[11px] text-text-3">{s.label}</dt>
            <dd className="mt-1 font-mono text-xl tabular-nums text-foreground">{s.value.toLocaleString('en')}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-2">
        {[
          { label: 'Generate invite', icon: Ticket },
          { label: 'Create badge', icon: Award },
          { label: 'Edit entrance', icon: Film },
        ].map((a) => (
          <span key={a.label} className="inline-flex h-8 cursor-not-allowed items-center gap-2 rounded-md border border-border px-3 text-xs text-text-3" title="Available in a coming release">
            <a.icon className="size-3.5" aria-hidden="true" /> {a.label}
          </span>
        ))}
        <Link to="/owner/profiles" className="inline-flex h-8 items-center gap-2 rounded-md bg-foreground px-3 text-xs font-medium text-background">
          <UserRound className="size-3.5" aria-hidden="true" /> Open profile editor
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-eth-bg-2">
          <h2 className="border-b border-border px-4 py-3 text-xs font-medium text-text-2">Recent registrations</h2>
          <ul className="divide-y divide-white/[0.05]">
            {recent.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                <Avatar name={m.displayName} accent={m.accent} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{m.displayName}</p>
                  <p className="font-mono text-[11px] text-text-3">@{m.username}</p>
                </div>
                <span className="text-[11px] text-text-3">{new Date(m.joined).toLocaleDateString('en', { timeZone: 'UTC', month: 'short', day: 'numeric' })}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-xl border border-border bg-eth-bg-2">
          <h2 className="border-b border-border px-4 py-3 text-xs font-medium text-text-2">Most viewed profiles</h2>
          <ul className="space-y-3 px-4 py-4">
            {top.map((m) => (
              <li key={m.id}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <Link to="/$username" params={{ username: m.username }} className="inline-flex items-center gap-1 text-foreground hover:underline">
                    @{m.username} <ArrowUpRight className="size-3 text-text-3" aria-hidden="true" />
                  </Link>
                  <span className="font-mono tabular-nums text-text-2">{m.stats.views.toLocaleString('en')}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                  <div className="h-full rounded-full bg-eth" style={{ width: `${(m.stats.views / maxViews) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
