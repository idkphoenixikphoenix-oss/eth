import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { Avatar } from '@/components/eth/avatar'
import { MEMBERS } from '@/lib/fixtures'
import { StatePill } from '@/components/eth/state-pill'

export const Route = createFileRoute('/owner/profiles/')({
  component: () => (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Profiles</h1>
        <p className="mt-0.5 text-sm text-text-2">Pick a profile to edit. Only owners can change profile content.</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {MEMBERS.map((m) => (
          <li key={m.id}>
            <Link to="/owner/profiles/$id" params={{ id: m.id }} className="group flex items-center gap-3 rounded-xl border border-border bg-eth-bg-2 p-3 transition-colors hover:border-white/15">
              <Avatar name={m.displayName} accent={m.accent} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{m.displayName}</p>
                <p className="font-mono text-[11px] text-text-3">@{m.username} · {m.layout}</p>
              </div>
              <StatePill value={m.visibility} />
              <ArrowRight className="size-4 text-text-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  ),
})
