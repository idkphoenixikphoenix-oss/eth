import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { AuthShell, Field } from '@/components/eth/auth-shell'
import { RESERVED_ROUTES, SITE } from '@/lib/fixtures'

export const Route = createFileRoute('/invite/$token')({
  head: () => ({ meta: [{ title: 'Invitation · ETH' }, { name: 'robots', content: 'noindex' }] }),
  component: Invite,
})

function usernameError(u: string) {
  if (!u) return undefined
  if (!/^[a-z0-9_]+$/.test(u)) return 'Use letters, numbers and underscores.'
  if (u.length < 2 || u.length > 20) return 'Between 2 and 20 characters.'
  if (RESERVED_ROUTES.includes(u)) return 'That name is reserved.'
  return undefined
}

function Invite() {
  const { token } = Route.useParams()
  const hasToken = token !== 'code'
  const [code, setCode] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const normalized = username.trim().toLowerCase()
  const uErr = usernameError(normalized)
  const pwErr = pw2 && pw !== pw2 ? 'Passwords do not match.' : undefined
  const preview = useMemo(() => `${SITE.domain.replace('https://', '')}/${normalized || 'username'}`, [normalized])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (uErr) return setError(uErr)
    if (pwErr) return setError(pwErr)
    setBusy(true)
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          invitation: hasToken ? token : code,
          username: normalized,
          displayName: displayName.trim() || normalized,
          email, password: pw,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Account creation failed.')
      window.location.assign('/editor')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Account creation failed.')
    } finally { setBusy(false) }
  }

  return <AuthShell title="You are invited" subtitle="Claim your name on ETH.">
    <form className="space-y-4" onSubmit={submit}>
      {!hasToken && <Field label="Invitation code" name="code" value={code} onChange={e=>setCode(e.target.value)} autoComplete="off" placeholder="ETH-XXXXXXXXXXXX" required />}
      <div>
        <Field label="Username" name="username" value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username" error={uErr} required />
        <p className="mt-1.5 font-mono text-[11px] text-text-3">{preview}</p>
      </div>
      <Field label="Display name" name="displayName" value={displayName} onChange={e=>setDisplayName(e.target.value)} autoComplete="nickname" />
      <Field label="Email" type="email" name="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required />
      <Field label="Password" type="password" name="password" value={pw} onChange={e=>setPw(e.target.value)} autoComplete="new-password" hint="At least 12 characters." required />
      <Field label="Confirm password" type="password" name="confirm" value={pw2} onChange={e=>setPw2(e.target.value)} autoComplete="new-password" error={pwErr} required />
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button type="submit" disabled={busy || !!uErr || !!pwErr} className="h-10 w-full rounded-lg bg-foreground text-sm font-medium text-background disabled:opacity-40">
        {busy ? 'Creating account…' : 'Create account'}
      </button>
    </form>
  </AuthShell>
}
