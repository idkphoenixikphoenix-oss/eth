import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { Avatar } from '@/components/eth/avatar'
import { ProfileBackdrop, ProfileTopBar, ProjectCard } from '@/components/eth/profile'
import type { Member } from '@/lib/fixtures'
import { profileUrl } from '@/lib/fixtures'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/$username/projects')({
  loader: ({ params }) => ({ username: params.username }),
  head: ({ loaderData }) => loaderData ? {
    meta: [{ title: `Projects by @${loaderData.username} · ETH` }],
    links: [{ rel: 'canonical', href: `${profileUrl(loaderData.username)}/projects` }],
  } : {},
  component: ProjectsPage,
})

function ProjectsPage() {
  const { username } = Route.useLoaderData()
  const [member, setMember] = useState<Member | null>(null)
  const [loading, setLoading] = useState(true)
  const [cat, setCat] = useState('All')

  useEffect(() => {
    let active = true
    fetch(`/api/profiles/${encodeURIComponent(username)}`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Profile not found')
        return await response.json() as { member: Member }
      })
      .then((data) => { if (active) setMember(data.member) })
      .catch(() => { if (active) setMember(null) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [username])

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('eth:profile-music', { detail: member?.music ?? null }))
    return () => { window.dispatchEvent(new CustomEvent('eth:profile-music', { detail: null })) }
  }, [member?.id, member?.music])

  if (loading) return <div className="grid min-h-svh place-items-center text-sm text-text-3">Loading projects…</div>
  if (!member) return <div className="grid min-h-svh place-items-center text-sm text-text-3">Profile not found.</div>

  const categories = ['All', ...new Set(member.projects.map((project) => project.category))]
  const projects = member.projects.filter((project) => cat === 'All' || project.category === cat)

  return (
    <div className="relative isolate min-h-svh">
      <ProfileBackdrop m={{ ...member, layout: 'minimal' }} />
      <ProfileTopBar m={member} />
      <main className="eth-rise mx-auto w-full max-w-content px-4 pt-6 pb-16 sm:px-6">
        <Link to="/$username" params={{ username: member.username }} className="inline-flex items-center gap-1.5 text-xs text-text-2 hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden="true" /> Back to profile
        </Link>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Avatar name={member.displayName} accent={member.accent} size="md" />
            <div>
              <h1 className="text-lg font-semibold tracking-tight">Projects</h1>
              <p className="font-mono text-xs text-text-3">@{member.username} · {member.projects.length}</p>
            </div>
          </div>
          {categories.length > 1 && <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by category">
            {categories.map((category) => (
              <button key={category} type="button" aria-pressed={cat === category} onClick={() => setCat(category)} className={cn('h-7 rounded-full border px-2.5 text-xs transition-colors', cat === category ? 'border-white/20 bg-white/[0.08] text-foreground' : 'border-border text-text-2 hover:text-foreground')}>
                {category}
              </button>
            ))}
          </div>}
        </div>
        {projects.length ? <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{projects.map((project) => <ProjectCard key={project.id} p={project} />)}</div> : <div className="mt-8 rounded-xl border border-border bg-eth-bg-2/60 px-5 py-16 text-center"><p className="text-sm text-text-2">No projects published yet.</p><p className="mt-1 text-xs text-text-3">Check back later for updates.</p></div>}
      </main>
    </div>
  )
}
