// These are curated US product pairs. Only price and online availability are
// refreshed. The box and compatibility notes describe these exact listings.
const laddaAA = {
  extra: 'LADDA AA batteries · 4 pack',
  extraUrl: 'https://www.ikea.com/us/en/p/ladda-rechargeable-battery-hr06-aa-1-2v-00509814/',
} as const

export const products = {
  lillabo: {
    store: 'IKEA', name: 'LILLABO locomotive', label: 'Toy train', budget: 15,
    wish: 'Can we run this train on our wooden track on Christmas morning?',
    url: 'https://www.ikea.com/us/en/p/lillabo-battery-operated-locomotive-10433423/',
    extra: 'LADDA AAA batteries · 4 pack', owned: 'I have two compatible AAAs',
    extraUrl: 'https://www.ikea.com/us/en/p/ladda-rechargeable-battery-hr03-aaa-1-2v-90509819/',
    box: 'The locomotive comes without batteries.',
    fit: 'IKEA recommends two HR03 AAA 1.2 V cells. The LADDA pack comes with four charged cells.',
  },
  apple: {
    store: 'Apple', name: 'iPhone 18 Pro', label: 'iPhone 18 Pro', budget: 1200,
    wish: 'Can I charge my new phone from the wall at Grandma’s house?',
    url: 'https://www.apple.com/shop/buy-iphone/iphone-18-pro/6.3-inch-display-256gb-silver-unlocked',
    extra: '20W USB-C Power Adapter', owned: 'I have a compatible USB-C wall adapter',
    extraUrl: 'https://www.apple.com/shop/product/mwvv3am/a/20w-usb-c-power-adapter',
    box: 'The unlocked 256 GB silver model includes a 1 m USB-C cable. Apple sells the wall adapter separately.',
    fit: 'Apple’s 20W adapter works with the included cable for everyday charging.',
  },
  polaroid: {
    store: 'Polaroid', name: 'Polaroid Flip', label: 'Polaroid Flip', budget: 230,
    wish: 'I want to take eight instant photos before everyone heads home.',
    url: 'https://www.polaroid.com/en_us/products/flip-polaroid-camera',
    extra: 'Color i-Type Film · 8 shots', owned: 'I have a pack of i-Type or 600 film',
    extraUrl: 'https://www.polaroid.com/en_us/products/color-itype-instant-film',
    box: 'The standalone camera comes with a neck strap. Film is sold separately.',
    fit: 'The Flip takes i-Type or 600 film. One pack of Color i-Type gives you eight photos.',
  },
  strala: {
    store: 'IKEA', name: 'STRÅLA star lights', label: 'Star lights', budget: 20,
    wish: 'Can we light up all 40 stars on the mantel on Christmas Eve?',
    url: 'https://www.ikea.com/us/en/p/strala-led-lighting-chain-battery-operated-star-00633234/',
    ...laddaAA, owned: 'I have three compatible AAs',
    box: 'The LED stars are built in. IKEA sells the batteries separately.',
    fit: 'The lights need three AA batteries. The precharged LADDA pack leaves you one spare.',
  },
  produkt: {
    store: 'IKEA', name: 'PRODUKT milk frother', label: 'Milk frother', budget: 15,
    wish: 'What do I need for a foamy latte on Christmas morning?',
    url: 'https://www.ikea.com/us/en/p/produkt-milk-frother-black-30301167/',
    ...laddaAA, owned: 'I have two compatible AAs',
    box: 'IKEA sells the batteries separately.',
    fit: 'The frother needs two AA batteries. A four-pack of LADDA AAs leaves two spares.',
  },
} as const

export type ProductId = keyof typeof products
export const productIds = Object.keys(products) as ProductId[]
export type Listing = { cents: number; inStock: boolean | null }
export type StoreQuote = {
  giftId: ProductId
  quoteId: string
  checkedAt: string
  gift: Listing
  extra: Listing
}
export const quoteLifetimeMs = 5 * 60_000
