import { test, expect } from '@playwright/test'

test('the budget comes before the toy selection and art, and survives gift changes', async ({ page }) => {
  await page.goto('/batteries/')
  await expect(page.getByRole('heading', { name: 'Find out what’s missing before you wrap it.' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Batteries Not Included home' })).toBeVisible()
  await expect(page.locator('.struck-not')).toHaveCount(1)
  const budget = page.getByLabel('Budget')
  for (const [width, height] of [[1280, 720], [375, 812], [320, 670]]) {
    await page.setViewportSize({ width, height })
    const box = await budget.boundingBox()
    for (const locator of [page.getByRole('navigation', { name: 'Choose a gift' }), page.locator('figure')]) {
      expect((await locator.boundingBox())!.y).toBeGreaterThan(box!.y + box!.height)
    }
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  }
  await budget.fill('75')
  await page.getByRole('button', { name: 'Instant camera' }).click()
  await expect(budget).toHaveValue('75')
})

test('Christmas replay is seekable, links to the team and never starts a paid job', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const posts: string[] = []
  page.on('request', req => { if (req.method() === 'POST') posts.push(req.url()) })
  await page.goto('/batteries/')
  await page.getByRole('button', { name: /Watch the Christmas demo/ }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.getByRole('button', { name: 'Jump to Scout' }).click()
  await expect(page.getByText(/Bike shop · Sold out/)).toBeVisible()
  await page.getByRole('button', { name: 'Jump to Gizmo' }).click()
  await expect(page.getByRole('link', { name: 'IKEA listing' })).toBeVisible()
  await page.getByRole('slider').press('End')
  await expect(page.getByText('Ready for morning.')).toBeVisible()
  await page.getByRole('button', { name: 'Replay' }).click()
  await page.getByRole('button', { name: 'Back to Gift team' }).click()
  await expect(page.getByRole('button', { name: 'Ask Holly' })).toBeVisible()
  await page.getByRole('button', { name: 'Batteries Not Included home' }).click()
  await expect(page.getByLabel('Budget')).toBeVisible()
  expect(posts).toEqual([])
})

test('public 1Password panel explains the host without claiming active credentials', async ({ page }) => {
  await page.route('**/api/routines/batteries', route => route.fulfill({ json: { available: false, publicDemo: true } }))
  await page.goto('/batteries/')
  const vault = page.getByLabel('1Password Developer Tools')
  await vault.click()
  await expect(page.locator('.vault')).toContainText('public demo runs without keys')
  await expect(page.locator('.vault')).not.toContainText('Credentials loaded')
  await vault.press('Escape')
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
})
