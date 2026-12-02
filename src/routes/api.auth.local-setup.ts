import { createFileRoute } from '@tanstack/react-router'
import { localOwnerBootstrap } from '@/lib/server/auth'

export const Route = createFileRoute('/api/auth/local-setup')({
  server: { handlers: { POST: async ({ request }) => localOwnerBootstrap(request) } },
})
