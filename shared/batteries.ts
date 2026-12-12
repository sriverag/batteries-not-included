// Fictional wish lists and store quotes. Prices are whole US dollars.
export const gifts = {
  train: {
    name: 'Red toy train', price: 38, extra: '4 AA batteries', extraPrice: 6, budget: 45,
    recipient: 'Milo', note: 'A red train to run around the tree.', deadline: 'Dec 24',
    need: 'The engine takes four AAs. The box has none.',
    box: 'Train and track included. No AA batteries.',
    fit: 'The locomotive requires four AA batteries. The pack contains four AAs.',
    stock: { gift: true, extra: true }, pickup: 'Dec 24',
  },
  camera: {
    name: 'Instant camera', price: 69, extra: '10 film sheets', extraPrice: 12, budget: 85,
    recipient: 'June', note: 'A camera that prints pictures on the spot.', deadline: 'Dec 24',
    need: 'The camera ships without instant film.',
    box: 'Camera and strap included. No film.',
    fit: 'The camera accepts mini instant film. The pack contains ten mini film sheets.',
    stock: { gift: true, extra: true }, pickup: 'Dec 24',
  },
  earpods: {
    name: 'Wired EarPods', price: 19, extra: 'USB-C adapter', extraPrice: 9, budget: 30,
    recipient: 'Leo', note: 'Wired EarPods for my new USB-C phone.', deadline: 'Dec 24',
    need: 'The 3.5 mm plug needs a USB-C audio adapter.',
    box: 'One pair of wired EarPods with a 3.5 mm plug. No adapter.',
    fit: "The recipient's USB-C phone requires an audio adapter for the 3.5 mm plug. The offered USB-C adapter supports 3.5 mm audio.",
    stock: { gift: true, extra: true }, pickup: 'Dec 24',
  },
} as const

export type GiftId = keyof typeof gifts

export const elves = [
  { name: 'Sparky', role: 'Compatibility' },
  { name: 'Gizmo', role: 'Box contents' },
  { name: 'Jingle', role: 'Gift search' },
  { name: 'Holly', role: 'Extras' },
  { name: 'Buddy', role: 'Budget' },
  { name: 'Rudolph', role: 'Delivery' },
] as const

const checks = {
  train: {
    hunt: 'Looking for a red locomotive', inspect: 'Checking the battery compartment',
    box: 'Track included, batteries missing', match: 'Engine needs four AAs',
  },
  camera: {
    hunt: 'Finding a print-on-the-spot camera', inspect: 'Checking the film format',
    box: 'Strap included, film missing', match: 'Mini film fits this camera',
  },
  earpods: {
    hunt: 'Finding the wired model', inspect: 'Comparing the plug and phone port',
    box: '3.5 mm plug, no adapter', match: 'USB-C to 3.5 mm audio confirmed',
  },
}

type GiftEvent = { at: number; elf: number; text: string; status: 'working' | 'done' | 'offline' }
type Options = { budget: number; haveExtra: boolean; outage: boolean }

export function planGift(id: GiftId, { budget, haveExtra, outage }: Options) {
  const gift = gifts[id]
  const check = checks[id]
  const total = gift.price + (haveExtra ? 0 : gift.extraPrice)
  const gap = Math.max(0, total - budget)
  const ready = gap === 0
  const summary = ready
    ? `Everything for ${gift.recipient} fits the budget. Pickup ${gift.deadline}.`
    : `The complete gift is $${gap} over budget.`

  const events: GiftEvent[] = []
  function add(at: number, elf: number, text: string, status: GiftEvent['status'] = 'working') {
    events.push({ at, elf, text, status })
  }

  add(0, 0, check.inspect)
  add(0, 1, 'Reading the packing list')
  add(0, 2, check.hunt)
  add(0, 3, haveExtra ? 'Checking what’s already at home' : 'Looking up local stock')
  add(0, 4, `Checking the $${budget} limit`)
  add(0, 5, `Looking for pickup by ${gift.deadline}`)
  add(3, 2, `${gift.name} found for $${gift.price}`, 'done')
  add(5, 1, check.box, 'done')
  if (outage) {
    add(7, 0, 'Offline. Gizmo took over.', 'offline')
    add(7, 1, 'Taking over Sparky’s check')
  } else {
    add(7, 0, 'Matching the missing part')
  }
  add(10, outage ? 1 : 0, check.match, 'done')
  add(12, 3, haveExtra ? `${gift.extra} at home` : `${gift.extra} in stock`)
  add(14, 5, haveExtra ? 'Checking the store pickup window' : 'Finding both at the same store')
  add(16, 3, haveExtra ? 'Use what’s at home for $0' : `Add ${gift.extra} for $${gift.extraPrice}`, 'done')
  add(18, 4, `Adding up ${gift.recipient}’s gift`)
  add(20, 5, `Pickup available ${gift.deadline}`, 'done')
  add(22, 4, ready ? `$${total} total, $${budget - total} left` : `$${total} total, $${gap} over budget`, 'done')

  return { total, gap, ready, summary, events }
}
