import { defineConfig } from 'vitest/config'
import dotenv from 'dotenv'
import path from 'path'

// Runs the real server code against the private database from `npm run db:start`
const { parsed: env, error } = dotenv.config({ path: 'local-db/.env', quiet: true, override: true })
if (error || !env?.NEXT_PUBLIC_SUPABASE_URL?.startsWith('http://127.0.0.1:')) {
  throw new Error('No private database found. Start it with: npm run db:start')
}

export default defineConfig({
  test: {
    environment: 'node',
    include: ['__tests__/db/**/*.test.ts'],
    env,
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
})
