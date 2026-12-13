import { test, expect } from '@playwright/test'
import { products } from '../shared/products'

test('a real product quote reaches Scout only after Gizmo, stock and budget checks', async ({ page }) => {
  const jobs: {kind: string; requestId:string}[] = []
  const quote = { giftId: 'lillabo', quoteId: 'test-quote', checkedAt: new Date().toISOString(),
    gift: { cents: 999, inStock: true }, extra: { cents: 999, inStock: true } }
  await page.route('**/api/routines/**', route => {
    const req = route.request()
    if (req.method() === 'POST') {
      const job = req.postDataJSON()
      jobs.push(job)
      return route.fulfill({json:{status:'accepted', requestId:job.requestId}})
    }
    if (req.url().endsWith('/lillabo')) return route.fulfill({json:quote})
    if (req.url().includes('/results/')) {
      const {requestId,kind} = jobs.at(-1)!
      const result = requestId.slice(0,8) + (kind === 'manual'
        ? ' | IKEA LILLABO\nBUY | 2 x AAA HR03 1.2V\nSOURCE | ' + products.lillabo.url + ' | Batteries sold separately.'
        : ' | CART | L1,L2')
      return route.fulfill({json:{requestId,status:'complete',result}})
    }
    return route.fulfill({json:{available:true, launcher:'1password'}})
  })
  await page.goto('/batteries/#products')
  const button = (name:string) => page.getByRole('button',{name})
  await button('Verify with Gizmo').click()
  await expect(button('Send to Scout')).toBeDisabled()
  expect(jobs).toHaveLength(1)
  await page.getByLabel('Budget').fill('25')
  await button('Send to Scout').click()
  await expect(button('Confirm checkout')).toBeVisible()
  expect(jobs[1]).toEqual({kind:'ikea',budget:25,quoteId:quote.quoteId,manualId:jobs[0].requestId,
    haveExtra:false, requestId:expect.any(String)})
  await expect(page.getByText(/5.02 left/)).toBeVisible()
  await button('Confirm checkout').click()
  await expect(page.getByRole('heading',{name:'Ready to wrap.'})).toBeVisible()
  expect(jobs).toHaveLength(2)
})

test('the public site hands off a selection, never a credential or a paid action', async ({ page }) => {
  await page.route('**/api/routines/**', route => {
    expect(route.request().method()).toBe('GET')
    return route.fulfill({json:route.request().url().endsWith('/lillabo') ? {
      giftId:'lillabo', quoteId:'test',checkedAt:new Date().toISOString(),gift:{cents:999},extra:{cents:999},
    } : {available:false, publicDemo:true}})
  })
  await page.goto('/batteries/#products')
  await page.getByLabel('Budget').fill('25')
  await page.getByRole('button',{name:'Check budget'}).click()
  await expect(page.getByText(/5.02 left/)).toBeVisible()
  await page.getByText('Use live Grok Bots').click()
  await expect(page.getByRole('link',{name:'Continue on this computer'})).toHaveAttribute('href',
    'http://127.0.0.1:5182/batteries/?gift=lillabo&budget=25&owned=0#products')
})

for (const owned of [false, true]) {
  test('coffee recommendation verifies the PRODUKT model and checks out ' + (owned ? 'only the frother' : 'with two AAs and two spares'), async ({ page }) => {
    const jobs: { kind: string; requestId: string }[] = []
    const quote = { giftId: 'produkt', quoteId: 'frother-quote', checkedAt: new Date().toISOString(),
      gift: { cents: 399, inStock: true }, extra: { cents: 999, inStock: !owned } }
    await page.route('**/api/routines/**', route => {
      const req = route.request()
      if (req.method() === 'POST') {
        const job = req.postDataJSON()
        jobs.push(job)
        return route.fulfill({json:{status:'accepted', requestId:job.requestId}})
      }
      if (req.url().endsWith('/produkt')) return route.fulfill({ json: quote })
      if (req.url().includes('/results/')) {
        const { requestId, kind } = jobs.at(-1)!
        const result = requestId.slice(0,8) + (kind === 'manual'
          ? ' | IKEA PRODUKT Milk-frother 303.011.67\nBUY | 2 × AA batteries\nSOURCE | ' + products.produkt.url + ' | Batteries sold separately.'
          : ' | CART | ' + (owned ? 'P1' : 'P1,P2'))
        return route.fulfill({json:{requestId, status:'complete', result}})
      }
      return route.fulfill({json:{available:true, launcher:'1password'}})
    })
    await page.setViewportSize({ width: 320, height: 770 })
    await page.goto('/batteries/?gift=produkt#products')
    const button = (name: string) => page.getByRole('button', { name })
    const slip = page.getByRole('region', { name: 'Store listings' })
    const setup = page.getByRole('region', { name: 'PRODUKT battery setup' })
    await expect(setup.getByRole('listitem')).toHaveCount(3)
    await expect(button('Milk frother')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('Budget')).toHaveValue('15')
    await expect(slip.getByRole('link', { name: 'LADDA AA batteries' })).toHaveAttribute('href', products.strala.extraUrl)
    await expect(slip).toContainText('Subtotal$13.98')
    if (owned) await page.getByRole('checkbox', { name: products.produkt.owned }).check()
    expect(jobs).toHaveLength(0)
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
    await button('Verify with Gizmo').click()
    await expect(button('Send to Scout')).toBeEnabled()
    expect(jobs).toEqual([{ kind: 'manual', product: products.produkt.url, requestId: expect.any(String) }])
    await button('Send to Scout').click()
    await expect(button('Confirm checkout')).toBeVisible()
    expect(jobs[1]).toEqual({ kind: 'ikea', budget: 15, quoteId: quote.quoteId, manualId: jobs[0].requestId,
      haveExtra: owned, requestId: expect.any(String) })
    await expect(page.getByText(owned ? /11.01 left/ : /1.02 left/)).toBeVisible()
    await button('Confirm checkout').click()
    await expect(page.getByText(owned ? /Pack two batteries from home/ : /Pack two batteries with the frother/)).toBeVisible()
    await expect(page.getByText(/No store login, charge or shipment/)).toBeVisible()
    await expect(setup.getByRole('link', { name: /IKEA safety leaflet/ })).toHaveAttribute('href',
      'https://www.ikea.com/us/en/manuals/produkt-milk-frother-black__AA-2347759-1-100.pdf')
    expect(jobs).toHaveLength(2)
  })
}
