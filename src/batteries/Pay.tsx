import { useEffect, useRef, useState } from 'react'
import * as Sentry from '@sentry/react'
import { ArrowRight } from 'lucide-react'
import { cart } from '../../shared/team'
import { trace } from '../monitoring'
import './pay.css'

type Cart = { helmet: boolean; batteries: boolean }
type Checkout = Cart & { requestId: string }
type Props = Cart & { onComplete: (paid: boolean) => void }
const storageKey = 'bni.checkout.v1'
const endpoint = '/api/routines/checkout'

function savedCart(): Checkout | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (value && typeof value.helmet === 'boolean' && typeof value.batteries === 'boolean'
      && typeof value.requestId === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(value.requestId)) {
      return { requestId: value.requestId, helmet: value.helmet, batteries: value.batteries }
    }
  } catch {
    Sentry.captureException(new Error('Checkout storage unavailable'))
  }
}

export function readCheckout() {
  const query = new URLSearchParams(location.search)
  if (location.hash === '#team' && (query.has('session_id') || query.get('checkout') === 'cancel')) return savedCart()
}

function clearReturn() {
  const url = new URL(location.href)
  url.searchParams.delete('session_id')
  url.searchParams.delete('checkout')
  history.replaceState(history.state, '', url)
}

function checkout(path: string, signal: AbortSignal, body?: object) {
  return trace(body ? 'Stripe checkout ' + (path ? 'verification' : 'session') : 'Check Stripe availability', async () => {
    const response = await fetch(endpoint + path, {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
    if (!response.ok) throw new Error('Checkout unavailable')
    return response.json()
  })
}

export function Pay({ helmet, batteries, onComplete }: Props) {
  const total = [...cart(helmet), ...(batteries ? cart(false, true) : [])].reduce((sum, row) => sum + row.cents, 0)
  const [stage, setStage] = useState<'loading'|'local'|'ready'|'redirecting'|'verify'|'unconfirmed'>('loading')
  const [notice, setNotice] = useState('')
  const [retry, setRetry] = useState(0)
  const current = useRef<AbortController | null>(null)
  const complete = useRef(onComplete)
  complete.current = onComplete

  function finish(paid: boolean) {
    clearReturn()
    try {
      sessionStorage.removeItem(storageKey)
    } catch {
      Sentry.captureException(new Error('Could not clear checkout storage'))
    }
    complete.current(paid)
  }

  useEffect(() => {
    const controller = new AbortController()
    current.current = controller
    const { signal } = controller
    const params = new URLSearchParams(location.search)
    if (params.has('session_id')) {
      const sessionId = params.get('session_id')
      const saved = readCheckout()
      setStage('verify')
      setNotice('')
      if (!saved || saved.helmet !== helmet || saved.batteries !== batteries || !sessionId?.startsWith('cs_test_')) {
        setStage('unconfirmed')
      } else {
        void checkout('/verify', signal, { sessionId, requestId: saved.requestId }).then(result => {
          if (signal.aborted) return
          if (result.status === 'paid' && result.total === total && result.helmet === helmet && result.batteries === batteries) {
            finish(true)
          } else setStage('unconfirmed')
        }).catch(() => { if (!signal.aborted) setStage('unconfirmed') })
      }
    } else {
      if (params.get('checkout') === 'cancel') {
        clearReturn()
        setNotice('Checkout canceled. Your cart is still here.')
      }
      void checkout('', signal).then(config => {
        if (!signal.aborted) setStage(config.available === true ? 'ready' : 'local')
      }).catch(() => { if (!signal.aborted) setStage('local') })
    }
    return () => controller.abort()
  }, [helmet, batteries, total, retry])

  async function pay() {
    const signal = current.current?.signal
    if (!signal || signal.aborted || stage !== 'ready') return
    setStage('redirecting')
    setNotice('')
    try {
      const saved = savedCart()
      const order = saved && saved.helmet === helmet && saved.batteries === batteries
        ? saved : { requestId: crypto.randomUUID(), helmet, batteries }
      // Save only what the app needs to restore the exact cart on return.
      sessionStorage.setItem(storageKey, JSON.stringify(order))
      const result = await checkout('', signal, order)
      if (signal.aborted) return
      const url = URL.parse(result.url)
      if (url?.origin !== 'https://checkout.stripe.com' || url.username || url.password) throw new Error('Invalid checkout destination')
      location.assign(url.href)
    } catch {
      if (!signal.aborted) {
        Sentry.captureException(new Error('Unable to open Stripe Checkout'))
        setNotice('Couldn’t open Stripe Checkout. Check your connection and try again.')
        setStage('ready')
      }
    }
  }

  if (stage === 'unconfirmed') return <div className="team-pay">
    <p role="alert">Stripe hasn’t confirmed this cart. Check the payment status before trying again.</p>
    <button type="button" className="bare" onClick={() => Sentry.startSpan({ op:'ui.click', name:'Recheck payment' },
      () => setRetry(value => value + 1))}>Check payment status</button>
  </div>
  if (stage === 'loading' || stage === 'verify') return <p className="team-wait" role="status">
    <span className="spinner" aria-hidden="true" />{stage === 'verify' ? 'Confirming payment with Stripe…' : 'Checking checkout options…'}
  </p>
  const local = stage === 'local'
  return <div className="team-pay">
    {notice && <p role="status">{notice}</p>}
    <button type="button" className="primary" disabled={stage === 'redirecting'} onClick={() =>
      Sentry.startSpan({ op: 'ui.click', name: local ? 'Complete practice order' : 'Open Stripe Checkout' },
        () => local ? finish(false) : pay())}>
      {local ? 'Finish order' : stage === 'redirecting' ? 'Opening Stripe…' : 'Pay $' + (total / 100).toFixed(2) + ' with Stripe'}
      <ArrowRight size={21}/>
    </button>
    <small>{local ? 'Simulated checkout.' : 'Stripe test mode. Use Link if offered.'} No charge or shipment.</small>
  </div>
}
