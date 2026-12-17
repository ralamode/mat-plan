# PURGE-1 — the waitlist and unused invitations are cleared on a schedule, not by hand

> Backlog: [plan.md](../plan.md#purge-1) row PURGE-1. Branch (this plan):
> `docs/purge-1-scheduled-purge-plan`. Milestone: [beta-1](../milestones/beta-1.md) → the Gantt's
> `pg1` bar, which `Invite family 1` waited on until 2026-12-16 (below), beside the `OPS-3` drill.
>
> **The PRs:** this plan. PR 1 is the route and its trigger, which delete nothing. PR 2 switches
> the waitlist clean-up to apply, with the notice, the inventory and the runbook in the same PR
> (§ The PRs).
> ⚠️ **Changed 2026-12-16 (maintainer; [G1 spec § Delta 9](../specs/beta-1-g1-first-invited-family.md)):**
> PR 2 is dropped, because the waitlist half is not built; the entries from before the waitlist
> closed are cleared once by hand. PR 1 is built after "Invite family 1" and no longer gates it.
> Q1 is option A. Before PR 1 is built, this plan is re-read for what of the waitlist half it still
> carries.
> **No Claude session connects to production, to Clerk's production instance, or to a branch of
> either.** Every production step is the maintainer's, written out under § Owed by the maintainer.
>
> _Roadmap alignment (2026-12-11, re-read 2026-12-12): this advances `PURGE-1`, which gated "Invite family
> 1" (gate 1a) until 2026-12-16. It depends on chunk 2w's admit correction and its purge (`BETA1-G1` K13).
> `DEL-1`'s erase job and `PRIV-3` item 2's purge window `N` share its trigger when they are built.
> `SEC-5b` has the same unanswered question about who hears of a failed scheduled run. Checked
> against the private roadmap: nothing to add here._

## Goal

Two stores of email addresses have retention rules that only a person carries out today:

- the waitlist at Clerk, emptied by hand every 30 days;
- the unused admissions in the database, deleted by hand once 30 days past expiry, from chunk 2w.

A missed week holds an address longer than the notice says, and nothing would tell anyone. This plan:

- makes the waitlist's 30-day clean-up automatic;
- has the admissions check remind a person when a purge is due;
- reports a run without saying who was removed or how many;
- tells a person when a run fails, finds that an earlier run was missed, or stops running.

It is the app's first automated write to production. So most of this plan is about where the job
runs. The answer is inside the app on Vercel, which already holds the Clerk key and the database. A
GitHub workflow only starts it, holds one purpose-made secret, and never sees an address.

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

1. **A Route Handler on Vercel runs the clean-up. A daily GitHub workflow only `POST`s to it.** The
   workflow has no checkout, no install and one secret: the bearer that the route checks. Neither the
   Clerk key nor an address ever reaches GitHub.
2. **The route's public answer is `{ ok, mode, cutoff }` and nothing else.** The public log and
   the failure issue carry the mode, the cutoff date and pass or fail, never a count and never which
   check failed (§ D4). The counts go only to Vercel's private log; which check failed goes there
   and to Sentry, as fixed text.
3. **The waitlist clean-up** (§ D2):
   - It removes every `pending` waitlist entry created before the current 30-day boundary. It
     deletes and never rejects, and it reads the removal back.
   - It fails when a non-pending entry from before the boundary exists, so a person removes it.
   - It fails when an entry should have been removed more than 2 days ago.
4. **Admissions: the route counts and reminds. A person still deletes** (§ Needs a decision Q1,
   recommendation A):
   - when an admission is due for its purge, the route sends a private Sentry reminder, with fixed
     text and no count;
   - when one has been due for more than 9 days, the run fails.
     The route has no admissions delete path.
5. **A red run opens or comments on one issue.** It uses the existing `open-or-comment-issue.sh`,
   with fixed text and a run link. **A run that never happens is caught too:** the route checks in to
   a Sentry cron monitor (if the plan has it; M3), or else a second workflow that fails when the
   job has had no green run in 3 days (§ D4).
6. **PR 1 deletes nothing:** a committed `WAITLIST_PURGE_APPLIES = false` holds, and a test pins it.
   PR 2 flips it in the same commit as the notice, the inventory and the runbook. That happens after
   the maintainer has watched at least one green dry run.
7. **The docs ride with each PR** (§ D6). PR 1 carries the trigger secret's SECURITY.md entry and
   its inventory §7 line. PR 2 carries the retention wording.

## What the installed Clerk SDK offers (confirmed, as the row asks)

`@clerk/nextjs` 7.11.0 pins `@clerk/backend` 3.36.0 (`pnpm-lock.yaml`). Its `WaitlistEntryAPI`
(`dist/api/endpoints/WaitlistEntryApi.d.ts`, read on 3.33.1, the copy installed in the main
checkout) offers the following. PR 1 re-reads it on 3.36.0 and records any difference.

- `list({ status, orderBy, limit, offset, query })`, paginated and newest first by default.
  `WaitlistEntryStatus` is `'pending' | 'invited' | 'completed' | 'rejected'`. An entry carries an
  `invitation` field.
- `delete(id)`: **"Deletes the given pending waitlist entry."** Only `pending` is named.
- `reject(id)`, which keeps the entry, and its address, at Clerk. **The route never calls it.**
- `invite(id)`, which makes an `invited` entry. That is a real state, so § D2 handles it.

The route calls these through the app's own Clerk client (`clerkClient()`), so it uses the
installed SDK. No second copy of the wire format exists. What `delete` does to a non-pending entry,
and whether the dashboard's "remove" is the same call, are not in the types. Step M1 reads that on
the instance, privately.

## Decisions

Each one answers one of the row's open questions. A recommendation that changes the notice or a
recorded rule is listed again under § Needs a decision. Nothing that depends on it is built until it
is answered.

### D1. Where it runs: a Route Handler on Vercel, started by a scheduled GitHub workflow

**The clean-up runs in the app.** The route is `apps/web/app/api/scheduled/purge/route.ts`, on the
Node runtime. GitHub Actions only starts it. The workflow is `.github/workflows/scheduled-purge.yml`,
and it is the app's scheduler. `DEL-1`'s erase job and `PRIV-3`'s purge window `N` will add their own
`POST` to it later, so the row's "one scheduler rather than three" holds.

|                    | A route on Vercel, POSTed by Actions (chosen)                                                                    | Everything on Actions (round 1's draft, withdrawn)                                 | A Vercel cron alone                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------- |
| The Clerk key      | Stays on Vercel, where it already is                                                                             | Copied to GitHub. It is unscoped: it reads every account's email, name and picture | Stays on Vercel                               |
| Waitlist addresses | Never leave Vercel; the route keeps only `{ id, createdAt, status }`                                             | Cross GitHub's runners about 30 times each to be deleted once                      | Never leave Vercel                            |
| Admissions         | A count through a server-only DAL module; no delete path (Q1 A)                                                  | A new database role and a credential on GitHub                                     | Same as chosen                                |
| Reachability       | A public path guarded by one bearer. A leaked bearer can do one thing: run a clean-up that is already due, early | Nothing listens                                                                    | A public path guarded by Vercel's cron secret |
| Failure reaches us | The existing pattern: a red run opens one issue (`signin-drift.yml`), plus a private Sentry check-in             | The issue only                                                                     | Nothing, until Sentry cron monitors are wired |
| What GitHub holds  | One secret that can only trigger the route. No personal data                                                     | A production key and a database credential                                         | Nothing                                       |
| Logs               | Public: booleans and dates. Private: counts, on Vercel                                                           | Public, so counts and timing would show (privacy P1-3)                             | Private                                       |

A Vercel cron alone would also work. It is not chosen because a red run would reach no one until
Sentry's cron monitors are on the plan (M3), and the repo already has a pattern for failures: the
issue. The trigger costs one secret that can only start the route.

**The route** (PR 1):

- **Node runtime, `POST` only, `dynamic`, never cached.** It is not under the sign-in gate (the
  proxy enforces nothing, `apps/web/proxy.ts:31`). It checks its own bearer:
  - the compare is constant-time over a fixed length;
  - the bearer travels in a custom header, `x-purge-trigger`, not `Authorization`, which Clerk's
    middleware parses on every path the proxy matches (security round 2);
  - after the compare and before the body is parsed, a limiter of its own runs: a new policy const in
    `lib/rate-limit.ts`, keyed on a fixed id, allowing a dispatch after the scheduled run (about 4 an
    hour). Like the app's other limiters it fails open when Upstash is unreachable, so the bearer is
    the control and the limiter only slows a leaked one;
  - it **fails closed** with `503` and fixed text when `PURGE_TRIGGER_SECRET` is unset, and with
    `401` and fixed text on a wrong one.
- **Input:** an optional JSON body `{ "dryRun": true }`, zod-validated. It can only reduce what the
  route does. Any other key, or any other value, is a `400`. Nothing else in the request is read.
- **What it may do is decided by the deployed code,** not by the caller. The waitlist half applies
  only when the committed constant `WAITLIST_PURGE_APPLIES` is `true` and the body is not
  `dryRun`. A re-run of an old workflow run after a revert only `POST`s, so it does what the code
  deployed then does (Codex rollback P1).
- **The answer** is `200` with `ok`, `mode` (`dry` or `apply`) and `cutoff` (an ISO date), and
  nothing else. On any failure it is `500` with the same three keys and `ok: false`. The checks
  behind `ok` (read-back clean, nothing overdue, no non-pending entry, admissions not overdue) and
  the counts go to one private Vercel log line, and the failed check's name to Sentry as fixed text,
  never to the answer (privacy round 2).
  A due admission is not a check: it is normal, so it never makes `ok` false, and it reaches only
  the Sentry reminder. A thrown error is caught at the top, answered with fixed text, and reported
  to Sentry with no message from Clerk or the database (§ D4).

**The workflow** (PR 1):

```yaml
on:
  schedule:
    - cron: '17 0 * * *'   # daily, 00:17 UTC: just after the boundary, off the hour
  workflow_dispatch:
    inputs:
      dry_run: { type: boolean, default: true }
permissions: {}
concurrency:
  group: scheduled-purge-${{ github.event_name }}   # a dispatch never cancels or queues behind a schedule
  cancel-in-progress: false

jobs:
  trigger:
    if: github.ref == 'refs/heads/main'
    environment: Scheduled purge            # one secret: PURGE_TRIGGER_SECRET
    permissions: {}
    timeout-minutes: 10
    steps:
      - run: curl -sS --fail-with-body -X POST "$URL" -H "x-purge-trigger: $SECRET" ...
        # URL is committed (the production origin); the body is {"dryRun":true} when dispatched dry.
        # The step parses the fixed JSON and exits non-zero unless ok is true.
  report:
    needs: [trigger]
    if: "!cancelled() && needs.trigger.result == 'failure'"
    permissions: { contents: read, issues: write }   # checkout without persisted credentials, as signin-drift.yml
    concurrency: { group: scheduled-purge-report, cancel-in-progress: false }
    steps: sparse checkout of .github/scripts/open-or-comment-issue.sh; fixed-text body + run URL
```

- **No checkout and no install in `trigger`.** The secret sits beside `curl` and nothing else.
- **`main` only, in both places** (Codex P1, security P2). Each job checks that the ref is `main`,
  so a run from another branch is skipped. The environment's deployment branches are set to
  "Selected branches and tags", with one branch rule, `main`, and no tag rule (M2). The job's check
  skips before the environment is evaluated, so M4 proves the environment rule by reading it back.
- **Daily**, so a dropped or delayed run costs a day and the next run catches up.
- ⚠️ **GitHub disables a schedule after 60 days with no repository activity.** The dead-man check
  (§ D4) catches it.

### D2. What it may delete

**Admissions: nothing** (Q1, option A). The route counts admissions through 2w's exported count
functions (§ What this asks of the admit correction):

- **due** is 2w's purge predicate, evaluated with the run's one `now`;
- **overdue** is due for more than 9 days (K13's weekly run, plus slack).

Due sends the private Sentry reminder. Overdue fails the run. The purge itself stays the
operator's: they run 2w's correction after the consent-form check, as K13 and the runbook say
today. Under option A, 2w's own purge still handles the Clerk invitation, so an invitation cannot
be stranded by a database-only delete (correctness P1-7).

**The waitlist: the every-30-days step, unchanged in meaning, with no stored state.**

- **The boundary** is 00:00 UTC on each day whose day number since 1970-01-01 is a multiple of 30.
  The cron runs at 00:17 UTC, so an entry created just before the boundary waits at most 30 days and
  17 minutes, plus any schedule delay (privacy P2-8).
- **Each run** deletes every `pending` entry created before the most recent boundary:
  - it lists entries with no status filter, oldest first (`orderBy: '+created_at'`), a page at a
    time, so a non-pending entry before the boundary is seen too (security round 2);
  - it stops at the first entry with `createdAt >= boundary`, so on 29 days in 30 it reads one entry
    and deletes nothing (privacy P1-6);
  - it collects the ids first, then deletes, so no page shifts under it (correctness P1-3);
  - it never passes `query`, which filters by address.
- **Per-item results:**
  - a `404` counts as already gone;
  - a `429` backs off once, as Clerk's `Retry-After` says, then counts as a failure;
  - any other failure is counted, the run carries on, and it fails at the end.
- **Every entry is parsed before anything is decided** (security round 2). A zod schema requires
  `id` non-empty, `status` one of the four, and `createdAt` a finite integer between 2024-01-01 and
  now plus 1 day. One entry that fails stops the run before any delete. A dropped or renamed field
  leaves `createdAt` `undefined` or `NaN`, which compares false with everything, the stop condition
  included; the parse makes that a stop, not "delete everything".
- **Read-back, after apply only:** the attempted ids, and the due set listed again. It fails if
  anything is still there.
- **Overdue** means a `pending` entry from before the _current_ boundary, found by a run more than 2
  days after that boundary (privacy P1-5). The run still deletes it, then fails, so the issue says a
  run was missed. Round 1's draft measured from the previous boundary, which waited about 30 days.
- **Non-pending entries fail the run** (privacy P1-4). An entry from before the boundary whose
  status is not `pending` is not touched; the run fails with `nonPendingOverdue`. Such an entry is
  `invited` (the dashboard's Invite), `completed` or `rejected`. An entry with a non-null
  `invitation` is treated the same way. A person removes it by hand, and the inventory keeps ⚠️ for
  it.
- **Removal when an invitation goes out** and **removal on request** stay the operator's, as the
  runbook says (steps 1 and 3). The inventory keeps ⚠️ for both.
- **One constant module** in `packages/shared`, `purge.ts`, holds the cycle (30), the grace (2 days
  for the waitlist, 9 for admissions), the plausibility floor and `WAITLIST_PURGE_APPLIES`. The
  route, the tests and the workflow's documentation all import or cite it.

The alternative the row names, removing each entry once it is 30 days old, holds most entries
longer (about 30 days each, against an average of 15). It also changes the notice, so it is not
proposed.

### D3. What it runs with

- **The route uses what Vercel already holds:**
  - the app's Clerk client (`CLERK_SECRET_KEY`), for the waitlist;
  - the app's runtime database role, for the admissions count.
    No new key, role or credential exists anywhere.
- **The admissions count is a server-only DAL module,** `apps/web/lib/dal/scheduled-purge.ts`. It
  is listed in `scoped.test.ts`'s `ALLOWED_UNSCOPED` with its reason: a count across households,
  returning two booleans (due, overdue), with no row and no address. It calls 2w's count functions. It never
  selects `email`.
- **One new secret, `PURGE_TRIGGER_SECRET`,** sits in two places: Vercel's production environment,
  and GitHub's `Scheduled purge` environment. It is generated, at least 32 bytes and random (M2). It
  is validated in `lib/env.ts` as optional; the route fails closed without it.
- **Rotation:** set the new value in both places, then redeploy. The runbook's setup section says
  how.
- **Residual, stated:** someone holding the bearer can make the route run early (the limiter fails
  open, so it slows this but does not bound it). Early means:
  - it deletes waitlist entries that are already due;
  - it counts admissions;
  - it cannot delete an admission, read an address, or choose what to delete.

### D4. Dry run, record and failure

- **Dry by default, apply only in code** (security P1-2, correctness P1-1). PR 1 commits
  `WAITLIST_PURGE_APPLIES = false`, and a test pins it. PR 2 flips it in the same commit as the
  notice, the inventory and the runbook. A dispatch with `dry_run: true` sends `{ "dryRun": true }`,
  which can only make a run dry.
- **Nothing countable is public** (privacy P1-3):
  - The route's answer, the workflow log and the issue carry only pass or fail, the mode and the
    cutoff date. There are no found, deleted or by-status numbers, no "some" or "none", and no word
    of which check failed. A due admission is not a failure.
  - The `curl` step's duration grows with the deletes on a boundary day, a coarse 30-day signal. It
    is accepted and named in §8's run-record row.
  - Counts go to Vercel's runtime log, which is private, as one fixed-shape line of numbers.
  - The maintainer checks the first apply against Clerk's dashboard, privately (M4).
- **No address, anywhere:**
  - The route maps each entry to `{ id, createdAt, status, hasInvitation }` as it is read, and drops
    the rest.
  - A Clerk error is reported by HTTP status and Clerk's error `code` only, never its message or
    body: a lookup or duplicate error can carry the address.
  - The top-level handler catches everything and answers fixed text. It sends Sentry a fixed message
    and the error's class name only, with no `cause`, `message` or stack-frame variables.
- **The private reminder** for a due admission is a Sentry message with fixed text ("An admission
  is due for its purge: run the consent-form check, then the purge"), no count, no id. A grouped
  Sentry issue may notify only once, so M3 records an alert rule that notifies on every event. Sentry
  is already a processor (inventory §7), and it is private. A red run's detail goes to Sentry the
  same way, as fixed text naming the failed check.
- **A failed run reaches a person:** the `report` job opens or comments on one issue, "Scheduled
  purge failed", with fixed text and the run link. It reuses the `signin-drift.yml` pattern and
  script.
- **A run that never happens reaches a person** (privacy P1-5):
  - The route checks in to a Sentry cron monitor, `scheduled-purge`, at every run, with a daily
    schedule and a 2-day margin. A disabled workflow, GitHub's 60-day schedule disable, or a lost
    secret then alerts privately.
  - If Sentry Crons is not on the account's plan (M3), the fallback is a second scheduled workflow
    with `actions: read` that fails, and opens the same issue, when `scheduled-purge` has no green run
    in 3 days (privacy round 2). The runbook's monthly line stays as a backstop.
  - The runbook's pause step says that pausing returns both clean-ups to by hand.

### D5. Clerk's side

- **Invitations are not touched.** A Clerk invitation and its copy of the address are 2w's (spec
  § Delta 4: "invitation retention, revocation and cleanup"). If 2w decides on a scheduled
  revocation, it becomes another `POST` from this workflow then, with its own review.
- **Delete, never reject; read back** (D2).
- **The inventory's two ⏳ items stay open.** §8 asks what Clerk keeps after a waitlist entry is
  removed; §7 asks how long an invitation is kept. Automation answers neither.

### D6. The docs, PR by PR

**PR 1.** From its first dispatch the route processes addresses in memory, writes a private count
line, sends Sentry a reminder and a check-in, and publishes a run record, so these land in PR 1:

- **SECURITY.md → "CI / Actions secrets":** `PURGE_TRIGGER_SECRET`, what it can do (D3's residual)
  and how it is rotated.
- **Inventory §7:**
  - Vercel's row gains "the scheduled clean-up reads waitlist entries through the app's Clerk
    client and keeps no address";
  - GitHub's row says it holds one trigger secret and the public run record;
  - Sentry's row gains the fixed-text reminder, the failed check's fixed-text name and the cron
    check-in, none with personal data or a count,
    and `notice.md:197`'s "error reports" is checked against them;
  - "the route writes no address to disk or a log" (privacy P2-7).
- **Inventory §8:** a row for the run record (pass or fail, a mode, a date and the step's duration;
  public; the log's retention; issues are permanent), and the Vercel-logs row notes the private
  count line.
- The inventory lines are a hunk of the erasure lane's (the board's privacy-docs rule).
- **AGENTS.md → Review by risk:** the unauthenticated row gains `app/api/scheduled/purge/route.ts`.

**PR 2** (apply on). The proposed wording, for the maintainer's approval at PR 2:

- **A waitlist entry:** "Held by Clerk. Removed when your invitation goes out. Otherwise, while it
  is still waiting, at a daily automatic clean-up once its 30-day cycle has passed. Ask to be removed
  sooner and you will be." The prose at `notice.md:110-111` says the same.
- **The email address you were invited at** and **the signed consent form:** unchanged under option
  A ("by hand", with a reminder the notice need not mention). Under G, see Q1.
- **A dated "What changed" entry** for the waitlist wording.
- **Inventory §8:** the waitlist row loses "by hand" for `pending` entries only; ⚠️ stays for
  removal on invite, removal on request and non-pending entries.
- **Runbook:** "Clear the waitlist" step 2 says what the job does and what is still done by hand.
  "Purge expired admissions" gains the Sentry reminder as its trigger.
- All of PR 2's `docs/privacy/` lines are the erasure lane's: its privacy lens reads them, and Q4
  says who carries them.

## Needs a decision

**Q1 (the maintainer). The consent-form step.** The address is the only link to an unused
admission's signed form, so the form check must happen while the address exists.

- **Option A (recommended): the route reminds, a person deletes.**
  - When an admission is due, the route sends the private Sentry reminder.
  - The operator runs 2w's correction after the form check, as K13 and the runbook say today.
  - When one has been due for more than 9 days, the run fails, so a missed reminder still surfaces.
  - Nothing in the notice changes for admissions. The job needs no database credential and no delete
    path.
- **Option G: remind at expiry, delete on schedule.** The route would also delete due admissions
  through 2w's purge. It is not recommended, because it can orphan the signed form, which lists the
  children, while it deletes the least exposed copy of the address. It is safe only with all of these
  (privacy P1-2):
  - 2w's admit runbook labels the Drive file and the email thread with the purge date when the
    admission is issued, not at expiry (a date, no address);
  - a monthly sweep deletes anything labelled with a past date that is not a household's form, covers
    the mailbox thread, defaults to keep when unclear, and records its date in the ops notes;
  - the form is deleted on or after the purge date, never before;
  - the exact sentences for `notice.md:117-119`, `:201`, `:250` and inventory §8 state a bound the
    process can keep, such as "within a month after the address".
    Even then, G's automatic delete removes one of four copies. The address also stays at Clerk (the
    invitation), in the mailbox and on the form.

**Q2 (the admit correction's plan, chunk 2w).** The asks in § What this asks of the admit
correction. None blocks this plan's merge; each blocks PR 1.

**Q3: withdrawn.** It asked whether counts may be public. D4 answers it: no count is public.

**Q4 (the desk). Who builds PR 1 and PR 2.** Recommended: the erasure lane builds both. It owns
`docs/privacy/` (PR 2) and the runbook's deletion sections, and `PRIV-3`'s purge window `N` will
join the same workflow. PR 1 waits for 2w's admit correction either way.

## What this asks of the admit correction (chunk 2w)

Recorded here so 2w's plan answers them; this plan decides none of them.

1. **A side-effect-free count module in `packages/db/src`** that the route's DAL can import:
   - `countDue(db, { now })` and `countOverdue(db, { now, graceDays })`;
   - each reads only `expires_at`, `used_at` and `household_id`;
   - it has no Clerk import and returns numbers only.
     `countDue` is the purge's own predicate, exported once and used by both the purge and the count,
     so the two cannot drift (correctness P2-7). Whether an unused **join** admission is in that
     predicate stays 2w's and `INVITE-1`'s question.
2. **Optional:** when `--apply` invites an address, remove that address's `pending` waitlist entry
   in the same run, which would automate runbook step 1. 2w's own plan decides.

## The PRs

| PR        | What                                                                                        | Lenses                                                                                         | Gate                                                                              |
| --------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| This plan | The plan, the Gantt bars, the row's link                                                    | security · privacy · correctness (Opus; privacy on Fable)                                      | Docs; one lens round plus fix-only re-checks                                      |
| PR 1      | The route (dry by constant), the trigger workflow, the count DAL, tests, the PR 1 docs (D6) | security · privacy · correctness; Codex read in round 1 (it writes production once PR 2 lands) | After 2w's admit correction merges; steps M1 to M3 done before its first dispatch |
| PR 2      | `WAITLIST_PURGE_APPLIES = true`; notice, inventory and runbook (D6)                         | privacy · security                                                                             | After one green dry run watched by the maintainer; Q1 answered                    |

### File-by-file (PR 1)

| Path                                                                        | Change     | What and why                                                                                                                                                                      |
| --------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/api/scheduled/purge/route.ts`                                 | NEW        | D1's route: bearer, rate limit, zod body, the two halves, the boolean answer, the top-level catch                                                                                 |
| `apps/web/lib/scheduled-purge/waitlist.ts`                                  | NEW        | D2's waitlist rule through `clerkClient()`: oldest first, stop at the boundary, collect then delete, per-item results, plausibility guard, read-back                              |
| `apps/web/lib/scheduled-purge/report.ts`                                    | NEW        | The one place a run's result is shaped: booleans out, counts to one private log line, a fixed Sentry message                                                                      |
| `apps/web/lib/dal/scheduled-purge.ts`                                       | NEW        | `server-only`; the admissions count through 2w's module; returns two booleans                                                                                                     |
| `apps/web/lib/dal/scoped.test.ts`                                           | EDIT       | `ALLOWED_UNSCOPED` gains the count, with its reason                                                                                                                               |
| `apps/web/app/pages-need-a-session.test.ts`                                 | EDIT       | An exact path list pinned with `toEqual`, and for it a separate regex for the one named bearer helper; never an alternation with the session check (the file's own rule, :85-100) |
| `apps/web/lib/env.ts`                                                       | EDIT       | `PURGE_TRIGGER_SECRET`, optional, at least 32 characters                                                                                                                          |
| `packages/shared/src/purge.ts`                                              | NEW        | The cycle, the graces, the plausibility floor, `WAITLIST_PURGE_APPLIES = false`                                                                                                   |
| `.github/workflows/scheduled-purge.yml`                                     | NEW        | D1's shape; actions SHA-pinned (`actions:check`)                                                                                                                                  |
| `apps/web/**/scheduled-purge*.test.ts`, `packages/shared/src/purge.test.ts` | NEW        | § Test plan                                                                                                                                                                       |
| `.github/SECURITY.md`, `docs/privacy/data-inventory.md` §7–§8, `AGENTS.md`  | EDIT       | D6's PR 1 lines                                                                                                                                                                   |
| `docs/runbooks.md`                                                          | EDIT       | "Set up the scheduled purge" (M1 to M4, rotation, how to pause and what pausing returns to by hand); each clean-up gains one line: the job runs dry until PR 2                    |
| `docs/plan.md`, `docs/roadmap.md`, `docs/changelog/…`                       | EDIT / NEW | Status rides with the work                                                                                                                                                        |

## Test plan

Every test file is a `*.test.ts` under `apps/web` or `packages/shared`, so the suite finds it
(correctness P1-8).

- **Cycle arithmetic** (`purge.test.ts`): a boundary day, the day before and the day after, a leap
  day, UTC midnight on either side. An entry created one millisecond before the boundary is removed;
  one created at the boundary is kept.
- **The pin:** `WAITLIST_PURGE_APPLIES` is `false` (PR 2 changes this assertion in the same commit as
  the notice).
- **The route's door** (the route test, Clerk and the DAL faked):
  - no secret configured gives `503`; a wrong bearer, a bearer of another length, or no header gives
    `401`;
  - a body with any key other than `dryRun`, or `dryRun: false`, gives `400`;
  - `dryRun: true` sends no delete even with the constant forced true;
  - the rate limit refuses the next call.
- **The waitlist rule** (the waitlist test, the Clerk client faked):
  - only `pending` entries before the boundary are deleted;
  - `reject` is never called, and the fake fails the test if it is;
  - the walk stops at the first entry on or after the boundary, and a day with nothing due reads one
    entry;
  - collect-then-delete holds over two pages;
  - a `404` counts as gone; a `429` backs off once; any other failure fails the run at the end;
  - the plausibility guard stops the run before any delete;
  - a non-pending or invitation-carrying entry before the boundary fails the run, untouched; the
    fake honours the `status` filter, so a walk that filters on `pending` goes red;
  - an entry with a missing, `NaN` or string `createdAt`, an unknown status or an empty id stops the
    run before any delete;
  - an overdue entry is deleted and the run fails;
  - a read-back failure fails the run.
- **Admissions:** due sends one Sentry message and passes. Overdue fails. Neither calls a delete;
  there is none to call.
- **Nothing leaks** (the route test). Every fake response and every fake error carries an address,
  in canary forms: a plain address, `%40`, an invitation URL, and a non-JSON `200` whose body starts
  with an address. The test asserts that none of them appears in:
  - the response body;
  - any `console` call;
  - any Sentry call.
    **A probe:** swapping the reporter for a plain `console.log` of the entry turns the test red.
- **The answer's shape:** the response parses against one zod schema with exactly `ok`, `mode` and
  `cutoff`; any extra key fails. Overdue admissions, a non-pending entry and a read-back failure each
  give the same body.
- **The workflow** is read by the security lens. After PR 1 merges, the maintainer dispatches it
  once, dry, from `main`, and once from another branch, which is skipped (M4).

## Risks and rollback

| Risk                                          | Mitigation                                                                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| The bearer leaks                              | It can only run a due clean-up early (the limiter slows it, fails open); rotate it in both places (D3)                   |
| The route is reachable without the secret set | It fails closed (`503`)                                                                                                  |
| An address or a count in public               | `{ ok, mode, cutoff }` only, the shape test, the canary tests, no Clerk text in Sentry                                   |
| A dropped, delayed or stopped schedule        | Daily runs that catch up; overdue fails the run; the Sentry cron check-in, or the 3-day watch workflow                   |
| The route deletes what it should not          | `pending` only, before the boundary, the plausibility guard, read back; admissions are never deleted; PR 1 never applies |
| Clerk's API changes                           | The installed SDK, the plausibility guard, any non-2xx fails the run                                                     |

**Rollback:**

- **Immediate:** disable the workflow in the Actions tab, or unset `PURGE_TRIGGER_SECRET` on Vercel,
  which makes the route answer `503`. Either returns both clean-ups to by hand, and the runbook says
  so.
- **Back to dry:** revert PR 2.

A deleted waitlist entry is not restorable, by design (`OPS-3` never restores one), and the person
can rejoin.

## Out of scope

- Revoking or deleting Clerk invitations (D5; the admit correction's plan).
- Deleting admissions automatically (Q1, option G, if chosen, is its own PR with its own review).
- `DEL-1`'s erase job and `PRIV-3`'s purge window `N` (they join this workflow later).
- `SEC-5b`'s scheduled audit (it may reuse the failure issue pattern; no change here).
- Changing the 30-day rules themselves.

## Owed by the maintainer

None before this plan merges. Before PR 1's first dispatch, each step exactly, none by a Claude
session:

- **M1. Clerk, the production instance, read-only:** Dashboard → Waitlist. Record **in the ops
  notes, not the PR** (privacy P1-3) the count of entries by status, and whether an `invited` or
  `rejected` entry shows a "remove" action. Expected: entries are `pending` only, or the action
  exists. **If neither holds** (a non-pending entry that cannot be removed), PR 1 stops before it is
  built and asks the maintainer. Otherwise that one entry would turn every run red for good. The
  likely answer is that the route counts such entries privately and passes, and the notice keeps
  "by hand" for them.
- **M2. The trigger secret:**
  - generate 32 random bytes;
  - put them into Vercel → the project → Settings → Environment Variables → Production →
    `PURGE_TRIGGER_SECRET`;
  - put the same value into GitHub → Settings → Environments → a new `Scheduled purge` → secret
    `PURGE_TRIGGER_SECRET`;
  - set that environment's deployment branches to "Selected branches and tags", with one branch rule
    `main` and no tag rule, and no required reviewers (the job is unattended).
    Expected: M4's dispatch passes.
- **M3. Sentry, read-only:** is Crons (cron monitors) available on the account's plan? Record yes or
  no in the PR. If no, PR 1 drops the check-in and builds D4's 3-day watch workflow instead. Either
  way, record the alert rule that notifies on every reminder event, not only the first (D4).
- **M4. After PR 1 merges:**
  - Actions → Scheduled purge → Run workflow from `main`, `dry_run` true. Expected: green, the log
    shows only pass or fail, a mode and a date.
  - Run it once from any other branch. Expected: skipped. Then `gh api
repos/<owner>/<repo>/environments/Scheduled%20purge/deployment-branch-policies`. Expected: one
    policy, `main`, type branch.
  - Compare the dry run's private Vercel log line with Clerk's dashboard.

## Review-response log (adversarial panel)

> Panel cost: round 1, four reads (security, privacy, correctness, Codex); round 2, fix-only re-checks.
> Models: high-stakes privacy · security: Opus, privacy: Fable, correctness: Opus · external: Codex
> ([the policy](../../.claude/skills/README.md#when-a-lens-runs-on-fable))

**Round 1** (head b2048762). P0 1 · P1 32 held · 1 rejected. Most of the findings came from two
choices: putting the Clerk key and the waitlist addresses on GitHub, and Option G. The revision
changes both, so many findings become moot by design rather than by patching. Each one is still
listed. The full verdicts are in the PR comment "Verdicts, round 1".

| Finding                                                                               | Verdict        | Where it lands                                                                           |
| ------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------- |
| Privacy P0-1, GitHub gets addresses and the key before the docs say so                | **holds (P0)** | D1 (nothing personal reaches GitHub) + D6 (PR 1's docs)                                  |
| Security P1-1, the key's real blast radius                                            | holds          | D1, D3                                                                                   |
| Security P1-2 / correctness P1-1, delete unless `--dry-run`                           | holds          | D4: dry by committed constant                                                            |
| Security P1-3, no secret register entry until PR 2                                    | holds          | D6: PR 1                                                                                 |
| Codex P0-1, a database password in Neon's history                                     | holds at P1    | Moot: no database role (D3)                                                              |
| Codex P0-2, the "host pin" is a not-preview check                                     | holds at P1    | Moot: no database credential leaves Vercel                                               |
| Codex P0-3 / privacy P1-2, Option G orphans the form                                  | holds at P1    | Q1: A recommended; G's conditions written in                                             |
| Codex P1, the privilege check; security P2-4; correctness P2-1                        | holds          | Moot (D3)                                                                                |
| Codex P1, the grant fits one SQL shape; the credential can delete live invitations    | holds          | Moot; the predicate stays 2w's, exported once (asks, 1)                                  |
| Codex P1, the full-instance Clerk key                                                 | holds          | D1                                                                                       |
| Codex P1 / security P2, "main only" is ambiguous                                      | holds          | D1: both checks; M2's exact setting; M4's read-back                                      |
| Codex P1, rollback and re-runs                                                        | holds          | D1, D4: the deployed code decides                                                        |
| Codex P1 / correctness P1-4 / privacy P1-5, overdue blind for ~30 days; a stopped job | holds          | D2 (current boundary + 2 days), D4 (Sentry check-in)                                     |
| Codex P1 / privacy P1-4, pending-only against the notice                              | holds          | D2 (non-pending fails the run), D6 (⚠️ kept)                                             |
| Codex P1 / correctness P1-2, the wire format and the SDK pin                          | holds          | Moot: the installed SDK; the plausibility guard stays                                    |
| Codex P1 / security P2 / privacy P2-9, the reporter can be bypassed                   | holds          | D4 (top-level catch, fixed text), § Test plan (canaries, probe)                          |
| Codex P1, PR 1 processes addresses before the docs                                    | holds          | D6: PR 1's docs                                                                          |
| Codex P1 / correctness P1-8, tests not discovered                                     | holds          | § Test plan: `*.test.ts` only                                                            |
| Codex P1, the two-PR gate is undecided                                                | holds          | D4, Q1                                                                                   |
| Correctness P1-3, offset paging while deleting                                        | holds          | D2: collect, then delete                                                                 |
| Correctness P1-5, the admissions overdue check goes red under A                       | holds          | D2: due reminds, overdue (due + 9 days) fails                                            |
| Correctness P1-6, the asks of 2w are too thin                                         | holds          | Asks rewritten (1)                                                                       |
| Correctness P1-7, a database-only purge strands the invitation                        | holds          | Moot under A (D2)                                                                        |
| Privacy P1-3, counts and event-triggered issues in public                             | holds          | D4; M1's counts go to the ops notes                                                      |
| Privacy P1-6, minimisation, and whether it is avoidable                               | holds          | D1, D2 (stop at the boundary)                                                            |
| Correctness P2-10, the chart edit breaks "Who edits the chart"                        | **rejected**   | This lane owns the contract, which the rule names as the chart's editor; `pg1` is `crit` |
| Every other P2                                                                        | held at P2     | One-liners fixed here (cron hour, timeouts, wording); the rest are Tech-Debt rows        |

**Round 2** (head 60a28145), fix-only: privacy (Fable) on P0-1 and its P1s, security (Opus) on the
rest. P0-1, P1-2, P1-4 (the docs), P1-5 and P1-6 closed; every security, correctness and Codex P1
landed except the two below. Four P1s held and are fixed here:

| Finding                                                                                                                                                           | Verdict                           | Where it lands                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------- |
| Privacy P1-3 still open: `admissionsDue` in the public answer dates one family's invite                                                                           | holds                             | Acceptance 2, D1, D4: the public answer is `{ ok, mode, cutoff }`; a due admission is not a failure |
| Privacy (new): Sentry, the run record and the count line start in PR 1, documented in PR 2                                                                        | holds                             | D6: all move to PR 1                                                                                |
| Security: a `pending`-filtered walk can never see a non-pending entry                                                                                             | holds                             | D2: no status filter; the fake honours the filter                                                   |
| Security (new): a missing `createdAt` passes the plausibility guard                                                                                               | holds                             | D2: every entry zod-parsed first; test vectors                                                      |
| Security P2s: M4's "denied" is "skipped"; `report`'s permissions; the `Authorization` header; the limiter's key and fail-open; the session-test exemption's shape | held at P2, fixed (one line each) | D1, D3, M4, § File-by-file                                                                          |
| Privacy P2s: P1-5's fallback without Crons; the one-issue fingerprint; the step's duration                                                                        | held at P2, fixed                 | D4, D6                                                                                              |
| Privacy P2s: G's notice sentences are named, not shown; the sweep has no owner; the calendar-only option is not weighed                                           | held at P2                        | Tech-Debt rows; Q1 answers G's at PR 2 if chosen                                                    |
