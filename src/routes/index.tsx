import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { EthMark } from '@/components/eth/logo'
import { EarthIntro } from '@/components/eth/earth-intro'
import { MemberRow } from '@/components/eth/member-row'
import { SiteFooter } from '@/components/eth/site-footer'
import { SITE, type Member } from '@/lib/fixtures'
import { cdn, srcSet } from '@/lib/img'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/')({
  component: Home,
})

type Phase = 'intro' | 'leaving' | 'main'
type EntranceSettings = { enabled: boolean; duration: number; title: string; subtitle: string; skipLabel: string }
const SESSION_KEY = 'eth:entered'

function Home() {
  const [phase, setPhase] = useState<Phase>('intro')
  const [entrance, setEntrance] = useState<EntranceSettings>({ enabled: true, duration: 1200, title: 'Establishing connection', subtitle: 'A private network.', skipLabel: 'Enter ETH' })

  useEffect(() => {
    let active = true
    let entered = false
    try { entered = sessionStorage.getItem(SESSION_KEY) === '1' } catch { /* storage may be disabled */ }
    fetch('/api/members?settings=1', { cache: 'no-store' })
      .then(async (response) => response.ok ? await response.json() as { settings?: { entrance?: EntranceSettings } } : null)
      .then((data) => {
        if (!active) return
        const next = data?.settings?.entrance
        if (next) setEntrance((current) => ({ ...current, ...next }))
        if (entered || next?.enabled === false) setPhase('main')
      })
      .catch(() => { if (entered && active) setPhase('main') })
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (entered) setPhase('main')
    return () => { active = false }
  }, [])

  const enter = useCallback(() => {
    try { sessionStorage.setItem(SESSION_KEY, '1') } catch { /* the intro still works without storage */ }
    setPhase('leaving')
    window.setTimeout(() => setPhase('main'), 650)
  }, [])

  return (
    <div className="relative min-h-svh overflow-clip bg-black text-white">
      {phase !== 'main' && entrance.enabled && <Intro phase={phase} onEnter={enter} settings={entrance} />}
      <Main visible={phase === 'main' || phase === 'leaving'} />
    </div>
  )
}
function Intro({ phase, onEnter, settings }: { phase: Phase; onEnter: () => void; settings: EntranceSettings }) {
  return <EarthIntro phase={phase} onEnter={onEnter} settings={settings} />
}
type HomepageSettings = { eyebrow: string; headline: string; description: string; primaryLabel: string; primaryUrl: string; showCommunityStats: boolean; showFeaturedMembers: boolean }

function Main({ visible }: { visible: boolean }) {
  const [members, setMembers] = useState<Member[]>([])
  const roster = members.filter((member) => member.featured).slice(0, 5)
  const rosterRef = useRef<HTMLElement>(null)
  const [homepage, setHomepage] = useState<HomepageSettings>({ eyebrow: 'ETH', headline: 'A private network.', description: 'Invite-only profiles and projects.', primaryLabel: 'Discover', primaryUrl: '/discover', showCommunityStats: true, showFeaturedMembers: true })
  useEffect(() => {
    let active = true
    fetch('/api/members', { cache: 'no-store' }).then((response) => { if (!response.ok) throw new Error('Could not load the community'); return response.json() as Promise<{ members?: Member[]; settings?: { homepage?: HomepageSettings } }> }).then((data) => { if (active) { setMembers(data.members ?? []); if (data.settings?.homepage) setHomepage((current) => ({ ...current, ...data.settings!.homepage })) } }).catch(() => {})
    return () => { active = false }
  }, [])

  return (
    <div className={cn('min-h-svh bg-black text-white transition-opacity duration-700 motion-reduce:transition-none', visible ? 'opacity-100' : 'opacity-0')}>
      <section className="grain relative flex min-h-svh flex-col overflow-hidden bg-black">
        <img
          src={cdn('/img/hero.png', 1600)}
          srcSet={srcSet('/img/hero.png', [800, 1200, 1600, 2400])}
          sizes="100vw"
          alt=""
          className={cn(
            'absolute inset-0 h-full w-full object-cover object-[35%_50%] brightness-[0.32] saturate-[0.65] transition-transform duration-[2400ms] ease-out motion-reduce:transition-none',
            visible ? 'scale-100' : 'scale-105',
          )}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/70 via-black/55 to-black" />
        <div className="vignette pointer-events-none absolute inset-0" />

        <header className="relative z-10 mx-auto flex w-full max-w-content items-center justify-between px-4 py-5 sm:px-6">
          <Link to="/" className="flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-white/65" aria-label="ETH home">
            <EthMark className="size-4" />
            ethereums.me
          </Link>
          <nav className="flex items-center gap-1 text-xs sm:gap-2 sm:text-sm" aria-label="Main">
            <Link to="/members" className="eth-nav-link">Members</Link>
            <Link to="/discover" className="eth-nav-link">Discover</Link>
            <Link to="/login" className="eth-button eth-button-secondary ml-1">Sign in</Link>
          </nav>
        </header>

        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 pb-12 text-center">
          <h1 className={cn('flex items-center gap-4 text-5xl font-semibold tracking-[0.22em] text-white sm:text-6xl', visible && 'eth-rise')}>
            <EthMark className="size-10 sm:size-12" />
            <span className="mr-[-0.22em]">{homepage.eyebrow || 'ETH'}</span>
          </h1>
          <p className={cn('mt-6 max-w-lg text-base text-white/85', visible && 'eth-rise [animation-delay:150ms]')}>{homepage.headline || SITE.tagline}</p>
          <p className={cn('mt-2 max-w-md text-sm leading-relaxed text-white/50', visible && 'eth-rise [animation-delay:250ms]')}>{homepage.description || SITE.supporting}</p>
          <div className={cn('mt-9 flex flex-wrap items-center justify-center gap-2', visible && 'eth-rise [animation-delay:350ms]')}>
            <a href={homepage.primaryUrl || '/discover'} className="eth-button eth-button-primary">
              {homepage.primaryLabel || 'Discover'} <ArrowUpRight className="size-3.5" />
            </a>
            {homepage.showFeaturedMembers && roster.length > 0 && <button
              type="button"
              onClick={() => rosterRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="eth-button eth-button-secondary"
            >
              Members
            </button>}
            <a href="https://discord.gg/Zgfnu3j4h" target="_blank" rel="noreferrer" className="eth-button eth-button-secondary">
              Discord <ArrowUpRight className="size-3.5" />
            </a>
          </div>
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-content items-center justify-between border-t border-white/[0.08] px-4 py-5 text-[10px] uppercase tracking-[0.18em] text-white/40 sm:px-6">
          <span>Invite only</span>
          {homepage.showCommunityStats && <span className="font-mono tracking-normal">{members.length} members</span>}
        </div>
      </section>

      {homepage.showFeaturedMembers && roster.length > 0 && <section ref={rosterRef} className="min-h-[50vh] bg-black px-4 py-16 sm:px-6" aria-labelledby="roster-title">
        <div className="mx-auto max-w-2xl">
          <div className="mb-4 flex items-end justify-between px-1">
            <div>
              <h2 id="roster-title" className="text-sm font-medium text-white">Featured</h2>
              <p className="mt-1 text-xs text-white/45">People, projects, and the things they're building.</p>
            </div>
            <Link to="/members" className="flex items-center gap-1 text-xs text-white/55 transition-colors hover:text-white">
              All members <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
          <div className="eth-roster divide-y divide-white/[0.07] rounded-xl border border-white/[0.09] bg-[#050505] p-1">
            {roster.map((m) => <MemberRow key={m.id} m={m} />)}
          </div>
        </div>
      </section>}
      <SiteFooter />
    </div>
  )
}
