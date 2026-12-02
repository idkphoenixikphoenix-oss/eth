import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Avatar } from '@/components/eth/avatar'
import { StatePill } from '@/components/eth/state-pill'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/owner/members')({ component: OwnerMembers })

const states = ['all', 'active', 'suspended', 'disabled'] as const
type AccountState = (typeof states)[number]
type OwnerMember = {
  id: string
  username: string
  displayName: string
  joinedAt: string
  accountState: Exclude<AccountState, 'all'>
  visibility: string
  badges: string[]
}

function OwnerMembers() {
  const [members, setMembers] = useState<OwnerMember[]>([])
  const [q, setQ] = useState('')
  const [state, setState] = useState<AccountState>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/admin?action=members', { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json() as { members?: OwnerMember[]; error?: string }
        if (!response.ok) throw new Error(body.error ?? 'Could not load members.')
        return body.members ?? []
      })
      .then((rows) => { if (active) setMembers(rows) })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load members.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const rows = useMemo(() => {
    const search = q.trim().toLowerCase()
    return members.filter((member) =>
      (state === 'all' || member.accountState === state) &&
      (!search || `${member.username} ${member.displayName}`.toLowerCase().includes(search)),
    )
  }, [members, q, state])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Members</h1>
        <p className="mt-0.5 text-sm text-text-2">Live member records from the database.</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative w-full max-w-xs">
          <span className="sr-only">Search members</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-3" aria-hidden="true" />
          <input value={q} onChange={(event) => setQ(event.currentTarget.value)} placeholder="Search username or name" className="h-9 w-full rounded-lg border border-border bg-eth-bg-2 pr-3 pl-9 text-sm outline-none placeholder:text-text-3 focus:border-white/20" />
        </label>
        <div className="flex rounded-lg border border-border p-0.5 text-xs" role="group" aria-label="Account state">
          {states.map((value) => (
            <button key={value} type="button" aria-pressed={state === value} onClick={() => setState(value)} className={cn('rounded-md px-2.5 py-1 capitalize transition-colors', state === value ? 'bg-white/[0.08] text-foreground' : 'text-text-3 hover:text-text-2')}>
              {value}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-sm text-rose-200">{error}</p>}
      <div className="overflow-x-auto rounded-xl border border-border bg-eth-bg-2">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-border text-[11px] text-text-3">
            <tr><th className="px-4 py-2.5 font-normal">Member</th><th className="px-4 py-2.5 font-normal">Joined</th><th className="px-4 py-2.5 font-normal">Account</th><th className="px-4 py-2.5 font-normal">Profile</th><th className="px-4 py-2.5 font-normal">Badges</th><th className="px-4 py-2.5 font-normal"><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {rows.map((member) => (
              <tr key={member.id} className="transition-colors hover:bg-white/[0.02]">
                <td className="px-4 py-2.5"><div className="flex items-center gap-3"><Avatar name={member.displayName} accent="#758DEB" size="sm" /><div><p className="text-sm">{member.displayName}</p><p className="font-mono text-[11px] text-text-3">@{member.username}</p></div></div></td>
                <td className="px-4 py-2.5 text-xs text-text-2">{new Date(member.joinedAt).toLocaleDateString('en', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })}</td>
                <td className="px-4 py-2.5"><StatePill value={member.accountState} /></td>
                <td className="px-4 py-2.5"><StatePill value={member.visibility} /></td>
                <td className="px-4 py-2.5 font-mono text-xs text-text-2">{member.badges.length}</td>
                <td className="px-4 py-2.5 text-right"><Link to="/owner/profiles/$id" params={{ id: member.id }} className="rounded-md border border-border px-2.5 py-1 text-xs text-text-2 hover:border-white/15 hover:text-foreground">Edit</Link></td>
              </tr>
            ))}
            {!loading && rows.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-text-3">No members match.</td></tr>}
            {loading && <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-text-3">Loading members…</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
