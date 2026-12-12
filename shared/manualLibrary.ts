import * as Sentry from '@sentry/react'
import { products } from './products.ts'
import { cleanProduct } from './manual.ts'

export type SavedManual = { product: string; reference: string; savedAt: string; reply: string }
const libraryKey = 'batteries.gizmo.manuals.v1'
const limit = 20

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

// Keep just the fields from a sourced, matching answer, never the full message,
// share parameters, or the full webhook request.
function entry(product: string, reply: string, reference: string, savedAt: string): SavedManual | undefined {
  const key = cleanProduct(product)
  if (!key || typeof reference !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})?$/i.test(reference)
    || typeof reply !== 'string' || reply.length > 10000 || !Number.isFinite(Date.parse(savedAt))) return
  const result = parseReply(reply, reference)
  if (!result.name || !result.sources.length) return
  if (result.noExtras ? result.items.length > 0 : result.items.length === 0) return
  const answer = [
    result.reference + ' | ' + result.name,
    ...(result.noExtras ? ['BUY | None'] : result.items.map(item => 'BUY | ' + item)),
    ...result.notes.map(note => 'CHECK | ' + note),
    ...result.sources.map(({ url, detail }) => 'SOURCE | ' + url.href + ' | ' + detail),
  ].join('\n')
  if (/\b(?:bearer|password|api[_ -]?key|access[_ -]?token|webhook|authorization)\b|[\w.-]+@[\w.-]+\.|https?:\/\/\S+\?\S*=/i.test(key + ' ' + answer)) return
  return { product: key, reference: result.reference, savedAt, reply: answer }
}

export function listManuals(): SavedManual[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(libraryKey) || '[]')
    if (!Array.isArray(data)) return []
    return data.slice(0, limit).flatMap(row => row && typeof row.savedAt === 'string' ?
      entry(row.product, row.reply, row.reference, row.savedAt) ?? [] : [])
  } catch {
    // Browsers can block storage. A live lookup and a one-off list still work.
    Sentry.captureException(new Error('Cannot read the local manual library'))
    return []
  }
}

export function findManual(product: string) {
  const key = cleanProduct(product)
  return key ? listManuals().find(manual => manual.product === key) : undefined
}

function write(entries: SavedManual[]) {
  try {
    if (entries.length) localStorage.setItem(libraryKey, JSON.stringify(entries.slice(0, limit)))
    else localStorage.removeItem(libraryKey)
    return true
  } catch {
    Sentry.captureException(new Error('Cannot update the local manual library'))
    return false
  }
}

export function saveManual(product: string, reply: string, reference: string) {
  const manual = entry(product, reply, reference, new Date().toISOString())
  if (!manual) return false
  return write([manual, ...listManuals().filter(item => item.product !== manual.product)])
}

export function forgetManual(product: string) {
  const key = cleanProduct(product)
  return !!key && write(listManuals().filter(item => item.product !== key))
}
