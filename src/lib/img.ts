/** Serve static images directly from the application origin. */

export function cdn(url: string, width: number) {
  // Width is retained for call-site compatibility until image resizing is enabled.
  void width
  return url
}

export function srcSet(url: string, widths: number[]) {
  return [...new Set(widths)]
    .sort((a, b) => a - b)
    .map((w) => `${url} ${w}w`)
    .join(', ')
}
