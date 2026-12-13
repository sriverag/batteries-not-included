import express, { type ErrorRequestHandler, type Request } from 'express'
import { randomUUID } from 'node:crypto'
import * as Sentry from '@sentry/react'
import { gifts, type GiftId } from '../shared/batteries.ts'
import { products, quoteLifetimeMs, type ProductId, type StoreQuote } from '../shared/products.ts'
import { getProduct } from './productData.ts'
import { createFakeStore, storeOffers, submitCart } from './fakeStore.ts'
import { createReplies, receiptLifetime } from './replies.ts'
import { cleanProduct } from '../shared/manual.ts'
import { verifiedIkeaPair } from '../shared/ikea.ts'
import { assemblyEvidence, parseGuide, type AssemblyGuide } from '../shared/assembly.ts'
import { shops, supplyOffers } from '../shared/team.ts'
import { purchaseOffers } from '../shared/purchaser.ts'
import { affinity } from '../shared/affinity.ts'
import { safeResearchItem } from '../shared/research.ts'
import { createMailbox } from './agentMail.ts'
import { createHollySchedule } from './hollySchedule.ts'
import { createStripeCheckout } from './stripe.ts'

const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i
const codes = { accepted: 200, rejected: 502, unknown: 504, disconnected: 503 }
type Outcome = keyof typeof codes
type Hook = { url: string; key: string }
type GuideResult = { status: 'pending' | 'invalid' | 'unavailable' } | { status: 'complete'; guide: AssemblyGuide }
type Receipt = { created: number; body: string; result: Promise<Outcome>; assembly?: GuideResult }

function webhook(bot: 'HOLLY' | 'SCOUT' | 'BATTERIES' | 'STARRY' = 'BATTERIES'): Hook | undefined {
  const url = URL.parse(process.env['GROK_BOT_' + bot + '_URL']?.trim() ?? '')
  const key = process.env['GROK_BOT_' + bot + '_KEY']?.trim()
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port || url.hash
    || !(url.hostname === 'api2.cursor.sh' || /^(?:[a-z0-9-]+\.)*(?:grok\.com|x\.ai)$/.test(url.hostname))
    || !key || !/^[!-~]+$/.test(key)) return
  return { url: url.href, key }
}

// Only the local browser may initiate a paid webhook or read a Bot result.
function localHost(req: Request) {
  const host = req.get('host')
  const origin = req.get('origin')
  const site = req.get('sec-fetch-site')
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
    && ['localhost', '127.0.0.1', '[::1]'].some(name => host === name + ':' + req.socket.localPort)
    && !Object.keys(req.headers).some(name => name === 'forwarded' || name.startsWith('x-forwarded-'))
    && (!site || site === 'same-origin')
    && ((req.method === 'GET' && !origin) || origin === req.protocol + '://' + host)
}

// Scout can only use an approved IKEA product and optional pack backed by a completed
// Gizmo request and an unexpired server quote. Never forward Bot prose.
function ikeaPacket(requestId: string, data: Record<string, unknown>, quotes: Map<string, StoreQuote>,
  receipts: Map<string, Receipt>, replies: ReturnType<typeof createReplies>) {
  const { manualId, quoteId, budget, haveExtra } = data
  if (Object.keys(data).length !== 6 || typeof manualId !== 'string' || !uuid.test(manualId)
    || typeof quoteId !== 'string' || !uuid.test(quoteId) || typeof haveExtra !== 'boolean'
    || typeof budget !== 'number' || !Number.isInteger(budget) || budget < 1 || budget > 9999) return

  const quote = quotes.get(quoteId)
  if (!quote || Date.now() - Date.parse(quote.checkedAt) >= quoteLifetimeMs) return 'expired'
  if ((quote.giftId !== 'lillabo' && quote.giftId !== 'produkt') || quote.gift.inStock !== true || (!haveExtra && quote.extra.inStock !== true)
    || quote.gift.cents + (haveExtra ? 0 : quote.extra.cents) > budget * 100) return

  const receipt = receipts.get(manualId)
  const result = replies.read(manualId)
  if (!receipt || !result?.result || result.status !== 'complete') return
  const job = JSON.parse(receipt.body)
  const product = products[quote.giftId]
  if (job.kind !== 'manual' || job.product !== product.url ||
    !verifiedIkeaPair(quote.giftId, result.result, manualId)) return

  const frother = quote.giftId === 'produkt'
  const offers = [
    { id: frother ? 'P1' : 'L1', item: frother ? 'frother' : 'train', name: product.name,
      cents: quote.gift.cents, store: 'IKEA US', inStock: true },
    { id: frother ? 'P2' : 'L2', item: 'batteries', name: product.extra,
      cents: quote.extra.cents, store: 'IKEA US', inStock: true },
  ].slice(0, haveExtra ? 1 : 2)
  return { requestId, kind: 'scout', mock: true, gizmoRef: manualId.slice(0, 8), budget,
    checkedAt: quote.checkedAt, approvedItems: offers.map(offer => offer.item), offers, currency: 'USD' }
}

// Only the server supplies catalog data, URLs and prices. Leave the decision to Gizmo.
function packet(requestId: string, data: Record<string, unknown>, quotes: Map<string, StoreQuote>,
  store: ReturnType<typeof createFakeStore>, mailbox: ReturnType<typeof createMailbox>) {
  if (data.kind === 'store') {
    if (Object.keys(data).length !== 4) return
    const selection = store.select(data.catalogId, data.ids)
    if (!selection || selection === 'expired') return selection
    return { requestId, kind: 'scout', mock: true, ...storeOffers(selection), currency: 'USD' }
  }
  if (data.kind === 'supplies') {
    if (Object.keys(data).length !== 3 || !Array.isArray(data.items) ||
      data.items.length !== 1 || data.items[0] !== 'lillabo-aaa') return
    return { requestId, kind: 'scout', mock: true, approvedItems: ['lillabo-aaa'],
      offers: supplyOffers, currency: 'USD' }
  }
  if (data.kind === 'purchase') {
    if (Object.keys(data).length !== 3) return
    const catalog = purchaseOffers(data.items)
    if (!catalog) return
    return { requestId, kind: 'scout', mock: true, ...catalog, currency: 'USD' }
  }
  if (data.kind === 'research') {
    const { snapshotId, purchase, budgetUsd } = data
    if (Object.keys(data).length !== 5 || typeof snapshotId !== 'string' || !uuid.test(snapshotId) ||
      !safeResearchItem(purchase) || typeof budgetUsd !== 'number' || !Number.isInteger(budgetUsd) ||
      budgetUsd < 1 || budgetUsd > 9999) return
    const items = mailbox.researchItems(snapshotId)
    if (!items) return 'expired'
    if (!items.includes(purchase)) return
    // One confirmed purchase only. The Bot discovers its own candidates.
    return { requestId, kind: 'holly', mock: true, scenario: 'research', purchase, budgetUsd }
  }
  if (data.kind === 'holly') {
    if (Object.keys(data).length !== 3) return
    let history: string[] | undefined
    if (typeof data.snapshotId === 'string' && uuid.test(data.snapshotId)) {
      history = mailbox.history(data.snapshotId)
      if (!history) return 'expired'
      if (!history.includes('Bicycle') || !history.includes('Bike light')) return
    } else if (typeof data.helmetOwned === 'boolean') {
      history = ['Bicycle', 'Bike light', ...(data.helmetOwned ? ['Bicycle helmet'] : [])]
    } else return
    const planned = ['IKEA LILLABO locomotive']
    return { requestId, kind: 'holly', mock: true, candidates: ['helmet', 'bike light'], history, planned,
      frequentlyBoughtTogether: affinity(history, planned) }
  }
  if (data.kind === 'scout') {
    if (Object.keys(data).length !== 4 || typeof data.helmet !== 'boolean' ||
      typeof data.hollyRef !== 'string' || !/^[a-f0-9]{8}$/i.test(data.hollyRef)) return
    return { requestId, kind: 'scout', mock: true, hollyRef: data.hollyRef,
      approvedItems: data.helmet ? ['train', 'helmet'] : ['train'], offers: shops, currency: 'USD' }
  }
  if (data.kind === 'manual') {
    const product = cleanProduct(data.product)
    if (!product || Object.keys(data).length !== 3) return
    return { requestId, kind: 'manual', product }
  }
  // Assembly is a server-only continuation. Gift estimates have no client kind.
  if (data.kind !== undefined) return
  const { giftId, budget, haveExtra, quoteId } = data
  if (typeof giftId !== 'string'
    || typeof budget !== 'number' || !Number.isInteger(budget) || budget < 1 || budget > 9999
    || typeof haveExtra !== 'boolean') return
  if (Object.hasOwn(products, giftId)) {
    if (Object.keys(data).length !== 5 || typeof quoteId !== 'string' || !uuid.test(quoteId)) return
    const quote = quotes.get(quoteId)
    if (!quote || Date.now() - Date.parse(quote.checkedAt) >= quoteLifetimeMs) return 'expired'
    if (quote.giftId !== giftId) return
    const { name, extra, box, fit, wish, url, extraUrl, store } = products[quote.giftId]
    return {
      requestId, kind: 'batteries', giftId, wish, budget, haveExtra, deadline: 'Dec 24',
      source: { store, url, extraUrl, checkedAt: quote.checkedAt, currency: 'USD',
        basis: 'US online listings before tax and shipping. Standard prices. Stock is online only. No store selected.' },
      offer: { name, price: quote.gift.cents / 100, extra, extraPrice: quote.extra.cents / 100, box, fit,
        stock: { gift: quote.gift.inStock, extra: quote.extra.inStock }, pickup: 'Unverified' },
    }
  }
  if (Object.keys(data).length !== 4 || !Object.hasOwn(gifts, giftId)) return
  const { name, recipient, note, deadline, price, extra, extraPrice, box, fit, stock, pickup } = gifts[giftId as GiftId]
  return {
    requestId, kind: 'batteries',
    task: 'Check this fictional gift for missing essentials, compatibility, total cost, budget and pickup. Use only this packet. Start with the first eight characters of requestId. Do not shop.',
    giftId, recipient, wish: note, budget, haveExtra, deadline, outage: false,
    offer: { name, price, extra, extraPrice, box, fit, stock, pickup },
  }
}

function deliver(hook: Hook, body: string): Promise<Outcome> {
  return Sentry.startSpan({ op: 'http.client', name: 'Trigger Grok Bot routine' }, async (): Promise<Outcome> => {
    try {
      const response = await fetch(hook.url, {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(12_000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + hook.key },
        body,
      })
      // The response body is neither a completion signal nor the Bot's reply.
      void response.body?.cancel().catch(() => {})
      return response.status === 200 ? 'accepted' : 'rejected'
    } catch {
      // Network errors can include the private URL. Never expose or retry them.
      Sentry.captureException(new Error('Unknown Grok Bot webhook delivery outcome'))
      return 'unknown'
    }
  })
}

export function createRoutines(readListing = getProduct, replies = createReplies()) {
  const router = express.Router()
  const store = createFakeStore()
  const mailbox = createMailbox()
  const receipts = new Map<string, Receipt>()
  const quotes = new Map<string, StoreQuote>()
  const lastRead = new Map<string, number>()
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
  router.use('/checkout', (req, res, next) => {
    if (!localHost(req)) return res.sendStatus(403)
    if (req.method === 'POST' && !req.is('application/json')) return res.sendStatus(415)
    next()
  }, createStripeCheckout())
  router.get('/batteries', (req, res) => {
    const available = localHost(req) && replies.active && Boolean(webhook())
    const launcher = available && process.env.BNI_BOT_LAUNCHER === '1password' ? '1password' : undefined
    res.json({ available, launcher, starry: available && webhook('STARRY') ? true : undefined })
  })
  router.get('/team', async (req, res) => {
    const available = localHost(req) && replies.active && Boolean(webhook() && webhook('HOLLY') && webhook('SCOUT'))
    const launcher = available && process.env.BNI_BOT_LAUNCHER === '1password' ? '1password' : undefined
    const connected = req.query.check === 'receiver' ? available && await replies.verifyTunnel() : undefined
    res.json({ available, launcher, connected, agentMail: available && mailbox.configured || undefined,
      starry: available && webhook('STARRY') ? true : undefined })
  })
  const schedule = createHollySchedule(mailbox, async (requestId, snapshotId) => {
    const job = packet(requestId, { kind: 'holly', requestId, snapshotId }, quotes, store, mailbox)
    if (!job || job === 'expired' || job.kind !== 'holly') return 'invalid'
    return (await dispatch(job)).status
  }, replies.read)
  router.get('/team/schedule', (req, res) => {
    if (!localHost(req)) return res.sendStatus(403)
    return res.json(schedule.snapshot())
  })
  router.post('/team/schedule', (req, res, next) => {
    if (!localHost(req)) return res.sendStatus(403)
    if (!req.is('application/json')) return res.sendStatus(415)
    next()
  }, express.json({ limit: '1kb', inflate: false }), async (req, res) => {
    const minutes = req.body?.minutes
    if (Object.keys(req.body ?? {}).length !== 1 || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440) {
      return res.status(400).json({ status: 'invalid' })
    }
    // Always allow stopping, even after a lost tunnel or revoked key.
    if (minutes && (!mailbox.configured || !replies.active || !webhook('HOLLY'))) return res.sendStatus(503)
    try {
      return res.json(await schedule.configure(minutes))
    } catch {
      Sentry.captureException(new Error('Cannot initialize AgentMail schedule'))
      return res.status(502).json({ status: 'unavailable' })
    }
  })
  router.get('/team/receipts', async (req, res) => {
    if (!localHost(req)) return res.sendStatus(403)
    if (!mailbox.configured || !replies.active || !webhook('HOLLY')) return res.sendStatus(503)
    try {
      res.json(await mailbox.refresh())
    } catch {
      Sentry.captureException(new Error('AgentMail receipt check unavailable'))
      res.status(502).json({ status: 'unavailable' })
    }
  })
  router.get('/results/:requestId', (req, res) => {
    if (!localHost(req)) return res.sendStatus(403)
    const id = req.params.requestId
    const record = uuid.test(id) && replies.read(id.toLowerCase())
    if (!record) return res.sendStatus(404)
    res.json(record)
  })
  router.get('/results/:requestId/guide', (req, res) => {
    if (!localHost(req)) return res.sendStatus(403)
    const requestId = req.params.requestId.toLowerCase()
    const parent = uuid.test(requestId) && receipts.get(requestId)
    if (!parent || !parent.assembly || Date.now() - parent.created >= receiptLifetime) return res.sendStatus(404)
    res.json({ requestId, ...parent.assembly })
  })
  router.get('/store', async (req, res) => {
    if (!localHost(req)) return res.sendStatus(403)
    try {
      return res.json(await store.catalog())
    } catch {
      Sentry.captureException(new Error('Unable to verify Fake Store electronics'))
      return res.status(502).json({ status: 'unverified' })
    }
  })
  router.post('/store', (req, res, next) => {
    if (!localHost(req)) return res.sendStatus(403)
    if (!req.is('application/json')) return res.sendStatus(415)
    next()
  }, express.json({ limit: '1kb', inflate: false }), async (req, res) => {
    if (Object.keys(req.body ?? {}).length !== 2) return res.status(400).json({ status: 'invalid' })
    const selection = store.select(req.body.catalogId, req.body.ids)
    if (!selection) return res.status(400).json({ status: 'invalid' })
    if (selection === 'expired') return res.status(410).json({ status: 'expired' })
    try {
      return res.json(await submitCart(selection))
    } catch {
      Sentry.captureException(new Error('Unable to verify the simulated cart'))
      return res.status(502).json({ status: 'unverified' })
    }
  })
  router.get('/batteries/products/:id', async (req, res) => {
    if (!localHost(req)) return res.sendStatus(403)
    if (!Object.hasOwn(products, req.params.id)) return res.sendStatus(404)
    const giftId = req.params.id as ProductId
    const now = Date.now()
    if (now - (lastRead.get(giftId) ?? 0) < 2000) {
      const recent = [...quotes.values()].find(q => q.giftId === giftId && now - Date.parse(q.checkedAt) < 2000)
      return recent ? res.json(recent) : res.sendStatus(429)
    }
    lastRead.set(giftId, now)
    const { url, extraUrl } = products[giftId]
    try {
      const [gift, extra] = await Promise.all([readListing(url), readListing(extraUrl)])
      const quote = { giftId, quoteId: randomUUID(), checkedAt: new Date().toISOString(), gift, extra }
      for (const [id, q] of quotes) {
        if (now - Date.parse(q.checkedAt) >= quoteLifetimeMs) quotes.delete(id)
      }
      quotes.set(quote.quoteId, quote)
      return res.json(quote)
    } catch {
      Sentry.captureException(new Error('Could not verify US product listings for ' + giftId))
      return res.status(502).json({ status: 'unverified' })
    }
  })
  router.post('/batteries', (req, res, next) => {
    if (!localHost(req)) return res.status(403).json({ requestId: null, status: 'invalid' })
    if (!req.is('application/json')) return res.status(415).json({ requestId: null, status: 'invalid' })
    next()
  }, express.json({ limit: '1kb', inflate: false }), async (req, res) => {
    const id = req.body?.requestId
    if (typeof id !== 'string' || !uuid.test(id)) return res.status(400).json({ requestId: null, status: 'invalid' })
    const requestId = id.toLowerCase()
    const assignment = req.body.kind === 'ikea'
      ? ikeaPacket(requestId, req.body, quotes, receipts, replies)
      : packet(requestId, req.body, quotes, store, mailbox)
    if (assignment === 'expired') return res.status(410).json({ requestId, status: 'expired' })
    if (!assignment) return res.status(400).json({ requestId, status: 'invalid' })
    const { code, status } = await dispatch(assignment)
    res.status(code).json({ requestId, status })
  })

  // One consumed manual ticket can create at most one guide. Polling, opening
  // saved manuals and replaying the original request never trigger a webhook.
  function startGuide(manualId: string, text: string) {
    const parent = receipts.get(manualId)
    if (!parent || parent.assembly || Date.now() - parent.created >= receiptLifetime) return
    const evidence = assemblyEvidence(text, manualId)
    if (!evidence) return
    parent.assembly = { status: 'pending' }
    void Sentry.startSpan({ op: 'function', name: 'Hand assembly steps to Bob' }, async () => {
      // A timed-out webhook may still have reached Gizmo. A matching answer
      // confirms delivery, but a rejected request must never trigger more work.
      const outcome = await parent.result
      if (outcome === 'rejected' || outcome === 'disconnected' || Date.now() - parent.created >= receiptLifetime) {
        parent.assembly = { status: 'unavailable' }
        return
      }
      const requestId = randomUUID()
      const job = { requestId, kind: 'starry', gizmoRef: manualId.slice(0, 8), ...evidence }
      const { status } = await dispatch(job, result => {
        const guide = parseGuide(result, requestId, evidence)
        parent.assembly = guide ? { status: 'complete', guide } : { status: 'invalid' }
      })
      if (status !== 'accepted' && status !== 'unknown') parent.assembly = { status: 'unavailable' }
    }).catch(() => {
      parent.assembly = { status: 'unavailable' }
      Sentry.captureException(new Error('Bob handoff unavailable'))
    })
  }

  // One shared delivery path for scheduled, manual and follow-up jobs.
  async function dispatch(assignment: { requestId: string; kind: string }, onComplete?: (result: string) => void) {
    const { requestId } = assignment
    const body = JSON.stringify(assignment)
    const now = Date.now()
    let recent = 0
    for (const [key, receipt] of receipts) {
      if (now - receipt.created >= receiptLifetime) receipts.delete(key)
      if (now - receipt.created < 60_000) recent++
    }
    let receipt = receipts.get(requestId)
    if (receipt && receipt.body !== body) return { code: 409, status: 'invalid' }
    if (!receipt) {
      const hook = webhook(assignment.kind === 'holly' ? 'HOLLY' : assignment.kind === 'scout' ? 'SCOUT'
        : assignment.kind === 'starry' ? 'STARRY' : 'BATTERIES')
      if (!hook) return { code: 503, status: 'unavailable' }
      if (recent >= 12 || receipts.size >= 180) return { code: 429, status: 'limited' }
      const ticket = assignment.kind === 'holly' && 'scenario' in assignment && assignment.scenario === 'research'
        ? 'research' : assignment.kind
      const replyUrl = replies.open(requestId, ticket, assignment.kind === 'manual' && webhook('STARRY')
        ? result => startGuide(requestId, result) : onComplete)
      if (!replyUrl) return { code: 503, status: 'unavailable' }
      // Store the probe and dispatch as one promise. Concurrent duplicate
      // clicks must perform at most one billable request per reference.
      const result = replies.verifyTunnel().then((connected): Outcome | Promise<Outcome> =>
        connected && replies.active ? deliver(hook, JSON.stringify({ ...assignment, replyUrl })) : 'disconnected')
      receipt = { created: now, body, result }
      receipts.set(requestId, receipt)
      setTimeout(() => {
        if (receipts.get(requestId) === receipt) receipts.delete(requestId)
      }, receiptLifetime).unref()
    }
    const status = await receipt.result
    if (status === 'rejected' || status === 'disconnected') replies.reject(requestId)
    return { code: codes[status], status }
  }
  const invalid: ErrorRequestHandler = (_error, _req, res, _next) => {
    res.status(400).json({ requestId: null, status: 'invalid' })
  }
  router.use(invalid)
  return router
}
