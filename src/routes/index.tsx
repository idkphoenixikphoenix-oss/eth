import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Wordmark, EthMark } from '@/components/eth/logo'
import { MemberRow } from '@/components/eth/member-row'
import { SiteFooter } from '@/components/eth/site-footer'
import { INTRO_STAGES, SITE, listedMembers } from '@/lib/fixtures'
import { cdn, srcSet } from '@/lib/img'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/')({
  component: Home,
})

type Phase = 'intro' | 'enter' | 'leaving' | 'main'
const SESSION_KEY = 'eth:entered'
const stages = INTRO_STAGES.filter((s) => s.enabled)

function Home() {
  // Server render shows the intro; the effect decides whether to skip it.
  const [phase, setPhase] = useState<Phase>('intro')

  useEffect(() => {
    if (sessionStorage.getItem(SESSION_KEY)) {
      // Read browser-only session state after hydration to avoid an SSR mismatch.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPhase('main')
    }
  }, [])

  const enter = useCallback(() => {
    sessionStorage.setItem(SESSION_KEY, '1')
    setPhase('leaving')
    window.setTimeout(() => setPhase('main'), 700)
  }, [])

  return (
    <div className="relative min-h-svh bg-background">
      {phase !== 'main' && (
        <Intro phase={phase} onReady={() => setPhase('enter')} onEnter={enter} />
      )}
      <Main visible={phase === 'main' || phase === 'leaving'} />
    </div>
  )
}

function Intro({ phase, onReady, onEnter }: { phase: Phase; onReady: () => void; onEnter: () => void }) {
  const [index, setIndex] = useState(0)
  const total = stages.reduce((n, s) => n + s.duration, 0)
  const elapsed = stages.slice(0, index).reduce((n, s) => n + s.duration, 0)

  useEffect(() => {
    if (phase !== 'intro') return
    if (index >= stages.length) {
      onReady()
      return
    }
    const t = window.setTimeout(() => setIndex((i) => i + 1), stages[index].duration)
    return () => window.clearTimeout(t)
  }, [index, phase, onReady])

  const stage = stages[Math.min(index, stages.length - 1)]
  const showEnter = phase === 'enter' || phase === 'leaving'

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={showEnter ? 'Click to enter' : 'Click to skip'}
      onClick={() => (showEnter ? onEnter() : onReady())}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          if (showEnter) onEnter()
          else onReady()
        }
      }}
      className={cn(
        'grain fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-background outline-none transition-[opacity,filter] duration-700 ease-out motion-reduce:transition-none',
        phase === 'leaving' && 'pointer-events-none opacity-0 blur-md',
      )}
    >
      <div className="vignette pointer-events-none absolute inset-0" />
      <div className="relative flex flex-col items-center gap-8">
        <Wordmark className="text-2xl text-foreground sm:text-3xl" />

        <div className="flex h-10 flex-col items-center justify-start gap-3">
          {showEnter ? (
            <span key="enter" className="eth-rise text-xs uppercase tracking-[0.3em] text-text-2">
              Click to enter
            </span>
          ) : (
            <>
              <span
                key={stage.id}
                className={cn(
                  'eth-rise flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em]',
                  stage.tone === 'warn' && 'text-[#d9a066]',
                  stage.tone === 'ok' && 'text-[#7fd1b9]',
                  stage.tone === 'muted' && 'text-text-3',
                )}
              >
                <span className="eth-pulse-dot size-1 rounded-full bg-current" />
                {stage.label}
              </span>
              <span className="h-px w-32 overflow-hidden bg-white/[0.06]" aria-hidden="true">
                <span
                  className="block h-full bg-white/50 transition-[width] ease-linear motion-reduce:transition-none"
                  style={{
                    width: `${((elapsed + (index < stages.length ? stage.duration : 0)) / total) * 100}%`,
                    transitionDuration: `${stage.duration}ms`,
                  }}
                />
              </span>
            </>
          )}
        </div>
      </div>
      {!showEnter && (
        <span className="absolute bottom-8 text-[11px] tracking-wide text-text-3">Click to skip</span>
      )}
    </div>
  )
}

function Main({ visible }: { visible: boolean }) {
  const roster = listedMembers().slice(0, 5)
  const rosterRef = useRef<HTMLElement>(null)

  return (
    <div className={cn('transition-opacity duration-700 motion-reduce:transition-none', visible ? 'opacity-100' : 'opacity-0')}>
      <section className="grain relative flex min-h-svh flex-col overflow-hidden">
        <img
          src={cdn('/img/hero.png', 1600)}
          srcSet={srcSet('/img/hero.png', [800, 1200, 1600, 2400])}
          sizes="100vw"
          alt=""
          className={cn(
            'absolute inset-0 h-full w-full object-cover object-[35%_50%] brightness-[0.8] transition-transform duration-[2400ms] ease-out motion-reduce:transition-none',
            visible ? 'scale-100' : 'scale-105',
          )}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/20 to-background" />
        <div className="vignette absolute inset-0" />

        <header className="relative z-10 mx-auto flex w-full max-w-content items-center justify-between px-4 py-5 sm:px-6">
          <span className="flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-text-2">
            <span className="eth-pulse-dot size-1.5 rounded-full bg-[#7fd1b9]" aria-hidden="true" />
            ethereums.me
          </span>
          <nav className="flex items-center gap-1 text-sm" aria-label="Main">
            <Link to="/members" className="rounded-md px-3 py-1.5 text-text-2 transition-colors hover:text-foreground">Members</Link>
            <Link to="/discover" className="rounded-md px-3 py-1.5 text-text-2 transition-colors hover:text-foreground">Discover</Link>
            <Link to="/login" className="glass ml-1 rounded-md px-3 py-1.5 text-foreground transition-colors hover:bg-white/[0.08]">Sign in</Link>
          </nav>
        </header>

        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
          <h1 className={cn('flex items-center gap-4 text-5xl font-semibold tracking-[0.22em] text-foreground sm:text-6xl', visible && 'eth-rise')}>
            <EthMark className="size-10 sm:size-12" />
            <span className="mr-[-0.22em]">ETH</span>
          </h1>
          <p className={cn('mt-6 text-base text-foreground/90', visible && 'eth-rise [animation-delay:150ms]')}>{SITE.tagline}</p>
          <p className={cn('mt-1.5 text-sm text-text-2', visible && 'eth-rise [animation-delay:250ms]')}>{SITE.supporting}</p>
          <div className={cn('mt-9 flex items-center gap-2', visible && 'eth-rise [animation-delay:350ms]')}>
            <Link to="/discover" className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition-colors hover:bg-white">
              Discover
            </Link>
            <button
              type="button"
              onClick={() => rosterRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="glass rounded-md px-4 py-2 text-sm text-foreground transition-colors hover:bg-white/[0.08]"
            >
              Members
            </button>
            <a href="https://discord.gg/reimburse" target="_blank" rel="noreferrer" className="glass rounded-md px-4 py-2 text-sm text-foreground transition-colors hover:bg-white/[0.08]">
              Discord
            </a>
          </div>
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-content items-center justify-between px-4 pb-6 text-[11px] text-text-3 sm:px-6">
          <span>Invite only</span>
          <span className="font-mono">{listedMembers().length} members</span>
        </div>
      </section>

      <section ref={rosterRef} className="mx-auto max-w-content px-4 py-16 sm:px-6" aria-labelledby="roster-title">
        <div className="mx-auto max-w-2xl">
          <div className="mb-4 flex items-end justify-between px-3">
            <div>
              <h2 id="roster-title" className="text-sm font-medium text-foreground">Featured</h2>
              <p className="text-xs text-text-3">A few people on ETH right now.</p>
            </div>
            <Link to="/members" className="flex items-center gap-1 text-xs text-text-2 hover:text-foreground">
              All members <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
          <div className="divide-y divide-white/[0.05] rounded-xl border border-border bg-eth-bg-2/60 p-1">
            {roster.map((m) => (
              <MemberRow key={m.id} m={m} />
            ))}
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  )
}
