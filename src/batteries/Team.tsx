import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Bike, BookOpen, Check, CirclePlay, Lightbulb, RotateCcw, ShoppingBasket, TrainFront } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { cart, parseHolly, parseScout, shops } from '../../shared/team'
import { findManual, parseReply, saveManual } from '../../shared/manualLibrary'
import { products } from '../../shared/products'
import { trace } from '../monitoring'
import { waitForResult } from './waitForResult'
import './team.css'

const team = ['Holly', 'Scout', 'Gizmo']
const duties = ['Gift ideas', 'Mock checkout', 'Manual check']
const train = products.lillabo.url
const money = (cents: number) => '$' + (cents / 100).toFixed(2)
type Step = 'history' | 'basket' | 'checkout' | 'order' | 'list'
type Pending = { ref: string; state: 'sending' | 'accepted' | 'unknown' | 'rejected' | 'unverified' | 'unavailable' }
const activity = [
  'Holly is checking the wish list against past purchases.',
  'Scout is comparing in-stock offers for the gifts you chose.',
  'Gizmo is checking IKEA’s instructions for anything missing from the box.',
]
const failures: Partial<Record<Pending['state'], string>> = {
  rejected: 'The routine declined this request. Check its settings before starting over.',
  unverified: 'The answer didn’t match the request or its sources. The team stopped here.',
  unavailable: 'The team couldn’t retrieve the answer. Check the routine before sending again.',
}
type Extras = { items: string[]; links: string[]; note: string }
type Rows = ReadonlyArray<(typeof shops)[number]>

function Checkout({ rows, receipt }: { rows: Rows; receipt: boolean }) {
  return <>
    <div className="slip-title"><b>{receipt ? 'Mock receipt' : 'Compare stores'}</b><ShoppingBasket /></div>
    {rows.map(choice => <div className="team-row" key={choice.id}>
      <div><b>{choice.name}</b><strong>{money(choice.cents)}</strong></div>
      <small>{choice.store}</small>
      {!receipt && shops.filter(o => o.item === choice.item && o.id !== choice.id).map(o =>
        <small key={o.id}>{o.store} · {o.inStock ? money(o.cents) : 'Out of stock'}</small>)}
    </div>)}
    <div className="slip-total"><b>Mock total</b><strong>{money(rows.reduce((sum, row) => sum + row.cents, 0))}</strong></div>
    <small>{receipt ? 'Simulated order. No payment or shipment.' : 'Fictional prices and stock. No store visit.'}</small>
  </>
}

export function Team() {
  const [available, setAvailable] = useState(false)
  const [viaVault, setViaVault] = useState(false)
  const [live, setLive] = useState(false)
  const [step, setStep] = useState<Step>('history')
  const [owned, setOwned] = useState(false)
  const [helmet, setHelmet] = useState(false)
  const [idea, setIdea] = useState<ReturnType<typeof parseHolly>>()
  const [hollyRef, setHollyRef] = useState('')
  const [rows, setRows] = useState<Rows>([])
  const [pending, setPending] = useState<Pending>()
  const [extras, setExtras] = useState<Extras>()
  const activeJob = useRef<AbortController | null>(null)
  const stage = step === 'history' ? 0 : step === 'basket' || step === 'checkout' ? 1 : 2
  const agent = team[stage]
  const cached = live && step === 'checkout' ? findManual(train) : undefined
  const failure = pending && failures[pending.state]
  const fresh = !pending && step === 'history'

  useEffect(() => () => activeJob.current?.abort(), [])
  useEffect(() => {
    if (!/^https?:$/.test(location.protocol) || !crypto.randomUUID) return
    let active = true
    void trace('GET /api/routines/team', async () => {
      const result = await fetch('/api/routines/team', { cache:'no-store', signal:AbortSignal.timeout(5000) })
      if (!result.ok) return
      const config = await result.json()
      if (active && config.available === true) {
        setAvailable(true)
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
    setOwned(false)
    setIdea(undefined)
    setHollyRef('')
    setRows([])
    setExtras(undefined)
    advance('history')
  }

  function replay() {
    if (step === 'history') {
      setIdea({ suggestHelmet: !owned, reason: owned ? 'The helmet appears in the purchase history. Skip a duplicate.'
        : 'A helmet pairs well with the bicycle. It may have been bought elsewhere.' })
      advance('basket')
    } else if (step === 'basket') {
      setRows(cart(helmet))
      advance('checkout')
    } else if (step === 'order') {
      setExtras({ items: ['2 × AAA (HR03) 1.2 V batteries'], links: [train], note: 'Local replay · IKEA lists the batteries separately.' })
      advance('list')
    }
  }

  async function ask() {
    if (!live) return replay()
    if (activeJob.current || pending || !available) return
    const controller = new AbortController()
    activeJob.current = controller
    const { signal } = controller
    const requestId = crypto.randomUUID()
    const ref = requestId.slice(0, 8)
    const job = step === 'history' ? { kind:'holly', helmetOwned:owned } : step === 'basket'
      ? { kind:'scout', helmet, hollyRef } : { kind:'manual', product:train }
    if (job.kind === 'manual') setStep('order')
    setPending({ ref, state:'sending' })
    try {
      const state = await trace('Send gift handoff to ' + (job.kind === 'manual' ? 'Gizmo' : agent), async () => {
        const res = await fetch('/api/routines/batteries', {
          method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({requestId, ...job}),
          redirect:'error', signal:AbortSignal.any([signal, AbortSignal.timeout(25000)]),
        })
        const result = await res.json()
        if (result.requestId !== requestId) return 'unknown' as const
        if (res.status === 200 && result.status === 'accepted') return 'accepted' as const
        return result.status === 'unknown' ? 'unknown' as const : 'rejected' as const
      }).catch(() => 'unknown' as const)
      if (signal.aborted) return
      setPending({ ref, state })
      if (state === 'rejected') return
      // An uncertain POST might already have spent a credit. Only poll its original ID.
      const answer = await waitForResult(requestId, signal)
      if (!signal.aborted) applyReply(answer, ref)
    } catch {
      if (!signal.aborted) {
        Sentry.captureException(new Error('Gift team answer unavailable'))
        setPending({ ref, state:'unavailable' })
      }
    } finally {
      if (activeJob.current === controller) activeJob.current = null
    }
  }

  function applyReply(text: string, ref: string, saved = false) {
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
    } else if (step === 'checkout') {
      const manual = parseReply(text, ref)
      if (!manual.name || !/lillabo/i.test(manual.name)) return invalid()
      if (manual.noExtras ? manual.items.length > 0 : manual.items.length === 0) return invalid()
      if (!manual.sources.some(s => ['www.ikea.com', 'ikea.com'].includes(s.url.hostname)
        && /lillabo|10433423/i.test(s.url.pathname))) return invalid()
      const stored = !saved && saveManual(train, text, ref)
      setExtras({ items: manual.items, links: manual.sources.map(s => s.url.href),
        note: saved ? 'From your manual library' : stored ? 'Saved in your manual library' : 'Imported from Gizmo' })
      advance('list')
    }
  }

  const title = pending ? failure ? 'Team paused.' : pending.state === 'sending' ? 'Asking ' + agent + '…' :
    ['Finding a match…', 'Comparing prices…', 'Checking the box…'][stage] : {
    history: 'What goes with a bike?', basket: idea?.suggestHelmet ? 'A helmet?' : 'Skip the duplicate.',
    checkout: 'Review the cart.', order: 'Will the train run?', list: 'Shopping list',
  }[step]
  const submit = (label: string, click: () => void) =>
    <button type="button" className="primary"
      onClick={() => Sentry.startSpan({ op:'ui.click', name:'Gift team · ' + label }, click)}>
      {label} <ArrowRight size={21} />
    </button>

  return <div className="gift-team">
    <ol aria-label="Gift team progress" className="team-track">
      {team.map((name, index) => {
        const done = index < stage || step === 'list'
        return <li key={name} aria-current={!done && index === stage ? 'step' : undefined}>
          <span>{done ? <Check size={19} aria-label="Done" /> : '0' + (index + 1)}</span>
          <b>{name}</b> <small>{duties[index]}</small>
        </li>
      })}
    </ol>
    <main aria-label="Gift team">
      <section className="copy">
        <div className="team-tools">
          {fresh ? <div role="group" aria-label="Run mode">
            <button type="button" aria-pressed={!live} onClick={() => setLive(false)}>Local replay</button>
            <button type="button" aria-pressed={live} disabled={!available} onClick={() => setLive(true)}>Live Grok Bots</button>
          </div> : <span className="eyebrow">{live ? 'Live Grok Bots' : 'Local replay'} · {agent}</span>}
          {!fresh && <button className="bare" type="button" onClick={restart}><RotateCcw size={15}/> Start over</button>}
        </div>
        <h1 className="display" aria-live="polite">{title}</h1>
        {pending ? <>
          {failure ? <p role="alert" className="hook">{failure}</p> : <>
            <p className="hook" role="status">{pending.state === 'sending' ? 'Sending the request.' :
              pending.state === 'unknown' ? 'Checking delivery. We won’t send a second request.' : activity[stage]}</p>
            <div className="team-wait"><span className="spinner" aria-hidden="true" />The answer will appear here automatically.</div>
          </>}
          <small>Reference <b>{pending.ref}</b></small>
        </> : <>
          {step === 'history' && <>
            <p className="hook">Holly looks for a gift that goes with a recent purchase.</p>
            <label className="owned"><input type="checkbox" checked={owned} onChange={e => setOwned(e.target.checked)} />Helmet already purchased</label>
          </>}
          {step === 'basket' && <>
            <p className="hook">{idea?.reason}</p>
            {idea?.suggestHelmet && <label className="owned"><input type="checkbox" checked={helmet} onChange={e => setHelmet(e.target.checked)} />Helmet needed, size confirmed</label>}
          </>}
          {step === 'checkout' && <p className="hook">Scout picked the lowest in-stock price for each gift. This checkout is a simulation.</p>}
          {step === 'order' && <p className="hook">The mock order is in. Gizmo checks the LILLABO manual for anything missing.</p>}
          {step === 'list' && <>
            <p className="hook">Before wrapping the train, check off anything you already own.</p>
            <details><summary>View mock receipt</summary><Checkout rows={rows} receipt /></details>
          </>}
          {step === 'checkout' && !live ? submit('Confirm mock checkout', () => advance('order')) : step !== 'list' && <>
            {submit(step === 'checkout' ? 'Confirm mock checkout & ask Gizmo' : 'Ask ' + agent, ask)}
            <small>{live ? <>Uses Grok Bot credits.{viaVault && ' Credentials via 1Password.'} Simulated purchases only.</> : 'Replayed locally. No Bot credits or real purchases.'}</small>
            {cached && <button type="button" className="bare" onClick={() => applyReply(cached.reply, cached.reference, true)}>
              Confirm mock checkout & use saved manual
            </button>}
          </>}
          {fresh && <a className="bare team-story" href="#story"><CirclePlay size={19} /> Watch the Christmas demo</a>}
        </>}
      </section>
      <section className="store-slip" aria-label="Gift ledger">
        {step === 'history' || step === 'basket' ? <>
          <div className="slip-title"><b>{step === 'history' ? 'Past purchases' : 'Gift basket'}</b><ShoppingBasket /></div>
          <div className="slip-time">FICTIONAL SHOPPER</div>
          {step === 'history' ? <>
            <div className="team-line"><Bike/> Bicycle</div>
            <div className="team-line"><Lightbulb/> Bike light</div>
            {owned && <div className="team-line"><Check/> Bicycle helmet</div>}
            <div className="slip-time">ON THE WISH LIST</div>
          </> : null}
          <div className="team-line"><TrainFront/> IKEA LILLABO locomotive</div>
          {helmet && <div className="team-line"><Check/> Bicycle helmet</div>}
          {step === 'basket' && <small>{helmet ? 'Helmet added after confirmation.' : 'Only confirmed gifts go to Scout.'}</small>}
        </> : extras ? <>
          <div className="slip-title"><b>For the train</b><BookOpen /></div>
          <div className="slip-time">{extras.note}</div>
          {extras.items.map(item => <label className="owned" key={item}><input type="checkbox" /><span>{item}</span></label>)}
          {!extras.items.length && <p>No required extras listed. Review the source before wrapping.</p>}
          {extras.links.map((url, i) => <a className="bare" href={url} key={i} target="_blank" rel="noopener noreferrer">
            {url.includes('.pdf') ? 'Manual (PDF)' : new URL(url).hostname + ' · Source ' + (i + 1)}</a>)}
        </> : <Checkout rows={rows} receipt={step === 'order'} />}
      </section>
    </main>
  </div>
}
