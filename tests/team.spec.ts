import { expect, test, type Page } from '@playwright/test'
import { products } from '../shared/products'

const answers: Record<string, string> = {
  holly: ' | HELMET | Check helmet size',
  scout: ' | CART | T1,H1',
  supplies: ' | CART | B1',
  manual: ' | LILLABO\nBUY | 2 AAA batteries\nSOURCE | ' + products.lillabo.url + ' | Info',
}
async function openTeam(page: Page, baseURL: string, options: {
  replies?: Record<string, string>
  uncertain?: boolean
  pending?: boolean
  inbox?: () => string[] | undefined
  railway?: () => string[]
} = {}) {
  const posts: { requestId: string; kind: string }[] = []
  const unexpected: string[] = []
  const polls = new Set<string>()
  await page.route('**/*', route => {
    const req = route.request()
    const { origin, pathname } = new URL(req.url())
    if (origin === new URL(baseURL).origin) {
      if (req.method() === 'GET') {
        if (pathname === '/api/routines/checkout') return route.fulfill({ json: { available:false } })
        if (['/api/routines/batteries', '/api/routines/team'].includes(pathname)) {
          return route.fulfill({ json: { available: true, launcher: '1password', agentMail: Boolean(options.inbox) } })
        }
        if (pathname === '/api/routines/team/receipts' && options.inbox) {
          const items = options.inbox()
          return items ? route.fulfill({ json: { snapshotId: 'receipt-snapshot', items, checkedAt: Date.now(),
            ...(options.railway && { railwayItems: options.railway(), ignoredDaily: 6 }) } })
            : route.fulfill({ status: 502, json: { status:'unavailable' } })
        }
        if (pathname === '/api/routines/team/schedule' && options.inbox) {
          return route.fulfill({ json: { minutes: 0, status: 'off' } })
        }
        if (pathname.startsWith('/api/routines/results/')) {
          const requestId = pathname.split('/').at(-1)!
          const job = posts.find(post => post.requestId === requestId)
          if (job) {
            if (options.pending || !polls.has(requestId)) {
              polls.add(requestId)
              return route.fulfill({ json: { requestId, status: 'pending' } })
            }
            const result = requestId.slice(0, 8) + (options.replies?.[job.kind] ?? answers[job.kind])
            return route.fulfill({ json: { requestId, status: 'complete', result } })
          }
        }
        if (!pathname.startsWith('/api/')) return route.continue()
      } else if (req.method() === 'POST' && pathname === '/api/routines/batteries') {
        const payload = req.postDataJSON()
        posts.push(payload)
        if (options.uncertain) return route.fulfill({ status: 504, json: { requestId: payload.requestId, status: 'unknown' } })
        return route.fulfill({ json: { requestId: payload.requestId, status: 'accepted' } })
      }
    }
    unexpected.push(req.method() + ' ' + pathname)
    return route.abort()
  })
  await page.goto('/batteries/#team')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const done = page.getByRole('heading', { name: 'Shopping list' })
  return { posts, unexpected, button, done }
}

test('local replay skips a helmet already in the history and never submits a job', async ({ page, baseURL }) => {
  const { posts, unexpected, button, done } = await openTeam(page, baseURL!)
  await page.getByLabel('Helmet already purchased').check()
  await button('Ask Holly').click()
  await expect(page.getByLabel('Helmet needed, size confirmed')).toHaveCount(0)
  await button('Ask Scout').click()
  const ledger = page.getByRole('region', { name: 'Gift ledger' })
  await expect(ledger).toContainText('$9.99')
  await expect(ledger).not.toContainText('Bicycle helmet')
  await button('Confirm checkout').click()
  await button('Ask Gizmo').click()
  await expect(done).toBeVisible()
  await expect(page.locator('body')).toContainText('AAA')
  const haveBatteries = page.getByRole('checkbox', {name: /AAA/})
  await haveBatteries.check()
  await expect(button('Send missing items to Scout')).toHaveCount(0)
  await expect(page.getByRole('heading', {name:'Ready to wrap.'})).toBeVisible()
  await haveBatteries.uncheck()
  await button('Send missing items to Scout').click()
  await expect(ledger).toContainText('LADDA AAA (HR03) 1.2 V')
  await expect(ledger).not.toContainText('locomotive')
  await button('Confirm checkout').click()
  await expect(haveBatteries).toBeChecked()
  await expect(haveBatteries).toBeDisabled()
  await expect(button('Send missing items to Scout')).toHaveCount(0)
  await page.getByText('View Receipt').click()
  await expect(page.locator('.copy details')).toContainText('$19.98')
  await button('Start over').click()
  await expect(button('Ask Holly')).toBeVisible()
  expect(posts).toEqual([])
  expect(unexpected).toEqual([])
})

test('live answers arrive automatically, but fit and mock checkout wait for the shopper', async ({ page, baseURL }) => {
  const { posts, unexpected, button, done } = await openTeam(page, baseURL!)
  await expect(page.getByRole('link', { name: 'How does it work?' })).toHaveAttribute('href', '#story')
  await button('Live Grok Bots').click()
  expect(posts).toHaveLength(0)
  await button('Ask Holly').click()
  await expect(page.getByRole('status')).toContainText('Holly')
  await expect(page.locator('textarea')).toHaveCount(0)
  await page.getByLabel('Helmet needed, size confirmed').check()
  expect(posts).toHaveLength(1)
  expect(posts[0]).toEqual({ kind: 'holly', helmetOwned: false, requestId: expect.any(String) })

  await button('Ask Scout').click()
  await expect(page.getByRole('region', { name: 'Gift ledger' })).toContainText('$34.98')
  expect(posts).toHaveLength(2)
  expect(posts[1]).toEqual({
    kind: 'scout', helmet: true, hollyRef: posts[0].requestId.slice(0, 8), requestId: expect.any(String),
  })
  await button('Confirm checkout & ask Gizmo').click()
  await expect(done).toBeVisible()
  await expect(page.locator('body')).toContainText('Saved in your manual library')
  await expect(page.locator('body')).toContainText('2 AAA batteries')
  expect(posts[2]).toEqual({ kind: 'manual', product: products.lillabo.url, requestId: expect.any(String) })
  expect(posts).toHaveLength(3)

  await button('Start over').click()
  await page.setViewportSize({ width: 375, height: 812 })
  await button('Ask Holly').click()
  await page.getByLabel('Helmet needed, size confirmed').check()
  await button('Ask Scout').click()
  const cached = button('Confirm checkout & use saved manual')
  await expect(cached).toBeVisible()
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  await cached.click()
  await expect(done).toBeVisible()
  await expect(page.locator('body')).toContainText('From your manual library')
  expect(posts).toHaveLength(5)
  await expect(page.getByRole('heading', {name:'Shopping list'})).toBeVisible()
  await button('Send missing items to Scout').click()
  await expect(button('Confirm checkout')).toBeVisible()
  expect(posts[5]).toEqual({requestId: expect.any(String), kind:'supplies', items:['lillabo-aaa']})
  const ledger = page.getByRole('region', {name:'Gift ledger'})
  await expect(ledger).toContainText('$9.99')
  await expect(ledger).not.toContainText(/locomotive|helmet/i)
  await button('Back to shopping list').click()
  await button('Review battery cart').click()
  await button('Confirm checkout').click()
  await page.getByText('View Receipt').click()
  await expect(page.locator('.copy details')).toContainText('$44.97')
  expect(posts).toHaveLength(6)
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  expect(unexpected).toEqual([])
})

test('AgentMail auto-refreshes in live mode, asks once and presents the pairing before Scout', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 350, height: 760 })
  await page.clock.install()
  let reads = 0
  const { button, posts, unexpected } = await openTeam(page, baseURL!, {
    inbox: () => ++reads === 1 ? ['Bicycle'] : ['Bicycle', 'Bike light'],
  })
  await expect(button('Live Grok Bots')).toBeEnabled()
  expect(reads).toBe(0)
  await button('Live Grok Bots').click()
  await expect(page.getByText(/Waiting for the bicycle/)).toBeVisible()
  await expect(button('Ask Holly')).toBeDisabled()
  await page.clock.fastForward(31_000)
  await expect(page.getByText('2 receipts from AgentMail')).toBeVisible()
  await expect(page.getByText(/Firefly Bike Supply/)).toBeVisible()
  await expect(page.getByLabel('Helmet already purchased')).toHaveCount(0)
  expect(posts).toHaveLength(0)
  await button('Ask Holly').click()
  await expect(page.getByRole('heading', { name: 'Frequently bought together' })).toBeVisible()
  expect(posts).toEqual([{ requestId: expect.any(String), kind: 'holly', snapshotId: 'receipt-snapshot' }])
  await expect(page.getByText(/4 of 5 fictional bike orders/)).toBeVisible()
  await expect(page.getByLabel('Helmet needed, size confirmed')).not.toBeChecked()
  await page.getByLabel('Helmet needed, size confirmed').check()
  await expect(page.getByText('Added to basket')).toBeVisible()
  await page.clock.fastForward(31_000)
  expect(reads).toBe(2)
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  expect(unexpected).toEqual([])
})

test('the private railway pairing appears only with both receipts and never runs a Bot', async ({ page, baseURL }) => {
  const railway = ['Wooden train track']
  const { button, posts, unexpected } = await openTeam(page, baseURL!, {
    inbox: () => ['Bicycle', 'Bike light'], railway: () => railway,
  })
  const link = page.getByRole('link', { name: 'Watch the red train demo' })
  await button('Live Grok Bots').click()
  await expect(page.getByText('Wooden train track')).toBeVisible()
  await expect(link).toHaveCount(0)
  railway.push('Railway bridge')
  await button('Refresh').click()
  await expect(page.getByText('4 receipts from AgentMail')).toBeVisible()
  await expect(page.getByText('Railway bridge')).toBeVisible()
  await expect(page.getByText(/Skipped 6 everyday messages/)).toBeVisible()
  await expect(page.getByText(/Local gift idea/)).toBeVisible()
  await expect(link).toHaveAttribute('href', '#story')
  await button('Local replay').click()
  await expect(page.getByText('Railway bridge')).toHaveCount(0)
  expect(posts).toEqual([])
  expect(unexpected).toEqual([])
})

test('mailbox errors never silently select fictional history or trigger Holly', async ({ page, baseURL }) => {
  const { button, posts } = await openTeam(page, baseURL!, { inbox: () => undefined })
  await button('Live Grok Bots').click()
  await expect(page.getByText(/Can’t read AgentMail/)).toBeVisible()
  await expect(button('Ask Holly')).toBeDisabled()
  await button('Use sample purchases').click()
  await expect(button('Ask Holly')).toBeEnabled()
  await expect(page.getByLabel('Helmet already purchased')).toBeVisible()
  expect(posts).toEqual([])
})

test('uncertain submissions only poll, and a sold-out Scout pick blocks checkout', async ({ page, baseURL }) => {
  const { posts, unexpected, button } = await openTeam(page, baseURL!, {
    uncertain: true, replies: { scout: ' | CART | T1,H3' },
  })
  await button('Live Grok Bots').click()
  await button('Ask Holly').click()
  await page.getByLabel('Helmet needed, size confirmed').check()
  await button('Ask Scout').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(button('Confirm checkout & ask Gizmo')).toHaveCount(0)
  expect(posts).toHaveLength(2)
  expect(unexpected).toEqual([])
})

test('starting over cancels waiting without a second paid request', async ({ page, baseURL }) => {
  const { posts, unexpected, button } = await openTeam(page, baseURL!, { pending: true })
  await button('Live Grok Bots').click()
  await button('Ask Holly').click()
  await expect(page.getByRole('status')).toContainText('Holly')
  await button('Start over').click()
  await expect(button('Ask Holly')).toBeVisible()
  await expect(page.locator('textarea')).toHaveCount(0)
  expect(posts).toHaveLength(1)
  expect(unexpected).toEqual([])
})
