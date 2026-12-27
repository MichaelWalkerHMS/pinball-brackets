import { defineConfig, devices } from '@playwright/test'
import dotenv from 'dotenv'

// The private database from `npm run db:start`. These values win over .env.local, so
// the app under test can't use a hosted database.
const { error } = dotenv.config({ path: 'local-db/.env', quiet: true, override: true })
if (error || !process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith('http://127.0.0.1:')) {
  throw new Error('No private database found. Start it with: npm run db:start')
}

const PORT = 3100

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // A test that only passes on a retry is broken, so failures show up straight away
  retries: 0,
  // One login per worker: see TEST_ACCOUNTS in src/scripts/local-db-seed.ts
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [['list'], ['github']] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: process.env.CI ? 'off' : 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Cloud sessions come with their own Chromium. Unset, Playwright uses the one it installed.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    // A server that's already running could be using another database
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
