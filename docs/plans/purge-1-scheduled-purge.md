# PURGE-1 — the waitlist and unused invitations are cleared on a schedule, not by hand

> Backlog: [plan.md](../plan.md#purge-1) row PURGE-1. Branch (this refresh):
> `docs/purge-1-plan-refresh`; the first version was `docs/purge-1-scheduled-purge-plan` (#1042).
> Milestone: [beta-1](../milestones/beta-1.md) → the Gantt's `pg1` bar, after "Invite family 1".
>
> **Refreshed 2026-12-23**, as this plan's 2026-12-16 note asked ("before PR 1 is built, this plan
> is re-read for what of the waitlist half it still carries"). Four records changed what the job is:
>
> - **The waitlist half is not built** _(maintainer, 2026-12-16;
>   [G1 spec § Delta 9](../specs/beta-1-g1-first-invited-family.md) item 6)_. PR 2 is dropped. The
>   entries from before the waitlist closed are cleared once, by hand.
> - **Unused admissions follow option A** (the same item): the job reminds, and a person deletes.
> - **No signed consent form exists** _(maintainer, 2026-12-16; § Delta 10)_, so the form check
>   leaves the purge. The mailbox check stays (runbooks.md → "Purge expired admissions", step 1).
> - **Sentry Crons is on the account** _(maintainer, 2026-12-13, the M3 answer)_.
>
> What is left is a daily check that counts two numbers and tells a person. It deletes nothing and
> calls nothing at Clerk. The first version's reason for a GitHub trigger was that a failed run would
> otherwise reach no one until Sentry Crons was confirmed. Sentry Crons is now confirmed, so § D1
> moves the trigger to a Vercel cron job: GitHub holds nothing, and there is no public run record.
> The 2026-12-11 design and its two review rounds are kept below the new round.
>
> **No Claude session connects to production, to Clerk's production instance, to Sentry or to
> Vercel's dashboard.** Every production step is the maintainer's (§ Owed by the maintainer).
>
> _Roadmap alignment (2026-12-23): advances `PURGE-1`, now after the invite (G1 spec § Delta 9 item
> 6). It retires `MANUAL-1` row B2's calendar reminder for unused admissions
> ([manual-1](../specs/manual-1-what-is-still-done-by-hand.md), the stopgaps table). `DEL-1`'s day-7
> erase stays the operator's in Beta 1 (§ Delta 9 item 2); automating it is the Pilot's, and its
> plan decides whether it reuses this scheduler (§ D5). `PRIV-3` item 2's purge window `N` is in the
> same position. `SEC-5b` asks how a failed scheduled run reaches a person; § D4 answers that for this
> job only. Nothing here touches identity or the household scope (two counts across every
> household, no id), so `ID-1`'s keep-open items are untouched. The private roadmap was not read for
> this refresh; the public rows above are the whole check._

## Goal

An unused admission (an invited adult's email address, held until they set up their household) is
deleted at a weekly clean-up, by hand, once 30 days have passed since it expired (notice "How long we
keep it"; [data inventory](../privacy/data-inventory.md) §8; runbooks.md → "Purge expired
admissions"). Today a calendar reminder is all that keeps that promise. If the reminder is missed,
the address is kept longer than the notice says, and nothing tells anyone.

This plan replaces the calendar with a daily check that:

- tells the maintainer, privately, when an admission is due for its purge;
- raises an alert when one has been due for more than 9 days, so a missed week is found;
- raises an alert when the check itself fails or stops running;
- deletes nothing, never sees an address, and reports no count anywhere.

The purge itself stays the operator's `admit --purge`, after the mailbox check, exactly as the
runbook says today.

## Acceptance

**Verbatim, from [plan.md](../plan.md#purge-1) row PURGE-1** (its title, its decision, and the
2026-12-16 change):

> **PURGE-1 — the waitlist and unused invitations are cleared on a schedule, not by hand.**
>
> - **Decided** _(maintainer, 2026-12-11)_: the scheduled parts of the two clean-ups become a job.
>   Nothing else is decided.
> - ⚠️ _Changed 2026-12-16 (maintainer):_ off the invite's path. PR 1, the scheduler, is built after
>   the invite. Open item 3 (the plan's Q1) is option A: the job reminds and a person deletes.
>   Until PR 1 ships, unused admissions are a calendar reminder.

The waitlist's scheduled part is not built (§ Delta 9 item 6). So the job's scheduled part is the
admissions reminder alone.

**Done when (PR 1):**

1. **A Vercel cron job calls one Route Handler once a day.** `apps/web/vercel.json` gains one `crons`
   entry. The route answers `GET` only, and only to `Authorization: Bearer <CRON_SECRET>`.
2. **The route reads two numbers and nothing else:** `countDue` and `countOverdue` from
   `packages/db/src/queries/setup/purge.ts` (on `main` since #1114). They count with the same predicate
   that `admit --purge` deletes by, so the reminder and the purge cannot drift. No address, id or
   row leaves the database.
3. **Due sends a private reminder.** When at least one admission is due, a Sentry message with
   fixed text is sent: no count, no id, no date.
4. **Overdue fails the run.** When at least one has been due for more than
   `ADMISSION_OVERDUE_GRACE_DAYS` (9) days, the run's Sentry cron check-in is `error`, and a fixed-text
   Sentry message says so.
5. **A run that fails or never happens raises an alert.** The route checks in to a Sentry cron monitor
   on every authorized run. Sentry alerts on a missed check-in, an `error` check-in and a timeout.
6. **The public answer is `{ "ok": boolean }` and nothing else,** and nothing about a run is public:
   no workflow, no issue, no log on GitHub.
7. **The docs ride with PR 1** (§ D6): SECURITY.md, inventory §7–§8, AGENTS.md, the runbook, and
   `MANUAL-1` row B2.

## Decisions

### D1. Where it runs: a Vercel cron job calls a Route Handler in the app

|                           | **A Vercel cron job (chosen)**                                                                              | A GitHub workflow that `POST`s to the route (the 2026-12-11 plan)                                                         | Vercel Schedules (beta)                                                                                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where the secret is       | Vercel's production environment only                                                                        | Vercel and a GitHub environment                                                                                           | Vercel only. A function target has no public URL at all                                                                                                                               |
| What is public            | Nothing                                                                                                     | Every run's log, and an issue on each failure, on a public repo                                                           | Nothing                                                                                                                                                                               |
| A failed or missing run   | Sentry's cron monitor (M3: on the account)                                                                  | An issue, plus the same monitor                                                                                           | The same monitor                                                                                                                                                                      |
| What a PR to it waits for | The lenses. `vercel.json` is not a verifier path                                                            | `.github/workflows/**` is a verifier path (`.github/verifier-paths`), so every new run on the PR waits for the maintainer | The lenses                                                                                                                                                                            |
| Ways it can stop          | Cron jobs disabled in the dashboard; `CRON_SECRET` unset; the route broken. Each shows as a missed check-in | The same, plus GitHub's 60-day schedule disable                                                                           | The same as chosen                                                                                                                                                                    |
| Maturity                  | Stable. Vercel calls Cron Jobs "a legacy feature [that] will be migrated to Schedules", with no end date    | Stable                                                                                                                    | Beta ("may change during the beta"). A function target needs `@vercel/schedules` and `experimentalTriggers`, and the docs do not say whether it works in a Next.js App Router project |

**Chosen: the Vercel cron job.** The GitHub trigger existed so that a failure would reach a person
before Sentry Crons was confirmed, and to keep the Clerk key off GitHub for the waitlist half. M3
answered the first, and the second half is no longer built. What the GitHub trigger still costs is a
second copy of the secret, a public run record and a verifier path. Schedules' function target would
remove the public URL. It is beta, it needs a new dependency, and its Next.js support is not stated.
Moving to it later changes `vercel.json` and the guard's header check, not the route's logic
(§ Out of scope).

**What Vercel's docs say** (read 2026-12-23, `vercel.com/docs/cron-jobs`, `…/manage-cron-jobs`,
`…/usage-and-pricing`; a platform, so there is no pinned version, and M4 confirms each one on the
real project):

- a cron job is a `GET` to a path on the **production** deployment; cron jobs never run on previews;
- when `CRON_SECRET` is set, Vercel sends it as `Authorization: Bearer <CRON_SECRET>`;
- the schedule is UTC. On Hobby a job runs once a day at most, "within the scheduled UTC hour"; on
  Pro, within the minute;
- a failed invocation is not retried. Two invocations can overlap, and "cron delivery can also
  occasionally invoke the same scheduled run more than once";
- "Disable Cron Jobs" in the dashboard stops every cron job in the project without a deploy;
- Hobby keeps runtime logs for one hour.

**The route** is `apps/web/app/api/scheduled/admissions-check/route.ts`, on the Node runtime:

- **`GET` only.** It reads `request.headers`, so Next 16 runs it at request time and never prerenders
  it (`next/dist/docs/app/getting-started/route-handlers.md`, "Caching": route handlers are not cached
  by default; reading request headers stops prerendering). No `dynamic` export is needed. The test
  pins that the handler file exports no `dynamic = 'force-static'` and no `revalidate`.
- **The guard runs first**, before any database or Sentry call (§ D3).
- **The work:** one `now`, read once; `countDue(db, { now })`; `countOverdue(db, { now, graceDays })`.
  Both are reads through the app's runtime database role, which already reads `admissions` at setup
  (`apps/web/lib/dal/setup/setup.ts`).
- **The answer:** `200 { "ok": true }` when nothing is overdue, `500 { "ok": false }` when something
  is overdue or anything threw. Due alone is normal, so it answers `ok: true`.
- **Every error is caught at the top,** answered with the same fixed body, and reported to Sentry by
  the error's class name only: no `message`, no `cause`. A database error can quote a value.

**The proxy is unchanged.** Its matcher covers `/api` (`apps/web/proxy.ts:302-340`), so
`clerkMiddleware()` sees the cron request's `Authorization` header. Read at `@clerk/backend` 3.37.0
(`dist/chunk-3OUNON3C.mjs`):

- `authenticateRequestWithTokenInHeader` (≈ line 7881) sends a header token that is not a JWT and
  has no machine-token prefix (`MACHINE_TOKEN_PREFIXES`, ≈ line 2036) to `verifyToken`;
- a failed verify goes to `handleSessionTokenError` (≈ line 8068), which answers signed out, and the
  request carries on to the handler;
- the route never calls `auth()`, so a signed-out state changes nothing.

_Unverified:_ that `verifyToken` rejects a non-JWT before it fetches any key, so the secret never
leaves in a Clerk request. The security lens reads it. M4's first run is the end-to-end probe.
`CRON_SECRET` is generated as hex (§ D3), so it can never look like a JWT (no `.`) or carry a
machine-token prefix (`mt_`, `oat_`, `ak_`: hex has no `_`).

**Excluding the route from the matcher was weighed and rejected.** `proxy.test.ts` pins the
matcher's shape, and the comment above the matcher records why it stays wide (SEC-1). An exclusion
for one route is a new hole for any request shaped to match it.

### D2. What it may delete: nothing

- **Admissions: nothing** (option A, § Delta 9 item 6). The route has no delete path to call. The
  operator runs `admit --purge` after the mailbox check (runbooks.md → "Purge expired admissions",
  steps 1 and 2). `--purge` also deletes each due address's Clerk invitations.
- **Why a person still deletes, now that no form exists.** Step 1 asks whether the person set up a
  household from any other address, and the answer decides whether their invitation messages stay in
  the mailbox. That check reads the address and the mailbox, and it ends in a judgement ("if it is
  still unclear, keep them and ask the maintainer"). A job cannot make it. Deleting the admission
  first would remove the only list of which addresses to check. That is option G's flaw from round 1,
  with the mailbox in place of the form.
- **The waitlist: nothing.** Its scheduled half is not built (§ Delta 9 item 6). The runbook's "Clear
  the waitlist" stays by hand, and the notice already says so.
- **Never touched:** any email address, any Clerk object (invitation, user, waitlist entry), any
  household's rows, the mailbox.
- **Join admissions** are counted the same way. `isPurgeDue`'s docblock (`purge.ts`) already decides
  that an unused join admission is due like a create one. G2's join plan owns any change to that
  predicate, and the count follows it automatically.
- **Due and overdue:**
  - **due**: `countDue > 0`, the purge's own predicate at the run's `now`;
  - **overdue**: `countOverdue > 0` with `graceDays = ADMISSION_OVERDUE_GRACE_DAYS`, which is 9: the
    weekly run, plus two days' slack.
  - The constant is new, in `packages/db/src/queries/setup/purge.ts` beside
    `ADMISSION_PURGE_AFTER_DAYS`, exported through `packages/db/src/index.ts` with the counts. The
    runbook cites it by name.

### D3. What it runs with

- **One new secret, `CRON_SECRET`**, in Vercel → the project → Environment Variables →
  **Production only**. That name is Vercel's convention, and Vercel puts it in the header itself.
  It is generated with `openssl rand -hex 32` (64 hex characters).
- **`lib/env.ts`:** `CRON_SECRET: z.string().regex(/^[0-9a-f]{64}$/).optional()`. The schema rejects
  a value that is not hex, rather than a guard failing on it later.
- **The guard,** `apps/web/lib/scheduled/guard.ts` (`server-only`), `authorizeScheduledRequest(request)`:
  - `CRON_SECRET` unset: `503`, fixed text, and no check-in, so the monitor reports a missed run;
  - the header missing, malformed, or not exactly `Bearer <64 hex>`: `401`, fixed text;
  - the compare: `timingSafeEqual` over the SHA-256 digests of the expected and given headers, so the
    lengths are equal and the time does not depend on the secret;
  - nothing about the request is logged, the header included.
- **No rate limiter.** The secret exists only in Vercel's environment, and anyone who can read it
  there already holds the database and Clerk keys. With the secret, a caller can send extra
  reminders and check-ins to Sentry and nothing else: no write, no address, no count. Without it,
  a caller gets a `401` before any database or Sentry call, which costs no more than any public 404.
  The 2026-12-11 limiter guarded a route that deleted waitlist entries; this one deletes nothing.
- **No new database role or grant.** The counts run as the app's runtime role.
- **Rotation:** set a new value in Vercel and redeploy. The next run uses it; one run may answer
  `401` during the switch, and the monitor shows that as an `error`.

### D4. What a run records, and how a failure reaches a person

- **Sentry, private, three things, none with personal data or a count:**
  1. **A cron check-in** on the monitor `admissions-check`: `in_progress` when the guard passes,
     then `ok` or `error`. It is sent with `Sentry.captureCheckIn` (`@sentry/core` 11.26.0,
     `build/types/monitor.d.ts`), with the monitor's config upserted from code: the schedule string
     (§ File-by-file), timezone UTC, a check-in margin of 120 minutes (Hobby runs "within the hour"),
     a max runtime of 5 minutes, and a failure threshold of 1. A check-in carries the slug, the
     status, the duration and the environment.
     _Unverified:_ whether `beforeSend` sees a check-in. Nothing in one is personal, so the scrubber
     is not relied on.
  2. **The reminder,** when due: `captureMessage` at level `warning`, fixed text ("An unused
     admission is due for its purge: run the mailbox check, then admit --purge"), one fixed
     fingerprint.
  3. **The overdue message,** when overdue: the same, at level `error`, with its own fixed text and
     fingerprint.
- **Flushed before the answer.** A Vercel function can freeze once it has answered, so the route
  awaits `Sentry.flush(2000)` before it returns. A flush that times out does not change the answer.
- **The alerts reach the maintainer by email** (M3): the monitor's own alerts (missed, `error`,
  timeout), and an issue alert on the reminder's fingerprint that notifies on every event. A grouped
  Sentry issue notifies once by default, and this one should repeat each day until the purge has run.
- **No count is recorded anywhere,** not even privately. The operator's `admit --purge` dry run
  prints the count when they act. The 2026-12-11 plan's private count line in Vercel's log is
  dropped: nothing reads it, and Hobby keeps it for an hour.
- **Vercel's own record** is private: the dashboard lists each cron invocation and its status code.
- **Duplicates and overlap are harmless.** The route only reads, so a second delivery sends one more
  reminder and one more check-in. A late or missed delivery is caught by the monitor, and the next
  day's run counts again.
- **Previews never run it.** Cron jobs run only on production. A preview has no `CRON_SECRET`, so a
  hand-made request to one answers `503`.

### D5. The scheduler, for the jobs that come later

- **The seam is the guard and one cron entry per job.** `lib/scheduled/guard.ts` holds the secret
  check; `lib/scheduled/check-in.ts` holds the check-in wrapper (in progress, then `ok` or `error`,
  then flush). A later job adds a route under `app/api/scheduled/`, one `crons` entry, and a monitor
  slug. That keeps the row's "one scheduler rather than three".
- ⚠️ **A later job that writes inherits a weaker argument.** This route is safe behind a bearer
  because it deletes nothing. A `DEL-1` erase or a `PRIV-3` window-`N` delete behind the same bearer
  would let anyone holding the secret run it early. That job's plan decides again, with its own
  security lens: a Schedules function target with no public URL, an idempotency key from the
  delivery (`ce-id`), or a second check.
- **Invitations at Clerk are not touched** (D2). If chunk 2w or `INVITE-1` decides on a scheduled
  revocation, it is one of those later jobs.

### D6. The docs in PR 1

- **`.github/SECURITY.md`**, the secrets register: `CRON_SECRET`, where it lives (Vercel production
  only), what it can do (D3), how it is rotated.
- **Data inventory §7**, Sentry's row: the check-in and the two fixed-text messages, with "no personal
  data and no count". Vercel's row: the cron job calls the app; nothing new is held. These are hunks of
  the erasure lane's (the board's privacy-docs rule); `lane/erasure/purge-1-builder` gives that lane
  the build anyway.
- **Data inventory §8**, the admission email's row: its ⚠️ "By hand: nothing enforces it" becomes "By
  hand, with a daily reminder; a purge missed for 9 days raises an alert." The deletion stays by hand.
- **The notice: unchanged.** It says "a weekly clean-up by hand" (`notice.md:280`), which stays true.
  Its Sentry row is checked against the three things in § D4 in PR 1; none is personal data.
- **`AGENTS.md` → Review by risk:** the "anything reachable unauthenticated" row gains
  `app/api/scheduled/**` and `lib/scheduled/guard.ts`.
- **`docs/runbooks.md`:** "Purge expired admissions" opens with its trigger, the Sentry reminder,
  and says what overdue means. A new "Set up the scheduled check" holds M2 to M4, rotation, and how to
  pause (Disable Cron Jobs, or unset `CRON_SECRET`), which returns the reminder to the calendar.
- **`docs/specs/manual-1-what-is-still-done-by-hand.md`:** row B2's calendar reminder is retired.

## Needs a decision

None for the maintainer. The 2026-12-11 plan's Q1 was answered on 2026-12-16 (option A). Its Q2 asks
were answered by chunk 2w (#1114: `countDue`, `countOverdue`; the waitlist ask declined). Its Q4 was
answered by the desk (`lane/erasure/purge-1-builder`: erasure builds PR 1). Moving the trigger from
GitHub to Vercel (D1) reverses a plan decision, not a maintainer record.

## The PRs

| PR           | What                                                                                                | Lenses                                                                        | Gate                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| This refresh | The plan, re-read against the 2026-12-13 and 2026-12-16 records; the row's plan link                | security · privacy · correctness; an external read                            | Docs; one lens round plus fix-only re-checks                                                        |
| PR 1         | The route, the guard, the check-in, the count DAL, the cron entry, the constant, tests, the D6 docs | security · privacy · correctness; an external read (an unauthenticated route) | After "Invite family 1" (§ Delta 9 item 6). M2 and M3 done before it merges; M4 after its first run |

PR 1 is strict: it adds an unauthenticated route, a secret, and a line in `packages/db/src`.

### File-by-file (PR 1)

| Path                                                                                                              | Change     | What and why                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/api/scheduled/admissions-check/route.ts`                                                            | NEW        | `GET`, Node runtime: the guard, the check-in wrapper, the two counts through the DAL, the reminder and overdue messages, `{ ok }`, the top-level catch                                    |
| `apps/web/lib/scheduled/guard.ts`                                                                                 | NEW        | `server-only`; `authorizeScheduledRequest`: `503` unset, `401` wrong, the digest compare (D3)                                                                                             |
| `apps/web/lib/scheduled/check-in.ts`                                                                              | NEW        | `withScheduledCheckIn(slug, run)`: `in_progress`, then `ok` or `error`, the upserted monitor config, `flush`                                                                              |
| `apps/web/lib/scheduled/admissions-check.ts`                                                                      | NEW        | The job's constants: the monitor slug, `ADMISSIONS_CHECK_SCHEDULE = '17 0 * * *'`, the two fixed message texts and their fingerprints                                                     |
| `apps/web/lib/dal/scheduled-admissions.ts`                                                                        | NEW        | `server-only`; `admissionsDueState(now)` → `{ due: boolean, overdue: boolean }` through `countDue` and `countOverdue`. Never selects `email`                                              |
| `apps/web/lib/dal/scoped.test.ts`                                                                                 | EDIT       | `ALLOWED_UNSCOPED` gains the DAL function, with its reason: counts across households, two booleans out, no row and no id                                                                  |
| `apps/web/app/pages-need-a-session.test.ts`                                                                       | EDIT       | An exact list of scheduled routes, pinned with `toEqual`, each required to call `authorizeScheduledRequest(` textually; never an alternation with the session check (the file's own rule) |
| `apps/web/vercel.json`                                                                                            | EDIT       | `"crons": [{ "path": "/api/scheduled/admissions-check", "schedule": "17 0 * * *" }]`                                                                                                      |
| `apps/web/lib/env.ts`                                                                                             | EDIT       | `CRON_SECRET`, optional, 64 lower-case hex characters                                                                                                                                     |
| `packages/db/src/queries/setup/purge.ts`, `src/index.ts`                                                          | EDIT       | `ADMISSION_OVERDUE_GRACE_DAYS = 9`, exported with the counts                                                                                                                              |
| `apps/web/**/scheduled*.test.ts`, `lib/scheduled/*.test.ts`                                                       | NEW        | § Test plan                                                                                                                                                                               |
| `.github/SECURITY.md`, `docs/privacy/data-inventory.md`, `AGENTS.md`, `docs/runbooks.md`, `docs/specs/manual-1-…` | EDIT       | D6                                                                                                                                                                                        |
| `docs/plan.md`, `docs/roadmap.md`, `docs/changelog/…`                                                             | EDIT / NEW | Status rides with the work                                                                                                                                                                |

`vercel.json` cannot import a constant, so a test reads it and pins its one entry's `path` to the
route's folder and its `schedule` to `ADMISSIONS_CHECK_SCHEDULE`, the value the monitor config is
upserted with.

## Test plan

Every test is a `*.test.ts` under `apps/web` or `packages/db`, so the suite finds it.

- **The guard:** unset gives `503`; no header, `Basic …`, `Bearer` with nothing after it, a wrong
  secret, a secret of another length, and the right secret with a trailing space each give `401`;
  the right header passes. The compare goes through `timingSafeEqual` (spied).
- **The order:** with the guard refusing, the DAL, `captureCheckIn` and `captureMessage` are never
  called (spies).
- **The route** (DAL and Sentry faked):
  - nothing due: `200 { ok: true }`, check-ins `in_progress` then `ok`, no message;
  - due, not overdue: `200 { ok: true }`, one `warning` message with the fixed text and fingerprint,
    check-in `ok`;
  - overdue: `500 { ok: false }`, the `error` message, check-in `error`;
  - the DAL throws an error whose message carries an address (`a@example.com`, `a%40example.com`):
    `500 { ok: false }`, check-in `error`, and the address appears in no response, `console` call or
    Sentry call. **A probe:** reporting `err.message` instead of the class name turns this test red;
  - `flush` is awaited before the response resolves;
  - the body parses against one strict zod schema with exactly `ok`.
- **The DAL** (PGlite, the existing fixtures): an unused admission expired 30 days and a moment ago is
  due and not overdue; one expired 40 days ago is both; a used one is neither. The function returns
  booleans only (its type, and a test that the result has exactly two keys).
- **The constants:** `ADMISSION_OVERDUE_GRACE_DAYS` is 9 (a contract pin, the literal once on the
  assertion side), and the `vercel.json` test above.
- **The route file** exports no `dynamic = 'force-static'` and no `revalidate`, and only `GET` and
  `runtime`.

## Risks and rollback

| Risk                                               | Mitigation                                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| The secret leaks                                   | It can send extra reminders and check-ins, nothing else (D3). Rotate it in Vercel                      |
| The route is reachable with no secret set          | It fails closed with `503`, and the monitor reports a missed run                                       |
| An address in Sentry, a log or a response          | The route reads two counts; errors are reported by class name; the canary test and its probe           |
| Cron jobs disabled, a broken deploy, a lost secret | A missed or `error` check-in alerts by email                                                           |
| A missed weekly purge                              | The reminder repeats daily; overdue after 9 days alerts                                                |
| Vercel moves Cron Jobs to Schedules                | The route's logic is unchanged; `vercel.json` and the guard's header check move (§ Out of scope)       |
| Alert fatigue (a daily reminder for a week)        | Accepted: it stops the day the purge runs. A due admission is rare: one per invite that was never used |

**Rollback:** Vercel → Settings → Cron Jobs → Disable Cron Jobs, or unset `CRON_SECRET` (the route
answers `503`, and the monitor alerts until it is paused in Sentry). Either returns the reminder to
the calendar, and the runbook says so. Reverting PR 1 removes the cron entry.

## Out of scope

- Deleting admissions automatically (option G). It is its own plan, if the mailbox check is ever
  automated or dropped.
- The waitlist (§ Delta 9 item 6), and the one-time hand clear of its old entries.
- Revoking Clerk invitations on a schedule (D5).
- `DEL-1`'s erase and `PRIV-3`'s window `N` (D5: each decides with its own plan).
- Moving to Vercel Schedules. When Cron Jobs' migration has a date, or a writing job needs a function
  target, that is its own small PR.
- Changing the 30-day rule or the weekly cadence.

## Owed by the maintainer

None before this refresh merges. For PR 1, each step exactly, none by a Claude session:

- **M2. The secret** (before PR 1 merges): run `openssl rand -hex 32`; put the output into Vercel →
  the project → Settings → Environment Variables → `CRON_SECRET`, **Production** only (not Preview,
  not Development). It takes effect at the next production deployment, which PR 1's merge makes.
- **M3. Sentry** (before PR 1 merges; Crons is on the account, 2026-12-13):
  - after PR 1's first run, the monitor `admissions-check` exists (the route upserts it). Set its
    alert to email the maintainer on a missed check-in, an `error` and a timeout;
  - add an issue alert on the reminder's fingerprint (PR 1 names it) that notifies on **every event**,
    not only the first;
  - record in the PR: "done", and the account's monitor limit if Sentry shows one.
- **M4. After PR 1 merges:**
  - Vercel → the project → Settings → Cron Jobs: the entry `/api/scheduled/admissions-check` is
    listed. If the page offers a manual run, run it; otherwise wait for the next 00:17 UTC run
    (within the hour on Hobby).
  - Sentry → Crons → `admissions-check`: one `ok` check-in.
  - From a terminal: `curl -sS -o /dev/null -w '%{http_code}\n' https://www.mat-plan.dev/api/scheduled/admissions-check`.
    Expected: `401`. The same with `-H 'Authorization: Bearer 00'`: `401`.
  - Record "M4 passed" in the PR, with no count and no address.

## Review-response log (adversarial panel)

### Round 3 (the 2026-12-23 refresh)

_To be filled in by the panel's round._

### Rounds 1 and 2 (the 2026-12-11 plan)

These reviewed the 2026-12-11 design: a GitHub trigger and a waitlist half. The refresh removes the
waitlist half and moves the trigger to Vercel (D1), so many of these rows now describe text that is
gone. They are kept as the record.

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
