import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createHollySchedule } from '../server/hollySchedule.ts'

const bike = ['Bicycle', 'Bike light']
function setup(t: TestContext, initial: string[]) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_000 })
  const state = { items: initial, reads: 0, calls: [] as string[], result: '', offline: false, status: 'accepted' }
  const schedule = createHollySchedule({
    async refresh() {
      state.reads++
      if (state.offline) throw new Error('Unavailable')
      return { items: state.items, snapshotId: String(state.reads), checkedAt: Date.now() }
    },
  }, async (_, id) => {
    state.calls.push(id)
    return state.status
  }, requestId => state.result
    ? { requestId, status: 'complete', result: requestId.slice(0, 8) + ' | ' + state.result }
    : { requestId, status: 'pending' })
  async function tick(ms = 60_000) {
    t.mock.timers.tick(ms)
    await new Promise(resolve => setImmediate(resolve))
  }
  return { state, tick, ...schedule }
}

test('schedule is opt-in, baselines existing orders, and stops without losing the latest result', async t => {
  const { state, tick, configure, snapshot } = setup(t, bike)
  await tick()
  assert.equal(state.reads, 0)
  assert.equal(snapshot().status, 'off')
  const start = await configure(60)
  assert.equal(start.nextCheckAt, Date.now() + 3_600_000)
  await tick(3_600_000)
  assert.equal(state.reads, 2)
  assert.equal(state.calls.length, 0)
  await configure(1)
  state.items = [...bike, 'Bicycle helmet']
  await tick()
  assert.equal(snapshot().status, 'pending')
  assert.deepEqual(state.calls, ['4'])
  state.result = 'NONE | Already purchased'
  await tick(5_000)
  const completed = snapshot().latest
  assert.match(completed!.result!, /NONE/)
  await tick()
  assert.equal(state.calls.length, 1)
  assert.equal((await configure(0)).status, 'off')
  const reads = state.reads
  await tick(7_200_000)
  assert.equal(state.reads, reads)
  assert.deepEqual(snapshot().latest, completed)
})

test('an incomplete baseline can trigger two different baskets but never concurrent or duplicate jobs', async t => {
  const { state, tick, configure, snapshot } = setup(t, [])
  await configure(1)
  state.items = ['Bicycle']
  await tick()
  assert.equal(state.calls.length, 0)
  state.offline = true
  await tick()
  assert.equal(snapshot().status, 'error')
  state.offline = false
  state.items = bike
  state.status = 'unknown'
  await tick()
  await tick()
  state.items = [...bike, 'Bicycle helmet']
  await tick()
  assert.equal(state.calls.length, 1)
  state.result = 'HELMET | Check fit'
  await tick(5_000)
  const first = snapshot().latest
  assert.match(first!.result!, /HELMET/)
  state.result = ''
  await tick()
  assert.equal(state.calls.length, 2)
  state.result = 'NONE | Already purchased'
  await tick(5_000)
  assert.equal(snapshot().status, 'limited')
  assert.match(snapshot().latest!.result!, /NONE/)
  assert.equal(snapshot().nextCheckAt, undefined)
  await configure(0)
})

test('a rejected webhook is never retried for the same order history', async t => {
  const { state, tick, configure, snapshot } = setup(t, [])
  await configure(1)
  state.status = 'rejected'
  state.items = bike
  await tick()
  assert.equal(snapshot().status, 'error')
  await tick()
  state.items = []
  await configure(0)
  await configure(1)
  state.items = bike
  await tick()
  assert.equal(state.calls.length, 1)
  await configure(0)
})

test('stop during an asynchronous poll prevents a later paid dispatch', async t => {
  const { state, configure } = setup(t, [])
  await configure(1)
  state.items = bike
  t.mock.timers.tick(60_000)
  await configure(0)
  assert.equal(state.calls.length, 0)
})

test('a deleted helmet receipt never triggers a paid suggestion for a replacement', async t => {
  const { state, tick, configure } = setup(t, [...bike, 'Bicycle helmet'])
  await configure(1)
  state.items = bike
  await tick()
  state.items = [...bike, 'Bicycle helmet']
  await tick()
  assert.equal(state.calls.length, 0)
  await configure(0)
})
