import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { AuthShell, Field } from '@/components/eth/auth-shell'

export const Route = createFileRoute('/login')({
  head: () => ({ meta: [{ title: 'Sign in · ETH' }, { name: 'robots', content: 'noindex' }] }),
  component: Login,
})

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Sign in failed.')
      window.location.assign('/editor')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in failed.')
    } finally { setBusy(false) }
  }

  return <AuthShell title="Sign in" subtitle="Welcome back.">
    <form className="space-y-4" onSubmit={submit}>
      <Field label="Email" type="email" name="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required />
      <Field label="Password" type="password" name="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required />
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button type="submit" disabled={busy} className="h-10 w-full rounded-lg bg-foreground text-sm font-medium text-background disabled:opacity-40">
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
    <p className="mt-3 text-center text-xs text-text-3"><Link to="/forgot-password" className="text-text-2 hover:text-foreground">Forgot your password?</Link></p>
    <p className="mt-4 text-center text-xs text-text-3">
      Have an invitation? <Link to="/invite/$token" params={{ token: 'code' }} className="text-text-2 hover:text-foreground">Redeem it</Link>
    </p>
  </AuthShell>
}
