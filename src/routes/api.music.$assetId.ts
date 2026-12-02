import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { db } from '../../db'
import { globalMusicAssets, mediaAssets } from '../../db/schema'

type MusicBucket = {
  get: (key: string) => Promise<{ body: ReadableStream<Uint8Array>; httpMetadata?: { contentType?: string }; httpEtag?: string } | null>
}

export const Route = createFileRoute('/api/music/$assetId')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const [musicAsset] = await db
          .select({ contentType: globalMusicAssets.contentType, objectKey: globalMusicAssets.objectKey })
          .from(globalMusicAssets)
          .where(eq(globalMusicAssets.id, params.assetId))
          .limit(1)
        const [libraryAsset] = musicAsset ? [] : await db
          .select({ contentType: mediaAssets.contentType, objectKey: mediaAssets.objectKey })
          .from(mediaAssets)
          .where(eq(mediaAssets.id, params.assetId))
          .limit(1)
        const asset = musicAsset ?? libraryAsset
        if (!asset) return new Response('Not found', { status: 404 })

        const bucket = (env as unknown as { MUSIC_BUCKET?: MusicBucket }).MUSIC_BUCKET
        if (!bucket || !asset.objectKey) {
          return new Response('Music object storage is not configured', { status: 503 })
        }

        const object = await bucket.get(asset.objectKey)
        if (!object) return new Response('Not found', { status: 404 })
        return new Response(object.body, {
          headers: {
            'content-type': object.httpMetadata?.contentType ?? asset.contentType,
            'cache-control': 'public, max-age=31536000, immutable',
            'x-content-type-options': 'nosniff',
            ...(object.httpEtag ? { etag: object.httpEtag } : {}),
          },
        })
      },
    },
  },
})
