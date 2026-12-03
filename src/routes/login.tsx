import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { AuthShell, Field } from '@/components/eth/auth-shell'
import { api, jsonBody } from '@/lib/api'

export const Route = createFileRoute('/login')({
  head: () => ({ meta: [{ title: 'Sign in · ETH' }, { name: 'robots', content: 'noindex' }] }),
  component: Login,
})

function Login() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setBusy(true)
    const form = new FormData(event.currentTarget)
    try {
      await api('/api/auth/login', { method: 'POST', body: jsonBody({ email: form.get('email'), password: form.get('password') }) })
      await navigate({ to: '/account' })
    } catch (e) { setError(e instanceof Error ? e.message : 'Sign in failed.') } finally { setBusy(false) }
  }
  return <AuthShell title="Sign in" subtitle="Members only." footer={<>Have an invitation? <Link to="/invite/$token" params={{ token: 'code' }} className="text-text-2 hover:text-foreground">Redeem it</Link></>}>
    <form className="space-y-4" onSubmit={submit}>
      <Field label="Email" type="email" name="email" autoComplete="email" required />
      <Field label="Password" type="password" name="password" autoComplete="current-password" required />
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      <button type="submit" disabled={busy} className="h-10 w-full rounded-lg bg-foreground text-sm font-medium text-background disabled:opacity-50">{busy ? 'Signing in…' : 'Sign in'}</button>
      <p className="text-xs text-text-3">Forgot your password? Contact an ETH owner to issue a secure temporary credential.</p>
    </form>
  </AuthShell>
}
