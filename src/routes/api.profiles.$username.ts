import { createFileRoute } from '@tanstack/react-router'
import { json } from '@/lib/server/discord-admin'
import { getPublicProfile } from '@/lib/server/member-data'
export const Route = createFileRoute('/api/profiles/$username')({ server: { handlers: {
  GET: async ({ params }) => {
    const member = await getPublicProfile(params.username)
    return member ? json({ member }) : json({ error:'Profile not found' }, 404)
  },
} } })