import { useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { gifts, type GiftId } from '../../shared/batteries'
import { products, type ProductId } from '../../shared/products'
import { saveManual, parseReply } from '../../shared/manualLibrary'
import { waitForResult } from './waitForResult'
import { trace } from '../monitoring'

const endpoint = '/api/routines/batteries'
const messages = {
  sending: ['Sending request', 'Sending this fictional gift to Grok Bot.'],
  accepted: ['Waiting for Gizmo…', 'The result will appear here automatically.'],
  unknown: ['Delivery unconfirmed', 'We’ll keep checking for a reply without sending again.'],
  complete: ['Gizmo’s findings', ''],
  interrupted: ['No answer yet', 'We couldn’t verify a reply. Gizmo may still be working. We haven’t sent another request.'],
  unreadable: ['Couldn’t verify the list', 'Gizmo’s answer was incomplete or didn’t match this gift. No shopping list was saved.'],
  rejected: ['Request declined', 'Check the routine and its webhook settings in Grok Bot.'],
  disconnected: ['Reply tunnel unavailable', 'No request was sent. Check the reply tunnel in the 1Password panel before trying again.'],
  unavailable: ['Routine unavailable', 'Check your server configuration or run the simulation.'],
  invalid: ['Request blocked', 'Check the gift and budget on the host computer.'],
  limited: ['Too many requests', 'Wait a moment before starting another request.'],
  expired: ['Prices expired', 'Go back and refresh prices before sending.'],
}
type Status = keyof typeof messages
type Job = { kind: 'manual'; product: string } |
  { giftId: GiftId | ProductId; budget: number; haveExtra: boolean; quoteId?: string }
type Receipt = { status: Status; requestId: string; job: Job; result?: string; saved?: boolean }
const names = { ...gifts, ...products }

export function useRoutine() {
  const [available, setAvailable] = useState(false)
  const [starry, setStarry] = useState(false)
  const [publicDemo, setPublicDemo] = useState(false)
  const [viaVault, setViaVault] = useState(false)
  const [receipt, setReceipt] = useState<Receipt>()
  const activeJob = useRef<AbortController | undefined>(undefined)

  function clear() {
    activeJob.current?.abort()
    activeJob.current = undefined
    setReceipt(undefined)
  }

  useEffect(() => () => activeJob.current?.abort(), [])

  useEffect(() => {
    // Standalone HTML must work without a server or any network requests.
    if (!['http:', 'https:'].includes(location.protocol) || !crypto.randomUUID) return
    let active = true
    void trace('GET ' + endpoint, async () => {
      const response = await fetch(endpoint, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000) })
      if (!response.ok) return
      const config = await response.json()
      if (active) setPublicDemo(config?.publicDemo === true)
      if (active && config?.available === true) {
        setAvailable(true)
        setStarry(config.starry === true)
        setViaVault(config.launcher === '1password')
      }
    }).catch(() => { /* The local simulation stays available. */ })
    return () => { active = false }
  }, [])

  function submit(job: Job) {
    if (activeJob.current || receipt || !available) return
    const controller = new AbortController()
    activeJob.current = controller
    const { signal } = controller
    const requestId = crypto.randomUUID()
    const show = (status: Status, result?: string, saved?: boolean) => {
      if (!signal.aborted) setReceipt({ requestId, job, status, result, saved })
    }
    show('sending')
    void Sentry.startSpan({ name: 'kind' in job ? 'Find product manual' : 'Send gift to Grok Bot', op: 'ui.click' }, async () => {
      try {
        const status = await trace('POST ' + endpoint, async (): Promise<Status> => {
          const response = await fetch(endpoint, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ requestId, ...job }),
            redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
          })
          const reply = await response.json()
          if (response.status === 200 && reply?.requestId === requestId && reply.status === 'accepted') return 'accepted'
          if (!response.ok && ['expired', 'rejected', 'unavailable', 'invalid', 'limited', 'disconnected'].includes(reply?.status)) return reply.status
          return 'unknown'
        }).catch(() => 'unknown' as const)
        show(status)
        // Only poll this receipt. An ambiguous delivery must never trigger a second paid job.
        if (signal.aborted || (status !== 'accepted' && status !== 'unknown')) return
        const result = await waitForResult(requestId, signal)
        if (signal.aborted) return
        if ('kind' in job) {
          const list = parseReply(result, requestId)
          if (!list.name || (list.noExtras && list.items.length)) return show('unreadable')
          show('complete', result, saveManual(job.product, result, requestId))
        } else {
          show('complete', result)
        }
      } catch {
        if (!signal.aborted) {
          Sentry.captureException(new Error('Gizmo result unavailable'))
          show('interrupted')
        }
      }
    })
  }

  function send(giftId: GiftId | ProductId, budget: number, haveExtra: boolean, quoteId?: string) {
    submit({ giftId, budget, haveExtra, quoteId })
  }
  return { available, starry, publicDemo, viaVault, send, receipt, clear,
    findManual: (product: string) => submit({ kind: 'manual', product }) }
}

export function RoutineReceipt({ receipt, viaVault, back }: { receipt: Receipt; viaVault: boolean; back: () => void }) {
  const [title, detail] = messages[receipt.status]
  const { job } = receipt
  const manual = 'kind' in job
  const sending = manual ? 'Sending the product to Gizmo for a manual search.' :
    Object.hasOwn(products, job.giftId) ? 'Sending the store prices and your selections to Gizmo.' : detail
  return <>
    <div className="eyebrow">{viaVault ? 'Credentials via 1Password' : 'Grok Bot · Gift check'}</div>
    <div role="status">
      <h1 className="display">{title}</h1>
      {receipt.result ? <p className="gizmo-result">{receipt.result}</p> : <p>
        {['sending', 'accepted', 'unknown'].includes(receipt.status) && <span className="spinner" aria-hidden="true" />}
        {receipt.status === 'sending' ? sending : detail}
      </p>}
    </div>
    <div className="items">
      {manual ? <div className="manual-product">{job.product}</div> : <>
        <div>Gift <b>{names[job.giftId].name}</b></div>
        <div>Budget <b>${job.budget}</b></div>
      </>}
      <div className="sum">Reference <strong>{receipt.requestId.slice(0, 8)}</strong></div>
    </div>
    {receipt.status !== 'sending' &&
      <button className="bare" type="button" onClick={back}><ArrowLeft size={19}/> {manual ? 'Check another product' : 'Back to gifts'}</button>}
  </>
}
