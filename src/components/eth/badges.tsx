import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getBadge } from '@/lib/fixtures'
import { cn } from '@/lib/utils'

export function BadgeRow({ ids, max, className, compact }: { ids: string[]; max?: number; className?: string; compact?: boolean }) {
  const list = (max ? ids.slice(0, max) : ids).map(getBadge).filter(Boolean)
  if (!list.length) return null
  return (
    <ul className={cn('flex flex-wrap items-center gap-1', className)} aria-label="Badges">
      {list.map((b) => (
        <li key={b!.id}>
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                tabIndex={0}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.035] text-text-2 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
                  compact ? 'h-5 px-1.5 text-[10px]' : 'h-6 px-2 text-[11px]',
                )}
              >
                <span className="size-1.5 rounded-full" style={{ background: b!.color, boxShadow: `0 0 8px ${b!.color}88` }} />
                {b!.name}
              </span>
            </TooltipTrigger>
            <TooltipContent>{b!.tooltip}</TooltipContent>
          </Tooltip>
        </li>
      ))}
    </ul>
  )
}
