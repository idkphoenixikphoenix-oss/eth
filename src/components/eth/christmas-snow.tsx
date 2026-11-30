import { useMemo } from 'react'

/**
 * A restrained, site-wide winter snowfall layer.
 * Kept decorative and non-interactive so it never blocks controls or links.
 */
export function ChristmasSnow() {
  const flakes = useMemo(() => Array.from({ length: 34 }, (_, index) => ({
    id: index,
    left: (index * 37 + 11) % 100,
    delay: -((index * 1.73) % 19),
    duration: 15 + ((index * 7) % 13),
    size: 2 + ((index * 5) % 3),
    drift: ((index * 17) % 61) - 30,
    opacity: 0.22 + ((index * 13) % 35) / 100,
  })), [])

  return (
    <div className="christmas-snow" aria-hidden="true">
      {flakes.map((flake) => (
        <span
          key={flake.id}
          className="christmas-snow__flake"
          style={{
            left: `${flake.left}%`,
            animationDelay: `${flake.delay}s`,
            animationDuration: `${flake.duration}s`,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            opacity: flake.opacity,
            '--snow-drift': `${flake.drift}px`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  )
}
