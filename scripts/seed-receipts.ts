import * as Sentry from '@sentry/react'
import { createMailbox, mailConfig, seedReceipts } from '../server/agentMail.ts'

const config = mailConfig()
if (!config) {
  process.stderr.write('Configure AGENTMAIL_API_KEY and the demo AGENTMAIL_INBOX before seeding.\n')
  process.exit(1)
}
try {
  const includeHelmet = process.argv.includes('--helmet')
  const sent = await seedReceipts(config, includeHelmet)
  process.stdout.write('Mock receipts accepted for delivery: ' + sent + '.\n')
  for (let attempt = 0; attempt < 7; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 5000))
    const { items } = await createMailbox(config).refresh()
    if (items.includes('Bicycle') && items.includes('Bike light') && (!includeHelmet || items.includes('Bicycle helmet'))) {
      process.stdout.write('Verified the requested mock receipts in AgentMail.\n')
      process.exit(0)
    }
  }
  process.stderr.write('Receipt verification pending. Check the mailbox before sending again.\n')
  process.exitCode = 1
} catch (error) {
  const reason = error instanceof Error && /^AgentMail returned HTTP \d{3}$/.test(error.message)
    ? error.message : 'Could not verify AgentMail delivery'
  Sentry.captureException(new Error(reason))
  process.stderr.write(reason + '. Check the inbox before retrying.\n')
  process.exitCode = 1
}
