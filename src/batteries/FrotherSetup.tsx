import { products } from '../../shared/products'
import './frother.css'

export const frotherManual = 'https://www.ikea.com/us/en/manuals/produkt-milk-frother-black__AA-2347759-1-100.pdf'

export function FrotherSetup() {
  return <section className="frother-setup" aria-label="PRODUKT battery setup">
    <div>
      <div className="eyebrow">PRODUKT · 303.011.67</div>
      <h2>Before the first latte</h2>
      <p>IKEA sells the two AA batteries separately. Its leaflet covers safety and recycling. These are general installation tips.</p>
    </div>
    <div>
      <ol>
        <li>Switch off the frother and open the battery compartment. Stop if the cover resists.</li>
        <li>Insert two matching AA batteries. Match each + and − end to the markings inside the compartment.</li>
        <li>Close the cover gently. If it won’t fit, check the markings again. Never force it.</li>
      </ol>
      <div className="frother-sources">
        <a target="_blank" rel="noreferrer" href={products.produkt.url}>IKEA product details</a>
        <a target="_blank" rel="noreferrer" href={frotherManual}>IKEA safety leaflet (PDF)</a>
        <a target="_blank" rel="noreferrer" href="https://oem.energizer.com/english/dos-donts/">Battery care tips</a>
      </div>
    </div>
  </section>
}
