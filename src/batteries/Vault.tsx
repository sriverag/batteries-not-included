import { useState } from 'react'
import { Check, ChevronDown, KeyRound } from 'lucide-react'
import * as Sentry from '@sentry/react'
import { trace } from '../monitoring'

export function Vault({ publicDemo }: { publicDemo: boolean }) {
  const [team, setTeam] = useState<boolean>()
  const [mail, setMail] = useState(false)
  const [starry, setStarry] = useState(false)
  const [connected, setConnected] = useState<boolean>()
  function checkSetup() {
    setConnected(undefined)
    void Sentry.startSpan({ op: 'ui.click', name: 'Show 1Password integration' }, () =>
      trace('GET /api/routines/team', async () => {
        const response = await fetch('/api/routines/team?check=receiver', { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(7500) })
        const config = response.ok && await response.json()
        setTeam(config.available === true && config.launcher === '1password')
        setMail(config.agentMail === true)
        setStarry(config.starry === true)
        setConnected(config.connected === true)
      }).catch(() => { setTeam(false); setMail(false); setStarry(false); setConnected(false) }))
  }
  return <details className="vault" onToggle={event => { if (!publicDemo && event.currentTarget.open) checkSetup() }}
    onKeyDown={event => { if (event.key === 'Escape') {
      event.currentTarget.open = false
      event.currentTarget.querySelector('summary')?.focus()
    } }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false }}>
    <summary aria-label="1Password Developer Tools"><KeyRound size={18}/>1Password<ChevronDown size={14}/></summary>
    <aside>
      <strong>1Password Developer Tools</strong>
      {publicDemo ? <>
        <p>This public demo runs without keys. On the private host, 1Password loads credentials for the Grok Bots and Holly’s optional AgentMail inbox.</p>
        <a href="https://github.com/sriverag/batteries-not-included#connect-live-grok-bots-with-1password-developer-tools" rel="noreferrer" target="_blank">Set up the live Bots</a>
      </> : <>
      <p>The 1Password CLI loads each Bot’s webhook URL and key from a single Environment when the server starts.</p>
      <div aria-live="polite">
        <p>{connected == null ? 'Checking reply tunnel…' : connected ? 'Reply tunnel verified' : 'Couldn’t verify the reply tunnel.'}</p>
        {team == null ? 'Checking configuration…' : (team ? ['Holly','Scout','Gizmo'] : ['Gizmo']).map(name =>
          <div key={name}><Check size={16}/><b>{name}</b> Credentials loaded</div>)}
        {starry && <div><Check size={16}/><b>Starry</b> Credentials loaded</div>}
        {team && mail && <div><Check size={16}/><b>AgentMail</b> Credentials loaded</div>}
      </div>
      <small>Only the local server uses the keys. No values are sent to this page.</small>
      </>}
    </aside>
  </details>
}
