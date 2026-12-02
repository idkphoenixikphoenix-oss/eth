import { SiteHeader } from './site-header'
import { SiteFooter } from './site-footer'

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-reading flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-xs text-text-3">Last updated {updated}</p>
        <div className="mt-8 space-y-6 text-sm leading-relaxed text-text-2 [&_h2]:mb-2 [&_h2]:text-sm [&_h2]:font-medium [&_h2]:text-foreground">{children}</div>
      </main>
      <SiteFooter />
    </div>
  )
}
