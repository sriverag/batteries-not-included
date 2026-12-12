import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createStripeCheckout } from '../server/stripe.ts'

const requestId = randomUUID()
const sessionId = 'cs_test_demo123'
const url = 'https://checkout.stripe.com/c/pay/' + sessionId + '#demo'
const order = { requestId, helmet: true, batteries: true }
const verify = { requestId, sessionId }
const session = {
  id: sessionId, object: 'checkout.session', mode: 'payment', livemode: false, client_reference_id: requestId,
  amount_total: 4497, amount_subtotal: 4497, currency: 'usd', status: 'open', payment_status: 'unpaid',
  metadata: { flow: 'bni-gift-team-v1', helmet: 'true', batteries: 'true' }, url,
}

async function setup(t: TestContext) {
  const original = process.env.STRIPE_SECRET_KEY
  process.env.STRIPE_SECRET_KEY = 'sk_test_demosandbox'
  const app = express()
  app.use('/checkout', createStripeCheckout())
  const server = app.listen(0, '127.0.0.1')
  t.after(() => {
    server.close()
    if (original === undefined) delete process.env.STRIPE_SECRET_KEY
    else process.env.STRIPE_SECRET_KEY = original
  })
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address !== 'string')
  const origin = 'http://127.0.0.1:' + address.port
  const local = globalThis.fetch
  const state = { data: {} as Record<string, unknown>, status: 200 }
  const stripe = t.mock.method(globalThis, 'fetch', async (_url: string, _options: RequestInit) =>
    Response.json({ ...session, ...state.data }, { status: state.status }))
  const call = (body?: object, path = '') => local(origin + '/checkout' + path, body && {
    method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
  })
  return { origin, state, stripe, call }
}

test('Stripe is off without a test secret and refuses untrusted products, totals and session identifiers', async t => {
  const { call, stripe } = await setup(t)
  for (const key of ['', 'sk_live_anything', 'rk_live_anything', 'pk_test_public']) {
    process.env.STRIPE_SECRET_KEY = key
    assert.deepEqual(await (await call()).json(), { available: false })
    assert.equal((await call(order)).status, 503)
    assert.equal((await call(verify, '/verify')).status, 503)
  }
  process.env.STRIPE_SECRET_KEY = 'rk_test_sample'
  assert.deepEqual(await (await call()).json(), { available: true })
  for (const body of [{ ...order, total: 1 }, { ...order, helmet: 1 }, { ...order, batteries: 'false' },
    { ...order, requestId: 'abc' }, { ...order, items: [] }, { ...order, success_url: 'https://example.org' }]) {
    assert.equal((await call(body)).status, 400)
  }
  for (const id of ['cs_live_sample', '../', 'cs_test_fake?expand=all', true]) {
    assert.equal((await call({ ...verify, sessionId: id }, '/verify')).status, 400)
  }
  assert.equal(stripe.mock.callCount(), 0)
})

test('hosted Checkout uses the team catalog, one idempotency key and local return URLs', async t => {
  const { origin, state, stripe, call } = await setup(t)
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await (await call(order)).json(), { url })
    const [endpoint, init] = stripe.mock.calls[i].arguments
    assert.equal(endpoint, 'https://api.stripe.com/v1/checkout/sessions')
    assert(init)
    assert.equal(init.method, 'POST')
    assert.equal(init.redirect, 'error')
    assert.equal(new Headers(init.headers).get('Idempotency-Key'), 'bni-gift-team-v1-' + requestId)
    const form = init.body as URLSearchParams
    assert.equal(form.get('client_reference_id'), requestId)
    assert.equal(form.get('success_url'), origin + '/batteries/?session_id={CHECKOUT_SESSION_ID}#team')
    assert.equal(form.get('cancel_url'), origin + '/batteries/?checkout=cancel#team')
    assert.equal(form.has('payment_method_types[0]'), false)
    assert.deepEqual([...form].filter(([key]) => key.endsWith('[unit_amount]')).map(([, value]) => value),
      ['999', '2499', '999'])
  }
  const train = { requestId: randomUUID(), helmet: false, batteries: false }
  state.data = { metadata: { ...session.metadata, helmet: 'false', batteries: 'false' },
    client_reference_id: train.requestId, amount_total: 999, amount_subtotal: 999 }
  assert.deepEqual(await (await call(train)).json(), { url })
  const form = stripe.mock.calls[2].arguments[1]?.body as URLSearchParams
  assert.equal(form.get('line_items[0][quantity]'), '1')
  assert.equal(form.has('line_items[1][quantity]'), false)
  state.data = { url: 'https://checkout.stripe.com.example.org/c/pay/' + sessionId }
  assert.equal((await call(order)).status, 502)
})

test('checkout verification trusts the retrieved session only and requires both completed and paid', async t => {
  const { state, call, stripe } = await setup(t)
  const result = { helmet: true, batteries: true, total: 4497 }
  for (const paid of [{ payment_status: 'paid' }, { status: 'complete' }, {}]) {
    state.data = paid
    assert.deepEqual(await (await call(verify, '/verify')).json(), { ...result, status: 'unpaid' })
  }
  const completed = { status: 'complete', payment_status: 'paid', url: null, customer_details: { email: 'private' } }
  state.data = completed
  assert.deepEqual(await (await call(verify, '/verify')).json(), { ...result, status: 'paid' })
  const [endpoint, init] = stripe.mock.calls[0].arguments
  assert.equal(endpoint, 'https://api.stripe.com/v1/checkout/sessions/' + sessionId)
  assert(init)
  assert.equal(init.method, 'GET')
  for (const bad of [{ mode: 'setup' }, { livemode: true }, { id: 'cs_test_other' }, { client_reference_id: randomUUID() },
    { currency: 'eur' }, { amount_total: 1 }, { amount_subtotal: 1 }, { metadata: {} }]) {
    state.data = { ...completed, ...bad }
    assert.equal((await call(verify, '/verify')).status, 502)
  }
  state.status = 403
  assert.deepEqual(await (await call(verify, '/verify')).json(), { status: 'unverified' })
})
