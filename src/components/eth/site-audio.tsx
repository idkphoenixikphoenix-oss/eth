import { useEffect, useState } from 'react'
import { GlobalAudioController } from './global-audio-controller'
import type { SiteMusic } from '@/lib/music'

const emptySettings: SiteMusic = { enabled: false, src: null, volume: 25, autoplay: false }

/** Fetches the public site audio configuration without delaying the app shell. */
export function SiteAudio() {
  const [config, setConfig] = useState<SiteMusic>(emptySettings)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/music', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Music settings unavailable')
        return await response.json() as SiteMusic
      })
      .then((value) => { if (active) setConfig(value) })
      .catch(() => { /* An unavailable integration should not affect page rendering. */ })
      .finally(() => { if (active) setLoaded(true) })
    return () => { active = false }
  }, [])

  return loaded ? <GlobalAudioController config={config} /> : null
}
