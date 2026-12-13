import { randomBytes, randomUUID } from 'node:crypto'
import { parseResearch } from '../shared/research.ts'
import * as Sentry from '@sentry/react'
import express, { type ErrorRequestHandler } from 'express'

export const receiptLifetime = 15 * 60_000
const tunnelOrigin = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/?$/

type Ticket = {
  requestId: string
  kind: string
  path: string
  expires: number
  result?: string
  invalidResearch?: boolean
  onComplete?: (result: string) => void
}

function matches(ticket: Ticket, text: string) {
  if (text.slice(0, 8).toLowerCase() !== ticket.requestId.slice(0, 8)
    || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|\/reply\/[a-f\d]{64}/i.test(text)) return false
  const answer = text.slice(8)
  // Check the envelope here. The application also verifies the actual offers,
  // previous purchases, product and sources before applying them to a cart.
  switch (ticket.kind) {
    case 'research': return !!parseResearch(text, ticket.requestId)
    case 'holly': return /^\s*\|\s*(?:HELMET|NONE)\s*\|\s*\S/i.test(answer)
    case 'scout': return /^\s*\|\s*CART\s*\|\s*\S/i.test(answer)
    case 'manual': return /^\s*\|\s*\S/.test(answer) && /\n\s*(?:BUY|CHECK)\s*\|\s*\S/i.test(answer)
    case 'starry': return /^[ \t]*\|[ \t]*GUIDE[ \t]*(?:\r?\n|$)/i.test(answer)
    case 'batteries': return /^[^a-z\d]/i.test(answer) && /\S/.test(answer)
    default: return false
  }
}

// This app runs on its own loopback port. It has no access to the UI, the
// paid dispatch routes or even a GET endpoint for previously submitted text.
export function createReplies() {
  const app = express()
  const pending = new Map<string, Ticket>()
  const results = new Map<string, Ticket>()
  let origin: string | undefined
  app.disable('x-powered-by')

  function discard(ticket: Ticket) {
    pending.delete(ticket.path)
    if (results.get(ticket.requestId) === ticket) results.delete(ticket.requestId)
  }

  function ticketFor(requestId: string, kind: string) {
    const path = '/reply/' + randomBytes(32).toString('hex')
    const ticket: Ticket = { requestId, kind, path, expires: Date.now() + receiptLifetime }
    results.set(requestId, ticket)
    pending.set(path, ticket)
    return ticket
  }

  function open(requestId: string, kind: string, onComplete?: Ticket['onComplete']) {
    if (!origin) return
    const ticket = ticketFor(requestId, kind)
    ticket.onComplete = onComplete
    setTimeout(() => discard(ticket), receiptLifetime).unref()
    return origin + ticket.path
  }

  // A registered cloudflared process can still have an unreachable public URL.
  // Prove a synthetic reply made the round trip without invoking a Grok Bot.
  async function verifyTunnel(candidate = origin) {
    if (!candidate || !tunnelOrigin.test(candidate)) return false
    return Sentry.startSpan({ op: 'http.client', name: 'Verify private reply tunnel' }, async () => {
      const ticket = ticketFor(randomUUID(), 'batteries')
      const body = ticket.requestId.slice(0, 8) + ' | Receiver check'
      try {
        const response = await fetch(new URL(ticket.path, candidate), {
          method: 'POST', headers: { 'Content-Type': 'text/plain' }, body,
          redirect: 'error', signal: AbortSignal.timeout(5000),
        })
        await response.body?.cancel()
        return response.status === 204 && ticket.result === body
      } catch {
        // A new hostname can take a moment to resolve. Never log its URL.
        return false
      } finally {
        discard(ticket)
      }
    })
  }

  function read(requestId: string) {
    const ticket = results.get(requestId)
    // Only a validated guide on its parent manual can be shown to the browser.
    if (!ticket || ticket.kind === 'starry' || Date.now() >= ticket.expires) return
    return ticket.result === undefined
      ? { requestId, status: ticket.invalidResearch ? 'invalid' : 'pending' }
      : { requestId, status: 'complete', result: ticket.result }
  }

  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method !== 'POST' || !pending.has(req.url)) return res.status(404).end()
    if (!req.is('text/plain')) return res.status(415).end()
    next()
  })
  app.use(express.text({ type: 'text/plain', limit: '40kb', inflate: false }))
  app.use((req, res) => {
    // Recheck after the asynchronous body read, so simultaneous submissions
    // cannot both succeed and slow uploads cannot outlive their tickets.
    const ticket = pending.get(req.url)
    if (!ticket || Date.now() >= ticket.expires) return res.status(404).end()
    if (typeof req.body !== 'string' || req.body.length > 10_000) return res.status(400).end()
    const result = req.body.trim()
    if (!matches(ticket, result)) {
      // Signal a rejected reply immediately without logging or retaining its content.
      if (ticket.kind === 'research' && result.slice(0, 8).toLowerCase() === ticket.requestId.slice(0, 8)) {
        ticket.invalidResearch = true
      }
      return res.status(400).end()
    }
    pending.delete(req.url)
    if (ticket.kind !== 'starry') ticket.result = result
    res.status(204).end()
    // Consume the capability before invoking the server-selected continuation.
    // Never make a Bot wait for its successor's delivery.
    const complete = ticket.onComplete
    delete ticket.onComplete
    try {
      complete?.(result)
    } catch {
      Sentry.captureException(new Error('Could not process the Bot handoff'))
    }
  })
  const invalid: ErrorRequestHandler = (error, _req, res, _next) => {
    res.status(error.status === 413 ? 413 : 400).end()
  }
  app.use(invalid)

  return {
    app, open, read, verifyTunnel,
    get active() { return !!origin },
    setOrigin(value: string | undefined) {
      origin = value && tunnelOrigin.test(value)
        ? value.replace(/\/$/, '') : undefined
    },
    reject(requestId: string) {
      const ticket = results.get(requestId)
      if (ticket) discard(ticket)
    },
  }
}
