import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'

import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { NotFoundPage } from '@/components/error-pages'
import { SiteAudio } from '@/components/eth/site-audio'
import { ChristmasSnow } from '@/components/eth/christmas-snow'
import { PlatformRuntime } from '@/components/eth/platform-runtime'
import { AnnouncementBanner } from '@/components/eth/announcement-banner'

import '../styles.css'

const siteName = 'ETH'
const siteDescription = 'A place for your identity. An invite-only home for people, projects and the things they build.'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: siteName },
      { name: 'description', content: siteDescription },
      { property: 'og:title', content: siteName },
      { property: 'og:description', content: siteDescription },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'theme-color', content: '#08090B' },
      { property: 'og:url', content: 'https://ethereums.me' },
    ],
    links: [
      { rel: 'canonical', href: 'https://ethereums.me' },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Geist:wght@300..700&family=Geist+Mono:wght@400;500&display=swap' },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFoundPage,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head><HeadContent /></head>
      <body>
        <AnnouncementBanner />
        <TooltipProvider>{children}</TooltipProvider>
        <PlatformRuntime />
        <ChristmasSnow />
        <SiteAudio />
        <Toaster position="bottom-center" />
        <Scripts />
      </body>
    </html>
  )
}
