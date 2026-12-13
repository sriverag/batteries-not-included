import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import * as Sentry from '@sentry/react'
import { coffeeOrder, demoOrders as orders, frotherOrder, railwayOrders, type ReceiptSnapshot } from '../shared/affinity.ts'
import { safeResearchItem } from '../shared/research.ts'

// Keep the original sample scenarios separate from receipt-based research.
// Only item names cross the mailbox boundary, never the surrounding email.
const label = 'bni-demo'
const subject = (order: typeof orders[number]) => '[Demo receipt] ' + order.shop + ' · ' + order.id
const line = (order: typeof orders[number]) => order.id + ' | ' + order.item + ' | ' + order.price

export function mailConfig() {
  const key = process.env.AGENTMAIL_API_KEY?.trim()
  if (!key || !/^[!-~]+$/.test(key)) return
  const local = new URL('../.agentmail-inbox', import.meta.url)
  const inbox = (process.env.AGENTMAIL_INBOX ?? (existsSync(local) ? readFileSync(local, 'utf8') : '')).trim().toLowerCase()
  if (/^[a-z0-9][a-z0-9._+-]{0,63}@agentmail\.to$/.test(inbox)) return { inbox, key }
}
type MailConfig = NonNullable<ReturnType<typeof mailConfig>>

type Example = { subject: string; text: string; labels: string[] }
function receipt(order: typeof orders[number]): Example {
  const note = order.id === coffeeOrder.id ? 'Hi Maya, thanks for buying a coffee maker for your kitchen!\nQuantity 1' :
    'Christmas gift receipt · Quantity 1'
  return {
    subject: subject(order), labels: [label],
    text: [line(order), '', order.shop, note, 'Mock total ' + order.price,
      '', 'Batteries Not Included demo. Fictional order only. No charge or delivery.'].join('\n'),
  }
}

async function messages(config: MailConfig, send?: Example) {
  return Sentry.startSpan({ op: 'http.client', name: send ? 'Send demo receipt' : 'Check AgentMail receipts' }, async () => {
    const base = 'https://api.agentmail.to/v0/inboxes/' + encodeURIComponent(config.inbox) + '/messages'
    const response = await fetch(base + (send ? '/send' : '?labels=' + label + '&limit=50'), {
      method: send ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { Authorization: 'Bearer ' + config.key, 'Content-Type': 'application/json' },
      body: send ? JSON.stringify({ ...send, to: [config.inbox] }) : undefined,
    })
    if (!response.ok) throw new Error('AgentMail returned HTTP ' + response.status)
    return response.json()
  })
}

type Message = { inbox_id?: string; labels?: string[]; subject?: string; preview?: string; from?: string; to?: string[] }

const excluded = /\b(bills?|invoice|statement|subscription|renewal|refund|cancel(?:ed|led|lation)|return)\b/i

function receiptItems(messages: Message[]) {
  const names = new Map<string, string>()
  const add = (value: string) => {
    const name = value.trim().replace(/ +/g, ' ')
    const key = name.toLowerCase()
    if (safeResearchItem(name) && !excluded.test(name.normalize('NFKC')) && !names.has(key)) names.set(key, name)
  }
  for (const { subject, preview, labels } of messages) {
    if (labels?.includes('bni-daily') || typeof subject !== 'string' || typeof preview !== 'string' ||
      !/\b(receipt|order confirmation)\b/i.test(subject) || excluded.test(subject.normalize('NFKC'))) continue
    // Match a demo receipt's order number in both fields without relying on the catalog.
    const order = subject.match(/^\[Demo receipt\] .+ · ([A-Z0-9-]{2,40})$/)
    if (order) {
      const row = preview.match(/^([A-Z0-9-]+) \| ([^|\r\n]{2,90}) \| \$\d+\.\d{2}(?=\s|$)/)
      if (row?.[1] === order[1]) add(row[2])
      continue
    }
    // Ordinary, explicitly labelled receipts must include distinct product lines.
    // Ignore the rest of the preview, including billing and shipping details.
    for (const line of preview.split(/\r?\n/, 20)) {
      const value = line.match(/^(?:Item|Product):[ \t]*(.{2,90})$/i)?.[1]
      if (value) add(value)
    }
  }
  return [...names.values()]
}

async function read(config: MailConfig, includeSent = false) {
  const result = await messages(config)
  if (!Array.isArray(result.messages) || result.next_page_token) throw new Error('Incomplete demo receipt list')
  const matching = (result.messages as Message[]).filter(m => m?.inbox_id === config.inbox &&
    Array.isArray(m.labels) && m.labels.includes(label) && m.labels.includes('sent') &&
    (includeSent || m.labels.includes('received')) && !m.labels.some(l => ['trash','spam','blocked'].includes(l)) &&
    (m.from === config.inbox || (typeof m.from === 'string' && m.from.endsWith('<' + config.inbox + '>'))) &&
    Array.isArray(m.to) && m.to.length === 1 && m.to[0] === config.inbox)
  // The daily batch includes both purchases and non-shopping examples.
  const matches = (m: Message, order: typeof orders[number]) =>
    m.subject === subject(order) && typeof m.preview === 'string' && m.preview.startsWith(line(order)) &&
    /^(?:\s|$)/.test(m.preview.slice(line(order).length))
  const purchased = (order: typeof orders[number]) => matching.some(m => !m.labels?.includes('bni-daily') && matches(m, order))
  const daily = matching.filter(m => m.labels?.includes('bni-daily'))
  return {
    rows: orders.filter(purchased),
    researchItems: receiptItems(matching),
    coffeeItems: [coffeeOrder, frotherOrder].filter(purchased).map(order => order.item),
    railwayItems: railwayOrders.filter(order => matching.some(m => matches(m, order))).map(order => order.item),
    ignoredDaily: daily.filter(m => !railwayOrders.some(order => matches(m, order))).length,
    subjects: new Set(matching.map(m => m.subject)),
    total: result.messages.length,
  }
}

// CLI only. Never send on startup, inbox refresh, or from a web request.
export async function seedItem(config: MailConfig, item: string) {
  if (!safeResearchItem(item) || excluded.test(item.normalize('NFKC')) || item.startsWith('--')) {
    throw new Error('Invalid product name')
  }
  const title = '[Demo receipt] ' + item
  const { subjects, total, researchItems } = await read(config, true)
  if (subjects.has(title) || researchItems.some(name => name.toLowerCase() === item.toLowerCase())) return 0
  if (total >= 50) throw new Error('Insufficient space in demo receipt list')
  // Keep the preview unambiguous even if a mail client collapses newlines.
  const response = await messages(config, { subject: title, labels: [label], text: 'Product: ' + item })
  if (!response.message_id) throw new Error('Missing delivery confirmation')
  return 1
}

export async function seedCoffee(config: MailConfig) {
  const { subjects, total } = await read(config, true)
  // An outgoing receipt may still be waiting for its preview or delivery.
  if (subjects.has(subject(coffeeOrder))) return 0
  if (total >= 50) throw new Error('Insufficient space in demo receipt list')
  const response = await messages(config, receipt(coffeeOrder))
  if (!response.message_id) throw new Error('Missing delivery confirmation')
  return 1
}

export async function seedReceipts(config: MailConfig, includeHelmet = false) {
  const { rows: existing } = await read(config, true)
  let sent = 0
  for (const order of orders) {
    if (order.item === 'Bicycle helmet' && !includeHelmet) continue
    if (existing.includes(order)) continue
    const response = await messages(config, receipt(order))
    if (!response.message_id) throw new Error('Missing delivery confirmation')
    sent++
  }
  return sent
}

// Opt-in CLI batch. All examples go to the same dedicated demo inbox.
const dailyExamples = [
  ['Snowcap Mobile · December phone bill', 'Monthly plan $32.00. Taxes and fees $2.50. Total $34.50.'],
  ['Pine Valley Power · Electricity bill for November', '340 kWh at $0.15 plus an $8 service fee. Total $59.00.'],
  ['Spruce Street Library · Two books due next week', 'The Mitten on the Moon and A Pinecone for Winter are due December 18.'],
  ['Holly Lane Grocer · Your market receipt', 'Clementines, cinnamon sticks and baking chocolate. Total $11.50.'],
  ['Winter Post · Parcel ready for pickup', 'Your parcel is at the neighborhood counter through December 16.'],
  ['Grok Bot subscription · December summary', 'Monthly workspace plan. Illustrative total $20.00. Fictional pricing.'],
].map(([name, body], i) => ({
  subject: '[Demo] ' + name,
  text: 'DAILY-' + (201 + i) + ' | ' + name + '\n\n' + body + '\n\nFictional example. No payment or action required.',
}))
const dailyBatch = [...railwayOrders.map(receipt), ...dailyExamples]

export async function seedDaily(config: MailConfig) {
  const { subjects, total } = await read(config, true)
  const missing = dailyBatch.filter(example => !subjects.has(example.subject))
  if (total + missing.length > 50) throw new Error('Insufficient space in demo receipt list')
  for (const example of missing) {
    const result = await messages(config, { ...example, labels: [label, 'bni-daily'] })
    if (!result.message_id) throw new Error('Missing delivery confirmation')
  }
  return missing.length
}

export async function dailyDelivered(config: MailConfig) {
  const { subjects, railwayItems } = await read(config)
  return railwayItems.length === railwayOrders.length && dailyBatch.every(example => subjects.has(example.subject))
}

export function createMailbox(config = mailConfig()) {
  let current: ReceiptSnapshot | undefined
  let pending: Promise<ReceiptSnapshot> | undefined

  async function refresh(force = false) {
    if (!config) throw new Error('AgentMail unavailable')
    if (!force && current && Date.now() - current.checkedAt < 5_000) return current
    if (!pending) {
      pending = read(config).then(({ rows, coffeeItems, researchItems: purchases, railwayItems, ignoredDaily }) => {
        const items = rows.map(row => row.item)
        const researchItems = purchases.slice(0, 12)
        // Everyday messages do not invalidate a purchase snapshot.
        const snapshotId = current && current.items.join() === items.join() &&
          (current.coffeeItems ?? []).join() === coffeeItems.join() &&
          JSON.stringify(current.researchItems ?? []) === JSON.stringify(researchItems) ? current.snapshotId : randomUUID()
        current = { snapshotId, checkedAt: Date.now(), items,
          ...(coffeeItems.length ? { coffeeItems } : {}),
          ...(researchItems.length ? { researchItems } : {}),
          ...(railwayItems.length ? { railwayItems } : {}),
          ...(ignoredDaily ? { ignoredDaily } : {}),
        }
        return current
      }).finally(() => { pending = undefined })
    }
    return pending
  }
  function snapshot(snapshotId: string) {
    if (!current || current.snapshotId !== snapshotId || Date.now() - current.checkedAt >= 120_000) return
    return current
  }
  function history(snapshotId: string) {
    return snapshot(snapshotId)?.items
  }
  function researchItems(snapshotId: string) {
    return snapshot(snapshotId)?.researchItems
  }
  return { configured: Boolean(config), refresh, history, researchItems }
}
