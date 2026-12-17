# Incident procedure (Beta 1)

One page for the operator. An incident is anything that puts a family's data, or their trust, at
risk. Act first on containment, then tell people, then write it down.

## What counts, and where to go

| What happened                                                | First runbook                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One household saw, or could reach, another's data            | [A cross-household scope miss](../runbooks.md#a-cross-household-scope-miss-the-ten-1-alert)                                                                                                                                                                                   |
| A secret leaked (a key, a password, a token)                 | [Rotate a secret](../runbooks.md#rotate-a-secret-clerk-key--neon-password--github-actions-secret), then `.github/SECURITY.md`                                                                                                                                                 |
| Data that should not exist, or wrong data the app cannot fix | [Correct wrong data in prod](../runbooks.md#correct-wrong-data-in-prod-dbcorrect)                                                                                                                                                                                             |
| A migration broke production                                 | [A pending migration wedges prod](../runbooks.md#a-pending-migration-wedges-prod-and-the-seed-with-it), then [Recover prod after a bad migration](../runbooks.md#recover-prod-after-a-bad-migration--restore-from-a-neon-branch)                                              |
| Nobody can sign in                                           | Clerk's status page, then the production instance in Clerk's dashboard (keys, domain, access mode). ["Sign-in is broken in dev or preview"](../runbooks.md#sign-in-is-broken-in-dev-or-preview--tell-the-four-causes-apart) only for the diagnostics that apply in production |
| One family can't sign in                                     | [A tester can't get in](../runbooks.md#a-tester-cant-get-in-beta1-g1-o5)                                                                                                                                                                                                      |
| The app is down for everyone                                 | Vercel and Neon status first; then the runbook for what they show                                                                                                                                                                                                             |

Anything security-shaped follows [SECURITY.md](../../.github/SECURITY.md); this page does not restate
it.

## Who is told, and when

- **An affected family:** the same day, on the verified channel: the address each of its owners signs in with (runbooks.md → Delete a household → Precondition 1). Say what happened, what data, and what is
  being done. No other family's details, and no child's name or logged value, in any message.
- **Every family**, if the incident could reach more than one household.
- **The board**, at once, while lanes are running.

## Afterwards

- **The record:** a dated entry in the ops notes, outside the repo. If a family's data was erased or
  restored, the deletion ledger ([runbooks.md](../runbooks.md#the-deletion-ledger)).
- **The lesson:** when the cause is worth keeping, a [lessons.md](../lessons.md) entry. **That file is
  public:** describe the defect and the fix, never a household, a person, a date that identifies a
  family, or a value.
- **The fix:** its own PR, as for any defect.
