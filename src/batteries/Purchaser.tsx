import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ShoppingBag, X } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { purchaseOffers } from '../../shared/purchaser'
import { trace } from '../monitoring'
import { waitForResult } from './waitForResult'
import './purchaser.css'

type Stage = 'ready' | 'sending' | 'waiting' | 'unknown' | 'failed' | 'review' | 'done'
const usd = (cents: number) => '$' + (cents / 100).toFixed(2)
const click = (name: string, fn: () => void) => Sentry.startSpan({ name, op: 'ui.click' }, fn)

export function Purchaser({ items }: { items: string[] }) {
  const cart = purchaseOffers(items)
  // A changed packing list must never inherit another list’s pending cart or receipt.
  return cart && <PurchaseOrder key={cart.approvedItems.join(',')} cart={cart} />
}

function PurchaseOrder({ cart }: { cart: NonNullable<ReturnType<typeof purchaseOffers>> }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const activeJob = useRef<AbortController | null>(null)
  useEffect(() => () => activeJob.current?.abort(), [])
  const [available, setAvailable] = useState(false)
  const [stage, setStage] = useState<Stage>('ready')
  const [ref, setRef] = useState('')
  const [error, setError] = useState('')
  const picks = cart.approvedItems.map(item => cart.offers
    .filter(o => o.item === item && o.inStock).sort((a, b) => a.cents - b.cents)[0])
  const total = picks.reduce((sum, row) => sum + row.cents, 0)

  function open() {
    dialog.current?.showModal()
    if (stage !== 'ready' || !/^https?:$/.test(location.protocol) || !crypto.randomUUID) return
    void trace('Check purchaser availability', async () => {
      const res = await fetch('/api/routines/team', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
      setAvailable(res.ok && (await res.json()).available === true)
    }).catch(() => setAvailable(false))
  }

  function compareLocally() {
    activeJob.current?.abort()
    activeJob.current = null
    setError('')
    setRef('')
    setStage('review')
  }

  function fail(message: string) {
    setError(message)
    setStage('failed')
  }

  async function ask() {
    if (!available || activeJob.current || stage !== 'ready') return
    const controller = new AbortController()
    activeJob.current = controller
    const { signal } = controller
    setStage('sending')
    const requestId = crypto.randomUUID()
    const reference = requestId.slice(0, 8)
    setRef(reference)
    try {
      const state = await trace('Request Scout cart', async () => {
        const res = await fetch('/api/routines/batteries', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'purchase', items: cart.approvedItems, requestId }),
          redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
        })
        const result = await res.json()
        if (result.requestId !== requestId || result.status === 'unknown') return 'unknown' as const
        return res.status === 200 && result.status === 'accepted' ? 'waiting' as const : 'rejected' as const
      }).catch(() => 'unknown' as const)
      if (signal.aborted) return
      if (state === 'rejected') return fail('Scout’s routine declined the request.')
      setStage(state)
      const reply = await waitForResult(requestId, signal)
      if (signal.aborted) return
      const parts = reply.replace(/\*\*|`/g, '').split('|').map(part => part.trim().toUpperCase())
      const ids = parts[2]?.split(',').map(id => id.trim())
      if (parts.length !== 3 || parts[0] !== reference.toUpperCase() || parts[1] !== 'CART' ||
        ids.length !== picks.length || !picks.every(row => ids.includes(row.id))) {
        return fail('Scout’s answer didn’t match the items or the lowest in-stock offers.')
      }
      setStage('review')
    } catch {
      if (!signal.aborted) {
        Sentry.captureException(new Error('Scout cart unavailable'))
        fail('We couldn’t retrieve Scout’s cart. You can still compare prices locally.')
      }
    } finally {
      if (activeJob.current === controller) activeJob.current = null
    }
  }
  const title = stage === 'done' ? 'Mock receipt' : stage === 'review' ? 'Review your cart' : 'Scout · Purchaser'
  return <>
    <button className="primary send-purchaser" type="button" onClick={() => click('Open purchaser', open)}>
      Send to Purchaser <ShoppingBag size={20} />
    </button>
    {createPortal(<dialog className="purchaser" aria-labelledby="purchase-heading" ref={dialog}>
      <div className="purchase-head">
        <h2 id="purchase-heading">{title}</h2>
        <button type="button" aria-label="Close purchaser" onClick={() => dialog.current?.close()}><X /></button>
      </div>
      <p>{stage === 'done' ? 'Simulated order complete. No payment or shipment.' :
        'Compare fictional store offers for your packing list. Nothing will be purchased.'}</p>
      {stage === 'waiting' || stage === 'sending' || stage === 'unknown' || stage === 'failed' ? <>
        {error ? <p role="alert">{error}</p> : <p role="status">
          <span className="spinner" aria-hidden="true" />
          {stage === 'sending' ? 'Sending your list to Scout…' : stage === 'unknown' ?
            'Checking delivery. We won’t send the list twice.' :
            'Scout is comparing prices. Your cart will appear here automatically.'}
        </p>}
        <small>Reference <b>{ref}</b></small>
        {stage !== 'sending' && <button className="bare" type="button"
          onClick={() => click('Compare packing list locally', compareLocally)}>Compare locally instead</button>}
      </> : <>
        {stage !== 'ready' && <div className="eyebrow">{ref ? 'Scout · Ref ' + ref : 'Local comparison'}</div>}
        {picks.map(row => <div key={row.id} className="purchase-row">
          <b>{row.name}</b>
          {stage === 'ready' ? <span>× 1</span> : <>
            <span>{usd(row.cents)}</span>
            <small>{row.store} {stage === 'review' && cart.offers.filter(o => o.item === row.item && o.id !== row.id)
              .map(o => ' · ' + o.store + ' ' + usd(o.cents))}</small>
          </>}
        </div>)}
        {stage === 'ready' ? <>
          {available && <>
            <p>Send these items to Scout using Grok Bot credits.</p>
            <button type="button" className="primary" onClick={() => click('Ask Scout', ask)}>Ask Scout</button>
          </>}
          <button type="button" className={available ? 'bare' : 'primary'}
            onClick={() => click('Compare packing list locally', compareLocally)}>Compare locally</button>
        </> : <>
          <div className="sum">Mock total <strong>{usd(total)}</strong></div>
          {stage === 'review' ? <button className="primary" type="button"
            onClick={() => click('Confirm simulated purchase', () => setStage('done'))}>Confirm mock checkout</button>
            : <button className="bare" type="button" onClick={() => dialog.current?.close()}>Back to packing list</button>}
        </>}
      </>}
    </dialog>, document.body)}
  </>
}
