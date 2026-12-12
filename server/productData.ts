import * as Sentry from '@sentry/react'
import { products, type Listing } from '../shared/products.ts'

type Item = Record<string, unknown>
const approved = new Set<string>(Object.values(products).flatMap(p => [p.url, p.extraUrl]))
const jsonLd = /<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi

function items(value: unknown): Item[] {
  return (Array.isArray(value) ? value : [value]).filter(v => v && typeof v === 'object' && !Array.isArray(v))
}

function cents(value: unknown) {
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d{1,6}(?:\.\d{1,2})?$/.test(String(value))) {
    throw new Error('Invalid price')
  }
  const result = Math.round(Number(value) * 100)
  if (result <= 0) throw new Error('Missing price')
  return result
}

function currentStandard(offer: Item) {
  const now = Date.now()
  return offer.priceCurrency === 'USD' && !offer.validForMemberTier && !offer.priceType &&
    (!offer.validFrom || Date.parse(String(offer.validFrom)) <= now) &&
    (!offer.validThrough || Date.parse(String(offer.validThrough)) >= now) &&
    (!offer.priceValidUntil || Date.parse(String(offer.priceValidUntil)) >= now)
}

function price(offer: Item) {
  if (!currentStandard(offer)) throw new Error('Expected a current public USD offer')
  if (offer['@type'] === 'AggregateOffer') {
    const low = cents(offer.lowPrice)
    if (low !== cents(offer.highPrice)) throw new Error('Variant prices differ')
    return low
  }
  if (offer['@type'] !== 'Offer') throw new Error('Expected a single offer')
  // The standard price takes precedence over member discounts and comparison prices.
  if (offer.price != null) return cents(offer.price)
  const standard = items(offer.priceSpecification).filter(currentStandard)
  if (standard.length !== 1) throw new Error('Missing standard price')
  return cents(standard[0].price)
}

function extract(html: string, url: string): Listing {
  const matches = [...html.matchAll(jsonLd)].flatMap(match =>
    items(JSON.parse(match[1])).flatMap(root => items(root['@graph'] ?? root))
  ).filter(p => p['@type'] === 'Product' && p.url === url)
  const offers = items(matches[0]?.offers)
  if (matches.length !== 1 || offers.length !== 1) throw new Error('Ambiguous product')
  const offer = offers[0]
  const sku = url.match(/-(\d{8})\/$/)?.[1]
  if (sku && String(matches[0].sku).replaceAll('.', '') !== sku) throw new Error('Wrong SKU')
  const stock = String(offer.availability).replace(/^https?:\/\/schema\.org\//, '')
  const inStock = stock === 'InStock' ? true : ['OutOfStock', 'SoldOut', 'Discontinued'].includes(stock) ? false : null
  return { cents: price(offer), inStock }
}

export async function getProduct(url: string): Promise<Listing> {
  if (!approved.has(url)) throw new Error('Unknown product')
  return Sentry.startSpan({ name: 'Check retail listing', op: 'http.client' }, async () => {
    try {
      const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(8000) })
      if (!response.ok) throw new Error('Listing unavailable')
      return extract(await response.text(), url)
    } catch {
      // Parsing errors can include page text. Only the sanitized error may reach monitoring.
      throw new Error('Unable to verify retail listing')
    }
  })
}
