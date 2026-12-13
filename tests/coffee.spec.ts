import { test, expect, type Page } from '@playwright/test'
import { products } from '../shared/products'

const frother = 'GIFT | IKEA PRODUKT milk frother | This handheld frother makes a latte possible with a coffee maker. | ' + products.produkt.url

async function coffeeDemo(page: Page, options: {
  researchItems?: string[]; hollyAnswer?: string; publicDemo?: boolean; route?: '#coffee' | '#ideas'
} = {}) {
  const { researchItems, hollyAnswer = frother, publicDemo, route: view = '#coffee' } = options
  const jobs: { kind: string; requestId: string }[] = []
  const answers: Record<string, string> = {
    research: hollyAnswer,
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
      return route.fulfill({ json: { snapshotId: 'coffee-snapshot', checkedAt: Date.now(), items: [], researchItems } })
    }
    if (pathname.endsWith('/produkt')) return route.fulfill({ json: {
      giftId: 'produkt', quoteId: 'test-quote', checkedAt: new Date().toISOString(),
      gift: { cents: 399, inStock: true }, extra: { cents: 999, inStock: true },
    } })
    if (pathname.includes('/results/')) {
      const { requestId, kind } = jobs.find(job => pathname.endsWith('/' + job.requestId))!
      return route.fulfill({ json: { status: 'complete', requestId, result: requestId.slice(0, 8) + ' | ' + answers[kind] } })
    }
    return route.fulfill({ json: publicDemo ? { publicDemo: true, available: false }
      : { available: true, agentMail: true, launcher: '1password' } })
  })
  await page.goto('/batteries/' + view)
  return { jobs, receiptReads: () => receipts, pairing: page.getByRole('link', { name: publicDemo ? /Check the frother/ : /Check prices & extras/ }) }
}

test('one private receipt leads to a Holly suggestion, a Gizmo check and a Scout cart', async ({ page }) => {
  const { jobs, pairing } = await coffeeDemo(page, { researchItems: ['Coffee maker'] })
  await expect(page.getByRole('button', { name: 'Ask Holly' })).toBeEnabled()
  await expect(pairing).toBeHidden()
  expect(jobs).toHaveLength(0)
  await page.getByRole('button', { name: 'Ask Holly' }).click()
  await expect(page.getByText(/This handheld frother/)).toBeVisible()
  await expect(page.getByRole('main')).toContainText('IKEA PRODUKT milk frother')
  expect(jobs).toEqual([{ kind: 'research', snapshotId: 'coffee-snapshot', requestId: expect.any(String),
    purchase: 'Coffee maker', budgetUsd: 15 }])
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

test('Holly can research another receipt and send a new product URL to the manual form without submitting', async ({ page }) => {
  const { jobs, pairing } = await coffeeDemo(page, {
    route: '#ideas', researchItems: ['Espresso grinder', 'Records'],
    hollyAnswer: 'GIFT | Record brush | A soft brush removes dust from vinyl. | https://example.com/brush',
  })
  await expect(page.getByRole('radio', { name: /Espresso grinder/ })).toBeChecked()
  await page.getByRole('radio', { name: /Records/ }).check()
  expect(await page.getByText('Records', { exact: true }).evaluate(el => getComputedStyle(el).textDecorationLine)).toBe('none')
  await page.getByRole('button', { name: 'Ask Holly' }).click()
  await expect(page.getByRole('main')).toContainText('Record brush')
  await expect(page.getByText(/soft brush removes dust/)).toBeVisible()
  await expect(pairing).toBeHidden()
  await page.getByRole('button', { name: 'Check with Gizmo' }).click()
  await expect(page.getByRole('textbox', { name: /Product link or description/ })).toHaveValue('https://example.com/brush')
  expect(jobs).toEqual([{ kind: 'research', snapshotId: 'coffee-snapshot', requestId: expect.any(String),
    purchase: 'Records', budgetUsd: 15 }])
})

for (const outcome of [
  { title: 'Holly passed.', researchItems: ['Coffee maker'], hollyAnswer: 'NONE | No suitable gift fits the budget.' },
  { title: 'Already on a receipt.', researchItems: ['Coffee maker', 'Milk frother'], hollyAnswer: frother },
]) {
  test('a skipped recommendation has no product or manual shortcut · ' + outcome.title, async ({ page }) => {
    const { jobs, pairing } = await coffeeDemo(page, outcome)
    await page.getByRole('button', { name: 'Ask Holly' }).click()
    await expect(page.getByText(outcome.title, { exact: true })).toBeVisible()
    await expect(pairing).toBeHidden()
    await expect(page.getByRole('button', { name: 'Check with Gizmo' })).toBeHidden()
    await expect(page.getByRole('link', { name: /frother/i })).toBeHidden()
    expect(jobs.map(job => job.kind)).toEqual(['research'])
  })
}

test('a private mailbox without eligible purchases never substitutes sample data', async ({ page }) => {
  const { jobs, pairing } = await coffeeDemo(page)
  await expect(page.getByText('No eligible receipts yet.', { exact: true })).toBeVisible()
  await expect(pairing).toBeHidden()
  await expect(page.getByText(/Sample recommendation/)).toBeHidden()
  expect(jobs).toHaveLength(0)
})

test('the retailer name in a web suggestion can match the source domain', async ({ page }) => {
  const { jobs } = await coffeeDemo(page, { route: '#ideas', researchItems: ['Coffee maker'],
    hollyAnswer: 'GIFT | Nuvera Descaler Cleaning Solution for Coffee Makers, 8 fl oz | At 4.97 USD on Walmart.com, this descaler removes mineral buildup. | https://www.walmart.com/ip/936839701' })
  await page.getByRole('button', { name: 'Ask Holly' }).click()
  await expect(page.getByRole('heading', { name: /Nuvera Descaler/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Product · www.walmart.com/ })).toHaveAttribute('href', 'https://www.walmart.com/ip/936839701')
  await page.getByRole('button', { name: 'Check with Gizmo' }).click()
  await expect(page.getByRole('textbox', { name: /Product link or description/ })).toHaveValue('https://www.walmart.com/ip/936839701')
  expect(jobs.map(job => job.kind)).toEqual(['research'])
})

test('public coffee sample links to the frother without mailbox or Bot requests', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const { jobs, pairing, receiptReads } = await coffeeDemo(page, { publicDemo: true })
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
