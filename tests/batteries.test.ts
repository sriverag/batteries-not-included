import assert from 'node:assert/strict'
import { test } from 'node:test'
import { elves, gifts, planGift, type GiftId } from '../shared/batteries.ts'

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
    assert.ok(quote.events.some(e => e.elf === 3 && e.status === 'done' && e.text.includes(gift.extra)))
    assert.equal(planGift(id, { ...options, budget: quote.total }).ready, true)

    const short = planGift(id, { ...options, budget: gift.price })
    assert.equal(short.ready, false)
    assert.equal(short.gap, gift.extraPrice)
    assert.ok(short.summary.includes(`$${gift.extraPrice}`))

    const covered = planGift(id, { ...options, budget: gift.price, haveExtra: true })
    assert.equal(covered.total, gift.price)
    assert.equal(covered.ready, true)
    assert.equal(covered.gap, 0)
    assert.ok(covered.events.some(e => e.elf === 3 && e.text.includes('$0')))
    assert.equal(planGift(id, { ...options, budget: gift.price - 1, haveExtra: true }).gap, 1)
  }
})

test('six checks play in order and an outage transfers compatibility without changing the quote', () => {
  assert.equal(elves.length, 6)
  for (const id of ids) {
    for (const haveExtra of [true, false]) {
      const options = { budget: gifts[id].price, haveExtra }
      const { events: normal, ...quote } = planGift(id, { ...options, outage: false })
      const { events: backup, ...recovered } = planGift(id, { ...options, outage: true })
      assert.deepEqual(recovered, quote)
      assert.deepEqual(backup.filter(e => e.at < 7), normal.filter(e => e.at < 7))
      assert.equal(backup.find(e => e.status === 'offline')?.at, 7)
      assert.ok(backup.some(e => e.elf === 1 && e.at === 7 && e.status === 'working'))
      assert.equal(backup.findLast(e => e.elf === 1)?.text, normal.findLast(e => e.elf === 0)?.text)

      for (const events of [normal, backup]) {
        assert.deepEqual(events.filter(e => e.at === 0).map(e => e.elf), elves.map((_, i) => i))
        assert.ok(events.every((e, i) => e.text.length <= 41 && (i === 0 || e.at >= events[i-1].at)))
        assert.equal(events.at(-1)?.at, 22)
        elves.forEach((_, i) => {
          const result = events.findLast(e => e.elf === i)
          assert.equal(result?.status, events === backup && i === 0 ? 'offline' : 'done')
        })
      }
    }
  }
})
