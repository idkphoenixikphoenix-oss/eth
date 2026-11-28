import { createFileRoute, Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Avatar } from '@/components/eth/avatar'
import { MEMBERS, type Member } from '@/lib/fixtures'
import { StatePill } from '@/components/eth/state-pill'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/owner/members')({
  component: OwnerMembers,
})

const states = ['all', 'active', 'suspended', 'disabled'] as const

function OwnerMembers() {
  const [q, setQ] = useState('')
  const [state, setState] = useState<(typeof states)[number]>('all')
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return MEMBERS.filter((m: Member) => (state === 'all' || m.account === state) && (!s || `${m.username} ${m.displayName} ${m.email}`.toLowerCase().includes(s)))
  }, [q, state])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Members</h1>
        <p className="mt-0.5 text-sm text-text-2">Accounts, profile state and invitation source.</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative w-full max-w-xs">
          <span className="sr-only">Search members</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-3" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search username, name or email" className="h-9 w-full rounded-lg border border-border bg-eth-bg-2 pr-3 pl-9 text-sm outline-none placeholder:text-text-3 focus:border-white/20" />
        </label>
        <div className="flex rounded-lg border border-border p-0.5 text-xs" role="group" aria-label="Account state">
          {states.map((s) => (
            <button key={s} type="button" aria-pressed={state === s} onClick={() => setState(s)} className={cn('rounded-md px-2.5 py-1 capitalize transition-colors', state === s ? 'bg-white/[0.08] text-foreground' : 'text-text-3 hover:text-text-2')}>
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-eth-bg-2">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-border text-[11px] text-text-3">
            <tr>
              <th className="px-4 py-2.5 font-normal">Member</th>
              <th className="px-4 py-2.5 font-normal">Email</th>
              <th className="px-4 py-2.5 font-normal">Joined</th>
              <th className="px-4 py-2.5 font-normal">Account</th>
              <th className="px-4 py-2.5 font-normal">Profile</th>
              <th className="px-4 py-2.5 font-normal">Badges</th>
              <th className="px-4 py-2.5 font-normal"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {rows.map((m) => (
              <tr key={m.id} className="transition-colors hover:bg-white/[0.02]">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    <Avatar name={m.displayName} accent={m.accent} size="sm" />
                    <div>
                      <p className="text-sm">{m.displayName}</p>
                      <p className="font-mono text-[11px] text-text-3">@{m.username}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-2.5 font-mono text-xs text-text-2">{m.email}</td>
                <td className="px-4 py-2.5 text-xs text-text-2">{new Date(m.joined).toLocaleDateString('en', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })}</td>
                <td className="px-4 py-2.5"><StatePill value={m.account} /></td>
                <td className="px-4 py-2.5"><StatePill value={m.visibility} /></td>
                <td className="px-4 py-2.5 font-mono text-xs text-text-2">{m.badges.length}</td>
                <td className="px-4 py-2.5 text-right">
                  <Link to="/owner/profiles/$id" params={{ id: m.id }} className="rounded-md border border-border px-2.5 py-1 text-xs text-text-2 hover:border-white/15 hover:text-foreground">
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-sm text-text-3">No members match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
