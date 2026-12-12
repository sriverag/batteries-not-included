import { randomUUID } from 'node:crypto'
import * as Sentry from '@sentry/react'
import { parseHolly } from '../shared/team.ts'
import type { createMailbox } from './agentMail.ts'
import type { createReplies } from './replies.ts'

type Job = { requestId: string; items: string[]; result?: string }
type Submit = (requestId: string, snapshotId: string) => Promise<string>
const maxJobs = 2

// Private, process-local opt-in. Only the two supported bicycle histories can
// trigger a paid job. Stopping and restarting never resets the deduplication.
export function createHollySchedule(mailbox: Pick<ReturnType<typeof createMailbox>, 'refresh'>,
  submit: Submit, read: ReturnType<typeof createReplies>['read']) {
  let minutes = 0
  let generation = 0
  let jobs = 0
  let timer: NodeJS.Timeout | undefined
  let monitor: NodeJS.Timeout | undefined
  let lastCheckedAt: number | undefined
  let nextCheckAt: number | undefined
  let pending: Job | undefined
  let completed: Job | undefined
  let error = false
  const seen = new Set<string>()

  // The reply receiver expires tickets after 15 minutes. Save a validated
  // answer even when the browser is closed and the next check is hours away.
  function collect() {
    if (!pending) return
    const { requestId, items } = pending
    const reply = read(requestId)
    if (reply?.status === 'pending') return
    clearInterval(monitor)
    if (reply?.result && parseHolly(reply.result, requestId.slice(0, 8), items.includes('Bicycle helmet'))) {
      completed = { ...pending, result: reply.result }
    } else {
      error = true
    }
    pending = undefined
  }

  function snapshot() {
    collect()
    const status = !minutes ? 'off' : pending ? 'pending' : error ? 'error' : jobs >= maxJobs ? 'limited' : 'watching'
    return { minutes, lastCheckedAt, nextCheckAt, status, latest: pending ?? completed }
  }

  function schedule(version: number) {
    if (version !== generation || !minutes || jobs >= maxJobs) return
    nextCheckAt = Date.now() + minutes * 60_000
    timer = setTimeout(() => void check(version), minutes * 60_000)
    timer.unref()
  }

  async function check(version: number) {
    nextCheckAt = undefined
    try {
      const { items, snapshotId, checkedAt } = await mailbox.refresh(true)
      if (version !== generation) return
      lastCheckedAt = checkedAt
      error = false
      collect()
      // Removing a receipt or seeing the same order again is not a new purchase.
      if (pending || items.every(item => seen.has(item)) || !items.includes('Bicycle') || !items.includes('Bike light')) return
      // Reserve before dispatch. An uncertain POST may already cost a credit.
      items.forEach(item => seen.add(item))
      jobs++
      const requestId = randomUUID()
      pending = { requestId, items }
      const status = await submit(requestId, snapshotId)
      if (status === 'accepted' || status === 'unknown') {
        if (pending) {
          monitor = setInterval(collect, 5000)
          monitor.unref()
          collect()
        }
      } else {
        pending = undefined
        error = true
      }
    } catch {
      if (version === generation) {
        error = true
        Sentry.captureException(new Error('Scheduled AgentMail check unavailable'))
      }
    } finally {
      schedule(version)
    }
  }

  async function configure(value: number) {
    const version = ++generation
    clearTimeout(timer)
    minutes = 0
    nextCheckAt = undefined
    if (value) {
      // Baseline even an empty or incomplete inbox without charging for
      // receipts that already existed when the user opted in.
      const baseline = await mailbox.refresh(true)
      if (version !== generation) return snapshot()
      baseline.items.forEach(item => seen.add(item))
      lastCheckedAt = baseline.checkedAt
      minutes = value
      error = false
      schedule(version)
    }
    return snapshot()
  }

  return { configure, snapshot }
}
