import assert from 'node:assert/strict'
import test from 'node:test'
import { createMailbox, seedCoffee } from '../server/agentMail.ts'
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
  assert.equal(await seedCoffee(config), 0)
  assert.equal(messages.length, 1)
})

test('verified coffee purchases expire, stay separate from bicycle history and suppress a second frother', async t => {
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
  assert.equal(mailbox.coffeeHistory(initial.snapshotId), undefined)
  messages.push(coffee, coffee)
  const current = await mailbox.refresh(true)
  assert.notEqual(current.snapshotId, initial.snapshotId)
  assert.deepEqual(current.coffeeItems, ['Coffee maker'])
  assert.deepEqual(current.railwayItems, ['Wooden train track', 'Railway bridge'])
  assert.deepEqual(mailbox.history(current.snapshotId), ['Bicycle', 'Bike light'])
  assert.deepEqual(mailbox.coffeeHistory(current.snapshotId), ['Coffee maker'])
  assert.equal(mailbox.coffeeHistory(initial.snapshotId), undefined)
  assert.doesNotMatch(JSON.stringify(current), /Private text|agentmail|BNI-/)
  now += 120_000
  assert.equal(mailbox.coffeeHistory(current.snapshotId), undefined)
  const refreshed = await mailbox.refresh(true)
  assert.equal(refreshed.snapshotId, current.snapshotId)
  messages.push(received(frotherOrder))
  const covered = await mailbox.refresh(true)
  assert.notEqual(covered.snapshotId, current.snapshotId)
  assert.deepEqual(covered.coffeeItems, ['Coffee maker', 'Milk frother'])
  assert.equal(mailbox.coffeeHistory(current.snapshotId), undefined)
  assert.equal(mailbox.coffeeHistory(covered.snapshotId), undefined)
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
