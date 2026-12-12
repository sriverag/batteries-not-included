import { affinity } from '../../shared/affinity'
import './affinity.css'

function Bicycle() {
  return <svg aria-hidden="true" viewBox="0 0 156 98" fill="none" stroke="currentColor" strokeWidth="5"
    strokeLinecap="round" strokeLinejoin="round">
    {[32, 124].map(cx => <g key={cx} transform={`translate(${cx} 64)`}>
      <circle r="28" strokeWidth="7" />
      <path d="M-24 0H24M0-24V24M-17-17L17 17M17-17L-17 17" strokeWidth="2" stroke="#b4cec2" />
    </g>)}
    <path d="M60 37L55 21M110 31L104 10H90" />
    <path d="M32 64L58 31L109 24L72 67ZM58 31L72 67M109 24L124 64" stroke="var(--red)" strokeWidth="7"/>
    <path d="M44 19H65" strokeWidth="9"/>
    <circle cx="72" cy="67" r="8" fill="var(--gold)"/>
    <path d="M72 67L81 79H88"/>
    <circle cx="116" cy="14" r="6" fill="var(--gold)" strokeWidth="3"/>
  </svg>
}

function Helmet() {
  return <svg aria-hidden="true" viewBox="0 0 156 98" fill="none" stroke="currentColor" strokeWidth="5"
    strokeLinecap="round" strokeLinejoin="round">
    <path d="M40 54L72 87Q82 95 91 82L111 45M76 50L69 83"/>
    <path d="M26 56C16 17 61 1 92 9Q123 15 132 44L97 48Q77 50 67 63L31 66Z" fill="var(--red)"/>
    <path d="M26 46L63 44Q74 32 100 32L128 31L132 44L99 46Q80 47 66 57L29 59Z" fill="var(--gold)"/>
    <path d="M33 65L69 62Q80 50 101 48L136 44M49 31L59 23M73 26L83 18M98 24L105 20"/>
    <path d="M70 84L79 90" strokeWidth="10"/>
  </svg>
}

export function Affinity({ helmetOwned, selected }: { helmetOwned: boolean; selected: boolean }) {
  const [match] = affinity(helmetOwned ? ['Bicycle', 'Bike light', 'Bicycle helmet'] : ['Bicycle', 'Bike light'], [])
  return <>
    {match ? <>
      <h2 className="pair-heading">Frequently bought together</h2>
      <div className="gift-pair">
        <Bicycle/>
        <span aria-hidden="true">+</span>
        <Helmet/>
        <div><b>Bicycle</b><small>Purchased</small></div>
        <div><b>Helmet</b><small>{selected ? 'Added to basket' : 'Holly’s pick'}</small></div>
      </div>
      <p className="pair-evidence"><b>{match.count} of {match.total}</b> fictional bike orders included a helmet. You already bought the bike light.</p>
    </> : <p className="pair-evidence">You already bought the helmet and bike light. Holly skipped both.</p>}
    <div className="slip-time">GIFT BASKET</div>
  </>
}
