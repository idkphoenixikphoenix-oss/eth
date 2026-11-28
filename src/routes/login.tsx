import { createFileRoute, Link } from '@tanstack/react-router'
import { AuthShell, Field, Notice } from '@/components/eth/auth-shell'

export const Route = createFileRoute('/login')({
  head: () => ({ meta: [{ title: 'Sign in · ETH' }, { name: 'robots', content: 'noindex' }] }),
  component: Login,
})

function Login() {
  return (
    <AuthShell
      title="Sign in"
      subtitle="Members only."
      footer={
        <>
          Have an invitation? <Link to="/invite/$token" params={{ token: 'code' }} className="text-text-2 hover:text-foreground">Redeem it</Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
        <Field label="Email" type="email" name="email" autoComplete="email" required />
        <Field label="Password" type="password" name="password" autoComplete="current-password" required />
        <Notice>Member sign-in opens with the first wave of invitations.</Notice>
        <button type="submit" disabled className="h-10 w-full rounded-lg bg-foreground text-sm font-medium text-background disabled:opacity-40">
          Sign in
        </button>
      </form>
    </AuthShell>
  )
}
