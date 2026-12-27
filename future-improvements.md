# Future Improvements

Deferred code review findings worth coming back to. Only log **MEDIUM or higher** findings you chose not to fix; LOW suggestions are dropped rather than logged. Prefer fixing while context is fresh.

## Format Guide

Keep entries short — enough for a future session to find and understand the issue, not a full write-up:

```markdown
### [SEVERITY] Short Description
**Added:** YYYY-MM-DD (PR #XX) | **Files:** `path/to/file.ts`
What's wrong and the suggested fix, in 1-3 sentences. Why deferred.
```

Remove an entry in the same PR that fixes it.

Severity levels:
- **[CRITICAL]** - Security or data integrity issues that should be addressed soon
- **[HIGH]** - Significant issues affecting reliability or maintainability
- **[MEDIUM]** - Code quality improvements that would help long-term
- **[LOW]** - Minor cleanups, nice-to-haves

---

## Entries

### [MEDIUM] Nothing in the database stops a duplicate Match Play tournament
**Added:** 2026-12-27 (Match Play import PR) | **Files:** `src/app/admin/actions.ts`, new migration
`importTournament` checks for the `matchplay_id` before inserting, so two imports running at the same moment could both create it. Add a unique index on `tournaments.matchplay_id` and treat Postgres error 23505 as "already exists". Deferred: needs a check for existing duplicates in both databases, and only a retry within the few seconds of a lost connection, or two admins at once, can trigger it.

### [MEDIUM] Importing a tournament that already started leaves predictions open
**Added:** 2026-12-27 (Match Play import PR) | **Files:** `src/app/admin/actions.ts`, `src/app/admin/import/page.tsx`
Brackets lock only once results exist, and the import doesn't bring in results, so predictions stay open until an admin syncs them. Sync results during the import, with `recalculateScores()`, or import it hidden. Deferred: championships are imported before they start, and these rows start unchecked with a warning that stays after importing.

### [MEDIUM] A failed player save leaves a public tournament with no players
**Added:** 2026-12-27 (Match Play import PR) | **Files:** `src/app/admin/actions.ts`
`importTournament` saves the tournament before its players. Save it hidden until the players are in, or save both in one database function. Deferred: the import page says so and points to the player sync, and a repeat preview flags it.

### [MEDIUM] Home page shows visitors the raw database error
**Added:** 2026-12-27 (PR #79) | **Files:** `src/app/page.tsx`
If the tournaments query fails, both views print `error.message` and log nothing. Log it with `logger` and show a generic message, as `/last-year` does. Deferred: existing behavior.

### [MEDIUM] Tournaments added before July 1 for the next season aren't listed
**Added:** 2026-12-27 (PR #79) | **Files:** `src/app/page.tsx`, `src/app/tournament/[id]/page.tsx`
Home lists only the current season, so a January 2028 tournament created in June 2027 stays hidden until July 1, while its own page says "Predictions Open" with no create button. Show an "opens later" state. Deferred: state championships are normally added in the winter.

### [MEDIUM] Last season's brackets stay editable if no results were entered
**Added:** 2026-12-27 (2027 championships PR) | **Files:** `src/app/tournament/[id]/actions.ts`, `src/app/bracket/[id]/page.tsx`, `src/app/bracket/[id]/edit/page.tsx`, RLS policies in `supabase/migrations/20260116125304_replace_lock_date_with_results_check.sql`
Brackets lock only once a tournament has results, so one that never got any can still be edited after its season, even though its page says "Season Over". Use one lock rule (results exist or season is past) in the pages, actions and RLS. Deferred: needs a migration, and tournaments with results are already locked.

### [MEDIUM] A failed bracket load looks like having no brackets
**Added:** 2026-12-27 (2027 championships PR) | **Files:** `src/app/tournament/[id]/actions.ts`, `src/app/page.tsx`, `src/app/last-year/page.tsx`
`loadUserBrackets` returns an empty list when the query fails, so both pages act as if the user has no brackets. Return an error and show a "couldn't load" message. Deferred: it predates that PR, which only added logging.

### [MEDIUM] Brackets older than last season have no way in
**Added:** 2026-12-27 (2027 championships PR) | **Files:** `src/app/last-year/page.tsx`, `src/app/page.tsx`
Home shows the current season and `/last-year` shows the one before it, so on July 1, 2027 the January 2026 brackets stop being listed anywhere (direct links still work). Let `/last-year` cover every earlier season, grouped by season. Deferred: only one past season exists today.

### [MEDIUM] Rate-limit the public IFPA head-to-head route
**Added:** 2026-10-06 (Matchup Analysis PR) | **Files:** `src/app/api/ifpa/head-to-head/route.ts`
The route is intentionally public and accepts any IFPA ID. The 6h fetch cache only helps for repeated pairs, so a script that cycles through IDs could use up our IFPA key's quota. Add per-IP limiting (or a Vercel firewall rule) if abuse shows up. Deferred: no abuse seen yet, and serverless rate limiting needs a shared store.

### [HIGH] Editing the final deletes the 3rd/4th place result
**Added:** 2026-12-27 (Finals score fix PR) | **Files:** `src/app/admin/tournament/[id]/ResultsEntry.tsx`, `src/app/admin/tournament/[id]/actions.ts`
Consolation is round 5 and the final is round 4, so changing the final counts consolation as a "later round" and clears it after a confirm prompt. Don't treat consolation as downstream of the final, in both `hasDownstreamResults` and `clearDownstreamResults`. Canceling the prompt also leaves the unsaved score in the boxes. Deferred: existing behavior, separate from the score box bug.

### [MEDIUM] Reject final scores where the loser has as many games as the winner
**Added:** 2026-12-27 (Finals score fix PR) | **Files:** `src/app/admin/tournament/[id]/ResultsEntry.tsx`, `src/app/admin/tournament/[id]/actions.ts`
Each score is range-checked alone, so 2-3 or 3-3 can be saved and used in the tiebreaker. Require winner games > loser games in `getScoreError` and `saveResult`. Deferred: existing behavior, found in the last review round.

### [MEDIUM] Half-entered final score is dropped quietly on a round switch
**Added:** 2026-12-27 (Finals score fix PR) | **Files:** `src/app/admin/tournament/[id]/ResultsEntry.tsx`
Typing only one score and then clicking another round tab discards it, and the error disappears with the row. Keep a notice visible after the switch, or block the switch. Deferred: nothing wrong is saved, and a notice that outlives the row was confusing on returning to Finals.

### [MEDIUM] Match Play sync can start while a save or clear is still running
**Added:** 2026-12-27 (PR #74) | **Files:** `src/app/admin/tournament/[id]/ResultsEntry.tsx`
Results are locked during a sync, but a sync isn't blocked during a save or "Clear All Results", so a slow clear could delete rows the sync just wrote. Add `clearing` to the sync button's guard. For saves, wait for the save inside the handler, because leaving a score box starts one mid-click. Deferred: existing behavior, and the page refreshes from the database afterwards.

### [MEDIUM] Add Unit Tests for Bulk Player Sync API Routes
**Added:** 2026-01-15 (PR #54) | **Files:** `src/app/api/matchplay/bulk-players-preview/route.ts`, `src/app/api/matchplay/bulk-players-apply/route.ts`
These routes delete and re-insert players but have no tests. Cover the admin check, request validation, failure handling, re-validation against Match Play, and the seeding change log when brackets exist. Deferred: the mapping and diff logic is already tested in `matchplay-playerMapper.test.ts`.

### [LOW] Add E2E Tests for Bulk Player Sync Wizard
**Added:** 2026-01-15 (PR #54) | **Files:** `e2e/admin-bulk-player-sync.spec.ts` (new)
The multi-step wizard (fetch, review diff, accept/skip, apply) has no E2E coverage. Deferred: it calls the Match Play API, so the tests need that mocked first.
