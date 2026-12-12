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

test('all five Christmas films play, seek and download without starting a paid job', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const posts: string[] = []
  page.on('request', req => { if (req.method() === 'POST') posts.push(req.url()) })
  await page.goto('/batteries/')
  await page.getByRole('button', { name: /How does it work/ }).click()
  const video = page.locator('video')
  await expect(video).toHaveJSProperty('paused', true)
  const choices = page.getByRole('group', { name: 'Choose a film' }).getByRole('button')
  await expect(choices).toHaveCount(5)
  const films = [['red-train', 82], ['holly', 15], ['gizmo', 15], ['scout', 15], ['setup', 72]] as const
  for (const [index, [id, duration]] of films.entries()) {
    await choices.nth(index).click()
    const path = '/batteries/films/' + id
    await expect(video).toHaveAttribute('src', path + '.mp4')
    await expect(page.getByRole('link', { name: /Download/ })).toHaveAttribute('href', path + '.mp4')
    await expect(video.locator('track')).toHaveAttribute('src', path + '.vtt')
    await expect.poll(() => video.evaluate(v => (v as HTMLVideoElement).currentTime)).toBeGreaterThan(0)
    await expect(video).toHaveJSProperty('duration', duration)
    await video.evaluate((v, t) => {
      const player = v as HTMLVideoElement
      player.pause()
      player.textTracks[0].mode = 'showing'
      player.currentTime = t - 2
    }, duration)
    await expect.poll(() => video.evaluate(v => (v as HTMLVideoElement).textTracks[0].cues?.length ?? 0)).toBeGreaterThan(2)
    await expect(video).toHaveJSProperty('seeking', false)
    await expect(video).toHaveJSProperty('currentTime', duration - 2)
  }
  await page.getByRole('button', { name: 'Try the red train' }).click()
  await expect(page.getByLabel('Budget')).toHaveValue('45')
  await expect(page.getByRole('button', { name: 'Red toy train' })).toHaveAttribute('aria-pressed', 'true')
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
