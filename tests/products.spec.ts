import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { products, type ProductId, type StoreQuote } from '../shared/products'

function quote(giftId: ProductId, gift: number, extra: number): StoreQuote {
  return {
    giftId, quoteId: randomUUID(), checkedAt: new Date().toISOString(),
    gift: { cents: gift, inStock: true }, extra: { cents: extra, inStock: true },
  }
}

async function openProducts(page: Page, lookup: (id: ProductId) => StoreQuote | undefined) {
  const posts: Record<string, unknown>[] = []
  await page.route('**/api/routines/batteries', route => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { available: true, launcher: '1password' } })
    }
    const body = route.request().postDataJSON()
    posts.push(body)
    return route.fulfill({ json: { status: 'accepted', requestId: body.requestId } })
  })
  await page.route('**/api/routines/results/*', route => {
    const requestId = route.request().url().split('/').at(-1)!
    return route.fulfill({ json: {
      requestId, status: 'complete', result: requestId.slice(0, 8) + ' | Instant camera\nYou already have film. $5.01 left.'
    } })
  })
  await page.route('**/api/routines/batteries/products/**', route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1) as ProductId
    const data = lookup(id)
    return data ? route.fulfill({ json: data }) : route.fulfill({ status: 502, json: {} })
  })
  await page.goto('/batteries/')
  await page.getByRole('button', { name: 'Real products' }).click()
  return { posts, send: page.getByRole('button', { name: 'Send to Grok Bot' }) }
}

test('real products show sourced prices and send only the selected quote and shopper choices', async ({ page }) => {
  const train = quote('lillabo', 999, 999)
  const camera = quote('polaroid', 8999, 2199)
  const { posts, send } = await openProducts(page, id => id === 'lillabo' ? train : camera)
  for (const { label } of Object.values(products)) {
    await expect(page.getByRole('button', { name: label })).toBeVisible()
  }
  await expect(send).toBeEnabled()
  await expect(page.locator('body')).toContainText('$9.99')
  await page.getByRole('button', { name: products.polaroid.label }).click()
  for (const url of [products.polaroid.url, products.polaroid.extraUrl]) {
    await expect(page.locator(`a[href="${url}"]`)).toBeVisible()
  }
  await expect(page.locator('body')).toContainText('$89.99')
  await expect(page.locator('body')).toContainText('$21.99')
  await page.getByLabel('Budget').fill('95')
  await page.getByRole('checkbox', { name: products.polaroid.owned }).check()
  expect(posts).toHaveLength(0)
  await send.click()
  await expect(page.getByRole('heading', { name: 'Gizmo’s findings' })).toBeVisible()
  await expect(page.getByText(/You already have film/)).toBeVisible()
  expect(posts).toEqual([{
    giftId: 'polaroid', budget: 95, haveExtra: true, quoteId: camera.quoteId,
    requestId: expect.stringMatching(/^[a-f\d-]{36}$/),
  }])
  await expect(page.getByText(String(posts[0].requestId).slice(0, 8), { exact: true })).toBeVisible()
})

test('a failed store lookup blocks sending until prices refresh on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  let attempts = 0
  const { posts, send } = await openProducts(page, id => ++attempts === 1 ? undefined : quote(id, 999, 999))
  const refresh = page.getByRole('button', { name: 'Refresh prices' })
  await expect(refresh).toBeEnabled()
  await expect(send).toBeDisabled()
  await refresh.click()
  await expect(send).toBeEnabled()
  expect(attempts).toBe(2)
  expect(posts).toHaveLength(0)
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
})

test('Gizmo automatically turns a sourced callback into a reusable list of missing items', async ({ page }) => {
  const posts: { requestId: string; product: string }[] = []
  await page.route('**/api/routines/batteries', route => {
    if (route.request().method() === 'GET') return route.fulfill({json:{available:true, launcher:'1password'}})
    const data = route.request().postDataJSON()
    posts.push(data)
    return route.fulfill({json:{requestId:data.requestId,status:'accepted'}})
  })
  let ready = false
  await page.route('**/api/routines/results/*', route => {
    const requestId = route.request().url().split('/').at(-1)!
    const result = [requestId.slice(0, 8) + ' | LILLABO', 'BUY | 2 AAA batteries. Sold separately.',
      'CHECK | Train included', 'SOURCE | ' + products.lillabo.url + ' | Product information',
      'SOURCE | javascript:alert(1) | Unsafe link'].join('\n')
    return route.fulfill({ json: ready ? { requestId, status: 'complete', result } : { requestId, status: 'pending' } })
  })
  await page.goto('/batteries/')
  await page.getByRole('button', {name:'Manual search'}).click()
  const search = page.getByRole('button', {name:'Find the manual'})
  const input = page.getByLabel('Product link or description')
  await expect(search).toBeDisabled()
  await input.fill('https://localhost/internal')
  await expect(search).toBeDisabled()
  await page.getByRole('button', {name:'iPhone 15'}).click()
  await expect(input).toHaveValue(/iPhone 15/)
  await expect(search).toBeEnabled()
  await input.fill(products.lillabo.url+'?utm_source=test')
  expect(posts).toHaveLength(0)
  await search.click()
  await expect(page.getByRole('heading', {name:'Waiting for Gizmo…'})).toBeVisible()
  expect(posts).toEqual([{ requestId:expect.any(String), kind:'manual', product:products.lillabo.url }])
  await expect(page.locator('textarea')).toHaveCount(0)
  await expect(page.getByText(posts[0].requestId.slice(0,8))).toBeVisible()
  ready = true
  await expect(page.getByText('Saved in this browser for next time.')).toBeVisible()
  await expect(page.getByRole('heading', {name:'Shopping list ready'})).toBeVisible()
  await expect(page.getByRole('link')).toHaveCount(1)
  await expect(page.getByRole('checkbox')).toHaveCount(1)
  await page.getByRole('checkbox', {name:'2 AAA batteries'}).check()
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button',{name:'Check another product'}).click()
  await expect(search).toBeDisabled()
  await page.getByRole('button', {name:'IKEA LILLABO'}).click()
  await page.getByRole('button', {name:/Use saved manual/}).click()
  await expect(page.getByRole('checkbox', {name:'2 AAA batteries'})).toBeVisible()
  await expect(page.getByText(/No Bot credits used/)).toBeVisible()
  expect(posts).toHaveLength(1)
})

test('a mismatched callback never creates or stores a shopping list', async ({ page }) => {
  let posts = 0
  await page.route('**/api/routines/batteries', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { available: true } })
    const { requestId } = route.request().postDataJSON()
    posts++
    return route.fulfill({ json: { requestId, status: 'accepted' } })
  })
  await page.route('**/api/routines/results/*', route => {
    const requestId = route.request().url().split('/').at(-1)!
    const ref = requestId.startsWith('ffffffff') ? '00000000' : 'ffffffff'
    const result = ref + ' | Train\nBUY | 4 AA batteries\nSOURCE | ' + products.lillabo.url + ' | Contents'
    return route.fulfill({ json: { requestId, status: 'complete', result } })
  })
  await page.goto('/batteries/#manual')
  await page.getByRole('button', { name: 'IKEA LILLABO' }).click()
  await page.getByRole('button', { name: 'Find the manual' }).click()
  await expect(page.getByRole('heading', { name: 'No answer yet' })).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await page.getByRole('button', { name: 'Check another product' }).click()
  await expect(page.getByText(/Saved manuals/)).toHaveCount(0)
  expect(posts).toBe(1)
})

test('returning home stops the previous lookup and keeps an unsourced follow-up out of the library', async ({ page }) => {
  const posts: string[] = []
  await page.route('**/api/routines/batteries', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { available: true } })
    const { requestId } = route.request().postDataJSON()
    posts.push(requestId)
    return route.fulfill({ json: { requestId, status: 'accepted' } })
  })
  let release: () => void
  const delayed = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/routines/results/*', async route => {
    const requestId = route.request().url().split('/').at(-1)!
    const ref = requestId.slice(0, 8)
    const first = requestId === posts[0]
    if (first) await delayed
    const result = first ? ref + ' | LILLABO\nBUY | 2 AAA batteries\nSOURCE | ' + products.lillabo.url + ' | Contents'
      : ref + ' | Camera\nBUY | None\nCHECK | Which model number?'
    await route.fulfill({ json: { requestId, status: 'complete', result } })
  })
  await page.goto('/batteries/#manual')
  await page.getByRole('button', { name: 'IKEA LILLABO' }).click()
  const search = page.getByRole('button', { name: 'Find the manual' })
  const pending = page.waitForRequest('**/api/routines/results/*')
  await search.click()
  await pending
  await page.getByRole('button', { name: 'Batteries Not Included home' }).click()
  await page.getByRole('button', { name: 'Manual search' }).click()
  await page.getByRole('button', { name: 'Polaroid Go' }).click()
  await search.click()
  await expect(page.getByRole('heading', { name: 'Check the model' })).toBeVisible()
  release!()
  await expect(page.getByText('Which model number?')).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await page.getByRole('button', { name: 'Refine product details' }).click()
  await expect(page.getByLabel('Product link or description')).toHaveValue(/Polaroid/)
  await expect(page.getByText(/Saved manuals/)).toHaveCount(0)
  expect(posts).toHaveLength(2)
})
