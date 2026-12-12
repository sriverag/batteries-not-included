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
  await expect(button('Confirm mock checkout')).toBeVisible()
  expect(jobs[1]).toEqual({kind:'ikea',budget:25,quoteId:quote.quoteId,manualId:jobs[0].requestId,
    haveExtra:false, requestId:expect.any(String)})
  await expect(page.getByText(/5.02 left/)).toBeVisible()
  await button('Confirm mock checkout').click()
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
