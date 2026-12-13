import assert from 'node:assert/strict'
import test from 'node:test'
import { createWorker } from '../cloudflare/worker.ts'
import { products } from '../shared/products.ts'

const origin = 'https://demo.example'
const env = { ASSETS: { fetch: async () => new Response('asset') } }
const get = (path: string) => new Request(origin + path)
const store = '/api/routines/store'
const cart = (body: unknown, headers: Record<string, string> = {}) => new Request(origin + store, {
  method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin, ...headers },
})

test('public deployment serves assets with all paid and private operations off', async t => {
  const network = t.mock.method(globalThis, 'fetch', async () => new Response('unexpected'))
  const worker = createWorker()
  assert.equal((await worker.fetch(get('/'), env)).headers.get('location'), origin + '/batteries/')
  assert.equal(await (await worker.fetch(get('/batteries/'), env)).text(), 'asset')
  for (const route of ['team', 'batteries']) {
    const req = get('/api/routines/' + route)
    assert.deepEqual(await (await worker.fetch(req, env)).json(), { available: false, publicDemo: true })
    assert.equal((await worker.fetch(new Request(req, { method: 'POST' }), env)).status, 405)
  }
  for (const route of ['team/schedule', 'team/receipts', 'results/abc', 'results/abc/guide', 'batteries/products/constructor', 'batteries/products/https://other.com/']) {
    assert.equal((await worker.fetch(get('/api/routines/' + route), env)).status, 404)
  }
  assert.equal(network.mock.callCount(), 0)
})

test('public product quotes only read the curated pair and briefly reuse validated prices', async t => {
  const network = t.mock.method(globalThis, 'fetch', async (url: string) => {
    const record = { '@type': 'Product', url, offers: { '@type': 'Offer', priceCurrency: 'USD', price: 19 } }
    return new Response('<script type="application/ld+json">' + JSON.stringify(record) + '</script>')
  })
  const worker = createWorker()
  const lookup = async () => (await worker.fetch(get('/api/routines/batteries/products/apple'), env)).json()
  const data = await lookup()
  assert.equal(data.giftId, 'apple')
  assert.equal(data.extra.cents, 1900)
  assert.deepEqual(await lookup(), data)
  assert.deepEqual(network.mock.calls.map(call => call.arguments[0]), [products.apple.url, products.apple.extraUrl])
  const later = Date.now() + 30_000
  t.mock.method(Date, 'now', () => later)
  assert.notEqual((await lookup()).quoteId, data.quoteId)
})

test('public practice checkout validates the reviewed catalog across isolates and submits only approved IDs', async t => {
  let price = 9
  const network = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === 'https://fakestoreapi.com/products') {
      return Response.json([{ id: 9, price, title: 'Disk', category: 'electronics' }])
    }
    assert.equal(url, 'https://fakestoreapi.com/carts')
    const sent = JSON.parse(String(init.body))
    assert.deepEqual(sent.products, [{ id: 9, productId: 9, quantity: 1 }])
    return Response.json({ ...sent, id: 11 })
  })
  const worker = createWorker()
  const lookup = async () => (await worker.fetch(get(store), env)).json()
  const { catalogId } = await lookup()
  assert.match(catalogId, /^[a-f0-9]{64}$/)
  assert.equal((await lookup()).catalogId, catalogId)
  const data = { catalogId, ids: [9] }
  for (const req of [
    cart(data, { origin: 'https://outside.example' }), cart(data, { 'sec-fetch-site': 'cross-site' }),
    cart(data, { 'content-type': 'text/plain' }), cart({ ...data, price: 1 }), cart({ ...data, ids: [9, 9] }),
    cart('x'.repeat(2000)), cart({ ...data, ids: ['9'] }),
  ]) assert.equal((await worker.fetch(req, env)).ok, false)
  assert.equal(network.mock.callCount(), 1)
  assert.equal((await worker.fetch(cart({ ...data, ids: [13] }), env)).status, 400)
  assert.deepEqual(await (await createWorker().fetch(cart(data), env)).json(), { cartId: 11 })
  price = 10
  assert.equal((await worker.fetch(cart(data), env)).status, 410)
  assert.notEqual((await lookup()).catalogId, catalogId)
  assert.equal(network.mock.calls.filter(call => String(call.arguments[0]).endsWith('/carts')).length, 1)
})
