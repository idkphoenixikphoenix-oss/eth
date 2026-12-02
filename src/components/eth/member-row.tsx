import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import type { Member } from '@/lib/fixtures'
import { Avatar } from './avatar'
import { BadgeRow } from './badges'

export function MemberRow({ m, meta }: { m: Member; meta?: React.ReactNode }) {
  return (
    <Link
      to="/$username"
      params={{ username: m.username }}
      className="group flex items-center gap-3 rounded-lg px-3 py-2.5 outline-none transition-colors hover:bg-white/[0.035] focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Avatar name={m.displayName} accent={m.accent} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{m.displayName}</span>
          <span className="truncate font-mono text-xs text-text-3">@{m.username}</span>
        </div>
        <p className="truncate text-xs text-text-2">{m.status ?? m.bio}</p>
      </div>
      <BadgeRow ids={m.badges} definitions={m.badgeDetails} max={2} compact className="hidden md:flex" />
      {meta && <div className="hidden w-20 text-right font-mono text-xs text-text-3 tabular-nums sm:block">{meta}</div>}
      <ArrowUpRight className="size-4 text-text-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
    </Link>
  )
}
