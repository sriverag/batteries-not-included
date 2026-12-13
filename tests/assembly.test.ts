import assert from 'node:assert/strict'
import test from 'node:test'
import { assemblyEvidence, manualStepHref, parseGuide, validateGuide, type AssemblyEvidence } from '../shared/assembly.ts'

const gizmo = '9876abcd-fd46-43b6-90e9-686247e574ad'
const starry = 'bcdef123-1234-4afe-abcd-000000000000'
const source = 'https://www.example.com/railway.pdf'
const product = 'Red train'
const manual = [
  '9876abcd | Red train',
  'BUY | 4 AA batteries',
  'CHECK | Track included',
  'SOURCE | https://www.example.com/train | Box contents',
  'SOURCE | ' + source + '?utm_source=example#page=2 | Assembly, p. 2',
].join('\n')
const first = 'ASSEMBLY | 2 | p. 2, fig. A | Lay out the curved tracks on a flat surface.'
const second = 'ASSEMBLY | 2 | p. 2, fig. B | Join round ends to slots.'
const answer = [manual, first, second].join('\n')
const evidence: AssemblyEvidence = {
  product,
  steps: [
    { source, location: 'p. 2, fig. A', detail: 'Lay out the curved tracks on a flat surface.' },
    { source, location: 'p. 2, fig. B', detail: 'Join round ends to slots.' },
  ],
}
const reply = [
  'bcdef123 | GUIDE',
  'STEP | 1 | LAY | Curved tracks | Flat surface | Lay out all the curves on a flat surface.',
  'STEP | 2 | JOIN | Round end | Open slot | Fit the round end into the slot.',
].join('\n')
const guide = {
  product,
  steps: [
    { source, location: 'p. 2, fig. A', action: 'LAY', part: 'Curved tracks', target: 'Flat surface',
      instruction: 'Lay out all the curves on a flat surface.' },
    { source, location: 'p. 2, fig. B', action: 'JOIN', part: 'Round end', target: 'Open slot',
      instruction: 'Fit the round end into the slot.' },
  ],
}

test('manual links use the individual step’s PDF page, even for ranges, shared pages and covers', () => {
  const parsed = parseGuide(reply, starry, evidence)!
  assert.deepEqual(parsed.steps.map(step => manualStepHref(step.source!, step.location)),
    [source + '#page=2', source + '#page=2'])
  for (const location of ['Page 6, lower panel', 'Page #6', 'pp. 6–7', 'Printed page 4 (PDF page 6)', 'PDF page 6, Fig. A']) {
    assert.equal(manualStepHref(source, location), source + '#page=6')
  }
  assert.equal(manualStepHref('https://example.com/A.PDF', 'Page 12'), 'https://example.com/A.PDF#page=12')
})

test('sections and printed-only labels stay readable without guessing a PDF page', () => {
  for (const location of ['Fig. 2', 'Step 4, section 5', 'Page 0', 'page 2.5', 'p. iv', 'Printed page 4', 'Page 7B']) {
    assert.equal(manualStepHref(source, location), source)
  }
  const html = 'https://www.example.com/manual'
  assert.equal(manualStepHref(html, 'Page 5'), html)
})

test('Gizmo passes only the named product and cited steps, in manual order, even without a purchase', () => {
  assert.deepEqual(assemblyEvidence(answer, gizmo), evidence)
  assert.deepEqual(assemblyEvidence(answer.replace('4 AA batteries', 'None').replaceAll('\n', '\r\n'), '9876ABCD'), evidence)
  assert.deepEqual(assemblyEvidence(manual + '\n' + first, gizmo)?.steps, [evidence.steps[0]])
})

test('a missing accessory, assembly mention or uncited instructions cannot trigger Starry', () => {
  assert.equal(assemblyEvidence(answer, starry), undefined)
  assert.equal(assemblyEvidence(answer, '9876abcdwrong'), undefined)
  for (const bad of [
    manual, manual + '\nCHECK | Assembly required', manual + '\nASSEMBLY | None',
    answer.replace('BUY |', 'CHECK |'), answer + '\nBUY | None', answer + '\nCHECK | No assembly required.',
    answer + '\nCHECK | Manual unavailable', answer.replace('Join round ends to slots.', 'Unknown'),
    answer.replace('Join round ends to slots.', 'Assembly required.'),
    answer.replace('p. 2, fig. A', ''), answer.replace('ASSEMBLY | 2', 'ASSEMBLY | 0'),
    answer.replace('ASSEMBLY | 2', 'ASSEMBLY | 3'), answer.replace('ASSEMBLY | 2', 'ASSEMBLY | 1.5'),
    answer.replace('https://www.example.com/train', 'https://localhost/manual'),
    answer.replace(source, 'https://user:pass@example.com/manual'),
    answer.replace(source, 'javascript:alert(1)'), answer.replace('Assembly, p. 2', ''),
    answer + '\n' + second, answer + '\nASSEMBLY | 2 | p. 3 | More | Extra',
    answer.replace('Red train', 'Red train | Other title'), answer.replace('Red train', 'Authorization: Bearer redacted'),
    answer.replace('p. 2, fig. A', 'a'.repeat(81)), answer.replace('Join round ends to slots.', 'x'.repeat(241)),
    answer.replace('Join round ends to slots.', 'Visit https://www.example.com/new'),
    answer.replace('Join round ends to slots.', '<svg onload="alert()"/>'),
    answer.replace('Red train', 'Red\u202etrain'), answer.replace('Red train', 'a'.repeat(10_001)),
  ]) assert.equal(assemblyEvidence(bad, gizmo), undefined)
})

test('Starry gets up to twelve instructions as a complete set, never a truncated guide', () => {
  const steps = Array.from({ length: 13 }, (_, index) => 'ASSEMBLY | 2 | Figure ' + index + ' | Fit one more curve.')
  assert.equal(assemblyEvidence([manual, ...steps.slice(0, 12)].join('\n'), gizmo)?.steps.length, 12)
  assert.equal(assemblyEvidence([manual, ...steps].join('\n'), gizmo), undefined)
})

test('Starry guide inherits product and citations from the corresponding Gizmo instructions', () => {
  assert.deepEqual(parseGuide(reply, starry, evidence), guide)
  assert.deepEqual(parseGuide(reply.replace('JOIN', 'join').replaceAll('\n', '\r\n'), 'BCDEF123', evidence), guide)
  assert.deepEqual(validateGuide({ ...guide, raw: 'discard', steps: guide.steps.map(step => ({ ...step, html: 'discard' })) },
    evidence), guide)
})

test('wrong references, extra or missing steps, unknown diagrams and free-form markup invalidate a whole guide', () => {
  assert.equal(parseGuide(reply, gizmo, evidence), undefined)
  for (const bad of [
    reply.replace('GUIDE', 'CART'), reply.replace('STEP', 'NOTE'), reply.split('\n').slice(0, 2).join('\n'),
    reply.replace('STEP | 2', 'STEP | 1'), reply.replace('STEP | 1', 'STEP | 2'), reply + '\nAdditional text',
    reply.replace('JOIN', 'DRAW'), reply.replace('Round end', ''), reply.replace('Open slot', ' '),
    reply.replace('Round end', 'a'.repeat(37)), reply.replace('Open slot', 'x'.repeat(37)),
    reply.replace('Fit the round end into the slot.', 'y'.repeat(201)),
    reply.replace('Round end', '<img src=x>'), reply.replace('Open slot', 'https://www.example.com/other'),
    reply.replace('Round end', 'authorization'), reply + ' | https://www.example.com/new',
  ]) assert.equal(parseGuide(bad, starry, evidence), undefined)
})

test('cached or returned guide objects cannot substitute sources, products, locations or unsupported actions', () => {
  for (const bad of [
    null, [], {}, { ...guide, product: 'Blue train' }, { product, steps: [null, null] },
    { product, steps: [guide.steps[1], guide.steps[0]] }, { product, steps: [] },
    ...[{ source: 'javascript:alert(1)' }, { action: 'OTHER' }, { target: {} }, { part: 1 }, { instruction: '<script>' },
      { location: 'Different page' }, { instruction: '  ' }, { instruction: 'api_key' }]
      .map(edit => ({ product, steps: [guide.steps[0], { ...guide.steps[1], ...edit }] })),
  ]) assert.equal(validateGuide(bad, evidence), undefined)
  const malicious = { source: 'javascript:alert(1)' }
  assert.equal(validateGuide({ product, steps: [{ ...guide.steps[0], ...malicious }] },
    { product, steps: [{ ...evidence.steps[0], ...malicious }] }), undefined)
})
