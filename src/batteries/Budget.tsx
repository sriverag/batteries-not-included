export function Budget({ amount, set }: { amount: string; set: (value: string) => void }) {
  return <label className="budget">
    <span>Budget</span>
    <span className="amount"><span aria-hidden="true">$</span>
      <input type="number" min="1" max="9999" step="1" inputMode="numeric"
        required aria-label="Budget" value={amount} onChange={e => set(e.currentTarget.value)} />
    </span>
  </label>
}
