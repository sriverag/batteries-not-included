import * as Sentry from '@sentry/react'
import { validateGuide, type AssemblyEvidence } from '../../shared/assembly'

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const cancel = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel)
      resolve()
    }, ms)
    signal.addEventListener('abort', cancel, { once: true })
  })
}

// Read the same local job throughout. A network interruption must never result
// in a second, potentially billable webhook.
async function poll(requestId: string, signal: AbortSignal, path: '' | '/guide') {
  return Sentry.startSpan({ name: path ? 'Receive Starry guide' : 'Receive Grok Bot answer', op: 'http.client' }, async () => {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(14 * 60_000)])
    let failures = 0
    for (let attempt = 0; ; attempt++) {
      deadline.throwIfAborted()
      if (attempt) await pause(Math.min(1000 + attempt * 100, 3000), deadline)
      let response: Response
      try {
        response = await fetch('/api/routines/results/' + encodeURIComponent(requestId) + path, {
          cache: 'no-store', redirect: 'error', signal: AbortSignal.any([deadline, AbortSignal.timeout(7500)]),
        })
      } catch {
        deadline.throwIfAborted()
        if (++failures < 5) continue
        throw new Error('The local result server stopped responding.')
      }
      if (!response.ok) {
        if (response.status >= 500 && ++failures < 5) continue
        throw new Error('This result is no longer available.')
      }
      failures = 0
      const data = await response.json()
      deadline.throwIfAborted()
      if (data?.requestId === requestId) {
        if (data.status === 'pending') continue
        if (data.status === 'complete') return data
      }
      throw new Error('Unexpected Bot result.')
    }
  })
}

export async function waitForResult(requestId: string, signal: AbortSignal): Promise<string> {
  const { result } = await poll(requestId, signal, '')
  if (typeof result === 'string' && result.length <= 10000
    && result.trimStart().slice(0, 8).toLowerCase() === requestId.slice(0, 8)) return result.trim()
  throw new Error('Unexpected Bot result.')
}

export async function waitForGuide(requestId: string, signal: AbortSignal, evidence: AssemblyEvidence) {
  const data = await poll(requestId, signal, '/guide')
  const guide = validateGuide(data.guide, evidence)
  if (!guide) throw new Error('Guide does not match the manual.')
  return guide
}
