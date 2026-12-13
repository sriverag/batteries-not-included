import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Bike, BookOpen, Check, CirclePlay, Lightbulb, Mail, RotateCcw, ShoppingBasket, TrainFront } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { cart, isTrainSupply, parseHolly, parseScout, shops, supplyOffers } from '../../shared/team'
import { findManual, parseReply, saveManual } from '../../shared/manualLibrary'
import { products } from '../../shared/products'
import { trace } from '../monitoring'
import { waitForResult } from './waitForResult'
import { Affinity } from './Affinity'
import { Assembly, bobCredit } from './Assembly'
import { HollySchedule } from './HollySchedule'
import { Pay, readCheckout } from './Pay'
import { coffeeOrder, frotherOrder, demoOrders, railwayOrders, type ReceiptSnapshot } from '../../shared/affinity'
import './team.css'

const team = ['Holly', 'Scout', 'Gizmo']
const duties = ['Gift ideas', 'Checkout', 'Manual check']
const train = products.lillabo.url
const money = (cents: number) => '$' + (cents / 100).toFixed(2)
type Step = 'history' | 'basket' | 'checkout' | 'order' | 'list' | 'supplies'
type Pending = { ref: string; state: 'sending' | 'accepted' | 'unknown' | 'rejected' | 'unverified' | 'unavailable' | 'disconnected' }
const activity = [
  'Holly is checking the wish list against past purchases.',
  'Scout is comparing in-stock offers for the gifts you chose.',
  'Gizmo is checking IKEA’s instructions for anything missing from the box.',
]
const failures: Partial<Record<Pending['state'], string>> = {
  disconnected: 'The reply tunnel is unavailable. No job was sent. Check the connection in the 1Password panel.',
  rejected: 'The routine declined this request. Check its settings before starting over.',
  unverified: 'The answer didn’t match the request or its sources. The team stopped here.',
  unavailable: 'The team couldn’t retrieve the answer. Check the routine before sending again.',
}
type Extras = { items: string[]; links: string[]; note: string }
type Rows = ReadonlyArray<(typeof shops)[number]>
const pair = '2 × AAA (HR03) 1.2 V batteries'

function Recommendations({ idea, rows, extras }: { idea: ReturnType<typeof parseHolly>; rows: Rows; extras: Extras }) {
  const savings = rows.reduce((sum, pick) => {
    const alternative = [...shops, ...supplyOffers].find(row => row.item === pick.item && row.id !== pick.id && row.inStock)
    return sum + (alternative ? alternative.cents - pick.cents : 0)
  }, 0)
  const withHelmet = rows.some(row => row.item === 'helmet')
  return <section aria-label="Bot recommendations" className="team-picks">
    <h2>What the Bots recommended</h2>
    <dl>
      <dt>Holly</dt>
      <dd>{idea?.reason ?? (withHelmet ? 'A helmet to go with the bicycle.' : 'The train was the only gift selected.')}</dd>
      <dt>Scout</dt>
      <dd>{withHelmet && 'The $19.99 helmet sold out. '}The lowest in-stock picks saved {money(savings)} compared with the other available offers.</dd>
      <dt>Gizmo</dt>
      <dd>{extras.items.map(item => <div key={item}>{item}</div>)}
        {!extras.items.length && 'No additional supplies listed.'}
      </dd>
    </dl>
  </section>
}

function verifiedItems(items: unknown, catalog: typeof demoOrders) {
  return Array.isArray(items) && new Set(items).size === items.length &&
    items.every(item => catalog.some(order => item === order.item))
}

function useReceipts(enabled: boolean, watching: boolean) {
  const [inbox, setInbox] = useState<ReceiptSnapshot | 'error'>()
  const [revision, refresh] = useState(0)
  useEffect(() => {
    if (!enabled) { setInbox(undefined); return }
    if (!watching) return
    const controller = new AbortController()
    const { signal } = controller
    async function check() {
      try {
        const result = await trace('Check demo receipts', async () => {
          const res = await fetch('/api/routines/team/receipts', {
            cache: 'no-store', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
          })
          if (!res.ok) throw new Error('Receipt lookup unavailable')
          const data: ReceiptSnapshot = await res.json()
          if (typeof data.snapshotId !== 'string' || !data.snapshotId || !Number.isFinite(data.checkedAt) ||
            !verifiedItems(data.items, demoOrders) ||
            (data.coffeeItems !== undefined && !verifiedItems(data.coffeeItems, [coffeeOrder, frotherOrder])) ||
            (data.railwayItems !== undefined && !verifiedItems(data.railwayItems, railwayOrders)) ||
            (data.ignoredDaily !== undefined && (!Number.isSafeInteger(data.ignoredDaily) || data.ignoredDaily < 0))) {
            throw new Error('Incomplete receipt lookup')
          }
          return data
        })
        if (!signal.aborted) setInbox(result)
      } catch {
        if (!signal.aborted) setInbox('error')
      }
    }
    void check()
    const timer = window.setInterval(check, 30_000)
    return () => { controller.abort(); window.clearInterval(timer) }
  }, [enabled, watching, revision])
  return { inbox, retry: () => { setInbox(undefined); refresh(value => value + 1) } }
}

function Checkout({ rows, receipt }: { rows: Rows; receipt: boolean }) {
  return <>
    <div className="slip-title"><b>{receipt ? 'Receipt' : 'Compare stores'}</b><ShoppingBasket /></div>
    {rows.map(choice => <div className="team-row" key={choice.id}>
      <div><b>{choice.name}</b><strong>{money(choice.cents)}</strong></div>
      <small>{choice.store}</small>
      {!receipt && [...shops, ...supplyOffers].filter(o => o.item === choice.item && o.id !== choice.id).map(o =>
        <small key={o.id}>{o.store} · {o.inStock ? money(o.cents) : 'Out of stock'}</small>)}
    </div>)}
    <div className="slip-total"><b>Total</b><strong>{money(rows.reduce((sum, row) => sum + row.cents, 0))}</strong></div>
    <small>{receipt ? 'Simulated order. No payment or shipment.' : 'Fictional prices and stock. No store visit.'}</small>
  </>
}

export function Team({ visible = true }: { visible?: boolean }) {
  const [restored] = useState(readCheckout)
  const [complete, setComplete] = useState<'stripe' | 'local'>()
  const [available, setAvailable] = useState(false)
  const [publicDemo, setPublicDemo] = useState(false)
  const [viaVault, setViaVault] = useState(false)
  const [hasMail, setHasMail] = useState(false)
  const [bob, setBob] = useState(false)
  const [assembly, setAssembly] = useState<React.ComponentProps<typeof Assembly>>()
  const [useSample, setUseSample] = useState(false)
  const [live, setLive] = useState(false)
  const [step, setStep] = useState<Step>(restored ? 'list' : 'history')
  const [sampleOwned, setOwned] = useState(false)
  const [helmet, setHelmet] = useState(restored?.helmet ?? false)
  const [idea, setIdea] = useState<ReturnType<typeof parseHolly>>()
  const [hollyRef, setHollyRef] = useState('')
  const [rows, setRows] = useState<Rows>(() => restored ?
    [...cart(restored.helmet), ...(restored.batteries ? cart(false, true) : [])] : [])
  const [pending, setPending] = useState<Pending>()
  const [extras, setExtras] = useState<Extras | undefined>(restored ?
    { items: [pair], links: [train], note: 'LILLABO · IKEA' } : undefined)
  const [packed, setPacked] = useState<string[]>(restored && !restored.batteries ? [pair] : [])
  const [supplyCart, setSupplyCart] = useState<Rows>([])
  const boughtPack = rows.some(row => row.item === 'lillabo-aaa')
  const covered = (item: string) => packed.includes(item) || (boughtPack && isTrainSupply(item))
  const missing = extras?.items.filter(item => !covered(item)) ?? []
  const canSend = missing.length > 0 && missing.every(isTrainSupply)
  const reviewing = step === 'supplies'
  const followUp = reviewing || (step === 'list' && pending)
  const activeJob = useRef<AbortController | null>(null)
  const stage = step === 'history' ? 0 : step === 'basket' || step === 'checkout' || followUp ? 1 : 2
  const agent = team[stage]
  const cached = live && step === 'checkout' ? findManual(train) : undefined
  const failure = pending && failures[pending.state]
  const fresh = !pending && step === 'history'
  const tracking = hasMail && live && !useSample
  const { inbox, retry } = useReceipts(tracking, fresh && visible)
  const snapshot = tracking && inbox && inbox !== 'error' ? inbox : undefined
  const ready = !tracking || (snapshot?.items.includes('Bicycle') && snapshot.items.includes('Bike light'))
  const owned = tracking ? Boolean(snapshot?.items.includes('Bicycle helmet')) : sampleOwned
  const railway = railwayOrders.filter(order => snapshot?.railwayItems?.includes(order.item))
  const coffee = [coffeeOrder, frotherOrder].filter(order => snapshot?.coffeeItems?.includes(order.item))
  const receipts = [...demoOrders.filter(order => publicDemo ? owned || order.item !== 'Bicycle helmet' :
    snapshot?.items.includes(order.item)), ...coffee, ...railway]

  useEffect(() => () => activeJob.current?.abort(), [])
  useEffect(() => {
    if (!/^https?:$/.test(location.protocol) || !crypto.randomUUID) return
    let active = true
    void trace('GET /api/routines/team', async () => {
      const result = await fetch('/api/routines/team', { cache:'no-store', signal:AbortSignal.timeout(5000) })
      if (!result.ok) return
      const config = await result.json()
      if (active) setPublicDemo(config.publicDemo === true)
      if (active && config.available === true) {
        setAvailable(true)
        setHasMail(config.agentMail === true)
        setBob(config.starry === true)
        setViaVault(config.launcher === '1password')
      }
    }).catch(() => { /* Keep local replay available. */ })
    return () => { active = false }
  }, [])

  function advance(next: Step) {
    setStep(next)
    setPending(undefined)
  }

  function restart() {
    activeJob.current?.abort()
    activeJob.current = null
    setHelmet(false)
    setComplete(undefined)
    setOwned(false)
    setUseSample(false)
    retry()
    setIdea(undefined)
    setHollyRef('')
    setRows([])
    setPacked([])
    setSupplyCart([])
    setExtras(undefined)
    setAssembly(undefined)
    advance('history')
  }

  function reviewScheduled(items: string[], requestId: string, result: string) {
    if (!snapshot || !fresh || snapshot.items.join() !== items.join()) return
    applyReply(result, requestId.slice(0, 8))
  }

  function reviewSupplies(picks: Rows) {
    setSupplyCart(picks)
    advance('supplies')
  }

  function finishSupplies() {
    if (boughtPack || !canSend || !supplyCart.length) return
    setRows(previous => [...previous, ...supplyCart])
    setSupplyCart([])
    advance('list')
  }

  function replay() {
    if (step === 'history') {
      setIdea({ suggestHelmet: !owned, reason: owned ? 'The helmet appears in the purchase history. Skip a duplicate.'
        : 'A helmet goes with the bicycle. The light is already on the receipt. Check the helmet size before adding it.' })
      advance('basket')
    } else if (step === 'basket') {
      setRows(cart(helmet))
      advance('checkout')
    } else if (step === 'order') {
      setExtras({ items: [pair], links: [train], note: 'Local replay · IKEA lists the batteries separately.' })
      advance('list')
    } else if (step === 'list' && canSend) {
      reviewSupplies(cart(false, true))
    }
  }

  async function ask() {
    if (step === 'list' && !canSend) return
    if (!live) return replay()
    if (activeJob.current || pending || !available || (step === 'history' && !ready)) return
    const controller = new AbortController()
    activeJob.current = controller
    const { signal } = controller
    const requestId = crypto.randomUUID()
    const ref = requestId.slice(0, 8)
    const job = step === 'history' ? { kind:'holly', ...(snapshot ? { snapshotId:snapshot.snapshotId } : { helmetOwned:owned }) } : step === 'basket'
      ? { kind:'scout', helmet, hollyRef } : step === 'list'
      ? { kind:'supplies', items:['lillabo-aaa'] } : { kind:'manual', product:train }
    if (job.kind === 'manual') setStep('order')
    setPending({ ref, state:'sending' })
    try {
      const state = await trace('Send gift handoff to ' + (job.kind === 'manual' ? 'Gizmo' : job.kind === 'supplies' ? 'Scout' : agent), async () => {
        const res = await fetch('/api/routines/batteries', {
          method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({requestId, ...job}),
          redirect:'error', signal:AbortSignal.any([signal, AbortSignal.timeout(25000)]),
        })
        const result = await res.json()
        if (result.requestId !== requestId) return 'unknown' as const
        if (res.status === 200 && result.status === 'accepted') return 'accepted' as const
        if (res.status === 503 && result.status === 'disconnected') return 'disconnected' as const
        return result.status === 'unknown' ? 'unknown' as const : 'rejected' as const
      }).catch(() => 'unknown' as const)
      if (signal.aborted) return
      setPending({ ref, state })
      if (state === 'rejected' || state === 'disconnected') return
      // An uncertain POST might already have spent a credit. Only poll its original ID.
      const answer = await waitForResult(requestId, signal)
      if (!signal.aborted) applyReply(answer, ref, requestId)
    } catch {
      if (!signal.aborted) {
        Sentry.captureException(new Error('Gift team answer unavailable'))
        setPending({ ref, state:'unavailable' })
      }
    } finally {
      if (activeJob.current === controller) activeJob.current = null
    }
  }

  function applyReply(text: string, ref: string, requestId?: string) {
    const invalid = () => setPending({ ref, state:'unverified' })
    if (step === 'history') {
      const suggestion = parseHolly(text, ref, owned)
      if (!suggestion) return invalid()
      setIdea(suggestion)
      setHollyRef(ref)
      advance('basket')
    } else if (step === 'basket') {
      const picks = parseScout(text, ref, helmet)
      if (!picks) return invalid()
      setRows(picks)
      advance('checkout')
    } else if (step === 'list') {
      const picks = parseScout(text, ref, false, true)
      if (!picks || !canSend) return invalid()
      reviewSupplies(picks)
    } else if (step === 'checkout') {
      const manual = parseReply(text, ref)
      if (!manual.name || !/lillabo/i.test(manual.name)) return invalid()
      if (manual.noExtras ? manual.items.length > 0 : manual.items.length === 0) return invalid()
      if (!manual.sources.some(s => ['www.ikea.com', 'ikea.com'].includes(s.url.hostname)
        && /lillabo|10433423/i.test(s.url.pathname))) return invalid()
      const saved = !requestId
      const stored = !saved && saveManual(train, text, ref)
      setAssembly({ product: train, answer: text, reference: requestId ?? ref, enabled: bob, saved, guide: cached?.reference === ref ? cached.guide : undefined })
      setExtras({ items: manual.items, links: manual.sources.map(s => s.url.href),
        note: saved ? 'From your manual library' : stored ? 'Saved in your manual library' : 'Imported from Gizmo' })
      advance('list')
    }
  }

  const title = pending ? failure ? 'Team paused.' : pending.state === 'sending' ? 'Asking ' + agent + '…' :
    ['Finding a match…', 'Comparing prices…', 'Checking the box…'][stage] : {
    history: 'What goes with a bike?', basket: idea?.suggestHelmet ? 'A helmet?' : 'Skip the duplicate.',
    checkout: 'Review the cart.', order: 'Will the train run?', supplies: 'Just the batteries.',
    list: complete ? 'Order complete.' : missing.length ? 'Shopping list' : 'Ready to wrap.',
  }[step]
  const submit = (label: string, click: () => void) =>
    <button type="button" className="primary" disabled={step === 'history' && !ready}
      onClick={() => Sentry.startSpan({ op:'ui.click', name:'Gift team · ' + label }, click)}>
      {label} <ArrowRight size={21} />
    </button>

  return <div className={complete ? 'gift-team order-complete' : 'gift-team'}>
    <ol aria-label="Gift team progress" className="team-track">
      {team.map((name, index) => {
        const done = followUp ? index !== 1 : index < stage || step === 'list'
        return <li key={name} aria-current={!done && index === stage ? 'step' : undefined}>
          <span>{done ? <Check size={19} aria-label="Done" /> : '0' + (index + 1)}</span>
          <b>{name}</b> <small>{duties[index]}</small>
        </li>
      })}
    </ol>
    <main aria-label="Gift team">
      <section className="copy">
        <div className="team-tools">
          {publicDemo ? <span className="eyebrow">Grok Bot replay · {agent}</span> : fresh ? <div role="group" aria-label="Run mode">
            <button type="button" aria-pressed={!live} onClick={() => setLive(false)}>Local replay</button>
            <button type="button" aria-pressed={live} disabled={!available} onClick={() => setLive(true)}>Live Grok Bots</button>
          </div> : <span className="eyebrow">{live ? 'Live Grok Bots' : 'Local replay'} · {agent}</span>}
          {!fresh && !complete && <button className="bare" type="button" onClick={restart}><RotateCcw size={15}/> Start over</button>}
        </div>
        <h1 className="display" aria-live="polite">{title}</h1>
        {pending ? <>
          {failure ? <p role="alert" className="hook">{failure}</p> : <>
            <p className="hook" role="status">{pending.state === 'sending' ? 'Sending the request.' :
              pending.state === 'unknown' ? 'Checking delivery. We won’t send a second request.' : activity[stage]}</p>
            <div className="team-wait"><span className="spinner" aria-hidden="true" />The answer will appear here automatically.</div>
          </>}
          <small>Reference <b>{pending.ref}</b></small>
          {failure && step === 'list' && submit('Review locally', () => reviewSupplies(cart(false, true)))}
        </> : <>
          {step === 'history' && <>
            <p className="hook">{tracking ? 'Holly checks your bicycle receipts for gifts that go together and skips anything you already own.'
              : 'Holly looks for a gift that goes with a recent purchase.'}</p>
            {tracking ? <div className="team-mail">
              <div role="status">{inbox === 'error' ? 'Can’t read AgentMail. Check the inbox connection.'
                : !snapshot ? 'Checking AgentMail…' : !ready ? 'Waiting for the bicycle and bike light demo receipts.'
                : receipts.length + ' receipts from AgentMail'}</div>
              <button type="button" className="bare" onClick={() => Sentry.startSpan({ op:'ui.click', name:'Refresh demo receipts' }, retry)}>Refresh</button>
            </div> : <label className="owned"><input type="checkbox" checked={owned} onChange={e => setOwned(e.target.checked)} />Helmet already purchased</label>}
            {live && hasMail && <button className="bare team-source" type="button" onClick={() => setUseSample(!useSample)}>
              {tracking ? 'Use sample purchases' : 'Use AgentMail receipts'}
            </button>}
            {tracking && <a className="bare team-story" href="#ideas"><Mail size={19}/>Research gifts from receipts</a>}
            {tracking && visible && <HollySchedule currentItems={snapshot?.items} onReview={reviewScheduled}/>}
          </>}
          {step === 'basket' && <>
            {snapshot && <small>Holly checked {snapshot.items.length} receipts from AgentMail.</small>}
            <p className="hook">{idea?.reason}</p>
            {idea?.suggestHelmet && <label className="owned"><input type="checkbox" checked={helmet} onChange={e => setHelmet(e.target.checked)} />Helmet needed, size confirmed</label>}
          </>}
          {step === 'checkout' && <p className="hook">Scout picked the lowest in-stock price for each gift. This checkout is a simulation.</p>}
          {step === 'order' && <p className="hook">The order is in. Gizmo checks the LILLABO manual for anything missing.</p>}
          {reviewing && <>
            <p className="hook">The train needs two AAA batteries. One four-pack leaves two spares.</p>
            {submit('Confirm checkout', finishSupplies)}
            <small>Separate cart for the batteries only. No payment or shipment.</small>
            <button type="button" className="bare team-story" onClick={() => advance('list')}>Back to shopping list</button>
          </>}
          {step === 'list' && complete ? <>
            <p className="hook">{boughtPack ? 'Tuck two AAA batteries beside the train. Keep two as spares.' : 'Pack the supplies you have with the train.'}</p>
            {complete === 'stripe' && <small>Stripe test payment verified.</small>}
            <Checkout rows={rows} receipt/>
            {submit('Plan another gift', restart)}
          </> : step === 'list' && <>
            <p className="hook">{missing.length ? 'Check off anything you already own. Scout can pick up the rest.'
              : boughtPack ? 'The train and batteries are together. Review your total and finish the order.'
              : 'Your supplies are covered. Review your gifts and finish the order.'}</p>
            {canSend ? <>
              {supplyCart.length ? submit('Review battery cart', () => advance('supplies')) : submit('Send missing items to Scout', ask)}
              <small>{!supplyCart.length && live && 'Uses Grok Bot credits. '}Only missing items go into this separate cart.</small>
            </> : missing.length > 0 && <small>Scout can match the train’s two AAA batteries. Review other items against the manual first.</small>}
            {!missing.length && <>
              <div className="slip-total"><b>Order total</b><strong>{money(rows.reduce((sum, row) => sum + row.cents, 0))}</strong></div>
              <Pay helmet={helmet} batteries={boughtPack} onComplete={paid => setComplete(paid ? 'stripe' : 'local')}/>
            </>}
            <details><summary>View Receipt</summary><Checkout rows={rows} receipt /></details>
          </>}
          {step === 'checkout' && !live ? submit('Confirm checkout', () => advance('order')) : step !== 'list' && !reviewing && <>
            {submit(step === 'checkout' ? 'Confirm checkout & ask Gizmo' : 'Ask ' + agent, ask)}
            <small>{live ? <>Uses Grok Bot credits.{viaVault && ' Credentials via 1Password.'} Simulated purchases only.</> : publicDemo ? 'Demo with fictional receipts. No purchases or charges.' : 'Replayed locally. No Bot credits or real purchases.'}</small>
            {live && bob && step === 'checkout' && <small>{bobCredit}</small>}
            {cached && <button type="button" className="bare" onClick={() => applyReply(cached.reply, cached.reference)}>
              Confirm checkout & use saved manual
            </button>}
          </>}
          {fresh && !tracking && <a className="bare team-story" href={hasMail ? '#ideas' : '#coffee'}>
            <Mail size={19}/> {hasMail ? 'Research gifts from receipts' : 'Maya’s coffee maker receipt'}</a>}
          {fresh && <a className="bare team-story" href="#story"><CirclePlay size={19} /> How does it work?</a>}
        </>}
      </section>
      <section className="store-slip" aria-label="Gift ledger">
        {step === 'history' || step === 'basket' ? <>
          {step === 'history' ? <>
            <div className="slip-title"><b>{tracking ? 'AgentMail' : 'Past purchases'}</b>{tracking ? <Mail/> : <ShoppingBasket/>}</div>
            {tracking || publicDemo ? <>
              <div className="slip-time">{publicDemo ? 'AGENTMAIL · SAMPLE RECEIPTS' : 'RECEIPTS'}{snapshot && ' · ' + new Date(snapshot.checkedAt).toLocaleTimeString('en-US')}</div>
              {receipts.map(order =>
                <div className="team-row" key={order.id}>
                  <div><b>{order.item}</b><strong>{order.price}</strong></div>
                  <small>{order.shop} · {order.id}</small>
                </div>)}
              {railway.length === railwayOrders.length && <div className="team-row">
                <small>Local gift idea · A red toy train goes with the wooden track and bridge.</small>
                <a className="bare team-story" href="#story"><CirclePlay size={19}/> Watch the red train demo</a>
              </div>}
              {!!snapshot?.ignoredDaily && <small>Skipped {snapshot.ignoredDaily} everyday {snapshot.ignoredDaily === 1 ? 'message' : 'messages'}. </small>}
              {tracking && fresh && <small>Purchase history refreshes every 30 seconds.</small>}
            </> : <>
              <div className="slip-time">FICTIONAL SHOPPER</div>
              <div className="team-line"><Bike/> Bicycle</div>
              <div className="team-line"><Lightbulb/> Bike light</div>
              {owned && <div className="team-line"><Check/> Bicycle helmet</div>}
            </>}
            <div className="slip-time">ON THE WISH LIST</div>
          </> : <Affinity helmetOwned={owned} selected={helmet}/>}
          <div className="team-line"><TrainFront/> IKEA LILLABO locomotive</div>
          {helmet && <div className="team-line"><Check/> Bicycle helmet</div>}
          {step === 'basket' && <small>{helmet ? 'Helmet added after confirmation.' : 'Only confirmed gifts go to Scout.'}</small>}
        </> : reviewing ? <Checkout rows={supplyCart} receipt={false}/> : extras && complete ? <>
          <Recommendations idea={idea} rows={rows} extras={extras}/>
          <a className="bare" href={train} target="_blank" rel="noreferrer">IKEA · LILLABO</a>
        </> : extras ? <>
          <div className="slip-title"><b>For the train</b><BookOpen /></div>
          <div className="slip-time">{extras.note}</div>
          {extras.items.map(item => <label className="owned" key={item}>
            <input type="checkbox" checked={covered(item)} disabled={!!pending || (boughtPack && isTrainSupply(item))}
              onChange={e => setPacked(e.target.checked ? [...packed, item] : packed.filter(entry => entry !== item))}/>
            <span>{item}</span>
          </label>)}
          {!extras.items.length && <p>No required extras listed. Review the source before wrapping.</p>}
          {extras.links.map((url, i) => <a className="bare" href={url} key={i} target="_blank" rel="noopener noreferrer">
            {url.includes('.pdf') ? 'Manual (PDF)' : new URL(url).hostname + ' · Source ' + (i + 1)}</a>)}
          <details className="team-review"><summary>Bot recommendations</summary>
            <Recommendations idea={idea} rows={rows} extras={extras}/>
          </details>
        </> : <Checkout rows={rows} receipt={step === 'order'} />}
      </section>
      {assembly && <Assembly key={assembly.reference} {...assembly}/>}
    </main>
  </div>
}
