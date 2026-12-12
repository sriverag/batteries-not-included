import { gifts } from './batteries.ts'

const catalog = Object.entries(gifts).flatMap(([id, gift]) => [
  { item: id, name: gift.name, cents: gift.price * 100 },
  { item: id + '-extra', name: gift.extra, cents: gift.extraPrice * 100 },
])

// Stable offer IDs and server-owned prices. Each line represents one unit or pack.
export function purchaseOffers(items: unknown) {
  if (!Array.isArray(items) || !items.length || items.length > catalog.length ||
    new Set(items).size !== items.length || items.some(id => !catalog.some(row => row.item === id))) return
  const approvedItems: string[] = items.slice()
  const offers = approvedItems.flatMap(item => {
    const i = catalog.findIndex(row => row.item === item)
    const row = catalog[i]
    const stores = ['Amazon', 'Target']
    return [
      { ...row, id: 'P' + (2 * i + 1), store: stores[i % 2], inStock: true },
      { ...row, id: 'P' + (2 * i + 2), store: stores[1 - i % 2], cents: row.cents + 150, inStock: true },
    ]
  })
  return { approvedItems, offers }
}
