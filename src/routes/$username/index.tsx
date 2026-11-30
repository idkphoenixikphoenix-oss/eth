import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { ProfileBackdrop, ProfileTopBar, ProfileView } from '@/components/eth/profile'
import type { Member } from '@/lib/fixtures'

export const Route = createFileRoute('/$username/')({
  loader: ({ params }) => ({ username: params.username }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.username ? `@${loaderData.username} · ETH` : 'ETH profile' }] }),
  component: ProfilePage,
})

function ProfilePage() {
  const { username } = Route.useLoaderData()
  const [member, setMember] = useState<Member | null>(null)
  const [loading, setLoading] = useState(true)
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
  useEffect(() => {\n    window.dispatchEvent(new CustomEvent('eth:profile-music', { detail: member?.music ?? null }))\n    return () => window.dispatchEvent(new CustomEvent('eth:profile-music', { detail: null }))\n  }, [member?.id, member?.music?.enabled, member?.music?.src, member?.music?.volume])\n  if (loading) return <div className='grid min-h-svh place-items-center text-sm text-text-3'>Loading profile…</div>
  if (!member) return <div className='grid min-h-svh place-items-center text-sm text-text-3'>Profile not found.</div>
  return <div className='relative isolate min-h-svh'><ProfileBackdrop m={member} /><ProfileTopBar m={member} /><main><ProfileView m={member} /></main></div>
}