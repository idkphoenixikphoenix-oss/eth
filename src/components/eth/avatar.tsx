import { cn } from '@/lib/utils'

type Props = {
  name: string
  accent: string
  url?: string | null
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  ring?: boolean
  className?: string
  shape?: 'circle' | 'rounded' | 'square'
  fit?: 'cover' | 'contain'
  zoom?: number
  border?: boolean
  glow?: boolean
}
const sizes = { xs: 'size-6', sm: 'size-8', md: 'size-10', lg: 'size-16', xl: 'size-24' }
const shapes = { circle: 'rounded-full', rounded: 'rounded-xl', square: 'rounded-none' }

/** Displays the profile image, whether uploaded or supplied by a linked Discord account. */
export function Avatar({
  name,
  accent,
  url,
  size = 'md',
  ring,
  className,
  shape = 'circle',
  fit = 'cover',
  zoom = 1,
  border = false,
  glow = false,
}: Props) {
  const style = {
    border: border ? `2px solid ${accent}` : undefined,
    boxShadow: glow ? `0 0 24px ${accent}66` : undefined,
  }
  if (url) return (
    <span className={cn('relative inline-block shrink-0 overflow-hidden', sizes[size], shapes[shape], ring && 'ring-2 ring-white/20 ring-offset-4 ring-offset-background', className)} style={style}>
      <img src={url} alt={`${name}'s profile picture`} loading='lazy' className='h-full w-full' style={{ objectFit: fit, transform: `scale(${Math.max(0.8, Math.min(1.4, zoom))})` }} />
    </span>
  )
  return <span aria-label='Profile picture unavailable' title='No profile picture is available' className={cn('inline-grid shrink-0 place-items-center border border-white/10 bg-white/[0.035] text-text-3', sizes[size], shapes[shape], className)} style={style}><span className='sr-only'>Profile picture unavailable</span><span aria-hidden='true' className='size-1.5 rounded-full bg-white/25' /></span>
}
