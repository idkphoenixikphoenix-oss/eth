import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowUpRight, Monitor, Plus, Smartphone, Trash2 } from 'lucide-react'
import { ProfileBackdrop, ProfileView } from '@/components/eth/profile'
import { DEFAULT_PROFILE_CUSTOMIZATION, type BadgeDef, type Member, type ProfileCustomization, type ProfileLayout, type Visibility } from '@/lib/fixtures'
import { cdn } from '@/lib/img'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/owner/profiles/$id')({
  loader: ({ params }) => ({ id: params.id }),
  component: Editor,
})

const tabs = ['General', 'Stats & slots', 'Identity', 'Appearance', 'Content', 'Music', 'Sounds', 'Cursor', 'Effects', 'Entrance'] as const
const layouts: { id: ProfileLayout; label: string; hint: string }[] = [
  { id: 'default', label: 'Default', hint: 'Centered identity' },
  { id: 'portfolio', label: 'Portfolio', hint: 'Work up front' },
  { id: 'minimal', label: 'Minimal', hint: 'Quiet and compact' },
]
const accents = ['#758DEB', '#94A6F4', '#7FD1B9', '#E8B86B', '#D79BE8', '#A0A2A9']
const backgrounds = [undefined, '/img/profile-1.png', '/img/profile-2.png', '/img/profile-3.png', '/img/hero.png']
const visibilities: Visibility[] = ['public', 'unlisted', 'hidden', 'disabled', 'draft']

function Editor() {
  const { id } = Route.useLoaderData()
  const [member, setMember] = useState<Member | null>(null)
  const [draft, setDraft] = useState<Member | null>(null)
  const [tab, setTab] = useState<(typeof tabs)[number]>('General')
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [badgeDefinitions, setBadgeDefinitions] = useState<BadgeDef[]>([])

  useEffect(() => {
    let active = true
    fetch('/api/members?settings=1', { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json() as {
          badgeDefinitions?: { id: string; name: string; description: string; color: string }[]
        }
        if (!response.ok || !Array.isArray(body.badgeDefinitions)) return
        const definitions: BadgeDef[] = body.badgeDefinitions.map((badge) => ({
          id: badge.id,
          name: badge.name,
          tooltip: badge.description,
          color: badge.color,
          category: badge.name,
        }))
        if (active) setBadgeDefinitions(definitions)
      })
      .catch(() => {})
    return () => { active = false }
  }, [])


  useEffect(() => {
    let active = true
    fetch(`/api/admin?action=profile&id=${encodeURIComponent(id)}`, { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json() as { member?: Member; error?: string }
        if (!response.ok || !body.member) throw new Error(body.error ?? 'Could not load this profile.')
        return body.member
      })
      .then((value) => { if (active) { setMember(value); setDraft(value) } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load this profile.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id])

  const dirty = Boolean(member && draft && JSON.stringify(draft) !== JSON.stringify(member))
  const set = <K extends keyof Member>(key: K, value: Member[K]) => setDraft((current) => current ? ({ ...current, [key]: value }) : current)
  const updateCustomization = (patch: Partial<ProfileCustomization>) => set('customization', { ...DEFAULT_PROFILE_CUSTOMIZATION, ...draft?.customization, ...patch })

  async function save() {
    if (!draft) return
    setSaving(true); setError(''); setNotice('')
    try {
      const response = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'profile-update', profileId: draft.id, profile: draft }),
      })
      const body = await response.json() as { member?: Member; error?: string }
      if (!response.ok || !body.member) throw new Error(body.error ?? 'Could not save profile changes.')
      setMember(body.member); setDraft(body.member); setNotice('Profile changes saved to the database.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save profile changes.')
    } finally { setSaving(false) }
  }

  if (loading) return <p className="py-16 text-center text-sm text-text-3">Loading profile…</p>
  if (!draft) return <div className="space-y-3"><p role="alert" className="text-sm text-rose-200">{error || 'Profile not found.'}</p><Link to="/owner/profiles" className="text-xs text-text-2">Back to profiles</Link></div>

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/owner/profiles" className="inline-flex items-center gap-1.5 text-xs text-text-3 hover:text-text-2"><ArrowLeft className="size-3.5" aria-hidden="true" /> Profiles</Link>
          <h1 className="mt-1 text-lg font-semibold tracking-tight">{draft.displayName} <span className="font-mono text-sm font-normal text-text-3">@{draft.username}</span></h1>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn('text-xs', dirty ? 'text-[#e3b98a]' : 'text-text-3')} aria-live="polite">{dirty ? 'Unsaved changes' : 'Saved'}</span>
          <button type="button" disabled={!dirty || saving} onClick={() => setDraft(member)} className="h-8 rounded-md border border-border px-3 text-xs text-text-2 hover:text-foreground disabled:opacity-40">Discard</button>
          <button type="button" disabled={!dirty || saving} onClick={() => void save()} className="h-8 rounded-md bg-foreground px-3 text-xs font-medium text-background disabled:opacity-40">{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
      </div>
      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-sm text-emerald-200">{notice}</p>}

      <div className="grid gap-6 xl:grid-cols-[22rem_1fr]">
        <div className="rounded-xl border border-border bg-eth-bg-2">
          <div role="tablist" className="flex flex-wrap gap-4 border-b border-border px-4 text-xs">
            {tabs.map((value) => <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className={cn('-mb-px border-b py-3 transition-colors', tab === value ? 'border-foreground text-foreground' : 'border-transparent text-text-3 hover:text-text-2')}>{value}</button>)}
          </div>
          <div className="space-y-5 p-4">
            {tab === 'General' && <>
              <TextField label="Username / profile URL" value={draft.username} onChange={(value) => set('username', value)} />
              <p className="-mt-3 text-[10px] leading-relaxed text-text-3">2–20 lowercase letters, numbers or underscores. Usernames are case-insensitive, unique and cannot use reserved route names.</p>
              <TextField label="Display name" value={draft.displayName} onChange={(value) => set('displayName', value)} />
              <TextField label="Title" value={draft.title ?? ''} onChange={(value) => set('title', value || undefined)} />
              <TextField label="Status" value={draft.status ?? ''} onChange={(value) => set('status', value || undefined)} />
              <TextField label="Location" value={draft.location ?? ''} onChange={(value) => set('location', value || undefined)} />
              <TextField label="Category" value={draft.category} onChange={(value) => set('category', value)} />
              <label className="block"><span className="mb-1.5 block text-xs text-text-2">Bio</span><textarea value={draft.bio} onChange={(event) => set('bio', event.target.value)} rows={4} maxLength={280} className="w-full resize-none rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-white/20" /><span className="mt-1 block text-right font-mono text-[10px] text-text-3">{draft.bio.length}/280</span></label>
              <TextField label="Skills (comma separated)" value={draft.skills.join(', ')} onChange={(value) => set('skills', value.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 40))} />
              <fieldset><legend className="mb-1.5 text-xs text-text-2">Visibility</legend><div className="flex flex-wrap gap-1">{visibilities.map((value) => <Choice key={value} active={draft.visibility === value} onClick={() => set('visibility', value)}>{value}</Choice>)}</div></fieldset>
              <fieldset><legend className="mb-1.5 text-xs text-text-2">Account state</legend><div className="flex flex-wrap gap-1">{(['active', 'suspended', 'disabled'] as const).map((value) => <Choice key={value} active={draft.account === value} onClick={() => set('account', value)}>{value}</Choice>)}</div></fieldset>
              <label className="flex items-center justify-between gap-3 text-xs text-text-2">Featured profile<input type="checkbox" checked={draft.featured === true} onChange={(event) => set('featured', event.target.checked)} /></label>
            </>}
            {tab === 'Stats & slots' && <>
              <div className="space-y-1"><h2 className="text-sm font-medium">Display metric overrides</h2><p className="text-[11px] leading-relaxed text-text-3">Cosmetic numbers shown on the profile. These never change real follows, reactions, views, or moderation records.</p></div>
              {(['views', 'likes', 'dislikes', 'followers', 'comments'] as const).map((key) => <label key={key} className="block"><span className="mb-1.5 block text-xs capitalize text-text-2">{key}</span><input type="number" min="0" max="1000000000" step="1" value={draft.customization?.fakeStats?.[key] ?? ''} onChange={(event) => updateCustomization({ fakeStats: { ...draft.customization?.fakeStats, [key]: event.target.value === '' ? undefined : Math.max(0, Math.min(1000000000, Math.floor(Number(event.target.value) || 0))) } })} className="h-9 w-full rounded-lg border border-border bg-background/60 px-3 text-sm tabular-nums outline-none focus:border-white/20" /></label>)}
              <div className="space-y-1 border-t border-border pt-4"><h2 className="text-sm font-medium">Username slot allowance</h2><p className="text-[11px] leading-relaxed text-text-3">Members start with 3 extra usernames. Raise or lower this member's individual maximum.</p></div>
              <label className="block"><span className="mb-1.5 block text-xs text-text-2">Maximum claimed usernames</span><input type="number" min="1" max="100" step="1" value={draft.usernameSlotLimit ?? 3} onChange={(event) => set('usernameSlotLimit', Math.max(1, Math.min(100, Math.floor(Number(event.target.value) || 1))))} className="h-9 w-full rounded-lg border border-border bg-background/60 px-3 text-sm tabular-nums outline-none focus:border-white/20" /></label>
              <p className="text-[10px] text-text-3">Changes apply when you save this profile.</p>
              <label className="block"><span className="mb-1.5 block text-xs text-text-2">Display-only comments</span><textarea rows={5} value={(draft.customization?.fakeComments ?? []).join("\n")} onChange={(event) => updateCustomization({ fakeComments: event.target.value.split("\n").map((line) => line.trim().slice(0, 500)).filter(Boolean).slice(0, 50) })} placeholder={"one sample comment per line"} className="w-full resize-y rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-white/20" /><span className="mt-1 block text-right text-[10px] text-text-3">{draft.customization?.fakeComments?.length ?? 0}/50 entries · max 500 characters each</span></label>
              <p className="text-[10px] leading-relaxed text-text-3">These are cosmetic profile display entries. They do not create real accounts, notifications, or moderation records.</p>
            </>}
            {tab === 'Identity' && <fieldset><legend className="mb-2 text-xs text-text-2">Badges</legend><ul className="space-y-1">{badgeDefinitions.map((badge) => {
              const assigned = draft.badges.includes(badge.id)
              return <li key={badge.id}><button type="button" aria-pressed={assigned} onClick={() => set('badges', assigned ? draft.badges.filter((value) => value !== badge.id) : [...draft.badges, badge.id])} className={cn('flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors', assigned ? 'border-white/15 bg-white/[0.05]' : 'border-transparent hover:bg-white/[0.03]')}><span className="size-2 rounded-full" style={{ background: badge.color }} /><span className="flex-1">{badge.name}</span><span className="text-[11px] text-text-3">{assigned ? 'Assigned' : 'Assign'}</span></button></li>
            })}</ul></fieldset>}
            {tab === 'Appearance' && <>
              <fieldset><legend className="mb-2 text-xs text-text-2">Layout</legend><div className="grid grid-cols-3 gap-1.5">{layouts.map((layout) => <button key={layout.id} type="button" aria-pressed={draft.layout === layout.id} onClick={() => set('layout', layout.id)} className={cn('rounded-lg border p-2.5 text-left transition-colors', draft.layout === layout.id ? 'border-white/20 bg-white/[0.06]' : 'border-border hover:border-white/12')}><span className="block text-xs text-foreground">{layout.label}</span><span className="block text-[10px] text-text-3">{layout.hint}</span></button>)}</div></fieldset>
              <fieldset><legend className="mb-2 text-xs text-text-2">Accent</legend><div className="flex gap-2">{accents.map((color) => <button key={color} type="button" aria-label={`Accent ${color}`} aria-pressed={draft.accent === color} onClick={() => set('accent', color)} className={cn('size-7 rounded-full transition-transform', draft.accent === color && 'ring-2 ring-foreground ring-offset-2 ring-offset-eth-bg-2')} style={{ background: color }} />)}</div></fieldset>
              <fieldset><legend className="mb-2 text-xs text-text-2">Background</legend><div className="grid grid-cols-5 gap-1.5">{backgrounds.map((background) => <button key={background ?? 'none'} type="button" aria-label={background ? 'Use image background' : 'No background image'} aria-pressed={draft.background === background} onClick={() => set('background', background)} className={cn('aspect-square overflow-hidden rounded-md border transition-colors', draft.background === background ? 'border-foreground' : 'border-border hover:border-white/20')}>{background ? <img src={cdn(background, 120)} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-[10px] text-text-3">None</span>}</button>)}</div></fieldset>
            </>}
            {tab === 'Content' && <>
              <div className="flex items-center justify-between"><h2 className="text-xs font-medium text-text-2">Social links</h2><button type="button" onClick={() => set('links', [...draft.links, { id: crypto.randomUUID(), platform: 'website', title: '', url: '' }])} className="inline-flex items-center gap-1 text-xs text-text-2"><Plus className="size-3" /> Add link</button></div>
              {draft.links.map((link, index) => <div key={link.id} className="space-y-2 rounded-lg border border-border p-3"><div className="flex justify-end"><button type="button" aria-label="Remove link" onClick={() => set('links', draft.links.filter((_, itemIndex) => itemIndex !== index))}><Trash2 className="size-3.5 text-text-3" /></button></div><TextField label="Platform" value={link.platform} onChange={(value) => set('links', draft.links.map((item, itemIndex) => itemIndex === index ? { ...item, platform: value } : item))} /><TextField label="Label" value={link.title} onChange={(value) => set('links', draft.links.map((item, itemIndex) => itemIndex === index ? { ...item, title: value } : item))} /><TextField label="URL" value={link.url} onChange={(value) => set('links', draft.links.map((item, itemIndex) => itemIndex === index ? { ...item, url: value } : item))} /></div>)}
              <div className="flex items-center justify-between pt-3"><h2 className="text-xs font-medium text-text-2">Projects</h2><button type="button" onClick={() => set('projects', [...draft.projects, { id: crypto.randomUUID(), slug: `project-${draft.projects.length + 1}`, title: '', summary: '', category: 'Other', status: 'Active', technologies: [], image: '' }])} className="inline-flex items-center gap-1 text-xs text-text-2"><Plus className="size-3" /> Add project</button></div>
              {draft.projects.map((project, index) => <div key={project.id} className="space-y-2 rounded-lg border border-border p-3"><div className="flex justify-end"><button type="button" aria-label="Remove project" onClick={() => set('projects', draft.projects.filter((_, itemIndex) => itemIndex !== index))}><Trash2 className="size-3.5 text-text-3" /></button></div><TextField label="Title" value={project.title} onChange={(value) => set('projects', draft.projects.map((item, itemIndex) => itemIndex === index ? { ...item, title: value, slug: value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || item.slug } : item))} /><TextField label="Summary" value={project.summary} onChange={(value) => set('projects', draft.projects.map((item, itemIndex) => itemIndex === index ? { ...item, summary: value } : item))} /><TextField label="Category" value={project.category} onChange={(value) => set('projects', draft.projects.map((item, itemIndex) => itemIndex === index ? { ...item, category: value } : item))} /><TextField label="Technologies (comma separated)" value={project.technologies.join(', ')} onChange={(value) => set('projects', draft.projects.map((item, itemIndex) => itemIndex === index ? { ...item, technologies: value.split(',').map((part) => part.trim()).filter(Boolean) } : item))} /><TextField label="Project URL" value={project.url ?? ''} onChange={(value) => set('projects', draft.projects.map((item, itemIndex) => itemIndex === index ? { ...item, url: value || undefined } : item))} /></div>)}
            </>}
            {tab === 'Music' && <>
              <label className="flex items-center justify-between gap-3 text-xs text-text-2">Enable profile music<input type="checkbox" checked={draft.music?.enabled ?? false} onChange={(event) => set('music', { enabled: event.target.checked, src: draft.music?.src ?? null, volume: draft.music?.volume ?? 0.25 })} /></label>
              <TextField label="Audio URL" value={draft.music?.src ?? ''} onChange={(value) => set('music', { enabled: draft.music?.enabled ?? false, src: value || null, volume: draft.music?.volume ?? 0.25 })} />
              <label className="block text-xs text-text-2">Volume <span className="ml-2 font-mono text-text-3">{Math.round((draft.music?.volume ?? 0.25) * 100)}%</span><input type="range" min="0" max="100" value={Math.round((draft.music?.volume ?? 0.25) * 100)} onChange={(event) => set('music', { enabled: draft.music?.enabled ?? false, src: draft.music?.src ?? null, volume: Number(event.target.value) / 100 })} className="mt-3 block w-full accent-[#758DEB]" /></label>
            </>}
            {tab === 'Sounds' && <CustomizationSection title="Interface sounds" description="Small synthesized sounds on profile links and buttons. Audio starts only after a visitor interacts with the page.">
              <label className="block text-xs text-text-2">Click sound
                <select value={draft.customization?.clickSound ?? 'off'} onChange={(event) => updateCustomization({ clickSound: event.target.value as ProfileCustomization['clickSound'] })} className="mt-1.5 h-9 w-full rounded-lg border border-border bg-black px-3 text-sm text-white">
                  <option value="off">Off</option><option value="soft">Soft tap</option><option value="click">Clean click</option><option value="pop">Pop</option><option value="retro">Retro</option>
                </select>
              </label>
              <label className="block text-xs text-text-2">Sound volume <span className="ml-2 font-mono text-text-3">{Math.round((draft.customization?.soundVolume ?? 0.35) * 100)}%</span><input type="range" min="0" max="100" value={Math.round((draft.customization?.soundVolume ?? 0.35) * 100)} onChange={(event) => updateCustomization({ soundVolume: Number(event.target.value) / 100 })} className="mt-3 block w-full accent-white" /></label>
              <ToggleRow label="Hover sounds" checked={draft.customization?.hoverSound ?? false} onChange={(checked) => updateCustomization({ hoverSound: checked })} />
              <button type="button" onClick={() => previewClickSound(draft.customization?.clickSound ?? 'soft', draft.customization?.soundVolume ?? 0.35)} className="h-8 rounded-md border border-border px-3 text-xs text-white hover:bg-white/5">Preview sound</button>
            </CustomizationSection>}
            {tab === 'Cursor' && <CustomizationSection title="Cursor" description="Keep the pointer clean or add a subtle custom treatment.">
              <ChoiceGroup label="Cursor style" value={draft.customization?.cursor ?? 'default'} options={[['default','Default'],['crosshair','Crosshair'],['glow','Glow']]} onChange={(value) => updateCustomization({ cursor: value as ProfileCustomization['cursor'] })} />
              <ToggleRow label="Cursor trail" checked={draft.customization?.cursorTrail ?? false} onChange={(checked) => updateCustomization({ cursorTrail: checked })} />
            </CustomizationSection>}
            {tab === 'Effects' && <CustomizationSection title="Visual treatment" description="One restrained layer at a time. Effects stay behind content and never block interaction.">
              <ChoiceGroup label="Profile effect" value={draft.customization?.effect ?? 'none'} options={[['none','None'],['glow','Soft glow'],['scanlines','Scanlines'],['grain','Film grain']]} onChange={(value) => updateCustomization({ effect: value as ProfileCustomization['effect'] })} />
            </CustomizationSection>}
            {tab === 'Entrance' && <CustomizationSection title="Entrance animation" description="Choose how the profile content appears when a visitor opens the page.">
              <ChoiceGroup label="Animation" value={draft.customization?.entrance ?? 'fade'} options={[['none','None'],['fade','Fade'],['rise','Rise'],['glitch','Glitch']]} onChange={(value) => updateCustomization({ entrance: value as ProfileCustomization['entrance'] })} />
            </CustomizationSection>}

          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-border bg-eth-bg-2">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5"><span className="text-xs text-text-3">Live preview · unsaved changes included</span><div className="flex items-center gap-1"><button type="button" aria-label="Desktop preview" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')} className={cn('rounded p-1.5', device === 'desktop' ? 'bg-white/[0.08] text-foreground' : 'text-text-3')}><Monitor className="size-3.5" /></button><button type="button" aria-label="Mobile preview" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')} className={cn('rounded p-1.5', device === 'mobile' ? 'bg-white/[0.08] text-foreground' : 'text-text-3')}><Smartphone className="size-3.5" /></button><Link to="/$username" params={{ username: draft.username }} target="_blank" className="ml-2 inline-flex items-center gap-1 text-xs text-text-2 hover:text-foreground">Live page <ArrowUpRight className="size-3" /></Link></div></div>
          <div className="flex justify-center bg-background p-3"><div className={cn('relative isolate h-[640px] overflow-y-auto overflow-x-hidden rounded-lg border border-border transition-[width] duration-300', device === 'mobile' ? 'w-[380px] max-w-full' : 'w-full')} inert><ProfileBackdrop m={draft} contained /><ProfileView m={draft} /></div></div>
        </div>
      </div>
    </div>
  )
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="block"><span className="mb-1.5 block text-xs text-text-2">{label}</span><input value={value} onChange={(event) => onChange(event.target.value)} className="h-9 w-full rounded-lg border border-border bg-background/60 px-3 text-sm outline-none focus:border-white/20" /></label>
}
function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={active} onClick={onClick} className={cn('h-7 rounded-full border px-2.5 text-xs capitalize transition-colors', active ? 'border-white/20 bg-white/[0.08] text-foreground' : 'border-border text-text-2 hover:text-foreground')}>{children}</button>
}

function CustomizationSection({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <section className="space-y-4"><div><h2 className="text-sm font-medium text-white">{title}</h2><p className="mt-1 text-xs leading-relaxed text-text-3">{description}</p></div>{children}</section>
}
function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex items-center justify-between gap-3 text-xs text-text-2">{label}<input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="accent-white" /></label>
}
function ChoiceGroup({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return <fieldset><legend className="mb-2 text-xs text-text-2">{label}</legend><div className="flex flex-wrap gap-1.5">{options.map(([id, name]) => <Choice key={id} active={value === id} onClick={() => onChange(id)}>{name}</Choice>)}</div></fieldset>
}
function previewClickSound(preset: ProfileCustomization['clickSound'], volume: number) {
  if (typeof window === 'undefined' || !window.AudioContext || preset === 'off') return
  const context = new window.AudioContext()
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  const now = context.currentTime
  oscillator.type = preset === 'retro' ? 'square' : preset === 'pop' ? 'sine' : 'triangle'
  oscillator.frequency.setValueAtTime(preset === 'pop' ? 390 : preset === 'retro' ? 520 : preset === 'soft' ? 620 : 820, now)
  if (preset === 'pop') oscillator.frequency.exponentialRampToValueAtTime(170, now + 0.075)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.055 * volume, now + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1)
  oscillator.connect(gain); gain.connect(context.destination)
  oscillator.start(now); oscillator.stop(now + 0.12)
  oscillator.onended = () => { void context.close() }
}
