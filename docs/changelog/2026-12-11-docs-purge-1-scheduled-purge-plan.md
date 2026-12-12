- **2026-12-11** — **PURGE-1 has a plan: a daily job that clears the waitlist and unused
  invitations** ([plan](../plans/purge-1-scheduled-purge.md)). It proposes one scheduled GitHub
  Actions workflow, with one job per store, each holding a single secret. The database job uses a
  role that cannot read an email address, and the waitlist job installs nothing beside the Clerk
  key. Nothing is deleted until a second PR turns it on together with the notice's new wording. The
  Beta 1 chart gains the plan and the job before "Invite family 1", and marks migrations (a) and
  (d) applied and the thin slice started. No behaviour changes yet.
