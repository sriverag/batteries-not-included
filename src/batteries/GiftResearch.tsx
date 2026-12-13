import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Coffee, ReceiptText } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { coffeeMatch, coffeeOrder, type ReceiptSnapshot } from '../../shared/affinity'
import { productIds, products } from '../../shared/products'
import { parseResearch, safeResearchItem, type ResearchPick } from '../../shared/research'
import { trace } from '../monitoring'
import { Budget } from './Budget'
import { waitForResult } from './waitForResult'
import './research.css'

type Source = { demo: true } | { demo: false; items: string[]; snapshotId: string }

async function readPurchases(signal: AbortSignal): Promise<Source> {
  const get = async (path: string) => {
    const response = await fetch('/api/routines/team' + path, {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    })
    if (!response.ok) throw new Error('Receipt service unavailable')
    return response.json()
  }
  const config = await get('')
  if (config.publicDemo || (!config.agentMail && location.hash === '#coffee')) return { demo: true }
  if (!config.available || !config.agentMail) throw new Error('AgentMail is unavailable')
  const snapshot: ReceiptSnapshot = await get('/receipts')
  const items = snapshot.researchItems ?? []
  if (!Array.isArray(items) || items.length > 12 || !items.every(safeResearchItem) ||
    typeof snapshot.snapshotId !== 'string' || !snapshot.snapshotId) throw new Error('Invalid receipt snapshot')
  return { demo: false, items, snapshotId: snapshot.snapshotId }
}

// Only the public replay uses a scripted purchase and pairing.
function SampleCoffee() {
  const match = coffeeMatch([coffeeOrder.item])!
  return <div className="gift-team">
    <main aria-label="Coffee gift">
      <section className="copy">
        <div className="eyebrow">Holly · Sample receipt</div>
        <h1 className="display">A little foam for Maya.</h1>
        <p className="hook">A handheld milk frother turns the coffee from her new machine into a homemade latte.</p>
        <a className="primary coffee-link" href="?gift=produkt#products">
          <span>Check the frother &amp; batteries</span><ArrowRight size={21}/></a>
        <small>Sample recommendation. Confirm she needs one before buying.</small>
      </section>
      <section className="store-slip" aria-label="Coffee receipt">
        <div className="slip-title"><b>Sample receipt</b><ReceiptText aria-hidden="true"/></div>
        <div className="slip-time">{coffeeOrder.shop} · {coffeeOrder.id}</div>
        <div className="team-row"><div><b>{coffeeOrder.item}</b><strong>{coffeeOrder.price}</strong></div>
          <small>Quantity 1 · Fictional purchase</small></div>
        <div className="slip-time">Frequently bought together</div>
        <div className="team-line"><Coffee aria-hidden="true"/>{products.produkt.name}</div>
        <p>{match.count} of {match.total} fictional coffee maker baskets included a milk frother.</p>
      </section>
    </main>
  </div>
}

function alreadyRecorded(gift: string, items: string[]) {
  const normalize = (s: string) => ' ' + s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim() + ' '
  // A camera bag is different from a camera. Only flag a complete name or a
  // matching product at the end of a longer, branded description.
  const key = normalize(gift)
  return items.some(item => key === normalize(item) || (normalize(item).trim().includes(' ') && key.endsWith(normalize(item))))
}

export function GiftResearch({ onManual }: { onManual: (product: string) => void }) {
  const [source, setSource] = useState<Source>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [pick, setPick] = useState<ResearchPick>()
  const [revision, reload] = useState(0)
  const [purchase, select] = useState('')
  const [amount, setAmount] = useState('15')
  const active = useRef<AbortController | null>(null)
  const valid = Number.isInteger(+amount) && +amount >= 1 && +amount <= 9999

  useEffect(() => {
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    void trace('Read receipt product names', () => readPurchases(signal)).then(result => {
      if (signal.aborted) return
      setSource(result)
      if (!result.demo) select(current => result.items.includes(current) ? current : result.items[0] ?? '')
    }).catch(() => { if (!signal.aborted) setError('Couldn’t read receipts. Check AgentMail and the private Bot connection.') })
    return () => controller.abort()
  }, [revision])

  async function ask() {
    if (pending || !source || source.demo || !source.items.includes(purchase) || !valid || !active.current) return
    const { signal } = active.current
    const requestId = crypto.randomUUID()
    setPending(true)
    try {
      const response = await trace('Send selected product to Holly', () => fetch('/api/routines/batteries', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
        body: JSON.stringify({ requestId, kind: 'research', snapshotId: source.snapshotId, purchase, budgetUsd: +amount }),
      })).catch(() => undefined)
      if (response?.status === 410) return setError('Your receipt check expired. Refresh before asking Holly.')
      if (response && !response.ok && response.status !== 504) throw new Error('Unavailable')
      const result = parseResearch(await waitForResult(requestId, signal), requestId)
      if (!result) throw new Error('Invalid recommendation')
      if (!signal.aborted) setPick(result)
    } catch {
      if (!signal.aborted) {
        Sentry.captureException(new Error('Gift research unavailable'))
        setError('Holly’s reply was unavailable. No second request was sent.')
      }
    } finally {
      if (!signal.aborted) setPending(false)
    }
  }

  if (source?.demo) return <SampleCoffee/>
  const items = source?.items ?? []
  const duplicate = pick?.gift && alreadyRecorded(pick.gift, items)
  const known = productIds.find(id => products[id].url === pick?.source)
  const title = !pick ? 'What goes with it?' : duplicate ? 'Already on a receipt.' : pick.gift || 'Holly passed.'
  return <div className="gift-team research">
    <main aria-label="Gift research">
      <section className="copy">
        <div className="eyebrow">Holly · {pick?.evidence ? 'Retailer pairing' : 'Web research'}</div>
        <h1 className="display" aria-live="polite">{title}</h1>
        {error ? <p role="alert" className="hook">{error}</p> : !source ? <p role="status">Checking receipts…</p>
          : !items.length ? <p className="hook">No eligible receipts yet.</p>
          : pending ? <p className="team-wait" role="status"><span className="spinner"/>Holly is comparing gifts for your {purchase}…</p>
          : pick ? <>
            <p className="hook">{duplicate ? 'Holly found ' + pick.gift + ', which looks like an item you already have.' : pick.reason}</p>
            {pick.gift && !duplicate && <>
              <div className="research-links">
                <a href={pick.source} target="_blank" rel="noreferrer">Product · {new URL(pick.source).hostname}<ArrowUpRight size={17}/></a>
                {pick.evidence && <a href={pick.evidence} target="_blank" rel="noreferrer">Pairing source<ArrowUpRight size={17}/></a>}
              </div>
              <small>{pick.evidence ? 'Holly found a retailer pairing.' : 'Suggested by Holly based on how the products work together.'} Check ownership and fit before buying.</small>
              {known ? <a className="primary coffee-link" href={'?gift=' + known + '&budget=' + amount + '#products'}>
                <span>Check prices &amp; extras</span><ArrowRight size={21}/></a>
                : <button type="button" className="primary" onClick={() => Sentry.startSpan(
                  { name: 'Prepare suggested product for Gizmo', op: 'ui.click' }, () => onManual(pick.source))}>
                  Check with Gizmo <ArrowRight size={21}/></button>}
            </>}
          </> : <>
            <p className="hook">Choose a purchase. Holly will search public stores and manufacturers for a gift that goes with it.</p>
            <div className="actions">
              <Budget amount={amount} set={setAmount}/>
              <button className="primary" type="button" disabled={!valid} onClick={() => Sentry.startSpan(
                { name: 'Ask Holly for gift research', op: 'ui.click' }, ask)}>Ask Holly <ArrowRight size={21}/></button>
            </div>
            <small>{valid ? 'One Grok Bot request. Only the selected item name and budget go to Holly. The product name may appear in public searches.' : 'Enter a whole-dollar budget from $1 to $9,999.'}</small>
          </>}
        {!pending && (error || source) && <button className="bare team-story" type="button" onClick={() => Sentry.startSpan(
          { name: 'Refresh purchase list', op: 'ui.click' }, () => { setPick(undefined); setError(''); setSource(undefined); reload(n => n + 1) })}>
          {pick ? 'Choose another purchase' : 'Refresh receipts'}</button>}
      </section>
      <section className="store-slip" aria-label="Purchases">
        <div className="slip-title"><b>AgentMail receipts</b><ReceiptText aria-hidden="true"/></div>
        {pick || pending ? <>
          <div className="slip-time">Selected purchase</div>
          <div className="team-row"><b>{purchase}</b></div>
          <div className="slip-total"><b>Gift budget</b><strong>${amount}</strong></div>
        </> : <fieldset>
          <legend className="slip-time">Choose one item for research</legend>
          {items.map(item => <label className="owned" key={item}>
            <input type="radio" name="purchase" checked={purchase === item} onChange={() => select(item)}/><span>{item}</span>
          </label>)}
        </fieldset>}
      </section>
    </main>
  </div>
}
