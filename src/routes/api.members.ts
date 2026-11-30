import { createFileRoute } from '@tanstack/react-router'
import { json } from '@/lib/server/discord-admin'
import { listPublicMembers } from '@/lib/server/member-data'
export const Route = createFileRoute('/api/members')({ server: { handlers: { GET: async () => json({ members: await listPublicMembers() }) } } })