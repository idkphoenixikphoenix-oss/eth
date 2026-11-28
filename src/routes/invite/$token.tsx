import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { AuthShell, Field, Notice } from '@/components/eth/auth-shell'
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
  const [username, setUsername] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const normalized = username.trim().toLowerCase()
  const uErr = usernameError(normalized)
  const pwErr = pw2 && pw !== pw2 ? 'Passwords do not match.' : undefined
  const preview = useMemo(() => `${SITE.domain.replace('https://', '')}/${normalized || 'username'}`, [normalized])

  return (
    <AuthShell title="You are invited" subtitle="Claim your name on ETH.">
      <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
        {!hasToken && <Field label="Invitation code" name="code" autoComplete="off" placeholder="ETH-XXXX-XXXX" required />}
        <div>
          <Field label="Username" name="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" error={uErr} required />
          <p className="mt-1.5 font-mono text-[11px] text-text-3">{preview}</p>
        </div>
        <Field label="Email" type="email" name="email" autoComplete="email" required />
        <Field label="Password" type="password" name="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required />
        <Field label="Confirm password" type="password" name="confirm" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" error={pwErr} required />
        <Notice>Invitations are checked on our servers. Redemption opens with the first wave of members.</Notice>
        <button type="submit" disabled className="h-10 w-full rounded-lg bg-foreground text-sm font-medium text-background disabled:opacity-40">
          Create account
        </button>
      </form>
    </AuthShell>
  )
}
