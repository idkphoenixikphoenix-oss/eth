import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { EthMark } from '@/components/eth/logo'

function Shell({ code, title, body, children }: { code?: string; title: string; body: string; children: React.ReactNode }) {
  return (
    <main className="grain relative grid min-h-svh place-items-center overflow-hidden px-6 py-16">
      <div className="eth-rise relative max-w-sm space-y-5 text-center">
        <EthMark className="mx-auto size-6 text-text-2" />
        {code && <p className="font-mono text-xs tracking-[0.2em] text-text-3">{code}</p>}
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-text-2">{body}</p>
        <div className="flex flex-wrap justify-center gap-2">{children}</div>
      </div>
    </main>
  )
}

export function NotFoundPage() {
  return (
    <Shell code="404" title="Nothing here" body="This page or profile does not exist, or it is not public.">
      <Link to="/" className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background">Go home</Link>
      <Link to="/members" className="glass rounded-md px-4 py-2 text-sm text-foreground">Browse members</Link>
    </Shell>
  )
}

export function RouteErrorPage({ reset }: ErrorComponentProps) {
  const router = useRouter()
  return (
    <Shell title="This page couldn’t load" body="Please try again, or return to the home page.">
      <span role="alert" className="sr-only">This page couldn’t load</span>
      <button
        type="button"
        onClick={() => {
          void router.invalidate()
          reset()
        }}
        className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
      >
        Try again
      </button>
      <a href="/" className="glass rounded-md px-4 py-2 text-sm text-foreground">Go home</a>
    </Shell>
  )
}
