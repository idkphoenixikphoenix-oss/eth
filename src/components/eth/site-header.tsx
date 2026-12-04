import { useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Bell, Menu, MessageCircle, Rss, Gamepad2, Command, Search, X, ArrowRight } from 'lucide-react'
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
  { to: '/recent', label: 'Recent' },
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
    </>
    </>
  )
}

export function SiteHeader({ transparent }: { transparent?: boolean }) {
  const navigate = useNavigate()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState('')
  const commands = [
    { label: 'Home', detail: 'ETH homepage', to: '/' },
    { label: 'Discover', detail: 'Find profiles and creators', to: '/discover' },
    { label: 'Members', detail: 'Browse the member directory', to: '/members' },
    { label: 'Social', detail: 'Posts, stories and messages', to: '/social' },
    { label: 'Following feed', detail: 'Updates from people you follow', to: '/feed' },
    { label: 'Communities', detail: 'Explore channels and groups', to: '/communities' },
    { label: 'Arcade', detail: 'Games and demo credits', to: '/arcade' },
    { label: 'Saved posts', detail: 'Your private reading list', to: '/saved' },
    { label: 'Story highlights', detail: 'Your saved story collections', to: '/highlights' },
    { label: 'Recently viewed', detail: 'Profiles you opened recently', to: '/recent' },
    { label: 'Notifications', detail: 'Mentions and account activity', to: '/notifications' },
    { label: 'Settings', detail: 'Privacy, profile and notifications', to: '/settings' },
    { label: 'Profile editor', detail: 'Customize your ETH profile', to: '/editor' },
    { label: 'Owner dashboard', detail: 'Platform administration', to: '/owner' },
  ]
  const filteredCommands = commands.filter(command => (command.label + ' ' + command.detail).toLowerCase().includes(paletteQuery.trim().toLowerCase()))
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setPaletteOpen(true) }
      if (event.key === 'Escape') setPaletteOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
  const openCommand = (to: string) => { setPaletteOpen(false); setPaletteQuery(''); void navigate({ to: to as never }) }
  const [arcade, setArcade] = useState({ enabled: true, label: 'Arcade' })
  useEffect(() => {
    let active = true
    fetch('/api/members?settings=1', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(data => {
      if (active && data?.settings?.arcade) setArcade({ enabled: data.settings.arcade.enabled !== false, label: typeof data.settings.arcade.tabLabel === 'string' ? data.settings.arcade.tabLabel : 'Arcade' })
    }).catch(() => undefined)
    return () => { active = false }
  }, [])
  return (
    <>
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
          <button type="button" onClick={() => setPaletteOpen(true)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[11px] text-text-3 transition hover:text-foreground" aria-label="Open command palette"><Command className="size-3.5"/><span>⌘K</span></button>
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
    {paletteOpen && <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="ETH command palette" onMouseDown={() => setPaletteOpen(false)}><div className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-eth-bg-2 shadow-2xl" onMouseDown={event => event.stopPropagation()}><div className="flex items-center gap-3 border-b border-border px-4"><Search className="size-4 text-text-3"/><input autoFocus value={paletteQuery} onChange={event => setPaletteQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && filteredCommands[0]) openCommand(filteredCommands[0].to) }} placeholder="Search ETH or jump to…" className="h-14 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-text-3"/><kbd className="rounded border border-border px-1.5 py-1 text-[10px] text-text-3">ESC</kbd><button onClick={() => setPaletteOpen(false)} aria-label="Close command palette" className="text-text-3 hover:text-foreground"><X className="size-4"/></button></div><div className="max-h-[55vh] overflow-y-auto p-2">{filteredCommands.map(command=><button key={command.to} onClick={() => openCommand(command.to)} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition hover:bg-white/[.06]"><span className="grid size-8 place-items-center rounded-md border border-border bg-white/[.03]"><ArrowRight className="size-3.5 text-text-3"/></span><span className="min-w-0 flex-1"><span className="block text-sm">{command.label}</span><span className="block text-[11px] text-text-3">{command.detail}</span></span><span className="font-mono text-[10px] text-text-3">↵</span></button>)}{!filteredCommands.length&&<p className="px-3 py-8 text-center text-xs text-text-3">No matching ETH destinations.</p>}</div><div className="flex items-center justify-between border-t border-border px-4 py-2 text-[10px] text-text-3"><span>Navigate anywhere in ETH</span><span>Enter · Esc</span></div></div></div>}
  )
}
