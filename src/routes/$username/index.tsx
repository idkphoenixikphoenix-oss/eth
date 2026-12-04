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
      .then((data) => { if (active) { setMember(data.member); try { const raw = localStorage.getItem('eth-recent-profiles-v1'); const previous = raw ? JSON.parse(raw) as Array<{username:string}> : []; const next = [{ username: data.member.username, displayName: data.member.displayName, avatarUrl: data.member.avatarUrl ?? null, accent: data.member.accent, visitedAt: Date.now() }, ...previous.filter(item => item.username !== data.member.username)].slice(0, 30); localStorage.setItem('eth-recent-profiles-v1', JSON.stringify(next)) } catch { /* recent profiles are optional */ } } })
      .catch(() => { if (active) setMember(null) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [username])
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('eth:profile-music', { detail: member?.music ?? null }))
    return () => { window.dispatchEvent(new CustomEvent('eth:profile-music', { detail: null })) }
  }, [member?.id, member?.music])
  if (loading) return <div className='grid min-h-svh place-items-center text-sm text-text-3'>Loading profile…</div>
  if (!member) return <div className='grid min-h-svh place-items-center text-sm text-text-3'>Profile not found.</div>
  return <div className='relative isolate min-h-svh'><ProfileBackdrop m={member} /><ProfileTopBar m={member} /><main><ProfileView m={member} /></main></div>
}