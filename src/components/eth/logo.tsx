import { cn } from '@/lib/utils'

/** Original ETH diamond mark: two stacked facets, accent on the lower one. */
export function EthMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('size-5', className)}>
      <path d="M12 2 6.2 11.6 12 15l5.8-3.4L12 2Z" fill="currentColor" />
      <path d="M12 16.4 6.2 13 12 22l5.8-9L12 16.4Z" fill="var(--eth-accent)" />
    </svg>
  )
}

export function Wordmark({ className, mark = true }: { className?: string; mark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-semibold tracking-[0.18em]', className)}>
      {mark && <EthMark className="size-[1.05em]" />}
      <span>ETH</span>
    </span>
  )
}
