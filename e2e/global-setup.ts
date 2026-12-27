import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getCurrentSeason, getSeason } from '../src/lib/season'

// The only database these tests may touch. Setup deletes every tournament result.
const DEV_SUPABASE_HOST = 'nsmositomvtlhxkghchr.supabase.co'

/**
 * Throw unless the URL is set and points at the dev database.
 * The URL itself is left out of the error because CI logs are public.
 */
function assertDevDatabase(supabaseUrl: string | undefined): asserts supabaseUrl is string {
  if (!supabaseUrl || !URL.canParse(supabaseUrl) || new URL(supabaseUrl).host !== DEV_SUPABASE_HOST) {
    throw new Error(
      'Refusing to run E2E tests: NEXT_PUBLIC_SUPABASE_URL is not the dev database ' +
      `(expected https://${DEV_SUPABASE_HOST}).`
    )
  }
}

/**
 * Throw unless there is a Michigan tournament this season. Most tests pick one on the
 * home page, and without it each of them waits for its full timeout.
 */
async function assertMichiganTournament(supabase: SupabaseClient): Promise<void> {
  const { data, error } = await supabase
    .from('tournaments')
    .select('start_date')
    .eq('state', 'Michigan')

  if (error) {
    throw new Error(`Could not read tournaments: ${error.message}`)
  }

  const season = getCurrentSeason()
  if (!data.some((tournament) => getSeason(tournament.start_date) === season)) {
    throw new Error(
      `The dev database has no ${season} Michigan tournament. Run "npm run seed" with .env.local pointing at dev.`
    )
  }
}

/**
 * Collect all test user IDs from environment variables.
 * Looks for E2E_TEST_USER_ID_0, E2E_TEST_USER_ID_1, etc.
 */
function getTestUserIds(): string[] {
  const userIds: string[] = []
  for (let i = 0; i < 10; i++) {
    const userId = process.env[`E2E_TEST_USER_ID_${i}`]
    if (userId) {
      userIds.push(userId)
    }
  }
  return userIds
}

export default async function globalSetup() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY
  const testUserIds = getTestUserIds()

  assertDevDatabase(supabaseUrl)

  if (!supabaseServiceKey || testUserIds.length === 0) {
    if (process.env.CI) {
      throw new Error(
        'Missing E2E secrets: need SUPABASE_SERVICE_KEY and E2E_TEST_USER_ID'
      )
    }
    console.warn(
      'Skipping test user cleanup - missing environment variables.\n' +
      'For full E2E tests, ensure .env.test contains:\n' +
      '- SUPABASE_SERVICE_KEY\n' +
      '- E2E_TEST_USER_ID_0 (and _1, _2, etc. for parallel workers)'
    )
    return
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey)

  // Check before deleting anything
  await assertMichiganTournament(supabase)

  // Clean slate before tests run - delete all test users' brackets
  // (picks cascade delete with brackets)
  console.log(`Cleaning up data for ${testUserIds.length} test user(s)...`)

  // Delete brackets for all test users
  for (const userId of testUserIds) {
    const { error: bracketsError } = await supabase
      .from('brackets')
      .delete()
      .eq('user_id', userId)

    if (bracketsError) {
      throw new Error(`Could not delete the test user's brackets: ${bracketsError.message}`)
    }
  }

  console.log('Test user data cleanup complete')

  // Clear ALL results to ensure bracket creation works for any tournament
  // (has_results is computed from results count, so clearing results unlocks tournaments)
  // This is safe because this is the dev database used only for testing
  console.log('Clearing all tournament results...')

  const { error: clearError } = await supabase
    .from('results')
    .delete()
    .neq('tournament_id', '00000000-0000-0000-0000-000000000000') // Delete all (no-op condition)

  if (clearError) {
    throw new Error(`Could not clear tournament results: ${clearError.message}`)
  }

  // Reset the cached scores too, or brackets keep points from the deleted results.
  // With no results, these are the values recalculateScores() would save.
  const { error: scoresError } = await supabase
    .from('brackets')
    .update({ score: 0, correct_champion: null, game_score_diff: null, total_correct: 0 })
    .or('score.neq.0,total_correct.neq.0,correct_champion.not.is.null,game_score_diff.not.is.null')

  if (scoresError) {
    throw new Error(`Could not reset cached bracket scores: ${scoresError.message}`)
  }

  const { error: picksError } = await supabase
    .from('picks')
    .update({ is_correct: null })
    .not('is_correct', 'is', null)

  if (picksError) {
    throw new Error(`Could not reset cached pick results: ${picksError.message}`)
  }

  console.log('Tournament results cleared successfully')
}
