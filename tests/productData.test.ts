import assert from 'node:assert/strict'
import test from 'node:test'
import { getProduct } from '../server/productData.ts'
import { products } from '../shared/products.ts'

const product = (url: string, offers: unknown) => ({ '@type': 'Product', url, offers })
const usd = { '@type': 'Offer', priceCurrency: 'USD' }
const markup = (record: unknown) => '<script type="application/ld+json">\n' + JSON.stringify(record) + '\n</script>'

test('reads only the exact product and standard USD price across the three stores', async t => {
  const { lillabo, apple, polaroid } = products
  const records = new Map<string, unknown>([
    [lillabo.url, {
      ...product(lillabo.url, { ...usd, price: '9.99', availability: 'https://schema.org/InStock',
        priceSpecification: { price: '6.99', priceCurrency: 'USD', validForMemberTier: { name: 'Members' } } }),
      sku: '104.334.23',
    }],
    [apple.url, product(apple.url, [{ ...usd, price: 1199, sku: 'MJQ44LL/A+unlocked' }])],
    [apple.extraUrl, product(apple.extraUrl, [{ ...usd, price: 19, availability: 'http://schema.org/OutOfStock' }])],
    [polaroid.url, { '@graph': [product(polaroid.url, {
      '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: '219.99', highPrice: '219.99',
    })] }],
  ])
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(init.redirect, 'manual')
    assert.ok(init.signal)
    assert.equal(init.headers, undefined)
    return new Response(markup(product('other', { ...usd, price: 123 })) + markup(records.get(url)))
  })
  await assert.rejects(getProduct(apple.url + '?redirect=elsewhere'), /Unknown product/)
  assert.equal(mock.mock.calls.length, 0)
  assert.deepEqual(await getProduct(lillabo.url), { cents: 999, inStock: true })
  assert.deepEqual(await getProduct(apple.url), { cents: 119900, inStock: null })
  assert.deepEqual(await getProduct(apple.extraUrl), { cents: 1900, inStock: false })
  assert.deepEqual(await getProduct(polaroid.url), { cents: 21999, inStock: null })
})

test('rejects ambiguous, missing and malformed listings without forwarding page contents', async t => {
  const { url } = products.apple
  const offer = { ...usd, price: '9.00' }
  let response: Response
  t.mock.method(globalThis, 'fetch', async () => response)
  for (const invalid of [
    { ...offer, priceCurrency: 'CAD' }, { ...offer, price: '9.123' }, { ...offer, price: null },
    { ...offer, priceValidUntil: '2021-01-01' }, { ...offer, validForMemberTier: 'members' },
    [offer, offer], { '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: 9, highPrice: 12 },
    { ...usd, priceSpecification: { ...offer, validThrough: '2020-01-01' } },
    { ...usd, priceSpecification: { ...offer, priceType: 'StrikethroughPrice' } },
    { ...usd, priceSpecification: { ...offer, validForMemberTier: 'member' } },
  ]) {
    response = new Response(markup(product(url, invalid)))
    await assert.rejects(getProduct(url), /Unable to verify retail listing/)
  }
  response = new Response(markup(product('other', offer)))
  await assert.rejects(getProduct(url))
  response = new Response(markup({ ...product(products.lillabo.url, offer), sku: '123.456.78' }))
  await assert.rejects(getProduct(products.lillabo.url))
  response = new Response('<script type="application/ld+json">raw page text</script>')
  await assert.rejects(getProduct(url), { message: 'Unable to verify retail listing' })
  response = new Response(markup(product(url, offer)), { status: 503 })
  await assert.rejects(getProduct(url))
  response = new Response(markup(product(url, { ...usd, priceSpecification: offer })))
  assert.deepEqual(await getProduct(url), { cents: 900, inStock: null })
})
