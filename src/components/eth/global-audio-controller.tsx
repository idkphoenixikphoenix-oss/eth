import { useEffect, useRef, useState } from 'react'
import { Music2, Pause, Play, Volume2, VolumeX } from 'lucide-react'

import type { ProfileMusic, SiteMusic } from '@/lib/music'
import { resolveMusicSource } from '@/lib/music'

/** Site-persistent audio element: route changes only replace the source when priority changes. */
export function GlobalAudioController({ config, profileMusic }: { config: SiteMusic; profileMusic?: ProfileMusic | null }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [blocked, setBlocked] = useState(false)
  const [playing, setPlaying] = useState(false)
  const resolved = resolveMusicSource(config, profileMusic)
  const volumeKey = `${resolved.src ?? ''}:${resolved.volume}`
  const [volumeState, setVolumeState] = useState({ key: volumeKey, value: resolved.volume })
  const volume = volumeState.key === volumeKey ? volumeState.value : resolved.volume

  useEffect(() => {
    const element = audio.current
    if (!element) return

    if (!resolved.src) {
      element.pause()
      return
    }

    if (element.src !== new URL(resolved.src, window.location.href).href) {
      element.src = resolved.src
    }

    element.volume = resolved.volume

    if (config.autoplay) {
      void element.play()
        .then(() => {
          setBlocked(false)
          setPlaying(true)
        })
        .catch(() => {
          setBlocked(true)
          setPlaying(false)
        })
    }
  }, [resolved.src, resolved.volume, config.autoplay])

  useEffect(() => {
    if (audio.current) audio.current.volume = volume
  }, [volume])

  if (!resolved.src) return null

  const isProfile = resolved.priority === 'profile'

  const togglePlayback = () => {
    const player = audio.current
    if (!player) return

    if (playing) {
      player.pause()
      return
    }

    void player.play()
      .then(() => setBlocked(false))
      .catch(() => {
        setBlocked(true)
        setPlaying(false)
      })
  }

  const toggleMute = () => {
    setVolumeState({ key: volumeKey, value: volume > 0 ? 0 : (resolved.volume || 0.25) })
  }

  return (
    <section
      className="fixed bottom-5 right-5 z-50 w-[min(21rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-white/[0.11] bg-[#090a0e]/95 p-3.5 text-white shadow-[0_16px_60px_rgba(0,0,0,0.48)] backdrop-blur-2xl"
      aria-label="Music player"
    >
      <audio
        ref={audio}
        loop
        preload="none"
        onPlay={() => {
          setPlaying(true)
          setBlocked(false)
        }}
        onPause={() => setPlaying(false)}
        onError={() => {
          setBlocked(true)
          setPlaying(false)
        }}
      />

      <div className="flex items-center gap-3">
        <div className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-white/[0.12] to-white/[0.025]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(148,166,244,0.18),transparent_70%)]" />
          <Music2 className="relative size-5 text-white/80" />
          {playing && (
            <span className="absolute bottom-1 right-1 size-1.5 rounded-full bg-[#9eafff] shadow-[0_0_8px_rgba(158,175,255,0.9)]" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold tracking-[-0.02em] text-white">
            {isProfile ? 'Profile soundtrack' : 'ETH radio'}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-[9px] font-semibold uppercase tracking-[0.17em] text-white/40">
              {playing ? 'Now playing' : blocked ? 'Playback blocked' : 'Ready to play'}
            </span>
            <span className="size-0.5 rounded-full bg-white/25" />
            <span className="text-[10px] text-white/45">
              {isProfile ? 'Profile audio' : 'Global audio'}
            </span>
          </div>
        </div>

        <div className="flex h-7 shrink-0 items-center gap-[3px]" aria-hidden="true">
          {[10, 17, 12, 20, 14].map((height, index) => (
            <span
              key={index}
              className={`w-[3px] rounded-full bg-[#a5b3ff] ${playing ? 'animate-pulse opacity-90' : 'opacity-35'}`}
              style={{
                height: `${height}px`,
                animationDelay: `${index * 110}ms`,
                animationDuration: `${550 + index * 100}ms`,
              }}
            />
          ))}
        </div>

        <button
          type="button"
          aria-label={playing ? 'Pause music' : 'Play music'}
          onClick={togglePlayback}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-[#090a0e] shadow-[0_2px_14px_rgba(255,255,255,0.12)] transition hover:scale-[1.04] hover:bg-white/90 active:scale-95"
        >
          {playing
            ? <Pause className="size-4 fill-current" />
            : <Play className="ml-0.5 size-4 fill-current" />}
        </button>
      </div>

      <div className="mt-3 flex items-center gap-2.5 border-t border-white/[0.07] pt-3">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={volume > 0 ? 'Mute music' : 'Unmute music'}
          className="grid size-6 shrink-0 place-items-center text-white/45 transition hover:text-white"
        >
          {volume > 0
            ? <Volume2 className="size-4" />
            : <VolumeX className="size-4" />}
        </button>

        <input
          aria-label="Music volume"
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={(event) => setVolumeState({ key: volumeKey, value: Number(event.target.value) })}
          className="h-1 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-[#a5b3ff]"
        />

        <span className="w-8 text-right font-mono text-[10px] tabular-nums text-white/40">
          {Math.round(volume * 100)}%
        </span>
      </div>

      {blocked && (
        <p className="mt-2 text-[10px] leading-relaxed text-white/40">
          Press play to start audio. Your browser may block automatic playback.
        </p>
      )}
    </section>
  )
}
