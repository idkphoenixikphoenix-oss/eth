import { useEffect, useState } from 'react'
import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import {
  Award, ChartColumn, Compass, Film, Image, LayoutDashboard, LayoutTemplate, Menu, MessagesSquare, ShieldCheck,
  MousePointer2, Palette, Plug, ScrollText, Settings, Sparkles, ThumbsUp, Ticket, UserRound, Users, Volume2, Home, Music2, MessageCircle,
  type LucideIcon,
} from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Wordmark } from '@/components/eth/logo'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/owner')({
  head: () => ({ meta: [{ title: 'Owner · ETH' }, { name: 'robots', content: 'noindex, nofollow' }] }),
  component: OwnerLayout,
})

type Item = { label: string; icon: LucideIcon; to?: '/owner' | '/owner/members' | '/owner/profiles' | '/owner/music' | '/owner/discord' | '/owner/admins' }
const groups: { title: string; items: Item[] }[] = [
  { title: 'Overview', items: [{ label: 'Dashboard', icon: LayoutDashboard, to: '/owner' }] },
  {
    title: 'People',
    items: [
      { label: 'Members', icon: Users, to: '/owner/members' },
      { label: 'Discord identities', icon: MessageCircle, to: '/owner/discord' },
      { label: 'Profiles', icon: UserRound, to: '/owner/profiles' },
      { label: 'Invitations', icon: Ticket },
      { label: 'Badges', icon: Award },
    ],
  },
  {
    title: 'Design studio',
    items: [
      { label: 'Homepage', icon: Home },
      { label: 'Entrance', icon: Film },
      { label: 'Appearance', icon: Palette },
      { label: 'Templates', icon: LayoutTemplate },
      { label: 'Effects', icon: Sparkles },
      { label: 'Cursor', icon: MousePointer2 },
      { label: 'Sounds', icon: Volume2 },
      { label: 'Global music', icon: Music2, to: '/owner/music' },
    ],
  },
  {
    title: 'Community',
    items: [
      { label: 'Discovery', icon: Compass },
      { label: 'Comments', icon: MessagesSquare },
      { label: 'Reactions', icon: ThumbsUp },
    ],
  },
  {
    title: 'System',
    items: [
      { label: 'Media', icon: Image },
      { label: 'Analytics', icon: ChartColumn },
      { label: 'Integrations', icon: Plug },
      { label: 'Audit log', icon: ScrollText },
      { label: 'Admin access', icon: ShieldCheck, to: '/owner/admins' },
      { label: 'Settings', icon: Settings },
    ],
  },
]

function Nav({ primaryOwner }: { primaryOwner: boolean }) {
  return (
    <nav className="space-y-5 text-[13px]" aria-label="Owner">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="mb-1 px-2 text-[10px] font-medium uppercase tracking-[0.16em] text-text-3">{g.title}</p>
          <ul>
            {g.items.filter((item) => item.to !== '/owner/admins' || primaryOwner).map((i) => (
              <li key={i.label}>
                {i.to ? (
                  <Link
                    to={i.to}
                    activeOptions={{ exact: i.to === '/owner' }}
                    className="flex h-8 items-center gap-2.5 rounded-md px-2 text-text-2 transition-colors hover:bg-white/[0.04] hover:text-foreground"
                    activeProps={{ className: 'bg-white/[0.06] !text-foreground' }}
                  >
                    <i.icon className="size-4" aria-hidden="true" /> {i.label}
                  </Link>
                ) : (
                  <span className="flex h-8 cursor-default items-center gap-2.5 rounded-md px-2 text-text-3" aria-disabled="true">
                    <i.icon className="size-4" aria-hidden="true" /> {i.label}
                    <span className="ml-auto text-[10px] text-text-3/70">Soon</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function OwnerLayout() {
  const [primaryOwner, setPrimaryOwner] = useState(false)
  useEffect(() => {
    let active = true
    fetch('/api/admin?action=me', { cache: 'no-store' })
      .then((response) => response.json() as Promise<{ primaryOwner?: boolean }>)
      .then((data) => { if (active) setPrimaryOwner(data.primaryOwner === true) })
      .catch(() => { if (active) setPrimaryOwner(false) })
    return () => { active = false }
  }, [])
  return (
    <div className="flex min-h-svh bg-background">
      <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r border-border bg-eth-bg-2 lg:flex">
        <div className="flex h-14 items-center justify-between px-4">
          <Link to="/" className="text-sm"><Wordmark /></Link>
          <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-text-3">Control</span>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-3"><Nav primaryOwner={primaryOwner} /></div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2">
            <Sheet>
              <SheetTrigger className="rounded-md p-1.5 text-text-2 hover:text-foreground lg:hidden" aria-label="Open owner menu"><Menu className="size-5" /></SheetTrigger>
              <SheetContent side="left" className="w-64 border-border bg-eth-bg-2 p-0">
                <SheetTitle className="px-4 pt-4 text-sm"><Wordmark /></SheetTitle>
                <SheetDescription className="sr-only">Owner navigation</SheetDescription>
                <div className="overflow-y-auto px-2 py-3"><Nav primaryOwner={primaryOwner} /></div>
              </SheetContent>
            </Sheet>
            <span className="text-xs text-text-3">ethereums.me</span>
          </div>
          <span className={cn('inline-flex items-center gap-2 rounded-full border border-[#d9a066]/30 bg-[#d9a066]/10 px-2.5 py-1 text-[11px] text-[#e3b98a]')}>Preview data</span>
        </header>
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6"><Outlet /></div>
      </div>
    </div>
  )
}
