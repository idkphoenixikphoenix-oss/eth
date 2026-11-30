import { cn } from '@/lib/utils'

type Props = { name: string; accent: string; url?: string | null; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; ring?: boolean; className?: string }
const sizes = { xs: 'size-6', sm: 'size-8', md: 'size-10', lg: 'size-16', xl: 'size-24' }

/** Discord avatar is the sole profile image. No local/uploaded-image fallback is used. */
export function Avatar({ name, accent, url, size = 'md', ring, className }: Props) {\n  void accent // Keep the existing prop contract while Discord avatars remain unmodified.
  if (url) return <img src={url} alt={`${name}'s Discord avatar`} loading="lazy" className={cn('inline-block shrink-0 rounded-full object-cover', sizes[size], ring && 'ring-2 ring-white/20 ring-offset-4 ring-offset-background', className)} />
  return <span aria-label="Discord avatar unavailable" title="Link a Discord account to show its avatar" className={cn('inline-grid shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.035] text-text-3', sizes[size], className)}><span className="sr-only">Discord avatar unavailable</span><span aria-hidden="true" className="size-1.5 rounded-full bg-white/25" /></span>
}
