import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowLeft, BookOpen, CirclePlay, Download, Gift, ShoppingBasket, Terminal } from 'lucide-react'
import * as Sentry from '@sentry/react'
import './story.css'

const films = [
  { id: 'red-train', name: 'The red train', time: '1:22', Icon: CirclePlay,
    description: 'Christmas morning. Milo flips the switch and nothing happens.' },
  { id: 'holly', name: 'Holly', time: '0:15', Icon: Gift,
    description: 'Finds a gift to go with Milo’s wooden track.' },
  { id: 'gizmo', name: 'Gizmo', time: '0:15', Icon: BookOpen,
    description: 'Checks the manual for parts sold separately.' },
  { id: 'scout', name: 'Scout', time: '0:15', Icon: ShoppingBasket,
    description: 'Adds four AAs and checks the $45 budget.' },
  { id: 'setup', name: 'Technical walkthrough', time: '1:12', Icon: Terminal,
    description: 'Set up Grok Bot webhooks and launch with the 1Password CLI.' },
]
export const storyDuration = films[0].time

export function Story({ close }: { close: () => void }) {
  const [active, setActive] = useState(films[0])
  const [failed, setFailed] = useState(false)
  const player = useRef<HTMLVideoElement>(null)
  const path = '/batteries/films/' + active.id

  function select(film: typeof active) {
    Sentry.startSpan({ name: 'Play gift film', op: 'ui.click', attributes: { film: film.id } }, () => {
      const el = player.current
      if (!el) return
      if (film === active && !failed) el.currentTime = 0
      else {
        flushSync(() => {
          setActive(film)
          setFailed(false)
        })
        el.load()
      }
      // A direct click can start narration, even when autoplay is disabled.
      void el.play().catch(error => {
        if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') Sentry.captureException(error)
      })
      if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'nearest' })
    })
  }

  return <section className="gift-story" aria-label="Christmas films">
    <div className="story-bar">
      <button className="bare" type="button" onClick={close}><ArrowLeft size={18}/> Try the red train</button>
      <span>Grok Bot demo · Simulated shopping</span>
    </div>
    <div className="film-layout">
      <div>
        <video ref={player} aria-label={active.name} controls playsInline preload="metadata"
          src={path + '.mp4'} poster={path + '.jpg'} onError={() => setFailed(true)}>
          <track key={active.id} kind="captions" srcLang="en" label="English" src={path + '.vtt'} />
        </video>
        {failed && <p role="alert">Video unavailable here. Try the MP4 download below.</p>}
        <div className="film-label">
          <strong aria-live="polite">{active.name}</strong>
          <a download href={path + '.mp4'}><Download size={17}/> Download MP4</a>
        </div>
      </div>
      <div className="film-choices" role="group" aria-label="Choose a film">
        {films.map(film => <div key={film.id}>
          {film.id === 'red-train' && <h1>Christmas morning</h1>}
          {film.id === 'holly' && <h2>Meet the Grok Bots</h2>}
          {film.id === 'setup' && <h2>Behind the scenes</h2>}
          <button type="button" className="story-line" aria-pressed={active === film}
            onClick={() => select(film)}>
            <film.Icon size={22} aria-hidden="true"/>
            <span><b>{film.name}</b><span>{film.description}</span></span>
            <small>{film.time}</small>
          </button>
        </div>)}
      </div>
    </div>
  </section>
}
