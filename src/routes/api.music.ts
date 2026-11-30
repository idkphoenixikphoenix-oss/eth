import { createFileRoute } from '@tanstack/react-router'
import { eq } from 'drizzle-orm'
import { db } from '../../db'
import { globalMusicSettings } from '../../db/schema'
import { json } from '@/lib/server/discord-admin'

export const Route = createFileRoute('/api/music')({
  server: {
    handlers: {
      GET: async () => {
        const [settings] = await db
          .select({
            enabled: globalMusicSettings.enabled,
            assetUrl: globalMusicSettings.assetUrl,
            volume: globalMusicSettings.volume,
            autoplay: globalMusicSettings.autoplay,
          })
          .from(globalMusicSettings)
          .where(eq(globalMusicSettings.id, 1))
          .limit(1)
        return json({
          enabled: settings?.enabled ?? false,
          src: settings?.assetUrl ?? null,
          volume: settings?.volume ?? 25,
          autoplay: settings?.autoplay ?? false,
        })
      },
    },
  },
})
