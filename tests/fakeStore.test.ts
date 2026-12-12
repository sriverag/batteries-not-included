import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { test, type TestContext } from 'node:test'
import express from 'express'
import { createReplies } from '../server/replies.ts'
import { createRoutines } from '../server/routines.ts'

const localFetch = globalThis.fetch
const electronics = [
  { id: 9, title: 'Disk', price: 61.15, category: 'electronics', image: 'https://untrusted.example/test' },
  { id: 12, title: 'Watch', price: 12, category: 'jewelery' },
  { id: 13, title: 'Screen', price: 179, category: 'electronics' },
]
const scout = 'https://hooks.grok.com/scout'
const products = 'https://fakestoreapi.com/products'
const carts = 'https://fakestoreapi.com/carts'

async function setup(t: TestContext) {
  const calls: { url: string; init: RequestInit }[] = []
  process.env.GROK_BOT_SCOUT_URL = scout
  process.env.GROK_BOT_SCOUT_KEY = 'simulated-test'
  const mock = {
    catalog: () => Response.json(electronics),
    cart: (data: object) => Response.json({ ...data, id: 11 }, { status: 201 }),
  }
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    if (url === products) return mock.catalog()
    if (url === carts) return mock.cart(JSON.parse(String(init.body)))
    if (url === scout) return new Response('accepted')
    throw new Error('Unexpected external request')
  })
  const app = express()
  const replies = createReplies()
  replies.setOrigin('https://test.trycloudflare.com')
  t.mock.method(replies, 'verifyTunnel', async () => true)
  app.use('/api/routines', createRoutines(undefined, replies))
  const server = app.listen(0, '127.0.0.1')
  t.after(() => { server.close() })
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address !== 'string')
  const origin = 'http://127.0.0.1:' + address.port
  const send = (data?: object, headers?: Record<string, string>, path = 'store') =>
    localFetch(origin + '/api/routines/' + path, {
      method: data ? 'POST' : 'GET', headers: { origin, 'content-type': 'application/json', ...headers },
      body: data && JSON.stringify(data),
    })
  const ask = (data: object) => send({ requestId: randomUUID(), kind: 'store', ...data }, {}, 'batteries')
  return { calls, send, ask, mock }
}

test('shared store snapshot, Scout comparison and explicit simulated cart are separate operations', async t => {
  const { send, ask, calls } = await setup(t)
  const [first, second] = await Promise.all([send(), send()])
  const catalog = await first.json()
  assert.deepEqual(await second.json(), catalog)
  const { catalogId } = catalog
  assert.match(catalogId, /^[a-f0-9-]{36}$/)
  assert.deepEqual(catalog, { catalogId, items: [
    { id: 9, title: 'Disk', cents: 6115 }, { id: 13, title: 'Screen', cents: 17900 },
  ] })
  assert.equal((await ask({ catalogId, ids: [13, 9] })).status, 200)
  assert.deepEqual(calls.map(call => call.url), [products, scout])
  const packet = JSON.parse(String(calls[1].init.body))
  assert.equal(packet.kind, 'scout')
  assert.equal(packet.mock, true)
  assert.match(packet.replyUrl, /^https:\/\/test\.trycloudflare\.com\/reply\/[0-9a-f]{64}$/)
  assert.deepEqual(packet.approvedItems, ['product-13', 'product-9'])
  assert.deepEqual(packet.offers, [
    { id: 'F13', item: 'product-13', name: 'Screen', cents: 17900, store: 'Fake Store', inStock: true },
    { id: 'F9', item: 'product-9', name: 'Disk', cents: 6115, store: 'Fake Store', inStock: true },
  ])
  assert.deepEqual(await (await send({ catalogId, ids: [13, 9] })).json(), { cartId: 11 })
  assert.deepEqual(calls.map(call => call.url), [products, scout, carts])
  const init = calls[2].init
  assert.equal(init.method, 'POST')
  assert.equal(init.redirect, 'manual')
  assert.equal(new Headers(init.headers).has('authorization'), false)
  assert.deepEqual(JSON.parse(String(init.body)), {
    userId: 1, date: new Date().toISOString().slice(0, 10),
    products: [{ id: 13, productId: 13, quantity: 1 }, { id: 9, productId: 9, quantity: 1 }],
  })
})

test('a remote browser, stale selection or unapproved product cannot activate Scout or submit a cart', async t => {
  const { send, ask, calls } = await setup(t)
  assert.equal((await send(undefined, { 'x-forwarded-for': '127.0.0.1' })).status, 403)
  const { catalogId } = await (await send()).json()
  const valid = { catalogId, ids: [13] }
  assert.equal((await send(valid, { origin: 'https://external.example' })).status, 403)
  assert.equal((await send(valid, { 'content-type': 'text/plain' })).status, 415)
  for (const data of [{ ...valid, price: 2 }, { ...valid, url: 'https://other.example' },
    ...[[], ['13'], [13, 13], [12], [99], [13.5], [1, 2, 3, 4, 5, 6, 7]].map(ids => ({ catalogId, ids }))]) {
    assert.equal((await send(data)).status, 400)
    assert.equal((await ask(data)).status, 400)
  }
  const later = Date.now() + 600_000
  t.mock.method(Date, 'now', () => later)
  assert.equal((await send(valid)).status, 410)
  assert.equal((await ask(valid)).status, 410)
  assert.notEqual((await (await send()).json()).catalogId, catalogId)
  assert.equal((await send(valid)).status, 410)
  assert.deepEqual(calls.map(call => call.url), [products, products])
})

test('invalid catalog data and mismatched simulated cart contents never generate a receipt', async t => {
  const { send, mock } = await setup(t)
  for (const bad of [{ id: -1 }, { price: 0.001 }, { title: '' }, { price: '15' }, { category: 'other' }]) {
    mock.catalog = () => Response.json([{ ...electronics[0], ...bad }])
    assert.equal((await send()).status, 502)
  }
  mock.catalog = () => Response.json(electronics)
  const { catalogId } = await (await send()).json()
  for (const bad of [{ id: 0 }, { userId: 10 }, { products: [] }, { products: [{ id: 13, quantity: 2 }] },
    { products: [{ id: 9, quantity: 1 }] }, { products: [{ id: 9, productId: 13, quantity: 1 }] }]) {
    mock.cart = data => Response.json({ ...data, id: 11, ...bad })
    assert.equal((await send({ catalogId, ids: [13] })).status, 502)
  }
})
