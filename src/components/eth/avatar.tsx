import { cn } from '@/lib/utils'

type Props = {
  name: string
  accent: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  ring?: boolean
  className?: string
}

const sizes = {
  xs: 'size-6 text-[10px]',
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-16 text-xl',
  xl: 'size-24 text-3xl',
}

/** Monogram avatar. Uploaded avatars from Netlify Blobs replace this in milestone 3. */
export function Avatar({ name, accent, size = 'md', ring, className }: Props) {
  return (
    <span
      className={cn(
        'relative inline-grid shrink-0 place-items-center rounded-full font-medium uppercase text-foreground select-none',
        sizes[size],
        className,
      )}
      style={{
        background: `radial-gradient(120% 120% at 30% 20%, ${accent}55, #12151a 70%)`,
        boxShadow: ring ? `0 0 0 1px ${accent}66, 0 0 0 5px rgba(8,9,11,0.6), 0 0 32px ${accent}22` : 'inset 0 0 0 1px rgba(255,255,255,0.08)',
      }}
      aria-hidden="true"
    >
      {name.slice(0, 1)}
    </span>
  )
}
