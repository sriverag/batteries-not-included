import { test, expect, type Page } from '@playwright/test'
import { products } from '../shared/products'

async function coffeeDemo(page: Page, coffeeItems?: string[], hollyAnswer?: string) {
  const jobs: { kind: string; requestId: string }[] = []
  const answers: Record<string, string> = {
    coffee: hollyAnswer ?? 'FROTHER | This handheld frother makes a latte possible with Maya’s coffee maker.',
    manual: 'IKEA PRODUKT 303.011.67\nBUY | 2 × AA batteries\nSOURCE | ' + products.produkt.url + ' | Batteries sold separately.',
    ikea: 'CART | P1,P2',
  }
  let receipts = 0
  await page.route('**/api/routines/**', route => {
    const req = route.request()
    const { pathname } = new URL(req.url())
    if (req.method() === 'POST') {
      const job = req.postDataJSON()
      jobs.push(job)
      return route.fulfill({ json: { status: 'accepted', requestId: job.requestId } })
    }
    if (pathname.endsWith('/team/receipts')) {
      receipts++
      return route.fulfill({ json: { snapshotId: 'coffee-snapshot', checkedAt: Date.now(), items: ['Bicycle'], coffeeItems } })
    }
    if (pathname.endsWith('/produkt')) return route.fulfill({ json: {
      giftId: 'produkt', quoteId: 'test-quote', checkedAt: new Date().toISOString(),
      gift: { cents: 399, inStock: true }, extra: { cents: 999, inStock: true },
    } })
    if (pathname.includes('/results/')) {
      const { requestId, kind } = jobs.find(job => pathname.endsWith('/' + job.requestId))!
      return route.fulfill({ json: { status: 'complete', requestId, result: requestId.slice(0, 8) + ' | ' + answers[kind] } })
    }
    return route.fulfill({ json: coffeeItems ? { available: true, agentMail: true, launcher: '1password' }
      : { publicDemo: true, available: false } })
  })
  await page.goto('/batteries/#coffee')
  return { jobs, receiptReads: () => receipts, pairing: page.getByRole('link', { name: /Check the frother/ }) }
}

test('one private receipt leads to a Holly suggestion, a Gizmo check and a Scout cart', async ({ page }) => {
  const { jobs, pairing } = await coffeeDemo(page, ['Coffee maker'])
  const receipt = page.getByRole('region', { name: 'Coffee receipt' })
  await expect(receipt).toContainText('BNI-106')
  await expect(pairing).toBeHidden()
  expect(jobs).toHaveLength(0)
  await page.getByRole('button', { name: 'Ask Holly' }).click()
  await expect(page.getByText(/This handheld frother/)).toBeVisible()
  await expect(receipt).toContainText('3 of 4 fictional coffee maker baskets')
  expect(jobs).toEqual([{ kind: 'coffee', snapshotId: 'coffee-snapshot', requestId: expect.any(String) }])
  await pairing.click()
  await expect(page.getByRole('button', { name: 'Milk frother' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Verify with Gizmo' }).click()
  await page.getByRole('button', { name: 'Send to Scout' }).click()
  await page.getByRole('button', { name: 'Confirm checkout' }).click()
  await expect(page.getByText(/Pack two batteries with the frother/)).toBeVisible()
  await expect(page.getByRole('region', { name: 'PRODUKT battery setup' })).toContainText('Insert two matching AA batteries')
  expect(jobs.slice(1)).toEqual([
    { kind: 'manual', product: products.produkt.url, requestId: expect.any(String) },
    { kind: 'ikea', quoteId: 'test-quote', manualId: jobs[1].requestId, haveExtra: false, budget: 15, requestId: expect.any(String) },
  ])
})

test('a declined gift stays declined and the shopper can choose the sample pairing separately', async ({ page }) => {
  const { jobs, pairing } = await coffeeDemo(page, ['Coffee maker'], 'NONE | The milk frother complements the coffee maker.')
  await page.getByRole('button', { name: 'Ask Holly' }).click()
  await expect(page.getByRole('heading', { name: 'Holly passed.' })).toBeVisible()
  await expect(pairing).toBeHidden()
  await page.getByRole('link', { name: 'Review the frother yourself' }).click()
  await expect(page.getByRole('button', { name: 'Milk frother' })).toHaveAttribute('aria-pressed', 'true')
  expect(jobs.map(job => job.kind)).toEqual(['coffee'])
})

test('Holly skips a duplicate frother and waits for a missing receipt without spending credits', async ({ page }) => {
  const items = ['Coffee maker', 'Milk frother']
  const { jobs, pairing } = await coffeeDemo(page, items)
  await expect(page.getByText(/already a milk frother/)).toBeVisible()
  await expect(pairing).toBeHidden()
  await expect(page.getByRole('button', { name: 'Ask Holly' })).toBeHidden()
  items.length = 0
  await page.getByRole('button', { name: 'Refresh receipts' }).click()
  await expect(page.getByText(/Waiting for Maya’s coffee maker receipt/)).toBeVisible()
  await expect(pairing).toBeHidden()
  expect(jobs).toHaveLength(0)
})

test('public coffee sample links to the frother without mailbox or Bot requests', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const { jobs, pairing, receiptReads } = await coffeeDemo(page)
  await expect(page.getByText(/Sample recommendation/)).toBeVisible()
  await expect(pairing).toHaveAttribute('href', '?gift=produkt#products')
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  await pairing.click()
  await expect(page.getByRole('region', { name: 'Store listings' })).toContainText('Subtotal$13.98')
  await page.getByRole('button', { name: 'Check budget' }).click()
  await page.getByRole('button', { name: 'Review Scout’s sample cart' }).click()
  await page.getByRole('button', { name: 'Confirm simulated checkout' }).click()
  await expect(page.getByRole('heading', { name: 'Ready to wrap.' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'PRODUKT battery setup' })).toBeVisible()
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  expect(receiptReads()).toBe(0)
  expect(jobs).toHaveLength(0)
})
