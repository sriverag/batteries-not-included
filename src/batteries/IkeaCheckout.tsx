import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { parseReply } from '../../shared/manualLibrary'
import { products, type StoreQuote } from '../../shared/products'
import { trace } from '../monitoring'
import { waitForResult } from './waitForResult'
import { Budget } from './Budget'

type Props = {
  quote?: StoreQuote; budget: number; owned: boolean; answer: string; manualId: string
  clear: () => void; refresh: () => void; setOwned: (value: boolean) => void; setBudget: (value: string) => void
}
const money = (cents: number) => '$' + (cents / 100).toFixed(2)

export function IkeaCheckout({ quote, budget, owned, answer, manualId, clear, refresh, setOwned, setBudget }: Props) {
  const [step, setStep] = useState<'manual'|'pending'|'review'|'done'|'failed'>('manual')
  const active = useRef<AbortController | null>(null)
  const [reference, setReference] = useState('')
  useEffect(() => () => active.current?.abort(), [])
  const manual = parseReply(answer, manualId)
  const source = manual.sources?.find(s => s.url.href === products.lillabo.url)
  const verified = source && /lillabo/i.test(manual.name ?? '') && manual.items?.some(i => /\bAAA\b/i.test(i))
  const total = quote && quote.gift.cents + (owned ? 0 : quote.extra.cents)
  const balance = budget * 100 - (total ?? 0)
  const valid = Number.isInteger(budget) && budget > 0 && budget <= 9999
  const stocked = quote?.gift.inStock === true && (owned || quote.extra.inStock === true)
  const ready = !!verified && valid && balance >= 0 && stocked
  const [reviewed, setReviewed] = useState('')

  async function scout() {
    if (!quote || !ready || active.current || step !== 'manual') return
    const requestId = crypto.randomUUID()
    const ref = requestId.slice(0, 8)
    const controller = new AbortController()
    const { signal } = controller
    active.current = controller
    setReference(ref)
    setStep('pending')
    try {
      const response = await trace('Send verified IKEA items to Scout', () => fetch('/api/routines/batteries', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
        body: JSON.stringify({ kind: 'ikea', requestId, quoteId: quote.quoteId, manualId, haveExtra: owned, budget }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
      })).catch(() => undefined)
      if (response && !response.ok && response.status !== 504) throw new Error('Unverified selection')
      const reply = await waitForResult(requestId, signal)
      const expected = ref + '|CART|L1' + (owned ? '' : ',L2')
      if (reply.replace(/\s/g, '').toUpperCase() !== expected.toUpperCase()) throw new Error('Cart mismatch')
      if (!signal.aborted) {
        setReviewed(quote.quoteId)
        setStep('review')
      }
    } catch {
      if (!signal.aborted) {
        Sentry.captureException(new Error('Unconfirmed IKEA cart'))
        setStep('failed')
      }
    } finally {
      active.current = null
    }
  }

  const title = !verified ? 'Check the model.' : step === 'manual' ? 'Two AAAs to go.' :
    step === 'pending' ? 'Scout is checking…' : step === 'review' ? 'Review the cart.' :
      step === 'done' ? 'Ready to wrap.' : 'Cart unconfirmed.'
  return <div className="live-ikea">
    <div className="eyebrow">Gizmo · {manualId.slice(0,8)} {reference && ' / Scout · ' + reference}</div>
    <h1 className="display" aria-live="polite">{title}</h1>
    {verified ? <>
      <p className="hook">IKEA recommends two rechargeable HR03 AAA 1.2 V batteries. The LADDA pack has four.</p>
      <a className="bare" href={source.url.href} target="_blank" rel="noreferrer">IKEA’s recommendation <ArrowUpRight size={17}/></a>
      {step === 'manual' && <>
        <label className="owned"><input type="checkbox" checked={owned} onChange={e => setOwned(e.target.checked)}/>{products.lillabo.owned}</label>
        {quote ? <>
          <div className="actions">
            <Budget amount={budget ? String(budget) : ''} set={setBudget}/>
            <button className="primary" type="button" disabled={!ready}
              onClick={() => Sentry.startSpan({ name:'Ask Scout about IKEA', op:'ui.click' }, scout)}>
              Send to Scout <ArrowRight size={19}/>
            </button>
          </div>
          <small>{!stocked ? 'Stock unconfirmed. Refresh prices.' : !valid ? 'Enter a whole-dollar budget.' :
            balance < 0 ? money(-balance) + ' over budget. Adjust the budget or check your supplies.' :
            'Uses Grok Bot credits. Scout will review the in-stock items and prices.'}</small>
        </> : <button type="button" className="bare" onClick={refresh}>Refresh prices</button>}
      </>}
      {step === 'pending' && <p className="team-wait" role="status"><span className="spinner"/>Scout’s cart will appear automatically.</p>}
      {step === 'review' && (reviewed === quote?.quoteId && ready ? <>
        <p>{owned ? 'Train only. Batteries at home.' : 'One train and one four-pack.'} {money(balance)} left before tax and shipping.</p>
        <button className="primary" type="button" onClick={() => Sentry.startSpan({ name: 'Approve mock IKEA cart', op: 'ui.click' },
          () => setStep('done'))}>Confirm mock checkout <ArrowRight size={19}/></button>
      </> : <p role="alert">The prices expired. Recheck the listings before continuing.</p>)}
      {step === 'done' && <p role="status">Mock checkout complete. {owned ? 'Pack two batteries from home.' : 'Pack two batteries with the train. Keep the other two as spares.'}</p>}
      {step === 'failed' && <p role="alert">Scout’s answer could not be verified. No second request was sent.</p>}
      <small>Simulation only. No store login, charge or shipment.</small>
    </> : <p role="alert">Gizmo couldn’t verify this exact locomotive and its batteries on IKEA’s US listing.</p>}
    {step !== 'pending' && <button className="bare" type="button" onClick={clear}><ArrowLeft size={17}/>Back to products</button>}
  </div>
}
