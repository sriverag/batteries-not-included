import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMailbox, dailyDelivered, seedDaily, seedReceipts } from '../server/agentMail.ts'
import { demoOrders, railwayOrders } from '../shared/affinity.ts'

const config = { inbox: 'demo@agentmail.to', key: 'fake-key' }

test('verified railway purchases stay local and everyday mail never changes Holly’s snapshot', async t => {
  const receipt = (order: typeof demoOrders[number]) => ({
    inbox_id: config.inbox, labels: ['bni-demo', 'received', 'sent'], from: config.inbox, to: [config.inbox],
    subject: '[Demo receipt] ' + order.shop + ' · ' + order.id,
    preview: order.id + ' | ' + order.item + ' | ' + order.price + '\nPrivate text',
  })
  const messages = demoOrders.slice(0, 2).map(receipt)
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    assert.equal(init.method, 'GET')
    return Response.json({ messages })
  })
  const mailbox = createMailbox(config)
  const first = await mailbox.refresh()
  const [track, bridge] = railwayOrders.map(receipt)
  bridge.labels.push('bni-daily')
  track.labels.push('bni-daily')
  const daily = { ...bridge, preview: 'DAILY-201 | Phone bill' }
  messages.push(track, track, { ...bridge, from: 'other@example.com' }, { ...bridge, labels: track.labels.slice(0,3), preview: 'BNI-105 | Railway bridge | $12.009' },
    { ...daily, to: ['other@example.com'] }, { ...daily, labels: [...daily.labels, 'trash'] },
    ...Array.from({length: 6}, (_, i) => ({ ...daily, subject: i ? 'Daily ' + i : bridge.subject })))
  const partial = await mailbox.refresh(true)
  assert.deepEqual(partial.railwayItems, ['Wooden train track'])
  assert.equal(partial.ignoredDaily, 6)
  messages.push(bridge)
  const result = await mailbox.refresh(true)
  assert.deepEqual(result, { snapshotId: first.snapshotId, checkedAt: result.checkedAt, items: ['Bicycle', 'Bike light'],
    researchItems: ['Bicycle', 'Bike light'],
    railwayItems: ['Wooden train track', 'Railway bridge'], ignoredDaily: 6 })
  assert.deepEqual(mailbox.history(first.snapshotId), ['Bicycle', 'Bike light'])
})

test('daily seeding sends eight examples once and separates outgoing mail from delivery', async t => {
  const messages: { labels: string[] }[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    if (init.method === 'GET') return Response.json({ messages })
    const data = JSON.parse(String(init.body))
    assert.deepEqual(data.to, [config.inbox])
    assert.deepEqual(data.labels, ['bni-demo', 'bni-daily'])
    assert.doesNotMatch(data.text, /helmet|fake-key/i)
    messages.push({ ...data, inbox_id: config.inbox, from: config.inbox, preview: data.text, labels: [...data.labels, 'sent'] })
    return Response.json({ message_id: 'test' })
  })
  assert.equal(await seedDaily(config), 8)
  assert.equal(await seedDaily(config), 0)
  assert.equal(await dailyDelivered(config), false)
  messages.forEach(m => m.labels.push('received'))
  assert.equal(await dailyDelivered(config), true)
  const result = await createMailbox(config).refresh()
  assert.deepEqual(result.items, [])
  assert.equal(result.ignoredDaily, 6)
  assert.deepEqual(result.railwayItems, ['Wooden train track', 'Railway bridge'])
})

test('receipt seeding sends only missing demo orders, to the configured inbox itself', async t => {
  const messages: { labels: string[] }[] = []
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(init.redirect, 'error')
    if (init.method === 'GET') return Response.json({ messages })
    assert.equal(url, 'https://api.agentmail.to/v0/inboxes/demo%40agentmail.to/messages/send')
    const data = JSON.parse(String(init.body))
    assert.deepEqual(data.to, [config.inbox])
    assert.deepEqual(data.labels, ['bni-demo'])
    assert.match(data.text, /Fictional order/)
    assert.doesNotMatch(data.text, /fake-key/i)
    if (messages.length < 2) assert.doesNotMatch(data.text, /helmet/i)
    messages.push({ ...data, inbox_id: config.inbox, from: config.inbox, preview: data.text, labels: [...data.labels,'sent'] })
    return Response.json({ message_id: 'test' })
  })
  assert.equal(await seedReceipts(config), 2)
  assert.equal(await seedReceipts(config), 0)
  assert.deepEqual((await createMailbox(config).refresh()).items, [])
  messages.forEach(m => m.labels.push('received'))
  const mailbox = createMailbox(config)
  const [a, b] = await Promise.all([mailbox.refresh(), mailbox.refresh()])
  assert.deepEqual(a.items, ['Bicycle', 'Bike light'])
  assert.deepEqual(a, b)
  assert.equal(mock.mock.callCount(), 6)
  assert.equal(await seedReceipts(config, true), 1)
  messages[2].labels.push('received')
  assert.deepEqual((await createMailbox(config).refresh()).items, ['Bicycle', 'Bike light', 'Bicycle helmet'])
})

test('unknown delivery, partial reads and access errors never retry a send or publish partial receipts', async t => {
  let forbidden = true
  const mock = t.mock.method(globalThis, 'fetch', async () => forbidden ?
    new Response('private error', { status: 403 }) : Response.json({ messages: [], next_page_token: 'another' }))
  await assert.rejects(seedReceipts(config), { message: 'AgentMail returned HTTP 403' })
  forbidden = false
  await assert.rejects(seedReceipts(config), /Incomplete/)
  await assert.rejects(createMailbox(config).refresh(), /Incomplete/)
  assert.equal(mock.mock.callCount(), 3)
})
