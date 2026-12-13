import { test, expect, type Page } from '@playwright/test'
import { products } from '../shared/products'

async function publicHost(page: Page) {
  const botPosts: string[] = []
  await page.route('**/api/routines/**', route => {
    const request = route.request()
    if (request.url().endsWith('/store')) {
      return route.fulfill({ json: request.method() === 'GET'
        ? { catalogId: 'test', items: [{ id: 9, title: 'Portable drive', cents: 1999 }] }
        : { cartId: 12 } })
    }
    if (request.method() === 'POST') botPosts.push(request.url())
    return route.fulfill({ json: { available: false, publicDemo: true } })
  })
  return botPosts
}

test('public examples show sourced essentials, remember checks per product and never dispatch a Bot', async ({ page }) => {
  const botPosts = await publicHost(page)
  await page.goto('/batteries/#manual')
  const panel = page.getByRole('tabpanel')
  await expect(panel).toContainText('Example')
  await expect(panel).not.toContainText('REF')
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Find the manual' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /private host/ })).toHaveAttribute('href', /github\.com\/sriverag\/batteries-not-included/)
  await expect(panel.getByRole('link', { name: /safety instructions/ })).toHaveAttribute('href', /ikea\.com.*\.pdf$/)

  await page.setViewportSize({ width: 320, height: 770 })
  for (const [id, label, need] of [
    ['lillabo', 'IKEA LILLABO', /2 × AAA/],
    ['apple', 'iPhone 18 Pro', /20W USB-C Power Adapter/],
    ['polaroid', 'Polaroid Flip', /Color i-Type Film/],
    ['strala', 'IKEA STRÅLA', /3 × AA/],
    ['produkt', 'IKEA PRODUKT', /2 × AA/],
  ] as const) {
    const tab = page.getByRole('tab', { name: label })
    await tab.click()
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    await expect(panel).toContainText(products[id].box)
    await expect(panel).toContainText(products[id].fit)
    for (const url of [products[id].url, products[id].extraUrl]) {
      await expect(panel.locator('a[href="' + url + '"]')).toBeVisible()
    }
    const check = panel.getByRole('checkbox', { name: need })
    await expect(check).not.toBeChecked()
    await check.check()
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  }
  await expect(page.getByRole('region', { name: 'PRODUKT battery setup' })).toBeVisible()
  await page.getByRole('tab', { name: 'IKEA PRODUKT' }).press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'IKEA LILLABO' })).toBeFocused()
  await expect(panel.getByRole('checkbox', { name: /2 × AAA/ })).toBeChecked()
  expect(botPosts).toEqual([])
})

test('a public store pick without a matching manual is never replaced with a different product', async ({ page }) => {
  const botPosts = await publicHost(page)
  await page.goto('/batteries/#store')
  await page.getByRole('checkbox', { name: 'Portable drive' }).check()
  await page.getByRole('button', { name: 'Review locally' }).click()
  await page.getByRole('button', { name: 'Confirm checkout' }).click()
  await page.getByRole('button', { name: 'Prepare manual search for Portable drive' }).click()
  const panel = page.getByRole('tabpanel')
  await expect(panel).toContainText('Portable drive')
  await expect(panel).toContainText('no saved example')
  await expect(panel.getByRole('checkbox')).toHaveCount(0)
  await page.getByRole('tab', { name: 'Polaroid Flip' }).click()
  await expect(panel).toContainText(products.polaroid.box)
  await page.getByRole('tab', { name: 'Your store pick' }).click()
  await expect(panel).toContainText('Portable drive')
  expect(botPosts).toEqual([])
})
