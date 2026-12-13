import { test, expect } from '@playwright/test'

test('the private connection check does not run Gizmo and a blocked job never polls', async ({ page }) => {
  let checked = false
  let posts = 0
  let polls = 0
  await page.route('**/api/routines/**', route => {
    const req = route.request()
    if (req.url().includes('/results/')) polls++
    if (req.url().endsWith('/team?check=receiver')) {
      checked = true
      return route.fulfill({ json: { available: true, launcher: '1password', connected: true } })
    }
    if (req.method() === 'POST') {
      posts++
      return route.fulfill({ status: 503, json: { requestId: req.postDataJSON().requestId, status: 'disconnected' } })
    }
    return route.fulfill({ json: { available: true, launcher: '1password' } })
  })
  await page.goto('/batteries/')
  const vault = page.getByLabel('1Password Developer Tools')
  await vault.click()
  await expect(page.getByText('Reply tunnel verified')).toBeVisible()
  expect(checked).toBe(true)
  expect(posts).toBe(0)
  await vault.press('Escape')
  await page.getByRole('button', { name: 'Send to Grok Bot' }).click()
  await expect(page.getByRole('heading', { name: 'Reply tunnel unavailable' })).toBeVisible()
  expect(posts).toBe(1)
  expect(polls).toBe(0)
})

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
  await expect(page.locator('.checks b')).toHaveText(['Holly', 'Gizmo', 'Scout'])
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

test('the default red train demo finds all four AAs and waits for approval before checkout', async ({ page }) => {
  const posts: string[] = []
  page.on('request', req => { if (req.method() === 'POST') posts.push(req.url()) })
  await page.route('**/api/routines/**', route => route.fulfill({ json: { available: false, publicDemo: true } }))
  await page.goto('/batteries/')
  await expect(page.getByRole('button', { name: 'Red toy train', pressed: true })).toBeVisible()
  await expect(page.getByLabel('Budget')).toHaveValue('45')
  await page.getByRole('button', { name: 'Check this gift' }).click()
  const activity = page.getByRole('list', { name: 'Grok Bot activity' })
  await expect(activity.locator('b')).toHaveText(['Holly', 'Gizmo', 'Scout'])
  await expect(activity).toContainText('Asking Gizmo to check the manual')
  await expect(activity.getByRole('listitem')).toHaveText([
    /Holly.*Red train for Milo’s track/,
    /Gizmo.*4 AAs sold separately/,
    /Scout.*4 AA batteries for \$6 · \$44 total/,
    /Starry.*Track guide ready/,
  ], { timeout: 8000 })
  await page.getByRole('button', { name: 'Show results' }).click()
  await expect(page.getByRole('heading', { name: '4 AA batteries' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText('$1 left')
  await expect(page.getByRole('button', { name: 'View packing list' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Add to packing list' }).click()
  await expect(page.getByText('Scout added the red train and four AAs. Pickup Dec 24.')).toBeVisible()
  await page.getByRole('button', { name: 'View packing list' }).click()
  await page.getByRole('button', { name: 'Send to Purchaser' }).click()
  const cart = page.getByRole('dialog')
  await expect(cart).toContainText('Scout')
  await cart.getByRole('button', { name: 'Compare locally' }).click()
  await expect(cart).toContainText('Red toy train')
  await expect(cart).toContainText('4 AA batteries')
  await expect(cart).toContainText('$44.00')
  await cart.getByRole('button', { name: 'Confirm checkout' }).click()
  await expect(cart).toContainText('No payment or shipment')
  expect(posts).toEqual([])
})

test('a missing accessory changes the budget and packing list', async ({ page }) => {
  await page.goto('/batteries/')
  await page.getByRole('spinbutton', { name: 'Budget' }).fill('40')
  await page.getByRole('button', { name: 'Check this gift' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(3)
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
