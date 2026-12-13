import { cleanProduct } from './manual.ts'
import { parseReply } from './manualReply.ts'

const actions = ['LAY', 'JOIN', 'INSERT', 'TURN', 'FASTEN', 'CHECK'] as const
const maxSteps = 12

export type AssemblyEvidence = {
  product: string
  steps: { location: string; source: string; detail: string }[]
}

export type AssemblyStep = {
  action: typeof actions[number]
  part: string
  target: string
  instruction: string
  location: string
  source?: string
}

export type AssemblyGuide = { product: string; steps: AssemblyStep[] }

// Keep the original location in the guide and saved manuals. Add the viewer
// fragment only when opening the cited PDF, never from a step or figure number.
export function manualStepHref(source: string, location: string) {
  if (!/\.pdf$/i.test(source)) return source
  const pages = [...location.matchAll(/\b(?:(pdf|printed)\s+)?(?:pages?\b|pp?\.)\s*#?\s*([1-9]\d{0,4})\b(?!\.\d)/gi)]
  // A printed page can differ from its position in a PDF with a cover.
  const page = pages.find(match => match[1]?.toLowerCase() === 'pdf')
    ?? pages.find(match => !match[1])
  return page ? source + '#page=' + page[2] : source
}

const reference = /^[a-f\d]{8}(?:-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})?$/i
const sensitive = /\b(?:bearer|password|api[_ -]?key|access[_ -]?token|webhook|authorization|replyUrl|secret)\b|@|\/reply\/|[a-f\d]{64}/i
const unavailable = /^(?:none|n\/a|unknown|unclear|unavailable|unverified|(?:some )?(?:adult )?assembly (?:is )?(?:needed|required)|see (?:the )?manual)[.!]?$/i
const contradicted = /\b(?:no assembly|fully assembled|pre-?assembled|(?:assembly|manual|instructions?) (?:is |are )?(?:not (?:required|needed|available|found|verified)|unknown|unavailable|unverified))\b/i

// Only plain fields cross the Bot boundary. The server never fetches a
// source, and Starry cannot supply links, markup or executable drawing code.
function plain(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max && value.trim() === value
    && !/[<>{}\\|\p{Cc}\p{Cf}]|:\/\/|www\.|(?:javascript|data):/iu.test(value)
    && !sensitive.test(value) && !unavailable.test(value)
}

function rows(text: string, expected: string) {
  if (text.length > 10_000 || !reference.test(expected) || sensitive.test(text)) return
  const lines = text.trim().split(/\r?\n/).filter(line => line.trim())
    .map(line => line.split('|').map(field => field.trim()))
  const header = lines.shift()
  if (header?.length !== 2 || header[0].toLowerCase() !== expected.slice(0, 8).toLowerCase()) return
  return { title: header[1], lines }
}

export function assemblyEvidence(text: string, expected: string): AssemblyEvidence | undefined {
  const reply = rows(text, expected)
  if (!reply || !plain(reply.title, 220) || contradicted.test(text)) return
  const manual = parseReply(text, expected)
  if (!manual.name || !manual.sources.length) return
  if (manual.noExtras ? manual.items.length > 0 : manual.items.length === 0) return

  // parseReply skips invalid links. Reject those replies outright to avoid
  // shifting an ASSEMBLY index onto a different document.
  const sources = reply.lines.filter(([tag]) => tag.toUpperCase() === 'SOURCE')
  if (sources.length !== manual.sources.length || sources.some((fields, index) =>
    fields.length !== 3 || cleanProduct(fields[1]) !== manual.sources[index].url.href || !plain(fields[2], 500))) return

  const steps: AssemblyEvidence['steps'] = []
  for (const fields of reply.lines) {
    const [tag, number, location, detail] = fields
    switch (tag.toUpperCase()) {
      case 'BUY':
      case 'CHECK':
        if (fields.length !== 2 || !number) return
        break
      case 'SOURCE':
        break
      case 'ASSEMBLY': {
        if (fields.length !== 4 || !/^[1-9]\d*$/.test(number) || steps.length >= maxSteps
          || !plain(location, 80) || !plain(detail, 240)) return
        const source = manual.sources[Number(number) - 1]?.url.href
        if (!source || steps.some(step => step.source === source && step.location === location && step.detail === detail)) return
        steps.push({ source, location, detail })
        break
      }
      default: return
    }
  }
  if (steps.length) return { product: reply.title, steps }
}

export function parseGuide(text: string, expected: string, evidence: AssemblyEvidence): AssemblyGuide | undefined {
  const reply = rows(text, expected)
  if (!reply || reply.title.toUpperCase() !== 'GUIDE' || reply.lines.length !== evidence.steps.length) return
  const steps = []
  for (const [index, fields] of reply.lines.entries()) {
    const [tag, number, verb, part, target, instruction] = fields
    if (fields.length !== 6 || tag.toUpperCase() !== 'STEP' || number !== String(index + 1)) return
    const { source, location } = evidence.steps[index]
    steps.push({ action: verb.toUpperCase(), part, target, instruction, source, location })
  }
  return validateGuide({ product: evidence.product, steps }, evidence)
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

// Treat both network and locally cached JSON as untrusted. Rebuild each
// step from an allowlist and bind it to its original evidence by position.
export function validateGuide(value: unknown, evidence: AssemblyEvidence): AssemblyGuide | undefined {
  if (!record(value) || value.product !== evidence.product || !plain(value.product, 220)
    || !Array.isArray(value.steps) || !value.steps.length || value.steps.length > maxSteps
    || value.steps.length !== evidence.steps.length) return
  const steps: AssemblyStep[] = []
  for (const [index, step] of value.steps.entries()) {
    if (!record(step)) return
    const action = actions.find(allowed => allowed === step.action)
    const { source, location } = evidence.steps[index]
    const { part, target, instruction } = step
    if (!action || step.location !== location || step.source !== source || !plain(location, 80)
      || !source.startsWith('https://') || cleanProduct(source) !== source || sensitive.test(source)
      || !plain(part, 36) || !plain(target, 36) || !plain(instruction, 200)) return
    steps.push({ action, part, target, instruction, source, location })
  }
  return { product: evidence.product, steps }
}
