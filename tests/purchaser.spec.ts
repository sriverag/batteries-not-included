import { expect, test, type Page } from '@playwright/test'

async function openPurchaser(page: Page, offer: string) {
  const posts: { requestId: string }[] = []
  await page.route('**/api/routines/team', route => route.fulfill({ json: { available: true } }))
  await page.route('**/api/routines/batteries', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { available: false } })
    const body = route.request().postDataJSON()
    posts.push(body)
    return route.fulfill({ json: { requestId: body.requestId, status: 'accepted' } })
  })
  await page.route('**/api/routines/results/*', route => {
    const requestId = new URL(route.request().url()).pathname.split('/').at(-1)!
    if (requestId !== posts[0]?.requestId) return route.fulfill({ status: 404 })
    const result = requestId.slice(0, 8) + ' | CART | ' + offer
    return route.fulfill({ json: { requestId, status: 'complete', result } })
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/batteries/')
  await button('Check this gift').click()
  await button('Show results').click()
  await page.getByLabel('I already have this').check()
  await button('Add to packing list').click()
  await button('View packing list').click()
  await button('Send to Purchaser').click()
  await expect(button('Ask Scout')).toBeVisible()
  expect(posts).toHaveLength(0)
  await button('Ask Scout').click()
  return { button, posts }
}

test('packing list sends only needed items, verifies Scout and waits for mock checkout', async ({ page }) => {
  const { button, posts } = await openPurchaser(page, 'P1')
  const modal = page.getByRole('dialog')
  await expect(modal).toContainText('$38.00')
  await expect(modal).not.toContainText('batteries')
  await expect(modal.locator('textarea')).toHaveCount(0)
  expect(posts).toEqual([{ requestId: expect.any(String), kind: 'purchase', items: ['train'] }])
  await button('Confirm mock checkout').click()
  await expect(modal).toContainText('No payment or shipment')
  expect(posts).toHaveLength(1)
})

test('a mismatched Scout offer only allows explicit local fallback', async ({ page }) => {
  const { button, posts } = await openPurchaser(page, 'P2')
  await expect(page.getByRole('alert')).toContainText('didn’t match')
  await expect(button('Confirm mock checkout')).toHaveCount(0)
  await button('Compare locally instead').click()
  await expect(page.getByRole('dialog')).toContainText('Local comparison')
  await expect(button('Confirm mock checkout')).toBeVisible()
  expect(posts).toHaveLength(1)
})
