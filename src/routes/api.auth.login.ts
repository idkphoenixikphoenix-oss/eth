import { createFileRoute } from '@tanstack/react-router'
import { login } from '@/lib/server/auth'
export const Route = createFileRoute('/api/auth/login')({
  server: { handlers: { POST: async ({ request }) => login(request) } },
})
