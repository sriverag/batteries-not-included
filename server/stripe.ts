import express, { type ErrorRequestHandler } from 'express'
import * as Sentry from '@sentry/react'
import { cart } from '../shared/team.ts'

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i
const session = /^cs_test_[a-zA-Z0-9]{1,200}$/
const endpoint = 'https://api.stripe.com/v1/checkout/sessions'
const flow = 'bni-gift-team-v1'

function testKey() {
  const key = process.env.STRIPE_SECRET_KEY?.trim()
  return key && /^(sk|rk)_test_[a-zA-Z0-9]+$/.test(key) ? key : undefined
}

function selection(helmet: boolean, batteries: boolean) {
  const rows = [...cart(helmet), ...(batteries ? cart(false, true) : [])]
  return { rows, total: rows.reduce((sum, row) => sum + row.cents, 0) }
}

function stripe(key: string, id: string, form?: URLSearchParams) {
  return Sentry.startSpan({ op: 'http.client', name: form ? 'Create Stripe test checkout' : 'Verify Stripe test checkout' }, async () => {
    const response = await fetch(form ? endpoint : endpoint + '/' + id, {
      method: form ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(12_000),
      headers: { Authorization: 'Bearer ' + key, ...(form && { 'Idempotency-Key': flow + '-' + id }) },
      body: form,
    })
    if (!response.ok) throw new Error('Stripe sandbox unavailable')
    return response.json()
  })
}

// The host mounts this router behind its same-origin loopback check. Never
// accept a return URL, amount, item name or Stripe price ID from a browser.
export function createStripeCheckout() {
  const router = express.Router()
  router.get('/', (_req, res) => res.json({ available: Boolean(testKey()) }))
  router.use(express.json({ limit: '1kb', inflate: false }))
  router.post(['/', '/verify'], async (req, res) => {
    const key = testKey()
    if (!key) return res.status(503).json({ status: 'unavailable' })
    const { requestId, helmet, batteries, sessionId } = req.body ?? {}
    const verify = req.path !== '/'
    if (typeof requestId !== 'string' || !uuid.test(requestId) ||
      (verify ? Object.keys(req.body).length !== 2 || typeof sessionId !== 'string' || !session.test(sessionId)
        : Object.keys(req.body).length !== 3 || typeof helmet !== 'boolean' || typeof batteries !== 'boolean')) {
      return res.status(400).json({ status: 'invalid' })
    }
    try {
      let form: URLSearchParams | undefined
      if (!verify) {
        const base = req.protocol + '://' + req.get('host') + '/batteries/'
        // Use the sandbox's dynamic payment methods, including Link when eligible.
        form = new URLSearchParams({
          mode: 'payment', client_reference_id: requestId,
          success_url: base + '?session_id={CHECKOUT_SESSION_ID}#team',
          cancel_url: base + '?checkout=cancel#team',
          'metadata[flow]': flow, 'metadata[helmet]': String(helmet), 'metadata[batteries]': String(batteries),
        })
        for (const [i, row] of selection(helmet, batteries).rows.entries()) {
          const line = 'line_items[' + i + ']'
          form.set(line + '[quantity]', '1')
          form.set(line + '[price_data][currency]', 'usd')
          form.set(line + '[price_data][unit_amount]', String(row.cents))
          form.set(line + '[price_data][product_data][name]', row.name)
        }
      }
      const data = await stripe(key, verify ? sessionId : requestId, form)
      const meta = data.metadata
      if (data.object !== 'checkout.session' || data.livemode !== false || data.mode !== 'payment' ||
        data.client_reference_id !== requestId || data.currency !== 'usd' || !session.test(data.id) ||
        meta?.flow !== flow || !['true', 'false'].includes(meta.helmet) || !['true', 'false'].includes(meta.batteries)) {
        throw new Error('Checkout mismatch')
      }
      const order = { helmet: meta.helmet === 'true', batteries: meta.batteries === 'true' }
      const { total } = selection(order.helmet, order.batteries)
      if (data.amount_total !== total || data.amount_subtotal !== total) throw new Error('Total mismatch')
      if (verify) {
        if (data.id !== sessionId) throw new Error('Session mismatch')
        const paid = data.status === 'complete' && data.payment_status === 'paid'
        return res.json({ status: paid ? 'paid' : 'unpaid', ...order, total })
      }
      const url = URL.parse(data.url)
      if (helmet !== order.helmet || batteries !== order.batteries || data.status !== 'open' ||
        data.payment_status !== 'unpaid' || url?.origin !== 'https://checkout.stripe.com' ||
        url.username || url.password || url.pathname !== '/c/pay/' + data.id) throw new Error('Checkout unavailable')
      return res.json({ url: url.href })
    } catch {
      // Never report a session URL, Stripe response, error body or credentials.
      Sentry.captureException(new Error('Stripe sandbox session could not be verified'))
      return res.status(502).json({ status: 'unverified' })
    }
  })
  const invalid: ErrorRequestHandler = (_error, _req, res, _next) => {
    res.status(400).json({ status: 'invalid' })
  }
  router.use(invalid)
  return router
}
