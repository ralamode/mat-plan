# PURGE-1 — the waitlist and unused invitations are cleared on a schedule, not by hand

> Backlog: [plan.md](../plan.md#purge-1) row PURGE-1. Branch (this plan):
> `docs/purge-1-scheduled-purge-plan`. Milestone: [beta-1](../milestones/beta-1.md) → the Gantt's
> `pg1` bar, which `Invite family 1` waits on, beside the `OPS-3` drill.
>
> **The PRs:** this plan; PR 1, the job, which runs as a dry run only; PR 2, the switch to apply,
> with the notice, the inventory and the runbook in the same PR (§ The PRs).
> **No Claude session connects to production, to Clerk's production instance, or to a branch of
> either.** Every production step is the maintainer's, written out under § Owed by the maintainer.
>
> _Roadmap alignment (2026-12-11): advances `PURGE-1`, which gates "Invite family 1" (gate 1a);
> depends on chunk 2w's admit correction and its purge (`BETA1-G1` K13); shares its scheduler with
> `DEL-1`'s erase job and `PRIV-3` item 2's purge window `N` when they are built; `SEC-5b` has the
> same unanswered question about who hears of a failed scheduled run. Checked against the private
> roadmap: nothing to add here._

## Goal

Two stores of email addresses have retention rules that only a person carries out today: the
waitlist at Clerk (emptied by hand every 30 days) and the unused admissions in the database (deleted
by hand once 30 days past expiry, from chunk 2w). A missed week holds an address longer than the
notice says, and nothing would tell anyone. This plan makes the **scheduled** parts of both
clean-ups a job that runs unattended, proves what it removed, says nothing about who it removed,
and opens an issue when it fails or finds that an earlier run was missed.

It is the app's first automated write to production, so most of this plan is about what the job
can reach: each half holds one secret, the database half uses a role that cannot read an email
address, and the Clerk half installs nothing.

## Acceptance

**Verbatim, from [plan.md](../plan.md#purge-1) row PURGE-1** (the title, the decision and the
dependency; the six open questions are answered one by one in § Decisions):

> **PURGE-1 — the waitlist and unused invitations are cleared on a schedule, not by hand.**
> _(maintainer, 2026-12-11; Beta 1, before the first invite.)_
>
> - **Decided** _(maintainer, 2026-12-11)_: the scheduled parts of the two clean-ups become a job.
>   Nothing else is decided.
> - **Depends on** the admit correction's purge (chunk 2w): the job runs that purge on a schedule
>   and adds no second delete path for admissions. Clerk's waitlist removal goes through Clerk's
>   Backend API, which nothing in the repo calls for the waitlist today. Confirm the call against
>   the installed version before planning.

**Done when:**

1. **A scheduled workflow runs daily on `main` only** and has two jobs, one per store, each in its
   own GitHub environment with exactly one secret. Neither job's log, summary, error output or
   issue ever contains an email address, in a dry run or in a failure (tests below).
2. **The waitlist job** removes every `pending` waitlist entry created before the start of the
   current 30-day cycle (§ D2), deletes and never rejects, reads the removal back, and fails if
   anything it should have removed is still there.
3. **The admissions job** runs the admit correction's own purge (no second delete path) through a
   database role that holds `SELECT` on four columns of `admissions` (not `email`) and `DELETE` on
   that table, and nothing else. It refuses to run if its role can read `email` or any other table.
4. **A red run, or a run that finds an item an earlier run should have removed, opens or comments
   on one issue** through the existing `open-or-comment-issue.sh`, with fixed text and a run link.
5. **PR 1 ships the job dry.** Apply is switched on only by PR 2, in the same commit as the notice,
   the inventory and the runbook, after the maintainer has watched at least one green dry run.
6. **The notice, the inventory and the runbook say what the job does and what is still done by
   hand** (PR 2; § D6).

## What the installed Clerk SDK offers (confirmed, as the row asks)

`@clerk/nextjs` 7.11.0 pins `@clerk/backend` 3.36.0 (`pnpm-lock.yaml`). Its `WaitlistEntryAPI`
(`dist/api/endpoints/WaitlistEntryApi.d.ts`; read on 3.33.1, the copy installed in the main
checkout; PR 1 re-reads it on 3.36.0 and records any difference) offers:

- `list({ status, orderBy, limit, offset, query })`, paginated, newest first by default;
  `WaitlistEntryStatus` is `'pending' | 'invited' | 'completed' | 'rejected'`;
- `delete(id)`: **"Deletes the given pending waitlist entry."** Only `pending` is named;
- `reject(id)`, which keeps the entry (and its address) at Clerk. **The job never calls it.**

The endpoint is `/waitlist_entries` on Clerk's Backend API (the SDK's `basePath`). What `delete`
does to an `invited`, `completed` or `rejected` entry, and whether the dashboard's "remove" is the
same call, are not in the types: § Owed by the maintainer, step M1, reads it on the instance.

## Decisions

Each answers one of the row's open questions. A recommendation that changes the notice or a
recorded rule is listed again under § Needs a decision, and nothing that depends on it is built
until it is answered.

### D1. Where it runs: a scheduled GitHub Actions workflow, not a Vercel cron

**One workflow, `.github/workflows/scheduled-purge.yml`, is the app's scheduler.** `DEL-1`'s erase
job and `PRIV-3`'s purge window `N` add their own jobs to it later, each with its own environment
and secret, so the row's "one scheduler rather than three" holds.

|                          | GitHub Actions (chosen)                                                                                                                                         | Vercel cron (rejected)                                                                                                                             |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| The admissions purge     | A `packages/db` script, run as the corrections are                                                                                                              | A Route Handler would have to import a correction script into the app's bundle, or the purge would move into the app: a second home for the delete |
| Least privilege          | One secret per job; the database half uses its own restricted role (D3)                                                                                         | The route runs with the app's runtime: the full Clerk key and the app's database role                                                              |
| Reachability             | Nothing listens; a run starts only from the schedule or a dispatch on `main`                                                                                    | A public endpoint that deletes, guarded only by a bearer secret                                                                                    |
| Failure reaches a person | The existing pattern: a red run opens one issue (`signin-drift.yml`)                                                                                            | Nothing today; it would need Sentry cron monitors                                                                                                  |
| Dry run first            | A dispatch input, default dry                                                                                                                                   | An environment variable                                                                                                                            |
| What it adds             | GitHub's runners become a new place the production Clerk key sits and, for the length of a run, where waitlist addresses pass through memory (D6, inventory §7) | Nothing new holds a secret; Vercel already holds both                                                                                              |
| Logs                     | Public on this repo (D4 keeps addresses and identities out)                                                                                                     | Private                                                                                                                                            |

Vercel's real advantages are the last two rows. They do not outweigh a public deleting endpoint
running with the app's full database role and the purge having to move into the app. The cost of
Actions is named in the inventory (D6) and bounded in D3: the Clerk job installs nothing.

**The workflow's shape** (PR 1):

```yaml
on:
  schedule:
    - cron: '17 9 * * *'   # daily, 09:17 UTC: off the hour, after US midnight
  workflow_dispatch:
    inputs:
      dry_run: { type: boolean, default: true }
permissions: {}
concurrency: { group: scheduled-purge, cancel-in-progress: false }

jobs:
  waitlist:
    if: github.ref == 'refs/heads/main'
    environment: Purge Clerk          # secret PURGE_CLERK_SECRET_KEY; deployment branches: main only
    permissions: { contents: read }
    steps:
      - checkout (persist-credentials: false; sparse: packages/db/scripts/purge/)
      - setup-node 22, no pnpm, no install
      - run: node packages/db/scripts/purge/waitlist.mjs --dry-run   # PR 2: dry only when dispatched dry
  admissions:
    if: github.ref == 'refs/heads/main'
    environment: Purge database       # secret PURGE_DATABASE_URL; deployment branches: main only
    permissions: { contents: read }
    steps:
      - checkout (persist-credentials: false), pnpm, install --frozen-lockfile (no secret in env)
      - run: pnpm --filter @mat-plan/db db:purge-admissions --dry-run
        env: { DATABASE_URL: secrets.PURGE_DATABASE_URL, EXPECTED_DB_ENV: production }
  report:
    needs: [waitlist, admissions]
    if: "!cancelled() && contains(needs.*.result, 'failure')"
    permissions: { contents: read, issues: write }
    steps: sparse checkout of .github/scripts/open-or-comment-issue.sh; fixed-text body + run URL
```

- **Daily, not weekly**, so a dropped or delayed run (GitHub's schedule queue does both) costs a day,
  not a week, and every rule below is stated as a cutoff the next run catches up to.
- **`if: github.ref == 'refs/heads/main'` on every job, and each environment's deployment-branch
  policy is main only**, as `migrate.yml` does for `Production`: a dispatch from another branch can
  neither run that branch's code against production nor read the secrets.
- **The install step never has a secret in its environment.** The secret is set on the one step
  that runs the script.
- **Two environments, not one,** so a job sees one secret. `Production` is not reused: its secret is
  the owner role, which this job must never hold.
- ⚠️ **GitHub disables a schedule after 60 days with no repository activity.** Not a risk while the
  repo is active; the runbook names it (PR 1).

### D2. What it may delete

**Admissions: exactly the admit correction's purge predicate**, as chunk 2w ships it (unused,
expired 30 or more days ago). The job calls the correction's exported purge function; it writes no
SQL of its own. A used admission is never its target. Whether an unused **join** admission is in
that predicate stays 2w's and `INVITE-1`'s question; G1 writes none.

**The waitlist: the every-30-days step, unchanged in meaning, with no stored state.** A 30-day cycle
is fixed to the calendar: cycle boundaries fall on UTC days whose day number since 1970-01-01 is a
multiple of 30. Each run deletes every `pending` entry created **before the most recent boundary**.
So every remaining entry is removed every 30 days, as today. A run missed on a boundary day is
caught up by the next run, and an entry joined since the boundary waits for the next one.

- This keeps the rule the notice states. The alternative the row names, removing each entry once it
  is 30 days old, holds most entries longer (about 30 days each, against an average of 15) and
  changes the notice, so it is not proposed.
- **Removal when an invitation goes out** stays the operator's, on the day they invite (runbook step
  1), unless 2w's admit correction takes it on (§ What this asks of the admit correction).
- **Removal on request** stays the operator's, at once, after the request is confirmed from the
  address on the entry (runbook step 3).
- **Only `pending` entries.** An `invited`, `completed` or `rejected` entry is counted by status in
  the run's record and never touched. Whether one can exist, and whether the operator can remove
  it, is step M1's read; until then the runbook keeps its by-hand line for them.

### D3. What it runs with

**The database half: a role that cannot read an address.**

```sql
-- Run once by the maintainer as the owner role, in Neon's SQL editor (step M2), NOT in Neon's
-- console Roles page: a console-created role joins neon_superuser.
CREATE ROLE purge_runner LOGIN PASSWORD '<generated; never pasted anywhere but the secret>';
GRANT CONNECT ON DATABASE <db> TO purge_runner;
GRANT USAGE ON SCHEMA public TO purge_runner;
GRANT SELECT (id, expires_at, used_at, household_id) ON admissions TO purge_runner;
GRANT DELETE ON admissions TO purge_runner;
```

- Postgres requires `SELECT` on the columns a `DELETE`'s `WHERE` reads, and on nothing else. The
  purge reads `used_at`, `household_id` and `expires_at` and returns `id`, so these four suffice. A
  column added to `admissions` later is not granted by default: the grant fails safe.
- **The job checks its own privileges before it does anything**, and refuses (non-zero, fixed text)
  if `has_column_privilege(current_user, 'admissions', 'email', 'SELECT')` is true, or if it can
  `SELECT` any other table in `public` (one catalog query over `information_schema.table_privileges`
  and `column_privileges`). This catches the owner string pasted into the wrong secret, which the
  host pin below does not.
- **The production host pin applies:** `EXPECTED_DB_ENV=production` and the corrections'
  target-URL check (`packages/db/scripts/corrections/target-url.ts`,
  `packages/shared/src/db-environment.ts`), reused, not copied.
- **Residual, stated:** the role can delete any `admissions` row, not only purgeable ones. A stolen
  credential could delete pending invitations (an invited adult would see "not linked yet") or a
  used row (a household's setup record, which nothing reads after setup). It cannot read an
  address, any training data or any other table. The stronger alternative, a `SECURITY DEFINER`
  function holding the predicate with only `EXECUTE` granted, is a migration in a busy queue and
  moves 2w's predicate into SQL; it is noted for the security lens, not proposed.

**The Clerk half: one secret, and nothing installed beside it.**

- `waitlist.mjs` is plain Node 22 (`fetch`, no dependencies), so the job runs **no `pnpm install`**:
  the production Clerk key sits beside Node and one checked-out folder, not beside the workspace's
  dependency tree and its install scripts. It calls the REST endpoints the SDK calls (`GET` and
  `DELETE /v1/waitlist_entries`), with the SDK's paths and parameter names cited in the file
  header, and PR 1 adds a test that fails if the pinned SDK's `basePath` changes.
- **The key.** Clerk's secret keys are not scoped: this key reads every account's email, name and
  picture. If the instance allows a second secret key (step M3 reads it), the job gets its own,
  named for it, so it can be revoked alone. The key lives only in the `Purge Clerk` environment.

### D4. Dry run, record and failure

- **No address, anywhere.** Both scripts write through one reporter whose type accepts only counts
  (`Record<string, number>`) and ISO dates; no string from a response reaches it. The waitlist
  script maps each entry to `{ id, createdAt, status }` as it is read and drops the rest. A Clerk
  error is reported by HTTP status and Clerk's error `code` only, never its message or body (a
  duplicate or lookup error can carry the address). Neither script initialises Sentry.
- **The address-listing dry run is never the job's.** The admissions job's `--dry-run` counts; it
  cannot list, because its role cannot read `email`.
- **The record:** the run's log and job summary hold, per store, the counts found, deleted and read
  back, the counts by waitlist status, the cycle boundary or purge cutoff, and the run's mode. They
  are public on this repo and kept for the repository's Actions log retention. A count identifies
  no one; § Needs a decision Q3 asks whether counts may be public at all.
- **The first runs are dry:** PR 1 hard-codes `--dry-run`. PR 2 removes it for scheduled runs; a
  dispatch stays dry unless `dry_run: false` is chosen.
- **A failed run reaches a person:** the `report` job opens or comments on one issue,
  "Scheduled purge failed", with fixed text and the run link (the `signin-drift.yml` pattern and
  script, reused).
- **A missed run reaches a person too.** Before deleting, each job counts what an earlier run should
  already have removed: waitlist entries created before the **previous** cycle boundary, and
  admissions due for more than two days. If any exist, the job still removes them, then exits
  non-zero, so the issue says that runs were missed. A job that stops running altogether is not
  detected by itself; the runbook's ops checklist gets one line (the workflow's last green run,
  monthly), as for `SEC-5b`.
- **Read-back:** after deleting, each job counts again with the same predicate and fails if the
  count is not zero.

### D5. Clerk's side

- **Invitations are not touched.** Deleting an admission leaves Clerk's invitation and its copy of
  the address. What removes an invitation whose admission was never written, or that outlived its
  admission, is already a prerequisite of the admit correction's plan (spec § Delta 4: "invitation
  retention, revocation and cleanup"). If that plan decides on a scheduled revocation, it becomes a
  third job in this workflow then, with its own review.
- **Delete, never reject; read back** (D2, D4).
- **The inventory's two ⏳ items stay open** (§8: what Clerk keeps after a waitlist entry is
  removed; §7: an invitation's retention). Automation does not answer them.

### D6. The notice and inventory, once the job applies (PR 2)

PR 2 changes only what the job enforces. Proposed wording, for the maintainer's approval at PR 2:

- **A waitlist entry:** "Held by Clerk. Removed when your invitation goes out, and otherwise by an
  automatic clean-up every 30 days. Ask to be removed sooner and you will be."
- **The email address you were invited at:** "Until you set up your household, when it is removed.
  If you never do, it is deleted automatically 30 days after the invitation expired." (Under Q1's
  option A, this line keeps "by hand".)
- **The signed consent form:** its ⚠️ "By hand" stays in either option; its timing wording is Q1's.
- **Inventory §1a, §2, §8:** "by hand" and the ⚠️ go from the admission and waitlist rows; §8 names
  the job and its schedule.
- **Inventory §7:** GitHub Actions becomes a holder of the production Clerk secret key and of a
  production database credential limited to `admissions` without `email`, and, for the length of a
  run, a processor of waitlist addresses in a runner's memory (never written to disk or a log).
- **Runbook:** "Clear the waitlist" step 2 and "Purge expired admissions" say what the job does and
  what is still done by hand.
- All of PR 2's `docs/privacy/` lines are the erasure lane's (the board's privacy-docs rule): its
  privacy lens reads them, and Q4 says who carries them.

## Needs a decision

**Q1 (the maintainer). The consent-form step.** The address is the only link to an unused
admission's signed form, so the form check must happen while the address exists.

- **Option G (recommended): remind at expiry, delete on schedule.** On each Monday's run, the
  admissions job also counts admissions that have **expired unused and are not yet due**; when any
  exist, it opens or comments on one issue, "Consent-form check due", fixed text with no count and
  no address. Stateless, so a dropped run costs one reminder, and each admission is reminded about
  four times inside its 30 days.
  The operator runs the correction's dry run in their own terminal, which lists those addresses
  with their purge dates, and does the runbook's form check inside that window. On day 30 the job
  deletes the address whether or not the check was done. The runbook adds a net: a monthly sweep of
  the consent-form folder for any form whose signer owns no live household and holds no live
  admission. **This changes the notice**: the form goes "by the time" the address does, not "with"
  it, and a missed check leaves a form until the sweep.
- **Option A: the job reminds, a person still deletes.** The job counts due admissions and opens
  the issue; the purge stays operator-run after the form check. Nothing in the notice changes for
  admissions, and the address still depends on a person, with a reminder.
- Not proposed: deleting first and reminding later loses the only link to the form; holding the
  admission until an operator confirms while the notice states a schedule keeps the address past
  its stated date. Both are the row's own analysis.

**Q2 (the admit correction's plan, chunk 2w).** The asks in § What this asks of the admit
correction. None blocks this plan's merge; each blocks PR 1.

**Q3 (the maintainer, with the privacy lens). Counts in public logs.** Recommended: counts and dates
are public (they identify no one, and an audit record that says only "ok" proves nothing).
Alternative: the public log says only `removed some` or `none`, and counts go nowhere.

**Q4 (the desk). Who builds PR 1 and PR 2.** Recommended: the erasure lane builds both. It owns
`docs/privacy/` (PR 2) and the runbook's deletion sections, and `PRIV-3`'s purge window `N` will
join the same workflow. PR 1 waits for 2w's admit correction either way.

## What this asks of the admit correction (chunk 2w)

Recorded here so 2w's plan answers them; none is decided by this plan.

1. **Export the purge as a function** the job can import (`purgeExpiredAdmissions(db, { now, apply })`
   or similar), returning counts only, and reading no column outside `id`, `expires_at`, `used_at`
   and `household_id`. Its address-listing dry run stays a separate path that the job never calls.
2. **Option G needs a listing of unused expired admissions with their purge dates** in the
   correction's operator dry run (not only those already due), so the form check can happen inside
   the 30-day window.
3. **Optional:** when `--apply` invites an address, remove that address's `pending` waitlist entry
   in the same run (it already holds the key and the address), which would automate runbook step 1.
   Its own plan decides.

## The PRs

| PR        | What                                                                                                                 | Lenses                                                                                         | Gate                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| This plan | The plan, the Gantt bars, the row's link                                                                             | security · privacy · correctness (Opus; privacy on Fable)                                      | Docs; one lens round plus fix-only re-checks                                 |
| PR 1      | The workflow, dry only; `waitlist.mjs`; the admissions runner; the privilege check; tests; the runbook's setup steps | security · privacy · correctness; Codex read in round 1 (it writes production once PR 2 lands) | After 2w's admit correction merges; steps M1 to M4 done before its first run |
| PR 2      | Apply on; notice, inventory and runbook (D6)                                                                         | privacy · security                                                                             | After one green dry run watched by the maintainer; Q1 answered               |

### File-by-file (PR 1)

| Path                                                  | Change     | What and why                                                                                                                                                                                                                          |
| ----------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/scheduled-purge.yml`               | NEW        | D1's shape; actions SHA-pinned (`actions:check`)                                                                                                                                                                                      |
| `packages/db/scripts/purge/waitlist.mjs`              | NEW        | No dependencies. Reads the cycle boundary (D2), lists `pending` entries oldest first (paginated, a cap of 500 deletes a run: above it, deletes 500 and fails "more remain"), deletes, reads back, reports counts through the reporter |
| `packages/db/scripts/purge/cycle.mjs`                 | NEW        | The boundary arithmetic, pure: `cycleStart(now)`, `previousCycleStart(now)`                                                                                                                                                           |
| `packages/db/scripts/purge/report.mjs`                | NEW        | The counts-only reporter (D4), shared by both scripts                                                                                                                                                                                 |
| `packages/db/scripts/purge/admissions.ts`             | NEW        | Host pin, privilege check, overdue count, then the correction's purge (dry or apply), read-back                                                                                                                                       |
| `packages/db/scripts/purge/privileges.ts`             | NEW        | The catalog query and its refusal                                                                                                                                                                                                     |
| `packages/db/package.json`                            | EDIT       | `db:purge-admissions`                                                                                                                                                                                                                 |
| `packages/db/scripts/purge/*.test.*`                  | NEW        | § Test plan                                                                                                                                                                                                                           |
| `docs/runbooks.md`                                    | EDIT       | "Set up the scheduled purge" (steps M1 to M4, rotation, how to pause: disable the workflow in the Actions tab); "Clear the waitlist" and "Purge expired admissions" each gain one line: the job runs dry until PR 2                   |
| `docs/plan.md`, `docs/roadmap.md`, `docs/changelog/…` | EDIT / NEW | Status rides with the work                                                                                                                                                                                                            |

`.github/scripts/changed-scopes.mjs` needs no change if `packages/db/scripts/**` is already
non-inert; PR 1 checks.

## Test plan

- **Cycle arithmetic** (`cycle.test`): a boundary day, the day before and after, a leap day, UTC
  midnight on either side; an entry created one millisecond before the boundary is removed, one at
  the boundary is kept.
- **Waitlist** (`waitlist.test`, `fetch` faked): only `pending` before the boundary are deleted;
  `reject` is never called (the fake fails the test if it is); pagination over two pages; the cap;
  read-back failure exits non-zero; an overdue entry is removed and the run then exits non-zero;
  `--dry-run` sends no `DELETE`.
- **No address leaks** (both scripts): every fake response and every fake error body carries an
  address, and the test asserts that no output stream, summary or thrown message contains `@`. A
  probe: replacing the reporter with a plain `console.log` of the entry turns it red.
- **The SDK pin** (`waitlist.test`): the path and parameter names in `waitlist.mjs` match the pinned
  `@clerk/backend`'s `basePath` and `WaitlistEntryListParams`, read from the installed package.
- **Privileges** (`privileges.test`, against PGlite if it supports `CREATE ROLE` and `SET ROLE`,
  else the CI Postgres service): the M2 grants pass; the owner role is refused; a role granted
  `SELECT (email)` is refused; a role granted `SELECT` on `households` is refused.
- **Admissions** (against PGlite, seeded from the contract owner's ordinals): due rows go, a used
  row, a join row and an unexpired or recently expired row stay, through the correction's purge
  function, as `purge_runner`.
- **The workflow** is read by the security lens; it cannot run off `main`. After PR 1 merges, the
  maintainer dispatches it once, dry (step M5).

## Risks and rollback

| Risk                                                       | Mitigation                                                                                                                                                     |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The production Clerk key leaks from Actions                | Its own environment, main only; no install beside it; its own revocable key if Clerk allows (M3); rotation in the runbook                                      |
| The owner database string pasted into `PURGE_DATABASE_URL` | The privilege check refuses before anything runs                                                                                                               |
| An address in a public log                                 | The counts-only reporter; the leak tests; no Sentry                                                                                                            |
| A dropped or delayed schedule                              | Daily runs, cutoffs the next run catches up to, overdue detection opens an issue                                                                               |
| The job deletes what it should not                         | Admissions: the correction's predicate only, and the role cannot read an address; waitlist: `pending` only, before the boundary, read back. PR 1 never applies |
| Clerk's API changes                                        | The SDK pin test; a non-2xx stops the run and opens the issue                                                                                                  |

**Rollback:** disable the workflow in the Actions tab (immediate), or revert PR 2 (back to dry). A
deleted waitlist entry or admission is not restorable, by design (`OPS-3` never restores an
admission), and the person can rejoin or be re-admitted.

## Out of scope

- Revoking or deleting Clerk invitations (D5; the admit correction's plan).
- `DEL-1`'s erase job and `PRIV-3`'s purge window `N` (they join this workflow later).
- `SEC-5b`'s scheduled audit (it may reuse the failure issue pattern; no change here).
- Changing the 30-day rules themselves.

## Owed by the maintainer

None before this plan merges. Before PR 1's first run, each step exactly, none by a Claude session:

- **M1. Clerk, the production instance, read-only:** Dashboard → Waitlist. Record, in the PR, the
  count of entries by status (no addresses) and whether an entry with status `invited` or `rejected`
  shows a "remove" action. Expected: entries are `pending` only, or the action exists.
- **M2. Neon, the production project:** SQL editor, as the owner role, run D3's SQL with a generated
  password; then put the role's connection string into GitHub → Settings → Environments → new
  `Purge database` (deployment branches: `main` only) → secret `PURGE_DATABASE_URL`. Expected: the
  dispatch in M5 passes the privilege check.
- **M3. Clerk, the production instance:** Dashboard → API keys. If a second secret key can be
  created, create one named `purge-runner`; put it (or, if not, the existing key) into a new
  environment `Purge Clerk` (deployment branches: `main` only) → secret `PURGE_CLERK_SECRET_KEY`.
  Record which in the PR.
- **M4.** No required reviewers on either environment (the job is unattended).
- **M5. After PR 1 merges:** Actions → Scheduled purge → Run workflow from `main`, `dry_run` true.
  Expected: both jobs green, counts in the summary, no address anywhere in the log.

## Review-response log (adversarial panel)

> Panel cost: (filled after round 1)
> Models: high-stakes privacy · security: Opus, privacy: Fable, correctness: Opus
> ([the policy](../../.claude/skills/README.md#when-a-lens-runs-on-fable))

(Filled after round 1.)
