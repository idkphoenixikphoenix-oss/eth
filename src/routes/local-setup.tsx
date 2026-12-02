import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { AuthShell, Field, Notice } from '@/components/eth/auth-shell'

export const Route = createFileRoute('/local-setup')({
  head: () => ({ meta: [{ title: 'Local owner setup · ETH' }, { name: 'robots', content: 'noindex' }] }),
  component: LocalSetup,
})

function LocalSetup() {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (password !== confirm) { setError('Passwords do not match.'); return }
    setBusy(true)
    try {
      const response = await fetch('/api/auth/local-setup', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'idkphoenixikphoenix@gmail.com', password }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Local setup failed.')
      window.location.assign('/owner')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Local setup failed.')
    } finally { setBusy(false) }
  }

  return <AuthShell title="Set up local owner" subtitle="Create the owner login for this local development database." footer={<Link to="/login" className="text-text-2 hover:text-foreground">Back to sign in</Link>}>
    <div className="space-y-4">
      <Notice>This creates jack as the primary owner in this local database only. It does not change staging or production. Setup works once, while the local account tables are empty.</Notice>
      <p className="text-xs text-text-2">Owner email: <span className="text-foreground">idkphoenixikphoenix@gmail.com</span></p>
      <form className="space-y-4" onSubmit={submit}>
        <Field label="New local password" type="password" name="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" minLength={12} maxLength={256} required hint="At least 12 characters. This password is only for your local database." />
        <Field label="Confirm password" type="password" name="confirm" value={confirm} onChange={event => setConfirm(event.target.value)} autoComplete="new-password" minLength={12} maxLength={256} required />
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <button type="submit" disabled={busy} className="h-10 w-full rounded-lg bg-foreground text-sm font-medium text-background disabled:opacity-40">{busy ? 'Creating owner…' : 'Create local owner'}</button>
      </form>
    </div>
  </AuthShell>
}
