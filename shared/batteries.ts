// Fictional wish lists and store quotes. Prices are whole US dollars.
export const gifts = {
  train: {
    name: 'Red toy train', price: 38, extra: '4 AA batteries', extraPrice: 6, budget: 45,
    recipient: 'Milo', note: 'A red train to run around the tree.', deadline: 'Dec 24',
    need: 'The train manual calls for four AAs, sold separately.',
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

export const giftBots = ['Holly', 'Gizmo', 'Scout'] as const

const checks = {
  train: {
    idea: 'Red train for Milo’s track',
    finding: 'Train manual · 4 AAs sold separately',
    added: 'the red train and four AAs',
  },
  camera: {
    idea: 'Instant camera for June’s photos',
    finding: 'Camera manual · Mini film sold separately',
    added: 'the camera and ten sheets of film',
  },
  earpods: {
    idea: 'Wired EarPods for Leo',
    finding: 'The 3.5 mm plug needs a USB-C adapter',
    added: 'the EarPods and a USB-C adapter',
  },
}

type GiftBot = typeof giftBots[number] | 'Starry'
type GiftEvent = { at: number; bot: GiftBot; text: string; status: 'working' | 'done' | 'offline' }
type Options = { budget: number; haveExtra: boolean; outage: boolean }

export function planGift(id: GiftId, { budget, haveExtra, outage }: Options) {
  const gift = gifts[id]
  const check = checks[id]
  const total = gift.price + (haveExtra ? 0 : gift.extraPrice)
  const gap = Math.max(0, total - budget)
  const ready = gap === 0
  const summary = !ready ? `The complete gift is $${gap} over budget.`
    : haveExtra ? `Scout added only ${gift.recipient}’s gift. Pickup ${gift.pickup}.`
    : `Scout added ${check.added}. Pickup ${gift.pickup}.`

  const events: GiftEvent[] = []
  function add(at: number, bot: GiftBot, text: string, status: GiftEvent['status'] = 'working') {
    events.push({ at, bot, text, status })
  }

  add(0, 'Holly', `Checking ${gift.recipient}’s wish and past gifts`)
  add(0, 'Gizmo', 'Matching the model to the box')
  add(0, 'Scout', `Checking prices for pickup ${gift.pickup}`)
  add(5, 'Holly', check.idea, 'done')
  add(5, 'Scout', 'Asking Gizmo to check the manual')
  if (outage) {
    add(5, 'Gizmo', 'Offline. Scout took over.', 'offline')
    add(7, 'Scout', 'Checking the saved manual')
    add(11, 'Scout', check.finding)
  } else {
    add(5, 'Gizmo', 'Reading the manufacturer’s instructions')
    add(11, 'Gizmo', check.finding, 'done')
    if (id === 'train') {
      add(11, 'Starry', 'Gizmo found track assembly steps')
      add(14, 'Starry', 'Track guide ready · 3 diagrams', 'done')
    }
  }
  add(15, 'Scout', haveExtra ? 'Skipping supplies already at home' : `Finding ${gift.extra} in stock`)
  const offer = haveExtra ? 'Use yours for $0' : `${gift.extra} for $${gift.extraPrice}`
  add(20, 'Scout', `${offer} · $${total} total`, 'done')

  return { total, gap, ready, summary, events }
}
