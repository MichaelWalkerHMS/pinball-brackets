# IFPA Michigan Pinball Bracket Predictor

Bracket prediction app for IFPA pinball tournaments.

## Domain Context

### Tournament Format (24 Players)
- **Opening Round:** Seeds 9-24 play (8 matches), seeds 1-8 get bye
- **Round of 16:** Seeds 1-8 + 8 opening round winners
- **Quarterfinals → Semifinals → Finals** (includes 3rd/4th consolation)

### Scoring
Point values are defined in `src/lib/scoring/calculateScore.ts`.

**24-player bracket (53 points max):**
- Opening: 1pt | Round of 16: 2pt | Quarters: 3pt | Semis: 4pt | Finals: 5pt | Consolation: 4pt

**16-player bracket (29 points max):**
- Round of 16: 1pt | Quarters: 2pt | Semis: 3pt | Finals: 4pt | Consolation: 3pt

### Tiebreakers (in order)
1. Correctly predicted champion (true > false)
2. Game score difference: sum of |predicted - actual| for winner_games + loser_games (lower is better)
3. Total correct predictions (higher is better)

### Data Encoding
- `round`: 0=opening, 1=round of 16, 2=quarters, 3=semis, 4=final, 5=consolation
- Bracket pairings defined in `src/lib/bracket/constants.ts`

## Architecture

- Next.js 16 on Vercel (auto-deploys from main)
- Supabase for auth + database with Row Level Security
- Local/Preview → Dev Supabase; Production → Prod Supabase

## Coding Standards

Follow `coding-standards.md`.

## Workflow

A change is done when a check that would have failed without it now passes, and the change has been tried in the running app if a user can see it.

1. **Plan:** ask for approval first only when the work is large, ambiguous or hard to undo. Otherwise start, and explain the reasoning in the PR.
2. **Build:** on a branch. For a bug or new behavior, write the check first and see it fail.
3. **Verify:** run the type check, lint and unit tests. For anything a user can see, run the app and try it.
4. **Review:** run `/code-review` on the branch (see below).
5. **PR:** say what changed, how it was tested and what the review found. The user tests on the preview and merges, or tells you to merge.

### Review

`/code-review` follows this file and `REVIEW.md`.

| Change | Review |
| --- | --- |
| Scoring, results, sign-in, access rules, migrations | `/code-review high` |
| Anything else that changes behavior | `/code-review medium` |
| Docs or tests only | None |

Fix the findings you can confirm, then re-check only the fix. Stop after two rounds and describe anything still open in the PR. Log a real problem you decide not to fix in `future-improvements.md`.

### Never do without the user's explicit approval

- Merge a PR, or push to `main`. Vercel deploys `main` to the live site.
- Change the production database.
- Put a key or password in code, a log, a PR or chat.
- Download a container image that isn't one of Supabase's official ones (`ghcr.io/supabase/*`, `public.ecr.aws/supabase/*`, `supabase/*` on Docker Hub).

## Database

- **DEV:** `nsmositomvtlhxkghchr` (local dev and preview deployments)
- **PROD:** `ynxmkbpdnucrbjyvovpq` (production)

Use version 2 of the Supabase tool (`npx supabase@2`). Version 3 rejects this repo's `config.toml`.

1. Create the migration with `npx supabase@2 migration new <name>` and commit it with the code that needs it. Test it with `npm run db:start` and `npm run test:db`.
2. The **Apply database changes to dev** workflow in GitHub Actions applies it to DEV when it reaches `main`. If the preview needs it before merging, run that workflow by hand with the branch's name.
3. After merging, the user applies it to PROD in Supabase's SQL editor. Give them one script with the change and the line that records the migration in `supabase_migrations.schema_migrations`.

The **Export database structure** workflow in GitHub Actions saves DEV's tables and access rules, without data, to the `automation/schema-export` branch.

## Testing

Test behavior that could really break. Don't write tests for coverage, for class names, or that repeat constants. A test must never pass because it skipped its own checks.

- **Unit** (`npm test`, in `__tests__/unit/`): Vitest, React Testing Library, MSW. For pure rules and component behavior.
- **Database** (`npm run test:db`, in `__tests__/db/`): the app's real server code against the private database. For saving, scoring and access rules. Most new tests belong here.
- **Browser** (`npm run test:e2e`, in `e2e/`): Playwright. For the few journeys that need a real browser. Keep this suite short.

Prove a new test works: break the feature, see the test fail, then put the feature back.

### Private database

`npm run db:start` starts Supabase in Docker with the tables from `supabase/schema.sql`, any newer migrations, and example accounts and tournaments. Run it again to reset the data. The database and browser tests refuse any other database. `npm run dev:private` runs the app on it, and `local-db/.env` has the password for `player0@example.com` to `player3@example.com` and `admin@example.com`.

In a cloud session, start Docker first if it isn't running (`dockerd` in the background), and set `CHROMIUM_PATH=/opt/pw-browsers/chromium` for the browser tests.

## Working with Me

- This is a learning project, so explain the reasoning
- One small feature at a time; don't over-engineer
- Security is an absolute priority
