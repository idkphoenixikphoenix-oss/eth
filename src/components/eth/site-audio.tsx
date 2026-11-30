import { useEffect, useState } from 'react'
import { GlobalAudioController } from './global-audio-controller'
import type { ProfileMusic, SiteMusic } from '@/lib/music'
const emptySettings: SiteMusic = { enabled: false, src: null, volume: 25, autoplay: false }
export function SiteAudio() {
  const [config, setConfig] = useState<SiteMusic>(emptySettings)
  const [profileMusic, setProfileMusic] = useState<ProfileMusic | null>(null)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let active = true
    fetch('/api/music', { cache: 'no-store' })
      .then(async (response) => { if (!response.ok) throw new Error('Music settings unavailable'); return await response.json() as SiteMusic })
      .then((value) => { if (active) setConfig(value) })
      .catch(() => {})
      .finally(() => { if (active) setLoaded(true) })
    const onProfileMusic = (event: Event) => setProfileMusic((event as CustomEvent<ProfileMusic | null>).detail ?? null)
    window.addEventListener('eth:profile-music', onProfileMusic)
    return () => { active = false; window.removeEventListener('eth:profile-music', onProfileMusic) }
  }, [])
  return loaded ? <GlobalAudioController config={config} profileMusic={profileMusic} /> : null
}