import { createFileRoute, notFound } from '@tanstack/react-router'
import { ProfileBackdrop, ProfileTopBar, ProfileView } from '@/components/eth/profile'
import { getPublicMember, profileUrl } from '@/lib/fixtures'

export const Route = createFileRoute('/$username/')({
  loader: ({ params }) => {
    const member = getPublicMember(params.username)
    if (!member) throw notFound()
    return { member }
  },
  head: ({ loaderData }) => {
    const m = loaderData?.member
    if (!m) return {}
    const title = `${m.displayName} (@${m.username}) · ETH`
    return {
      meta: [
        { title },
        { name: 'description', content: m.bio },
        { property: 'og:title', content: title },
        { property: 'og:description', content: m.bio },
        { property: 'og:url', content: profileUrl(m.username) },
        ...(m.visibility === 'unlisted' ? [{ name: 'robots', content: 'noindex' }] : []),
      ],
      links: [{ rel: 'canonical', href: profileUrl(m.username) }],
    }
  },
  component: ProfilePage,
})

function ProfilePage() {
  const { member } = Route.useLoaderData()
  return (
    <div className="relative isolate min-h-svh">
      <ProfileBackdrop m={member} />
      <ProfileTopBar m={member} />
      <main>
        <ProfileView m={member} />
      </main>
    </div>
  )
}
