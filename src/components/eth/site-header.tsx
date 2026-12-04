import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Bell, Menu, MessageCircle, Rss, Gamepad2 } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Wordmark } from './logo'
import { cn } from '@/lib/utils'

const nav = [
  { to: '/members', label: 'Members' },
  { to: '/discover', label: 'Discover' },
  { to: '/toolkit', label: 'Toolkit' },
  { to: '/communities', label: 'Communities' },
  { to: '/saved', label: 'Saved' },
  { to: '/highlights', label: 'Highlights' },
  { to: '/settings', label: 'Settings' },
] as const

const discordInvite = 'https://discord.gg/Zgfnu3j4h'

function NotificationsLink({ mobile = false }: { mobile?: boolean }) {
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    let active = true
    const read = () => setUnread(0)
    window.addEventListener('eth:notifications-read', read)
    fetch('/api/community/notifications', { cache: 'no-store' })
      .then(async response => response.ok ? await response.json() as { unreadCount?: number } : null)
      .then(data => { if (active && data) setUnread(data.unreadCount ?? 0) })
      .catch(() => undefined)
    return () => {
      active = false
      window.removeEventListener('eth:notifications-read', read)
    }
  }, [])
  return (
    <Link to="/notifications" className={mobile ? "inline-flex items-center gap-2 rounded-md px-3 py-2 text-text-2 hover:bg-white/5 hover:text-foreground" : "relative inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-text-2 transition-colors hover:text-foreground"}>
      <Bell className="size-3.5" /> Notifications
      {unread > 0 && <span className="rounded-full bg-[#758DEB] px-1.5 py-0.5 font-mono text-[9px] leading-none text-white">{unread > 99 ? '99+' : unread}</span>}
    </Link>
  )
}

export function SiteHeader({ transparent }: { transparent?: boolean }) {
  const [arcade, setArcade] = useState({ enabled: true, label: 'Arcade' })
  useEffect(() => {
    let active = true
    fetch('/api/members?settings=1', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(data => {
      if (active && data?.settings?.arcade) setArcade({ enabled: data.settings.arcade.enabled !== false, label: typeof data.settings.arcade.tabLabel === 'string' ? data.settings.arcade.tabLabel : 'Arcade' })
    }).catch(() => undefined)
    return () => { active = false }
  }, [])
  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b',
        transparent ? 'border-transparent' : 'border-border bg-background/70 backdrop-blur-md',
      )}
    >
      <div className="mx-auto flex h-14 max-w-content items-center justify-between px-4 sm:px-6">
        <Link to="/" className="rounded-md text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="ETH home">
          <Wordmark />
        </Link>
        <nav className="hidden items-center gap-1 text-sm sm:flex" aria-label="Main">
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className="rounded-md px-3 py-1.5 text-text-2 transition-colors hover:text-foreground"
              activeProps={{ className: 'text-foreground' }}
            >
              {n.label}
            </Link>
          ))}
          <Link to="/social" className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-text-2 transition-colors hover:text-foreground"><MessageCircle className="size-3.5" /> Social</Link>
          <Link to="/feed" className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-text-2 transition-colors hover:text-foreground"><Rss className="size-3.5" /> Feed</Link>
          {arcade.enabled && <Link to="/arcade" className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-text-2 transition-colors hover:text-foreground"><Gamepad2 className="size-3.5" /> {arcade.label}</Link>}
          <NotificationsLink />
          <a href={discordInvite} target="_blank" rel="noreferrer" className="rounded-md px-3 py-1.5 text-text-2 transition-colors hover:text-foreground">
            Discord
          </a>
          <span className="mx-2 h-4 w-px bg-border" />
          <Link to="/login" className="rounded-md border border-border bg-white/[0.04] px-3 py-1.5 text-foreground transition-colors hover:bg-white/[0.08]">
            Sign in
          </Link>
        </nav>
        <Sheet>
          <SheetTrigger className="rounded-md p-2 text-text-2 hover:text-foreground sm:hidden" aria-label="Open menu">
            <Menu className="size-5" />
          </SheetTrigger>
          <SheetContent side="right" className="w-64 border-border bg-eth-bg-2">
            <SheetTitle className="px-4 pt-4 text-sm">
              <Wordmark />
            </SheetTitle>
            <SheetDescription className="sr-only">Site navigation</SheetDescription>
            <nav className="flex flex-col gap-1 p-4 text-sm" aria-label="Mobile">
              {nav.map((n) => (
                <Link key={n.to} to={n.to} className="rounded-md px-3 py-2 text-text-2 hover:bg-white/5 hover:text-foreground">
                  {n.label}
                </Link>
              ))}
              <Link to="/social" className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-text-2 hover:bg-white/5 hover:text-foreground"><MessageCircle className="size-3.5" /> Social</Link>
              <Link to="/feed" className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-text-2 hover:bg-white/5 hover:text-foreground"><Rss className="size-3.5" /> Feed</Link>
              {arcade.enabled && <Link to="/arcade" className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-text-2 hover:bg-white/5 hover:text-foreground"><Gamepad2 className="size-3.5" /> {arcade.label}</Link>}
              <NotificationsLink mobile />
              <a href={discordInvite} target="_blank" rel="noreferrer" className="rounded-md px-3 py-2 text-text-2 hover:bg-white/5 hover:text-foreground">
                Discord
              </a>
              <Link to="/login" className="rounded-md px-3 py-2 text-text-2 hover:bg-white/5 hover:text-foreground">
                Sign in
              </Link>
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  )
}
