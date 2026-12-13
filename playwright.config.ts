import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5189'
export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  use: { baseURL, channel: process.env.CHROME_CHANNEL, viewport: {width:1280,height:800} },
  webServer: {
    command: 'npm start',
    env: { PORT:'5189',
      AGENTMAIL_API_KEY:'', AGENTMAIL_INBOX:'',
      GROK_BOT_STARRY_URL:'', GROK_BOT_STARRY_KEY:'',
      GROK_BOT_BATTERIES_URL:'', GROK_BOT_BATTERIES_KEY:'', BNI_BOT_LAUNCHER:'',
      GROK_BOT_HOLLY_URL:'', GROK_BOT_HOLLY_KEY:'', GROK_BOT_SCOUT_URL:'', GROK_BOT_SCOUT_KEY:'' },
    url: baseURL + "/api/routines/batteries",
    reuseExistingServer: false,
  },
})
