import { useEffect, useRef, useState } from 'react'
import * as Sentry from '@sentry/react'
import { trace } from '../monitoring'
import './schedule.css'

type Schedule = {
  minutes: number
  lastCheckedAt?: number
  nextCheckAt?: number
  status: 'off' | 'watching' | 'pending' | 'error' | 'limited'
  latest?: { requestId: string; items: string[]; result?: string }
}
type Props = {
  currentItems?: string[]
  onReview: (items: string[], requestId: string, result: string) => void
}

function interval(minutes: number) {
  const hours = minutes % 60 === 0
  const amount = hours ? minutes / 60 : minutes
  return { amount, hours, label: amount + (hours ? ' hour' : ' minute') + (amount === 1 ? '' : 's') }
}

function Controls({ minutes, saving, save }: { minutes: number; saving: boolean; save: (value: number) => void }) {
  const initial = interval(minutes || 30)
  const [count, setCount] = useState(String(initial.amount))
  const [hours, setHours] = useState(initial.hours)
  const value = Number(count) * (hours ? 60 : 1)
  const valid = Number.isInteger(Number(count)) && value >= 1 && value <= 1440
  return <>
    <div className="schedule-interval">
      Check every
      <input aria-label="Check interval" type="number" inputMode="numeric" min={1} max={hours ? 24 : 1440}
        value={count} onChange={event => setCount(event.target.value)} />
      <select aria-label="Interval unit" value={hours ? 'hours' : 'minutes'} onChange={event => setHours(event.target.value === 'hours')}>
        <option value="minutes">minutes</option>
        <option value="hours">hours</option>
      </select>
    </div>
    {!valid && <p role="alert">Enter a whole number from 1 to {hours ? 24 : '1,440'}.</p>}
    <p>Holly watches AgentMail until you stop the schedule or the host shuts down. Only new receipt combinations use Grok Bot credits, up to two requests per session.</p>
    <div className="schedule-buttons">
      <button type="button" className="schedule-save" disabled={saving || !valid || value === minutes}
        onClick={() => save(value)}>{minutes ? 'Update schedule' : 'Start schedule'}</button>
      {minutes > 0 && <button type="button" className="bare" disabled={saving} onClick={() => save(0)}>Stop schedule</button>}
    </div>
  </>
}

async function request(minutes?: number): Promise<Schedule> {
  return trace('Holly schedule · ' + (minutes == null ? 'Read' : 'Update'), async () => {
    const response = await fetch('/api/routines/team/schedule', {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000),
      ...(minutes == null ? {} : {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ minutes }),
      }),
    })
    if (!response.ok) throw new Error('Holly schedule unavailable')
    return response.json()
  })
}

export function HollySchedule({ currentItems, onReview }: Props) {
  const [schedule, setSchedule] = useState<Schedule>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const writing = useRef(false)
  const version = useRef(0)

  useEffect(() => {
    let reading = false
    async function poll() {
      if (document.hidden || writing.current || reading) return
      reading = true
      const revision = ++version.current
      try {
        const result = await request()
        if (version.current === revision) setSchedule(result)
      } catch {
        if (version.current === revision) setSchedule(undefined)
      } finally {
        reading = false
      }
    }
    void poll()
    const timer = window.setInterval(poll, 10_000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      version.current++
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [])

  function save(minutes: number) {
    if (writing.current) return
    writing.current = true
    version.current++
    setSaving(true)
    setError('')
    void Sentry.startSpan({ op: 'ui.click', name: minutes ? 'Set Holly schedule' : 'Stop Holly schedule' }, async () => {
      try {
        setSchedule(await request(minutes))
      } catch {
        setError('Couldn’t confirm this change. Check the host connection and schedule status.')
      } finally {
        writing.current = false
        setSaving(false)
      }
    })
  }

  const latest = schedule?.latest
  const sameItems = latest && currentItems?.join() === latest.items.join()
  const result = sameItems && latest.result
  const next = schedule?.nextCheckAt && new Date(schedule.nextCheckAt).toLocaleString(undefined, {
    weekday: 'short', hour: 'numeric', minute: '2-digit',
  })
  return <div className="holly-schedule">
    <details>
      <summary>Schedule Holly <span>{schedule ? schedule.minutes ? 'Every ' + interval(schedule.minutes).label : 'Off' : ''}</span></summary>
      {schedule ? <Controls key={schedule.minutes} minutes={schedule.minutes} saving={saving} save={save} />
        : <p>Waiting for schedule status from the private host…</p>}
      {!!schedule?.minutes && schedule.lastCheckedAt && <p>Last checked · {new Date(schedule.lastCheckedAt).toLocaleTimeString()}</p>}
      {error && <p role="alert">{error}</p>}
    </details>
    {schedule && <div className="schedule-state" aria-live="polite">
      {schedule.status === 'pending' && <p>Holly is checking the latest purchases.</p>}
      {schedule.status === 'error' && <p>Holly couldn’t complete the last check.</p>}
      {schedule.status === 'limited' && <p>Holly reached this session’s limit of two automatic requests.</p>}
      {!!next && schedule.minutes > 0 && <p>Next inbox check · {next}</p>}
      {latest && result && <button type="button" className="bare"
        onClick={() => Sentry.startSpan({ op: 'ui.click', name: 'Review scheduled Holly result' },
          () => onReview(latest.items, latest.requestId, result))}>Review Holly’s suggestion</button>}
    </div>}
  </div>
}
