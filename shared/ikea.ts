import { parseReply } from './manualReply.ts'
import { products } from './products.ts'

// Verify the source, model and quantity again on the host. A display parser
// can normalize chemistry advice, so require the original BUY line as well.
export function verifiedIkeaPair(id: 'produkt' | 'lillabo', answer: string, manualId: string): boolean {
  const manual = parseReply(answer, manualId)
  const model = id === 'produkt' ? /\bPRODUKT\b/i : /\bLILLABO\b/i
  if (!manual.name || !model.test(manual.name) || manual.noExtras ||
      !manual.sources.some(source => source.url.href === products[id].url)) return false
  const size = id === 'produkt' ? 'AA' : 'AAA'
  const wrongSize = id === 'produkt' ? /(?:\b|\dx)AAAs?\b|HR03/i : /(?:\b|\dx)AAs?\b|HR06/i
  // The count must describe the cells, not the voltage, packs or devices.
  const pair = new RegExp(String.raw`(?:^|[^\w.,])(?:two|2)\s*(?:[x×]\s*)?(?:(?:rechargeable|LADDA|alkaline|Ni-?MH|HR0[36]|1[.,]2\s*V)\s+)*${size}s?\b`, 'i')
  const requiresPair = (item: string) => pair.test(item) && !wrongSize.test(item)
  return manual.items.some(requiresPair) && answer.split(/\r?\n/).some(line =>
    /^\s*BUY\s*\|/i.test(line) && requiresPair(line.split('|')[1]))
}
