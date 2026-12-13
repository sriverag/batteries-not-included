import { products } from './products.ts'
import { cleanProduct } from './manual.ts'

export function parseReply(text: string, expected?: string) {
  const lines = text.split(/\r?\n/).map(line =>
    line.trim().replace(/^[-•*]\s+/, '').replace(/\*\*|`/g, '').trim()
  ).filter(Boolean)
  const match = lines[0]?.match(/^([a-f0-9]{8})\s*\|\s*(.+)$/i)
  if (expected && match?.[1].toLowerCase() !== expected.slice(0, 8).toLowerCase()) {
    return { error: 'The reply didn’t match reference ' + expected.slice(0, 8) + '.' }
  }
  const items = new Set<string>()
  const notes: string[] = []
  const sources: { url: URL; detail: string }[] = []
  let noExtras = false
  for (const line of lines.slice(1)) {
    const [tag, value, ...detail] = line.split('|').map(field => field.trim())
    if (tag.toUpperCase() === 'BUY' && value) {
      if (/^none[.!]?$/i.test(value)) noExtras = true
      else items.add(value)
    } else if (tag.toUpperCase() === 'SOURCE' && value) {
      const href = value.replace(/^<|>$/g, '').replace(/^\[[^\]]+\]\((https:\/\/.+)\)$/, '$1')
      const clean = cleanProduct(href)
      if (clean?.startsWith('https://')) sources.push({ url: new URL(clean), detail: detail.join(' · ') })
    } else if (tag.toUpperCase() === 'CHECK' && value) notes.push([value, ...detail].join(' · '))
  }
  if (!match || (!items.size && !noExtras && !notes.length)) {
    return { error: 'Gizmo’s reply is incomplete.' }
  }
  // This specific US listing recommends one chemistry. An unverified
  // alternative in the same BUY line must never become a shopping suggestion.
  if (/lillabo/i.test(match[2]) && sources.some(source => source.url.href === products.lillabo.url)
    && [...items].some(item => /\bAAA\b/i.test(item) && /alkaline|1[.,]5\s*V/i.test(item))) {
    items.clear()
    items.add('2 AAA batteries · LADDA rechargeable HR03, 1.2 V')
    notes.push('IKEA recommends two rechargeable AAA batteries. Other types were not verified.')
  }
  return { name: match[2], reference: match[1].toLowerCase(), items: [...items], notes, sources, noExtras }
}
