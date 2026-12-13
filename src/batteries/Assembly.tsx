import { useEffect, useMemo, useState } from 'react'
import * as Sentry from '@sentry/react'
import { assemblyEvidence, manualStepHref, type AssemblyGuide } from '../../shared/assembly'
import { saveGuide } from '../../shared/manualLibrary'
import { StarryGuide } from './StarryGuide'
import { waitForGuide } from './waitForResult'

export const starryCredit = 'If the manual includes assembly steps, Starry will use one additional Bot request to illustrate them.'

// A local replay of the fictional train's instruction sheet. The IKEA
// locomotive has a separate manual and never uses these illustrations.
const trainManual = '/batteries/manuals/red-train.pdf'
const railway: AssemblyGuide = {
  product: 'Red toy train',
  steps: [
    { action: 'LAY', part: 'Curved tracks', target: 'Flat surface', source: trainManual, location: 'Page 1 · Figure 1',
      instruction: 'Lay the eight curved pieces on a flat surface in a circle. Face the grooves up.' },
    { action: 'JOIN', part: 'Round end', target: 'Open slot', source: trainManual, location: 'Page 2 · Figure 2',
      instruction: 'Fit the round end of each piece into the open slot of the next. Join the last two ends to close the loop.' },
    { action: 'CHECK', part: 'Track loop', target: 'Red train', source: trainManual, location: 'Page 3 · Figure 3',
      instruction: 'Check that every joint sits flat. Place the red train on the loop with its wheels in the grooves.' },
  ],
}

export function TrainGuide() {
  return <StarryGuide guide={railway} demo />
}

type Props = {
  product: string
  answer: string
  reference: string
  enabled: boolean
  saved?: boolean
  guide?: AssemblyGuide
}

// Only the server can start Starry. The UI reads the original manual's
// progress, and never spends credits on a retry or a saved answer.
export function Assembly({ product, answer, reference, enabled, saved, guide }: Props) {
  const evidence = useMemo(() => assemblyEvidence(answer, reference), [answer, reference])
  const [result, setResult] = useState<AssemblyGuide | 'failed'>()
  useEffect(() => {
    if (!evidence || saved || !enabled) return
    const controller = new AbortController()
    const { signal } = controller
    void waitForGuide(reference, signal, evidence).then(completed => {
      if (signal.aborted) return
      saveGuide(product, reference, completed)
      setResult(completed)
    }).catch(() => {
      if (signal.aborted) return
      Sentry.captureException(new Error('Starry guide unavailable'))
      setResult('failed')
    })
    return () => controller.abort()
  }, [evidence, reference, enabled, saved, product])

  if (!evidence) return null
  const current = saved ? guide : result
  if (current && current !== 'failed') return <StarryGuide guide={current} notes={evidence.steps.map(step => step.detail)} />
  const pending = enabled && !saved && !current
  const first = evidence.steps[0]
  return <section className="assembly-notice" aria-label="Assembly instructions">
    <div role="status">
      {pending && <span className="spinner" aria-hidden="true"/>}
      {pending ? 'Gizmo found assembly steps. Starry is drawing your guide…'
        : saved ? 'This saved manual has assembly instructions but no saved guide.'
        : !enabled ? 'Gizmo found assembly steps. Connect Starry in 1Password for an illustrated guide.'
        : 'Starry’s guide couldn’t be verified. Follow the original instructions to assemble this gift.'}
    </div>
    <a href={manualStepHref(first.source, first.location)} target="_blank" rel="noopener noreferrer">
      Open the manual · {first.location}
    </a>
  </section>
}
