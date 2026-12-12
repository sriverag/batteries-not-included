import { expect, test, type Page } from '@playwright/test'

const catalog = {
  catalogId: 'c7679c65-0d14-4979-a632-459964e90f44',
  items: Array.from({ length: 7 }, (_, i) => ({
    id: i + 9, title: 'Portable drive ' + (i + 9) + (i === 4 ? ' · Extra storage for every photo from Christmas morning' : ''), cents: 1000 + i,
  })),
}

async function shop(page: Page, options: { live?: boolean; expired?: boolean; wrong?: boolean } = {}) {
  const asks: { requestId: string }[] = []
  const carts: unknown[] = []
  await page.route('**/api/routines/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/routines/store') {
      if (request.method() === 'GET') return route.fulfill({ json: catalog })
      carts.push(request.postDataJSON())
      return options.expired ? route.fulfill({ status: 410, json: { status: 'expired' } }) :
        route.fulfill({ json: { cartId: 44 } })
    }
    if (path === '/api/routines/batteries' && request.method() === 'POST') {
      const job = request.postDataJSON()
      asks.push(job)
      return route.fulfill({ json: { requestId: job.requestId, status: 'accepted' } })
    }
    if (path.startsWith('/api/routines/results/')) {
      const requestId = path.split('/').at(-1)!
      const result = requestId.slice(0, 8) + ' | CART | ' + (options.wrong ? 'F13,F10' : 'F13,F9')
      return route.fulfill({ json: { requestId, status: 'complete', result } })
    }
    return route.fulfill({ json: { available: !!options.live } })
  })
  await page.goto('/batteries/#store')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const item = (id: number) => page.getByRole('checkbox', { name: 'Portable drive ' + id })
  await item(13).check()
  await item(9).check()
  return { asks, carts, button, item }
}

test('practice checkout sends only confirmed product IDs and prefills Gizmo without a paid lookup', async ({ page }) => {
  const { asks, carts, button } = await shop(page, { live: true })
  await button('Ask Scout').click()
  const confirm = button('Confirm mock checkout')
  await expect(confirm).toBeVisible()
  await expect(page.getByText('$20.04')).toBeVisible()
  expect(asks).toEqual([{ requestId: expect.any(String), kind: 'store', catalogId: catalog.catalogId, ids: [13, 9] }])
  expect(carts).toEqual([])
  await confirm.click()
  await expect(page.getByRole('heading', { name: 'Mock receipt' })).toBeVisible()
  await expect(page.getByText('Cart #44', { exact: true })).toBeVisible()
  expect(carts).toEqual([{ catalogId: catalog.catalogId, ids: [13, 9] }])
  await button('Prepare manual search for Portable drive 9').click()
  await expect(page.getByLabel('Product link or description')).toHaveValue('Portable drive 9')
  expect(asks).toHaveLength(1)
})

test('local cart limits selection and expires without silently refreshing or retrying', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const { asks, carts, item, button } = await shop(page, { expired: true })
  await expect(button('Ask Scout')).toHaveCount(0)
  const position = await item(13).evaluate(input => {
    const text = input.nextElementSibling!
    const lineHeight = parseFloat(getComputedStyle(text).lineHeight)
    const box = input.getBoundingClientRect()
    const label = text.getBoundingClientRect()
    return { lines: label.height / lineHeight, offset: box.top + box.height / 2 - label.top - lineHeight / 2 }
  })
  expect(position.lines).toBeGreaterThan(1)
  expect(Math.abs(position.offset)).toBeLessThan(1)
  for (const id of [10, 11, 12, 14]) await item(id).check()
  await expect(item(15)).toBeDisabled()
  await button('Review locally').click()
  expect(carts).toEqual([])
  await button('Confirm mock checkout').click()
  await expect(page.getByRole('alert')).toContainText('Refresh')
  await button('Refresh catalog').click()
  await expect(item(9)).not.toBeChecked()
  await expect(button('Review locally')).toBeDisabled()
  expect(asks).toEqual([])
  expect(carts).toHaveLength(1)
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
})

test('unapproved Scout picks cannot authorize a practice checkout', async ({ page }) => {
  const { asks, carts, button } = await shop(page, { live: true, wrong: true })
  await button('Ask Scout').click()
  await expect(page.getByRole('alert')).toContainText('couldn’t verify')
  await expect(button('Confirm mock checkout')).toHaveCount(0)
  expect(asks).toHaveLength(1)
  expect(carts).toEqual([])
})
