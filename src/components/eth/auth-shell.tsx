import { Link } from '@tanstack/react-router'
import { Wordmark } from './logo'

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="grain relative grid min-h-svh place-items-center overflow-hidden px-4 py-16">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_40%_at_50%_0%,rgba(117,141,235,0.08),transparent_70%)]" aria-hidden="true" />
      <div className="eth-rise relative w-full max-w-sm">
        <Link to="/" className="mx-auto mb-8 block w-fit text-sm" aria-label="ETH home">
          <Wordmark />
        </Link>
        <div className="glass rounded-2xl p-6">
          <h1 className="text-base font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-text-2">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <div className="mt-4 text-center text-xs text-text-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Field({ label, hint, error, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs text-text-2">{label}</span>
      <input
        {...props}
        aria-invalid={!!error}
        className="h-10 w-full rounded-lg border border-border bg-background/60 px-3 text-sm text-foreground placeholder:text-text-3 outline-none transition-colors focus:border-white/20 focus-visible:ring-2 focus-visible:ring-ring/40 aria-[invalid=true]:border-destructive/60"
      />
      {error ? <span className="mt-1 block text-[11px] text-destructive">{error}</span> : hint ? <span className="mt-1 block text-[11px] text-text-3">{hint}</span> : null}
    </label>
  )
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-border bg-white/[0.03] px-3 py-2.5 text-xs leading-relaxed text-text-2">{children}</p>
}
