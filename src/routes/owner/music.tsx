import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { LoaderCircle, Music2, Pause, Play, Upload } from 'lucide-react'
import type { SiteMusic } from '@/lib/music'

export const Route = createFileRoute('/owner/music')({
  component: OwnerMusicPage,
})

const emptySettings: SiteMusic = { enabled: false, src: null, volume: 25, autoplay: false }

function OwnerMusicPage() {
  const [settings, setSettings] = useState<SiteMusic>(emptySettings)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [file, setFile] = useState<File | null>(null)

  useEffect(() => {
    let active = true
    fetch('/api/music', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load music settings.')
        return await response.json() as SiteMusic
      })
      .then((value) => { if (active) setSettings(value) })
      .catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : 'Could not load music settings.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function saveSettings(next: SiteMusic) {
    setSaving(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'music-settings', enabled: next.enabled, autoplay: next.autoplay, volume: next.volume }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Could not save music settings.')
      setSettings(next)
      setMessage('Music settings saved.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save music settings.')
    } finally {
      setSaving(false)
    }
  }

  async function uploadTrack() {
    if (!file) return
    setSaving(true)
    setMessage('')
    try {
      const form = new FormData()
      form.set('audio', file)
      const response = await fetch('/api/admin', { method: 'POST', body: form })
      const result = await response.json() as { error?: string; src?: string }
      if (!response.ok || !result.src) throw new Error(result.error ?? 'Could not upload the track.')
      setSettings((current) => ({ ...current, src: result.src!, enabled: true }))
      setFile(null)
      setMessage('Track uploaded and enabled. Save settings to keep your playback preferences.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not upload the track.')
    } finally {
      setSaving(false)
    }
  }

  async function migrateAssetsToR2() {
    setSaving(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'migrate-music-to-r2' }),
      })
      const result = await response.json() as { error?: string; migrated?: number; hasMore?: boolean }
      if (!response.ok) throw new Error(result.error ?? 'Could not migrate music assets.')
      setMessage(`Moved ${result.migrated ?? 0} audio file(s) to Cloudflare R2.${result.hasMore ? ' Run again to continue the next batch.' : ' All legacy uploads are migrated.'}`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not migrate music assets.')
    } finally {
      setSaving(false)
    }
  }

  const update = (patch: Partial<SiteMusic>) => setSettings((current) => ({ ...current, ...patch }))

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <header>
        <p className="font-mono text-[10px] uppercase tracking-[.2em] text-text-3">Site settings / Audio</p>
        <h1 className="mt-2 flex items-center gap-2 text-xl font-semibold"><Music2 className="size-5 text-text-2" /> Global music</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-text-2">Manage the optional site-wide track. A member’s own enabled profile track takes priority. Playback always follows browser autoplay rules.</p>
      </header>

      <section className="glass space-y-5 rounded-2xl p-5 sm:p-6" aria-labelledby="track-heading">
        <div>
          <h2 id="track-heading" className="text-sm font-medium">Track</h2>
          <p className="mt-1 break-all font-mono text-xs text-text-3">{settings.src ?? 'No global track uploaded'}</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-xs text-text-2">Upload audio
            <input className="mt-2 block w-full text-xs file:mr-3 file:rounded-md file:border file:border-border file:bg-white/[0.04] file:px-3 file:py-2 file:text-text-2" type="file" accept="audio/mpeg,audio/ogg,audio/wav,audio/mp4,audio/aac,audio/webm" onChange={(event) => setFile(event.currentTarget.files?.[0] ?? null)} />
            <span className="mt-1 block text-[11px] text-text-3">MP3, OGG, WAV, MP4, AAC or WebM. Maximum 15 MB.</span>
          </label>
          <button type="button" disabled={!file || saving} onClick={() => void uploadTrack()} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs hover:bg-white/[0.05] disabled:opacity-50"><Upload className="size-3.5" /> Upload</button>
          <button type="button" disabled={saving} onClick={() => void migrateAssetsToR2()} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs hover:bg-white/[0.05] disabled:opacity-50">Migrate existing tracks to R2</button>
        </div>
      </section>

      <section className="glass space-y-5 rounded-2xl p-5 sm:p-6" aria-labelledby="playback-heading">
        <div><h2 id="playback-heading" className="text-sm font-medium">Playback</h2><p className="mt-1 text-xs text-text-3">Changes are applied through the owner-only server API.</p></div>
        <label className="flex items-center justify-between gap-4 text-sm"><span><span className="block">Enable global music</span><span className="text-xs text-text-3">Show the player when a track is available</span></span><input type="checkbox" checked={settings.enabled} onChange={(event) => update({ enabled: event.currentTarget.checked })} /></label>
        <label className="flex items-center justify-between gap-4 text-sm"><span><span className="block">Try autoplay</span><span className="text-xs text-text-3">Browsers may require a visitor to press play</span></span><input type="checkbox" checked={settings.autoplay} onChange={(event) => update({ autoplay: event.currentTarget.checked })} /></label>
        <label className="block text-sm">Volume <span className="ml-2 font-mono text-xs text-text-3">{settings.volume}%</span><input className="mt-3 block w-full accent-[#758DEB]" type="range" min="0" max="100" value={settings.volume} onChange={(event) => update({ volume: Number(event.currentTarget.value) })} /></label>
        {message && <p role="status" className="rounded-lg border border-border bg-white/[0.03] px-3 py-2 text-xs text-text-2">{message}</p>}
        <button type="button" disabled={saving || loading} onClick={() => void saveSettings(settings)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-foreground px-3 text-xs font-medium text-background disabled:opacity-50">{saving || loading ? <LoaderCircle className="size-3.5 animate-spin" /> : settings.enabled ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}Save playback settings</button>
      </section>
    </div>
  )
}
