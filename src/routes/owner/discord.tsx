import { useCallback, useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Link2, RefreshCw, Unlink } from 'lucide-react'
import { discordPublicBadges } from '@/lib/discord-identity'

export const Route = createFileRoute('/owner/discord')({ component: DiscordManagement })

type MemberRow = {
  id: string
  username: string
  displayName: string
  discordId: string | null
  discordUsername: string | null
  globalName: string | null
  avatarUrl: string | null
  publicFlags: number | null
  verified: boolean | null
  presenceStatus: string | null
  lastSyncedAt: string | null
  presenceUpdatedAt: string | null
}

function DiscordManagement() {
  const [members, setMembers] = useState<MemberRow[]>([])
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/admin?action=members', { cache: 'no-store' })
      const body = await response.json() as { members?: MemberRow[]; error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Could not load ETH members.')
      setMembers(body.members ?? [])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load ETH members.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetch('/api/admin?action=members', { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json() as { members?: MemberRow[]; error?: string }
        if (!response.ok) throw new Error(body.error ?? 'Could not load ETH members.')
        return body.members ?? []
      })
      .then((rows) => { if (active) setMembers(rows) })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load ETH members.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function mutate(member: MemberRow, action: 'link' | 'resync' | 'unlink') {
    setBusy(member.id)
    setError('')
    setNotice('')
    try {
      const value = inputs[member.id]?.trim()
      if (action === 'link' && !value) throw new Error('Enter a Discord user ID or exact guild username.')
      const response = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action,
          profileId: member.id,
          ...(action === 'link' ? (/^\d{17,20}$/.test(value ?? '') ? { discordId: value } : { username: value }) : {}),
          ...(action === 'resync' && member.discordId ? { discordId: member.discordId } : {}),
        }),
      })
      const body = await response.json() as { error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Discord identity update failed.')
      setNotice(action === 'unlink' ? `Unlinked Discord from @${member.username}.` : `Discord identity updated for @${member.username}.`)
      setInputs((current) => ({ ...current, [member.id]: '' }))
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Discord identity update failed.')
    } finally {
      setBusy(null)
    }
  }

  return <div className="space-y-7">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="font-mono text-[10px] uppercase tracking-[.2em] text-text-3">Owner tools / Identity</p><h1 className="mt-2 text-xl font-semibold">Discord management</h1><p className="mt-2 max-w-xl text-sm text-text-2">Link an ETH profile to a Discord account by user ID or an exact username found in the configured guild. Discord does not support global username search.</p></div>
      <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs hover:bg-white/[.05] disabled:opacity-50"><RefreshCw className="size-3.5" /> Refresh</button>
    </header>
    {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-sm text-rose-200">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-sm text-emerald-200">{notice}</p>}
    <section className="glass overflow-hidden rounded-2xl">
      {loading ? <p className="p-6 text-sm text-text-3">Loading members…</p> : members.length === 0 ? <p className="p-6 text-sm text-text-3">No ETH profiles found in the database.</p> : <ul className="divide-y divide-white/[.06]">
        {members.map((member) => <li key={member.id} className="space-y-3 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            {member.avatarUrl ? <img src={member.avatarUrl} alt="" className="size-10 rounded-full object-cover" /> : <div className="grid size-10 place-items-center rounded-full bg-white/[.06] text-sm">{member.displayName.slice(0,1).toUpperCase()}</div>}
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{member.displayName}</p><p className="font-mono text-xs text-text-3">@{member.username}</p></div>
            <span className="rounded-full border border-border px-2 py-1 text-[10px] text-text-2">{member.presenceStatus ?? 'not linked'}</span>
          </div>
          {member.discordId ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-black/10 px-3 py-2">
            <div className="min-w-0"><p className="truncate text-xs">Discord · @{member.discordUsername}</p><p className="font-mono text-[10px] text-text-3">{member.discordId}{member.verified ? ' · bot verified' : ''}</p><div className="mt-1 flex flex-wrap gap-1">{discordPublicBadges(member.publicFlags ?? 0).map((badge) => <span key={badge} className="rounded-full border border-indigo-400/20 px-1.5 py-0.5 text-[9px] text-indigo-200">{badge}</span>)}{!member.publicFlags && <span className="text-[10px] text-text-3">No public profile badges detected</span>}</div></div>
            <div className="flex gap-2"><button type="button" disabled={busy === member.id} onClick={() => void mutate(member,'resync')} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2 text-xs"><RefreshCw className="size-3" /> Resync</button><button type="button" disabled={busy === member.id} onClick={() => void mutate(member,'unlink')} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-rose-400/20 px-2 text-xs text-rose-200"><Unlink className="size-3" /> Unlink</button></div>
          </div> : <p className="text-xs text-text-3">No Discord account linked.</p>}
          <div className="flex flex-col gap-2 sm:flex-row"><input value={inputs[member.id] ?? ''} onChange={(event) => { const value = event.currentTarget.value; setInputs((current) => ({ ...current, [member.id]: value })) }} placeholder="Discord user ID or exact guild username" className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-black/20 px-3 text-xs outline-none focus:border-white/20" /><button type="button" disabled={busy === member.id || !inputs[member.id]?.trim()} onClick={() => void mutate(member,'link')} className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-foreground px-3 text-xs font-medium text-background disabled:opacity-50"><Link2 className="size-3.5" /> {busy === member.id ? 'Working…' : 'Link Discord'}</button></div>
          {member.presenceUpdatedAt && <p className="text-[10px] text-text-3">Presence last received {new Date(member.presenceUpdatedAt).toLocaleString()}</p>}
          {member.discordId && !member.presenceUpdatedAt && <p className="text-[10px] text-text-3">Presence has not synced yet. The Discord Gateway service must be running with Presence Intent enabled.</p>}
        </li>)}
      </ul>}
    </section>
  </div>
}
