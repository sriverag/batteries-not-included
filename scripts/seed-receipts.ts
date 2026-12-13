import * as Sentry from '@sentry/react'
import { createMailbox, dailyDelivered, mailConfig, seedCoffee, seedDaily, seedItem, seedReceipts } from '../server/agentMail.ts'
import { coffeeOrder } from '../shared/affinity.ts'

const config = mailConfig()
if (!config) {
  process.stderr.write('Configure AGENTMAIL_API_KEY and the demo AGENTMAIL_INBOX before seeding.\n')
  process.exit(1)
}
try {
  const [option, value, ...extra] = process.argv.slice(2)
  const item = value?.trim().replace(/ +/g, ' ')
  if (extra.length || (option === '--item' ? !item :
    value !== undefined || ![undefined, '--helmet', '--daily', '--coffee'].includes(option))) {
    process.stderr.write('Use mail:seed with no option, --daily, --coffee, --helmet or --item "Espresso grinder".\n')
    process.exit(1)
  }
  const includeHelmet = option === '--helmet'
  const daily = option === '--daily'
  const coffee = option === '--coffee'
  const sent = item ? await seedItem(config, item) : coffee ? await seedCoffee(config) :
    daily ? await seedDaily(config) : await seedReceipts(config, includeHelmet)
  process.stdout.write('Demo messages accepted for delivery: ' + sent + '.\n')
  for (let attempt = 0; attempt < 7; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 5000))
    const delivered = daily ? await dailyDelivered(config) : await createMailbox(config).refresh().then(snapshot => {
      if (item) return snapshot.researchItems?.some(name => name.toLowerCase() === item.toLowerCase())
      if (coffee) return snapshot.coffeeItems?.includes(coffeeOrder.item)
      const { items } = snapshot
      return items.includes('Bicycle') && items.includes('Bike light') && (!includeHelmet || items.includes('Bicycle helmet'))
    })
    if (delivered) {
      process.stdout.write('Verified the requested demo messages in AgentMail.\n')
      process.exit(0)
    }
  }
  process.stderr.write('Receipt verification pending. Check the mailbox before sending again.\n')
  process.exitCode = 1
} catch (error) {
  if (error instanceof Error && error.message === 'Invalid product name') {
    process.stderr.write('Provide only the product name, 2 to 90 characters, with no personal information.\n')
    process.exit(1)
  }
  const reason = error instanceof Error && /^AgentMail returned HTTP \d{3}$/.test(error.message)
    ? error.message : 'Could not verify AgentMail delivery'
  Sentry.captureException(new Error(reason))
  process.stderr.write(reason + '. Check the inbox before retrying.\n')
  process.exitCode = 1
}
