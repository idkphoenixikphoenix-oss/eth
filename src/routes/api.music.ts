import { createFileRoute } from '@tanstack/react-router'
import { eq } from 'drizzle-orm'
import { db } from '../../db'
import { globalMusicSettings, platformSettings } from '../../db/schema'
import { json } from '@/lib/server/discord-admin'

export const Route = createFileRoute('/api/music')({
  server: {
    handlers: {
      GET: async () => {
        const [integration] = await db.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, 'integrations')).limit(1)
        if (integration?.value.musicEnabled === false) return json({ enabled: false, src: null, volume: 0, autoplay: false })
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
