import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { findManual, forgetManual, listManuals, saveGuide, saveManual } from '../shared/manualLibrary.ts'

const product = 'https://www.ikea.com/us/en/p/lillabo-battery-operated-locomotive-10433423/'
const reference = 'f5f740d0'
const answer = reference + ' | LILLABO\nBUY | 2 compatible AAA batteries\nCHECK | Not included\nSOURCE | ' +
  product + '?utm_source=tracking#detail | Good to know'

function storage(t: TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let stored = ''
  const memory = {
    getItem: () => stored || null,
    setItem: (_key: string, value: string) => { stored = value },
    removeItem: () => { stored = '' },
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: memory })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  return memory
}

test('saved references reuse an exact product and keep dated evidence without tracking data', t => {
  const memory = storage(t)
  assert.ok(saveManual(product + '?token=private', answer, reference + '-14d7-4502-a0a6-388e3e27cc0b'))
  const found = findManual(product)
  assert.equal(found?.reference, reference)
  assert.ok(found && Number.isFinite(Date.parse(found.savedAt)))
  assert.match(found!.reply, /Good to know/)
  assert.doesNotMatch(memory.getItem()!, /token|private|utm_source|#detail|14d7/)
  assert.equal(findManual(product + 'other'), undefined)
  assert.ok(saveManual(product, answer.replace('2 compatible AAA batteries', 'None'), reference))
  assert.equal(listManuals().length, 1)
  assert.match(findManual(product)!.reply, /BUY \| None/)
  assert.ok(forgetManual(product))
  assert.equal(findManual(product), undefined)
  assert.equal(memory.getItem(), null)
})

test('unmatched, unsafe, unsourced or incomplete manual replies are never persisted', t => {
  storage(t)
  for (const bad of [
    answer.replace(reference, 'ffffffff'),
    answer.replace('BUY |', 'CHECK |'),
    answer.split('SOURCE')[0],
    answer.replace(product, 'https://localhost/read'),
    answer.replace(product, 'javascript:alert(1)'),
    answer + '\nBUY | None',
    answer + '\nCHECK | Authorization: Bearer private',
  ]) assert.equal(saveManual(product, bad, reference), false)
  assert.equal(saveManual(product, answer, ''), false)
  assert.equal(listManuals().length, 0)
})

test('the manual library stays bounded and accessible with corrupt or blocked storage', t => {
  const memory = storage(t)
  memory.setItem('', '{!')
  assert.deepEqual(listManuals(), [])
  for (let i = 0; i < 21; i++) assert.ok(saveManual('Model ' + i, answer, reference))
  assert.equal(listManuals().length, 20)
  assert.equal(findManual('Model 0'), undefined)
  assert.equal(findManual('Model   20')?.reference, reference)
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked') } })
  assert.equal(findManual(product), undefined)
  assert.equal(saveManual(product, answer, reference), false)
  assert.equal(forgetManual(product), false)
})

test('the exact US LILLABO listing only recommends verified 1.2 V rechargeables', t => {
  storage(t)
  const mixed = answer.replace('2 compatible AAA batteries', '2 x AAA 1.5V alkaline or 1.2V rechargeable')
  assert.ok(saveManual(product, mixed, reference))
  const saved = findManual(product)!.reply
  assert.match(saved, /LADDA rechargeable HR03, 1.2 V/)
  assert.doesNotMatch(saved, /alkaline/)
})

test('a cached guide stays bound to the right model, source and search', t => {
  const memory = storage(t)
  const link = 'https://example.com/track.pdf'
  const name = 'Wooden railway'
  const text = reference + ' | ' + name + '\nBUY | None\nSOURCE | ' + link +
    '?utm_source=tracking | Setup instructions\nASSEMBLY | 1 | Figure 2 | Fit the bridge into its base.'
  const step = { action: 'JOIN' as const, part: 'Bridge', target: 'Base', location: 'Figure 2',
    source: link, instruction: 'Fit the bridge into the base.' }
  const guide = { product: name, steps: [step] }
  assert.ok(saveManual(name, text, reference))
  assert.ok(saveGuide(name, reference, guide))
  assert.deepEqual(findManual(name)?.guide, guide)
  assert.doesNotMatch(memory.getItem()!, /utm_source/)
  const bad = JSON.parse(memory.getItem()!)
  bad[0].guide.steps[0].source = 'javascript:alert(1)'
  memory.setItem('', JSON.stringify(bad))
  assert.equal(findManual(name)?.guide, undefined)
  assert.ok(saveManual(name, text.replace(reference, '12345678'), '12345678'))
  assert.equal(saveGuide(name, reference, guide), false)
  assert.ok(forgetManual(name))
  assert.equal(saveGuide(name, '12345678', guide), false)
  assert.deepEqual(listManuals(), [])
})
