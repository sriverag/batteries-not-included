// Illustrative offers only. No retailer checkout, identities or real order numbers.
type Offer = { id: string; name: string; item: 'train' | 'helmet'; store: string; cents: number; inStock: boolean }
export const shops: Offer[] = [
  { id: 'T1', name: 'LILLABO locomotive', item: 'train', store: 'IKEA', cents: 999, inStock: true },
  { id: 'T2', name: 'LILLABO locomotive', item: 'train', store: 'Amazon', cents: 1495, inStock: true },
  { id: 'H1', name: 'Bicycle helmet', item: 'helmet', store: 'Amazon', cents: 2499, inStock: true },
  { id: 'H2', name: 'Bicycle helmet', item: 'helmet', store: 'Target', cents: 2999, inStock: true },
  { id: 'H3', name: 'Bicycle helmet', item: 'helmet', store: 'Bike shop', cents: 1999, inStock: false },
]

export function cart(helmet: boolean) {
  return (helmet ? ['train', 'helmet'] : ['train']).map(item =>
    shops.filter(row => row.item === item && row.inStock).sort((a,b) => a.cents - b.cents)[0])
}

function fields(reply: string, ref: string) {
  if (reply.length > 3000 || !/^[a-f0-9]{8}$/i.test(ref)) return
  const parts = reply.replace(/\*\*|`/g,'').split('|').map(s => s.trim())
  if (parts[0]?.toLowerCase() === ref.toLowerCase()) return parts
}

export function parseHolly(reply: string, ref: string, helmetOwned: boolean) {
  const parts = fields(reply, ref)
  if (!parts || parts.length !== 3 || parts[1].toUpperCase() !== (helmetOwned ? 'NONE' : 'HELMET') || !parts[2]) return
  return { suggestHelmet: !helmetOwned, reason: parts[2] }
}

export function parseScout(reply: string, ref: string, helmet: boolean) {
  const parts = fields(reply, ref)
  if (!parts || parts.length !== 3 || parts[1].toUpperCase() !== 'CART') return
  const ids = parts[2].toUpperCase().split(',').map(x => x.trim())
  const expected = cart(helmet)
  if (ids.length !== expected.length || !expected.every(row => ids.includes(row.id))) return
  return ids.map(id => expected.find(row => row.id === id)!)
}
