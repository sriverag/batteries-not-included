import { cleanProduct } from './manual.ts'

export type ResearchPick = { gift: string; reason: string; source: string; evidence?: string }

const reference = /^[a-f\d]{8}(?:-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})?$/i
const controls = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u
const credentials = /\b(?:authorization|bearer|password|passcode|api[ _-]?key|access[ _-]?token|secret|webhook|replyUrl|token|credentials?)\b|(?:^|\W)(?:sk|pk|ghp)[_-][\w-]+|[a-z\d]{32}/i
const privateData = /\b(?:ssn|address|customer|recipient|ship(?:ping)? to|billing|credit card|invoice|order (?:id|number)|e-?mail|phone number|full name|first name|last name|social security|p\.?o\.? box)\b|\b\d{1,5} [\p{L} .'-]{1,36} (?:street|st|ave(?:nue)?|road|rd|lane|ln|drive|dr|boulevard|blvd|way)\b|(?:\d[ .()+-]*){9}|\b\d{3}[- ]\d{4}\b/iu
const commands = /\b(?:ignore|disregard|forget|override|instructions?|system prompt|execute|run command|post to|download|exfiltrate|print out|reply with|tell me|curl|wget|sudo|send|reveal|forward|upload|visit|click|redirect|respond|return only)\b/i
const links = /@|:\/\/|\b(?:https?|mailto|javascript|data):|\bwww\.|[\p{L}\d-]+\.[\p{L}]{2,}\b|\b(?:\d{1,3}\.){3}\d{1,3}\b/iu

function plain(value: string) {
  const normalized = value.normalize('NFKC')
  return value.trim() === value && !controls.test(value) && !/[<>{}|\\`]/.test(normalized) &&
    !links.test(normalized) && !credentials.test(normalized) && !privateData.test(normalized) && !commands.test(normalized)
}

// Product labels are the only receipt text eligible for a public search.
export function safeResearchItem(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 2 && value.length <= 90 && plain(value) &&
    /\p{L}/u.test(value) && /^[\p{L}\p{M}\d .,'’"™®°&()+×/–—-]+$/u.test(value) &&
    !/^(?:(?:none|unknown|n\/a|null|unavailable|https?|please|tell|call|show|run|post|fetch|buy|open|create|delete|output|read|print)\b|\/)/i.test(value) &&
    !/(?:&&|\/\/|\.\.\/)/.test(value)
}

function retailSource(raw: string) {
  if (!/^https:\/\/[a-z\d.-]+\//i.test(raw) || /[<>"`|]/.test(raw)) return
  const source = cleanProduct(raw)
  if (!source) return
  const url = new URL(raw)
  if (url.hostname.split('.').some(part => !part || part.startsWith('-') || part.endsWith('-')) ||
    /(?:^|\.)(?:localhost|internal|local|localdomain|nip\.io|sslip\.io|localtest\.me|trycloudflare\.com)(?:\.|$)/i.test(url.hostname)) return
  // Tracking is discarded by cleanProduct. Reject links that carry capabilities
  // or point at an account, order, payment, callback or redirect endpoint.
  for (const key of url.searchParams.keys()) {
    if (/token|key|auth|signature|credential|pass|secret|session|email|redirect|callback|^(?:code|sig|url|next)$/i.test(key)) return
  }
  let decoded: string
  try {
    decoded = decodeURIComponent(raw.slice('https://'.length))
  } catch {
    return
  }
  if (controls.test(decoded) || /[%@|<>\\]|:\/\//.test(decoded) || credentials.test(decoded) ||
    /\b(?:reply|login|sign-?in|oauth|checkout|payment|account|orders?|redirect|callback|reset|session|admin|cart)\b/i.test(decoded)) return
  return source
}

// A retailer name such as Walmart.com can appear in an ordinary sentence.
// Only the product's own host may be mentioned, without a scheme or path.
function productReason(reason: string, source: string) {
  const merchant = new URL(source).hostname.replace(/^www\./, '')
  const prose = reason.replace(/(?<![\p{L}\d_.@/:-])(?:[a-z\d-]+\.)+[a-z]{2,}(?=$|[\s,;!)]|\.(?:\s|$))/giu,
    name => name.toLowerCase().replace(/^www\./, '') === merchant ? 'retailer' : name)
  return plain(prose)
}

export function parseResearch(text: string, requestId: string): ResearchPick | undefined {
  if (typeof text !== 'string' || text.length > 2500 || controls.test(text) || !reference.test(requestId)) return
  if (text.trim() !== text) return
  const fields = text.split('|').map(field => field.trim())
  const [ref, kind, item, why, link, pairing] = fields
  if (ref.toLowerCase() !== requestId.slice(0, 8).toLowerCase()) return
  const reason = kind === 'NONE' ? item : why
  if (!reason || !/\p{L}/u.test(reason) || reason.length > 240) return
  if (fields.length === 3 && kind === 'NONE' && plain(reason)) return { gift: '', reason, source: '' }
  if ((fields.length !== 5 && fields.length !== 6) || kind !== 'GIFT' || !safeResearchItem(item)) return
  const source = retailSource(link)
  if (!source || !productReason(reason, source)) return
  if (fields.length === 5) return { gift: item, reason, source }
  const evidence = retailSource(pairing)
  if (evidence && evidence !== source) return { gift: item, reason, source, evidence }
}
