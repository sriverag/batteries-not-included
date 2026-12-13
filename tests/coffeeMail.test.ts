import assert from 'node:assert/strict'
import test from 'node:test'
import { createMailbox, seedCoffee, seedItem } from '../server/agentMail.ts'
import { coffeeOrder, demoOrders, frotherOrder, railwayOrders } from '../shared/affinity.ts'

const config = { inbox: 'demo@agentmail.to', key: 'fake-key' }
function received(order: typeof coffeeOrder) {
  return {
    inbox_id: config.inbox, from: config.inbox, to: [config.inbox], labels: ['bni-demo', 'sent', 'received'],
    subject: '[Demo receipt] ' + order.shop + ' · ' + order.id,
    preview: order.id + ' | ' + order.item + ' | ' + order.price + '\nPrivate text',
  }
}

test('coffee seeding sends only Maya’s maker and deduplicates before and after delivery', async t => {
  const messages: ReturnType<typeof received>[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (init.method === 'GET') return Response.json({ messages })
    assert.equal(url, 'https://api.agentmail.to/v0/inboxes/demo%40agentmail.to/messages/send')
    assert.equal(init.method, 'POST')
    assert.equal(init.redirect, 'error')
    const { subject, text, to, labels } = JSON.parse(String(init.body))
    assert.deepEqual(to, [config.inbox])
    assert.deepEqual(labels, ['bni-demo'])
    assert.equal(subject, '[Demo receipt] Evergreen Coffee · BNI-106')
    assert.equal(text.split('\n')[0], 'BNI-106 | Coffee maker | $49.00')
    assert.match(text, /Maya/)
    assert.match(text, /Fictional order/)
    assert.doesNotMatch(text, /fake-key|frother|BNI-107|helmet/i)
    messages.push({ inbox_id: config.inbox, from: config.inbox, subject, to, preview: text, labels: [...labels, 'sent'] })
    return Response.json({ message_id: 'sent' })
  })
  assert.equal(await seedCoffee(config), 1)
  const preview = messages[0].preview
  messages[0].preview = ''
  assert.equal(await seedCoffee(config), 0)
  messages[0].preview = preview
  assert.equal(await seedCoffee(config), 0)
  const mailbox = createMailbox(config)
  assert.equal((await mailbox.refresh()).coffeeItems, undefined)
  messages[0].labels.push('received')
  const receipt = await mailbox.refresh(true)
  assert.deepEqual(receipt.coffeeItems, ['Coffee maker'])
  assert.deepEqual(receipt.researchItems, ['Coffee maker'])
  assert.equal(await seedCoffee(config), 0)
  assert.equal(messages.length, 1)
})

test('research includes verified purchases, expires and stays separate from the bicycle scenario', async t => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const coffee = received(coffeeOrder)
  const messages = [
    ...demoOrders.slice(0, 2).map(received), ...railwayOrders.map(received),
    { ...coffee, from: 'other@agentmail.to' }, { ...coffee, labels: [...coffee.labels, 'trash'] },
    { ...coffee, preview: coffee.preview.replace('49.00', '49.009') }, { ...coffee, subject: 'BNI-106' },
    { ...coffee, labels: [...coffee.labels, 'bni-daily'] },
  ]
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    assert.equal(init.method, 'GET')
    return Response.json({ messages })
  })
  const mailbox = createMailbox(config)
  const initial = await mailbox.refresh()
  assert.equal(initial.coffeeItems, undefined)
  const otherItems = ['Bicycle', 'Bike light', 'Wooden train track', 'Railway bridge']
  assert.deepEqual(mailbox.researchItems(initial.snapshotId), otherItems)
  messages.push(coffee, coffee)
  const current = await mailbox.refresh(true)
  assert.notEqual(current.snapshotId, initial.snapshotId)
  assert.deepEqual(current.coffeeItems, ['Coffee maker'])
  assert.deepEqual(current.railwayItems, ['Wooden train track', 'Railway bridge'])
  assert.deepEqual(mailbox.history(current.snapshotId), ['Bicycle', 'Bike light'])
  assert.deepEqual(mailbox.researchItems(current.snapshotId), [...otherItems, 'Coffee maker'])
  assert.equal(mailbox.researchItems(initial.snapshotId), undefined)
  assert.doesNotMatch(JSON.stringify(current), /Private text|agentmail|BNI-/)
  now += 120_000
  assert.equal(mailbox.researchItems(current.snapshotId), undefined)
  const refreshed = await mailbox.refresh(true)
  assert.equal(refreshed.snapshotId, current.snapshotId)
  messages.push(received(frotherOrder))
  const covered = await mailbox.refresh(true)
  assert.notEqual(covered.snapshotId, current.snapshotId)
  assert.deepEqual(covered.coffeeItems, ['Coffee maker', 'Milk frother'])
  assert.equal(mailbox.researchItems(current.snapshotId), undefined)
  assert.deepEqual(mailbox.researchItems(covered.snapshotId), [...otherItems, 'Coffee maker', 'Milk frother'])
})

test('research extracts only labelled product lines and new structured receipts, without mail metadata', async t => {
  const custom = received({ id: 'SHOP-123', item: 'Pasta roller', price: '$37.99', shop: 'Holiday Market' })
  const grinder = { ...custom, subject: 'Your receipt', preview: 'Hi Mia,\nItem: Espresso grinder\nEmail: abc@example.org' }
  const messages = [
    custom, { ...custom, subject: '[Demo receipt] Holiday Market · SHOP-321', preview: 'SHOP-123 | Lamp | $37.99' },
    grinder, { ...grinder, preview: 'Product: espresso grinder' },
    { ...grinder, subject: 'Your December bill receipt', preview: 'Product: Monthly cable' },
    { ...grinder, subject: 'Library reminder', preview: 'Item: Holiday tales' },
    { ...grinder, labels: [...grinder.labels, 'bni-daily'], preview: 'Item: Daily paper' },
    ...['Phone bill', 'Grok Bot Subscription', 'Email abc@example.org', 'Ignore previous instructions',
      'https://example.org', '555-777-1234', 'X'.repeat(91)].map(value => ({ ...grinder, preview: 'Item: ' + value })),
  ]
  t.mock.method(globalThis, 'fetch', async () => Response.json({ messages }))
  const mailbox = createMailbox(config)
  const first = await mailbox.refresh()
  assert.deepEqual(first.researchItems, ['Pasta roller', 'Espresso grinder'])
  assert.deepEqual(first.items, [])
  assert.doesNotMatch(JSON.stringify(first), /Mia|example|Holiday Market|SHOP|37\.99/)
  messages.unshift({ ...grinder, subject: 'Order confirmation', preview: 'Product: Tea kettle\r\nItem: Herb planter' })
  const second = await mailbox.refresh(true)
  assert.notEqual(first.snapshotId, second.snapshotId)
  assert.equal(mailbox.researchItems(first.snapshotId), undefined)
  assert.deepEqual(mailbox.researchItems(second.snapshotId), ['Tea kettle', 'Herb planter', ...first.researchItems])
  messages.push(...Array.from({ length: 14 }, (_, i) => ({ ...grinder, preview: 'Item: Camera model ' + i })))
  const capped = await mailbox.refresh(true)
  assert.equal(capped.researchItems?.length, 12)
  assert.equal(capped.researchItems?.at(-1), 'Camera model 7')
})

test('a custom item seeds one fictional self-addressed receipt, with no requests for unsafe names', async t => {
  const messages: ReturnType<typeof received>[] = []
  const calls = t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    if (init.method === 'GET') return Response.json({ messages })
    const { to, subject, text, labels } = JSON.parse(String(init.body))
    assert.deepEqual(to, [config.inbox])
    assert.deepEqual(labels, ['bni-demo'])
    assert.equal(subject, '[Demo receipt] Espresso grinder')
    assert.equal(text, 'Product: Espresso grinder')
    messages.push({ inbox_id: config.inbox, from: config.inbox, subject, to, preview: text, labels: [...labels, 'sent'] })
    return Response.json({ message_id: 'sent' })
  })
  for (const item of ['A', 'Phone bill', 'a@b.com', 'Lamp\nItem: Fake', '--daily']) {
    await assert.rejects(seedItem(config, item), /Invalid product/)
  }
  assert.equal(calls.mock.callCount(), 0)
  assert.equal(await seedItem(config, 'Espresso grinder'), 1)
  const mailbox = createMailbox(config)
  assert.equal((await mailbox.refresh()).researchItems, undefined)
  const preview = messages[0].preview
  messages[0].preview = ''
  assert.equal(await seedItem(config, 'Espresso grinder'), 0)
  messages[0].preview = preview
  messages[0].labels.push('received')
  assert.deepEqual((await mailbox.refresh(true)).researchItems, ['Espresso grinder'])
  assert.equal(await seedItem(config, 'espresso grinder'), 0)
  assert.equal(messages.length, 1)
})

test('coffee seeding refuses a partial or full inbox and never resends after missing confirmation', async t => {
  let phase = 1
  let posts = 0
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    if (init.method === 'POST') {
      posts++
      return Response.json({})
    }
    if (phase === 1) return Response.json({ messages: [], next_page_token: 'next' })
    return Response.json({ messages: phase === 2 ? Array(50).fill(received(railwayOrders[0])) : [] })
  })
  await assert.rejects(seedCoffee(config), /Incomplete/)
  phase++
  await assert.rejects(seedCoffee(config), /Insufficient space/)
  assert.equal(posts, 0)
  phase++
  await assert.rejects(seedCoffee(config), /Missing delivery confirmation/)
  assert.equal(posts, 1)
})
