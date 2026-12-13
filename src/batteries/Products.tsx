import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, Camera, RefreshCw, Smartphone, Star, TrainFront } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { productIds, products, quoteLifetimeMs, type Listing, type ProductId, type StoreQuote } from '../../shared/products'
import { IkeaCheckout } from './IkeaCheckout'
import { Assembly, starryCredit } from './Assembly'
import { Budget } from './Budget'
import { RoutineReceipt, type useRoutine } from './Routine'
import { trace } from '../monitoring'
import './products.css'

const icons = { lillabo: TrainFront, apple: Smartphone, polaroid: Camera, strala: Star }
const dollars = (cents: number) => '$' + (cents / 100).toFixed(2)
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
  const params = new URLSearchParams(location.search)
  const fromStore = params.get('gift') === id && /^[1-9]\d{0,3}$/.test(params.get('budget') ?? '')
  const [budget, setBudget] = useState(fromStore ? params.get('budget')! : String(item.budget))
  const [owned, setOwned] = useState(fromStore && params.get('owned') === '1')
  const [checked, setChecked] = useState(false)
  const [hasScout, setHasScout] = useState(false)
  useEffect(() => {
    if (id !== 'lillabo' || !routine.available) return
    let current = true
    void trace('Check Scout connection', async () => {
      const res = await fetch('/api/routines/team', {cache:'no-store', signal:AbortSignal.timeout(5000)})
      if (res.ok && (await res.json()).available === true && current) setHasScout(true)
    }).catch(() => {})
    return () => { current = false }
  }, [id, routine.available])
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
      timer = window.setTimeout(() => setState('expired'), Math.max(0, Date.parse(result.checkedAt) + quoteLifetimeMs - Date.now()))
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
  const live = id === 'lillabo' && receipt?.status === 'complete' && 'kind' in receipt.job
  const host = 'http://127.0.0.1:5182/batteries/?' + new URLSearchParams({
    gift: id, budget, owned: owned ? '1' : '0',
  }) + '#products'
  const balance = Number(budget) * 100 - (total ?? 0)
  return <main className="real-products" aria-label={item.name}>
    <section className="copy">
      {live && receipt?.result ? <IkeaCheckout quote={state === 'ready' ? quote : undefined}
        budget={Number(budget)} owned={owned} answer={receipt.result} manualId={receipt.requestId}
        clear={routine.clear} refresh={update} setOwned={setOwned} setBudget={setBudget} />
      : receipt ? <RoutineReceipt receipt={receipt} viaVault={routine.viaVault} back={() => {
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
          {routine.publicDemo ? <button type="button" className="primary" disabled={!valid || state !== 'ready'}
            onClick={() => setChecked(true)}>Check budget <ArrowRight/></button>
            : <button type="button" className="primary"
            disabled={!routine.available || !valid || state !== 'ready' || !quote}
            onClick={() => quote && routine.send(id, +budget, owned, quote.quoteId)}>
            Send to Grok Bot <ArrowRight />
          </button>}
        </div>
        <div className="routine-options">
          {routine.publicDemo && valid ? <>
            {checked && total && state === 'ready' && <p role="status"><b>{dollars(Math.abs(balance))} {balance < 0 ? 'over budget' : 'left'}.</b> {item.box} {item.fit}</p>}
            <details className="host-link">
              <summary>Use live Grok Bots</summary>
              <p>Start the <a href="https://github.com/sriverag/batteries-not-included#connect-live-grok-bots-with-1password-developer-tools"
                target="_blank" rel="noreferrer">1Password host</a> on this computer. It will recheck the price before you send anything.</p>
              <a className="bare" href={host} rel="noreferrer">Continue on this computer <ArrowRight size={16}/></a>
            </details>
          </> : !valid ? 'Enter a whole dollar budget from $1 to $9,999.' : routine.available
            ? <span>Uses Grok Bot credits.{routine.viaVault && ' Credentials via 1Password.'}</span>
            : 'Connect the Gizmo routine to send a gift check.'}
        </div>
        {hasScout && <div className="live-ikea">
          <button type="button" className="bare" disabled={!valid || state !== 'ready'}
            onClick={() => routine.findManual(item.url)}>Verify with Gizmo <ArrowRight size={18}/></button>
          <small>Check IKEA’s instructions, then ask Scout to add any missing items to your cart. {routine.starry && starryCredit}</small>
        </div>}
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
    {live && receipt.result && <Assembly key={receipt.requestId} product={item.url} answer={receipt.result}
      reference={receipt.requestId} enabled={routine.starry} />}
  </main>
}

export function Products({ routine }: { routine: Routine }) {
  const requested = new URLSearchParams(location.search).get('gift')
  const [id, select] = useState<ProductId>(requested && Object.hasOwn(products, requested) ? requested as ProductId : 'lillabo')
  return <>
    {!routine.receipt && <nav className="store-choices" aria-label="Real gift examples">
      {productIds.map(key => {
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
