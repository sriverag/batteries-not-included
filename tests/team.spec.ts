import { expect, test, type Page } from '@playwright/test'
import { products } from '../shared/products'

const answers: Record<string, string> = {
  holly: ' | HELMET | Check helmet size',
  scout: ' | CART | T1,H1',
  manual: ' | LILLABO\nBUY | 2 AAA batteries\nSOURCE | ' + products.lillabo.url + ' | Info',
}
async function openTeam(page: Page, baseURL: string, options: {
  replies?: Record<string, string>
  uncertain?: boolean
  pending?: boolean
} = {}) {
  const posts: { requestId: string; kind: string }[] = []
  const unexpected: string[] = []
  const polls = new Set<string>()
  await page.route('**/*', route => {
    const req = route.request()
    const { origin, pathname } = new URL(req.url())
    if (origin === new URL(baseURL).origin) {
      if (req.method() === 'GET') {
        if (['/api/routines/batteries', '/api/routines/team'].includes(pathname)) {
          return route.fulfill({ json: { available: true, launcher: '1password' } })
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
  await button('Confirm mock checkout').click()
  await button('Ask Gizmo').click()
  await expect(done).toBeVisible()
  await expect(page.locator('body')).toContainText('AAA')
  await button('Start over').click()
  await expect(button('Ask Holly')).toBeVisible()
  expect(posts).toEqual([])
  expect(unexpected).toEqual([])
})

test('live answers arrive automatically, but fit and mock checkout wait for the shopper', async ({ page, baseURL }) => {
  const { posts, unexpected, button, done } = await openTeam(page, baseURL!)
  await expect(page.getByRole('link', { name: 'Watch the Christmas demo' })).toHaveAttribute('href', '#story')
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
  await button('Confirm mock checkout & ask Gizmo').click()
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
  const cached = button('Confirm mock checkout & use saved manual')
  await expect(cached).toBeVisible()
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
  await cached.click()
  await expect(done).toBeVisible()
  await expect(page.locator('body')).toContainText('From your manual library')
  expect(posts).toHaveLength(5)
  expect(unexpected).toEqual([])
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
  await expect(button('Confirm mock checkout & ask Gizmo')).toHaveCount(0)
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
