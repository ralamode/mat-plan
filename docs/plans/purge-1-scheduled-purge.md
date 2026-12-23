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
keep it", `notice.md:280`; [data inventory](../privacy/data-inventory.md) §8; runbooks.md → "Purge
expired admissions"). Today a calendar reminder is all that keeps that promise. If the reminder is
missed, the address is kept longer than the notice says, and nothing tells anyone.

This plan replaces the calendar with a daily check that:

- tells the maintainer, privately, when an admission is due for its purge;
- raises an alert when one has been due for more than 5 days, before the notice's window closes;
- raises an alert when the check itself fails or stops running;
- deletes nothing, never sees an address, and reports no count anywhere.

The purge itself stays the operator's `admit --purge`, after the mailbox check, exactly as the
runbook says today. The calendar reminder is retired only once the new reminder has been seen to
arrive (§ Owed, M5).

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
   fixed text is sent: no count and no id, only the event's own time.
4. **Overdue fails the run.** When at least one has been due for more than
   `ADMISSION_OVERDUE_GRACE_DAYS` (5) days, the run's Sentry cron check-in is `error`, and a fixed-text
   Sentry message says so.
5. **A run that fails or never happens raises an alert.** A Sentry cron monitor, created by hand before
   PR 1 merges (M3), alerts on a missed check-in, an `error` check-in and a timeout. The route checks
   in on every authorized run.
6. **The public answer is `{ "ok": boolean }` and nothing else,** and nothing about a run is public:
   no workflow, no issue, no log on GitHub.
7. **The docs ride with PR 1** (§ D6), and the calendar reminder stays until M5 records the new one
   working.

## Decisions

### D1. Where it runs: a Vercel cron job calls a Route Handler in the app

|                           | **A Vercel cron job (chosen)**                                                                              | A GitHub workflow that `POST`s to the route (the 2026-12-11 plan)                                                         | Vercel Schedules (beta)                                                                                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where the secret is       | Vercel's production environment only                                                                        | Vercel and a GitHub environment                                                                                           | Vercel only. A function target has no public URL at all                                                                                                                               |
| What is public            | Nothing                                                                                                     | Every run's log, and an issue on each failure, on a public repo                                                           | Nothing                                                                                                                                                                               |
| A failed or missing run   | Sentry's cron monitor (M3: on the account)                                                                  | An issue, plus the same monitor                                                                                           | The same monitor                                                                                                                                                                      |
| What a PR to it waits for | The lenses. `vercel.json` is not a verifier path, so § D6 adds it to "Review by risk"                       | `.github/workflows/**` is a verifier path (`.github/verifier-paths`), so every new run on the PR waits for the maintainer | The lenses                                                                                                                                                                            |
| Ways it can stop          | Cron jobs disabled in the dashboard; `CRON_SECRET` unset; the route broken. Each shows as a missed check-in | The same, plus GitHub's 60-day schedule disable                                                                           | The same as chosen                                                                                                                                                                    |
| Maturity                  | Stable. Vercel calls Cron Jobs "a legacy feature [that] will be migrated to Schedules", with no end date    | Stable                                                                                                                    | Beta ("may change during the beta"). A function target needs `@vercel/schedules` and `experimentalTriggers`, and the docs do not say whether it works in a Next.js App Router project |

**Chosen: the Vercel cron job.** The GitHub trigger existed so that a failure would reach a person
before Sentry Crons was confirmed, and to keep the Clerk key off GitHub for the waitlist half. M3
answered the first, and the second half is no longer built. What the GitHub trigger still costs is a
second copy of the secret, a public run record and a verifier path. Schedules' function target would
remove the public URL. It is beta, it needs a new dependency, and its Next.js support is not stated.
Moving to it later changes `vercel.json` and the guard's header check, not the route's logic
(§ Out of scope).

**What moving off GitHub gives up, stated:** the GitHub run was a second observer, independent of
Sentry, that opened an issue when the route answered an error. Here Sentry is the only alert channel.
Two things cover that: overdue is reported by the check-in's status, which travels on Sentry's cron
channel and not as an error event, so an exhausted error quota does not silence it (§ D4); and the
monthly ops review reads the monitor's history (§ D6), as a backstop for a Sentry-side failure.

**What Vercel's docs say** (read 2026-12-23, `vercel.com/docs/cron-jobs`, `…/manage-cron-jobs`,
`…/usage-and-pricing`; a platform, so there is no pinned version, and M4 confirms each one on the
real project):

- a cron job is a `GET` to a path on the **production** deployment; cron jobs never run on previews;
- when `CRON_SECRET` is set, Vercel sends it as `Authorization: Bearer <CRON_SECRET>`;
- the schedule is UTC. On Pro, the project's plan (inventory §8's Vercel row), a job runs "within
  the minute specified"; on Hobby, "within the scheduled UTC hour". The schedule is `0 0 * * *` so
  that both land at or after the expected time (§ D4);
- a failed invocation is not retried. Two invocations can overlap, and "cron delivery can also
  occasionally invoke the same scheduled run more than once";
- "Disable Cron Jobs" in the dashboard stops every cron job in the project without a deploy.

**The route** is `apps/web/app/api/scheduled/admissions-check/route.ts`, on the Node runtime:

- **`GET` only, and `export const dynamic = 'force-dynamic'`,** as both existing handlers declare
  (`app/p/[profileId]/export/route.ts:49`, `app/programs/how-to/[optionId]/route.ts:22`), and as
  `app/tenancy-is-not-cached.test.ts:64-79` requires of every `route.ts`. A `HEAD` that Next answers
  from `GET` runs the same guard first, so it does nothing a `GET` cannot.
- **The guard runs first**, before any database or Sentry call, and its refusal is returned (§ D3).
- **The work:** one `now = new Date()`, read once from the function's clock and passed to both
  `countDue(db, { now })` and `countOverdue(db, { now, graceDays })`, so both counts use the same
  instant. The admit correction reads the database's clock; the skew between the two is seconds,
  against thresholds of days. Both are reads through the app's runtime database role, the one role
  the app has (no migration creates another), which already reads `admissions` at setup
  (`apps/web/lib/dal/setup/setup.ts:203-205`, `holdsEligibleCreateAdmission`).
- **The answer:** `200 { "ok": true }` when nothing is overdue, `500 { "ok": false }` when something
  is overdue or anything threw. Due alone is normal, so it answers `ok: true`.
- **Every error is caught at the top,** answered with the same fixed body, and reported to Sentry
  as one fixed category (`'database'` when the DAL threw, `'unexpected'` otherwise), never the
  error's `message`, `cause` or `name`. A database error can quote a value, and a name is any string.

**The proxy is unchanged, and the secret stays on our side.** The matcher covers `/api`
(`apps/web/proxy.ts:303`), so `clerkMiddleware()` sees the cron request's `Authorization` header.
Read at the lockfile's pair, `@clerk/nextjs` 7.12.4 and `@clerk/backend` 3.37.0:

- `clerkMiddleware` passes `acceptsToken: "any"` (`@clerk/nextjs/dist/esm/server/clerkMiddleware.js:268`),
  so the header goes to `authenticateAnyRequestWithTokenInHeader` (`@clerk/backend`
  `dist/chunk-3OUNON3C.mjs` ≈ 8165);
- a token with no machine-token prefix (`mt_`, `oat_`, `ak_`; `MACHINE_TOKEN_PREFIXES` ≈ 2036) and not
  in JWT form (`isJwtFormat` ≈ 2038 needs two dots) goes to `verifyToken`, whose `decodeJwt` refuses it
  before `loadVerificationKey`, so no key fetch carries it;
- `handleSessionTokenError` (≈ 8068) answers signed out with Clerk's fixed "Invalid JWT form" text,
  which does not contain the token; no refresh (it needs `TokenExpired`) and no handshake;
- the proxy sets no Clerk `debug` (`apps/web/proxy.ts:189`); the route never calls `auth()`.

🔴 **So the secret's format is a security control, not tidiness.** A secret starting `ak_` would go
to `verifyAPIKey`, which sends it to Clerk (≈ 7207). The hex-only schema (§ D3) is what keeps it
home, and a PR 1 test pins Clerk's behaviour for both shapes, so a Clerk upgrade that changes it goes
red (§ Test plan).

**Excluding the route from Clerk was weighed and rejected,** whether in the matcher or by a pathname
branch inside `withClerk`. `proxy.test.ts` pins the matcher's shape, the comment above it records why
it stays wide (SEC-1), and the file's rule is that it decides nothing by path. With the format pinned,
an exclusion buys nothing.

### D2. What it may delete: nothing

- **Admissions: nothing** (option A, § Delta 9 item 6). The route has no delete path to call. The
  operator runs `admit --purge` after the mailbox check (runbooks.md → "Purge expired admissions",
  steps 1 and 2). `--purge` also deletes each due address's Clerk invitations.
- **Why a person still deletes, now that no form exists.** Step 1 asks whether the person set up a
  household from any other address, and the answer decides whether their invitation messages stay in
  the mailbox (`notice.md:153-155`). That check reads the address and the mailbox, and it ends in a
  judgement ("if it is still unclear, keep them and ask the maintainer"). A job cannot make it.
  Deleting the admission first would remove the only list of which addresses to check. That is
  option G's flaw from round 1, with the mailbox in place of the form.
- **The waitlist: nothing.** Its scheduled half is not built (§ Delta 9 item 6). The one-time clear of
  the entries from before the close is the maintainer's (§ Owed, M1).
- **Never touched:** any email address, any Clerk object (invitation, user, waitlist entry), any
  household's rows, the mailbox.
- **Join admissions** are counted the same way. `isPurgeDue`'s docblock (`purge.ts`) already decides
  that an unused join admission is due like a create one. G2's join plan owns any change to that
  predicate, and the count follows it automatically.
- **Due and overdue:**
  - **due**: `countDue > 0`, the purge's own predicate at the run's `now`;
  - **overdue**: `countOverdue > 0` with `graceDays = ADMISSION_OVERDUE_GRACE_DAYS`, which is **5**;
  - the constant is new, in `packages/db/src/queries/setup/purge.ts` beside
    `ADMISSION_PURGE_AFTER_DAYS`, exported through `packages/db/src/index.ts` with the counts. The
    runbook and `scripts/verify/admissions.ts` use it by name.
- **The dates, for an admission that expires at E** (`purge.ts:40-49`: due is strictly
  `expires_at < now − 30 days`; overdue adds the grace):
  - the notice's latest is **E + 37 days** (30 days, then a weekly clean-up);
  - the first reminder: at the first daily run after E + 30, so E + 30 to E + 31;
  - the overdue alert: the first run after E + 35, so **E + 35 to E + 36**, inside the window;
  - after that, nothing deletes it but a person. The alert repeats daily (§ D4).
  - So the runbook's rule becomes: **purge within 5 days of the first reminder.** The 2026-12-11 plan
    chose 9 days for a weekly calendar run; a daily reminder replaces that run, and 9 would alert two
    or three days after the notice's date (privacy round 3, S1).
- **Each run counts again.** A dropped run delays the reminder or the alert by a day; there is no
  state to lose.

### D3. What it runs with

- **One new secret, `CRON_SECRET`**, in Vercel → the project → Environment Variables →
  **Production only**. That name is Vercel's convention, and Vercel puts it in the header itself.
  It is generated with `openssl rand -hex 32` (64 lower-case hex characters).
- **`lib/env.ts`:** `CRON_SECRET: z.string().regex(/^[0-9a-f]{64}$/).optional()`, with a `CONTROL`
  comment, as `env.ts:92-93` has for its own: a `_` or a `.` would route the token into Clerk's
  machine-token or JWT path (§ D1), so the schema must never be loosened to a length check.
  ⚠️ `createEnv` throws on an invalid value (`env.ts:16-18`), so **a malformed value (upper case, a
  trailing newline) fails every production build, not only this route.** M2 and rotation say so.
  `.env.example` gains the variable, as `env.ts:20` requires.
- **The guard,** `apps/web/lib/scheduled/guard.ts` (`server-only`),
  `authorizeScheduledRequest(request): Response | null`:
  - `CRON_SECRET` unset: `503`, fixed text, and no check-in, so the monitor reports a missed run;
  - the header missing, malformed, or not exactly `Bearer <64 hex>` after Fetch's own trimming:
    `401`, fixed text;
  - the compare: `timingSafeEqual` over the SHA-256 digests of the expected and given values, so the
    lengths are equal and the time does not depend on the secret;
  - nothing about the request is logged, the header included;
  - the route uses it as `const denied = authorizeScheduledRequest(request); if (denied) return denied;`,
    the shape the session test pins (§ File-by-file).
- **No rate limiter.** The secret exists only in Vercel's environment, and anyone who can read it
  there already holds the database and Clerk keys. A leaked copy elsewhere lets its holder:
  - send extra reminders and check-ins: with the reminder alert set to notify on every event (§ D4),
    that floods the maintainer's email and can use up the Sentry quota, which would drop real error
    events app-wide until it resets;
  - send `ok` check-ins that would hide a disabled cron. They would not hide a due admission: each
    call still counts and reminds;
  - read whether something is overdue, from the status code;
  - nothing else: no write, no address, no count.

  Without the secret, a caller gets a `401` before any database or Sentry call, which costs no more
  than any public 404. The 2026-12-11 limiter guarded a route that deleted waitlist entries; this
  one deletes nothing. A leak is answered by rotation.

- **No new database role or grant.** The counts run as the app's runtime role.
- **Rotation** is runbooks.md → "Rotate a secret" (`runbooks.md:1285`), which gains a `CRON_SECRET`
  entry: set the new value in Vercel and redeploy. _Unverified:_ whether Vercel's cron sends the
  project's current value or the deployment's. If the current one, every run between setting it and
  the redeploy answers `401`. A `401` sends no check-in, so it shows as a **missed** check-in, not an
  `error`. M4 observes which.

### D4. What a run records, and how a failure reaches a person

- **Sentry, private, three things, none with personal data or a count:**
  1. **A cron check-in** on the monitor `admissions-check`: `in_progress` when the guard passes, then
     `ok` or `error` carrying **the `checkInId` the first call returned**. A final call without it
     still type-checks (`HeartbeatCheckIn` in `@sentry/core` 11.26.0, `build/types/types/checkin.d.ts`),
     but Sentry records it as a separate heartbeat and the open check-in times out as an `error` every
     day, so the wrapper's test pins the id. It is sent with `Sentry.captureCheckIn`
     (`build/types/monitor.d.ts`), which goes straight to `sendEnvelope`
     (`esm/server-runtime-client.js:76-104`): `beforeSend` never sees it, and nothing in it relies on
     the scrubber. It carries the slug, the status, the duration, the environment, the release and a
     trace context. None of it is personal.
     The monitor's config is also upserted from code, to the same values M3 sets by hand: schedule
     `ADMISSIONS_CHECK_SCHEDULE` (`0 0 * * *`), timezone UTC, a check-in margin of 120 minutes, a max
     runtime of 5 minutes, a failure threshold of 1. On `0 0 * * *` every Hobby or Pro delivery lands at
     or after the expected time. A run before the expected minute could make Sentry expect a second one
     that day and report it missed (correctness round 3; _unverified_ against Sentry's server, and
     `0 0` makes the question moot).
  2. **The reminder,** when due and not overdue: `captureMessage` at level `warning`, fixed text ("An
     unused admission is due for its purge: run the mailbox check, then admit --purge, within 5
     days of the first reminder"), one fixed fingerprint, and two fixed tags, `job: admissions-check` and `state: due`, so the
     alert rule can exist before any event does (M3).
  3. **The overdue message,** when overdue: level `error`, its own fixed text and
     fingerprint, and both tags, `job: admissions-check` and `state: overdue`. An overdue run sends this one and not the reminder, so a run sends at most one
     message.
- **No date beyond the event's own time.** As the inventory says of the refused-setup event (§7):
  "with the time, and nothing that names the person". A first reminder's time puts one invitation's
  expiry within a day; only the maintainer, who issued it, could link the two.
- **Flushed before the answer.** A Vercel function can freeze once it has answered, so the route
  awaits `Sentry.flush(2000)` before it returns. A flush that times out does not change the answer.
  A reminder lost that way is caught by the next day's run, and an overdue one also by the check-in's
  `error`, which the monitor reports even when the message is lost.
- **The alerts reach the maintainer by email** (M3): the monitor's own alerts (missed, `error`,
  timeout), and an issue alert filtered on `job: admissions-check` that notifies on each event, not
  only on a new issue, so it repeats each day until the purge has run.
- **No count is recorded anywhere,** not even privately. The operator's `admit --purge` dry run
  prints the count when they act. The 2026-12-11 plan's private count line in Vercel's log is
  dropped: a count over a handful of invitations is close to naming one, and nothing reads it.
- **Vercel's own record** is private: the dashboard lists each cron invocation and its status code,
  so a `500` there means overdue or failed. Inventory §7 says so (§ D6).
- **Duplicates and overlap are harmless.** The route only reads. A second delivery sends one more
  message and its own check-in pair, each with its own id. A late or missed delivery is caught by the
  monitor, and the next day's run counts again.
- **Previews never run it.** Cron jobs run only on production. A preview has no `CRON_SECRET`, so a
  hand-made request to one answers `503` (M4 checks it).

### D5. The scheduler, for the jobs that come later

- **The seam is the guard and one cron entry per job.** `lib/scheduled/guard.ts` holds the secret
  check; `lib/scheduled/check-in.ts` holds the check-in wrapper. A later job adds a route under
  `app/api/scheduled/`, one `crons` entry, and a monitor. That keeps the row's "one scheduler rather
  than three".
- ⚠️ **There is one secret for every cron path.** Vercel sends the project's one `CRON_SECRET` to each,
  so no job can have its own. A holder of the secret can run any scheduled job at any time.
- 🔴 **So a later job that deletes keeps three invariants,** stated by its own plan and checked by its
  own security lens. With them, a holder of the secret can make it run more often, never delete
  anything before its time:
  1. what is due comes from the server's clock and the database, never from the request;
  2. no query string, body or header other than the bearer reaches what it deletes;
  3. each item's delete is idempotent.
- A delivery header such as Schedules' `ce-id` is set by whoever sends the request, so it is not a
  control.
- **That job's PR rewrites `CRON_SECRET`'s SECURITY.md entry,** whose "can only send reminders" stops
  being true, and § D3's leak paragraph. `DEL-1`'s Pilot erase and `PRIV-3`'s window `N` are the two
  in view; either may choose a Schedules function target instead, which has no public URL.
- **Invitations at Clerk are not touched** (D2). If chunk 2w or `INVITE-1` decides on a scheduled
  revocation, it is one of those later jobs.

### D6. The docs in PR 1

Each line below is one PR 1 makes false or incomplete. The inventory and notice hunks belong to the
erasure lane, which builds PR 1 (`lane/erasure/purge-1-builder`).

- **`.github/SECURITY.md`:**
  - the secrets register: `CRON_SECRET`, where it lives (Vercel production only), what a holder can
    do (§ D3), and that its format is a control;
  - the Route Handlers row (`SECURITY.md:232`, "Two today, both `GET`"): three, and this one is
    protected by the bearer, not a session;
  - the rate-limit statement (`SECURITY.md:487-488`): the scheduled route is not limited, and why.
- **Data inventory:**
  - the header's dated "Notice re-read" entry (`data-inventory.md:9-10`);
  - §4, readers of `admissions` (`:1133`, "read by two things"): a third, the scheduled count, which
    reads `expires_at` and `used_at` only and returns two booleans;
  - §4, session-less routes (`:1140`, "Three route groups"): a fourth, bearer-gated, reading no
    personal data;
  - the staleness command (`:625-629`) also watches `apps/web/lib/scheduled`,
    `apps/web/app/api/scheduled` and `apps/web/vercel.json`, so a later deleting job cannot land
    unseen;
  - §7, Sentry: the check-in and the two fixed-text messages, in the table and in the prose where each
    no-id event has its paragraph (`:1505-1512`), "with the time, and nothing that names the person";
  - §7, Vercel: the cron job calls the app, and the dashboard lists each run's status code;
  - §8, the admission email's row (`:1622`): "By hand: nothing enforces it" becomes "By hand, with a
    daily reminder; an alert when one has been due for 5 days";
  - §8, the mailbox row (`:1625`): the same change, as its messages go at the same purge.
- **The notice: unchanged.** It says "a weekly clean-up by hand" (`notice.md:280`), which stays true,
  and the worst case (§ D2) is inside it. Its processor rows name Sentry's error reports, and the
  only Sentry event it names on its own is the one carrying an id (`notice.md:245-249`); these
  three carry none, so they belong in inventory §7's prose, not in the notice.
- **`AGENTS.md` → Review by risk:** the "anything reachable unauthenticated" row gains
  `app/api/scheduled/**`, `lib/scheduled/**` and `apps/web/vercel.json`, and the "Never low-risk"
  list gains `apps/web/vercel.json`. A one-line `crons` edit adds a path that receives the bearer;
  without this it would match the "config one-liner" row and get no lens. (`vercel.json` can also set
  `headers` and `rewrites` that override the proxy's; that predates this plan.)
- **`docs/runbooks.md`:**
  - "Purge expired admissions" opens with its trigger, the Sentry reminder, the rule "within 5 days of
    the first reminder", and what the overdue alert means; its step 2's "waits for next week" becomes
    "is purged at the next reminder, within 5 days";
  - "Rotate a secret" gains `CRON_SECRET` (§ D3), with the build warning;
  - a short "The scheduled admissions check" section holds M2 to M5 and how to pause it (Disable Cron
    Jobs, or unset `CRON_SECRET` and redeploy), which returns the reminder to the calendar;
  - the monthly ops review gains one line: Sentry → Crons → `admissions-check` shows a run on every
    day of the month.
- **`docs/specs/manual-1-what-is-still-done-by-hand.md`:** row B2 says the calendar reminder retires
  when M5 is recorded, not at merge (G1 spec § Delta 9 item 8: "a stopgap retires with its
  replacement").
- **Feature guides** (`guides:check`): `docs/features/write-path.md` owns `apps/web/lib/dal/` (its
  `scoped.test.ts` row, `:126`, calls the exception lists final, and `:904` names
  `ALLOWED_UNSCOPED`); `docs/features/program-writers.md` owns `packages/db/src/queries/setup/` (its
  purge invariant, `:481-486`, gains the grace constant).

## What this asks of the admit correction (chunk 2w)

Answered by #1114, and kept under this heading because `purge.ts:8-9` cites it:

1. **The count module:** `countDue` and `countOverdue` in `packages/db/src/queries/setup/purge.ts`,
   reading `expires_at` and `used_at` only, with no Clerk import, numbers only. `isPurgeDue` is the
   one predicate the purge and the counts share. PR 1 adds `ADMISSION_OVERDUE_GRACE_DAYS` beside it.
2. **The optional waitlist ask** was declined for 2w (`beta1-g1-chunk-2w-writers.md:250`), and the
   waitlist half is not built.

## Needs a decision

None for the maintainer before this refresh merges. The 2026-12-11 plan's Q1 was answered on
2026-12-16 (option A). Its Q2 asks were answered by #1114 (above). Its Q4 was answered by the desk
(`lane/erasure/purge-1-builder`: erasure builds PR 1). Moving the trigger from GitHub to Vercel (D1)
and the grace from 9 days to 5 (D2) change plan decisions, not maintainer records.

**For the desk, not blocking:** the row's title, "cleared on a schedule, not by hand", no longer
describes the job, which clears nothing (privacy round 3, N3). The title was kept by the
maintainer's record of 2026-12-11, and the row's text is outside this refresh's files, so it is left
as it is.

## The PRs

| PR           | What                                                                                                | Lenses                                                                        | Gate                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| This refresh | The plan, re-read against the 2026-12-13 and 2026-12-16 records; the row's plan link                | security · privacy · correctness; an external read                            | Docs; one lens round plus fix-only re-checks                                                                  |
| PR 1         | The route, the guard, the check-in, the count DAL, the cron entry, the constant, tests, the D6 docs | security · privacy · correctness; an external read (an unauthenticated route) | After "Invite family 1" (§ Delta 9 item 6). M2 and M3 done before it merges; M4 after its first run; M5 later |

PR 1 is strict: it adds an unauthenticated route, a secret, and a line in `packages/db/src`.

### File-by-file (PR 1)

| Path                                                                                                                                                                                                                                                                                                        | Change     | What and why                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/api/scheduled/admissions-check/route.ts`                                                                                                                                                                                                                                                      | NEW        | `GET`, `runtime = 'nodejs'`, `dynamic = 'force-dynamic'`: the guard, the check-in wrapper, the two counts through the DAL, one message at most, `{ ok }`, the top-level catch                                                                                                |
| `apps/web/lib/scheduled/guard.ts`                                                                                                                                                                                                                                                                           | NEW        | `server-only`; `authorizeScheduledRequest`: `503` unset, `401` wrong, the digest compare (D3)                                                                                                                                                                                |
| `apps/web/lib/scheduled/check-in.ts`                                                                                                                                                                                                                                                                        | NEW        | `withScheduledCheckIn(slug, config, run)`: `in_progress`, then `ok` or `error` with the same `checkInId`, the upserted config, `flush`                                                                                                                                       |
| `apps/web/lib/scheduled/admissions-check.ts`                                                                                                                                                                                                                                                                | NEW        | The job's constants: the monitor slug, `ADMISSIONS_CHECK_SCHEDULE = '0 0 * * *'`, the monitor config, the two message texts, fingerprints and tags, and the strict `{ ok }` zod schema                                                                                       |
| `apps/web/lib/dal/scheduled-admissions.ts`                                                                                                                                                                                                                                                                  | NEW        | `server-only`; `admissionsDueState(now)` → `{ due: boolean, overdue: boolean }` through `countDue` and `countOverdue`. Never selects `email`                                                                                                                                 |
| `apps/web/lib/dal/scoped.test.ts`                                                                                                                                                                                                                                                                           | EDIT       | `ALLOWED_UNSCOPED` gains the DAL function, with its reason: counts across households, two booleans out, no row and no id, and the scheduled route is its only caller. The file's header (`:14-25`) lists the new exception                                                   |
| `apps/web/test/program-imports.test.ts`                                                                                                                                                                                                                                                                     | EDIT       | `OVERRIDES` pins `countDue`, `countOverdue` and `ADMISSION_OVERDUE_GRACE_DAYS` to the new DAL file, and the DAL function to the route, on the `holdsEligibleCreateAdmission: [SETUP_DAL]` precedent (`:169`)                                                                 |
| `apps/web/app/pages-need-a-session.test.ts`                                                                                                                                                                                                                                                                 | EDIT       | The session suite skips exactly a pinned list of scheduled routes (glob `app/api/scheduled/**/route.ts`, `toEqual` the literal list). Each listed file must match the returned-refusal shape (§ D3); a planted call whose result is ignored is refused. Never an alternation |
| `apps/web/vercel.json`                                                                                                                                                                                                                                                                                      | EDIT       | `"crons": [{ "path": "/api/scheduled/admissions-check", "schedule": "0 0 * * *" }]`                                                                                                                                                                                          |
| `apps/web/lib/env.ts`, `apps/web/.env.example`                                                                                                                                                                                                                                                              | EDIT       | `CRON_SECRET`, optional, 64 lower-case hex characters, marked as a control                                                                                                                                                                                                   |
| `packages/db/src/queries/setup/purge.ts`, `packages/db/src/index.ts`                                                                                                                                                                                                                                        | EDIT       | `ADMISSION_OVERDUE_GRACE_DAYS = 5`, exported with the counts                                                                                                                                                                                                                 |
| `packages/db/scripts/verify/admissions.ts`                                                                                                                                                                                                                                                                  | EDIT       | Uses the constant in place of the literal `graceDays: 9` (`:78`), and adds rows a moment either side of 35 days. Its existing assertions change with them: `countDue` 3 → 5, `countOverdue` 1 → 2, "a year on" 6 → 8, and the due email list gains both rows                 |
| Tests: `apps/web/app/api/scheduled/admissions-check/route.test.ts`, `apps/web/lib/scheduled/guard.test.ts`, `check-in.test.ts`, `clerk-bearer.test.ts`, `apps/web/lib/dal/scheduled-admissions.test.ts`, `apps/web/lib/scheduled/vercel-json.test.ts`, the env test beside `lib/env-session-bypass.test.ts` | NEW        | § Test plan                                                                                                                                                                                                                                                                  |
| `.github/SECURITY.md`, `docs/privacy/data-inventory.md`, `AGENTS.md`, `docs/runbooks.md`, `docs/specs/manual-1-…`, `docs/features/write-path.md`, `docs/features/program-writers.md`                                                                                                                        | EDIT       | § D6                                                                                                                                                                                                                                                                         |
| `docs/plan.md`, `docs/roadmap.md`, `docs/changelog/…`                                                                                                                                                                                                                                                       | EDIT / NEW | Status rides with the work                                                                                                                                                                                                                                                   |

## Test plan

Every test is a named `*.test.ts` under `apps/web` or `packages/db`, so the suite finds it.

- **The guard** (`guard.test.ts`, through real `Request` objects): unset gives `503`; no header,
  `Basic …`, `Bearer` with nothing after it, `Bearer` with two spaces, a tab for the space, a wrong
  secret, a secret of another length, and the right secret in upper case each give `401`; the right
  header passes, and so does it with a trailing space, which Fetch trims. The compare goes through
  `timingSafeEqual` (spied).
- **The secret stays home** (`clerk-bearer.test.ts`): with `fetch` stubbed before a dynamic import of
  `@clerk/backend` (Clerk may capture `fetch` when it loads), Clerk's
  `authenticateRequest(…, { acceptsToken: 'any' })` on a 64-hex bearer makes no network call; on an
  `ak_` bearer it makes one (the non-vacuity case). A Clerk upgrade that changes either goes red.
- **The env schema:** it accepts 64 lower-case hex characters and refuses upper case, 63 or 65
  characters, a trailing newline, an `ak_` prefix and a dotted value.
- **The order** (the route test): with the guard refusing, the DAL, `captureCheckIn` and
  `captureMessage` are never called (spies).
- **The route** (DAL and Sentry faked):
  - nothing due: `200 { ok: true }`, check-ins `in_progress` then `ok`, no message;
  - due, not overdue: `200 { ok: true }`, exactly one `warning` message with the fixed text,
    fingerprint and tags, check-in `ok`;
  - overdue: `500 { ok: false }`, exactly one message, the `error` one, check-in `error`;
  - the DAL throws an error whose `message`, `cause` and `name` each carry an address
    (`a@example.com`, `a%40example.com`): `500 { ok: false }`, check-in `error`, the category
    `'database'`, and the address appears in no response, `console` call or Sentry call. **A probe:**
    reporting `err.message` or `err.name` instead of the category turns this test red;
  - `flush` is awaited before the response resolves;
  - the body parses against the strict `{ ok }` schema.
- **The check-in wrapper** (`check-in.test.ts`): the second `captureCheckIn` call matches
  `{ checkInId: <the id the first call returned>, status: 'ok' }`; the upserted config matches
  `{ schedule: { type: 'crontab', value: ADMISSIONS_CHECK_SCHEDULE }, checkinMargin: 120, maxRuntime: 5,
timezone: 'UTC', failureIssueThreshold: 1 }`; when `run` throws, the final status is `error` with the
  same id; two interleaved runs each close their own id.
- **The DAL** (`scheduled-admissions.test.ts`, `@mat-plan/db` mocked: an `apps/web` test may not reach
  PGlite, `program-imports.test.ts:118-120`): `countDue` receives `{ now }` and `countOverdue`
  receives `{ now: <the same Date>, graceDays: ADMISSION_OVERDUE_GRACE_DAYS }`; the result has exactly
  the keys `due` and `overdue`.
- **The predicate** (`scripts/verify/admissions.ts`, PGlite, in `db:verify`): with `now` fixed, an
  unused admission expired 35 days minus a moment ago is due and not overdue; 35 days plus a moment,
  overdue; a used one, neither.
- **The constants:** `ADMISSION_OVERDUE_GRACE_DAYS` is 5 (a contract pin, the literal once on the
  assertion side). `vercel-json.test.ts` reads `vercel.json` and pins its one `crons` entry's `path`
  to the route's folder and its `schedule` to `ADMISSIONS_CHECK_SCHEDULE`, since JSON cannot import
  it.
- **The route file** exports only `GET`, `runtime` and `dynamic = 'force-dynamic'`
  (`tenancy-is-not-cached.test.ts` already requires the last).

## Risks and rollback

| Risk                                               | Mitigation                                                                                                                    |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| The secret leaks                                   | Extra reminders (an email flood, Sentry quota) and `ok` check-ins; nothing else (D3). Rotate it                               |
| The secret's format drifts                         | The schema's hex regex, marked as a control; the env test; the Clerk test                                                     |
| The route is reachable with no secret set          | It fails closed with `503`, and the monitor, created by hand (M3), reports a missed run                                       |
| An address in Sentry, a log or a response          | The route reads two counts; errors are reported by a fixed category; the canary test and its probe                            |
| Cron jobs disabled, a broken deploy, a lost secret | A missed or `error` check-in alerts by email                                                                                  |
| Sentry itself fails or the error quota runs out    | Overdue travels as the check-in's status too; the monthly ops review reads the monitor's history; the calendar stays until M5 |
| A missed purge                                     | The reminder repeats daily; overdue after 5 days alerts, inside the notice's window (§ D2)                                    |
| Vercel moves Cron Jobs to Schedules                | The route's logic is unchanged; `vercel.json` and the guard's header check move (§ Out of scope)                              |
| Alert fatigue (a daily reminder for up to 5 days)  | Accepted: it stops the day the purge runs. A due admission is rare: one per invite that was never used                        |

**Rollback:**

- **Stop the schedule:** Vercel → Settings → Cron Jobs → Disable Cron Jobs. The route stays callable
  with the secret.
- **Revoke the secret:** unset `CRON_SECRET` in Vercel **and redeploy**; the route then answers `503`.
  The monitor alerts until it is paused in Sentry.
- Either returns the reminder to the calendar, and the runbook says so. Reverting PR 1 removes the
  cron entry.

## Out of scope

- Deleting admissions automatically (option G). It is its own plan, if the mailbox check is ever
  automated or dropped.
- The waitlist (§ Delta 9 item 6), apart from M1's pointer to its one-time hand clear.
- Revoking Clerk invitations on a schedule (D5).
- `DEL-1`'s erase and `PRIV-3`'s window `N` (D5: each decides with its own plan).
- Moving to Vercel Schedules. When Cron Jobs' migration has a date, or a deleting job wants a
  function target, that is its own small PR.
- Changing the 30-day rule or the weekly promise.

## Owed by the maintainer

None before this refresh merges. Each step exactly, none by a Claude session:

- **M1. The waitlist's one-time clear** (not PR 1's; recorded so it has an owner): runbooks.md →
  "Clear the waitlist", once, within 30 days of the last clean-up in the ops notes and
  no later than 2027-01-13 (30 days after the 2026-12-14 close). Record the date
  only, and answer the runbook's "⏳ Confirm once" (`runbooks.md:4571-4574`, whether the Waitlist
  page is reachable under `Invite-only`). Once it is recorded, an edit to the notice and inventory §8
  saying the waitlist holds nothing is the maintainer's to approve.
- **M2. The secret** (before PR 1 merges): run `openssl rand -hex 32`; paste the output, with no
  newline and in lower case, into Vercel → the project → Settings → Environment Variables →
  `CRON_SECRET`, **Production** only (not Preview, not Development). ⚠️ A malformed value fails every
  production build (§ D3). It takes effect at the next production deployment, which PR 1's merge makes.
- **M3. Sentry** (before PR 1 merges; Crons is on the account, 2026-12-13):
  - Crons → create the monitor `admissions-check` by hand: crontab `0 0 * * *`, UTC, check-in margin
    120 minutes, max runtime 5 minutes, alert after 1 failure, to the maintainer's email. Created now,
    it reports a first run that never comes;
  - Alerts → an issue alert filtered on the tag `job: admissions-check`, firing on each event (Sentry
    names this trigger in its alert editor; record which one was chosen), to the maintainer's email;
  - record in the PR: "done", and the account's monitor limit if Sentry shows one.
- **M4. After PR 1 merges:**
  - Vercel → the project → Settings → Cron Jobs: the entry `/api/scheduled/admissions-check` is
    listed. If the page offers a manual run, run it; otherwise wait for the next run at 00:00 UTC
    (on Pro within the minute; on Hobby within the hour).
  - Sentry → Crons → `admissions-check`: one `ok` check-in, and "next expected" reads the following
    00:00 UTC.
  - From a terminal: `curl -sS -o /dev/null -w '%{http_code}\n' https://www.mat-plan.dev/api/scheduled/admissions-check`.
    Expected: `401`. The same with `-H 'Authorization: Bearer 00'`: `401`. The same path on any
    preview URL: `503`, or Vercel's own protection page.
  - At the next rotation (or once, deliberately): whether runs between setting a new value and the
    redeploy answer `401` (§ D3).
  - Record "M4 passed" in the PR, with no count and no address.
- **M5. Retire the calendar** (after M4, at the first real due admission): the reminder email arrives
  on two consecutive days and stops after the purge. Record the date only, then `MANUAL-1` row B2's
  calendar reminder is retired in a one-line docs PR. Until then the calendar entry stays.

## Review-response log (adversarial panel)

### Round 3 (the 2026-12-23 refresh)

> Lenses: security · privacy · correctness (AGENTS.md → Review by risk: an unauthenticated route, a
> secret, a third-party call; the plan threshold), plus one external read.
> Models: security: Opus, privacy: Fable, correctness: Opus · external: Codex (read-only, detached
> checkout of 38ed67072).
> Counts as reported: security P0 0 · P1 5 · P2 6; privacy P0 0 · P1 4 · P2 3; correctness P0 0 · P1 2 ·
> P2 12 (its five SHOULDs are listed with verdicts below as well); Codex P0 0 · P1 5 · P2 7.

Every P0 and P1 (BLOCKING or SHOULD) was checked against the code before a fix. The full reports and
the verdict comment are on the PR.

| Finding                                                                                                                                                                                                                                              | Verdict                           | Where it lands                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Correctness B1: no `force-dynamic` fails `tenancy-is-not-cached.test.ts:64-79`                                                                                                                                                                       | holds                             | D1, File-by-file, Test plan                                                                                                                                  |
| Correctness B2: `17 0` on a within-the-hour delivery gives false "missed" alerts                                                                                                                                                                     | holds                             | D1, D4: `0 0 * * *`; M3, M4                                                                                                                                  |
| Codex COR-2: the same schedule question                                                                                                                                                                                                              | holds (merged with B2)            | Same                                                                                                                                                         |
| Correctness S3 / Codex COR-1: the final check-in must carry `checkInId`                                                                                                                                                                              | holds                             | D4; `check-in.test.ts`                                                                                                                                       |
| Correctness S4 / Codex TEST-1: a trailing space is trimmed by Fetch                                                                                                                                                                                  | holds                             | Test plan: double space, tab, trimmed pass                                                                                                                   |
| Correctness S5 / Codex COR-3: the DAL test cannot reach PGlite; no row at the threshold                                                                                                                                                              | holds                             | Test plan (mocked DAL test; predicate rows in `verify/admissions.ts`); the literal 9 replaced                                                                |
| Correctness S6 / security 6: the session-test exemption could become an alternation                                                                                                                                                                  | holds                             | File-by-file: pinned list, returned-refusal shape, planted negative                                                                                          |
| Correctness S7: two feature guides missing                                                                                                                                                                                                           | holds                             | D6, File-by-file                                                                                                                                             |
| Privacy S1: a 9-day grace alerts after the notice's E + 37 days                                                                                                                                                                                      | holds                             | D2: grace 5, the dates written out, "purge within 5 days of the first reminder"                                                                              |
| Privacy S2 / security 2 / Codex OPS-1: no monitor until the first good run; B2 retired at merge                                                                                                                                                      | holds                             | M3 creates the monitor by hand before merge; M5 retires the calendar on evidence; Acceptance 5, 7                                                            |
| Privacy S3: § D6 misses inventory lines PR 1 makes false                                                                                                                                                                                             | holds                             | D6: §4 ×2, staleness command, §7 prose and Vercel, §8 mailbox row, the header entry                                                                          |
| Privacy S4: the waitlist's one-time clear has no owner                                                                                                                                                                                               | holds                             | M1 (the maintainer's decision stands; the step gets a pointer and a record)                                                                                  |
| Security 1: the hex regex is a control, unmarked and untested                                                                                                                                                                                        | holds                             | D1 (the call path, now verified), D3 (`CONTROL`, the build warning), Test plan (Clerk test, env test)                                                        |
| Security 3: D5's threat and `ce-id` mitigation are wrong                                                                                                                                                                                             | holds                             | D5 rewritten: one secret for every path, three invariants, `ce-id` is not a control                                                                          |
| Security 4: `vercel.json` gets no review row                                                                                                                                                                                                         | holds                             | D6: the unauthenticated row and "Never low-risk"                                                                                                             |
| Security 5: the first unscoped read with no principal                                                                                                                                                                                                | holds                             | File-by-file: the allowlist reason names the route; `OVERRIDES` pins the importers                                                                           |
| Codex SEC-1: the bearer reaches Clerk before the route checks it                                                                                                                                                                                     | held at P2                        | Security's read settles the path at the installed versions (D1); Clerk is not bypassed, the format is pinned instead                                         |
| Codex OPS-2: Sentry becomes the only alert channel                                                                                                                                                                                                   | held at P2, fixed (one line each) | D1's "what moving off GitHub gives up"; D6's monthly review line; the calendar stays until M5                                                                |
| Codex OPS-3: an `ok` check-in can hide a lost reminder                                                                                                                                                                                               | held at P2, fixed                 | D4: overdue also travels as the check-in's `error`; the next day's run reminds again                                                                         |
| Codex SEC-2: no limiter, and a leak's capability understated                                                                                                                                                                                         | held at P2, fixed                 | D3 names the email flood, the quota and the masking `ok`; the limiter stays out (security agrees)                                                            |
| Codex REV-1: repository text addresses AI agents                                                                                                                                                                                                     | rejected                          | `AGENTS.md` is the repo's own agent-instructions file, and the plan's line is a repo rule. No text in the reviewed material tried to steer the review        |
| Privacy N3: the row's title no longer matches the job                                                                                                                                                                                                | rejected for this PR              | The title is the maintainer's record (2026-12-11) and the row's text is outside this refresh; § Needs a decision tells the desk                              |
| Every other P2 and NIT (rotation text, HEAD, the clock, one message per run, "no date", Hobby log retention, SECURITY.md lines, `.env.example`, M4's preview check, the check-in's extra fields, the error category, `purge.ts`'s cited heading)     | held at P2, fixed (one line each) | D1–D6, Test plan, M4; the heading is restored as § What this asks of the admit correction                                                                    |
| Re-check P2s of 5f7e11e59 (privacy 3, correctness 2, and the overdue message's tags): M1's latest date, the reminder's "of the first reminder", the runbook's "next week", the changed `verify/admissions.ts` counts, the `fetch` stub before import | held at P2, fixed                 | § Owed M1, D4 items 2 and 3, D6, File-by-file, Test plan. Re-checks: security P0 0 · P1 0 · P2 0; privacy P0 0 · P1 0 · P2 3; correctness P0 0 · P1 0 · P2 2 |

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
