# Clerk version citations — each one re-checked against the installed SDK

Comments and docs only; the app does not change.

- **2026-12-07** — **Comments and docs that named a Clerk SDK version in the present tense** (7.9.15
  or 7.9.22, while 7.10.10 is installed) were each re-read against the installed `@clerk/nextjs`
  and `@clerk/shared`. The claims hold, except the ones corrected below. They now name the
  installed package and the version they were last re-read at, so a dependency bump leaves them
  dated rather than wrong. Dated history (the plan's chunk 1a record, the inventory's 2026-10-16
  log, a 2026-12-01 lesson) keeps the version it was written against.
- **Corrected while re-reading:** the CSP nonce reaches Clerk's server-rendered scripts through the
  `x-nonce` header, not the provider's `nonce` prop; the middleware quote is now the vendor's real
  line; a test header says one literal, not two; a runbook line and a test docblock no longer say
  Clerk is on every page (since #626 it is on the non-public segments, `/sign-in` included); and a
  security note that was missing words reads as a sentence again.
- **`docs/tech-debt.md`:** the entry is closed. A guard that compares citations with the lockfile
  is not built; it would need a plan.
