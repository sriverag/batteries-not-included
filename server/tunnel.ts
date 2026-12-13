import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import * as Sentry from '@sentry/react'
import type { createReplies } from './replies.ts'

// Only this small POST-only receiver is reachable through the temporary URL.
// Never tunnel the shopping server, pass its secrets to cloudflared, or print
// the tunnel URL or callback tokens in a demo recording.
export async function openReceiver(replies: ReturnType<typeof createReplies>) {
  const receiver = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, replies.app)
  receiver.listen(0, '127.0.0.1')
  await once(receiver, 'listening')
  const address = receiver.address()
  if (!address || typeof address === 'string') throw new Error('No local reply port.')
  // Use the TCP transport on networks where QUIC registration is unreliable.
  const child = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', 'http://127.0.0.1:' + address.port], {
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TMPDIR: process.env.TMPDIR },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const lines = createInterface({ input: child.stderr })
  let url: string | undefined
  let ready = false
  let closed = false
  let checking = false
  const close = () => {
    closed = true
    replies.setOrigin(undefined)
    receiver.close()
    if (child.exitCode === null && !child.killed) child.kill('SIGTERM')
  }
  process.once('exit', close)
  process.on('SIGINT', () => process.exit(130))
  process.on('SIGTERM', () => process.exit(143))
  await new Promise<void>((resolve, reject) => {
    const failure = () => {
      if (closed) return
      clearTimeout(timer)
      close()
      Sentry.captureException(new Error('Private reply tunnel is unavailable'))
      if (ready) process.stderr.write('Reply tunnel closed. Restart the Bot server to reconnect.\n')
      else reject(new Error('Cannot start the reply receiver. Check cloudflared and your connection.'))
    }
    const timer = setTimeout(failure, 120_000)
    async function verify(candidate: string) {
      checking = true
      // Registration can precede DNS publication. An immediate lookup may
      // cache a negative answer until after the original 45-second deadline.
      await delay(8_000)
      while (!closed) {
        if (await replies.verifyTunnel(candidate)) {
          if (closed) return
          replies.setOrigin(candidate)
          clearTimeout(timer)
          ready = true
          resolve()
          return
        }
        if (!closed) await delay(1500)
      }
    }
    child.once('error', failure)
    child.once('exit', failure)
    lines.on('line', line => {
      if (!url) url = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)?.[0]
      if (!checking && url && line.includes('Registered tunnel connection')) void verify(url)
    })
  })
}
