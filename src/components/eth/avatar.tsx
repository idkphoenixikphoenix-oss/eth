import { cn } from '@/lib/utils'

type Props = { name: string; accent: string; url?: string | null; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; ring?: boolean; className?: string }
const sizes = { xs: 'size-6', sm: 'size-8', md: 'size-10', lg: 'size-16', xl: 'size-24' }

/** Displays the profile image, whether uploaded or supplied by a linked Discord account. */
export function Avatar({ name, url, size = 'md', ring, className }: Props) {
  if (url) return <img src={url} alt={`${name}'s profile picture`} loading='lazy' className={cn('inline-block shrink-0 rounded-full object-cover', sizes[size], ring && 'ring-2 ring-white/20 ring-offset-4 ring-offset-background', className)} />
  return <span aria-label='Profile picture unavailable' title='No profile picture is available' className={cn('inline-grid shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.035] text-text-3', sizes[size], className)}><span className='sr-only'>Profile picture unavailable</span><span aria-hidden='true' className='size-1.5 rounded-full bg-white/25' /></span>
}