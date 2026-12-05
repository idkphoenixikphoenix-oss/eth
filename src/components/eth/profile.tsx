import { Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { toast } from 'sonner'
import { ArrowUpRight, Check, Copy, Eye, MapPin, Share2, ThumbsDown, ThumbsUp, UserPlus, UserRoundCheck } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Avatar } from './avatar'
import { BadgeRow } from './badges'
import { LinkIcon } from './link-icon'
import { EthMark } from './logo'
import { GiftShowcase } from './gift-studio'
import { DEFAULT_PROFILE_CUSTOMIZATION, profileUrl, type Member, type Project } from '@/lib/fixtures'
import { cdn, srcSet } from '@/lib/img'
import { cn } from '@/lib/utils'

let lastProfileSoundAt = 0

/** Background layer: image, overlay, vignette and grain. Shared by all layouts. */
export function ProfileBackdrop({ m, contained }: { m: Member; contained?: boolean }) {
  const usesBanner = Boolean(m.bannerUrl);
  const customization = m.customization;
  const imageStyle = {
    objectFit: (usesBanner ? customization?.bannerFit : customization?.backgroundFit) ?? 'cover',
    objectPosition: `${usesBanner ? customization?.bannerPositionX ?? 50 : customization?.backgroundPositionX ?? 50}% ${usesBanner ? customization?.bannerPositionY ?? 50 : customization?.backgroundPositionY ?? 50}%`,
    filter: `blur(${usesBanner ? customization?.bannerBlur ?? 2 : customization?.backgroundBlur ?? 2}px) brightness(${(usesBanner ? customization?.bannerBrightness ?? 32 : customization?.backgroundBrightness ?? 32) / 100}) saturate(.7)`,
  } as CSSProperties;
  return (
    <div className={cn('grain pointer-events-none inset-0 -z-10 overflow-hidden', contained ? 'absolute' : 'fixed')} aria-hidden="true">
      {(m.bannerUrl || m.background) && m.layout !== 'minimal' ? (
        <img
          src={cdn(m.bannerUrl || m.background!, 1600)}
          srcSet={srcSet(m.bannerUrl || m.background!, [800, 1200, 1600, 2400])}
          sizes="100vw"
          alt=""
          className="h-full w-full scale-105"
          style={imageStyle}
        />
      ) : (
        <div className="h-full w-full" style={{ background: 'radial-gradient(55% 38% at 50% 0%, rgba(255,255,255,.035), transparent 72%), #000' }} />
      )}
      <div className="absolute inset-0 bg-black/55" />
      <div className="vignette absolute inset-0" />
    </div>
  )
}

export function ProfileTopBar({ m }: { m: Member }) {
  return (
    <div className="mx-auto flex w-full max-w-content items-center justify-between px-4 py-4 sm:px-6">
      <Link to="/" aria-label="ETH home" className="rounded-md p-1 text-text-2 transition-colors hover:text-foreground">
        <EthMark className="size-5" />
      </Link>
      <nav className="flex items-center gap-1 text-xs" aria-label="Profile">
        <Link to="/$username" params={{ username: m.username }} activeOptions={{ exact: true }} className="rounded-md px-2.5 py-1.5 text-text-2 hover:text-foreground" activeProps={{ className: 'text-foreground' }}>
          Profile
        </Link>
        {m.customization?.showProjects !== false && m.projects.length > 0 && (
          <Link to="/$username/projects" params={{ username: m.username }} className="rounded-md px-2.5 py-1.5 text-text-2 hover:text-foreground" activeProps={{ className: 'text-foreground' }}>
            Projects
          </Link>
        )}
        <FollowButton m={m} />
        <ShareButton m={m} />
      </nav>
    </div>
  )
}

function FollowButton({ m }: { m: Member }) {
  const [followers, setFollowers] = useState(0)
  const [following, setFollowing] = useState(false)
  const [authenticated, setAuthenticated] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetch(`/api/community/follow?username=${encodeURIComponent(m.username)}`, { cache: 'no-store' })
      .then(async (response) => await response.json() as {
        followers?: number; following?: boolean; authenticated?: boolean
      })
      .then((data) => {
        if (!active) return
        setFollowers(data.followers ?? 0)
        setFollowing(data.following ?? false)
        setAuthenticated(data.authenticated ?? false)
      })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [m.username])

  const toggle = async () => {
    if (!authenticated) {
      window.location.href = '/login'
      return
    }
    if (saving) return
    setSaving(true)
    try {
      const action = following ? 'unfollow' : 'follow'
      const response = await fetch('/api/community/follow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: m.username, action }),
      })
      const data = await response.json() as { error?: string; followers?: number; following?: boolean }
      if (!response.ok) throw new Error(data.error || 'Could not update follow.')
      setFollowing(data.following ?? false)
      setFollowers(data.followers ?? followers)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not update follow.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={loading || saving}
      aria-label={following ? 'Unfollow profile' : 'Follow profile'}
      className="glass inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[11px] text-text-2 transition-colors hover:text-foreground disabled:opacity-50"
    >
      {following ? <UserRoundCheck className="size-3.5" /> : <UserPlus className="size-3.5" />}
      <span>{following ? 'Following' : 'Follow'}</span>
      {m.customization?.showFollowers !== false && <span className="font-mono text-text-3">{followers}</span>}
    </button>
  )
}

function ShareButton({ m }: { m: Member }) {
  const [copied, setCopied] = useState(false)
  const url = profileUrl(m.username)
  const share = async () => {
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: `${m.displayName} on ETH`, url })
        return
      } catch {
        /* fall through to copy */
      }
    }
    await navigator.clipboard.writeText(url)
    setCopied(true)
    toast('Profile link copied', { description: url.replace('https://', '') })
    window.setTimeout(() => setCopied(false), 1600)
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" onClick={share} aria-label="Share profile" className="glass ml-1 inline-grid size-8 place-items-center rounded-md text-text-2 transition-colors hover:text-foreground">
          {copied ? <Check className="size-3.5" /> : <Share2 className="size-3.5" />}
        </button>
      </TooltipTrigger>
      <TooltipContent>Copy profile link</TooltipContent>
    </Tooltip>
  )
}

function Identity({ m, align = 'center' }: { m: Member; align?: 'center' | 'left' }) {
  const [collectibles, setCollectibles] = useState<Array<{ slot: string; itemId: string; name: string; icon: string; rarity: string; gradient: string }>>([])
  useEffect(() => {
    let active = true
    fetch('/api/collectibles?username=' + encodeURIComponent(m.username), { cache: 'no-store' })
      .then(async response => response.ok ? await response.json() as { equipped?: Array<{ slot: string; itemId: string }>; catalog?: Array<{ id: string; name: string; icon: string; rarity: string; gradient: string }> } : null)
      .then(data => {
        if (!active || !data) return
        const catalog = new Map((data.catalog ?? []).map(item => [item.id, item]))
        setCollectibles((data.equipped ?? []).flatMap(entry => { const item = catalog.get(entry.itemId); return item ? [{ slot: entry.slot, itemId: entry.itemId, name: item.name, icon: item.icon, rarity: item.rarity, gradient: item.gradient }] : [] }))
      }).catch(() => undefined)
    return () => { active = false }
  }, [m.username])
  const center = align === 'center'
  return (
    <div className={cn('flex flex-col', center ? 'items-center text-center' : 'items-start text-left')}>
      <div className="relative">
        <Avatar name={m.displayName} accent={m.accent} url={m.avatarUrl || m.discord?.avatarUrl} size="xl" ring shape={m.customization?.avatarShape} fit={m.customization?.avatarFit} zoom={m.customization?.avatarZoom} border={m.customization?.avatarBorder} glow={m.customization?.avatarGlow} />
        {collectibles.find(item => item.slot === 'frame') && <span aria-label={collectibles.find(item => item.slot === 'frame')?.name} className="pointer-events-none absolute -inset-1 rounded-full border-2 border-amber-200/70 shadow-[0_0_22px_rgba(251,191,36,.28)]" />}
      </div>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-foreground">{m.displayName}</h1>
      {collectibles.find(item => item.slot === 'nameplate') && <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-violet-200/20 bg-gradient-to-r from-violet-300/15 to-fuchsia-300/10 px-3 py-1 text-[10px] text-violet-100/80"><span>{collectibles.find(item => item.slot === 'nameplate')?.icon}</span>{collectibles.find(item => item.slot === 'nameplate')?.name}</span>}
      {collectibles.find(item => item.slot === 'decoration') && <span className="mt-2 text-sm" aria-label="Profile decoration">{collectibles.find(item => item.slot === 'decoration')?.icon}</span>}
      <p className="mt-0.5 font-mono text-xs text-text-3">@{m.username}</p>
      {m.usernameSlots && m.usernameSlots.length > 0 && <p className={cn("mt-1.5 max-w-full text-xs leading-relaxed text-text-3", center && "text-center")} aria-label="Additional usernames"><span className="mr-1">also</span>{m.usernameSlots.map((slot, index) => <span key={slot.id}>{index > 0 && <span className="text-text-3">, </span>}<Link to="/$username" params={{ username: slot.username }} className="font-mono text-text-2 transition-colors hover:text-foreground hover:underline underline-offset-4">@{slot.username}</Link></span>)}</p>}
      {m.discord && <div className={cn('mt-2 flex flex-wrap items-center gap-2 text-[11px] text-text-3', center && 'justify-center')}>
        <a href={`https://discord.com/users/${m.discord.id}`} target="_blank" rel="noopener noreferrer" className="font-mono transition hover:text-foreground">Discord · @{m.discord.username}</a>
        {m.customization?.showOnline !== false && <span className="rounded-full border border-border px-2 py-0.5">{m.discord.presenceStatus === 'unknown' ? 'Presence unavailable' : m.discord.presenceStatus === 'dnd' ? 'Do Not Disturb' : m.discord.presenceStatus}</span>}
      </div>}
      {m.discord?.publicBadges && m.discord.publicBadges.length > 0 && <div className={cn('mt-2 flex flex-wrap gap-1.5', center && 'justify-center')} aria-label="Discord profile badges">
        {m.discord.publicBadges.map((badge) => <span key={badge} title={`Discord badge: ${badge}`} className="rounded-full border border-indigo-400/20 bg-indigo-400/[.07] px-2 py-1 text-[10px] text-indigo-200">{badge}</span>)}
      </div>}
      {m.customization?.showActivity !== false && m.discord?.activities?.[0] && <p className="mt-2 max-w-full truncate text-[11px] text-text-2">{m.discord.activities[0].name}{m.discord.activities[0].details ? ` · ${m.discord.activities[0].details}` : ''}</p>}
      {m.title && <p className="mt-3 text-sm text-text-2">{m.title}</p>}
      <BadgeRow ids={m.badges} definitions={m.badgeDetails} className={cn('mt-4', center && 'justify-center')} />
      {m.status && m.customization?.showStatus !== false && (
        <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-white/[0.03] px-3 py-1 text-xs text-text-2">
          <span className="size-1.5 rounded-full" style={{ background: m.accent }} aria-hidden="true" />
          {m.status}
        </p>
      )}
    </div>
  )
}

type PublicHighlight = { id:string; title:string; items:Array<{id:string;mediaAssetId:string;caption:string;createdAt:number}> }
function ProfileHighlights({ m }: { m: Member }) {
  const [highlights,setHighlights] = useState<PublicHighlight[]>([])
  useEffect(() => {
    if (m.customization?.showHighlights === false) return
    let active = true
    fetch('/api/profiles/' + encodeURIComponent(m.username) + '?highlights=1', { cache: 'no-store' })
      .then(async response => response.ok ? await response.json() as { highlights?: PublicHighlight[] } : { highlights: [] })
      .then(data => { if (active) setHighlights(data.highlights ?? []) })
      .catch(() => undefined)
    return () => { active = false }
  }, [m.username, m.customization?.showHighlights])
  if (m.customization?.showHighlights === false || !highlights.length) return null
  return <section className="mt-8"><div className="mb-3 flex items-center justify-between"><h2 className="text-[11px] font-medium uppercase tracking-[.16em] text-text-3">Story highlights</h2><span className="text-[10px] text-text-3">{highlights.length} collections</span></div><div className="flex gap-3 overflow-x-auto pb-2">{highlights.map(highlight=><a key={highlight.id} href={highlight.items[0] ? '/api/media/' + highlight.items[0].mediaAssetId : '#'} target="_blank" rel="noopener noreferrer" className="group w-20 shrink-0 text-center">{highlight.items[0]&&<span className="block rounded-full bg-gradient-to-tr from-fuchsia-500 via-orange-400 to-amber-300 p-[2px]"><img src={'/api/media/'+highlight.items[0].mediaAssetId} alt="" className="aspect-square w-full rounded-full border-2 border-black object-cover transition group-hover:scale-[1.03]"/></span>}<span className="mt-2 block truncate text-[10px] text-text-2">{highlight.title}</span><span className="block text-[9px] text-text-3">{highlight.items.length} stories</span></a>)}</div></section>
}

function ProfileGallery({ m }: { m: Member }) {
  const images = m.customization?.galleryImages ?? []
  if (m.customization?.showGallery === false || !images.length) return null
  return <section className="mt-8"><div className="mb-3 flex items-center justify-between"><h2 className="text-[11px] font-medium uppercase tracking-[.16em] text-text-3">Gallery</h2><span className="text-[10px] text-text-3">{images.length} photos</span></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{images.map((src,index)=><a key={src} href={src} target="_blank" rel="noopener noreferrer" className="group overflow-hidden rounded-lg border border-border bg-white/[.025]"><img src={cdn(src,800)} alt={`Gallery photo ${index+1} from ${m.displayName}`} loading="lazy" className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-[1.035]"/></a>)}</div></section>
}

function Links({ m, variant }: { m: Member; variant: 'list' | 'icons' }) {
  if (m.customization?.showLinks === false) return null
  if (variant === 'icons') {
    return (
      <ul className="flex flex-wrap justify-center gap-1.5">
        {m.links.map((l) => (
          <li key={l.id}>
            <Tooltip>
              <TooltipTrigger asChild>
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={l.title} className="glass inline-grid size-10 place-items-center rounded-lg text-text-2 transition-colors hover:text-foreground">
                  <LinkIcon platform={l.platform} className="size-4" />
                </a>
              </TooltipTrigger>
              <TooltipContent>{l.title}</TooltipContent>
            </Tooltip>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul className="space-y-1.5">
      {m.links.map((l) => (
        <li key={l.id}>
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="group flex h-11 items-center gap-3 rounded-lg border border-border bg-white/[0.03] px-3.5 text-sm text-foreground transition-colors hover:border-white/15 hover:bg-white/[0.06]"
          >
            <LinkIcon platform={l.platform} className="size-4 text-text-2" />
            <span className="flex-1">{l.title}</span>
            <ArrowUpRight className="size-3.5 text-text-3 transition-transform group-hover:-translate-y-px group-hover:translate-x-px" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  )
}


function DiscordServerWidget({ m }: { m: Member }) {
  const id = m.customization?.discordServerId ?? ''
  if (m.customization?.showDiscordWidget === false || m.customization?.discordWidgetEnabled !== true || !/^[0-9]{17,20}$/.test(id)) return null
  return (
    <section className="mt-6 overflow-hidden rounded-xl border border-border bg-[#111214] p-3">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[11px] font-medium uppercase tracking-[.16em] text-text-3">Community server</h2>
        <span className="font-mono text-[10px] text-text-3">Discord</span>
      </div>
      <iframe
        title={`Discord server for ${m.displayName}`}
        src={`https://discord.com/widget?id=${id}&theme=${m.customization?.discordWidgetTheme ?? 'dark'}`}
        width="100%"
        height={m.customization?.discordWidgetHeight ?? 350}
        allow="clipboard-write"
        sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts"
        className="w-full rounded-lg"
        loading="lazy"
      />
    </section>
  )
}

function Reactions({ m }: { m: Member }) {
  const [mine, setMine] = useState<'like' | 'dislike' | null>(null)
  const [stats, setStats] = useState(m.stats)
  const [enabled, setEnabled] = useState(true)
  const [allowedKinds, setAllowedKinds] = useState<string[]>(['like', 'dislike'])
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    fetch(`/api/profiles/${encodeURIComponent(m.username)}?reactions=1`, { cache: 'no-store' })
      .then(async (response) => response.ok ? await response.json() as { enabled?: boolean; allowedKinds?: string[]; stats?: Member['stats']; mine?: 'like' | 'dislike' | null } : null)
      .then((data) => { if (active && data) { setEnabled(data.enabled !== false); setAllowedKinds(data.allowedKinds ?? ['like', 'dislike']); if (data.stats) setStats(data.stats); setMine(data.mine ?? null) } })
      .catch(() => undefined)
    return () => { active = false }
  }, [m.username])
  const react = async (kind: 'like' | 'dislike') => {
    if (busy || !enabled) return
    setBusy(true)
    try {
      const next = mine === kind ? null : kind
      const response = await fetch(`/api/profiles/${encodeURIComponent(m.username)}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'reaction', kind: next }),
      })
      const data = await response.json() as { error?: string; stats?: Member['stats']; mine?: 'like' | 'dislike' | null }
      if (response.status === 401) { toast('Sign in to react to profiles'); return }
      if (!response.ok) throw new Error(data.error ?? 'Could not save reaction.')
      setMine(data.mine ?? null)
      if (data.stats) setStats(data.stats)
    } catch (error) { toast(error instanceof Error ? error.message : 'Could not save reaction.') }
    finally { setBusy(false) }
  }
  const btn = (active: boolean) => cn('inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 font-mono text-xs tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-50', active ? 'bg-white/[0.09] text-foreground' : 'text-text-2 hover:bg-white/[0.05] hover:text-foreground')
  if (m.customization?.showReactions === false) return null
  return (
    <div className="flex items-center justify-between gap-3 text-xs text-text-3">
      <div className="flex items-center gap-1">
        {enabled && allowedKinds.includes('like') && <button type="button" disabled={busy} aria-pressed={mine === 'like'} onClick={() => void react('like')} className={btn(mine === 'like')} aria-label="Like">
          <ThumbsUp className="size-3.5" /> {stats.likes}
        </button>}
        {enabled && allowedKinds.includes('dislike') && <button type="button" disabled={busy} aria-pressed={mine === 'dislike'} onClick={() => void react('dislike')} className={btn(mine === 'dislike')} aria-label="Dislike">
          <ThumbsDown className="size-3.5" /> {stats.dislikes}
        </button>}
      </div>
      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
        <Eye className="size-3.5" aria-hidden="true" /> {stats.views.toLocaleString('en')}
        <span className="sr-only">views</span>
      </span>
    </div>
  )
}

function CommentsPanel({ m }: { m: Member }) {
  type Comment = { id: string; body: string; createdAt: string; authorName: string; authorUsername: string; parentId: string | null }
  const [enabled, setEnabled] = useState(false)
  const [comments, setComments] = useState<Comment[]>([])
  const [body, setBody] = useState('')
  const [replyTo, setReplyTo] = useState<{ id: string; username: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/profiles/${encodeURIComponent(m.username)}?comments=1`, { cache: 'no-store' })
      const data = await response.json() as { enabled?: boolean; comments?: Comment[] }
      setEnabled(data.enabled === true)
      setComments(data.comments ?? [])
    } catch { setError('Comments could not be loaded.') }
    finally { setLoading(false) }
  }, [m.username])
  useEffect(() => {
    const controller = new AbortController()
    void fetch(`/api/profiles/${encodeURIComponent(m.username)}?comments=1`, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => await response.json() as { enabled?: boolean; comments?: Comment[] })
      .then((data) => {
        setEnabled(data.enabled === true)
        setComments(data.comments ?? [])
      })
      .catch((cause: unknown) => {
        if (!(cause instanceof DOMException && cause.name === 'AbortError')) setError('Comments could not be loaded.')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [m.username])
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!body.trim() || sending) return
    setSending(true); setError(''); setNotice('')
    try {
      const response = await fetch(`/api/profiles/${encodeURIComponent(m.username)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'comment', body, parentId: replyTo?.id ?? null }) })
      const data = await response.json() as { error?: string; message?: string }
      if (response.status === 401) throw new Error('Sign in to leave a comment.')
      if (!response.ok) throw new Error(data.error ?? 'Comment could not be submitted.')
      setBody(''); setReplyTo(null); setNotice(data.message ?? 'Comment submitted.'); await load()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Comment could not be submitted.') }
    finally { setSending(false) }
  }
  const report = async (id: string) => {
    try {
      const response = await fetch(`/api/profiles/${encodeURIComponent(m.username)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'report', commentId: id }) })
      const data = await response.json() as { error?: string }
      if (response.status === 401) throw new Error('Sign in to report comments.')
      if (!response.ok) throw new Error(data.error ?? 'Report failed.')
      setNotice('Report sent to the ETH team.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Report failed.') }
  }
  if (!enabled || m.customization?.showGuestbook === false) return null
  const orderedComments = comments.filter((comment) => !comment.parentId).flatMap((parent) => [parent, ...comments.filter((comment) => comment.parentId === parent.id)])
  return (
    <section className="mx-auto mt-8 w-full max-w-2xl px-4 pb-16" aria-labelledby="profile-comments-title">
      <div className="mb-4 flex items-center justify-between"><h2 id="profile-comments-title" className="text-[11px] font-medium uppercase tracking-[0.16em] text-text-3">Comments</h2><span className="text-[11px] text-text-3">{comments.length}</span></div>
      <form onSubmit={submit} className="rounded-xl border border-border bg-eth-bg-2/70 p-3">
        <label htmlFor={`comment-${m.id}`} className="sr-only">Write a comment</label>
        {replyTo && <div className="mb-2 flex items-center justify-between rounded-md bg-white/[0.035] px-2.5 py-1.5 text-[11px] text-text-2"><span>Replying to @{replyTo.username}</span><button type="button" onClick={() => setReplyTo(null)} className="text-text-3 hover:text-foreground">Cancel</button></div>}
        <textarea id={`comment-${m.id}`} value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} rows={3} placeholder="Leave a message on this profile…" className="w-full resize-y bg-transparent px-1 py-1 text-sm outline-none placeholder:text-text-3" />
        <div className="mt-2 flex items-center justify-between gap-3"><span className="text-[10px] text-text-3">Be respectful. Comments may be reviewed.</span><button type="submit" disabled={sending || !body.trim()} className="h-8 rounded-md bg-foreground px-3 text-xs font-medium text-background disabled:opacity-50">{sending ? 'Sending…' : 'Post comment'}</button></div>
      </form>
      {error && <p role="alert" className="mt-2 text-xs text-rose-300">{error}</p>}{notice && <p role="status" className="mt-2 text-xs text-text-2">{notice}</p>}
      <div className="mt-4 divide-y divide-border">{loading ? <p className="py-5 text-xs text-text-3">Loading comments…</p> : orderedComments.length ? orderedComments.map((comment) => <article key={comment.id} className={cn('py-4', comment.parentId && 'ml-5 border-l border-border pl-4')}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-medium">{comment.authorName} <span className="font-mono font-normal text-text-3">@{comment.authorUsername}</span></p><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-text-2">{comment.body}</p></div><div className="flex shrink-0 items-center gap-2">{!comment.parentId && <button type="button" onClick={() => setReplyTo({ id: comment.id, username: comment.authorUsername })} className="text-[10px] text-text-3 hover:text-foreground">Reply</button>}<button type="button" onClick={() => void report(comment.id)} className="text-[10px] text-text-3 hover:text-foreground">Report</button></div></div><time className="mt-2 block text-[10px] text-text-3">{new Date(comment.createdAt).toLocaleDateString('en', { timeZone: 'UTC', dateStyle: 'medium' })}</time></article>) : <p className="py-5 text-xs text-text-3">No guestbook entries yet. Leave the first message.</p>}</div>
    </section>
  )
}

function Meta({ m }: { m: Member }) {
  if (m.customization?.showMeta === false) return null
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-3">
      {m.location && (
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="size-3.5" aria-hidden="true" /> {m.location}
        </span>
      )}
      <span>Joined {new Date(m.joined).toLocaleDateString('en', { timeZone: 'UTC', month: 'long', year: 'numeric' })}</span>
    </div>
  )
}

function Skills({ m }: { m: Member }) {
  if (m.customization?.showSkills === false || !m.skills.length) return null
  return (
    <ul className="flex flex-wrap gap-1.5">
      {m.skills.map((s) => (
        <li key={s} className="rounded-md border border-border px-2 py-1 text-[11px] text-text-2">{s}</li>
      ))}
    </ul>
  )
}

export function ProjectCard({ p, compact }: { p: Project; compact?: boolean }) {
  const href = p.url ?? p.repo
  return (
    <article className="group overflow-hidden rounded-xl border border-border bg-eth-bg-2/70 transition-colors hover:border-white/15">
      <div className={cn('relative overflow-hidden', compact ? 'aspect-[16/9]' : 'aspect-[16/10]')}>
        <img src={cdn(p.image, 800)} alt="" loading="lazy" className="h-full w-full object-cover opacity-85 transition duration-500 group-hover:scale-[1.02] group-hover:opacity-100 motion-reduce:transition-none" />
        <span className="glass absolute top-2.5 left-2.5 rounded-full px-2 py-0.5 text-[10px] text-foreground">{p.status}</span>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-medium text-foreground">{p.title}</h3>
            <p className="text-[11px] text-text-3">{p.category}</p>
          </div>
          {href && (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Open ${p.title}`} className="rounded-md p-1 text-text-3 transition-colors hover:text-foreground">
              <ArrowUpRight className="size-4" />
            </a>
          )}
        </div>
        {!compact && <p className="mt-2 text-xs leading-relaxed text-text-2">{p.summary}</p>}
        <ul className="mt-3 flex flex-wrap gap-1">
          {p.technologies.map((t) => (
            <li key={t} className="rounded bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-text-2">{t}</li>
          ))}
        </ul>
      </div>
    </article>
  )
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.16em] text-text-3">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function ProfileView({ m }: { m: Member }) {
  const [runtimeCursor, setRuntimeCursor] = useState<'default' | 'crosshair' | 'glow'>(() => {
    if (typeof document === 'undefined') return 'default'
    const value = document.documentElement.dataset.ethDefaultCursor
    return value === 'crosshair' || value === 'glow' ? value : 'default'
  })
  useEffect(() => {
    const update = () => {
      const value = document.documentElement.dataset.ethDefaultCursor
      setRuntimeCursor(value === 'crosshair' || value === 'glow' ? value : 'default')
    }
    window.addEventListener('eth:platform-settings', update)
    return () => window.removeEventListener('eth:platform-settings', update)
  }, [])
  const customization = { ...DEFAULT_PROFILE_CUSTOMIZATION, ...m.customization, cursor: m.customization?.cursor ?? runtimeCursor }
  const [pointer, setPointer] = useState({ x: -100, y: -100, visible: false })

  const playSound = (kind: 'click' | 'hover') => {
    const runtime = document.documentElement.dataset
    if (runtime.ethSounds === 'false') return
    if (kind === 'hover' && (!customization.hoverSound || runtime.ethHoverSounds === 'false')) return
    if (kind === 'click' && (customization.clickSound === 'off' || runtime.ethClickSounds === 'false')) return
    const nowMs = Date.now()
    const cooldown = Math.max(0, Number(runtime.ethSoundCooldown ?? 180))
    if (nowMs - lastProfileSoundAt < cooldown) return
    lastProfileSoundAt = nowMs
    if (typeof window === 'undefined' || !window.AudioContext) return
    try {
      const context = new window.AudioContext()
      const now = context.currentTime
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const preset = customization.clickSound
      const frequency = kind === 'hover' ? 720 : preset === 'retro' ? 520 : preset === 'pop' ? 390 : preset === 'soft' ? 620 : 820
      oscillator.type = preset === 'retro' ? 'square' : preset === 'pop' ? 'sine' : 'triangle'
      oscillator.frequency.setValueAtTime(frequency, now)
      if (preset === 'pop' && kind === 'click') oscillator.frequency.exponentialRampToValueAtTime(170, now + 0.075)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime((kind === 'hover' ? 0.018 : 0.055) * customization.soundVolume * Math.max(0, Math.min(1, Number(runtime.ethSoundVolume ?? 1))), now + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (kind === 'hover' ? 0.035 : preset === 'retro' ? 0.11 : 0.075))
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(now)
      oscillator.stop(now + 0.13)
      oscillator.onended = () => { void context.close() }
    } catch {
      // Decorative audio must never break profile navigation.
    }
  }

  const layout = m.layout === 'portfolio'
    ? <PortfolioLayout m={m} />
    : m.layout === 'minimal'
      ? <MinimalLayout m={m} />
      : <DefaultLayout m={m} />

  return (
    <div
      className={cn('profile-customized relative min-h-full', 'profile-cursor-' + customization.cursor, 'profile-effect-' + customization.effect, 'profile-entrance-' + customization.entrance, customization.cursorTrail && 'profile-has-trail')}
      data-cursor-trail-style={customization.cursorTrailStyle ?? 'dots'}
      data-section-spacing={customization.sectionSpacing ?? 'normal'}
      data-profile-theme={typeof customization.themePreset === 'string' ? customization.themePreset : 'default'}
      style={{
        '--profile-cursor-size': String(customization.cursorSize ?? 1),
        '--profile-cursor-color': customization.cursorColor ?? '#FFFFFF',
        '--profile-cursor-trail-density': String(customization.cursorTrailDensity ?? 2),
        '--profile-effect-intensity': String(customization.effectIntensity ?? 0.35),
        '--profile-effect-color': customization.effectColor ?? '#FFFFFF',
        '--profile-entrance-duration': `${customization.entranceDuration ?? 650}ms`,
        '--profile-entrance-delay': `${customization.entranceDelay ?? 0}ms`,
      } as CSSProperties}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('a, button, [role="button"]')) playSound('click')
      }}
      onPointerOver={(event) => {
        const target = (event.target as HTMLElement).closest('a, button, [role="button"]')
        const previous = event.relatedTarget as HTMLElement | null
        if (target && (!previous || !target.contains(previous))) playSound('hover')
      }}
      onPointerMove={(event) => {
        if ((customization.cursorTrail || customization.cursor === 'glow') && event.pointerType === 'mouse') setPointer({ x: event.clientX, y: event.clientY, visible: true })
      }}
      onPointerLeave={() => setPointer((current) => ({ ...current, visible: false }))}
    >
      {layout}
      <CommentsPanel m={m} />
      {(customization.cursorTrail || customization.cursor === 'glow') && pointer.visible && (
        <div className="profile-cursor-trail" aria-hidden="true" style={{ left: pointer.x, top: pointer.y }}>
          <span /><span /><i />
        </div>
      )}
    </div>
  )
}

function DefaultLayout({ m }: { m: Member }) {
  return (
    <div className="eth-rise mx-auto w-full max-w-md px-4 pt-6 pb-16">
      <div className="glass rounded-2xl p-6 sm:p-7" style={{ boxShadow: `0 30px 80px -40px ${m.accent}40` }}>
        <Identity m={m} align={m.customization?.layoutAlignment ?? 'center'} />
        {m.customization?.showBio !== false && <p className="mx-auto mt-5 max-w-sm text-center text-sm leading-relaxed text-text-2">{m.bio}</p>}
        <div className="mt-6">
          <Links m={m} variant={m.customization?.linkStyle ?? 'icons'} />
          <DiscordServerWidget m={m} />
        </div>
        <div className="my-6 h-px bg-border" />
        <Reactions m={m} />
      </div>
      <ProfileHighlights m={m} />
      <ProfileGallery m={m} />
      <GiftShowcase username={m.username} />
      <GiftShowcase username={m.username} />
      {m.customization?.showProjects !== false && m.projects.length > 0 && (
        <div className="mt-8">
          <Section
            title="Projects"
            action={
              <Link to="/$username/projects" params={{ username: m.username }} className="text-xs text-text-2 hover:text-foreground">
                View all
              </Link>
            }
          >
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${m.customization?.projectColumns ?? 2}, minmax(0, 1fr))` }}>
              {m.projects.slice(0, 2).map((p) => <ProjectCard key={p.id} p={p} compact />)}
            </div>
          </Section>
        </div>
      )}
      <div className="mt-8 flex justify-center">
        <Meta m={m} />
      </div>
    </div>
  )
}

function PortfolioLayout({ m }: { m: Member }) {
  return (
    <div className="eth-rise mx-auto grid w-full max-w-content gap-10 px-4 pt-8 pb-16 sm:px-6 lg:grid-cols-[20rem_1fr]">
      <aside className="space-y-6 lg:sticky lg:top-8 lg:self-start">
        <Identity m={m} align={m.customization?.layoutAlignment ?? 'left'} />
        {m.customization?.showBio !== false && <p className="text-sm leading-relaxed text-text-2">{m.bio}</p>}
        <Links m={m} variant={m.customization?.linkStyle ?? 'list'} />
        <DiscordServerWidget m={m} />
        <Skills m={m} />
        <Meta m={m} />
        <div className="h-px bg-border" />
        <Reactions m={m} />
      </aside>
      <ProfileHighlights m={m} />
      <ProfileGallery m={m} />
      <GiftShowcase username={m.username} />
      {m.customization?.showProjects !== false && m.projects.length > 0 && <div>
        <Section title="Selected work">
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${m.customization?.projectColumns ?? 2}, minmax(0, 1fr))` }}>
            {m.projects.map((p) => <ProjectCard key={p.id} p={p} />)}
          </div>
        </Section>
      </div>}
    </div>
  )
}

function MinimalLayout({ m }: { m: Member }) {
  return (
    <div className="eth-rise mx-auto w-full max-w-sm px-4 pt-16 pb-16">
      <div className="flex items-center gap-4">
        <Avatar name={m.displayName} accent={m.accent} url={m.avatarUrl || m.discord?.avatarUrl} size="lg" shape={m.customization?.avatarShape} fit={m.customization?.avatarFit} zoom={m.customization?.avatarZoom} border={m.customization?.avatarBorder} glow={m.customization?.avatarGlow} />
        <div>
          <h1 className="text-lg font-semibold tracking-tight">{m.displayName}</h1>
          <p className="font-mono text-xs text-text-3">@{m.username}</p>
        </div>
      </div>
      {m.customization?.showBio !== false && <p className="mt-5 text-sm leading-relaxed text-text-2">{m.bio}</p>}
      <BadgeRow ids={m.badges} definitions={m.badgeDetails} className="mt-4" />
      <div className="mt-6">
        <Links m={m} variant={m.customization?.linkStyle ?? 'list'} />
        <DiscordServerWidget m={m} />
      </div>
      <ProfileHighlights m={m} />
      <ProfileGallery m={m} />
      <GiftShowcase username={m.username} />
      {m.customization?.showProjects !== false && m.projects.length > 0 && (
        <div className="mt-8">
          <Section title="Projects">
            <ul className="divide-y divide-white/[0.05]">
              {m.projects.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{p.title}</span>
                  <span className="text-xs text-text-3">{p.status}</span>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      )}
      <div className="mt-8 space-y-4">
        <Reactions m={m} />
        <Meta m={m} />
      </div>
    </div>
  )
}

export function CopyLink({ value }: { value: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(value)
        setDone(true)
        window.setTimeout(() => setDone(false), 1400)
      }}
      className="inline-flex items-center gap-1.5 text-xs text-text-2 hover:text-foreground"
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {done ? 'Copied' : 'Copy link'}
    </button>
  )
}
