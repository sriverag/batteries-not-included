import { test, expect, type Locator } from '@playwright/test'

test.use({ viewport: { width: 320, height: 760 }, reducedMotion: 'reduce' })

// A range around the actual text node gives us one rectangle per displayed
// line, independently of the outer button's padding and minimum height.
async function expectFirstLine(row: Locator, wrapped = true) {
  await expect(row).toBeVisible()
  const { offset, lines } = await row.evaluate(async element => {
    await document.fonts.ready
    const icon = element.querySelector(':scope > :is(svg, .spinner, input)')!.getBoundingClientRect()
    const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    let node = text.nextNode()
    while (node && !node.textContent?.trim()) node = text.nextNode()
    const range = document.createRange()
    range.selectNodeContents(node!)
    const boxes = Array.from(range.getClientRects()).filter(rect => rect.width > 0)
    const first = boxes[0]
    return {
      offset: Math.abs(icon.y + icon.height / 2 - first.y - first.height / 2),
      lines: boxes.length,
    }
  })
  if (wrapped) expect(lines).toBeGreaterThan(1)
  expect(offset).toBeLessThan(2.5)
}

test('the waiting spinner lines up with the first line on a narrow phone', async ({ page }) => {
  await page.route('**/api/routines/**', route => {
    const req = route.request()
    if (req.method() === 'POST') {
      return route.fulfill({ json: { status: 'accepted', requestId: req.postDataJSON().requestId } })
    }
    if (req.url().includes('/results/')) {
      return route.fulfill({ json: { status: 'pending', requestId: req.url().split('/').at(-1) } })
    }
    return route.fulfill({ json: { available: true } })
  })
  await page.goto('/batteries/#team')
  await page.getByRole('button', { name: 'Live Grok Bots' }).click()
  await page.getByRole('button', { name: 'Ask Holly' }).click()
  await expectFirstLine(page.locator('.team-wait'))
  await page.getByRole('button', { name: 'Batteries Not Included home' }).click()
  await page.getByRole('button', { name: 'Send to Grok Bot' }).click()
  await expectFirstLine(page.locator('[role=status] p:has(.spinner)'))
})

test('wrapped manual steps, shopping links, buttons and receipt rows keep icons beside line one', async ({ page }) => {
  await page.route('**/api/routines/batteries/products/*', route => route.fulfill({ json: {
    giftId: 'lillabo', quoteId: 'mock', checkedAt: new Date().toISOString(),
    gift: { cents: 999, inStock: true }, extra: { cents: 999, inStock: true },
  } }))
  await page.goto('/batteries/#manual')
  await expectFirstLine(page.locator('.manual-steps li').nth(1))
  await page.getByRole('button', { name: 'Real products' }).click()
  await expect(page.getByText('$19.98')).toBeVisible()
  await expectFirstLine(page.getByRole('link', { name: /LADDA/ }))
  await page.getByRole('button', { name: 'Demo gifts' }).click()
  await page.getByRole('button', { name: 'Check this gift' }).click()
  await expectFirstLine(page.locator('.checks li').first(), false)
  await page.getByRole('button', { name: 'Show results' }).click()
  await page.setViewportSize({ width: 270, height: 760 })
  await expectFirstLine(page.getByRole('button', { name: 'Add to packing list' }))
  await page.setViewportSize({ width: 320, height: 760 })
  await page.goto('/batteries/#story')
  await expectFirstLine(page.locator('.story-line').first(), false)
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
})

test('the demo icon and duration align with the first line on phones and desktops', async ({ page }) => {
  await page.goto('/batteries/')
  const button = page.getByRole('button', { name: /How does it work\?/ })
  await expect(button.locator('small')).toHaveText('0:24')
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await expectFirstLine(button, false)
    const offset = await button.evaluate(element => {
      const range = document.createRange()
      range.selectNodeContents(element.querySelector('span')!)
      const first = range.getClientRects()[0]
      range.selectNodeContents(element.querySelector('small')!)
      const duration = range.getBoundingClientRect()
      return Math.abs(duration.y + duration.height / 2 - first.y - first.height / 2)
    })
    expect(offset, 'duration at ' + width + 'px').toBeLessThan(2.5)
  }
})
