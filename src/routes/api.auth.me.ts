import { createFileRoute } from '@tanstack/react-router'
import { me } from '@/lib/server/auth'
export const Route = createFileRoute('/api/auth/me')({
  server: { handlers: { GET: async ({ request }) => me(request) } },
})
