import { randomUUID } from 'node:crypto'
import * as Sentry from '@sentry/react'

type Product = { id: number; title: string; cents: number }
type Catalog = { catalogId: string; items: Product[] }
const lifetime = 10 * 60_000

function validId(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0
}

// Only these two API calls exist. Never fetch an image, URL, or other field
// supplied by the store, a Bot, or the browser.
async function fetchCatalog(): Promise<Catalog> {
  return Sentry.startSpan({ op: 'http.client', name: 'Read Fake Store electronics' }, async () => {
    const res = await fetch('https://fakestoreapi.com/products', {
      redirect: 'manual', signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new Error('Catalog unavailable')
    const data: unknown = await res.json()
    if (!Array.isArray(data) || data.length > 200) throw new Error('Invalid catalog')
    const items: Product[] = []
    for (const row of data) {
      if (row?.category !== 'electronics') continue
      const { id, title, price } = row
      if (!validId(id) || items.some(product => product.id === id) ||
        typeof title !== 'string' || !title.trim() || title.length > 220 || /[\p{Cc}\p{Cf}<>|]/u.test(title) ||
        typeof price !== 'number' || price <= 0 || !/^\d{1,6}(?:\.\d{1,2})?$/.test(String(price))) {
        throw new Error('Invalid electronic product')
      }
      items.push({ id, title: title.trim(), cents: Math.round(price * 100) })
    }
    if (!items.length) throw new Error('No electronics available')
    return { catalogId: randomUUID(), items }
  })
}

export function createFakeStore() {
  // Share one snapshot and one in-flight read. Expiration requires a fresh
  // review, even if the same product IDs appear in the next snapshot.
  let current: Catalog | undefined
  let expires = 0
  let loading: Promise<Catalog> | undefined

  async function catalog() {
    if (current && Date.now() < expires) return current
    loading ??= fetchCatalog().then(data => {
      current = data
      expires = Date.now() + lifetime
      return data
    }).finally(() => { loading = undefined })
    return loading
  }

  function select(catalogId: unknown, ids: unknown) {
    if (typeof catalogId !== 'string' || !Array.isArray(ids) || !ids.length || ids.length > 6 ||
      !ids.every(validId) || new Set(ids).size !== ids.length) return
    if (!current || current.catalogId !== catalogId || Date.now() >= expires) return 'expired'
    const selected: Product[] = []
    for (const id of ids) {
      const item = current.items.find(product => product.id === id)
      if (!item) return
      selected.push(item)
    }
    return selected
  }

  return { catalog, select }
}

// A Bot can compare the supplied fictional offers. It never submits the cart.
export function storeOffers(items: Product[]) {
  const offers = items.map(({ id, title, cents }) => ({
    id: 'F' + id, item: 'product-' + id, name: title, cents, store: 'Fake Store', inStock: true,
  }))
  return { approvedItems: offers.map(offer => offer.item), offers }
}

export async function submitCart(items: Product[]) {
  return Sentry.startSpan({ op: 'http.client', name: 'Create simulated Fake Store cart' }, async () => {
    const products = items.map(({ id }) => ({ id, productId: id, quantity: 1 }))
    const res = await fetch('https://fakestoreapi.com/carts', {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 1, date: new Date().toISOString().slice(0, 10), products }),
    })
    if (!res.ok) throw new Error('Simulated cart unavailable')
    const cart = await res.json()
    if (!validId(cart?.id) || cart.userId !== 1 || !Array.isArray(cart.products) ||
      cart.products.length !== items.length) throw new Error('Unverified simulated cart')
    const expected = new Set(items.map(item => item.id))
    for (const row of cart.products) {
      const id = row?.productId ?? row?.id
      if (!expected.delete(id) || row.quantity !== 1 || (row.id !== undefined && row.id !== id)) {
        throw new Error('Cart contents changed')
      }
    }
    return { cartId: cart.id }
  })
}
