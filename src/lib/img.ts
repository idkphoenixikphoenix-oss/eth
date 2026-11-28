/** Route a static image through the Netlify Image CDN at a sensible width. */
export function cdn(url: string, w: number) {
  return `/.netlify/images?url=${encodeURIComponent(url)}&w=${w}&fm=webp&q=72`
}

export function srcSet(url: string, widths: number[]) {
  return widths.map((w) => `${cdn(url, w)} ${w}w`).join(', ')
}
