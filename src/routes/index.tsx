import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { Wordmark, EthMark } from '@/components/eth/logo'
import { MemberRow } from '@/components/eth/member-row'
import { SiteFooter } from '@/components/eth/site-footer'
import { SITE, listedMembers } from '@/lib/fixtures'
import { cdn, srcSet } from '@/lib/img'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/')({
  component: Home,
})

type Phase = 'intro' | 'leaving' | 'main'
const SESSION_KEY = 'eth:entered'

function Home() {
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
    window.setTimeout(() => setPhase('main'), 650)
  }, [])

  return (
    <div className="relative min-h-svh overflow-clip bg-black text-white">
      {phase !== 'main' && <Intro phase={phase} onEnter={enter} />}
      <Main visible={phase === 'main' || phase === 'leaving'} />
    </div>
  )
}

function Intro({ phase, onEnter }: { phase: Phase; onEnter: () => void }) {
  return (
    <button
      type="button"
      onClick={onEnter}
      aria-label="Click to enter ETH"
      className={cn(
        'eth-intro grain fixed inset-0 z-50 flex min-h-svh w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-black px-6 text-white outline-none transition-[opacity,filter] duration-700 ease-out focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70 motion-reduce:transition-none',
        phase === 'leaving' && 'pointer-events-none opacity-0 blur-sm',
      )}
    >
      <img
        src={cdn('/img/hero.png', 1600)}
        srcSet={srcSet('/img/hero.png', [800, 1200, 1600, 2400])}
        sizes="100vw"
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-[0.22] grayscale"
      />
      <span className="eth-intro-shade pointer-events-none absolute inset-0" />
      <span className="vignette pointer-events-none absolute inset-0 opacity-70" />

      <span className="relative flex flex-col items-center">
        <span className="mb-7 flex items-center gap-3 text-white">
          <EthMark className="size-7" />
          <Wordmark className="text-xl tracking-[0.16em] sm:text-2xl" />
        </span>
        <span className="eth-intro-rule mb-6 h-px w-12" />
        <span className="text-[10px] font-medium uppercase tracking-[0.34em] text-white/75">
          A private circle
        </span>
        <span className="mt-3 text-xs tracking-[0.22em] text-white/50">
          Click to enter
        </span>
      </span>

      <span className="absolute bottom-7 left-0 right-0 flex items-center justify-center gap-2 text-[10px] uppercase tracking-[0.22em] text-white/35">
        <span className="size-1 rounded-full bg-white/45" />
        ethereums.me
      </span>
    </button>
  )
}

function Main({ visible }: { visible: boolean }) {
  const roster = listedMembers().slice(0, 5)
  const rosterRef = useRef<HTMLElement>(null)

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
            <span className="mr-[-0.22em]">ETH</span>
          </h1>
          <p className={cn('mt-6 max-w-lg text-base text-white/85', visible && 'eth-rise [animation-delay:150ms]')}>{SITE.tagline}</p>
          <p className={cn('mt-2 max-w-md text-sm leading-relaxed text-white/50', visible && 'eth-rise [animation-delay:250ms]')}>{SITE.supporting}</p>
          <div className={cn('mt-9 flex flex-wrap items-center justify-center gap-2', visible && 'eth-rise [animation-delay:350ms]')}>
            <Link to="/discover" className="eth-button eth-button-primary">
              Explore ETH <ArrowUpRight className="size-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => rosterRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="eth-button eth-button-secondary"
            >
              Members
            </button>
            <a href="https://discord.gg/reimburse" target="_blank" rel="noreferrer" className="eth-button eth-button-secondary">
              Discord <ArrowUpRight className="size-3.5" />
            </a>
          </div>
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-content items-center justify-between border-t border-white/[0.08] px-4 py-5 text-[10px] uppercase tracking-[0.18em] text-white/40 sm:px-6">
          <span>Invite only</span>
          <span className="font-mono tracking-normal">{listedMembers().length} members</span>
        </div>
      </section>

      <section ref={rosterRef} className="min-h-[50vh] bg-black px-4 py-16 sm:px-6" aria-labelledby="roster-title">
        <div className="mx-auto max-w-2xl">
          <div className="mb-4 flex items-end justify-between px-1">
            <div>
              <h2 id="roster-title" className="text-sm font-medium text-white">Featured</h2>
              <p className="mt-1 text-xs text-white/45">A few people on ETH right now.</p>
            </div>
            <Link to="/members" className="flex items-center gap-1 text-xs text-white/55 transition-colors hover:text-white">
              All members <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
          <div className="eth-roster divide-y divide-white/[0.07] rounded-xl border border-white/[0.09] bg-[#050505] p-1">
            {roster.map((m) => <MemberRow key={m.id} m={m} />)}
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  )
}
