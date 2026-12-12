// These are curated US product pairs. Only price and online availability are
// refreshed. The box and compatibility notes describe these exact listings.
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
  polaroid: {
    store: 'Polaroid', name: 'Polaroid Go Gen 2', label: 'Instant camera', budget: 100,
    wish: 'I want to take ten instant photos before everyone heads home.',
    url: 'https://www.polaroid.com/en_us/products/go-polaroid-camera-generation-2',
    extra: 'Go Color Film · 16 shots', owned: 'I have enough Go film',
    extraUrl: 'https://www.polaroid.com/en_us/products/color-go-instant-film',
    box: 'The standalone camera includes a charging cable and a strap. Film comes separately.',
    fit: 'The Go camera uses Go film. One double pack has two cartridges of eight shots each.',
  },
  apple: {
    store: 'Apple', name: 'EarPods (3.5 mm)', label: 'EarPods', budget: 25,
    wish: 'Can I use these wired EarPods with my iPhone 15 and my old stereo?',
    url: 'https://www.apple.com/shop/product/mwu53am/a/earpods-35mm-headphone-plug',
    extra: 'USB-C to 3.5 mm adapter', owned: 'I have the USB-C audio adapter',
    extraUrl: 'https://www.apple.com/shop/product/mw2q3am/a/usb-c-to-35-mm-headphone-jack-adapter',
    box: 'These EarPods have a 3.5 mm plug. No adapter comes in the box.',
    fit: 'The stereo has a 3.5 mm jack. The iPhone 15 has USB-C and accepts this Apple headphone adapter.',
  },
  tertial: {
    store: 'IKEA', name: 'TERTIAL work lamp', label: 'Desk lamp', budget: 22,
    wish: 'I want to plug in my new desk lamp and read right away.',
    url: 'https://www.ikea.com/us/en/p/tertial-work-lamp-dark-gray-20355434/',
    extra: 'SOLHETTA E26 bulbs · 2 pack', owned: 'I have a compatible E26 bulb',
    extraUrl: 'https://www.ikea.com/us/en/p/solhetta-led-bulb-e26-450-lumen-globe-opal-70591476/',
    box: 'The lamp comes without a light bulb.',
    fit: 'The lamp takes one E26 bulb up to 13 W. These 2.8 W E26 opal globes come in pairs.',
  },
} as const

export type ProductId = keyof typeof products
export type Listing = { cents: number; inStock: boolean | null }
export type StoreQuote = {
  giftId: ProductId
  quoteId: string
  checkedAt: string
  gift: Listing
  extra: Listing
}
export const quoteLifetimeMs = 5 * 60_000
