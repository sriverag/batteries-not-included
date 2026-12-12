import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, Camera, Headphones, LampDesk, RefreshCw, TrainFront } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { products, quoteLifetimeMs, type Listing, type ProductId, type StoreQuote } from '../../shared/products'
import { Budget } from './Budget'
import { RoutineReceipt, type useRoutine } from './Routine'
import { trace } from '../monitoring'
import './products.css'

const icons = { lillabo: TrainFront, polaroid: Camera, apple: Headphones, tertial: LampDesk }
const dollars = (cents: number) => '$' + (cents / 100).toFixed(2)
const choices = Object.keys(products) as ProductId[]
type Routine = ReturnType<typeof useRoutine>

function Line({ name, link, listing }: { name: string; link: string; listing?: Listing }) {
  return <div className="store-line">
    <a href={link} target="_blank" rel="noopener noreferrer">{name} <ArrowUpRight size={16} /></a>
    <b>{listing ? dollars(listing.cents) : '—'}</b>
    <small>{listing && (listing.inStock == null ? 'Stock unknown' :
      listing.inStock ? 'In stock online' : 'Out of stock online')}</small>
  </div>
}

function Offer({ id, routine }: { id: ProductId; routine: Routine }) {
  const item = products[id]
  const [budget, setBudget] = useState(String(item.budget))
  const [owned, setOwned] = useState(false)
  const [revision, refresh] = useState(0)
  const [quote, setQuote] = useState<StoreQuote>()
  const [state, setState] = useState<'loading' | 'ready' | 'failed' | 'expired'>('loading')
  const valid = Number.isInteger(+budget) && +budget > 0 && +budget <= 9999
  const receipt = routine.receipt
  const total = quote && quote.gift.cents + (owned ? 0 : quote.extra.cents)

  useEffect(() => {
    let active = true
    let timer: number
    void trace('GET retailer prices', async () => {
      const res = await fetch('/api/routines/batteries/products/' + id, {
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
      })
      if (!res.ok) throw new Error('Price lookup unavailable')
      const result: StoreQuote = await res.json()
      if (result.giftId !== id || !result.quoteId || !result.gift?.cents || !result.extra?.cents) {
        throw new Error('Incomplete retailer data')
      }
      if (!active) return
      setQuote(result)
      setState('ready')
      timer = window.setTimeout(() => setState('expired'), quoteLifetimeMs)
    }).catch(() => { if (active) setState('failed') })
    return () => { active = false; window.clearTimeout(timer) }
  }, [id, revision])

  function update() {
    Sentry.startSpan({ name: 'Refresh retail prices', op: 'ui.click' }, () => {
      setQuote(undefined)
      setState('loading')
      refresh(n => n + 1)
    })
  }
  return <main className="real-products" aria-label={item.name}>
    <section className="copy">
      {receipt ? <RoutineReceipt receipt={receipt} viaVault={routine.viaVault} back={() => {
        if (receipt.status === 'expired') update()
        routine.clear()
      }}/> : <>
        <div className="eyebrow">Batteries Not Included / {item.store}</div>
        <h1 className="display">{item.name}</h1>
        <p className="hook">“{item.wish}”</p>
        <label className="owned">
          <input type="checkbox" checked={owned} onChange={e => setOwned(e.currentTarget.checked)} />
          {item.owned}
        </label>
        <div className="actions">
          <Budget amount={budget} set={setBudget}/>
          <button type="button" className="primary"
            disabled={!routine.available || !valid || state !== 'ready' || !quote}
            onClick={() => quote && routine.send(id, +budget, owned, quote.quoteId)}>
            Send to Grok Bot <ArrowRight />
          </button>
        </div>
        <div className="routine-options">
          {!valid ? 'Enter a whole dollar budget from $1 to $9,999.' : routine.available
            ? <span>Uses Grok Bot credits.{routine.viaVault && ' Credentials via 1Password.'}</span>
            : 'Connect the Gizmo routine to send a gift check.'}
        </div>
      </>}
    </section>
    <section className="store-slip" aria-label="Store listings">
      <div className="slip-title">
        <b>{item.store} US</b>
        {!receipt && <button type="button" className="bare" disabled={state === 'loading'} onClick={update}>
          <RefreshCw size={15} />Refresh prices
        </button>}
      </div>
      <div role="status" className="slip-time">
        {state === 'loading' && 'Checking both listings…'}
        {state === 'failed' && 'Couldn’t verify both prices. Refresh to try again.'}
        {state === 'expired' && 'Prices expired. Refresh before sending.'}
        {state === 'ready' && quote && 'Checked ' + new Date(quote.checkedAt).toLocaleTimeString('en-US')}
      </div>
      <Line name={item.name} link={item.url} listing={quote?.gift} />
      <Line name={item.extra} link={item.extraUrl} listing={quote?.extra} />
      <div className="slip-total"><b>{owned ? 'Gift only' : 'Subtotal'}</b><strong>{total ? dollars(total) : '—'}</strong></div>
      <small>Standard USD prices before tax and shipping. Local pickup unconfirmed.</small>
      <details><summary>Box contents &amp; fit</summary>{item.box} {item.fit}</details>
    </section>
  </main>
}

export function Products({ routine }: { routine: Routine }) {
  const [id, select] = useState<ProductId>('lillabo')
  return <>
    {!routine.receipt && <nav className="store-choices" aria-label="Real gift examples">
      {choices.map(key => {
        const Icon = icons[key]
        return <button type="button" key={key} aria-pressed={id === key}
          onClick={() => Sentry.startSpan({ name: 'Select retailer product', op: 'ui.click' }, () => select(key))}>
          <Icon aria-hidden="true" /> {products[key].label}
        </button>
      })}
    </nav>}
    <Offer key={id} id={id} routine={routine} />
  </>
}
