import { useState } from 'react'
import { ArrowRight, ArrowUpRight, ListChecks, PackageOpen, BookOpen, ShoppingBasket } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { cleanProduct } from '../../shared/manual'
import { parseReply, listManuals, forgetManual, type SavedManual } from '../../shared/manualLibrary'
import { products } from '../../shared/products'
import { RoutineReceipt, type useRoutine } from './Routine'
import './manual.css'

const examples = [
  ['IKEA LILLABO', products.lillabo.url],
  ['iPhone 15', 'Apple iPhone 15, US retail box, for wall charging'],
  ['Polaroid Go', 'Polaroid Go Generation 2, US standalone camera, for taking instant photos'],
]

function savedDate(item: SavedManual) {
  return new Date(item.savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function ShoppingList({ list }: { list?: ReturnType<typeof parseReply> }) {
  return <section className="store-slip manual-slip" aria-label="Shopping list">
    <div className="slip-title"><b>{list?.name ? 'Shopping list' : 'Gizmo’s checklist'}</b><ListChecks aria-hidden="true" /></div>
    {list?.name ? <>
      <div className="slip-time">REF {list.reference}</div>
      <h2>{list.name.replace(/\s+\([^()]*\$[^()]*\)$/, '')}</h2>
      {list.sources.length ? <>
        <ul>{list.items.map(item => <li key={item}>
          <label className="owned"><input type="checkbox" /><span>{item}</span></label>
        </li>)}</ul>
        {list.noExtras && <p>No extra purchases listed.</p>}
      </> : <p>Gizmo couldn’t verify a source for this model. Confirm the product details before buying.</p>}
      {list.notes.map((note, i) => <p key={i}>{note}</p>)}
      {list.sources.map(({ url, detail }, i) => <div key={i} className="manual-source">
        <a href={url.href} target="_blank" rel="noopener noreferrer">
          {url.pathname.toLowerCase().endsWith('.pdf') ? 'Manual (PDF)' : 'Source ' + (i + 1)} · {url.hostname}
          <ArrowUpRight size={15} />
        </a>
        {detail}
      </div>)}
    </> : <ul className="manual-steps">
      <li><PackageOpen aria-hidden="true" />Match the model and box contents.</li>
      <li><BookOpen aria-hidden="true" />Check the manufacturer’s instructions.</li>
      <li><ShoppingBasket aria-hidden="true" />List the essentials sold separately.</li>
    </ul>}
  </section>
}

export function Manual({ routine, initialProduct = '' }: { routine: ReturnType<typeof useRoutine>; initialProduct?: string }) {
  const [value, setValue] = useState(initialProduct)
  const [library, updateLibrary] = useState(listManuals)
  const [saved, openSaved] = useState<SavedManual>()
  const [notice, setNotice] = useState('')
  const product = cleanProduct(value)
  const match = library.find(item => item.product === product)
  function reuse(item: SavedManual) {
    Sentry.startSpan({ name: 'Use saved manual', op: 'ui.click' }, () => {
      setNotice('')
      setValue(item.product)
      openSaved(item)
    })
  }
  function forget(item: SavedManual) {
    Sentry.startSpan({ name: 'Forget local manual', op: 'ui.click' }, () => {
      if (!forgetManual(item.product)) return setNotice('Could not remove this manual. Check browser storage.')
      updateLibrary(listManuals())
      setNotice('Manual removed from this browser.')
    })
  }
  const receipt = routine.receipt
  const reply = saved?.reply ?? receipt?.result
  const reference = saved?.reference ?? receipt?.requestId.slice(0, 8)
  const list = reply ? parseReply(reply, reference) : undefined
  const verified = Boolean(list?.sources?.length && (list.items?.length || list.noExtras))
  return <main className="manual" aria-label="Manual search">
    <section className="copy">
      {saved ? <>
        <div className="eyebrow">Saved manual · {savedDate(saved)}</div>
        <h1 className="display">From Gizmo’s library</h1>
        <p className="hook">Opened instantly in this browser. No Bot credits used.</p>
        <button type="button" className="bare" onClick={() => openSaved(undefined)}>
          Back to search <ArrowRight size={19} />
        </button>
      </> : list?.name && receipt ? <>
        <div className="eyebrow">Gizmo · Ref {reference}{routine.viaVault && ' · 1Password'}</div>
        <h1 className="display" aria-live="polite">{verified ? 'Shopping list ready' : 'Check the model'}</h1>
        <p className="hook">{verified ? 'Review Gizmo’s sources and check off what you already have.'
          : 'Try the exact model number or a link to the manufacturer’s product page.'}</p>
        <button className="bare" type="button" onClick={() => {
          updateLibrary(listManuals())
          routine.clear()
          if (verified) setValue('')
        }}>{verified ? 'Check another product' : 'Refine product details'} <ArrowRight size={19} /></button>
        {verified && <div className="manual-notice" role="status">
          {receipt.saved ? 'Saved in this browser for next time.' : 'Available on this page only.'}
        </div>}
      </> : receipt ? <RoutineReceipt receipt={receipt} viaVault={routine.viaVault} back={routine.clear} /> : <>
        <div className="eyebrow">Batteries Not Included / Gizmo</div>
        <h1 className="display">What’s missing<br/>from the box?</h1>
        <p className="hook">Gizmo checks the manufacturer’s manual for what you’ll need on day one.</p>
        <label className="manual-input">Product link or description
          <input type="text" value={value} autoComplete="off" spellCheck={false}
            placeholder="Public link or model number"
            onChange={e => setValue(e.target.value)} />
        </label>
        <div className="manual-examples">
          {examples.map(([name, example]) => <button type="button" key={name}
            aria-pressed={example === value} onClick={() => setValue(example)}>{name}</button>)}
        </div>
        {match && <button type="button" className="bare manual-reuse" onClick={() => reuse(match)}>
          Use saved manual · {savedDate(match)}
        </button>}
        <button className={match ? 'bare' : 'primary'} type="button" disabled={!product || !routine.available}
          onClick={() => {
            setNotice('')
            if (product && routine.available) routine.findManual(product)
          }}>
          {match ? 'Search again with Gizmo' : 'Find the manual'} <ArrowRight />
        </button>
        <div className="routine-options" role="status">
          {value.trim() && !product ? 'Try a public HTTPS link or a specific brand and model.'
            : routine.available ? <span>Uses Grok Bot credits.{routine.viaVault && ' Credentials via 1Password.'} Use public product details only. Sourced lists are saved in this browser.</span>
            : 'Connect the Gizmo routine to search for a manual.'}
        </div>
        {library.length > 0 && <details className="manual-library">
          <summary>Saved manuals ({library.length})</summary>
          <ul>{library.map(item =>
            <li key={item.product}>
              <button type="button" onClick={() => reuse(item)}>
                <b>{parseReply(item.reply).name?.replace(/\s+\([^()]*\$[^()]*\)$/, '')}</b>
                <small>{savedDate(item)} · {item.reference}</small>
              </button>
              <button className="bare" type="button" onClick={() => forget(item)}>Forget</button>
            </li>)}</ul>
        </details>}
      </>}
      {notice && <div role="status" className="manual-notice">{notice}</div>}
    </section>
    <ShoppingList key={reference} list={list} />
  </main>
}
