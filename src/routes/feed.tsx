import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowUpRight, Users } from 'lucide-react'

export const Route = createFileRoute('/feed')({ component: FeedPage })

type FeedItem = {
  id: string
  username: string
  displayName: string
  title: string | null
  bio: string
  avatarUrl: string | null
  accent: string
  updatedAt: number | string
  followedAt: string
  projectCount: number
}

function FeedPage() {
  const [feed, setFeed] = useState<FeedItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    fetch('/api/community/feed', { cache: 'no-store' })
      .then(async response => {
        const data = await response.json() as { feed?: FeedItem[]; error?: string }
        if (!response.ok) throw new Error(data.error || 'Could not load your feed.')
        if (active) setFeed(data.feed ?? [])
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load your feed.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  return (
    <main className="mx-auto min-h-[70vh] w-full max-w-3xl space-y-6 px-4 py-12 sm:px-6">
      <div className="space-y-2">
        <p className="font-mono text-[10px] uppercase tracking-[.2em] text-text-3">Community</p>
        <h1 className="text-2xl font-semibold tracking-tight">Your feed</h1>
        <p className="text-sm text-text-3">Updates from the members you follow.</p>
      </div>
      {loading && <p className="text-sm text-text-3">Loading your feed…</p>}
      {error && <div className="rounded-lg border border-border p-5 text-sm text-text-2">{error} <Link to="/login" className="underline">Sign in</Link></div>}
      {!loading && !error && feed.length === 0 && (
        <div className="rounded-xl border border-border bg-white/[.02] p-8 text-center">
          <Users className="mx-auto mb-3 size-6 text-text-3" />
          <h2 className="text-sm font-medium">Your feed is quiet</h2>
          <p className="mt-1 text-xs text-text-3">Follow members to see their latest profile activity here.</p>
          <Link to="/members" className="mt-4 inline-flex text-xs text-text-2 underline underline-offset-4">Explore members</Link>
        </div>
      )}
      <div className="space-y-3">
        {feed.map(item => (
          <Link key={item.id} to="/$username" params={{ username: item.username }} className="group flex gap-4 rounded-xl border border-border bg-white/[.02] p-4 transition-colors hover:bg-white/[.045]">
            {item.avatarUrl ? <img src={item.avatarUrl} alt="" className="size-11 shrink-0 rounded-full border border-border object-cover" /> : <span className="grid size-11 shrink-0 place-items-center rounded-full border border-border text-sm" style={{ color: item.accent }}>{item.displayName.slice(0,1).toUpperCase()}</span>}
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">{item.displayName}<span className="font-mono text-xs font-normal text-text-3">@{item.username}</span></span>
              {item.title && <span className="mt-1 block text-xs text-text-2">{item.title}</span>}
              <span className="mt-1 block line-clamp-2 text-xs leading-relaxed text-text-3">{item.bio || 'No bio added.'}</span>
              <span className="mt-3 block font-mono text-[10px] text-text-3">{item.projectCount} {item.projectCount === 1 ? 'project' : 'projects'} · profile activity</span>
            </span>
            <ArrowUpRight className="mt-1 size-4 shrink-0 text-text-3 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>
    </main>
  )
}
