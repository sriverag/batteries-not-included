import assert from 'node:assert/strict'
import { test } from 'node:test'
import { giftBots, gifts, planGift, type GiftId } from '../shared/batteries.ts'

const ids = Object.keys(gifts) as GiftId[]

test('Batteries Not Included quotes the complete gift and flags a missing essential at the budget limit', () => {
  const totals = { train: 44, camera: 81, earpods: 28 }
  for (const id of ids) {
    const gift = gifts[id]
    const options = { budget: gift.budget, haveExtra: false, outage: false }
    const quote = planGift(id, options)
    assert.equal(quote.total, totals[id])
    assert.equal(quote.ready, true)
    assert.equal(quote.gap, 0)
    assert.ok(quote.events.some(e => e.bot === 'Scout' && e.status === 'done' && e.text.includes(gift.extra)))
    assert.equal(planGift(id, { ...options, budget: quote.total }).ready, true)

    const short = planGift(id, { ...options, budget: gift.price })
    assert.equal(short.ready, false)
    assert.equal(short.gap, gift.extraPrice)
    assert.ok(short.summary.includes(`$${gift.extraPrice}`))

    const covered = planGift(id, { ...options, budget: gift.price, haveExtra: true })
    assert.equal(covered.total, gift.price)
    assert.equal(covered.ready, true)
    assert.equal(covered.gap, 0)
    assert.ok(covered.events.some(e => e.bot === 'Scout' && e.text.includes('$0')))
    assert.equal(planGift(id, { ...options, budget: gift.price - 1, haveExtra: true }).gap, 1)
  }
})

test('Holly suggests the train, Scout requests a manual check, then prices the missing AAs', () => {
  assert.deepEqual(giftBots, ['Holly', 'Gizmo', 'Scout'])
  const { events, total, summary } = planGift('train', { budget: 45, haveExtra: false, outage: false })
  const holly = events.findIndex(e => e.bot === 'Holly' && e.text.includes('Milo’s track'))
  const request = events.findIndex(e => e.bot === 'Scout' && e.text.includes('check the manual'))
  const finding = events.findIndex(e => e.bot === 'Gizmo' && e.text.includes('4 AAs sold separately'))
  const offer = events.findIndex(e => e.bot === 'Scout' && e.text.includes('4 AA batteries for $6'))
  assert.ok(holly >= 0 && holly < request && request < finding && finding < offer)
  assert.equal(total, 44)
  assert.match(summary, /Scout added the red train and four AAs. Pickup Dec 24/)
})

test('all three Bots report in order and Scout can cover for Gizmo without changing the quote', () => {
  for (const id of ids) {
    for (const haveExtra of [true, false]) {
      const options = { budget: gifts[id].price, haveExtra }
      const { events: normal, ...quote } = planGift(id, { ...options, outage: false })
      const { events: backup, ...recovered } = planGift(id, { ...options, outage: true })
      assert.deepEqual(recovered, quote)
      const finding = normal.findLast(e => e.bot === 'Gizmo')!.text
      assert.ok(backup.some(e => e.bot === 'Scout' && e.text === finding))
      assert.deepEqual(backup.at(-1), normal.at(-1))

      for (const events of [normal, backup]) {
        assert.deepEqual(events.filter(e => e.at === 0).map(e => e.bot), giftBots)
        assert.ok(events.every((e, i) => e.text.length <= 41 && (i === 0 || e.at >= events[i-1].at)))
        giftBots.forEach(bot => {
          const result = events.findLast(e => e.bot === bot)
          assert.equal(result?.status, events === backup && bot === 'Gizmo' ? 'offline' : 'done')
        })
      }
    }
  }
})
