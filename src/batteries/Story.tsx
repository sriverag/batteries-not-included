import { useEffect, useState } from 'react'
import { ArrowLeft, BatteryFull, Bike, Check, Gift, Pause, Play, RotateCcw, TrainFront } from 'lucide-react'
import { products } from '../../shared/products'
import { cart, shops } from '../../shared/team'
import './story.css'

const bots = [
  { name: 'Holly', role: 'Gift ideas', at: 0 },
  { name: 'Scout', role: 'Shopping', at: 8 },
  { name: 'Gizmo', role: 'Manuals', at: 16 },
]
const scenes = [
  ['Two Christmas wishes.', 'Sam just got a bike and a light. Milo wants a train for the wooden track he built.'],
  ['A helmet for Sam?', 'Holly checks with the family. Sam still needs one. They confirm his size and send both gifts to Scout.'],
  ['That deal sold out.', 'Scout rules out the $19.99 helmet, then picks the best in-stock offer for each gift.'],
  ['Two gifts, two stores.', 'The family confirms both gifts at checkout. Scout sends Milo’s train model to Gizmo for one last check.'],
  ['Will the train run?', 'Gizmo checks the instructions and finds the answer on IKEA’s product page. The locomotive needs two AAA batteries, sold separately.'],
  ['Back to Scout.', 'The family has no AAAs at home. Scout finds a four-pack at IKEA. Two go with the train and two stay in the drawer.'],
  ['Ready for morning.', 'Sam takes his first ride in a helmet that fits. Milo’s train makes its first lap around the tree.'],
]
const duration = 24
const [train, helmet] = cart(true)
const [pack] = cart(false, true)
const money = (cents: number) => '$' + (cents / 100).toFixed(2)
const clock = (t: number) => '0:' + String(Math.floor(t)).padStart(2, '0')

function Face({ index }: { index: number }) {
  return <svg className="story-face" viewBox="0 0 120 120" aria-hidden="true">
    {index === 0 && <path fill="#ee4251" d="M60 108C52 108 8 75 8 42C8 13 44 3 60 29C77 3 112 13 112 42C112 75 68 108 60 108Z"/>}
    {index === 1 && <rect x="13" y="13" width="94" height="94" rx="23" fill="#60a9fa" transform="rotate(-6 60 60)"/>}
    {index === 2 && <path fill="#32c77c" d="M51 12Q60-3 70 13L83 33L106 38Q122 42 111 56L95 75L97 98Q97 114 82 108L60 98L38 108Q22 115 23 98L25 75L9 56Q-2 42 14 38L37 33Z"/>}
    <g className="story-eyes" fill="#141412">
      <ellipse cx="45" cy="54" rx="5.5" ry="11" />
      <ellipse cx="75" cy="54" rx="5.5" ry="11" />
    </g>
    <path d="M53 70Q60 78 67 70" fill="none" stroke="#141412" strokeWidth="3.6" strokeLinecap="round"/>
  </svg>
}

function Ledger({ scene }: { scene: number }) {
  const complete = scene === scenes.length - 1
  const title = ['Family wish list', 'Holly’s picks', 'Store comparison', 'Receipt', 'Before wrapping', 'Packing list', 'Christmas morning'][scene]
  return <section className="store-slip story-slip" aria-label="Gift receipt">
    <div className="slip-title"><b>{title}</b><Gift aria-hidden="true" /></div>
    {scene < 2 ? <>
      <div className="story-line"><Bike/><div><b>Sam</b>
        <p>{scene ? 'Bicycle helmet' : 'New bicycle and bike light'}</p>
        <small>{scene ? 'Size confirmed by the family' : 'Recent purchases'}</small>
      </div></div>
      <div className="story-line"><TrainFront/><div><b>Milo</b>
        <p>{scene ? 'IKEA LILLABO locomotive' : '“A train that moves by itself!”'}</p>
        <small>{scene ? 'For his wooden railway' : 'Christmas wish'}</small>
      </div></div>
    </> : scene === 2 ? [helmet, train].map(pick => <div className="story-compare" key={pick.id}>
      <b>{pick.name}</b>
      {shops.filter(row => row.item === pick.item).map(row =>
        <div key={row.id} className={row.id === pick.id ? 'story-best' : ''}>
          <span>{row.store}{!row.inStock && ' · Sold out'}</span>
          <span>{row.id === pick.id && <Check size={16} aria-label="Selected"/>}
            {row.inStock ? money(row.cents) : <s>{money(row.cents)}</s>}</span>
        </div>)}
    </div>) : <>
      {[helmet, train].map(row => <div key={row.id} className="story-line">
        {row.item === 'helmet' ? <Bike/> : <TrainFront/>}
        <div><b>{row.item === 'helmet' ? 'Sam’s helmet' : 'Milo’s LILLABO'}</b>
          <small>{row.store}</small>
        </div>
        <strong>{money(row.cents)}</strong>
      </div>)}
      {scene >= 4 && <div className="story-line story-extra">
        <BatteryFull/>
        <div><b>{scene === 4 ? '2 × AAA batteries' : 'LADDA AAA · 4 pack'}</b><small>HR03 · 1.2 V · {scene === 4 ? 'Sold separately' : 'IKEA'}</small></div>
        <strong>{scene > 4 ? money(pack.cents) : 'Needed'}</strong>
      </div>}
    </>}
    {scene >= 2 && <div className="slip-total"><b>Total</b><strong>{money(train.cents + helmet.cents + (scene > 4 ? pack.cents : 0))}</strong></div>}
    {scene >= 4 && <div className="story-sources">
      <a href={products.lillabo.url} target="_blank" rel="noreferrer">IKEA listing</a>
      <a href="https://www.ikea.com/us/en/manuals/lillabo-battery-operated-locomotive__AA-2118019-2-100.pdf"
        target="_blank" rel="noreferrer">Manual (PDF)</a>
    </div>}
    {complete && <div className="story-stamp"><Check size={18}/> Ready to enjoy</div>}
  </section>
}

export function Story({ close }: { close: () => void }) {
  const [time, setTime] = useState(0)
  const [running, setRunning] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const scene = Math.floor(time / 4)
  const complete = time === duration
  const playing = running && !complete
  const active = Math.min(Math.floor(scene / 2), 2)
  const [title, text] = scenes[scene]

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const delta = (now - last) / 1000
      last = now
      if (!document.hidden) setTime(t => Math.min(duration, t + delta))
    }, 80)
    return () => window.clearInterval(timer)
  }, [playing])

  function seek(t: number) {
    setRunning(false)
    setTime(t)
  }

  return <div className="gift-story">
    <div className="story-bar">
      <button className="bare" type="button" onClick={close}><ArrowLeft size={17}/> Back to Gift team</button>
      <span>Local replay · Simulated shopping</span>
    </div>
    <main aria-label="Three Grok Bots at Christmas">
      <div className="story-stage">
        <div className="story-cast" role="group" aria-label="Jump to a Grok Bot">
          {bots.map(({ name, role, at }, i) =>
            <button type="button" key={name} aria-label={'Jump to ' + name}
              aria-current={!complete && i === active ? 'step' : undefined}
              className={complete || i === active ? 'featured' : ''}
              onClick={() => seek(at)}>
              <Face index={i} />
              <b>{name}</b>
              <small>{role}</small>
            </button>)}
        </div>
        <div className="story-copy" aria-live="polite" aria-atomic="true">
          <div key={scene}>
            <h1>{title}</h1>
            <p>{text}</p>
          </div>
        </div>
      </div>
      <Ledger scene={scene} />
    </main>
    <div className="story-player">
      <button type="button" onClick={() => {
        if (complete) setTime(0)
        setRunning(!playing)
      }}>
        {complete ? <RotateCcw/> : playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}
        {complete ? 'Replay' : playing ? 'Pause' : 'Play'}
      </button>
      <input type="range" min={0} max={duration} step={0.1} value={time} aria-label="Replay time"
        aria-valuetext={clock(time) + ' of ' + clock(duration)} onChange={e => seek(+e.currentTarget.value)} />
      <span>{clock(time)} / {clock(duration)}</span>
    </div>
  </div>
}
