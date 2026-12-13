import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import * as Sentry from '@sentry/react'
import type { createReplies } from './replies.ts'

// Retry only initial registration. A live Bot request must never be replayed
// or moved to a different return URL after dispatch.
export async function openReceiver(replies: ReturnType<typeof createReplies>) {
  for (let attempt = 1; ; attempt++) {
    try {
      await registerReceiver(replies)
      return
    } catch (error) {
      if (attempt >= 3) throw error
      process.stderr.write('Reply receiver not ready. Retrying Cloudflare registration without sending a Bot request.\n')
      await delay(10_000 * attempt)
    }
  }
}

// Only this small POST-only receiver is reachable through the temporary URL.
// Never tunnel the shopping server, pass its secrets to cloudflared, or print
// the tunnel URL or callback tokens in a demo recording.
async function registerReceiver(replies: ReturnType<typeof createReplies>) {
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
  let stage = 'requesting a temporary hostname'
  const interrupt = () => process.exit(130)
  const terminate = () => process.exit(143)
  const close = () => {
    closed = true
    process.off('exit', close)
    process.off('SIGINT', interrupt)
    process.off('SIGTERM', terminate)
    replies.setOrigin(undefined)
    receiver.close()
    if (child.exitCode === null && !child.killed) child.kill('SIGTERM')
  }
  process.once('exit', close)
  process.on('SIGINT', interrupt)
  process.on('SIGTERM', terminate)
  await new Promise<void>((resolve, reject) => {
    const failure = () => {
      if (closed) return
      clearTimeout(timer)
      close()
      Sentry.captureException(new Error('Private reply tunnel is unavailable'))
      if (ready) process.stderr.write('Reply tunnel closed. Restart the Bot server to reconnect.\n')
      else {
        process.stderr.write('Cloudflare failed while ' + stage + '.\n')
        reject(new Error('Cannot start the reply receiver. Check cloudflared and your connection.'))
      }
    }
    const timer = setTimeout(failure, 120_000)
    async function verify(candidate: string) {
      checking = true
      stage = 'checking the reply path'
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
    child.once('error', () => { stage = 'starting cloudflared'; failure() })
    child.once('exit', failure)
    lines.on('line', line => {
      if (closed) return
      if (!url) url = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)?.[0]
      if (!checking && url) stage = 'connecting to the Cloudflare network'
      if (/\b429\b|too many requests/i.test(line)) stage = 'waiting for the Cloudflare rate limit'
      if (!checking && url && line.includes('Registered tunnel connection')) void verify(url)
    })
  })
}
