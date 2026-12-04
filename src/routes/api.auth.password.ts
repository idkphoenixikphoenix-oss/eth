import { createFileRoute } from '@tanstack/react-router'
import { changePassword } from '@/lib/server/auth'

export const Route = createFileRoute('/api/auth/password')({
  server: { handlers: { POST: async ({ request }) => changePassword(request) } },
})
