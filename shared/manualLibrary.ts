import * as Sentry from '@sentry/react'
import { parseReply } from './manualReply.ts'
import { assemblyEvidence, validateGuide, type AssemblyGuide } from './assembly.ts'
import { cleanProduct } from './manual.ts'
export { parseReply }

export type SavedManual = { product: string; reference: string; savedAt: string; reply: string; guide?: AssemblyGuide }
const libraryKey = 'batteries.gizmo.manuals.v1'
const limit = 20

// Keep just the fields from a sourced, matching answer, never the full message,
// share parameters, or the full webhook request.
function entry(product: string, reply: string, reference: string, savedAt: string, guide?: unknown): SavedManual | undefined {
  const key = cleanProduct(product)
  if (!key || typeof reference !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})?$/i.test(reference)
    || typeof reply !== 'string' || reply.length > 10000 || !Number.isFinite(Date.parse(savedAt))) return
  const result = parseReply(reply, reference)
  if (!result.name || !result.sources.length) return
  if (result.noExtras ? result.items.length > 0 : result.items.length === 0) return
  const evidence = assemblyEvidence(reply, reference)
  const answer = [
    result.reference + ' | ' + result.name,
    ...(result.noExtras ? ['BUY | None'] : result.items.map(item => 'BUY | ' + item)),
    ...result.notes.map(note => 'CHECK | ' + note),
    ...result.sources.map(({ url, detail }) => 'SOURCE | ' + url.href + ' | ' + detail),
    ...evidence?.steps.map(({ source, location, detail }) =>
      ['ASSEMBLY', result.sources.findIndex(s => s.url.href === source) + 1, location, detail].join(' | ')) ?? [],
  ].join('\n')
  if (/\b(?:bearer|password|api[_ -]?key|access[_ -]?token|webhook|authorization)\b|[\w.-]+@[\w.-]+\.|https?:\/\/\S+\?\S*=/i.test(key + ' ' + answer)) return
  return { product: key, reference: result.reference, savedAt, reply: answer,
    guide: evidence && guide ? validateGuide(guide, evidence) : undefined }
}

export function listManuals(): SavedManual[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(libraryKey) || '[]')
    if (!Array.isArray(data)) return []
    return data.slice(0, limit).flatMap(row => row && typeof row.savedAt === 'string' ?
      entry(row.product, row.reply, row.reference, row.savedAt, row.guide) ?? [] : [])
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

// A late reply must never revive a forgotten manual or overwrite a newer search.
export function saveGuide(product: string, reference: string, guide: AssemblyGuide) {
  const manuals = listManuals()
  const manual = manuals.find(row => row.product === cleanProduct(product) && row.reference === reference.slice(0, 8))
  if (!manual) return false
  const evidence = assemblyEvidence(manual.reply, reference)
  const checked = evidence && validateGuide(guide, evidence)
  if (!checked) return false
  manual.guide = checked
  return write(manuals)
}

export function forgetManual(product: string) {
  const key = cleanProduct(product)
  return !!key && write(listManuals().filter(item => item.product !== key))
}
