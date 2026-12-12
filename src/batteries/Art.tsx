import { useId } from 'react'
import type { GiftId } from '../../shared/batteries'

const ink = '#103f33'
const red = '#dc3040'
const shade = '#971a2d'
const ivory = '#fffaf0'
const gold = '#f2bd50'
const silver = '#b4cec2'

function Wheel({ x, y, r }: { x: number; y: number; r: number }) {
  return <g transform={`matrix(0.95 -.26 0 1 ${x} ${y}) scale(${r / 50})`}>
    <circle cx="-12" cy="-6" r="50" fill={ink}/>
    <circle r="50" fill={ivory}/>
    <circle r="42" fill={red}/>
    <circle cx="1" cy="2" r="32" fill={ink}/>
    <g stroke={red} strokeWidth="8">
      {[0, 45, 90, 135].map(n => <path key={n} d="M-35 0H35" transform={`rotate(${n})`}/>)}
    </g>
    <circle r="15" fill={gold}/>
    <circle r="6" fill={ink}/>
    <path d="M-37 -10Q-30 -31 -12 -36" fill="none" stroke={ivory} strokeWidth="2"/>
  </g>
}

function Locomotive({ dots }: { dots: string }) {
  return <>
    <path d="M34 377Q12 364 56 353L413 263 625 310Q647 321 578 341L224 455Q207 462 180 452Z" stroke="none" fill={dots}/>
    <path d="M89 389L459 290 607 328 234 437Z" stroke="none" fill={ink} opacity=".85"/>
    {/* Far wheel and undercarriage */}
    <circle cx="111" cy="347" r="49" fill={ink}/>
    <path d="M55 318L234 405 574 308V246L391 181Z" fill={ink}/>
    <path d="M32 291L422 184 606 248 210 362Z" fill={red}/>
    <path d="M210 362L606 248V283L210 397Z" fill={shade}/>
    <path d="M32 291L210 362V397L32 326Z" fill={red}/>
    <path d="M38 302L205 369M216 370L601 258" stroke={ivory} strokeWidth="5"/>
    <path d="M51 302l-23 8v22l23-7q12-12 0-23ZM156 347l-24 7v23l24-7q11-13 0-23Z" fill={silver}/>
    {[0, 105].map(i => <g key={i} transform={`translate(${i} ${i * .42})`}>
      <ellipse cx="30" cy="323" rx="15" ry="19" transform="rotate(-23 30 323)" fill={ink}/>
      <path d="M20 315q4-9 13-4" fill="none" stroke={ivory} strokeWidth="3"/>
    </g>)}
    {/* Cabin */}
    <path d="M249 66L398 123V305L249 252Z" fill={shade}/>
    <path d="M398 123L573 73V257L398 305Z" fill={red}/>
    <path d="M398 115L573 65V95L398 144Z" fill={shade} stroke="none"/>
    <path d="M408 289L564 246" stroke={gold} strokeWidth="7"/>
    <g transform="matrix(1 -.28 0 1 419 149)">
      <path d="M0 62V19Q0 0 18 0H118Q134 0 134 18V62Z" fill={ivory}/>
      <path d="M10 53V22Q10 10 22 10H112Q124 10 124 22V53Z" fill={ink}/>
      <path d="M14 40L42 13H53L16 50H14ZM28 50L65 13H72L35 50Z" fill={silver} stroke="none"/>
      <path d="M63 7H73V56H63Z" fill={ivory} strokeWidth="3"/>
      <path d="M39 85H12M39 94H23M94 85H121M94 94H110" stroke={ivory} strokeWidth="4"/>
      <path d="M66 68L71 78L84 80L74 88L77 101L66 95L55 101L58 88L48 80L61 78Z" fill={gold} strokeWidth="3"/>
    </g>
    <path d="M267 139V102Q306 81 376 137V177Z" fill={ivory}/>
    <path d="M279 142V110Q320 105 363 141V172Z" fill={ink}/>
    <path d="M231 72Q302 18 408 124L596 72Q501 -16 422 21Z" fill={ink}/>
    <path d="M244 67Q315 30 409 113L578 66Q496 -5 423 30Z" fill={red} stroke="none"/>
    <path d="M329 56L471 18Q515 20 562 57L409 100Z" fill={shade} stroke="none"/>
    <path d="M311 58L423 29Q488 7 564 53" fill="none" stroke={ivory} strokeWidth="4"/>
    <path d="M231 72Q303 24 408 124L596 72V85L408 137Q309 39 231 86Z" fill={ink}/>
    <path d="M410 129L588 80" stroke={gold} strokeWidth="3"/>
    {/* Boiler, bell and flare */}
    <path d="M323 104C323 77 366 66 376 98L379 135 319 151Z" fill={gold}/>
    <path d="M333 108Q332 95 344 91" stroke={ivory} strokeWidth="7" fill="none"/>
    <ellipse cx="351" cy="138" rx="39" ry="13" fill={shade}/>
    <path d="M141 156L310 112C399 91 454 270 377 298L205 345Z" fill={red}/>
    <path d="M202 305L401 249Q404 276 378 295L206 342Z" stroke="none" fill={shade}/>
    <path d="M215 267L402 215L403 248L215 303Z" stroke="none" fill={dots}/>
    <path d="M188 169L331 132" strokeWidth="8" stroke={ivory}/>
    {[0, 70].map(dx => <g key={dx} transform={`translate(${dx} ${-dx * .27})`}>
      <path d="M190 143C270 125 321 299 252 329L275 324C343 293 289 120 214 137Z" fill={gold}/>
      <path d="M206 142Q239 141 255 171" stroke={ivory} strokeWidth="4" fill="none"/>
    </g>)}
    <path d="M220 263L390 217" stroke={ink} strokeWidth="15"/>
    <path d="M220 260L390 214" stroke={gold} strokeWidth="6"/>
    <ellipse cx="222" cy="157" rx="48" ry="15" fill={ink}/>
    <path d="M193 151L199 104 172 65 267 65 243 106 252 151Q224 163 193 151Z" fill={ink}/>
    <path d="M208 138L213 102 196 75" stroke={silver} strokeWidth="7" fill="none"/>
    <path d="M195 102Q219 110 249 102" stroke={gold} strokeWidth="7" fill="none"/>
    <path d="M165 55V72C175 90 264 88 274 72V55Z" fill={red}/>
    <ellipse cx="219.5" cy="55" rx="54.5" ry="14" fill={ivory}/>
    <ellipse cx="219.5" cy="55" rx="38" ry="7" fill={ink} stroke="none"/>
    {/* Brass frontplate */}
    <g transform="matrix(.92 .22 0 1 164 250)">
      <circle r="95" fill={shade}/>
      <circle cx="-6" r="90" fill={red}/>
      <circle cx="-6" r="74" fill={gold}/>
      <circle cx="-6" r="61" fill={ink}/>
      {Array.from({ length: 12 }, (_, n) =>
        <circle key={n} cx="-6" cy="-68" r="2.5" transform={`rotate(${30*n} -6 0)`} stroke="none" fill={ink}/>)}
      <circle cx="-12" r="46" fill={ivory}/>
      <circle cx="-12" r="35" fill={gold} strokeWidth="2.5"/>
      <path d="M-11 -30L-4 -10L17 -9L0 5L6 26L-12 14L-30 26L-24 5L-41 -9L-19 -10Z" fill={red} strokeWidth="3"/>
      <path d="M-78 -41Q-58 -79 -15 -82" stroke={ivory} strokeWidth="5" fill="none"/>
    </g>
    <Wheel x={514} y={302} r={67}/>
    <Wheel x={379} y={339} r={54}/>
    <Wheel x={263} y={372} r={47}/>
    <path d="M256 386L509 320Q528 315 532 329Q536 343 518 347L264 407Q241 411 246 395Q247 389 256 386Z" fill={silver}/>
    <path d="M271 394L502 335" stroke={ivory} strokeWidth="4"/>
    <g fill={gold}><circle cx="260" cy="397" r="8"/><circle cx="381" cy="367" r="9"/><circle cx="516" cy="334" r="10"/></g>
  </>
}

function TrainBatteries() {
  return <g transform="translate(459 397) rotate(-9)" strokeWidth="3">
    {[0, 1, 2, 3].map(index => (
      <g key={index} transform={`translate(${index * 38} 0)`}>
        <ellipse cx="13" cy="72" rx="20" ry="5" fill={ink} stroke="none" />
        <rect x="7" y="-7" width="14" height="9" rx="2" fill={silver} />
        <rect width="28" height="72" rx="5" fill={ink} />
        <rect width="28" height="23" rx="4" fill={gold} />
        <path d="M8 11h12M14 5v12" />
        <path d="M6 28v26" stroke="#388260" strokeWidth="4" />
        <text x="14" y="51" textAnchor="middle" fontWeight="900" fontSize="14" fill={ivory} stroke="none">AA</text>
        <path d="M5 63h18" stroke={gold} />
      </g>
    ))}
  </g>
}

function Camera({ dots }: { dots: string }) {
  return <>
    <path d="M25 385Q2 374 31 364L217 291 619 375Q650 380 608 397L441 466Z" fill={dots} stroke="none"/>
    <path d="M70 378L236 326 568 380 420 451Z" fill={ink} stroke="none"/>
    <g transform="matrix(1 .18 0 1 84 91)">
      {/* Case, grip and shutter */}
      <path d="M12 4L118 -56Q128 -62 149 -62H467Q502 -62 502 -26V191Q502 217 479 230L390 280Z" fill={ivory}/>
      <path d="M395 28L497 -34Q502 -27 502 -12V199Q502 219 478 232L387 284Z" fill={silver}/>
      <path d="M396 199L502 137V199Q502 219 478 232L387 284Z" fill={ink}/>
      <path d="M452 -6V216" strokeWidth="3"/>
      <path d="M400 208L497 151M402 257L493 204" stroke={silver} strokeWidth="4"/>
      <path d="M435 19L471 -1Q482 -8 482 6V118Q482 129 471 136L435 158Q424 164 424 152V40Q424 26 435 19Z" fill={dots} strokeWidth="3"/>
      <path d="M65 -22H483" strokeWidth="3"/>
      <path d="M203 -1L308 -61H359L255 2Z" stroke="none" fill={red}/>
      <path d="M205 1L310 -61H324L219 2Z" stroke="none" fill={gold}/>
      <ellipse cx="145" cy="-33" rx="46" ry="18" fill={ink}/>
      <path d="M113 -33V-51H177V-33C177 -18 113 -18 113 -33Z" fill={shade}/>
      <ellipse cx="145" cy="-51" rx="32" ry="11" fill={red}/>
      <rect width="404" height="288" rx="32" fill={ivory}/>
      <path d="M3 198H401V257Q401 285 373 285H35Q3 285 3 255Z" fill={ink}/>
      <path d="M6 194H400V209H6Z" fill={red} stroke="none"/>
      <path d="M6 203H400" stroke={gold} strokeWidth="4"/>
      <rect x="25" y="224" width="348" height="41" rx="10" fill={silver}/>
      <rect x="32" y="231" width="334" height="26" rx="6" fill={ink}/>
      <path d="M40 249H356" stroke={ivory} strokeWidth="4"/>
      <path d="M205 3V70H255V3" fill={red} stroke="none"/>
      <path d="M205 3V70H219V3" fill={gold} stroke="none"/>
      <path d="M226 3V70" stroke={ivory} strokeWidth="5"/>
      {/* Flash reflector and viewfinder */}
      <rect x="24" y="24" width="113" height="65" rx="9" fill={silver}/>
      <rect x="33" y="32" width="96" height="47" rx="5" fill={ivory} strokeWidth="3"/>
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${42 + i * 7} 37v36`} strokeWidth="2"/>)}
      <path d="M39 57H124" stroke={ivory} strokeWidth="11"/>
      <rect x="297" y="23" width="83" height="68" rx="12" fill={ink}/>
      <rect x="307" y="33" width="63" height="47" rx="8" fill={silver}/>
      <rect x="314" y="40" width="49" height="33" rx="5" fill={ink}/>
      <path d="M316 60L333 43H348L320 70H316Z" stroke="none" fill={ivory}/>
      <circle cx="168" cy="50" r="13" fill={ink}/>
      <circle cx="165" cy="47" r="4" fill={ivory} stroke="none"/>
      <circle cx="350" cy="143" r="29" fill={ink}/>
      <circle cx="342" cy="148" r="23" fill={red}/>
      <path d="M329 145Q330 137 340 135" stroke={ivory} strokeWidth="5"/>
      <path d="M33 125H72M33 138H72M33 151H72M33 164H72" strokeWidth="6"/>
      {/* Lens barrel projects toward the viewer */}
      <circle cx="218" cy="140" r="93" fill={ink}/>
      <circle cx="205" cy="147" r="92" fill={silver}/>
      <circle cx="192" cy="154" r="92" fill={ink}/>
      <circle cx="177" cy="161" r="93" fill={ivory}/>
      <g transform="translate(177 161)">
        {Array.from({ length: 48 }, (_, i) =>
          <path key={i} d={i % 3 ? 'M0 -88V-84' : 'M0 -89V-80'} transform={`rotate(${i * 7.5})`} strokeWidth={i % 3 ? 2 : 4}/>)}
        <circle r="74" fill={ink}/>
        <circle r="60" stroke={ivory} strokeWidth="3"/>
        <circle r="49" fill={silver}/>
        <circle r="40" fill={ink}/>
        <path d="M-26 -14Q-14 -34 10 -26" stroke={ivory} strokeWidth="9"/>
        <circle cx="14" cy="21" r="8" fill={ivory} stroke="none"/>
        <path d="M36 38Q24 51 6 52" stroke={gold} strokeWidth="7"/>
      </g>
    </g>
  </>
}

function Earbud({ grille }: { grille?: boolean }) {
  return <>
    <path d="M-13 175V205Q0 216 13 205V175" fill={silver}/>
    <path d="M-60 36C-98 -5 -70 -77 -8 -79C32 -80 70 -59 76 -20C82 19 58 39 33 48Q23 53 22 73V186Q2 198 -22 186V77C-22 53 -41 56 -60 36Z" fill={ivory}/>
    <path d="M-68 -21C-69 40 -12 22 -12 75V184L-19 183V78C-19 46 -45 53 -61 29Q-76 10 -68 -21Z" fill={silver} stroke="none"/>
    <path d="M-5 75V180M-60 -16Q-46 -59 -6 -60" stroke="white" strokeWidth="9"/>
    <path d="M-21 171Q-1 182 22 171" strokeWidth="3"/>
    <path d="M-22 129Q0 141 22 129V147Q0 157 -22 147Z" fill={red} strokeWidth="3"/>
    {grille ? <>
      <ellipse cx="22" cy="-15" rx="36" ry="49" fill={silver} strokeWidth="3" transform="rotate(-36 22 -15)"/>
      <ellipse cx="22" cy="-15" rx="27" ry="39" fill={ink} transform="rotate(-36 22 -15)"/>
      <g transform="translate(22 -15) rotate(-36)" stroke={silver} strokeWidth="2.5">
        {[-2,-1,0,1,2].flatMap(i => [-2,-1,0,1,2].map(j =>
          <path key={`${i}/${j}`} d={`M${i*7} ${j*11}l0 1`}/>))}
      </g>
      <path d="M-42 3Q-33 17 -20 18" strokeWidth="9"/>
    </> : <>
      <path d="M0 -78C43 -55 73 -1 38 45" stroke={silver} strokeWidth="4"/>
      <path d="M-32 -22Q-5 -40 23 -30" strokeWidth="15"/>
      <path d="M-28 -23Q-8 -36 11 -32" stroke={silver} strokeWidth="2.5"/>
      <path d="M0 39V66" strokeWidth="8"/>
      <path d="M-45 9Q-27 21 -4 18" stroke={silver} strokeWidth="3"/>
    </>}
  </>
}

function Earphones({ dots }: { dots: string }) {
  const wires = 'M139 272C57 377 255 306 303 360M523 279C583 353 391 312 322 360M312 364C306 444 61 486 59 401C57 321 224 361 327 399Q378 418 436 416'
  return <>
    <g transform="translate(17 13)" fill={dots} stroke="none">
      <path d={wires} stroke={dots} strokeWidth="16" fill="none"/>
      <path transform="translate(-13 4)" d="M169 90C169 -8 314 -6 323 81Q328 169 229 153L163 281 134 258 193 144Q169 119 169 90Z"/>
      <path transform="translate(22)" d="M317 111C320 31 394 0 454 55S473 172 450 175L519 271 488 296 412 182Q309 178 317 111Z"/>
      <path transform="rotate(-9 420 418)" d="M431 396H516V408H601V428H516V440H431Z"/>
    </g>
    <path d={wires} strokeWidth="18"/>
    <path d={wires} strokeWidth="9" stroke={ivory}/>
    <g transform="translate(233 94) rotate(28)">
      <Earbud grille/>
    </g>
    <g transform="translate(419 105) rotate(-31) scale(-1 1)">
      <Earbud/>
    </g>
    {/* Cord keeper and 3.5 mm plug */}
    <g transform="translate(314 357) rotate(9)">
      <rect x="-35" y="-15" width="70" height="29" rx="10" fill={shade}/>
      <rect x="-29" y="-22" width="58" height="43" rx="8" fill={red}/>
      <path d="M-15 -16V15M-5 -16V15" stroke={ivory} strokeWidth="5"/>
    </g>
    <g transform="translate(420 418) rotate(-9)">
      <path d="M66 -10H158L164 -7L171 -10 186 -4V4L171 10 164 7 158 10H66Z" fill={gold}/>
      <path d="M106 -9V9M132 -9V9M155 -9V9"/>
      <path d="M113 -4H123M137 -4H148M170 -4L177 -2" strokeWidth="3" stroke={ivory}/>
      <rect x="-8" y="-13" width="42" height="26" rx="5" fill={silver}/>
      <rect x="16" y="-22" width="77" height="44" rx="6" fill={ivory}/>
      <path d="M20 9H87V18H20Z" fill={silver} stroke="none"/>
      <path d="M65 -22V22H79V-22Z" fill={red} strokeWidth="3"/>
    </g>
  </>
}

export function Art({ id, packed = false }: { id: GiftId; packed?: boolean }) {
  const uid = useId()
  const dots = `url(#${uid})`
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" aria-hidden="true"
    style={{ display: 'block', width: '100%', height: 'auto' }}
    stroke={ink} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" fill="none">
    <defs>
      <pattern id={uid} patternUnits="userSpaceOnUse" width="8" height="8" fill={ink} stroke="none">
        <circle cx="2" cy="2" r="1.55"/>
        <circle cx="6" cy="6" r="1.55"/>
      </pattern>
    </defs>
    <g stroke="none" fill={gold}>
      <path d="M598 23Q600 46 618 50Q600 52 598 75Q596 52 578 50Q596 46 598 23Z" />
      <path d="M48 176Q50 193 63 195Q50 198 48 214Q46 198 33 195Q46 193 48 176Z" />
      <path d="M551 354Q553 369 562 371Q553 373 551 388Q549 373 540 371Q549 369 551 354Z" />
      <circle cx="572" cy="26" r="4" fill={red}/>
      <circle cx="71" cy="174" r="5" fill={red}/>
    </g>
    {id === 'train' && <Locomotive dots={dots}/>}
    {id === 'train' && packed && <TrainBatteries/>}
    {id === 'camera' && <Camera dots={dots}/>}
    {id === 'earpods' && <Earphones dots={dots}/>}
  </svg>
}
