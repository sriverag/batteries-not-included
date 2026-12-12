import { test, expect, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const paid = { status: 'paid', helmet: true, batteries: true, total: 4497 }
const complete = (page: Page) => page.getByRole('heading', { name: /Order complete/i })

async function order(page: Page, available = true) {
  const calls: Record<string, unknown>[] = []
  const verify: Record<string, unknown>[] = []
  const state = { result: paid, reject: false, destination: 'https://checkout.stripe.com/c/pay/cs_test_example' }
  await page.route('**/api/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/routines/checkout/verify') {
      verify.push(request.postDataJSON())
      return state.reject ? route.fulfill({ status: 502, json: { status: 'unverified' } }) : route.fulfill({ json: state.result })
    }
    if (path === '/api/routines/checkout') {
      if (request.method() === 'GET') return route.fulfill({ json: { available } })
      calls.push(request.postDataJSON())
      return route.fulfill({ json: { url: state.destination } })
    }
    return route.fulfill({ json: { available: false } })
  })
  await page.route('https://checkout.stripe.com/**', route => route.fulfill({ contentType:'text/html', body:'Stripe test page' }))
  await page.goto('/batteries/#team')
  await button(page, 'Ask Holly').click()
  await page.getByLabel('Helmet needed, size confirmed').check()
  await button(page, 'Ask Scout').click()
  await button(page, 'Confirm checkout').click()
  await button(page, 'Ask Gizmo').click()
  await button(page, 'Send missing items to Scout').click()
  await button(page, 'Confirm checkout').click()
  const pay = async () => {
    await button(page, 'Pay $44.97 with Stripe').click()
    await expect(page.getByText('Stripe test page')).toBeVisible()
  }
  return { calls, verify, pay, state }
}

test('a local order can finish without any payment calls', async ({ page }) => {
  const { calls, verify } = await order(page, false)
  await expect(page.getByText('Simulated checkout. No charge or shipment.')).toBeVisible()
  await button(page, 'Finish order').click()
  await expect(complete(page)).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.evaluate(() => document.fonts.ready)
  const summary = page.getByRole('region', { name: 'Bot recommendations' })
  await expect(summary).toContainText('$12.96')
  await expect(page.getByText('$44.97', { exact: true })).toBeInViewport({ ratio: 1 })
  await expect(summary).toBeInViewport({ ratio: 1 })
  expect([...calls, ...verify]).toEqual([])
})

test('cancel restores the cart, retry retains the reference and only a verified return completes it', async ({ page }) => {
  const { calls, verify, pay } = await order(page)
  await pay()
  await page.goto('/batteries/?checkout=cancel#team')
  await expect(page.getByText(/Checkout canceled/)).toBeVisible()
  await expect(complete(page)).toHaveCount(0)
  await pay()
  expect(calls).toEqual([{ requestId: expect.any(String), helmet: true, batteries: true }, calls[0]])
  await page.goto('/batteries/?session_id=cs_test_example#team')
  await expect(complete(page)).toBeVisible()
  expect(verify).toEqual([{ sessionId: 'cs_test_example', requestId: calls[0].requestId }])
  await expect(page).toHaveURL(/\/batteries\/#team$/)
})

test('rejects wrong origins, mismatched references, unpaid sessions and incorrect totals', async ({ page }) => {
  const { calls, verify, pay, state } = await order(page)
  const original = state.destination
  state.destination = 'https://checkout.stripe.com.invalid.example/pay'
  await button(page, 'Pay $44.97 with Stripe').click()
  await expect(page.getByText(/Couldn’t open Stripe/)).toBeVisible()
  state.destination = original
  await pay()
  expect(calls[0].requestId).toBe(calls[1].requestId)
  state.reject = true
  await page.goto('/batteries/?session_id=cs_test_unrelated#team')
  await expect(page.getByRole('alert')).toBeVisible()
  state.reject = false
  for (const result of [{ ...paid, total: 1 }, { ...paid, status: 'unpaid' }, { ...paid, helmet: false }]) {
    state.result = result
    await page.reload()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(complete(page)).toHaveCount(0)
    await expect(button(page, 'Finish order')).toHaveCount(0)
  }
  expect(verify).toHaveLength(4)
  expect(calls).toHaveLength(2)
})
