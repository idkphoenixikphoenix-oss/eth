import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { AuthShell, Field } from '@/components/eth/auth-shell'
import { RESERVED_ROUTES, SITE } from '@/lib/fixtures'
import { api, jsonBody } from '@/lib/api'

export const Route = createFileRoute('/invite/$token')({
  head: () => ({ meta: [{ title: 'Invitation · ETH' }, { name: 'robots', content: 'noindex' }] }),
  component: Invite,
})
function Invite() {
  const { token } = Route.useParams(); const hasToken = token !== 'code'
  const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState('')
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const normalized = username.trim().toLowerCase()
  const usernameError = !normalized ? '' : !/^[a-z0-9_]{2,20}$/.test(normalized) ? 'Use 2–20 letters, numbers, or underscores.' : RESERVED_ROUTES.includes(normalized) ? 'That name is reserved.' : ''
  const preview = useMemo(() => `${SITE.domain.replace('https://', '')}/${normalized || 'username'}`, [normalized])
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('')
    if (usernameError) { setError(usernameError); return }
    if (password !== confirm) { setError('Passwords do not match.'); return }
    setBusy(true); const form = new FormData(event.currentTarget)
    try {
      await api('/api/auth/register', { method: 'POST', body: jsonBody({ invitation: hasToken ? token : form.get('code'), username: normalized, displayName: form.get('displayName'), email: form.get('email'), password }) })
      window.location.assign('/account')
    } catch (e) { setError(e instanceof Error ? e.message : 'Registration failed.') } finally { setBusy(false) }
  }
  return <AuthShell title="You are invited" subtitle="Claim your name on ETH.">
    <form className="space-y-4" onSubmit={submit}>
      {!hasToken && <Field label="Invitation code" name="code" autoComplete="off" placeholder="Paste your invitation code" required />}
      <div><Field label="Username" name="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" error={usernameError} required /><p className="mt-1.5 font-mono text-[11px] text-text-3">{preview}</p></div>
      <Field label="Display name" name="displayName" autoComplete="name" required />
      <Field label="Email" type="email" name="email" autoComplete="email" required />
      <Field label="Password" type="password" name="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" hint="At least 12 characters." required />
      <Field label="Confirm password" type="password" name="confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      <button type="submit" disabled={busy || Boolean(usernameError) || password.length < 12 || password !== confirm} className="h-10 w-full rounded-lg bg-foreground text-sm font-medium text-background disabled:opacity-40">{busy ? 'Creating account…' : 'Create account'}</button>
    </form>
  </AuthShell>
}
