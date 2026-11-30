import { createFileRoute } from '@tanstack/react-router'
import { eq } from 'drizzle-orm'
import { db } from '../../db'
import { globalMusicAssets } from '../../db/schema'

export const Route = createFileRoute('/api/music/$assetId')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const [asset] = await db
          .select({ contentType: globalMusicAssets.contentType, data: globalMusicAssets.data })
          .from(globalMusicAssets)
          .where(eq(globalMusicAssets.id, params.assetId))
          .limit(1)
        if (!asset) return new Response('Not found', { status: 404 })
        return new Response(new Uint8Array(asset.data).buffer, {
          headers: {
            'content-type': asset.contentType,
            'cache-control': 'public, max-age=31536000, immutable',
            'x-content-type-options': 'nosniff',
          },
        })
      },
    },
  },
})
