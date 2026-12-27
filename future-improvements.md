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

### [MEDIUM] Rate-limit the public IFPA head-to-head route
**Added:** 2026-10-06 (Matchup Analysis PR) | **Files:** `src/app/api/ifpa/head-to-head/route.ts`
The route is intentionally public and accepts any IFPA ID. The 6h fetch cache only helps for repeated pairs, so a script that cycles through IDs could use up our IFPA key's quota. Add per-IP limiting (or a Vercel firewall rule) if abuse shows up. Deferred: no abuse seen yet, and serverless rate limiting needs a shared store.

### [MEDIUM] Add Unit Tests for Bulk Player Sync API Routes
**Added:** 2026-01-15 (PR #54) | **Files:** `src/app/api/matchplay/bulk-players-preview/route.ts`, `src/app/api/matchplay/bulk-players-apply/route.ts`
These routes delete and re-insert players but have no tests. Cover the admin check, request validation, failure handling, re-validation against Match Play, and the seeding change log when brackets exist. Deferred: the mapping and diff logic is already tested in `matchplay-playerMapper.test.ts`.

### [LOW] Add E2E Tests for Bulk Player Sync Wizard
**Added:** 2026-01-15 (PR #54) | **Files:** `e2e/admin-bulk-player-sync.spec.ts` (new)
The multi-step wizard (fetch, review diff, accept/skip, apply) has no E2E coverage. Deferred: it calls the Match Play API, so the tests need that mocked first.
