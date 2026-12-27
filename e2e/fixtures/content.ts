import { createClient } from '@supabase/supabase-js'

// Matches the marker from any run, so one run also cleans up after another that crashed
const TEST_MARKER = /\n\n<!-- E2E Test: \d+ -->/g

export function createTestMarker(): string {
  return `\n\n<!-- E2E Test: ${Date.now()} -->`
}

/**
 * Returns null if .env.test has no service key. Tests that save content must skip
 * in that case, because they couldn't clean up after themselves.
 */
export function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_KEY
  return url && key ? createClient(url, key) : null
}

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>

/**
 * Strip test markers from a page's current content, and return the clean content.
 * This edits what is there now instead of restoring an earlier copy, so overlapping
 * runs can't put each other's test text back.
 */
export async function removeTestMarkers(supabase: ServiceClient, slug: string): Promise<string> {
  const { data, error } = await supabase
    .from('site_content')
    .select('content')
    .eq('page_slug', slug)
    .single()
  if (error) throw new Error(`Could not read "${slug}" content: ${error.message}`)

  const content: string = data.content
  const cleaned = content.replace(TEST_MARKER, '')
  if (cleaned !== content) {
    const { error: updateError } = await supabase
      .from('site_content')
      .update({ content: cleaned })
      .eq('page_slug', slug)
    if (updateError) throw new Error(`Could not clean up "${slug}" content: ${updateError.message}`)
  }
  return cleaned
}

const TEST_QUESTION_PREFIX = 'E2E Test Question'

export function createTestQuestion(): string {
  return `${TEST_QUESTION_PREFIX} ${Date.now()}`
}

/** Delete test questions a crashed run left behind, but not ones an overlapping run is using. */
export async function deleteOldTestFAQs(supabase: ServiceClient): Promise<void> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const { error } = await supabase
    .from('faq_items')
    .delete()
    .like('question', `${TEST_QUESTION_PREFIX}%`)
    .lt('created_at', oneHourAgo)
  if (error) throw new Error(`Could not clean up old FAQ items: ${error.message}`)
}

export async function deleteFAQByQuestion(supabase: ServiceClient, question: string): Promise<void> {
  const { error } = await supabase.from('faq_items').delete().eq('question', question)
  if (error) throw new Error(`Could not clean up FAQ item: ${error.message}`)
}
