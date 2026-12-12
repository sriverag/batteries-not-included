import assert from 'node:assert/strict'
import { test } from 'node:test'
import { affinity } from '../shared/affinity.ts'

const helmet = { item: 'Bicycle helmet', count: 4, total: 5 }
const light = { item: 'Bike light', count: 3, total: 5 }

test('ranks complements using only fictional orders that contain the anchor', () => {
  assert.deepEqual(affinity(['Bicycle', 'Bicycle'], []), [helmet, light])
  assert.deepEqual(affinity([], ['Bicycle']), [helmet, light])
  assert.deepEqual(affinity(['Bike light'], ['Train']), [])
})

test('excludes purchases and planned gifts before presenting the pairing', () => {
  assert.deepEqual(affinity(['Bicycle', 'Bike light'], ['Train']), [helmet])
  assert.deepEqual(affinity(['Bicycle', 'Bicycle helmet'], []), [light])
  assert.deepEqual(affinity(['Bicycle', 'Bike light'], ['Bicycle helmet']), [])
  assert.deepEqual(affinity([' bicycle ', 'Bicycle light'], ['Helmet']), [])
})
