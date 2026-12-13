import { expect, test, type Page } from '@playwright/test'

const product = 'Railway starter set'
const source = 'https://www.example.com/track.pdf'
const answer = [
  'BUY | 4 AA batteries',
  'SOURCE | ' + source + ' | Assembly starts on page 2',
  'ASSEMBLY | 1 | Page 5, lower panel | Arrange the track pieces in a circle.',
  'ASSEMBLY | 1 | Fig. 2 | Join the round ends and slots.',
].join('\n')
const guide = {
  product, steps: [
    { action: 'LAY', part: 'Tracks', target: 'Flat surface', instruction: 'Lay out a circle.', location: 'Page 5, lower panel', source },
    { action: 'JOIN', part: 'Round end', target: 'Slot', instruction: 'Fit each end into a slot.', location: 'Fig. 2', source },
  ],
}

async function runManual(page: Page, options: { enabled?: boolean; body?: string; invalid?: boolean } = {}) {
  const calls = { posts: 0, guide: 0 }
  let requestId = ''
  await page.route('**/api/routines/**', route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (req.method() === 'POST') {
      calls.posts++
      const data = req.postDataJSON()
      expect(data).toEqual({ kind: 'manual', product, requestId: expect.any(String) })
      requestId = data.requestId
      return route.fulfill({ json: { requestId, status: 'accepted' } })
    }
    if (path.endsWith('/guide')) {
      expect(path).toBe('/api/routines/results/' + requestId + '/guide')
      calls.guide++
      return route.fulfill({ json: calls.guide === 1 ? { requestId, status: 'pending' } :
        { requestId, status: 'complete', guide: options.invalid ? { ...guide, product: 'Other product' } : guide } })
    }
    if (path.includes('/results/')) return route.fulfill({ json: {
      requestId, status: 'complete', result: requestId.slice(0,8) + ' | ' + product + '\n' + (options.body ?? answer),
    } })
    return route.fulfill({ json: { available: true, starry: options.enabled !== false, launcher: '1password' } })
  })
  await page.goto('/batteries/#manual')
  await page.getByRole('textbox').fill(product)
  const submit = page.getByRole('button', { name: 'Find the manual' })
  await expect(submit).toBeEnabled()
  if (options.enabled !== false) await expect(page.getByText(/one additional Bot request/)).toBeVisible()
  await submit.click()
  await expect(page.getByRole('heading', { name: 'Shopping list ready' })).toBeVisible()
  return calls
}

test('Gizmo shows its list while Bob works and saves the illustrated guide with no second browser POST', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  const calls = await runManual(page)
  await expect(page.getByText(/Bob is drawing/)).toBeVisible()
  await expect(page.getByRole('link', { name: /Open the manual/ })).toHaveAttribute('href', source + '#page=5')
  await page.getByRole('checkbox', { name: /4 AA/ }).check()
  const panel = page.getByRole('region', { name: 'Bob’s assembly guide' })
  await expect(panel.getByText('Step 1 of 2')).toBeVisible()
  await expect(panel.getByRole('img', { name: /Tracks.*Flat surface/ })).toBeVisible()
  const first = panel.getByRole('link', { name: 'Manual · Page 5, lower panel' })
  await expect(first).toHaveAttribute('href', source + '#page=5')
  await panel.getByRole('button', { name: 'Next step' }).click()
  await expect(panel.getByText('Fit each end into a slot.')).toBeVisible()
  await expect(panel.getByRole('link', { name: 'Manual · Fig. 2' })).toHaveAttribute('href', source)
  await expect(page.getByRole('checkbox', { name: /4 AA/ })).toBeChecked()
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  await page.reload()
  await page.getByText(/Saved manuals/).click()
  await page.getByRole('button', { name: /Railway starter set/ }).click()
  await expect(panel.getByText('Step 1 of 2')).toBeVisible()
  await expect(first).toHaveAttribute('href', source + '#page=5')
  await expect(page.getByText(/No Bot credits used/)).toBeVisible()
  expect(calls).toEqual({ posts: 1, guide: 2 })
})

test('a battery-only finding does not request an assembly guide', async ({ page }) => {
  const calls = await runManual(page, { body: answer.split('\nASSEMBLY')[0] })
  await expect(page.locator('.bob-guide,.assembly-notice')).toHaveCount(0)
  expect(calls.guide).toBe(0)
})

test('a host without Bob keeps Gizmo’s assembly source available', async ({ page }) => {
  const disabled = await runManual(page, { enabled: false })
  await expect(page.getByText(/Connect Bob/)).toBeVisible()
  expect(disabled.guide).toBe(0)
})

test('a mismatched guide leaves the shopping list usable', async ({ page }) => {
  await runManual(page, { invalid: true })
  await expect(page.getByText(/guide couldn’t be verified/)).toBeVisible()
  await expect(page.getByRole('link', { name: /Open the manual/ })).toHaveAttribute('href', source + '#page=5')
  await expect(page.getByRole('checkbox', { name: /4 AA/ })).toBeVisible()
  await expect(page.locator('.bob-guide')).toHaveCount(0)
})

test('previously shared assembly links still open Bob’s train guide', async ({ page }) => {
  await page.route('**/api/routines/**', route => route.fulfill({ json: { publicDemo: true, available: false } }))
  await page.goto('/batteries/#starry')
  await expect(page.getByRole('heading', { name: 'Bob’s assembly guide' })).toBeVisible()
  await expect(page.getByText('Step 1 of 3')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('Starry')
})

test('train demo has three illustrated steps and never calls a paid Bot', async ({ page }) => {
  const posts: string[] = []
  page.on('request', req => { if (req.method() === 'POST') posts.push(req.url()) })
  await page.route('**/api/routines/**', route => route.fulfill({ json: { publicDemo: true, available: false } }))
  await page.goto('/batteries/#manual')
  await page.getByRole('link', { name: /Bob/ }).click()
  await expect(page).toHaveURL(/#bob$/)
  const panel = page.getByRole('region', { name: 'Bob’s assembly guide' })
  await expect(panel.getByRole('img', { name: /Curved tracks/ })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Previous' })).toBeDisabled()
  const pdf = '/batteries/manuals/red-train.pdf'
  const manual = await page.request.get(pdf)
  expect(manual.headers()['content-type']).toContain('application/pdf')
  const checkSource = (n: number) => expect(panel.getByRole('link', { name: 'Demo manual · Page ' + n + ' · Figure ' + n }))
    .toHaveAttribute('href', pdf + '#page=' + n)
  for (const width of [1280, 375, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(panel.getByText('Step 1 of 3')).toBeVisible()
    await checkSource(1)
    await panel.getByRole('button', { name: 'Next step' }).click()
    await checkSource(2)
    await expect(panel.getByRole('img', { name: /Round end/ })).toBeVisible()
    await panel.getByRole('button', { name: 'Previous' }).click()
    await checkSource(1)
    await panel.getByRole('button', { name: 'Next step' }).click()
    await panel.getByRole('button', { name: 'Next step' }).click()
    await expect(panel.getByRole('img', { name: /Red train/ })).toBeVisible()
    await checkSource(3)
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
    await panel.getByRole('button', { name: 'Finish' }).click()
    await expect(panel.getByText('Assembly complete.')).toBeVisible()
    await panel.getByText('Demo manual sources by step').click()
    for (const n of [1, 2, 3]) {
      await expect(panel.getByRole('link', { name: 'Step ' + n + ' · Page ' + n })).toHaveAttribute('href', pdf + '#page=' + n)
    }
    await panel.getByRole('button', { name: 'Review' }).click()
  }
  await page.getByRole('button', { name: 'Try the red train' }).click()
  await page.getByRole('button', { name: 'Check this gift' }).click()
  await page.getByRole('button', { name: 'Show results' }).click()
  await page.getByRole('button', { name: /Build the track/ }).click()
  await expect(panel).toBeInViewport()
  await page.getByRole('button', {name:'Instant camera'}).click()
  await page.getByRole('button', { name: 'Check this gift' }).click()
  await page.getByRole('button', { name: 'Show results' }).click()
  await expect(panel).toHaveCount(0)
  expect(posts).toEqual([])
})
