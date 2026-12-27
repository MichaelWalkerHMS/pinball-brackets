# Review Guide

`/code-review` reads this file. It covers what only this project knows.

## Always check

- **Access:** every server action, API route and admin page checks the user itself. Admin-only code checks `is_admin` on the server. New tables have Row Level Security, and new policies let each role do only what it needs.
- **Input:** API routes and server actions check what they receive before using it. Never trust a value because the page limits it.
- **Secrets:** nothing secret reaches the browser. The app never uses the Supabase service key.
- **Results:** anything that saves, changes, deletes or clears results calls `recalculateScores()`.
- **Migrations:** safe to run on production with real data in it, and say what they do and why.
- **Errors:** database and API error details go to the log, not to the user.
- **Tests:** a new test would fail if the feature broke. Flag tests that check their own sample data, repeat a constant, or skip their checks when something is missing.

## Severity

- **Important:** security holes, lost or wrong data, broken scoring or ranking, a missing `recalculateScores()`, a crash a user can reach.
- **Nit:** everything else. Report at most five.

## Don't report

- Anything the type check, lint or tests already catch.
- Style preferences, or tests wanted only for coverage.
- Cases that can't happen given how the code is called.
- Default exports on components. That is the convention here.
- Problems the change didn't cause, unless they are important.
