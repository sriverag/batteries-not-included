import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, ArrowRight, BookOpen, Check, ClipboardList, CirclePlay, ShoppingBasket, Star, Store, Users, WifiOff } from 'lucide-react'
import * as Sentry from '@sentry/react'
import '@fontsource-variable/dm-sans'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../monitoring'
import { gifts, planGift, type GiftId } from '../../shared/batteries'
import { Art } from './Art'
import { TrainGuide } from './Assembly'
import { RoutineReceipt, useRoutine } from './Routine'
import { Products } from './Products'
import { Manual } from './Manual'
import { Story, storyDuration } from './Story'
import { Vault } from './Vault'
import { StruckNot } from './Wordmark'
import { FakeStore } from './FakeStore'
import { Team } from './Team'
import { GiftResearch } from './GiftResearch'
import { Budget } from './Budget'
import { Purchaser } from './Purchaser'
import './style.css'
import './alignment.css'

type Phase = 'start' | 'checking' | 'review' | 'packed'
type Selection = { budget: string; haveExtra: boolean }
type Packed = Partial<Record<GiftId, Selection>>
const ids = Object.keys(gifts) as GiftId[]
const defaultSelection = (id: GiftId) => ({ budget: String(gifts[id].budget), haveExtra: false })
const price = (amount: number) => '$' + amount
const check = (id: GiftId, { budget, haveExtra }: Selection) =>
  planGift(id, { budget: Number(budget), haveExtra, outage: false })
const action = (name: string, fn: () => void) =>
  Sentry.startSpan({ name: 'Gift check · ' + name, op: 'ui.click' }, fn)

function Checks({ plan, finish }: { plan: ReturnType<typeof planGift>; finish: () => void }) {
  const [second, setSecond] = useState(0)
  const duration = plan.events.at(-1)!.at
  useEffect(() => {
    const timer = window.setInterval(() => setSecond(t => t + 1), 300)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (second >= duration + 7) finish()
  }, [second, duration, finish])
  return <>
    <div className="eyebrow">Grok Bots · Simulation</div>
    <h1 className="display">Gift check</h1>
    <ul className="checks" aria-label="Grok Bot activity">
      {[...new Set(plan.events.filter(e => e.at <= second).map(e => e.bot))].map(bot => {
        const event = plan.events.findLast(e => e.bot === bot && e.at <= second)!
        return <li key={bot}>
          {event.status === 'done' ? <Check size={19} strokeWidth={3} aria-label="Done" />
            : event.status === 'offline' ? <WifiOff size={19} aria-label="Offline" />
            : <span className="spinner" aria-label="Checking" />}
          <b>{bot}</b>
          <span>{event.text}</span>
        </li>
      })}
    </ul>
    <button className="bare" type="button" onClick={() => action('Skip to results', finish)}>
      Show results <ArrowRight size={20} />
    </button>
  </>
}

function PackingList({ packed, edit, close }: {
  packed: Packed; edit: (id: GiftId) => void; close: () => void
}) {
  const entries = ids.filter(id => packed[id])
  const cost = entries.reduce((sum, id) => sum + check(id, packed[id]!).total, 0)
  return <section className="list">
    <h1 className="display">Packing list</h1>
    <p>Pick up by Dec 24. This is a simulated shopping list.</p>
    <ul>
      {entries.map(id => {
        const choice = packed[id]!
        const gift = gifts[id]
        return <li key={id}>
          <button className="bare" type="button" onClick={() => edit(id)}>{gift.recipient}</button>
          <div>{gift.name} <small>{price(gift.price)}</small></div>
          <div>{gift.extra} <small>{choice.haveExtra ? 'At home' : price(gift.extraPrice)}</small></div>
          <b>{price(check(id, choice).total)}</b>
        </li>
      })}
    </ul>
    <div className="sum">Total <strong>{price(cost)}</strong></div>
    <div className="actions">
      <button type="button" className="bare" onClick={close}><ArrowLeft size={19} /> Back to gifts</button>
      <Purchaser items={entries.flatMap(key => packed[key]!.haveExtra ? [key] : [key, key + '-extra'])} />
    </div>
  </section>
}

function App() {
  const [id, setId] = useState<GiftId>('train')
  const [phase, setPhase] = useState<Phase>('start')
  const [draft, setDraft] = useState<Selection>(() => defaultSelection(id))
  const [packed, setPacked] = useState<Packed>({})
  const [customBudget, setCustomBudget] = useState<string>()
  const [model, setModel] = useState('')
  const [inList, showList] = useState(false)
  const online = location.protocol === 'http:' || location.protocol === 'https:'
  const route = () => {
    // Keep previously shared train links working.
    const hash = location.hash === '#starry' ? '#bob' : location.hash
    return online && ['#products', '#manual', '#team', '#story', '#store', '#bob', '#coffee', '#ideas'].includes(hash) ? hash : ''
  }
  const [view, setView] = useState(route)
  useEffect(() => {
    const navigate = () => { routine.clear(); setView(route()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  const story = view === '#story'
  const store = view === '#store'
  const team = view === '#team'
  const [teamMounted, setTeamMounted] = useState(team)
  useEffect(() => { if (team) setTeamMounted(true) }, [team])
  const real = view === '#products'
  const manual = view === '#manual'
  const routine = useRoutine()
  const botMode = routine.available && phase === 'start' && !inList
  const home = useRef<HTMLElement>(null)
  const trackGuide = useRef<HTMLDivElement>(null)
  const gift = gifts[id]
  const plan = check(id, draft)
  const budget = Number(draft.budget)
  const valid = Number.isInteger(budget) && budget > 0 && budget <= 9999
  const count = Object.keys(packed).length
  const reviewing = phase === 'review'
  const isPacked = phase === 'packed'
  const updateBudget = (value: string) => {
    if (phase === 'start') setCustomBudget(value)
    setDraft({ ...draft, budget: value })
  }

  useEffect(() => {
    if (phase !== 'start' || inList || routine.receipt) home.current?.focus({ preventScroll: true })
  }, [phase, inList, routine.receipt])

  function choose(next: GiftId) {
    action('Choose gift', () => {
      showList(false)
      setId(next)
      const selection = defaultSelection(next)
      if (phase === 'start' && customBudget !== undefined) selection.budget = customBudget
      else setCustomBudget(undefined)
      setDraft(packed[next] || selection)
      setPhase(packed[next] ? 'packed' : 'start')
      if (home.current && home.current.getBoundingClientRect().top < 0) window.scrollTo(0, 0)
    })
  }
  function remove() {
    action('Remove from packing list', () => {
      const next = { ...packed }
      delete next[id]
      setPacked(next)
      setDraft(defaultSelection(id))
      setPhase('start')
    })
  }
  function openList() {
    action('Open list', () => showList(true))
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid || routine.receipt) return
    if (phase === 'start') action('Run simulation', () => setPhase('checking'))
    if (reviewing && plan.ready) action('Pack gift', () => {
      setPacked({ ...packed, [id]: draft })
      setPhase('packed')
    })
  }

  function switchCatalog(next: string) {
    action('Switch catalog', () => {
      history.replaceState(null, '', location.pathname + location.search + next)
      if (next !== '#manual') setModel('')
      setView(next)
      window.scrollTo(0, 0)
    })
  }
  function goHome() {
    action('Return home', () => {
      if (location.hash) history.replaceState(null, '', location.pathname + location.search)
      routine.clear()
      showList(false)
      setView('')
      setId('train')
      setCustomBudget(undefined)
      setModel('')
      setDraft(packed.train ?? defaultSelection('train'))
      setPhase('start')
      window.scrollTo(0, 0)
    })
  }
  const giftNav = <nav aria-label="Choose a gift">
      {ids.map((key, index) =>
        <button type="button" key={key} aria-label={gifts[key].name} aria-pressed={id === key}
          onClick={() => { if (id !== key) choose(key) }}>
          <span>{packed[key] ? <Check size={20} strokeWidth={3} aria-label="Packed" /> : '0' + (index + 1)}</span>
          {gifts[key].name}
        </button>)}
    </nav>
  const building = phase === 'start' && !inList && !routine.receipt
  return <div className="wrap">
    <header>
      <button type="button" className="brand" aria-label="Batteries Not Included home" onClick={goHome}>
        <span className="brand-mark" aria-hidden="true">+
          <svg viewBox="0 0 44 24" fill="none">
            <path d="M19 20Q12 14 5 17Q7 10 1 5Q10 8 13 2Q13 10 21 11Z" fill="var(--ink)" />
            <path d="M22 19Q24 12 20 7Q27 8 29 1Q31 7 41 3Q34 9 41 15Q32 12 28 21Z" fill="#3a7a4a" />
            <g fill="var(--red)" stroke="var(--paper)" strokeWidth="1">
              <circle cx="18" cy="15" r="4" /><circle cx="25" cy="14" r="4" /><circle cx="22" cy="20" r="4" />
            </g>
          </svg>
        </span><span>Batteries <StruckNot/> Included</span>
      </button>
      <span className="stripes" />
      {online && !story && !routine.receipt && !inList && phase === 'start' && <div className="catalog-tools">
        {view && <button className="catalog-switch" type="button" onClick={() => switchCatalog('')}>
          <ArrowLeft size={18}/> Demo gifts
        </button>}
        {!real && <button className="catalog-switch" type="button" onClick={() => switchCatalog('#products')}>
          <Store size={18}/> Real products
        </button>}
        {!manual && <button className="catalog-switch" type="button" onClick={() => switchCatalog('#manual')}>
          <BookOpen size={18}/> Manual search
        </button>}
        {!store && <button className="catalog-switch" type="button" onClick={() => switchCatalog('#store')}>
          <ShoppingBasket size={18}/> Fake Store
        </button>}
        {!team && <button className="catalog-switch" type="button" onClick={() => switchCatalog('#team')}>
          <Users size={18}/> Gift team
        </button>}
      </div>}
      {routine.viaVault || routine.publicDemo ? <Vault publicDemo={routine.publicDemo}/> : <span className="simulation">{story ? 'Grok Bots' : team ? 'Gift team' : botMode ? 'Grok Bot' : real ? 'US stores' : manual ? 'Manual search' : 'Simulation'}</span>}
      {!view && count > 0 && !inList && !isPacked && phase !== 'checking' && !routine.receipt &&
        <button className="bare packing" aria-label={'Packing list (' + count + ')'} onClick={openList}>
          <ClipboardList size={19} /><span>Packing list</span> ({count})
        </button>}
    </header>
    {(teamMounted || team) && <div className="team-view" hidden={!team}><Team visible={team}/></div>}
    {team ? null : view === '#coffee' || view === '#ideas'
      ? <GiftResearch onManual={product => { setModel(product); switchCatalog('#manual') }} />
      : view === '#bob' ? <main className="train-replay">
      <p>Gizmo found the instructions. Let’s build Milo’s track in three steps.</p>
      <TrainGuide />
      <button className="bare" onClick={goHome}><ArrowLeft size={18}/> Try the red train</button>
    </main> : store ? <FakeStore onManual={title => { setModel(title); switchCatalog('#manual') }}/> : story ? <Story close={goHome}/> : manual ? <Manual routine={routine} initialProduct={model}/> : real ? <Products routine={routine} /> : <>
    {!inList && !routine.receipt && phase !== 'start' && giftNav}
    <main ref={home} className={building ? 'gift-builder' : undefined} tabIndex={-1} aria-label={inList ? 'Packing list' : gift.name}>
      {inList ? <PackingList packed={packed} edit={choose}
        close={() => action('Back to gifts', () => showList(false))} /> : <>
        {routine.receipt ? <section className="copy">
          <RoutineReceipt receipt={routine.receipt} viaVault={routine.viaVault}
            back={() => action('Close Bot receipt', routine.clear)} />
        </section> : <form className={'copy ' + phase} onSubmit={submit}>
          {phase === 'start' && <>
            <div className="gift-intro">
              <h1>Find out what’s missing <span>before you wrap it.</span></h1>
              <div className="gift-limit">
                <Budget amount={draft.budget} set={updateBudget} />
                {online && <button className="watch-story" type="button" onClick={() => switchCatalog('#story')}>
                  <CirclePlay size={21}/><span>How does it work?</span> <small>{storyDuration}</small>
                </button>}
              </div>
            </div>
            <section className="copy gift-select">
              {giftNav}
              <div className="actions">
                {botMode
                  ? <button className="primary" type="button" disabled={!valid}
                      onClick={() => routine.send(id, budget, draft.haveExtra)}>Send to Grok Bot <ArrowRight /></button>
                  : <button className="primary" type="submit">Check this gift <ArrowRight /></button>}
              </div>
              {botMode ? <div className="routine-options">
                <span>Uses Grok Bot credits.{routine.viaVault && <> Credentials via 1Password.</>}</span>
                <button className="bare" type="submit">Run simulation</button>
              </div> : routine.publicDemo && <div className="routine-options">
                <span>Simulation · No credits or purchases</span>
                <button className="bare" type="button" onClick={() => switchCatalog('#story')}>Meet the Bots</button>
              </div>}
            </section>
          </>}
          {phase === 'checking' && <Checks plan={plan} finish={() => setPhase('review')} />}
          {(reviewing || isPacked) && <>
            <div className="eyebrow">{isPacked ? 'On the packing list' : 'Gizmo · Missing from the box'}</div>
            <h1 className="display" aria-live="polite">{isPacked ? 'Ready to wrap' : gift.extra}</h1>
            <p>{isPacked ? plan.summary : <>
              {gift.need}{' '}
              {draft.haveExtra ? 'Scout will skip this item.' :
                `Scout can add ${id === 'earpods' ? 'an adapter' : 'a pack'} for ${price(gift.extraPrice)}.`}
            </>}</p>
            <div className="items">
              <div>{gift.name} <b>{price(gift.price)}</b></div>
              <div>{gift.extra} <b>{draft.haveExtra ? 'At home' : price(gift.extraPrice)}</b></div>
              <div className="sum">Total <strong>{price(plan.total)}</strong></div>
            </div>
            {reviewing && <label className="owned">
              <input type="checkbox" checked={draft.haveExtra}
                onChange={e => action('Change ownership', () => setDraft({ ...draft, haveExtra: e.target.checked }))} />
              I already have this
            </label>}
            <div className="feedback" role="status">
              {!valid ? 'Enter a whole dollar budget from $1 to $9,999.' :
                plan.gap ? price(plan.gap) + ' over budget' :
                  price(budget - plan.total) + ' left for wrapping paper.'}
            </div>
            {reviewing ? <div className="actions">
              <Budget amount={draft.budget} set={updateBudget} />
              <button className="primary" type="submit" disabled={!valid || !plan.ready}>
                {packed[id] ? 'Update packing list' : 'Add to packing list'} <ArrowRight />
              </button>
            </div> : <div className="actions">
              <button className="bare" type="button" onClick={() => action('Edit gift', () => setPhase('review'))}>Edit gift</button>
              <button className="primary" type="button" onClick={openList}>View packing list <ArrowRight /></button>
            </div>}
            {reviewing && <div className="subactions">
              <button className="bare back" type="button" onClick={() => choose(id)}>
                <ArrowLeft size={17}/>{packed[id] ? 'Cancel edit' : 'Start over'}
              </button>
              {packed[id] && <button className="bare back" type="button" onClick={remove}>Remove from list</button>}
            </div>}
            {id === 'train' && <button className="bare track-link" type="button" onClick={() =>
              action('Open track guide', () => {
                trackGuide.current?.focus({ preventScroll: true })
                trackGuide.current?.scrollIntoView({ block: 'start' })
              })}><Star size={19} fill="var(--gold)"/> Build the track with Bob</button>}
          </>}
        </form>}
        <figure key={id}>
          <div className="picture">
            <Art id={id} packed={isPacked} />
            <span className="burst" aria-label={'Gift price ' + price(gift.price)}>
              <small>$</small>{gift.price}
            </span>
          </div>
          <figcaption><b>{gift.recipient}’s wish</b> “{gift.note}”</figcaption>
        </figure>
        {id === 'train' && (reviewing || isPacked) &&
          <div ref={trackGuide} className="track-guide" tabIndex={-1}><TrainGuide /></div>}
      </>}
    </main>
    </>}
  </div>
}

createRoot(document.getElementById('root')!).render(
  <Sentry.ErrorBoundary fallback={<p>Gift check interrupted. Reload the page to try again.</p>}>
    <App />
  </Sentry.ErrorBoundary>,
)
