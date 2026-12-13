import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Coffee as Mug, ReceiptText } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { coffeeMatch, coffeeOrder, frotherOrder, type ReceiptSnapshot } from '../../shared/affinity'
import { products } from '../../shared/products'
import { trace } from '../monitoring'
import { waitForResult } from './waitForResult'

type Source = { demo: boolean; items: string[]; snapshotId?: string }
type Pick = { suggested: boolean; reason: string }

async function readCoffee(signal: AbortSignal): Promise<Source> {
  const get = async (path: string) => {
    const response = await fetch('/api/routines/team' + path, {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    })
    if (!response.ok) throw new Error('Receipt service unavailable')
    return response.json()
  }
  const config = await get('')
  if (config.publicDemo || !config.available || !config.agentMail) return { demo: true, items: [coffeeOrder.item] }
  const snapshot: ReceiptSnapshot = await get('/receipts')
  const items = snapshot.coffeeItems ?? []
  if (!Array.isArray(items) || !items.every(item => [coffeeOrder.item, frotherOrder.item].includes(item))
    || typeof snapshot.snapshotId !== 'string' || !snapshot.snapshotId) throw new Error('Invalid receipt snapshot')
  return { demo: false, items, snapshotId: snapshot.snapshotId }
}

export function Coffee() {
  const [source, setSource] = useState<Source>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [pick, setPick] = useState<Pick>()
  const [revision, reload] = useState(0)
  const active = useRef<AbortController | null>(null)
  const match = source && coffeeMatch(source.items)
  const hasReceipt = source?.items.includes(coffeeOrder.item)
  const show = match && (source.demo || pick)

  useEffect(() => {
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    void trace('Read coffee receipts', () => readCoffee(signal)).then(result => {
      if (!signal.aborted) setSource(result)
    }).catch(() => { if (!signal.aborted) setError('Couldn’t verify the coffee receipt. Check AgentMail.') })
    return () => controller.abort()
  }, [revision])

  async function ask() {
    if (pending || !source?.snapshotId || !match || !active.current) return
    const { signal } = active.current
    const requestId = crypto.randomUUID()
    setPending(true)
    try {
      const response = await trace('Send coffee pairing to Holly', () => fetch('/api/routines/batteries', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
        body: JSON.stringify({ requestId, kind: 'coffee', snapshotId: source.snapshotId }),
      })).catch(() => undefined)
      if (response?.status === 410) return setError('Your receipt check expired. Refresh before asking Holly.')
      if (response && !response.ok && response.status !== 504) throw new Error('Unavailable')
      const result = await waitForResult(requestId, signal)
      const fields = result.split('|').map(field => field.trim())
      const [ref, choice, reason] = fields
      if (fields.length !== 3 || ref.toLowerCase() !== requestId.slice(0, 8) ||
        !['FROTHER', 'NONE'].includes(choice.toUpperCase()) || !reason || reason.length > 240 ||
        /https?:|@|bearer|secret|webhook/i.test(reason)) throw new Error('Invalid recommendation')
      if (!signal.aborted) setPick({ suggested: choice.toUpperCase() === 'FROTHER', reason })
    } catch {
      if (!signal.aborted) {
        Sentry.captureException(new Error('Coffee recommendation unavailable'))
        setError('Holly’s reply was unavailable. No second request was sent.')
      }
    } finally {
      if (!signal.aborted) setPending(false)
    }
  }

  const title = pick && !pick.suggested ? 'Holly passed.' : show ? 'A little foam for Maya.' : 'A gift for Maya.'
  return <div className="gift-team">
    <main aria-label="Coffee gift">
      <section className="copy">
        <div className="eyebrow">Holly · {source?.demo ? 'Sample receipt' : 'AgentMail'}</div>
        <h1 className="display">{title}</h1>
        {error ? <p role="alert" className="hook">{error}</p> : !source ? <p role="status">Checking receipts…</p>
          : !hasReceipt ? <p className="hook">Waiting for Maya’s coffee maker receipt.</p>
          : !match ? <p className="hook">There’s already a milk frother on a receipt. Holly skipped it.</p>
          : pending ? <p className="hook" role="status">Holly is checking what goes with a coffee maker…</p>
          : show ? <>
            <p className="hook">{pick?.reason ?? 'A handheld milk frother turns the coffee from her new machine into a homemade latte.'}</p>
            {pick && !pick.suggested && <p>Holly didn’t select a gift. You can still check the pairing from the sample baskets yourself.</p>}
            <a className="primary coffee-link" href="?gift=produkt#products">
              <span>{pick && !pick.suggested ? 'Review the frother yourself' : 'Check the frother & batteries'}</span><ArrowRight size={21}/></a>
            <small>{source.demo ? 'Sample recommendation. ' : ''}Confirm she needs one before buying.</small>
          </> : <>
            <p className="hook">Maya bought a coffee maker. What would go well with it?</p>
            <button className="primary" type="button" onClick={() => Sentry.startSpan({ name: 'Ask Holly for a coffee gift', op: 'ui.click' }, ask)}>
              Ask Holly <ArrowRight size={21}/></button>
            <small>One Grok Bot request. Only the purchase category and sample gift data go to Holly.</small>
          </>}
        {!pending && (error || (source && !source.demo && !pick)) && <button className="bare team-story" type="button"
          onClick={() => { setError(''); setSource(undefined); reload(n => n + 1) }}>Refresh receipts</button>}
      </section>
      <section className="store-slip" aria-label="Coffee receipt">
        <div className="slip-title"><b>{source?.demo ? 'Sample receipt' : 'AgentMail receipt'}</b><ReceiptText aria-hidden="true"/></div>
        {hasReceipt && <>
          <div className="slip-time">{coffeeOrder.shop} · {coffeeOrder.id}</div>
          <div className="team-row"><div><b>{coffeeOrder.item}</b><strong>{coffeeOrder.price}</strong></div>
            <small>Quantity 1 · Fictional purchase</small></div>
          {show && <>
            <div className="slip-time">Frequently bought together</div>
            <div className="team-line"><Mug aria-hidden="true"/>{products.produkt.name}</div>
            <p>{match.count} of {match.total} fictional coffee maker baskets included a milk frother.</p>
          </>}
        </>}
      </section>
    </main>
  </div>
}
