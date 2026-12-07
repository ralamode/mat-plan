# Clerk version citations — each one re-checked against the installed SDK

Comments and docs only; the app does not change.

- **2026-12-07** — **Comments and docs that named a Clerk SDK version in the present tense** (7.9.15
  or 7.9.22, while 7.10.10 is installed) were each re-read against the installed `@clerk/nextjs`
  and `@clerk/shared`, and every claim still holds. They now say "the installed `@clerk/nextjs`" and
  record the version they were last re-read at, so a dependency bump leaves them dated rather than
  wrong. Dated history (the plan's chunk 1a record, the inventory's 2026-10-16 log, a 2026-12-01
  lesson) keeps the version it was written against.
- **`docs/tech-debt.md`:** the entry is closed. A guard that compares citations with the lockfile
  is not built; it would need a plan.
