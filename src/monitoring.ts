// No remote telemetry unless the builder explicitly opts in. Don't send client
// URLs, DOM breadcrumbs, product descriptions or receipts to the monitoring project.
import * as Sentry from '@sentry/react'

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    enableLogs: true,
    defaultIntegrations: false,
    tracesSampleRate: 0.1,
    sendDefaultPii: false,
    beforeSend(event) {
      delete event.request
      delete event.breadcrumbs
      return event
    },
    beforeSendTransaction(event) {
      delete event.request
      delete event.breadcrumbs
      return event
    },
  })
}

export async function trace<T>(name: string, operation: () => Promise<T>) {
  return Sentry.startSpan({op:'http.client',name}, async () => {
    try {
      return await operation()
    } catch (error) {
      if (!(error instanceof Error && 'status' in error && typeof error.status === 'number'
          && error.status >= 400 && error.status < 500)) Sentry.captureException(error)
      throw error
    }
  })
}
