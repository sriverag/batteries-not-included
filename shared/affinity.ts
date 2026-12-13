export const demoOrders = [
  { id: 'BNI-101', item: 'Bicycle', shop: 'Evergreen Cycles', price: '$149.00' },
  { id: 'BNI-102', item: 'Bike light', shop: 'Firefly Bike Supply', price: '$12.00' },
  { id: 'BNI-103', item: 'Bicycle helmet', shop: 'Evergreen Cycles', price: '$24.99' },
]

// These receipts inform a local gift suggestion only. Holly’s live routine
// and the original CLI seeder still use the bicycle catalog above.
export const railwayOrders = [
  { id: 'BNI-104', item: 'Wooden train track', shop: 'Cedar & Pine Toys', price: '$18.00' },
  { id: 'BNI-105', item: 'Railway bridge', shop: 'Maple Playroom', price: '$12.00' },
]

export const coffeeOrder = { id: 'BNI-106', item: 'Coffee maker', shop: 'Evergreen Coffee', price: '$49.00' }
// Recognize an existing frother so Maya never receives a duplicate suggestion.
export const frotherOrder = { id: 'BNI-107', item: 'Milk frother', shop: 'IKEA', price: '$3.99' }

export type ReceiptSnapshot = {
  snapshotId: string
  checkedAt: number
  items: string[]
  railwayItems?: string[]
  researchItems?: string[]
  coffeeItems?: string[]
  ignoredDaily?: number
}

// Fictional baskets from other shoppers, separate from the shopper’s receipts.
const baskets = [
  ['Bicycle', 'Bike light', 'Bicycle helmet'],
  ['Bicycle', 'Bicycle helmet'],
  ['Bike light', 'Bicycle helmet'],
  ['Bicycle', 'Bike light'],
  ['Bicycle', 'Bicycle helmet', 'Bike light'],
  ['Bicycle', 'Bicycle helmet'],
]
const bikeOrders = baskets.filter(order => order.includes('Bicycle'))
const coffeeBaskets = [
  ['Coffee maker', 'Milk frother'],
  ['Coffee maker', 'Travel mug'],
  ['Coffee maker', 'Milk frother', 'Travel mug'],
  ['Coffee maker', 'Milk frother'],
]

export function coffeeMatch(items: string[]) {
  if (!items.includes(coffeeOrder.item) || items.includes(frotherOrder.item)) return
  return { item: frotherOrder.item, count: coffeeBaskets.filter(b => b.includes(frotherOrder.item)).length,
    total: coffeeBaskets.length }
}

function key(name: string) {
  return name.trim().toLowerCase().replace(/^bicycle /, 'bike ').replace(/^helmet$/, 'bike helmet')
}

export function affinity(history: string[], planned: string[]) {
  const known = new Set([...history, ...planned].map(key))
  if (!known.has('bicycle')) return []
  return ['Bicycle helmet', 'Bike light']
    .filter(item => !known.has(key(item)))
    .map(item => ({ item, count: bikeOrders.filter(order => order.includes(item)).length, total: bikeOrders.length }))
    .sort((a, b) => b.count - a.count)
}
