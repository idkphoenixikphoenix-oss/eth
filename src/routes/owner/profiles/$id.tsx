import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft, ArrowUpRight, Monitor, Smartphone } from 'lucide-react'
import { ProfileBackdrop, ProfileView } from '@/components/eth/profile'
import { BADGES, MEMBERS, type Member, type ProfileLayout, type Visibility } from '@/lib/fixtures'
import { cdn } from '@/lib/img'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/owner/profiles/$id')({
  loader: ({ params }) => {
    const member = MEMBERS.find((m) => m.id === params.id)
    if (!member) throw notFound()
    return { member }
  },
  component: Editor,
})

const tabs = ['General', 'Identity', 'Appearance'] as const
const layouts: { id: ProfileLayout; label: string; hint: string }[] = [
  { id: 'default', label: 'Default', hint: 'Centered identity' },
  { id: 'portfolio', label: 'Portfolio', hint: 'Work up front' },
  { id: 'minimal', label: 'Minimal', hint: 'Quiet and compact' },
]
const accents = ['#758DEB', '#94A6F4', '#7FD1B9', '#E8B86B', '#D79BE8', '#A0A2A9']
const backgrounds = [undefined, '/img/profile-1.png', '/img/profile-2.png', '/img/profile-3.png', '/img/hero.png']
const visibilities: Visibility[] = ['public', 'unlisted', 'hidden', 'disabled', 'draft']

function Editor() {
  const { member } = Route.useLoaderData()
  const [draft, setDraft] = useState<Member>(member)
  const [tab, setTab] = useState<(typeof tabs)[number]>('General')
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const dirty = JSON.stringify(draft) !== JSON.stringify(member)
  const set = <K extends keyof Member>(k: K, v: Member[K]) => setDraft((d) => ({ ...d, [k]: v }))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/owner/profiles" className="inline-flex items-center gap-1.5 text-xs text-text-3 hover:text-text-2">
            <ArrowLeft className="size-3.5" aria-hidden="true" /> Profiles
          </Link>
          <h1 className="mt-1 text-lg font-semibold tracking-tight">
            {draft.displayName} <span className="font-mono text-sm font-normal text-text-3">@{draft.username}</span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn('text-xs', dirty ? 'text-[#e3b98a]' : 'text-text-3')} aria-live="polite">
            {dirty ? 'Unsaved changes' : 'No changes'}
          </span>
          <button type="button" disabled={!dirty} onClick={() => setDraft(member)} className="h-8 rounded-md border border-border px-3 text-xs text-text-2 hover:text-foreground disabled:opacity-40">
            Discard
          </button>
          <button type="button" disabled title="Saving and publishing arrive with the database release" className="h-8 rounded-md bg-foreground px-3 text-xs font-medium text-background disabled:opacity-40">
            Publish
          </button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[22rem_1fr]">
        <div className="rounded-xl border border-border bg-eth-bg-2">
          <div role="tablist" className="flex gap-4 border-b border-border px-4 text-xs">
            {tabs.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn('-mb-px border-b py-3 transition-colors', tab === t ? 'border-foreground text-foreground' : 'border-transparent text-text-3 hover:text-text-2')}>
                {t}
              </button>
            ))}
          </div>
          <div className="space-y-5 p-4">
            {tab === 'General' && (
              <>
                <TextField label="Display name" value={draft.displayName} onChange={(v) => set('displayName', v)} />
                <TextField label="Title" value={draft.title ?? ''} onChange={(v) => set('title', v || undefined)} />
                <TextField label="Status" value={draft.status ?? ''} onChange={(v) => set('status', v || undefined)} />
                <label className="block">
                  <span className="mb-1.5 block text-xs text-text-2">Bio</span>
                  <textarea value={draft.bio} onChange={(e) => set('bio', e.target.value)} rows={4} maxLength={280} className="w-full resize-none rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-white/20" />
                  <span className="mt-1 block text-right font-mono text-[10px] text-text-3">{draft.bio.length}/280</span>
                </label>
                <fieldset>
                  <legend className="mb-1.5 text-xs text-text-2">Visibility</legend>
                  <div className="flex flex-wrap gap-1">
                    {visibilities.map((v) => (
                      <Choice key={v} active={draft.visibility === v} onClick={() => set('visibility', v)}>{v}</Choice>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
            {tab === 'Identity' && (
              <fieldset>
                <legend className="mb-2 text-xs text-text-2">Badges</legend>
                <ul className="space-y-1">
                  {BADGES.map((b) => {
                    const on = draft.badges.includes(b.id)
                    return (
                      <li key={b.id}>
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => set('badges', on ? draft.badges.filter((x) => x !== b.id) : [...draft.badges, b.id])}
                          className={cn('flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors', on ? 'border-white/15 bg-white/[0.05]' : 'border-transparent hover:bg-white/[0.03]')}
                        >
                          <span className="size-2 rounded-full" style={{ background: b.color }} />
                          <span className="flex-1">{b.name}</span>
                          <span className="text-[11px] text-text-3">{on ? 'Assigned' : 'Assign'}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </fieldset>
            )}
            {tab === 'Appearance' && (
              <>
                <fieldset>
                  <legend className="mb-2 text-xs text-text-2">Layout</legend>
                  <div className="grid grid-cols-3 gap-1.5">
                    {layouts.map((l) => (
                      <button key={l.id} type="button" aria-pressed={draft.layout === l.id} onClick={() => set('layout', l.id)} className={cn('rounded-lg border p-2.5 text-left transition-colors', draft.layout === l.id ? 'border-white/20 bg-white/[0.06]' : 'border-border hover:border-white/12')}>
                        <span className="block text-xs text-foreground">{l.label}</span>
                        <span className="block text-[10px] text-text-3">{l.hint}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-xs text-text-2">Accent</legend>
                  <div className="flex gap-2">
                    {accents.map((c) => (
                      <button key={c} type="button" aria-label={`Accent ${c}`} aria-pressed={draft.accent === c} onClick={() => set('accent', c)} className={cn('size-7 rounded-full transition-transform', draft.accent === c && 'ring-2 ring-foreground ring-offset-2 ring-offset-eth-bg-2')} style={{ background: c }} />
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-xs text-text-2">Background</legend>
                  <div className="grid grid-cols-5 gap-1.5">
                    {backgrounds.map((b) => (
                      <button key={b ?? 'none'} type="button" aria-label={b ? 'Use image background' : 'No background image'} aria-pressed={draft.background === b} onClick={() => set('background', b)} className={cn('aspect-square overflow-hidden rounded-md border transition-colors', draft.background === b ? 'border-foreground' : 'border-border hover:border-white/20')}>
                        {b ? <img src={cdn(b, 120)} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-[10px] text-text-3">None</span>}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-border bg-eth-bg-2">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="text-xs text-text-3">Live preview · not public</span>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Desktop preview" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')} className={cn('rounded p-1.5', device === 'desktop' ? 'bg-white/[0.08] text-foreground' : 'text-text-3')}>
                <Monitor className="size-3.5" />
              </button>
              <button type="button" aria-label="Mobile preview" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')} className={cn('rounded p-1.5', device === 'mobile' ? 'bg-white/[0.08] text-foreground' : 'text-text-3')}>
                <Smartphone className="size-3.5" />
              </button>
              <Link to="/$username" params={{ username: member.username }} target="_blank" className="ml-2 inline-flex items-center gap-1 text-xs text-text-2 hover:text-foreground">
                Live page <ArrowUpRight className="size-3" aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="flex justify-center bg-background p-3">
            <div className={cn('relative isolate h-[640px] overflow-y-auto overflow-x-hidden rounded-lg border border-border transition-[width] duration-300', device === 'mobile' ? 'w-[380px] max-w-full' : 'w-full')} inert>
              <ProfileBackdrop m={draft} contained />
              <ProfileView m={draft} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs text-text-2">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-full rounded-lg border border-border bg-background/60 px-3 text-sm outline-none focus:border-white/20" />
    </label>
  )
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn('h-7 rounded-full border px-2.5 text-xs capitalize transition-colors', active ? 'border-white/20 bg-white/[0.08] text-foreground' : 'border-border text-text-2 hover:text-foreground')}>
      {children}
    </button>
  )
}
