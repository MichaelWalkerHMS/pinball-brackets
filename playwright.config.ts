import { defineConfig, devices } from '@playwright/test'
import * as dotenv from 'dotenv'
import path from 'path'

// Load .env.test here so the dev server started below inherits it (it wins over
// .env.local) and the app uses the same database that global setup checks
dotenv.config({ path: path.resolve(process.cwd(), '.env.test') })

// Full browser matrix for local testing
const allBrowsers = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  { name: 'Mobile Chrome', use: { ...devices['Pixel 5'] } },
  { name: 'Mobile Safari', use: { ...devices['iPhone 13'] } },
]

// Chromium only for CI (faster)
const ciBrowsers = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
]

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Each worker gets its own test user account to avoid session conflicts
  // Requires E2E_TEST_EMAIL_0, E2E_TEST_EMAIL_1, etc. in .env.test
  workers: process.env.CI ? 1 : 4,
  // In CI, 'list' prints each result as it happens, so a run that times out still shows what failed
  reporter: process.env.CI ? [['list'], ['github']] : 'html',

  globalSetup: './e2e/global-setup.ts',

  use: {
    baseURL: 'http://localhost:3000',
    // Off in CI: the repo is public, and these record passwords and account emails
    trace: process.env.CI ? 'off' : 'on-first-retry',
    screenshot: process.env.CI ? 'off' : 'only-on-failure',
  },

  projects: process.env.CI ? ciBrowsers : allBrowsers,

  webServer: {
    // Use --webpack locally to bypass Turbopack Windows "nul" reserved name bug
    // CI (Linux) can use Turbopack without issues
    command: process.env.CI ? 'npx next dev' : 'npx next dev --webpack',
    url: 'http://localhost:3000',
    // A server that's already running could be using another database
    reuseExistingServer: false,
    timeout: 120000,
  },
})
