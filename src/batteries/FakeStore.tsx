import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, RefreshCw, ShoppingBag } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { trace } from '../monitoring'
import { waitForResult } from './waitForResult'
import './fakeStore.css'

type Product = { id: number; title: string; cents: number }
type Catalog = { catalogId: string; items: Product[] }
type Stage = 'loading' | 'failed' | 'select' | 'waiting' | 'review' | 'sending' | 'done' | 'expired'
const endpoint = '/api/routines/store'
const price = (cents: number) => '$' + (cents / 100).toFixed(2)
const action = (name: string, task: () => void) => Sentry.startSpan({ name: 'Fake Store · ' + name, op: 'ui.click' }, task)

function validCart(reply: string, ref: string, ids: number[]) {
  const fields = reply.split('|').map(field => field.trim())
  const offers = fields[2]?.split(',').map(id => id.trim())
  return fields.length === 3 && fields[0].toLowerCase() === ref && fields[1] === 'CART'
    && offers.length === ids.length && ids.every((id, i) => offers[i] === 'F' + id)
}

export function FakeStore({ onManual }: { onManual: (title: string) => void }) {
  const [catalog, setCatalog] = useState<Catalog>()
  const [version, setVersion] = useState(0)
  const [available, setAvailable] = useState(false)
  const [stage, setStage] = useState<Stage>('loading')
  const [ids, setIds] = useState<number[]>([])
  const [cartId, setCartId] = useState<number>()
  const [reference, setReference] = useState('')
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)

  useEffect(() => {
    let mounted = true
    void trace('Read electronics catalog', async () => {
      const res = await fetch(endpoint, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000) })
      if (!res.ok) throw new Error('Catalog unavailable')
      const data: Catalog = await res.json()
      if (!data.catalogId || !Array.isArray(data.items) || !data.items.length) throw new Error('Empty catalog')
      if (mounted) {
        setCatalog(data)
        setStage('select')
      }
    }).catch(() => { if (mounted) setStage('failed') })
    void trace('Check Scout availability', async () => {
      const res = await fetch('/api/routines/team', { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000) })
      const ready = res.ok && (await res.json()).available === true && !!crypto.randomUUID
      if (mounted) setAvailable(ready)
    }).catch(() => { if (mounted) setAvailable(false) })
    return () => { mounted = false; active.current?.abort() }
  }, [version])

  function refresh() {
    setStage('loading')
    setIds([])
    setCartId(undefined)
    setCatalog(undefined)
    setReference('')
    setError('')
    setVersion(v => v + 1)
  }

  // Preserve selection order from the reviewed list through both requests.
  const selected = ids.map(id => catalog!.items.find(item => item.id === id)!)
  const total = selected.reduce((sum, item) => sum + item.cents, 0)
  const choosing = stage === 'select'
  const completed = stage === 'done'

  async function send(target: 'scout' | 'checkout') {
    const ask = target === 'scout'
    if (active.current || !catalog || !ids.length || (ask ? !choosing || !available : stage !== 'review')) return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    const selection = { catalogId: catalog.catalogId, ids }
    const requestId = ask ? crypto.randomUUID() : ''
    const ref = requestId.slice(0, 8)
    setStage(ask ? 'waiting' : 'sending')
    setError('')
    if (ask) setReference(ref)
    try {
      const response = await trace(ask ? 'Ask Scout about electronics' : 'Submit practice cart', () =>
        fetch(ask ? '/api/routines/batteries' : endpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ask ? { kind: 'store', requestId, ...selection } : selection),
          redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
        })).catch(() => undefined)
      if (signal.aborted) return
      if (response?.status === 410) return setStage('expired')
      const data = await response?.json()
      if (signal.aborted) return
      if (ask) {
        // Never submit twice. An ambiguous delivery can still have a matching answer.
        if (response && (data.requestId !== requestId ||
          !(response.ok && data.status === 'accepted' || data.status === 'unknown'))) throw new Error('Request declined')
        const answer = await waitForResult(requestId, signal)
        if (signal.aborted) return
        if (!validCart(answer, ref, ids)) throw new Error('Mismatched cart')
        setStage('review')
      } else {
        if (!response?.ok || !Number.isSafeInteger(data.cartId) || data.cartId < 1) throw new Error('Unverified cart')
        setCartId(data.cartId)
        setStage('done')
      }
    } catch {
      if (signal.aborted) return
      Sentry.captureException(new Error(ask ? 'Scout selection unavailable' : 'Practice checkout unavailable'))
      setError(ask ? 'We couldn’t verify Scout’s cart. You can review your picks locally.' :
        'Fake Store didn’t confirm this cart. Nothing was charged. Review your selections before trying again.')
      setReference('')
      setStage('select')
    } finally {
      if (active.current === controller) active.current = null
    }
  }

  const titles = {
    loading: 'Gift shop', failed: 'Shop unavailable', select: 'Gift shop', review: 'Review your cart.',
    waiting: 'Scout is checking…', sending: 'Sending cart…', done: 'Mock receipt', expired: 'Prices expired.',
  }
  return <main className="practice-store" aria-label="Fake Store">
    <section className="copy">
      <div className="eyebrow">Fake Store · Practice checkout</div>
      <h1 className="display" aria-live="polite">{titles[stage]}</h1>
      {stage === 'loading' && <p role="status">Fetching electronics from Fake Store…</p>}
      {(stage === 'failed' || stage === 'expired') && <>
        <p role="alert">{stage === 'expired' ? 'Refresh the catalog and review the latest prices.' : 'We couldn’t load the catalog.'}</p>
        <button type="button" className="bare" onClick={() => action('Refresh', refresh)}><RefreshCw size={17} /> Refresh catalog</button>
      </>}
      {choosing && <>
        <p className="hook">Pick up to six gifts. {available ? 'Review them yourself or let Scout check the list.' : 'Review your picks before confirming the practice cart.'}</p>
        {error && <p role="alert">{error}</p>}
        <button type="button" className="primary" disabled={!ids.length} onClick={() => action('Local review', () => {
          setReference(''); setError(''); setStage('review')
        })}>Review locally <ArrowRight size={21}/></button>
        {available && <div className="routine-options">
          <button type="button" className="bare" disabled={!ids.length} onClick={() => action('Ask Scout', () => send('scout'))}>Ask Scout</button>
          <small>Uses Grok Bot credits.</small>
        </div>}
      </>}
      {stage === 'waiting' && <p role="status">Scout’s cart will appear here automatically. Ref {reference}</p>}
      {stage === 'review' && <>
        <p className="hook">{reference ? 'Scout checked your selections.' : 'You reviewed these gifts locally.'} Confirm to send the list to Fake Store.</p>
        <button type="button" className="primary" onClick={() => action('Confirm', () => send('checkout'))}>
          Confirm mock checkout <ArrowRight size={21}/>
        </button>
        <button type="button" className="bare" onClick={() => action('Edit', () => { setReference(''); setStage('select') })}>
          <ArrowLeft size={17}/> Edit selection
        </button>
      </>}
      {stage === 'sending' && <p role="status">Waiting for Fake Store to confirm your practice cart.</p>}
      {completed && <>
        <p className="hook">Fake Store confirmed cart #{cartId}. Choose a gift to prepare a manual search with Gizmo.</p>
        <button type="button" className="bare" onClick={() => action('New cart', refresh)}><RefreshCw size={17}/> Start a new cart</button>
      </>}
      <small>Simulation only. No payment, order or shipment.</small>
    </section>
    <section className="store-slip" aria-label="Electronics">
      <div className="slip-title"><b>{choosing ? 'Electronics' : completed ? 'Cart #' + cartId : 'Your gifts'}</b><ShoppingBag/></div>
      <div className="slip-time" aria-live="polite">{ids.length} of 6 selected · USD</div>
      {(choosing ? catalog?.items : selected)?.map(item => {
        const checked = ids.includes(item.id)
        return <div className="practice-item" key={item.id}>
          {choosing ? <label className="owned">
            <input type="checkbox" checked={checked} disabled={!checked && ids.length >= 6}
              onChange={() => action('Select item', () => setIds(checked ? ids.filter(id => id !== item.id) : [...ids, item.id]))}/>
            <span>{item.title}</span>
          </label> : <b>{item.title}</b>}
          <strong>{price(item.cents)}</strong>
          {completed && <button type="button" className="bare" aria-label={'Prepare manual search for ' + item.title}
            onClick={() => action('Prepare manual', () => onManual(item.title))}><BookOpen size={16}/> Prepare manual search</button>}
        </div>
      })}
      <div className="slip-total"><b>Mock total</b><strong>{price(total)}</strong></div>
    </section>
  </main>
}
