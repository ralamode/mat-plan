- **2026-12-23** — **PURGE-1's plan is refreshed: a daily check reminds a person when an unused
  invitation is due for deletion, and alerts when one is missed** ([plan](../plans/purge-1-scheduled-purge.md)).
  The waitlist half and its second PR are gone (decided 2026-12-16), so the job deletes nothing and
  calls nothing at Clerk: it reads two counts and tells the maintainer privately through Sentry. A
  Vercel cron job now calls it instead of a GitHub workflow, because Sentry's cron monitor (confirmed
  2026-12-13) reports a failed or missing run, so nothing about a run is public and the secret lives
  only on Vercel. The deletion stays a person's, after the mailbox check. No behaviour changes yet.
