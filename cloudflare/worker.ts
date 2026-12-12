import * as Sentry from '@sentry/react'
import { createFakeStore, submitCart } from '../server/fakeStore.ts'
import { getProduct } from '../server/productData.ts'
import { products, type ProductId } from '../shared/products.ts'

type Assets = { ASSETS: { fetch(request: Request): Promise<Response> } }
const config = { available: false, publicDemo: true }
const api = '/api/routines/'
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const failure = (status: number) => json({ status: status === 410 ? 'expired' : 'unavailable' }, status)

async function quote(giftId: ProductId) {
  const { url, extraUrl } = products[giftId]
  const [gift, extra] = await Promise.all([getProduct(url), getProduct(extraUrl)])
  return { giftId, quoteId: crypto.randomUUID(), checkedAt: new Date().toISOString(), gift, extra }
}

// Any isolate can reproduce a catalog ID from the same verified data.
// Checkout always performs a fresh read before accepting the reviewed items.
async function catalog() {
  const store = createFakeStore()
  const data = await store.catalog()
  const bytes = new TextEncoder().encode(JSON.stringify(data.items))
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const catalogId = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  return { catalogId, items: data.items, select: (ids: number[]) => store.select(data.catalogId, ids) }
}

async function readSelection(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) return
  const bytes = new Uint8Array(1024)
  let offset = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (offset + value.length > bytes.length) {
      await reader.cancel()
      return
    }
    bytes.set(value, offset)
    offset += value.length
  }
  const input = JSON.parse(new TextDecoder().decode(bytes.subarray(0, offset)))
  if (!input || Object.keys(input).length !== 2 || typeof input.catalogId !== 'string' ||
    !/^[a-f0-9]{64}$/.test(input.catalogId) || !Array.isArray(input.ids) || !input.ids.length ||
    input.ids.length > 6 || new Set(input.ids).size !== input.ids.length ||
    !input.ids.every((id: unknown) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)) return
  return input as { catalogId: string; ids: number[] }
}

async function checkout(request: Request, origin: string) {
  const site = request.headers.get('sec-fetch-site')
  if (request.headers.get('origin') !== origin || (site && site !== 'same-origin')) return failure(403)
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) return failure(415)
  const selection = await readSelection(request).catch(() => undefined)
  if (!selection) return failure(400)
  const current = await catalog()
  if (current.catalogId !== selection.catalogId) return failure(410)
  const items = current.select(selection.ids)
  if (!items || items === 'expired') return failure(400)
  return json(await submitCart(items))
}

// The public Worker has only an assets binding. Private Bot dispatch, callback
// management and 1Password stay in the separate local application.
export function createWorker() {
  // Finite keys from the static product allowlist plus the electronics catalog.
  // Cache completed data only. Requests may run in different isolates.
  const cache = new Map<string, { expires: number; data: unknown }>()

  return {
    async fetch(request: Request, env: Assets): Promise<Response> {
      const url = new URL(request.url)
      const path = url.pathname
      if (path === '/') return Response.redirect(new URL('/batteries/', url).href, 302)
      if (!path.startsWith('/api/')) return env.ASSETS.fetch(request)
      if (url.search) return failure(400)
      try {
        if (path === api + 'store' && request.method === 'POST') {
          const response = await checkout(request, url.origin)
          if (response.status === 410) cache.delete(path)
          return response
        }
        if (request.method !== 'GET') return failure(405)
        if (path === api + 'checkout') return json({ available: false })
        if (path === api + 'team' || path === api + 'batteries') return json(config)
        const cached = cache.get(path)
        if (cached && cached.expires > Date.now()) return json(cached.data)
        let data
        if (path === api + 'store') {
          const { catalogId, items } = await catalog()
          data = { catalogId, items }
        } else {
          const id = path.match(/^\/api\/routines\/batteries\/products\/([a-z]+)$/)?.[1]
          if (!id || !Object.hasOwn(products, id)) return failure(404)
          data = await quote(id as ProductId)
        }
        cache.set(path, { expires: Date.now() + 30_000, data })
        return json(data)
      } catch {
        Sentry.captureException(new Error('Public demo could not verify store data'))
        return failure(502)
      }
    },
  }
}

export default createWorker()
