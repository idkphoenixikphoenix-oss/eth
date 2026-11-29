import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import type { ProfileMusic, SiteMusic } from '@/lib/music'
import { resolveMusicSource } from '@/lib/music'

/** Site-persistent audio element: route changes only replace the source when priority changes. */
export function GlobalAudioController({ config, profileMusic }: { config: SiteMusic; profileMusic?: ProfileMusic | null }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [blocked, setBlocked] = useState(false)
  const [playing, setPlaying] = useState(false)
  const resolved = resolveMusicSource(config, profileMusic)
  useEffect(() => {
    const element = audio.current
    if (!element) return
    if (!resolved.src) { element.pause(); setPlaying(false); setBlocked(false); return }
    if (element.src !== new URL(resolved.src, window.location.href).href) element.src = resolved.src
    element.volume = resolved.volume
    if (config.autoplay) void element.play().then(() => { setBlocked(false); setPlaying(true) }).catch(() => { setBlocked(true); setPlaying(false) })
    else if (!playing) setBlocked(true)
  }, [resolved.src, resolved.volume, config.autoplay])
  if (!resolved.src) return null
  return <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-white/10 bg-[#111318]/90 px-3 py-2 text-xs text-text-2 shadow-xl backdrop-blur-xl" aria-live="polite">
    <audio ref={audio} loop preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => { setBlocked(true); setPlaying(false) }} />
    <span>{resolved.priority === 'profile' ? 'Profile music' : 'ETH radio'}</span>
    <button type="button" aria-label={playing ? 'Pause music' : 'Play music'} onClick={() => { const player = audio.current; if (!player) return; if (playing) player.pause(); else void player.play().then(() => setBlocked(false)).catch(() => setBlocked(true)) }} className="grid size-7 place-items-center rounded-full hover:bg-white/10">
      {playing ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
    </button>
    {blocked && <span className="sr-only">Select play to start audio; browsers may block autoplay.</span>}
  </div>
}
