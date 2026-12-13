import { useState } from 'react'
import { ArrowRight, ArrowUpRight, ListChecks, PackageOpen, BookOpen, ShoppingBasket } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { cleanProduct } from '../../shared/manual'
import { parseReply, listManuals, forgetManual, type SavedManual } from '../../shared/manualLibrary'
import { productIds, products, type ProductId } from '../../shared/products'
import { RoutineReceipt, type useRoutine } from './Routine'
import { Assembly, bobCredit } from './Assembly'
import { FrotherSetup } from './FrotherSetup'
import './manual.css'

const tableManual = 'https://www.ikea.com/us/en/p/lack-side-table-white-30449908/'

const samples: Record<ProductId, { label: string; query: string; need: string; guide?: [string, string] }> = {
  produkt: { label: 'IKEA PRODUKT', query: products.produkt.url, need: '2 × AA batteries' },
  lillabo: {
    label: 'IKEA LILLABO', query: products.lillabo.url, need: '2 × AAA (HR03) 1.2 V batteries',
    guide: ['IKEA safety instructions (PDF)', 'https://www.ikea.com/us/en/manuals/lillabo-battery-operated-locomotive__AA-2118019-2-100.pdf'],
  },
  apple: {
    label: products.apple.name, query: 'Apple iPhone 18 Pro, 256 GB silver unlocked, US retail box, for wall charging',
    need: products.apple.extra,
    guide: ['Apple technical specifications', 'https://www.apple.com/iphone-18-pro/specs/'],
  },
  polaroid: {
    label: products.polaroid.name, query: 'Polaroid Flip, US standalone camera, for taking eight instant photos',
    need: products.polaroid.extra,
  },
  strala: {
    label: 'IKEA STRÅLA', query: products.strala.url, need: '3 × AA batteries',
    guide: ['IKEA assembly instructions (PDF)', 'https://www.ikea.com/us/en/assembly_instructions/strala-led-lighting-chain-battery-operated-star__AA-2675156-2-100.pdf'],
  },
}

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

function PublicManual({ initialProduct }: { initialProduct: string }) {
  const matched = productIds.find(id => products[id].name === initialProduct)
  const tabs: Array<ProductId | 'store'> = initialProduct && !matched ? ['store', ...productIds] : productIds
  const [selected, select] = useState(matched ?? tabs[0])
  const [owned, setOwned] = useState<Partial<Record<ProductId, boolean>>>({})
  const item = selected !== 'store' ? products[selected] : undefined
  const guide = selected !== 'store' ? samples[selected].guide : undefined
  function choose(tab: typeof selected) {
    Sentry.startSpan({ op: 'ui.click', name: 'Choose Gizmo example' }, () => select(tab))
  }
  return <main className="manual public-manual" aria-label="Manual search">
    <section className="copy">
      <div className="eyebrow">Gizmo · Public demo</div>
      <h1 className="display">What’s missing<br/>from the box?</h1>
      <p className="hook">Pick an example and check off what you already have.</p>
      <div className="sample-tabs" role="tablist" aria-label="Product examples">
        {tabs.map((id, index) => <button key={id} type="button" role="tab" id={'sample-' + id}
          aria-selected={id === selected} aria-controls="sample-panel" tabIndex={id === selected ? 0 : -1}
          onClick={() => choose(id)} onKeyDown={event => {
            const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
              : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
              : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : undefined
            if (next === undefined) return
            event.preventDefault()
            choose(tabs[next])
            document.getElementById('sample-' + tabs[next])?.focus()
          }}>{id === 'store' ? 'Your store pick' : samples[id].label}</button>)}
      </div>
      <a className="bare track-link" href="#bob">Try Bob’s train assembly demo <ArrowRight size={19}/></a>
      <small>To search for another product, <a target="_blank" rel="noopener noreferrer"
        href="https://github.com/sriverag/batteries-not-included#connect-live-grok-bots-with-1password-developer-tools">
        run Gizmo on a private host</a> with Grok Bot and 1Password.</small>
    </section>
    <section className="store-slip manual-slip" role="tabpanel" id="sample-panel" aria-labelledby={'sample-' + selected}>
      {item && selected !== 'store' ? <>
        <div className="slip-title"><b>Shopping list</b><ListChecks aria-hidden="true" /></div>
        <div className="slip-time">Example · {item.store} US</div>
        <h2>{item.name}</h2>
        <p>{item.box}</p>
        <ul><li><label className="owned">
          <input type="checkbox" checked={!!owned[selected]}
            onChange={event => setOwned({ ...owned, [selected]: event.target.checked })} />
          <span>{samples[selected].need}</span>
        </label></li></ul>
        <p>{item.fit}</p>
        {selected === 'produkt' && <a className="bare" href="?gift=produkt#products">Check IKEA prices <ArrowRight size={18}/></a>}
        <div className="manual-source">
          <a href={item.url} target="_blank" rel="noopener noreferrer">{item.store} product details <ArrowUpRight size={15}/></a>
          <a href={item.extraUrl} target="_blank" rel="noopener noreferrer">{item.extra} <ArrowUpRight size={15}/></a>
          {guide && <a href={guide[1]} target="_blank" rel="noopener noreferrer">
            {guide[0]} <ArrowUpRight size={15}/>
          </a>}
        </div>
      </> : <>
        <div className="slip-title"><b>Your store pick</b><PackageOpen aria-hidden="true" /></div>
        <h2>{initialProduct}</h2>
        <p>This product has no saved example. Use the private host to check its manual.</p>
      </>}
    </section>
    {selected === 'produkt' && <FrotherSetup/>}
  </main>
}

export function Manual({ routine, initialProduct = '' }: { routine: ReturnType<typeof useRoutine>; initialProduct?: string }) {
  const [value, setValue] = useState(initialProduct)
  const [library, updateLibrary] = useState(listManuals)
  const [saved, openSaved] = useState<SavedManual>()
  const [notice, setNotice] = useState('')
  if (routine.publicDemo) return <PublicManual initialProduct={initialProduct} />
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
          {productIds.map(id => <button type="button" key={id}
            aria-pressed={samples[id].query === value} onClick={() => setValue(samples[id].query)}>{samples[id].label}</button>)}
          {routine.bob && <button type="button" aria-pressed={value === tableManual}
            onClick={() => Sentry.startSpan({ name: 'Select assembly example', op: 'ui.click' }, () => setValue(tableManual))}>
            IKEA LACK · assembly
          </button>}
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
            : routine.available ? <span>Uses Grok Bot credits.{routine.viaVault && ' Credentials via 1Password.'} {routine.bob && bobCredit} Use public product details only. Sourced lists are saved in this browser.</span>
            : 'Connect the Gizmo routine to search for a manual.'}
        </div>
        <a className="bare track-link" href="#bob">Try Bob’s train assembly demo <ArrowRight size={19}/></a>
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
    {list?.sources?.some(s => s.url.href === products.produkt.url) && <FrotherSetup/>}
    {verified && reply && reference && <Assembly key={'guide-' + reference} answer={reply} enabled={routine.bob}
      product={saved?.product ?? value} reference={saved?.reference ?? receipt!.requestId} saved={!!saved} guide={saved?.guide} />}
  </main>
}
