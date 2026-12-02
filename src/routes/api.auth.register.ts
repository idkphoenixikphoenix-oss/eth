import { createFileRoute } from '@tanstack/react-router'
import { register } from '@/lib/server/auth'
export const Route = createFileRoute('/api/auth/register')({
  server: { handlers: { POST: async ({ request }) => register(request) } },
})
