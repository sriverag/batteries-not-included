import { test, expect } from '@playwright/test'

test('a Bot receipt is an acknowledgement, never a simulated completion', async ({ page }) => {
  const posts: Record<string, unknown>[] = []
  await page.route('**/api/routines/batteries', async route => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { available: true, launcher: '1password' } })
    }
    const body = route.request().postDataJSON()
    posts.push(body)
    return route.fulfill({ json: { status: 'accepted', requestId: body.requestId } })
  })
  let ready = false
  await page.route('**/api/routines/results/*', route => {
    const requestId = route.request().url().split('/').at(-1)!
    return route.fulfill({ json: ready ? {
      requestId, status: 'complete', result: requestId.slice(0, 8) + ' | Train\n4 AA batteries put you $4 over budget.'
    } : { requestId, status: 'pending' } })
  })
  await page.goto('/batteries/')
  const send = page.getByRole('button', { name: 'Send to Grok Bot' })
  await expect(send).toBeVisible()
  await expect(page.getByText(/Credentials via 1Password/)).toBeVisible()
  await page.getByLabel('Budget').fill('40')
  expect(posts).toHaveLength(0)
  await send.dblclick()
  await expect(page.getByRole('heading', { name: 'Waiting for Gizmo…' })).toBeVisible()
  await expect(page.getByText('The result will appear here automatically.')).toBeVisible()
  expect(posts).toHaveLength(1)
  expect(posts[0]).toEqual({ giftId:'train', budget:40, haveExtra:false, requestId:expect.stringMatching(/^[a-f\d-]{36}$/) })
  await expect(page.getByText(String(posts[0].requestId).slice(0,8))).toBeVisible()
  await expect(page.getByText('Ready to wrap')).toHaveCount(0)
  ready = true
  await expect(page.getByRole('heading', { name: 'Gizmo’s findings' })).toBeVisible()
  await expect(page.getByText(/4 AA batteries put you/)).toBeVisible()
  await page.getByRole('button', { name: 'Back to gifts' }).click()
  await page.getByRole('button', { name: 'Run simulation' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(6)
  expect(posts).toHaveLength(1)
})

test('uncertain webhook delivery still waits for its own callback without retrying', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  let sent = 0
  let ready = false
  await page.route('**/api/routines/results/*', route => {
    const requestId = route.request().url().split('/').at(-1)!
    return route.fulfill({ json: ready ? {
      requestId, status: 'complete', result: requestId.slice(0, 8) + ' | Late train result'
    } : { requestId, status: 'pending' } })
  })
  await page.route('**/api/routines/batteries', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { available: true } })
    sent++
    return route.abort()
  })
  await page.goto('/batteries/')
  await page.getByRole('button', { name: 'Send to Grok Bot' }).click()
  await expect(page.getByRole('heading', { name: 'Delivery unconfirmed' })).toBeVisible()
  await expect(page.getByText(/via 1Password/)).toHaveCount(0)
  await expect(page.getByText(/without sending again/)).toBeVisible()
  ready = true
  await expect(page.getByText(/Late train result/)).toBeVisible()
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Send to Grok Bot' })).toBeVisible()
  expect(sent).toBe(1)
})

test('a missing accessory changes the budget and packing list', async ({ page }) => {
  await page.goto('/batteries/')
  await page.getByRole('spinbutton', { name: 'Budget' }).fill('40')
  await page.getByRole('button', { name: 'Check this gift' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(6)
  await page.getByRole('button', { name: 'Show results' }).click()
  await expect(page.getByRole('heading', { name: '4 AA batteries' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText('$4 over budget')
  const pack = page.getByRole('button', { name: 'Add to packing list' })
  await expect(pack).toBeDisabled()
  await page.getByRole('checkbox', { name: 'I already have this' }).check()
  await expect(page.getByRole('status')).toContainText('$2 left')
  await pack.click()
  await page.setViewportSize({ width: 375, height: 812 })
  for (const gift of ['Instant camera', 'Wired EarPods']) {
    await page.getByRole('button', { name: gift }).click()
    await page.getByRole('button', { name: 'Check this gift' }).click()
    await page.getByRole('button', { name: 'Show results' }).click()
    await pack.click()
  }
  await page.getByRole('button', { name: 'View packing list' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(3)
  await expect(page.getByRole('list')).toContainText('At home')
  await expect(page.getByText('$147', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button', { name: 'Send to Purchaser' })).toBeHidden()
  await expect(page.getByText('$147', { exact: true })).toBeVisible()
  await page.emulateMedia({ media: 'screen' })
  await page.getByRole('button', { name: 'Milo' }).click()
  await page.getByRole('button', { name: 'Edit gift' }).click()
  await page.getByRole('button', { name: 'Remove from list' }).click()
  await page.getByRole('button', { name: 'Packing list (2)' }).click()
  await expect(page.getByText('$109', { exact: true })).toBeVisible()
})
