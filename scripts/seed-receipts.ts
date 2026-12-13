import * as Sentry from '@sentry/react'
import { createMailbox, dailyDelivered, mailConfig, seedCoffee, seedDaily, seedReceipts } from '../server/agentMail.ts'
import { coffeeOrder } from '../shared/affinity.ts'

const config = mailConfig()
if (!config) {
  process.stderr.write('Configure AGENTMAIL_API_KEY and the demo AGENTMAIL_INBOX before seeding.\n')
  process.exit(1)
}
try {
  const args = process.argv.slice(2)
  if (args.length > 1 || args.some(arg => !['--helmet', '--daily', '--coffee'].includes(arg))) {
    process.stderr.write('Use mail:seed with no option, --daily, --coffee or --helmet.\n')
    process.exit(1)
  }
  const includeHelmet = args.includes('--helmet')
  const daily = args.includes('--daily')
  const coffee = args.includes('--coffee')
  const sent = coffee ? await seedCoffee(config) : daily ? await seedDaily(config) : await seedReceipts(config, includeHelmet)
  process.stdout.write('Demo messages accepted for delivery: ' + sent + '.\n')
  for (let attempt = 0; attempt < 7; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 5000))
    const delivered = daily ? await dailyDelivered(config) : await createMailbox(config).refresh().then(({ items, coffeeItems }) =>
      coffee ? coffeeItems?.includes(coffeeOrder.item) :
        items.includes('Bicycle') && items.includes('Bike light') && (!includeHelmet || items.includes('Bicycle helmet')))
    if (delivered) {
      process.stdout.write('Verified the requested demo messages in AgentMail.\n')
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
