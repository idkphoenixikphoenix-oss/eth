import { useEffect, useState } from 'react'
import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import {
  Award, BellRing, ChartColumn, Compass, Film, Image, LayoutDashboard, LayoutTemplate, Menu, MessagesSquare, ShieldCheck,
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

type Item = { label: string; icon: LucideIcon; to?: '/owner' | '/owner/members' | '/owner/profiles' | '/owner/music' | '/owner/discord' | '/owner/admins' | '/owner/invitations' | '/owner/badges' | '/owner/arcade' | '/owner/community' | '/owner/appeals'; href?: string }
const groups: { title: string; items: Item[] }[] = [
  { title: 'Overview', items: [{ label: 'Dashboard', icon: LayoutDashboard, to: '/owner' }] },
  {
    title: 'People',
    items: [
      { label: 'Members', icon: Users, to: '/owner/members' },
      { label: 'Discord identities', icon: MessageCircle, to: '/owner/discord' },
      { label: 'Profiles', icon: UserRound, to: '/owner/profiles' },
      { label: 'Invitations', icon: Ticket, to: '/owner/invitations' },
      { label: 'Badges', icon: Award, to: '/owner/badges' },
    ],
  },
  {
    title: 'Design studio',
    items: [
      { label: 'Homepage', icon: Home, href: '/owner/tools/homepage' },
      { label: 'Entrance', icon: Film, href: '/owner/tools/entrance' },
      { label: 'Appearance', icon: Palette, href: '/owner/tools/appearance' },
      { label: 'Templates', icon: LayoutTemplate, href: '/owner/tools/templates' },
      { label: 'Effects', icon: Sparkles, href: '/owner/tools/effects' },
      { label: 'Cursor', icon: MousePointer2, href: '/owner/tools/cursor' },
      { label: 'Sounds', icon: Volume2, href: '/owner/tools/sounds' },
      { label: 'Global music', icon: Music2, to: '/owner/music' },
    ],
  },
  {
    title: 'Community',
    items: [
      { label: 'Discovery', icon: Compass, href: '/owner/tools/discovery' },
      { label: 'Comments', icon: MessagesSquare, href: '/owner/tools/comments' },
      { label: 'Reactions', icon: ThumbsUp, href: '/owner/tools/reactions' },
      { label: 'Arcade', icon: Sparkles, to: '/owner/arcade' },
      { label: 'Reports & moderation', icon: ShieldCheck, to: '/owner/community' },\n      { label: 'Member appeals', icon: ShieldCheck, to: '/owner/appeals' },
      { label: 'Announcements', icon: BellRing, href: '/owner/announcements' },
    ],
  },
  {
    title: 'System',
    items: [
      { label: 'Media', icon: Image, href: '/owner/tools/media' },
      { label: 'Analytics', icon: ChartColumn, href: '/owner/tools/analytics' },
      { label: 'Integration editor', icon: Plug, href: '/owner/tools/integrations' },
      { label: 'Audit log', icon: ScrollText, href: '/owner/tools/audit' },
      { label: 'Admin access', icon: ShieldCheck, to: '/owner/admins' },
      { label: 'Settings', icon: Settings, href: '/owner/tools/settings' },
    ],
  },
]

function Nav({ primaryOwner, permissions }: { primaryOwner: boolean; permissions: string[] }) {
  return (
    <nav className="space-y-5 text-[13px]" aria-label="Owner">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="mb-1 px-2 text-[10px] font-medium uppercase tracking-[0.16em] text-text-3">{g.title}</p>
          <ul>
            {g.items.filter((item) => {
            const required = item.label === 'Dashboard' ? 'dashboard' : item.label === 'Members' ? 'members' : item.label === 'Discord identities' ? 'discord' : item.label === 'Profiles' ? 'profiles' : item.label === 'Global music' ? 'music' : null
            return (item.to !== '/owner/admins' || primaryOwner) && (item.label !== 'Invitations' || primaryOwner) && (item.label !== 'Badges' || primaryOwner) && (item.label !== 'Arcade' || primaryOwner) && (item.label !== 'Reports & moderation' || primaryOwner) && (item.label !== 'Member appeals' || primaryOwner) && (!item.href || primaryOwner) && (!required || primaryOwner || permissions.includes(required))
          }).map((i) => (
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
                ) : i.href ? (
                  <a href={i.href} className="flex h-8 items-center gap-2.5 rounded-md px-2 text-text-2 transition-colors hover:bg-white/[0.04] hover:text-foreground">
                    <i.icon className="size-4" aria-hidden="true" /> {i.label}
                  </a>
                ) : null}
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
  const [permissions, setPermissions] = useState<string[]>([])
  const [authorized, setAuthorized] = useState(false)
  const [checking, setChecking] = useState(true)
  useEffect(() => {
    let active = true
    fetch('/api/admin?action=me', { cache: 'no-store' })
      .then(async (response) => { if (!response.ok) throw new Error('Owner access required'); return await response.json() as { primaryOwner?: boolean; permissions?: string[] } })
      .then((data) => { if (active) { setAuthorized(true); setPrimaryOwner(data.primaryOwner === true); setPermissions(data.permissions ?? []) } })
      .catch(() => { if (active) { setAuthorized(false); setPrimaryOwner(false); setPermissions([]) } })
      .finally(() => { if (active) setChecking(false) })
    return () => { active = false }
  }, [])
  if (checking) return <div className="grid min-h-svh place-items-center bg-background text-sm text-text-3">Checking owner access…</div>
  if (!authorized) return <main className="grid min-h-svh place-items-center bg-background px-4 text-center"><div><h1 className="text-lg font-medium">Owner access required</h1><p className="mt-2 text-sm text-text-3">Sign in with an authorized ETH owner account to continue.</p><Link to="/" className="mt-5 inline-flex text-xs text-text-2 hover:text-foreground">Return to ETH</Link></div></main>
  return (
    <div className="flex min-h-svh bg-background">
      <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r border-border bg-eth-bg-2 lg:flex">
        <div className="flex h-14 items-center justify-between px-4">
          <Link to="/" className="text-sm"><Wordmark /></Link>
          <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-text-3">Control</span>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-3"><Nav primaryOwner={primaryOwner} permissions={permissions} /></div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2">
            <Sheet>
              <SheetTrigger className="rounded-md p-1.5 text-text-2 hover:text-foreground lg:hidden" aria-label="Open owner menu"><Menu className="size-5" /></SheetTrigger>
              <SheetContent side="left" className="w-64 border-border bg-eth-bg-2 p-0">
                <SheetTitle className="px-4 pt-4 text-sm"><Wordmark /></SheetTitle>
                <SheetDescription className="sr-only">Owner navigation</SheetDescription>
                <div className="overflow-y-auto px-2 py-3"><Nav primaryOwner={primaryOwner} permissions={permissions} /></div>
              </SheetContent>
            </Sheet>
            <span className="text-xs text-text-3">ethereums.me</span>
          </div>
          <span className={cn('inline-flex items-center gap-2 rounded-full border border-[#d9a066]/30 bg-[#d9a066]/10 px-2.5 py-1 text-[11px] text-[#e3b98a]')}>Database-backed</span>
        </header>
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6"><Outlet /></div>
      </div>
    </div>
  )
}
