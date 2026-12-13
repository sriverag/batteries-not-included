import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'

if (!existsSync('dist/batteries/index.html')) {
  process.stderr.write('Run npm run build first.\n')
  process.exit(1)
}

const variables = ['BATTERIES', 'HOLLY', 'SCOUT', 'STARRY'].flatMap(role =>
  ['GROK_BOT_' + role + '_URL', 'GROK_BOT_' + role + '_KEY'])
variables.push('AGENTMAIL_API_KEY', 'STRIPE_SECRET_KEY')

if (process.argv[2] === '--injected') {
  // Keep unrelated project secrets out of the running application.
  const keep = new Set([...variables, 'AGENTMAIL_INBOX', 'HOME', 'PATH', 'PORT', 'TMPDIR', 'LANG', 'SystemRoot', 'NODE_EXTRA_CA_CERTS'])
  for (const name of Object.keys(process.env)) if (!keep.has(name)) delete process.env[name]
  if (!variables.slice(0, 2).every(name => process.env[name]?.trim())) {
    process.stderr.write('Add the Gizmo webhook URL and key in 1Password.\n')
    process.exit(1)
  }
  process.env.BNI_BOT_LAUNCHER = '1password'
  await import('tsx/esm')
  await import('../server/index.ts')
} else {
  let id = process.argv[2]
  if (!id && process.stdin.isTTY) {
    const input = createInterface({ input: process.stdin, output: process.stdout })
    id = (await input.question('1Password environment ID (never enter a key) > ')).trim()
    input.close()
  }
  if (!id || !/^[a-z0-9]{26}$/i.test(id)) {
    process.stderr.write('Use npm run bot -- <1Password environment ID>\n')
    process.exit(1)
  }
  const env = { ...process.env }
  for (const name of variables) delete env[name]
  const run = spawnSync('op', ['run', '--environment', id, '--', process.execPath, 'scripts/bot.mjs', '--injected'],
    { stdio: 'inherit', env })
  if (run.error) process.stderr.write('Could not start the 1Password CLI. Check that op is installed.\n')
  process.exitCode = run.status ?? 1
}
