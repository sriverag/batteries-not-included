import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { createReplies } from './replies.ts'
import { openReceiver } from './tunnel.ts'
import { createRoutines } from './routines.ts'

const port = Number(process.env.PORT || 5182)
const app = express()
const server = createServer(app)
app.disable('x-powered-by')
const replies = createReplies()
app.use('/api/routines', createRoutines(undefined, replies))
app.get('/', (_req, res) => res.redirect('/batteries/'))
if (process.argv.includes('--dev')) {
  const { createServer: createViteServer } = await import('vite')
  const vite = await createViteServer({ server: { middlewareMode: true, hmr: { server } }, appType: 'mpa' })
  app.use(vite.middlewares)
} else {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url))
  if (!existsSync(dist + 'batteries/index.html')) {
    process.stderr.write('Run npm run build first.\n')
    process.exit(1)
  }
  app.use(express.static(dist))
}

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EADDRINUSE') throw error
  process.stderr.write('Port ' + port + ' is already in use. Set PORT to a free local port.\n')
  process.exit(1)
})
server.listen(port, '127.0.0.1', async () => {
  if (process.env.BNI_BOT_LAUNCHER === '1password' || process.argv.includes('--callbacks')) {
    try {
      await openReceiver(replies)
      process.stdout.write('Private Bot answers enabled via temporary Cloudflare receiver.\n')
    } catch {
      process.stderr.write('Could not start the reply tunnel. Check cloudflared and your connection. Live requests disabled.\n')
    }
  }
  process.stdout.write('Batteries Not Included · http://127.0.0.1:' + port + '/batteries/\n')
})
