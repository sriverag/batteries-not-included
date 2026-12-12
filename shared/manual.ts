// The server passes this single field to Gizmo as data. It never requests a
// user-supplied URL itself. Discard tracking, fragments and private query data.
export function cleanProduct(input: unknown): string | undefined {
  if (typeof input !== 'string') return
  const value = input.trim()
  if (!value || value.length > 2048 || /[\p{Cc}\p{Cf}\\]/u.test(value)) return
  if (/^https:\/\//i.test(value)) {
    const url = URL.parse(value)
    if (!url || url.username || url.password || url.port || /\s/.test(value) ||
      !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname) ||
      /\.(localhost|local|internal|test|invalid|arpa|onion|lan|home|corp)$/i.test(url.hostname)) return
    url.search = ''
    url.hash = ''
    if (url.pathname === '/' || url.href.length > 650) return
    return url.href
  }
  const description = value.replace(/\s+/g, ' ')
  if (description.length < 3 || description.length > 220 || !/\p{L}/u.test(description)
    || /:\/\/|^\w+:|@|www\.|^\/|[<>{}|]|\b(?:bearer|password|api[_ -]?key)\b/i.test(description)) return
  return description
}
