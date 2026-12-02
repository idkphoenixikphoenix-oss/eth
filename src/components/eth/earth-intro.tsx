import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { EthMark, Wordmark } from '@/components/eth/logo'
import { cn } from '@/lib/utils'

type Phase = 'intro' | 'leaving' | 'main'

const locations = [
  { id: 'new-york', name: 'New York', region: 'United States', x: 385, y: 206, code: 'US', flag: '🇺🇸', status: 'connected' },
  { id: 'texas', name: 'Texas', region: 'United States', x: 350, y: 252, code: 'US', flag: '🇺🇸', status: 'connected' },
  { id: 'london', name: 'London', region: 'United Kingdom', x: 318, y: 166, code: 'UK', flag: '🇬🇧', status: 'connected' },
  { id: 'tokyo', name: 'Tokyo', region: 'Japan', x: 500, y: 205, code: 'JP', flag: '🇯🇵', status: 'unstable' },
  { id: 'singapore', name: 'Singapore', region: 'Singapore', x: 438, y: 302, code: 'SG', flag: '🇸🇬', status: 'disconnected' },
  { id: 'sydney', name: 'Sydney', region: 'Australia', x: 492, y: 365, code: 'AU', flag: '🇦🇺', status: 'active' },
] as const

type Location = (typeof locations)[number]

function statusColor(status: Location['status']) {
  if (status === 'disconnected') return '#f06b6b'
  if (status === 'unstable') return '#f2b65f'
  if (status === 'active') return '#55b9f2'
  return '#62d49a'
}

export function EarthIntro({ phase, onEnter, settings }: { phase: Phase; onEnter: () => void; settings?: { duration?: number; title?: string; subtitle?: string; skipLabel?: string } }) {
  const [selected, setSelected] = useState<Location>(locations[0])
  const [connection, setConnection] = useState<'idle' | 'connecting' | 'selected'>('idle')
  const [rotation, setRotation] = useState(0)

  useEffect(() => {
    if (connection !== 'connecting') return
    const timer = window.setTimeout(() => setConnection('selected'), Math.max(250, Math.min(10000, settings?.duration ?? 1200)))
    return () => window.clearTimeout(timer)
  }, [connection, selected, settings?.duration])

  function chooseLocation(location: Location) {
    const angle = Math.atan2(location.y - 250, location.x - 320) * (180 / Math.PI)
    setRotation((current) => current - angle - 90)
    setSelected(location)
    setConnection('connecting')
  }

  const route = `M 320 250 Q ${(320 + selected.x) / 2 + 18} ${(250 + selected.y) / 2 - 54} ${selected.x} ${selected.y}`

  return (
    <div
      className={cn('eth-intro eth-earth-intro grain fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#050706] px-4 py-8 text-white transition-[opacity,filter] duration-700 ease-out', phase === 'leaving' && 'pointer-events-none opacity-0 blur-md')}
      onClick={onEnter}
    >
      <div className="eth-intro-glow" aria-hidden="true" />

      <header className="eth-intro-topbar">
        <div className="flex items-center gap-3">
          <EthMark className="size-7 text-white" />
          <div>
            <div className="text-[13px] font-semibold tracking-[0.19em]">ETH</div>
            <div className="mt-0.5 text-[9px] tracking-[0.2em] text-white/35">PRIVATE NETWORK</div>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.025] px-3 py-1.5">
          <span className="size-1.5 rounded-full bg-[#79d69b] shadow-[0_0_10px_#79d69b]" />
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/55">Network preview</span>
        </div>
      </header>

      <main className="eth-client-window" onClick={(event) => event.stopPropagation()}>
        <div className="eth-window-titlebar">
          <div className="flex items-center gap-2.5">
            <span className="flex size-6 items-center justify-center rounded-md bg-[#183d2a] text-[#9be5ad]">
              <EthMark className="size-3.5" />
            </span>
            <span className="text-[11px] font-medium text-white/75">ETH Network</span>
            <span className="text-[10px] text-white/25">/</span>
            <span className="text-[10px] text-white/35">{settings?.title || 'Secure connection'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="eth-window-control" />
            <span className="eth-window-control" />
            <span className="eth-window-control eth-window-close" />
          </div>
        </div>

        <div className="eth-client-body">
          <aside className="eth-client-sidebar">
            <div className="eth-sidebar-label">CONNECTION</div>
            <div className="eth-connection-card">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-white/45">Network status</span>
                <span className="size-1.5 rounded-full bg-[#83d89e]" />
              </div>
              <div className="mt-3 flex items-center gap-2">
                <span className="eth-status-icon"><span /></span>
                <span className="text-[13px] font-medium text-white">
                  {connection === 'connecting' ? 'Connecting' : connection === 'selected' ? 'Route selected' : 'Ready'}
                </span>
              </div>
              <p className="mt-2 text-[10px] leading-5 text-white/35">
                {connection === 'connecting'
                  ? `Preparing route to ${selected.name}…`
                  : connection === 'selected'
                    ? `Preview route to ${selected.name} is ready.`
                    : 'Choose a location to preview a network route.'}
              </p>
            </div>

            <div className="mt-7 flex items-center justify-between">
              <span className="eth-sidebar-label">LOCATIONS</span>
              <span className="font-mono text-[9px] text-white/25">06</span>
            </div>

            <div className="mt-2 flex flex-col gap-1">
              {locations.map((location) => (
                <button
                  key={location.id}
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    chooseLocation(location)
                  }}
                  className={cn('eth-location-button', selected.id === location.id && 'is-active')}
                >
                  <span className="eth-location-code">{location.flag}</span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block text-[11px] text-white/80">{location.name}</span>
                    <span className="mt-0.5 block text-[9px] text-white/30">{location.region}</span>
                  </span>
                  {selected.id === location.id && <span className="size-1.5 rounded-full bg-[#8cdaa2]" />}
                </button>
              ))}
            </div>

            <div className="mt-auto border-t border-white/[0.07] pt-4">
              <div className="flex items-center gap-2 text-[9px] uppercase tracking-[0.13em] text-white/30">
                <span className="size-1 rounded-full bg-[#80d69b]" />
                Encrypted interface preview
              </div>
            </div>
          </aside>

          <section className="eth-globe-panel">
            <div className="eth-globe-heading">
              <div>
                <div className="text-[9px] uppercase tracking-[0.2em] text-white/35">Global locations</div>
                <div className="mt-1 text-[15px] font-medium tracking-tight text-white/90">Connect beyond borders.</div>
              </div>
              <div className="text-right">
                <div className="font-mono text-[9px] text-white/35">WORLD MAP</div>
                <div className="mt-1 font-mono text-[9px] text-[#8bd9a2]/70">LIVE PREVIEW</div>
              </div>
            </div>

            <div className="eth-globe-stage">
              <div className="eth-globe-orbit eth-globe-orbit-a" />
              <div className="eth-globe-orbit eth-globe-orbit-b" />

              <svg className="eth-earth-svg" viewBox="0 0 640 520" role="img" aria-label="Illustrated Earth with selectable network destinations">
                <defs>
                  <radialGradient id="eth-ocean" cx="34%" cy="28%" r="75%">
                    <stop offset="0%" stopColor="#6caacb" />
                    <stop offset="43%" stopColor="#286b91" />
                    <stop offset="78%" stopColor="#123b5b" />
                    <stop offset="100%" stopColor="#071a2b" />
                  </radialGradient>
                  <radialGradient id="eth-atmosphere" cx="32%" cy="25%" r="75%">
                    <stop offset="0%" stopColor="#c4e9ff" stopOpacity=".24" />
                    <stop offset="48%" stopColor="#68b9ed" stopOpacity=".10" />
                    <stop offset="100%" stopColor="#55c984" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="eth-land" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#c5b681" />
                    <stop offset="45%" stopColor="#78965e" />
                    <stop offset="100%" stopColor="#385d48" />
                  </linearGradient>
                  <clipPath id="eth-earth-clip"><circle cx="320" cy="250" r="190" /></clipPath>
                  <filter id="eth-earth-glow" x="-40%" y="-40%" width="180%" height="180%">
                    <feGaussianBlur stdDeviation="12" />
                  </filter>
                </defs>

                <g className="eth-earth-spin">
                  <g className="eth-earth-turn" style={{ transform: `rotate(${rotation}deg)` }}>
                    <circle cx="320" cy="250" r="202" fill="#55aee8" opacity=".16" filter="url(#eth-earth-glow)" />
                    <circle cx="320" cy="250" r="194" fill="none" stroke="#91c9ed" strokeOpacity=".34" />
                    <g clipPath="url(#eth-earth-clip)">
                      <circle cx="320" cy="250" r="190" fill="url(#eth-ocean)" />
                      <circle cx="320" cy="250" r="190" fill="url(#eth-atmosphere)" />
                      <g fill="none" stroke="#b9dcf4" strokeOpacity=".17" strokeWidth="1">
                        <ellipse cx="320" cy="250" rx="182" ry="55" />
                        <ellipse cx="320" cy="250" rx="187" ry="112" />
                        <ellipse cx="320" cy="250" rx="187" ry="155" />
                        <ellipse cx="320" cy="250" rx="70" ry="188" />
                        <ellipse cx="320" cy="250" rx="132" ry="188" />
                        <path d="M130 250H510M320 60V440" />
                      </g>
                      <g fill="url(#eth-land)" stroke="#d7d2ae" strokeOpacity=".28" strokeWidth="1.2">
                        <path d="M158 132 L174 111 202 103 220 111 231 125 253 126 264 143 250 158 245 174 224 179 215 198 198 204 186 224 169 215 160 195 146 183 137 160 145 146Z" />
                        <path d="M220 211 L237 218 248 237 245 258 257 274 250 298 239 321 232 348 217 371 206 354 210 328 199 306 202 280 191 259 197 236Z" />
                        <path d="M286 139 L300 126 320 127 329 137 321 151 305 154 294 148Z" />
                        <path d="M315 159 L335 150 359 156 369 172 361 190 369 209 359 234 350 260 339 286 327 310 313 294 307 268 299 246 305 224 295 204 300 184Z" />
                        <path d="M337 126 L357 112 385 109 404 118 424 113 446 126 468 132 484 151 471 165 450 160 439 176 417 178 404 194 382 190 370 174 351 168Z" />
                        <path d="M421 211 L442 203 461 210 473 227 465 245 449 253 432 242 419 228Z" />
                        <path d="M462 316 L481 307 499 317 508 334 496 352 479 358 464 345 454 329Z" />
                        <path d="M180 111 L190 92 207 87 218 99 207 112Z" />
                        <path d="M265 131 L274 119 286 123 284 137Z" />
                        <path d="M378 296 L390 287 401 296 396 308 384 311Z" />
                      </g>
                      <g fill="#eaf6ff" opacity=".13">
                        <path d="M145 177 C180 151 208 157 233 169 C254 179 266 174 284 184 C262 194 244 193 224 187 C196 179 177 190 145 177Z" />
                        <path d="M295 113 C326 101 353 111 372 122 C397 136 416 132 438 143 C414 151 390 148 370 140 C345 130 322 132 295 113Z" />
                        <path d="M352 278 C379 264 408 272 428 283 C447 294 466 291 486 304 C462 310 441 307 422 298 C397 286 376 294 352 278Z" />
                        <path d="M190 322 C214 310 235 317 254 327 C271 337 284 335 301 345 C278 351 260 346 244 339 C224 330 208 336 190 322Z" />
                      </g>
                      <path d="M320 60 A190 190 0 0 1 320 440" fill="none" stroke="#020907" strokeOpacity=".36" strokeWidth="36" />
                      <circle cx="320" cy="250" r="189" fill="none" stroke="#b5dcf5" strokeOpacity=".18" />
                      <path d={route} fill="none" stroke={statusColor(selected.status)} strokeWidth="2" strokeDasharray="5 7" className="eth-route-line" />
                      <path d={route} fill="none" stroke={statusColor(selected.status)} strokeOpacity=".18" strokeWidth="9" filter="url(#eth-earth-glow)" />
                    </g>
                    <circle cx="320" cy="250" r="190" fill="none" stroke="#9bcff0" strokeOpacity=".48" strokeWidth="1.2" />
                    <circle cx="320" cy="250" r="3" fill="#e1f3ff" />
                    {locations.map((location) => (
                      <g
                        key={location.id}
                        className="eth-map-marker"
                        role="button"
                        tabIndex={0}
                        aria-label={`Select ${location.name}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          chooseLocation(location)
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            event.stopPropagation()
                            chooseLocation(location)
                          }
                        }}
                      >
                        <circle cx={location.x} cy={location.y} r={selected.id === location.id ? 14 : 9} fill={statusColor(location.status)} opacity={selected.id === location.id ? '.22' : '.12'} />
                        <circle cx={location.x} cy={location.y} r={selected.id === location.id ? 5 : 3.5} fill={statusColor(location.status)} />
                        <circle cx={location.x} cy={location.y} r="11" fill="transparent" />
                      </g>
                    ))}
                  </g>
                </g>
                <circle cx="320" cy="250" r="190" fill="none" stroke="#9bcff0" strokeOpacity=".3" />
              </svg>

              <div className="eth-globe-caption">
                <span className="size-1.5 rounded-full" style={{ backgroundColor: statusColor(selected.status) }} />
                <span>{connection === 'connecting' ? `Connecting to ${selected.name}` : `Selected · ${selected.name}, ${selected.region}`}</span>
              </div>
            </div>

            <div className="eth-globe-footer">
              <span>LATENCY <strong>— ms</strong></span>
              <span>PROTOCOL <strong>ETH PREVIEW</strong></span>
              <span>ROUTE <strong>{selected.code} / {selected.id.toUpperCase()}</strong></span>
            </div>
          </section>
        </div>

        <div className="eth-window-statusbar">
          <span><span className="size-1.5 rounded-full bg-[#7fd69a]" /> All systems ready</span>
          <span>Interactive network concept · Not a VPN connection</span>
        </div>
      </main>

      <div className="eth-intro-bottom">
        <div className="flex flex-col items-center gap-2">
          <Wordmark className="text-[15px] text-white/80" />
          <span className="text-[9px] uppercase tracking-[0.22em] text-white/30">{settings?.subtitle || 'PRIVATE NETWORK · EST. ETHEREUMS.ME'}</span>
        </div>
        <button type="button" onClick={onEnter} className="eth-enter-button">
          {settings?.skipLabel || 'Enter ETH'} <ArrowRight className="size-3.5" />
        </button>
      </div>
    </div>
  )
}
