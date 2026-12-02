import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Check, LoaderCircle, Save } from 'lucide-react'

export const Route = createFileRoute('/owner/tools/$section')({ component: OwnerTool })

type Field = { key: string; label: string; type: 'text' | 'textarea' | 'number' | 'toggle' | 'select'; help?: string; options?: string[]; min?: number; max?: number }
type SettingSection = { title: string; description: string; fields: Field[]; defaults: Record<string, unknown> }

const sections: Record<string, SettingSection> = {
  homepage: { title: 'Homepage', description: 'Control the public ETH homepage content and featured presentation.', fields: [
    { key: 'eyebrow', label: 'Eyebrow', type: 'text' }, { key: 'headline', label: 'Headline', type: 'text' },
    { key: 'description', label: 'Description', type: 'textarea' }, { key: 'primaryLabel', label: 'Primary action label', type: 'text' },
    { key: 'primaryUrl', label: 'Primary action URL', type: 'text' }, { key: 'showCommunityStats', label: 'Show community statistics', type: 'toggle' },
    { key: 'showFeaturedMembers', label: 'Show featured members', type: 'toggle' },
  ], defaults: { eyebrow: 'ETH', headline: 'A private network.', description: 'Invite-only profiles and projects.', primaryLabel: 'Discover', primaryUrl: '/discover', showCommunityStats: true, showFeaturedMembers: true } },
  entrance: { title: 'Entrance', description: 'Tune the connection sequence shown before entering ETH.', fields: [
    { key: 'enabled', label: 'Enable entrance sequence', type: 'toggle' }, { key: 'duration', label: 'Stage duration (ms)', type: 'number', min: 250, max: 10000 },
    { key: 'title', label: 'Sequence title', type: 'text' }, { key: 'subtitle', label: 'Sequence subtitle', type: 'text' },
    { key: 'skipLabel', label: 'Enter button label', type: 'text' },
  ], defaults: { enabled: true, duration: 1200, title: 'Establishing connection', subtitle: 'A private network.', skipLabel: 'Enter ETH' } },
  appearance: { title: 'Appearance', description: 'Set the platform-wide visual defaults. Profile-level customizations remain independent.', fields: [
    { key: 'accent', label: 'Accent color', type: 'text', help: 'Hex color, for example #758DEB.' }, { key: 'surface', label: 'Surface style', type: 'select', options: ['near-black', 'soft-black', 'midnight'] },
    { key: 'density', label: 'Interface density', type: 'select', options: ['comfortable', 'compact'] }, { key: 'grain', label: 'Show subtle grain texture', type: 'toggle' },
    { key: 'vignette', label: 'Show vignette', type: 'toggle' },
  ], defaults: { accent: '#758DEB', surface: 'near-black', density: 'comfortable', grain: true, vignette: true } },
  templates: { title: 'Templates', description: 'Manage which profile layouts are available to members.', fields: [
    { key: 'defaultLayout', label: 'Default layout', type: 'select', options: ['default', 'portfolio', 'minimal'] },
    { key: 'enabledLayouts', label: 'Available layouts (comma-separated)', type: 'text', help: 'Use default, portfolio, minimal.' },
    { key: 'allowCustomAccent', label: 'Allow delegated admins to change accent colors', type: 'toggle' },
    { key: 'allowCustomBackground', label: 'Allow delegated admins to change profile backgrounds', type: 'toggle' },
  ], defaults: { defaultLayout: 'default', enabledLayouts: 'default, portfolio, minimal', allowCustomAccent: true, allowCustomBackground: true } },
  effects: { title: 'Effects', description: 'Set the global motion and visual-effect defaults.', fields: [
    { key: 'defaultEffect', label: 'Default effect', type: 'select', options: ['none', 'glow', 'scanlines', 'grain'] },
    { key: 'allowProfileEffects', label: 'Allow member profile effects', type: 'toggle' },
    { key: 'transitions', label: 'Enable interface transitions', type: 'toggle' },
  ], defaults: { defaultEffect: 'none', allowProfileEffects: true, transitions: true } },
  cursor: { title: 'Cursor', description: 'Control cursor options available in profile customization.', fields: [
    { key: 'defaultCursor', label: 'Default cursor', type: 'select', options: ['default', 'crosshair', 'glow'] },
    { key: 'allowCustomCursor', label: 'Allow custom cursors', type: 'toggle' }, { key: 'allowTrails', label: 'Allow cursor trails', type: 'toggle' },
  ], defaults: { defaultCursor: 'default', allowCustomCursor: true, allowTrails: true } },
  sounds: { title: 'Sounds', description: 'Set sound defaults and member customization limits.', fields: [
    { key: 'enabled', label: 'Enable interface sounds', type: 'toggle' }, { key: 'defaultVolume', label: 'Default volume (0-100)', type: 'number', min: 0, max: 100 },
    { key: 'allowClickSounds', label: 'Allow click sounds', type: 'toggle' }, { key: 'allowHoverSounds', label: 'Allow hover sounds', type: 'toggle' },
    { key: 'cooldownMs', label: 'Sound cooldown (ms)', type: 'number', min: 0, max: 5000 },
  ], defaults: { enabled: true, defaultVolume: 35, allowClickSounds: true, allowHoverSounds: true, cooldownMs: 180 } },
  discovery: { title: 'Discovery', description: 'Configure public discovery visibility and featured content settings.', fields: [
    { key: 'enabled', label: 'Enable discovery page', type: 'toggle' }, { key: 'showNewMembers', label: 'Show recently joined members', type: 'toggle' },
    { key: 'showFeatured', label: 'Show featured profiles', type: 'toggle' }, { key: 'showProjects', label: 'Show project spotlights', type: 'toggle' },
    { key: 'maxFeatured', label: 'Maximum featured profiles', type: 'number', min: 1, max: 24 },
  ], defaults: { enabled: true, showNewMembers: true, showFeatured: true, showProjects: true, maxFeatured: 6 } },
  comments: { title: 'Comments', description: 'Review member comments, approve submissions, hide abuse and resolve reports.', fields: [
    { key: 'enabled', label: 'Allow members to comment on profiles', type: 'toggle' },
    { key: 'requireApproval', label: 'Require owner approval', type: 'toggle' }, { key: 'maxLength', label: 'Maximum comment length', type: 'number', min: 20, max: 2000 },
  ], defaults: { enabled: false, requireApproval: true, maxLength: 500 } },
  reactions: { title: 'Reactions', description: 'Review real reaction totals and configure which reactions members may use.', fields: [
    { key: 'enabled', label: 'Enable profile reactions', type: 'toggle' }, { key: 'allowedKinds', label: 'Allowed reaction kinds (comma-separated)', type: 'text' },
  ], defaults: { enabled: true, allowedKinds: 'like,dislike' } },
  integrations: { title: 'Integrations', description: 'Control platform integration switches, inspect live configuration health, and manage local integration setup. Secret values remain server-side.', fields: [
    { key: 'discordEnabled', label: 'Discord integration enabled', type: 'toggle' }, { key: 'presenceEnabled', label: 'Discord presence display', type: 'toggle' },
    { key: 'musicEnabled', label: 'Global music feature', type: 'toggle' }, { key: 'mediaEnabled', label: 'R2 media storage', type: 'toggle' },
    { key: 'statusNote', label: 'Internal integration note', type: 'textarea' },
  ], defaults: { discordEnabled: true, presenceEnabled: true, musicEnabled: true, mediaEnabled: true, statusNote: 'Credentials are managed in the deployment environment.' } },
  settings: { title: 'Settings', description: 'General platform controls and owner-facing operational preferences.', fields: [
    { key: 'siteName', label: 'Site name', type: 'text' }, { key: 'maintenanceMode', label: 'Pause member sign-in and invitation redemption', type: 'toggle' },
    { key: 'allowInvitations', label: 'Allow invitation redemption', type: 'toggle' }, { key: 'defaultProfileVisibility', label: 'Default profile visibility', type: 'select', options: ['draft', 'public', 'unlisted'] },
    { key: 'supportContact', label: 'Support contact', type: 'text' },
  ], defaults: { siteName: 'ETH', maintenanceMode: false, allowInvitations: true, defaultProfileVisibility: 'draft', supportContact: '' } },
}

function OwnerTool() {
  const { section } = Route.useParams()
  const config = sections[section]
  const [value, setValue] = useState<Record<string, unknown>>({})
  const [loadedSection, setLoadedSection] = useState<string | null>(null)
  const loading = loadedSection !== section
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [extra, setExtra] = useState<Record<string, unknown> | null>(null)

  useEffect(() => {
    let live = true
    const action = section === 'audit' || section === 'analytics' || section === 'media' ? section : section === 'comments' ? 'comments' : section === 'reactions' ? 'reactions' : 'settings'
    const load = async () => {
      const response = await fetch(`/api/owner-settings?action=${action}`, { cache: 'no-store' })
      const data = await response.json() as Record<string, unknown>
      if (!response.ok) throw new Error(String(data.error ?? 'Could not load data.'))
      if (section !== 'integrations') return data
      const statusResponse = await fetch('/api/owner-settings?action=integration-status', { cache: 'no-store' })
      const status = await statusResponse.json() as Record<string, unknown>
      if (!statusResponse.ok) throw new Error(String(status.error ?? 'Could not load integration status.'))
      return { ...data, integrationStatus: status.integrations, integrationCheckedAt: status.checkedAt }
    }
    load()
      .then((data) => { if (!live) return; setError(''); setSaved(false); setExtra(data); if (config) { const all = data.settings as Record<string, Record<string, unknown>> | undefined; setValue({ ...config.defaults, ...(all?.[section] ?? {}) }) } })
      .catch((cause: unknown) => { if (live) setError(cause instanceof Error ? cause.message : 'Could not load data.') })
      .finally(() => { if (live) setLoadedSection(section) })
    return () => { live = false }
  }, [section, config])

  const title = config?.title ?? ({ audit: 'Audit log', analytics: 'Analytics', media: 'Media library' } as Record<string, string>)[section] ?? 'Owner tools'
  const description = config?.description ?? ({ audit: 'A record of owner actions and platform changes.', analytics: 'First-party platform metrics from the ETH database.', media: 'Manage assets stored for ETH profiles and global experiences.' } as Record<string, string>)[section] ?? 'Owner tools and platform controls.'
  const save = async () => {
    setSaving(true); setError(''); setSaved(false)
    try {
      const response = await fetch('/api/owner-settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: section, value }) })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error ?? 'Save failed.')
      setSaved(true)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Save failed.') }
    finally { setSaving(false) }
  }

  if (!config && !['audit', 'analytics', 'media'].includes(section)) return <div className="space-y-2"><h1 className="text-lg font-semibold">Tool not found</h1><p className="text-sm text-text-2">This owner tool does not exist.</p></div>

  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[.16em] text-text-3">Control / {section}</p><h1 className="mt-1 text-lg font-semibold tracking-tight">{title}</h1><p className="mt-1 max-w-2xl text-sm text-text-2">{description}</p></div>{config && <button onClick={save} disabled={saving || loading} className="inline-flex h-9 items-center gap-2 rounded-md bg-foreground px-3 text-xs font-medium text-background disabled:opacity-50">{saving ? <LoaderCircle className="size-3.5 animate-spin" /> : saved ? <Check className="size-3.5" /> : <Save className="size-3.5" />}{saving ? 'Saving' : saved ? 'Saved' : 'Save changes'}</button>}</div>
    {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-sm text-rose-200">{error}</p>}
    {loading ? <div className="rounded-xl border border-border p-8 text-sm text-text-3">Loading…</div> : config ? <div className="max-w-3xl divide-y divide-border rounded-xl border border-border bg-eth-bg-2">{config.fields.map((field) => <div key={field.key} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0 sm:max-w-[48%]"><label htmlFor={field.key} className="text-sm font-medium">{field.label}</label>{field.help && <p className="mt-1 text-xs text-text-3">{field.help}</p>}</div><div className="w-full sm:max-w-sm">{field.type === 'toggle' ? <button id={field.key} type="button" role="switch" aria-checked={value[field.key] === true} onClick={() => setValue((current) => ({ ...current, [field.key]: current[field.key] !== true }))} className={`relative h-6 w-11 rounded-full transition-colors ${value[field.key] === true ? 'bg-[#758DEB]' : 'bg-white/15'}`}><span className={`absolute top-1 size-4 rounded-full bg-white transition-transform ${value[field.key] === true ? 'left-6' : 'left-1'}`} /></button> : field.type === 'textarea' ? <textarea id={field.key} value={String(value[field.key] ?? '')} onChange={(event) => setValue((current) => ({ ...current, [field.key]: event.target.value }))} rows={3} className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-[#758DEB]" /> : field.type === 'select' ? <select id={field.key} value={String(value[field.key] ?? '')} onChange={(event) => setValue((current) => ({ ...current, [field.key]: event.target.value }))} className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-[#758DEB]">{field.options?.map((option) => <option key={option} value={option}>{option}</option>)}</select> : <input id={field.key} type={field.type === 'number' ? 'number' : 'text'} min={field.min} max={field.max} value={String(value[field.key] ?? '')} onChange={(event) => setValue((current) => ({ ...current, [field.key]: field.type === 'number' ? Number(event.target.value) : event.target.value }))} className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-[#758DEB]" />}</div></div>)}</div> : <ToolData section={section} data={extra} />}
    {!loading && section === 'reactions' && <section className="max-w-3xl rounded-xl border border-border bg-eth-bg-2 p-4"><h2 className="text-sm font-medium">Recorded reactions</h2>{((extra?.reactions as { kind: string; total: number }[] | undefined) ?? []).length ? <div className="mt-3 flex flex-wrap gap-2">{(extra?.reactions as { kind: string; total: number }[]).map((item) => <span key={item.kind} className="rounded-md border border-border px-3 py-2 text-xs"><span className="capitalize">{item.kind}</span><strong className="ml-3 font-mono">{item.total.toLocaleString('en')}</strong></span>)}</div> : <p className="mt-2 text-sm text-text-3">No reactions have been recorded yet.</p>}</section>}
    {!loading && section === 'integrations' && <IntegrationDiagnostics status={(extra?.integrationStatus as Record<string, boolean> | undefined) ?? {}} checkedAt={String(extra?.integrationCheckedAt ?? '')} />}
    {!loading && section === 'comments' && <CommentsModeration initial={(extra?.comments as ModerationComment[] | undefined) ?? []} />}
  </div>
}



type IntegrationItem = { key: string; label: string; detail: string; required: boolean }

function IntegrationDiagnostics({ status, checkedAt }: { status: Record<string, boolean>; checkedAt: string }) {
  const items: IntegrationItem[] = [
    { key: 'ownerAllowlist', label: 'Primary owner allowlist', detail: 'Confirms the owner email allowlist is available to the Worker.', required: true },
    { key: 'localOwnerSessionAuth', label: 'Local owner session auth', detail: 'Local-development only. It should be disabled or absent in deployed environments.', required: false },
    { key: 'discordBotToken', label: 'Discord bot token', detail: 'Required to resolve Discord user IDs and verify account details.', required: true },
    { key: 'discordGuildId', label: 'Discord server ID', detail: 'Required for guild username lookup and live presence ingestion.', required: true },
    { key: 'gatewayIngestSecret', label: 'Gateway ingest secret', detail: 'Authenticates the separate Discord Gateway presence service.', required: false },
    { key: 'gatewayIngestUrl', label: 'Gateway ingest URL', detail: 'Endpoint used by the persistent Discord Gateway service.', required: false },
    { key: 'r2Bucket', label: 'Cloudflare R2 media bucket', detail: 'Required for media library and global music storage.', required: true },
  ]
  const missingRequired = items.filter((item) => item.required && status[item.key] !== true)
  return <section className="max-w-3xl space-y-4 rounded-xl border border-border bg-eth-bg-2 p-4">
    <div><h2 className="text-sm font-semibold">Live integration diagnostics</h2><p className="mt-1 text-xs text-text-3">Configuration presence only. Secret values are never read back or exposed to the browser.</p></div>
    <div className="space-y-2">{items.map((item) => <div key={item.key} className="flex items-start gap-3 rounded-lg border border-border bg-background/40 p-3">
      <span className={`mt-0.5 size-2 shrink-0 rounded-full ${status[item.key] ? 'bg-emerald-400' : item.required ? 'bg-rose-400' : 'bg-amber-400'}`} />
      <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="text-xs font-medium">{item.label}</p><span className="text-[10px] text-text-3">{status[item.key] ? 'Configured' : item.required ? 'Missing · required' : 'Not configured · optional'}</span></div><p className="mt-1 text-[11px] leading-relaxed text-text-3">{item.detail}</p></div>
    </div>)}</div>
    {missingRequired.length > 0 && <div className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-3"><p className="text-xs font-medium text-amber-200">Action required</p><p className="mt-1 text-xs leading-relaxed text-text-2">Add the missing values to your local <code>.dev.vars</code> file, then restart <code>pnpm dev</code>. Do not paste bot tokens into this editor, browser, or chat.</p><pre className="mt-3 overflow-x-auto rounded-md bg-black/30 p-3 text-[11px] leading-relaxed text-text-2">{['DISCORD_BOT_TOKEN=your_bot_token_here', 'DISCORD_GUILD_ID=your_server_id_here', 'ETH_GATEWAY_INGEST_SECRET=your_random_64_character_secret', 'ETH_GATEWAY_INGEST_URL=http://localhost:3000/api/discord-presence'].join('\n')}</pre><p className="mt-2 text-[11px] text-text-3">Generate one random secret and use the same value for ETH_GATEWAY_INGEST_SECRET in .dev.vars and your Gateway service. For local use, the URL above is correct. Get the bot token from Discord Developer Portal → Your Application → Bot. Keep it private.</p></div>}
    {checkedAt && <p className="text-[10px] text-text-3">Checked {new Date(checkedAt).toLocaleString()}</p>}
  </section>
}

type ModerationComment = { id: string; body: string; status: string; createdAt: string | number | Date; profileUsername: string; authorName: string; authorUsername: string; reports: number }

function CommentsModeration({ initial }: { initial: ModerationComment[] }) {
  const [comments, setComments] = useState(initial)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const moderate = async (id: string, status: 'approved' | 'hidden' | 'removed') => {
    setBusy(id); setError('')
    try {
      const response = await fetch('/api/owner-settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'comment-moderate', id, status }) })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error ?? 'Moderation action failed.')
      setComments((items) => items.map((item) => item.id === id ? { ...item, status } : item))
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Moderation action failed.') }
    finally { setBusy(null) }
  }
  return <section className="max-w-4xl space-y-3">
    <div className="flex items-center justify-between"><p className="text-xs text-text-3">Latest 200 comments and reports</p><span className="text-xs text-text-3">{comments.filter((item) => item.status === 'pending').length} pending</span></div>
    {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
    {comments.length ? comments.map((comment) => <article key={comment.id} className="rounded-xl border border-border bg-eth-bg-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="text-sm font-medium">{comment.authorName} <span className="font-mono text-xs font-normal text-text-3">@{comment.authorUsername}</span></p><p className="mt-0.5 text-[11px] text-text-3">On @{comment.profileUsername} · {new Date(comment.createdAt).toLocaleString('en', { timeZone: 'UTC' })} UTC</p></div><div className="flex items-center gap-2"><span className="rounded-md border border-border px-2 py-1 text-[10px] capitalize text-text-2">{comment.status}</span><span className={comment.reports ? 'text-[11px] text-rose-300' : 'text-[11px] text-text-3'}>{comment.reports} reports</span></div></div>
      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-text-2">{comment.body}</p>
      <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={busy === comment.id || comment.status === 'approved'} onClick={() => void moderate(comment.id, 'approved')} className="h-8 rounded-md border border-emerald-400/20 px-3 text-xs text-emerald-300 disabled:opacity-40">Approve</button><button type="button" disabled={busy === comment.id || comment.status === 'hidden'} onClick={() => void moderate(comment.id, 'hidden')} className="h-8 rounded-md border border-border px-3 text-xs text-text-2 disabled:opacity-40">Hide</button><button type="button" disabled={busy === comment.id || comment.status === 'removed'} onClick={() => void moderate(comment.id, 'removed')} className="h-8 rounded-md border border-rose-400/20 px-3 text-xs text-rose-300 disabled:opacity-40">Remove</button></div>
    </article>) : <div className="rounded-xl border border-border bg-eth-bg-2 px-4 py-12 text-center text-sm text-text-3">No comments have been submitted.</div>}
  </section>
}

function ToolData({ section, data }: { section: string; data: Record<string, unknown> | null }) {
  if (section === 'analytics') {
    const stats = data?.stats as Record<string, number> | undefined
    const daily = (data?.daily as { day: string; value: number }[] | undefined) ?? []
    const max = Math.max(1, ...daily.map((item) => item.value))
    return <div className="space-y-4"><div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{Object.entries(stats ?? {}).map(([key, value]) => <div key={key} className="rounded-xl border border-border bg-eth-bg-2 p-4"><p className="text-xs capitalize text-text-3">{key}</p><p className="mt-1 font-mono text-xl">{Number(value).toLocaleString('en')}</p></div>)}</div><section className="rounded-xl border border-border bg-eth-bg-2 p-4"><h2 className="text-sm font-medium">Daily profile views</h2>{daily.length ? <div className="mt-5 flex h-36 items-end gap-2">{daily.map((item) => <div key={item.day} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-2"><div title={`${item.value} views`} className="w-full rounded-t bg-[#758DEB]/80" style={{ height: `${Math.max(3, item.value / max * 100)}%` }} /><span className="truncate text-center text-[9px] text-text-3">{item.day.slice(5)}</span></div>)}</div> : <p className="py-8 text-sm text-text-3">No recorded profile views yet.</p>}</section></div>
  }
  if (section === 'audit') {
    const entries = (data?.entries as { id: string; actor: string; action: string; details: unknown; createdAt: string | number | Date }[] | undefined) ?? []
    return <section className="overflow-hidden rounded-xl border border-border bg-eth-bg-2"><div className="border-b border-border px-4 py-3 text-xs text-text-2">Latest 100 events</div>{entries.length ? <div className="divide-y divide-border">{entries.map((entry) => <div key={entry.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[1fr_auto]"><div><p className="text-sm">{entry.action}</p><p className="mt-1 text-xs text-text-3">{entry.actor}</p><p className="mt-1 break-all font-mono text-[10px] text-text-3">{JSON.stringify(entry.details)}</p></div><time className="text-[11px] text-text-3">{new Date(entry.createdAt).toLocaleString('en', { timeZone: 'UTC' })} UTC</time></div>)}</div> : <p className="px-4 py-10 text-center text-sm text-text-3">No audit events recorded yet.</p>}</section>
  }
  if (section === 'media') return <MediaLibrary assets={(data?.assets as MediaAsset[] | undefined) ?? []} />
  return <section className="rounded-xl border border-border bg-eth-bg-2 p-5"><p className="text-sm text-text-2">{String(data?.message ?? 'No data available.')}</p></section>
}


type MediaAsset = { id: string; fileName: string; contentType: string; bytes: number; kind: string; createdAt: string | number | Date }

function MediaLibrary({ assets: initialAssets }: { assets: MediaAsset[] }) {
  const [assets, setAssets] = useState(initialAssets)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')


  async function upload(file: File | undefined) {
    if (!file) return
    setUploading(true); setError(''); setNotice('')
    try {
      const form = new FormData()
      form.set('file', file)
      const response = await fetch('/api/owner-settings', { method: 'POST', body: form })
      const data = await response.json() as { error?: string; asset?: MediaAsset }
      if (!response.ok || !data.asset) throw new Error(data.error ?? 'Upload failed.')
      setAssets((current) => [data.asset!, ...current])
      setNotice('Upload complete.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Upload failed.')
    } finally { setUploading(false) }
  }

  async function remove(asset: MediaAsset) {
    if (!window.confirm(`Delete ${asset.fileName}? This cannot be undone.`)) return
    setError(''); setNotice('')
    try {
      const response = await fetch('/api/owner-settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'media-delete', id: asset.id }) })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error ?? 'Delete failed.')
      setAssets((current) => current.filter((item) => item.id !== asset.id))
      setNotice('Asset deleted.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Delete failed.') }
  }

  return <div className="max-w-4xl space-y-4">
    <section className="rounded-xl border border-border bg-eth-bg-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-sm font-medium">Upload an asset</h2><p className="mt-1 text-xs text-text-3">PNG, JPEG, WebP, GIF, MP3, OGG, WAV, MP4 or WebM. 25 MB maximum.</p></div>
        <label className={`inline-flex h-9 cursor-pointer items-center rounded-md bg-foreground px-3 text-xs font-medium text-background ${uploading ? 'pointer-events-none opacity-50' : ''}`}>
          {uploading ? 'Uploading…' : 'Choose file'}
          <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif,audio/mpeg,audio/ogg,audio/wav,audio/mp4,video/mp4,video/webm" disabled={uploading} onChange={(event) => { void upload(event.currentTarget.files?.[0]); event.currentTarget.value = '' }} />
        </label>
      </div>
      {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
      {notice && <p role="status" className="mt-3 text-xs text-emerald-300">{notice}</p>}
    </section>
    <section className="overflow-hidden rounded-xl border border-border bg-eth-bg-2">
      <div className="flex items-center justify-between border-b border-border px-4 py-3"><h2 className="text-sm font-medium">Stored assets</h2><span className="text-xs text-text-3">{assets.length} / 200 shown</span></div>
      {assets.length ? <div className="divide-y divide-border">{assets.map((asset) => <div key={asset.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-background text-[10px] uppercase text-text-3">{asset.kind === 'image' ? <img src={`/api/music/${asset.id}`} alt="" className="size-full object-cover" /> : asset.kind}</div>
        <div className="min-w-0 flex-1"><p className="truncate text-sm">{asset.fileName}</p><p className="mt-1 text-[11px] text-text-3">{asset.contentType} · {(asset.bytes / 1024 / 1024).toFixed(2)} MB · {new Date(asset.createdAt).toLocaleDateString('en', { timeZone: 'UTC' })}</p><p className="mt-1 truncate font-mono text-[10px] text-text-3">/api/music/{asset.id}</p></div>
        <button type="button" onClick={() => void navigator.clipboard?.writeText(`${window.location.origin}/api/music/${asset.id}`)} className="h-8 rounded-md border border-border px-2.5 text-xs text-text-2 hover:text-foreground">Copy URL</button>
        <button type="button" onClick={() => void remove(asset)} className="h-8 rounded-md border border-rose-400/20 px-2.5 text-xs text-rose-300 hover:bg-rose-400/10">Delete</button>
      </div>)}</div> : <p className="px-4 py-12 text-center text-sm text-text-3">No media uploaded yet.</p>}
    </section>
  </div>
}
