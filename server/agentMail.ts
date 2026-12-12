import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import * as Sentry from '@sentry/react'
import { demoOrders as orders } from '../shared/affinity.ts'

// Only these fictional orders can enter the recommendation flow. No mail text,
// addresses or message IDs cross the boundary into the browser or a Bot.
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

async function messages(config: MailConfig, send?: typeof orders[number]) {
  return Sentry.startSpan({ op: 'http.client', name: send ? 'Send demo receipt' : 'Check AgentMail receipts' }, async () => {
    const base = 'https://api.agentmail.to/v0/inboxes/' + encodeURIComponent(config.inbox) + '/messages'
    const response = await fetch(base + (send ? '/send' : '?labels=' + label + '&limit=50'), {
      method: send ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { Authorization: 'Bearer ' + config.key, 'Content-Type': 'application/json' },
      body: send ? JSON.stringify({
        to: [config.inbox], labels: [label], subject: subject(send),
        text: [line(send), '', send.shop, 'Christmas gift receipt · Quantity 1', 'Mock total ' + send.price,
          '', 'Batteries Not Included demo. Fictional order only. No charge or delivery.'].join('\n'),
      }) : undefined,
    })
    if (!response.ok) throw new Error('AgentMail returned HTTP ' + response.status)
    return response.json()
  })
}

type Message = { inbox_id?: string; labels?: string[]; subject?: string; preview?: string; from?: string; to?: string[] }

async function read(config: MailConfig, includeSent = false) {
  const result = await messages(config)
  if (!Array.isArray(result.messages) || result.next_page_token) throw new Error('Incomplete demo receipt list')
  const matching = (result.messages as Message[]).filter(m => m?.inbox_id === config.inbox &&
    Array.isArray(m.labels) && m.labels.includes(label) && m.labels.includes('sent') &&
    (includeSent || m.labels.includes('received')) && !m.labels.some(l => ['trash','spam','blocked'].includes(l)) &&
    (m.from === config.inbox || m.from?.endsWith('<' + config.inbox + '>')) &&
    Array.isArray(m.to) && m.to.length === 1 && m.to[0] === config.inbox)
  return orders.filter(order => matching.some(m => m.subject === subject(order) && m.preview?.startsWith(line(order))))
}

// CLI only. Never send on startup, inbox refresh, or from a web request.
export async function seedReceipts(config: MailConfig, includeHelmet = false) {
  const existing = await read(config, true)
  let sent = 0
  for (const order of orders) {
    if (order.item === 'Bicycle helmet' && !includeHelmet) continue
    if (existing.includes(order)) continue
    const response = await messages(config, order)
    if (!response.message_id) throw new Error('Missing delivery confirmation')
    sent++
  }
  return sent
}

export function createMailbox(config = mailConfig()) {
  type Snapshot = { snapshotId: string; checkedAt: number; items: string[] }
  let current: Snapshot | undefined
  let pending: Promise<Snapshot> | undefined

  async function refresh(force = false) {
    if (!config) throw new Error('AgentMail unavailable')
    if (!force && current && Date.now() - current.checkedAt < 5_000) return current
    if (!pending) {
      pending = read(config).then(rows => {
        const items = rows.map(row => row.item)
        const snapshotId = current && current.items.join() === items.join() ? current.snapshotId : randomUUID()
        current = { snapshotId, checkedAt: Date.now(), items }
        return current
      }).finally(() => { pending = undefined })
    }
    return pending
  }
  function history(snapshotId: string) {
    if (!current || current.snapshotId !== snapshotId || Date.now() - current.checkedAt >= 120_000) return
    return current.items
  }
  return { configured: Boolean(config), refresh, history }
}
