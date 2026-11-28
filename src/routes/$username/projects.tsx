import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Avatar } from '@/components/eth/avatar'
import { ProfileBackdrop, ProfileTopBar, ProjectCard } from '@/components/eth/profile'
import { getPublicMember, profileUrl } from '@/lib/fixtures'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/$username/projects')({
  loader: ({ params }) => {
    const member = getPublicMember(params.username)
    if (!member || member.projects.length === 0) throw notFound()
    return { member }
  },
  head: ({ loaderData }) =>
    loaderData
      ? {
          meta: [{ title: `Projects by @${loaderData.member.username} · ETH` }],
          links: [{ rel: 'canonical', href: `${profileUrl(loaderData.member.username)}/projects` }],
        }
      : {},
  component: ProjectsPage,
})

function ProjectsPage() {
  const { member: m } = Route.useLoaderData()
  const categories = ['All', ...new Set(m.projects.map((p) => p.category))]
  const [cat, setCat] = useState('All')
  const list = m.projects.filter((p) => cat === 'All' || p.category === cat)

  return (
    <div className="relative isolate min-h-svh">
      <ProfileBackdrop m={{ ...m, layout: 'minimal' }} />
      <ProfileTopBar m={m} />
      <main className="eth-rise mx-auto w-full max-w-content px-4 pt-6 pb-16 sm:px-6">
        <Link to="/$username" params={{ username: m.username }} className="inline-flex items-center gap-1.5 text-xs text-text-2 hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden="true" /> Back to profile
        </Link>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Avatar name={m.displayName} accent={m.accent} size="md" />
            <div>
              <h1 className="text-lg font-semibold tracking-tight">Projects</h1>
              <p className="font-mono text-xs text-text-3">@{m.username} · {m.projects.length}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by category">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={cat === c}
                onClick={() => setCat(c)}
                className={cn('h-7 rounded-full border px-2.5 text-xs transition-colors', cat === c ? 'border-white/20 bg-white/[0.08] text-foreground' : 'border-border text-text-2 hover:text-foreground')}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => <ProjectCard key={p.id} p={p} />)}
        </div>
      </main>
    </div>
  )
}
