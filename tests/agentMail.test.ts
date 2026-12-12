import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMailbox, seedReceipts } from '../server/agentMail.ts'

const config = { inbox: 'demo@agentmail.to', key: 'fake-key' }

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
