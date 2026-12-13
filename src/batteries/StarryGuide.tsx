import { useId, useState } from 'react'
import * as Sentry from '@sentry/react'
import { ArrowLeft, ArrowRight, BookOpen, Check, RotateCcw, Star } from 'lucide-react'
import { manualStepHref, type AssemblyGuide, type AssemblyStep } from '../../shared/assembly'
import { Art } from './Art'
import './starry.css'

const ink = 'var(--ink)'
const red = 'var(--red)'
const gold = 'var(--gold)'
const cream = 'var(--cream)'

// Keep the lettering in HTML below the drawing so long part names can wrap.
function Mark({ x, y, label, to }: { x: number; y: number; label: 'A' | 'B'; to: string }) {
  const color = label === 'A' ? red : ink
  return <g stroke={color} strokeWidth="2.5">
    <path d={`M${x} ${y}L${to}`}/>
    <circle cx={x} cy={y} r="17" fill={color} stroke={cream}/>
    <text x={x} y={y + 6.5} textAnchor="middle" fontSize="19" fontWeight="900" stroke="none" fill={cream}>{label}</text>
  </g>
}

function Track({ joined }: { joined: boolean }) {
  return <>
    {!joined && <path d="M9 192L46 12H334L371 192Z" fill={cream} strokeDasharray="6 6" strokeWidth="2"/>}
    <g transform="translate(190 102) scale(1 .60)">
      {Array.from({ length: 8 }, (_, index) =>
        <g key={index} transform={`rotate(${index * 45}) translate(0 ${joined ? 0 : -15})`}>
          <path d="M-52.43 -126.57A137 137 0 0 1 52.43 -126.57L38.65 -93.31A101 101 0 0 0 -38.65 -93.31Z" fill={gold}/>
          <path d="M-49 -118.26A128 128 0 0 1 49 -118.26M-42.1 -101.63A110 110 0 0 1 42.1 -101.63" strokeWidth="3"/>
        </g>)}
    </g>
    <Mark x={26} y={51} label="A" to="98 48"/>
    {joined ? <>
      <svg x="174" y="90" width="121" height="90"><Art id="train"/></svg>
      <Mark x={334} y={50} label="B" to="269 108"/>
      <path d="M116 106l13 13 28-34" stroke={red} strokeWidth="8"/>
    </> : <Mark x={343} y={177} label="B" to="294 161"/>}
  </>
}

function Join({ track }: { track: boolean }) {
  return <>
    <path d="M39 68H127V105H143A19 19 0 1 1 143 127H127V164H39Z" fill={gold}/>
    <path d="M341 68H223V105H239A19 19 0 1 1 239 127H223V164H341Z" fill={cream}/>
    {track && <path d="M39 88H127M223 88H341M39 144H127M223 144H341"/>}
    <path d="M148 57H222M207 42L222 57L207 72" stroke={red} strokeWidth="6"/>
    <Mark x={90} y={30} label="A" to="157 113"/>
    <Mark x={303} y={30} label="B" to="255 114"/>
  </>
}

// On furniture with a projecting stud the leg turns onto the screw.
// A generic drawing of a screw entering a hole would reverse the parts.
function ThreadedJoint({ leg }: { leg: boolean }) {
  return <>
    <path d="M38 112L190 67L342 112L190 162Z" fill={cream}/>
    <path d="M38 112V134L190 185L342 134V112L190 162Z" fill={cream}/>
    <path d="M190 162V185"/>
    <g fill={ink} stroke="none">
      <ellipse cx="190" cy="141" rx="12" ry="5"/>
      <ellipse cx="190" cy="82" rx="6" ry="2.5"/>
      <ellipse cx="90" cy="112" rx="7" ry="3"/>
      <ellipse cx="290" cy="112" rx="7" ry="3"/>
    </g>
    <g transform={leg ? 'translate(0 25)' : undefined}>
      <path d="M190 14L181 31V101L190 116L199 101V31Z" fill={leg ? cream : gold}/>
      {Array.from({length: 8}, (_, i) => <path key={i} d={`M180 ${39 + i * 9}l20 -6`} strokeWidth="2.5"/>)}
    </g>
    {leg ? <>
      <path d="M154 10L194 4L226 11V81L194 93L154 83Z" fill={gold}/>
      <path d="M154 10L194 18L226 11M194 18V93"/>
    </> : <path d="M190 119V135" strokeDasharray="3 5" strokeWidth="2"/>}
    <path d="M240 36C294 63 203 84 137 64M152 56L132 63L144 78" stroke={red} strokeWidth="6"/>
    <Mark x={75} y={36} label="A" to={leg ? '176 45' : '185 43'}/>
    <Mark x={318} y={92} label="B" to={leg ? '199 119' : '202 141'}/>
  </>
}

// Only use the directional diagram when the step states its direction.
function Parts({ step, demo }: { step: AssemblyStep; demo: boolean }) {
  if (demo && (step.action === 'LAY' || step.action === 'CHECK')) return <Track joined={step.action === 'CHECK'}/>
  if ((step.action === 'TURN' || step.action === 'FASTEN') && /\bclockwise\b/i.test(step.instruction)
    && !/counter|anti|reverse/i.test(step.instruction)) {
    if (/\bleg\b/i.test(step.part) && /\b(?:screw|stud)\b/i.test(step.target)) return <ThreadedJoint leg/>
    if (/double[- ]ended screw/i.test(step.part) && /table\s*top/i.test(step.target)) return <ThreadedJoint leg={false}/>
  }
  switch (step.action) {
    case 'JOIN': return <Join track={demo}/>
    case 'LAY': return <>
      <path d="M46 163L91 91H289L334 163V175H46Z" fill={cream}/>
      <path d="M46 163H334"/>
      <path d="M115 69L139 32H241L265 69V82H115Z" fill={gold}/>
      <path d="M115 69H265"/>
      <path d="M190 96V137M176 123L190 137L204 123" stroke={red} strokeWidth="6"/>
      <Mark x={66} y={39} label="A" to="141 54"/>
      <Mark x={311} y={62} label="B" to="270 136"/>
    </>
    case 'TURN': return <>
      <circle cx="190" cy="109" r="72" fill={cream}/>
      <circle cx="190" cy="109" r="51" fill={gold}/>
      <path d="M165 131L216 86" strokeWidth="12"/>
      <path d="M95 111A95 95 0 0 1 285 111" stroke={red} strokeWidth="6" strokeDasharray="9 10"/>
      <Mark x={53} y={65} label="A" to="167 96"/>
      <Mark x={321} y={147} label="B" to="249 133"/>
    </>
    case 'FASTEN':
    case 'INSERT': return <>
      <path d="M75 121H165V160H215V121H305V180H75Z" fill={cream}/>
      <rect x="167" y="24" width="46" height="54" fill={gold}/>
      {step.action === 'FASTEN' && <>
        <path d="M167 49L213 40M167 63L213 54M167 77L213 68" strokeWidth="3"/>
        <rect x="149" y="14" width="82" height="23" rx="5" fill={gold}/>
      </>}
      <path d="M165 89V121M215 89V121" strokeDasharray="4 7" strokeWidth="2"/>
      <path d="M190 94V136M177 123L190 136L203 123" stroke={red} strokeWidth="6"/>
      <Mark x={91} y={47} label="A" to="173 54"/>
      <Mark x={306} y={65} label="B" to="249 148"/>
    </>
    case 'CHECK': return <>
      <path d="M64 68H190V142H64Z" fill={gold}/>
      <path d="M190 68H316V142H190Z" fill={cream}/>
      <path d="M190 43V166" strokeDasharray="6 8" strokeWidth="2"/>
      <circle cx="190" cy="104" r="55" strokeWidth="6"/>
      <path d="M229 143L268 182" strokeWidth="12"/>
      <path d="M162 102L181 121L217 85" stroke={red} strokeWidth="8"/>
      <Mark x={67} y={28} label="A" to="108 95"/>
      <Mark x={313} y={28} label="B" to="272 95"/>
    </>
  }
}

function Diagram({ step, demo }: { step: AssemblyStep; demo: boolean }) {
  return <div className="starry-drawing">
    <svg viewBox="0 0 380 204" role="img" aria-label={`Assembly diagram · A is ${step.part}, B is ${step.target}`}
      fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <Parts step={step} demo={demo}/>
    </svg>
    <div className="starry-legend">
      <span><b>A</b>{step.part}</span>
      <span><b>B</b>{step.target}</span>
    </div>
  </div>
}

function StepSource({ step, label }: { step: AssemblyStep; label: string }) {
  const citation = label + ' · ' + step.location
  if (!step.source) return <span>{citation}</span>
  return <a href={manualStepHref(step.source, step.location)} target="_blank" rel="noopener noreferrer">
    <BookOpen size={18} aria-hidden="true"/><span>{citation}</span>
  </a>
}

export function StarryGuide({ guide, demo = false, notes }: { guide: AssemblyGuide; demo?: boolean; notes?: string[] }) {
  const title = useId()
  const [index, setIndex] = useState(0)
  const count = guide.steps.length
  const complete = index >= count
  const last = index === count - 1
  const step = guide.steps[Math.min(index, count - 1)]
  const manualLabel = demo ? 'Demo manual' : 'Manual'
  if (!step) return null

  function move(name: string, next: number) {
    Sentry.startSpan({ name: 'Starry · ' + name, op: 'ui.click' }, () => setIndex(next))
  }

  return <section className="starry-guide" aria-labelledby={title}>
    <div className="starry-heading">
      <h2 id={title}><Star aria-hidden="true" fill={gold}/>Starry’s assembly guide</h2>
      <span>{demo && 'Demo · '}{guide.product}</span>
    </div>
    <div className="starry-panel">
      <Diagram step={step} demo={demo}/>
      <div className="starry-step">
        <div aria-live="polite" aria-atomic="true">
          <div className="starry-count">{complete ? `${count} of ${count} done` : `Step ${index + 1} of ${count}`}</div>
          <div aria-hidden="true" className="starry-progress">
            {guide.steps.map((_, i) => <span key={i} className={i < index ? 'done' : i === index ? 'current' : ''}/>)}
          </div>
          <p>{complete ? 'Assembly complete.' : step.instruction}</p>
          {!complete && <div className="starry-source"><StepSource step={step} label={manualLabel}/></div>}
        </div>
        <div className="starry-notes">
          {complete && <details className="starry-source">
            <summary>{manualLabel} sources by step</summary>
            {guide.steps.map((item, i) => <StepSource key={i} step={item} label={'Step ' + (i + 1)}/>)}
          </details>}
          {!demo && <small>Illustrative diagram. Follow the original manual for exact placement and safety instructions.</small>}
          {!demo && !complete && notes?.[index] && <details key={index}>
            <summary>Gizmo’s manual note</summary>
            {notes[index]}
          </details>}
        </div>
        <div className="starry-buttons">
          <button type="button" disabled={!index} onClick={() => move('Previous step', index - 1)}>
            <ArrowLeft size={19} aria-hidden="true"/>Previous
          </button>
          <button type="button" onClick={() => move(complete ? 'Review' : last ? 'Finish' : 'Next step', complete ? 0 : index + 1)}>
            {complete ? <>Review <RotateCcw size={19} aria-hidden="true"/></> :
              last ? <>Finish <Check size={19} aria-hidden="true"/></> : <>Next step <ArrowRight size={19} aria-hidden="true"/></>}
          </button>
        </div>
      </div>
    </div>
  </section>
}
