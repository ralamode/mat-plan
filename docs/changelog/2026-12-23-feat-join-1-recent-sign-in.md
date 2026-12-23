- **2026-12-23 (JOIN-1, PR 0) — the server can tell whether someone signed in within the last 10
  minutes.** `hasRecentSignIn()` answers it from Clerk's session token, and answers no whenever it
  cannot tell. Nothing a person sees changes yet: inviting a second adult, admitting a family and
  asking for a deletion will each ask it first. The security notes say what it does not prove (who is
  holding the phone), and the runbook has the check to run when a sign-in method changes.
  [Plan](../plans/beta1-join.md).
