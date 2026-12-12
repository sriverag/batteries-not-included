import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isTrainSupply, parseScout } from '../shared/team.ts'

test('Gizmo can identify the train batteries in saved and fresh manuals', () => {
  for (const text of ['2 x AAA (HR03) 1.2V batteries', 'Two rechargeable AAAs', '2 AAA batteries', '2 × AAA (HR03) 1.2 V batteries']) {
    assert.ok(isTrainSupply(text))
  }
  for (const text of ['12 x AAA', '4 AA batteries', 'USB-C cable', '2 AAA 1.5V batteries']) assert.ok(!isTrainSupply(text))
})

test('Scout must choose the best supply offer for the correct reference', () => {
  const check = (ids: string) => parseScout('12345678 | CART | ' + ids, '12345678', false, true)
  assert.equal(check('B1')?.[0].cents, 999)
  for (const ids of ['B2', 'B1,T1', 'H1', 'NONE']) assert.equal(check(ids), undefined)
})
