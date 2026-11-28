import { cn } from '@/lib/utils'

export function StatePill({ value }: { value: string }) {
  const tone: Record<string, string> = {
    active: 'text-[#7fd1b9] border-[#7fd1b9]/25',
    public: 'text-[#7fd1b9] border-[#7fd1b9]/25',
    suspended: 'text-[#e3b98a] border-[#e3b98a]/25',
    unlisted: 'text-text-2 border-border',
    hidden: 'text-text-3 border-border',
    draft: 'text-text-3 border-border',
    disabled: 'text-destructive border-destructive/30',
  }
  return <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] capitalize', tone[value])}>{value}</span>
}
