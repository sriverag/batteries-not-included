import { test, expect, type Page } from '@playwright/test'

const requestId = 'e3a7e0c5-47ba-48c1-b925-b7a37a67874e'
const items = ['Bicycle', 'Bike light']

async function privateHost(page: Page) {
  const changes: unknown[] = []
  const unexpected: string[] = []
  let minutes = 0
  let resultItems: string[] | undefined
  await page.route('**/api/**', route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/api/routines/team/schedule') {
      if (req.method() === 'POST') {
        changes.push(req.postDataJSON())
        minutes = req.postDataJSON().minutes
      }
      return route.fulfill({ json: {
        minutes, status: minutes ? 'watching' : 'off',
        nextCheckAt: minutes ? Date.now() + minutes * 60000 : undefined,
        latest: resultItems && { requestId, items: resultItems, result: 'e3a7e0c5 | HELMET | Confirm the size.' },
      } })
    }
    if (req.method() === 'GET' && path === '/api/routines/team/receipts') {
      return route.fulfill({ json: { snapshotId:'snapshot', checkedAt: Date.now(), items } })
    }
    if (req.method() === 'GET' && ['/api/routines/team','/api/routines/batteries'].includes(path)) {
      return route.fulfill({ json: { available:true, launcher:'1password', agentMail:true } })
    }
    unexpected.push(req.method() + ' ' + path)
    return route.abort()
  })
  await page.goto('/batteries/#team')
  await page.getByRole('button', { name:'Live Grok Bots' }).click()
  return { changes, unexpected, publish: (history: string[]) => { resultItems = history } }
}

test('Holly runs on a chosen interval only after opt-in and reviews a matching result without a second job', async ({ page }) => {
  await page.setViewportSize({ width:350, height:760 })
  await page.clock.install()
  const { changes, unexpected, publish } = await privateHost(page)
  const button = (name: string) => page.getByRole('button', { name, exact:true })
  const panel = page.locator('summary').filter({ hasText: 'Schedule Holly' })
  await panel.click()
  const count = page.getByLabel('Check interval')
  await count.fill('0')
  await expect(button('Start schedule')).toBeDisabled()
  await page.getByLabel('Interval unit').selectOption('hours')
  await count.fill('25')
  await expect(button('Start schedule')).toBeDisabled()
  await count.fill('2')
  expect(changes).toEqual([])
  await button('Start schedule').click()
  await expect(panel).toContainText('Every 2 hours')
  await expect(page.getByText(/Next inbox check/)).toBeVisible()
  await page.getByLabel('Interval unit').selectOption('minutes')
  await count.fill('15')
  await button('Update schedule').click()
  await expect(panel).toContainText('Every 15 minutes')
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  await button('Stop schedule').click()
  await expect(panel).toContainText('Off')
  await panel.click()
  expect(changes).toEqual([{ minutes:120 }, { minutes:15 }, { minutes:0 }])
  publish([...items, 'Bicycle helmet'])
  await page.clock.fastForward(11_000)
  await expect(button('Review Holly’s suggestion')).toHaveCount(0)
  publish(items)
  await page.clock.fastForward(11_000)
  await button('Review Holly’s suggestion').click()
  await expect(page.getByRole('heading', { name:'Frequently bought together' })).toBeVisible()
  expect(unexpected).toEqual([])
})
