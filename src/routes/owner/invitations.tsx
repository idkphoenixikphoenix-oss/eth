import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

type Invitation = {
  id: string; recipient_email: string | null; expires_at: string | null
  max_uses: number; uses: number; revoked_at: string | null
  created_at: string; creator_email: string | null
}
export const Route = createFileRoute('/owner/invitations')({ component: Invitations })

async function request(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init, credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...init?.headers },
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Request failed.')
  return data
}

function Invitations() {
  const [rows, setRows] = useState<Invitation[]>([])
  const [codes, setCodes] = useState<string[]>([])
  const [email, setEmail] = useState('')
  const [count, setCount] = useState('1')
  const [uses, setUses] = useState('1')
  const [days, setDays] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function refresh() {
    const data = await request('/api/invitations')
    setRows(data.invitations ?? [])
  }
  useEffect(() => {
    let active = true
    void request('/api/invitations')
      .then((data) => { if (active) setRows(data.invitations ?? []) })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load invitations.') })
    return () => { active = false }
  }, [])

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError(''); setCodes([])
    try {
      const data = await request('/api/invitations', {
        method: 'POST', body: JSON.stringify({ email, count, maxUses: uses, days }),
      })
      setCodes(data.codes ?? [])
      await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create invitations.') }
    finally { setBusy(false) }
  }

  async function revoke(id: string) {
    setError('')
    try {
      await request('/api/invitations', { method: 'DELETE', body: JSON.stringify({ id }) })
      await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not revoke invitation.') }
  }

  return <div className="space-y-5">
    <header>
      <h1 className="text-2xl font-semibold">Invitations</h1>
      <p className="mt-1 text-sm text-text-2">Create invitation codes, track usage and revoke unused codes.</p>
    </header>
    <form onSubmit={create} className="grid gap-3 rounded-xl border border-border bg-eth-bg-2 p-4 sm:grid-cols-2">
      <label className="text-xs text-text-2">Recipient email (optional)<input type="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"/></label>
      <label className="text-xs text-text-2">Number of codes<input type="number" min="1" max="20" value={count} onChange={e=>setCount(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"/></label>
      <label className="text-xs text-text-2">Uses per code<input type="number" min="1" max="100" value={uses} onChange={e=>setUses(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"/></label>
      <label className="text-xs text-text-2">Expires in days (optional)<input type="number" min="1" max="365" value={days} onChange={e=>setDays(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"/></label>
      <button disabled={busy} className="h-10 rounded-lg bg-foreground px-3 text-sm font-medium text-background disabled:opacity-50 sm:col-span-2">{busy ? 'Generating…' : 'Generate invitations'}</button>
    </form>
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    {codes.length > 0 && <section className="rounded-xl border border-amber-300/30 p-4">
      <p className="text-sm font-medium">Copy these codes now. They are only shown once.</p>
      <pre className="mt-3 whitespace-pre-wrap break-all font-mono text-sm">{codes.join('\n')}</pre>
      <button onClick={()=>void navigator.clipboard.writeText(codes.join('\n'))} className="mt-3 text-xs underline">Copy all codes</button>
      <button onClick={()=>setCodes([])} className="ml-4 mt-3 text-xs underline">Dismiss</button>
    </section>}
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[650px] text-left text-sm">
        <thead className="border-b border-border text-xs text-text-3"><tr>{['Recipient','Usage','Expires','Created by','Status',''].map(x=><th key={x} className="px-3 py-3 font-normal">{x}</th>)}</tr></thead>
        <tbody className="divide-y divide-white/5">
          {rows.map(i=><tr key={i.id}>
            <td className="px-3 py-3">{i.recipient_email || 'Anyone with code'}</td>
            <td className="px-3 py-3">{i.uses}/{i.max_uses}</td>
            <td className="px-3 py-3">{i.expires_at ? new Date(i.expires_at).toLocaleDateString() : 'Never'}</td>
            <td className="px-3 py-3">{i.creator_email || '—'}</td>
            <td className="px-3 py-3">{i.revoked_at ? 'Revoked' : i.uses >= i.max_uses ? 'Used' : 'Available'}</td>
            <td className="px-3 py-3">{!i.revoked_at && i.uses < i.max_uses && <button onClick={()=>void revoke(i.id)} className="text-xs text-red-300 underline">Revoke</button>}</td>
          </tr>)}
          {!rows.length && <tr><td colSpan={6} className="p-8 text-center text-text-3">No invitations yet.</td></tr>}
        </tbody>
      </table>
    </div>
  </div>
}
