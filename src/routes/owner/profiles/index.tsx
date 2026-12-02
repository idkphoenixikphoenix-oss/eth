import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, Search } from 'lucide-react'
import { Avatar } from '@/components/eth/avatar'
import { StatePill } from '@/components/eth/state-pill'

export const Route = createFileRoute('/owner/profiles/')({ component: ProfileList })
type ProfileRow = { id: string; username: string; displayName: string; visibility: string; accountState: string; badges: string[] }
function ProfileList() {
  const [members, setMembers] = useState<ProfileRow[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    fetch('/api/admin?action=members', { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json() as { members?: ProfileRow[]; error?: string }
        if (!response.ok) throw new Error(body.error ?? 'Could not load profiles.')
        return body.members ?? []
      })
      .then((rows) => { if (active) setMembers(rows) })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load profiles.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const search = query.trim().toLowerCase()
  const filtered = members.filter((member) => !search || `${member.username} ${member.displayName}`.toLowerCase().includes(search))
  return <div className="space-y-6">
    <div><h1 className="text-lg font-semibold tracking-tight">Profiles</h1><p className="mt-0.5 text-sm text-text-2">Edit profile content, appearance, links, projects, music, and visibility.</p></div>
    <label className="relative block w-full max-w-xs"><span className="sr-only">Search profiles</span><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-3" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search username or name" className="h-9 w-full rounded-lg border border-border bg-eth-bg-2 pr-3 pl-9 text-sm outline-none focus:border-white/20" /></label>
    {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-sm text-rose-200">{error}</p>}
    {loading ? <p className="py-10 text-center text-sm text-text-3">Loading profiles…</p> : <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {filtered.map((member) => <li key={member.id}><Link to="/owner/profiles/$id" params={{ id: member.id }} className="group flex items-center gap-3 rounded-xl border border-border bg-eth-bg-2 p-3 transition-colors hover:border-white/15"><Avatar name={member.displayName} accent="#758DEB" size="md" /><div className="min-w-0 flex-1"><p className="truncate text-sm">{member.displayName}</p><p className="font-mono text-[11px] text-text-3">@{member.username} · {member.badges.length} badges</p></div><StatePill value={member.visibility} /><ArrowRight className="size-4 text-text-3 transition-transform group-hover:translate-x-0.5" /></Link></li>)}
      {filtered.length === 0 && <li className="col-span-full rounded-xl border border-border px-4 py-10 text-center text-sm text-text-3">No profiles found.</li>}
    </ul>}
  </div>
}
