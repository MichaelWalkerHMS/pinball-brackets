import { afterEach, beforeAll, beforeEach, vi } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { addTournament, type TestTournament } from '@/scripts/local-db-seed'

// The only things replaced are Next.js's request plumbing: who is signed in, which
// normally comes from cookies, and cache clearing. Everything else is the real code.
const session = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => session.client }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

export type Role = 'visitor' | 'ann' | 'bob' | 'admin'
const EMAILS = { ann: 'player0@example.com', bob: 'player1@example.com', admin: 'admin@example.com' }

const connect = (key: string) =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

/** Skips every access rule. Only for setting up and checking, never for what is being tested. */
export const service = connect(process.env.SUPABASE_SERVICE_KEY!)
export const db = {} as Record<Role, SupabaseClient>
export const userId = {} as Record<'ann' | 'bob' | 'admin', string>

/** Run the server code that follows as this person. */
export function signInAs(role: Role) {
  session.client = db[role]
}

beforeAll(async () => {
  db.visitor = connect(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!)
  for (const [role, email] of Object.entries(EMAILS) as [keyof typeof EMAILS, string][]) {
    db[role] = connect(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!)
    const { data, error } = await db[role].auth.signInWithPassword({
      email,
      password: process.env.TEST_PASSWORD!,
    })
    if (error) throw error
    userId[role] = data.user.id
  }
})

/** Give every test in the file its own tournament, deleted afterwards with everything in it. */
export function setUpTournament(options: Partial<TestTournament> = {}) {
  const tournament = { id: '' }
  beforeEach(async () => {
    tournament.id = await addTournament(service, {
      name: 'Database test', state: 'Utah', year: 2027, playerCount: 24, ...options,
    })
  })
  afterEach(async () => {
    await service.from('tournaments').delete().eq('id', tournament.id)
  })
  return tournament
}
