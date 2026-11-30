import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { ArrowUpRight, Check, Copy, Eye, MapPin, Share2, ThumbsDown, ThumbsUp } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Avatar } from './avatar'
import { BadgeRow } from './badges'
import { LinkIcon } from './link-icon'
import { EthMark } from './logo'
import { DEFAULT_PROFILE_CUSTOMIZATION, profileUrl, type Member, type Project } from '@/lib/fixtures'
import { cdn, srcSet } from '@/lib/img'
import { cn } from '@/lib/utils'

/** Background layer: image, overlay, vignette and grain. Shared by all layouts. */
export function ProfileBackdrop({ m, contained }: { m: Member; contained?: boolean }) {
  return (
    <div className={cn('grain pointer-events-none inset-0 -z-10 overflow-hidden', contained ? 'absolute' : 'fixed')} aria-hidden="true">
      {m.background && m.layout !== 'minimal' ? (
        <img
          src={cdn(m.background, 1600)}
          srcSet={srcSet(m.background, [800, 1200, 1600, 2400])}
          sizes="100vw"
          alt=""
          className="h-full w-full scale-105 object-cover blur-[2px] brightness-[0.32] saturate-[0.7]"
        />
      ) : (
        <div className="h-full w-full" style={{ background: 'radial-gradient(55% 38% at 50% 0%, rgba(255,255,255,.035), transparent 72%), #000' }} />
      )}
      <div className="absolute inset-0 bg-black/55" />
      <div className="vignette absolute inset-0" />
    </div>
  )
}

export function ProfileTopBar({ m }: { m: Member }) {
  return (
    <div className="mx-auto flex w-full max-w-content items-center justify-between px-4 py-4 sm:px-6">
      <Link to="/" aria-label="ETH home" className="rounded-md p-1 text-text-2 transition-colors hover:text-foreground">
        <EthMark className="size-5" />
      </Link>
      <nav className="flex items-center gap-1 text-xs" aria-label="Profile">
        <Link to="/$username" params={{ username: m.username }} activeOptions={{ exact: true }} className="rounded-md px-2.5 py-1.5 text-text-2 hover:text-foreground" activeProps={{ className: 'text-foreground' }}>
          Profile
        </Link>
        {m.projects.length > 0 && (
          <Link to="/$username/projects" params={{ username: m.username }} className="rounded-md px-2.5 py-1.5 text-text-2 hover:text-foreground" activeProps={{ className: 'text-foreground' }}>
            Projects
          </Link>
        )}
        <ShareButton m={m} />
      </nav>
    </div>
  )
}

function ShareButton({ m }: { m: Member }) {
  const [copied, setCopied] = useState(false)
  const url = profileUrl(m.username)
  const share = async () => {
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: `${m.displayName} on ETH`, url })
        return
      } catch {
        /* fall through to copy */
      }
    }
    await navigator.clipboard.writeText(url)
    setCopied(true)
    toast('Profile link copied', { description: url.replace('https://', '') })
    window.setTimeout(() => setCopied(false), 1600)
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" onClick={share} aria-label="Share profile" className="glass ml-1 inline-grid size-8 place-items-center rounded-md text-text-2 transition-colors hover:text-foreground">
          {copied ? <Check className="size-3.5" /> : <Share2 className="size-3.5" />}
        </button>
      </TooltipTrigger>
      <TooltipContent>Copy profile link</TooltipContent>
    </Tooltip>
  )
}

function Identity({ m, align = 'center' }: { m: Member; align?: 'center' | 'left' }) {
  const center = align === 'center'
  return (
    <div className={cn('flex flex-col', center ? 'items-center text-center' : 'items-start text-left')}>
      <Avatar name={m.displayName} accent={m.accent} url={m.discord?.avatarUrl} size="xl" ring />
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-foreground">{m.displayName}</h1>
      <p className="mt-0.5 font-mono text-xs text-text-3">@{m.username}</p>
      {m.title && <p className="mt-3 text-sm text-text-2">{m.title}</p>}
      <BadgeRow ids={m.badges} className={cn('mt-4', center && 'justify-center')} />
      {m.status && (
        <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-white/[0.03] px-3 py-1 text-xs text-text-2">
          <span className="size-1.5 rounded-full" style={{ background: m.accent }} aria-hidden="true" />
          {m.status}
        </p>
      )}
    </div>
  )
}

function Links({ m, variant }: { m: Member; variant: 'list' | 'icons' }) {
  if (variant === 'icons') {
    return (
      <ul className="flex flex-wrap justify-center gap-1.5">
        {m.links.map((l) => (
          <li key={l.id}>
            <Tooltip>
              <TooltipTrigger asChild>
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={l.title} className="glass inline-grid size-10 place-items-center rounded-lg text-text-2 transition-colors hover:text-foreground">
                  <LinkIcon platform={l.platform} className="size-4" />
                </a>
              </TooltipTrigger>
              <TooltipContent>{l.title}</TooltipContent>
            </Tooltip>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul className="space-y-1.5">
      {m.links.map((l) => (
        <li key={l.id}>
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="group flex h-11 items-center gap-3 rounded-lg border border-border bg-white/[0.03] px-3.5 text-sm text-foreground transition-colors hover:border-white/15 hover:bg-white/[0.06]"
          >
            <LinkIcon platform={l.platform} className="size-4 text-text-2" />
            <span className="flex-1">{l.title}</span>
            <ArrowUpRight className="size-3.5 text-text-3 transition-transform group-hover:-translate-y-px group-hover:translate-x-px" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  )
}

function Reactions({ m }: { m: Member }) {
  // Local-only preview. Milestone 4 moves this to an authenticated, unique-per-member server mutation.
  const [mine, setMine] = useState<'like' | 'dislike' | null>(null)
  const likes = m.stats.likes + (mine === 'like' ? 1 : 0)
  const dislikes = m.stats.dislikes + (mine === 'dislike' ? 1 : 0)
  const btn = (active: boolean) =>
    cn('inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 font-mono text-xs tabular-nums transition-colors', active ? 'bg-white/[0.09] text-foreground' : 'text-text-2 hover:bg-white/[0.05] hover:text-foreground')
  return (
    <div className="flex items-center justify-between gap-3 text-xs text-text-3">
      <div className="flex items-center gap-1">
        <button type="button" aria-pressed={mine === 'like'} onClick={() => setMine(mine === 'like' ? null : 'like')} className={btn(mine === 'like')} aria-label="Like">
          <ThumbsUp className="size-3.5" /> {likes}
        </button>
        <button type="button" aria-pressed={mine === 'dislike'} onClick={() => setMine(mine === 'dislike' ? null : 'dislike')} className={btn(mine === 'dislike')} aria-label="Dislike">
          <ThumbsDown className="size-3.5" /> {dislikes}
        </button>
      </div>
      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
        <Eye className="size-3.5" aria-hidden="true" /> {m.stats.views.toLocaleString('en')}
        <span className="sr-only">views</span>
      </span>
    </div>
  )
}

function Meta({ m }: { m: Member }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-3">
      {m.location && (
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="size-3.5" aria-hidden="true" /> {m.location}
        </span>
      )}
      <span>Joined {new Date(m.joined).toLocaleDateString('en', { timeZone: 'UTC', month: 'long', year: 'numeric' })}</span>
    </div>
  )
}

function Skills({ m }: { m: Member }) {
  if (!m.skills.length) return null
  return (
    <ul className="flex flex-wrap gap-1.5">
      {m.skills.map((s) => (
        <li key={s} className="rounded-md border border-border px-2 py-1 text-[11px] text-text-2">{s}</li>
      ))}
    </ul>
  )
}

export function ProjectCard({ p, compact }: { p: Project; compact?: boolean }) {
  const href = p.url ?? p.repo
  return (
    <article className="group overflow-hidden rounded-xl border border-border bg-eth-bg-2/70 transition-colors hover:border-white/15">
      <div className={cn('relative overflow-hidden', compact ? 'aspect-[16/9]' : 'aspect-[16/10]')}>
        <img src={cdn(p.image, 800)} alt="" loading="lazy" className="h-full w-full object-cover opacity-85 transition duration-500 group-hover:scale-[1.02] group-hover:opacity-100 motion-reduce:transition-none" />
        <span className="glass absolute top-2.5 left-2.5 rounded-full px-2 py-0.5 text-[10px] text-foreground">{p.status}</span>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-medium text-foreground">{p.title}</h3>
            <p className="text-[11px] text-text-3">{p.category}</p>
          </div>
          {href && (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Open ${p.title}`} className="rounded-md p-1 text-text-3 transition-colors hover:text-foreground">
              <ArrowUpRight className="size-4" />
            </a>
          )}
        </div>
        {!compact && <p className="mt-2 text-xs leading-relaxed text-text-2">{p.summary}</p>}
        <ul className="mt-3 flex flex-wrap gap-1">
          {p.technologies.map((t) => (
            <li key={t} className="rounded bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-text-2">{t}</li>
          ))}
        </ul>
      </div>
    </article>
  )
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.16em] text-text-3">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function ProfileView({ m }: { m: Member }) {
  const customization = { ...DEFAULT_PROFILE_CUSTOMIZATION, ...m.customization }
  const [pointer, setPointer] = useState({ x: -100, y: -100, visible: false })

  const playSound = (kind: 'click' | 'hover') => {
    if (kind === 'hover' && !customization.hoverSound) return
    if (kind === 'click' && customization.clickSound === 'off') return
    if (typeof window === 'undefined' || !window.AudioContext) return
    try {
      const context = new window.AudioContext()
      const now = context.currentTime
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const preset = customization.clickSound
      const frequency = kind === 'hover' ? 720 : preset === 'retro' ? 520 : preset === 'pop' ? 390 : preset === 'soft' ? 620 : 820
      oscillator.type = preset === 'retro' ? 'square' : preset === 'pop' ? 'sine' : 'triangle'
      oscillator.frequency.setValueAtTime(frequency, now)
      if (preset === 'pop' && kind === 'click') oscillator.frequency.exponentialRampToValueAtTime(170, now + 0.075)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime((kind === 'hover' ? 0.018 : 0.055) * customization.soundVolume, now + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (kind === 'hover' ? 0.035 : preset === 'retro' ? 0.11 : 0.075))
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(now)
      oscillator.stop(now + 0.13)
      oscillator.onended = () => { void context.close() }
    } catch {
      // Decorative audio must never break profile navigation.
    }
  }

  const layout = m.layout === 'portfolio'
    ? <PortfolioLayout m={m} />
    : m.layout === 'minimal'
      ? <MinimalLayout m={m} />
      : <DefaultLayout m={m} />

  return (
    <div
      className={cn('profile-customized relative min-h-full', 'profile-cursor-' + customization.cursor, 'profile-effect-' + customization.effect, 'profile-entrance-' + customization.entrance, customization.cursorTrail && 'profile-has-trail')}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('a, button, [role="button"]')) playSound('click')
      }}
      onPointerOver={(event) => {
        const target = (event.target as HTMLElement).closest('a, button, [role="button"]')
        const previous = event.relatedTarget as HTMLElement | null
        if (target && (!previous || !target.contains(previous))) playSound('hover')
      }}
      onPointerMove={(event) => {
        if ((customization.cursorTrail || customization.cursor === 'glow') && event.pointerType === 'mouse') setPointer({ x: event.clientX, y: event.clientY, visible: true })
      }}
      onPointerLeave={() => setPointer((current) => ({ ...current, visible: false }))}
    >
      {layout}
      {(customization.cursorTrail || customization.cursor === 'glow') && pointer.visible && (
        <div className="profile-cursor-trail" aria-hidden="true" style={{ left: pointer.x, top: pointer.y }}>
          <span /><span /><i />
        </div>
      )}
    </div>
  )
}

function DefaultLayout({ m }: { m: Member }) {
  return (
    <div className="eth-rise mx-auto w-full max-w-md px-4 pt-6 pb-16">
      <div className="glass rounded-2xl p-6 sm:p-7" style={{ boxShadow: `0 30px 80px -40px ${m.accent}40` }}>
        <Identity m={m} />
        <p className="mx-auto mt-5 max-w-sm text-center text-sm leading-relaxed text-text-2">{m.bio}</p>
        <div className="mt-6">
          <Links m={m} variant="icons" />
        </div>
        <div className="my-6 h-px bg-border" />
        <Reactions m={m} />
      </div>
      {m.projects.length > 0 && (
        <div className="mt-8">
          <Section
            title="Projects"
            action={
              <Link to="/$username/projects" params={{ username: m.username }} className="text-xs text-text-2 hover:text-foreground">
                View all
              </Link>
            }
          >
            <div className="grid grid-cols-2 gap-2">
              {m.projects.slice(0, 2).map((p) => <ProjectCard key={p.id} p={p} compact />)}
            </div>
          </Section>
        </div>
      )}
      <div className="mt-8 flex justify-center">
        <Meta m={m} />
      </div>
    </div>
  )
}

function PortfolioLayout({ m }: { m: Member }) {
  return (
    <div className="eth-rise mx-auto grid w-full max-w-content gap-10 px-4 pt-8 pb-16 sm:px-6 lg:grid-cols-[20rem_1fr]">
      <aside className="space-y-6 lg:sticky lg:top-8 lg:self-start">
        <Identity m={m} align="left" />
        <p className="text-sm leading-relaxed text-text-2">{m.bio}</p>
        <Links m={m} variant="list" />
        <Skills m={m} />
        <Meta m={m} />
        <div className="h-px bg-border" />
        <Reactions m={m} />
      </aside>
      <div>
        <Section title="Selected work">
          <div className="grid gap-3 sm:grid-cols-2">
            {m.projects.map((p) => <ProjectCard key={p.id} p={p} />)}
          </div>
        </Section>
      </div>
    </div>
  )
}

function MinimalLayout({ m }: { m: Member }) {
  return (
    <div className="eth-rise mx-auto w-full max-w-sm px-4 pt-16 pb-16">
      <div className="flex items-center gap-4">
        <Avatar name={m.displayName} accent={m.accent} size="lg" />
        <div>
          <h1 className="text-lg font-semibold tracking-tight">{m.displayName}</h1>
          <p className="font-mono text-xs text-text-3">@{m.username}</p>
        </div>
      </div>
      <p className="mt-5 text-sm leading-relaxed text-text-2">{m.bio}</p>
      <BadgeRow ids={m.badges} className="mt-4" />
      <div className="mt-6">
        <Links m={m} variant="list" />
      </div>
      {m.projects.length > 0 && (
        <div className="mt-8">
          <Section title="Projects">
            <ul className="divide-y divide-white/[0.05]">
              {m.projects.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{p.title}</span>
                  <span className="text-xs text-text-3">{p.status}</span>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      )}
      <div className="mt-8 space-y-4">
        <Reactions m={m} />
        <Meta m={m} />
      </div>
    </div>
  )
}

export function CopyLink({ value }: { value: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(value)
        setDone(true)
        window.setTimeout(() => setDone(false), 1400)
      }}
      className="inline-flex items-center gap-1.5 text-xs text-text-2 hover:text-foreground"
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {done ? 'Copied' : 'Copy link'}
    </button>
  )
}
