# Beta 1 — the operator Admit screen (3 PRs)

> **Status: reviewed (six lenses and one external read, 2026-12-23).** Backlog: [plan.md](../plan.md) → `MANUAL-1`, "Decided for
> Beta 1"; decided in the [G1 spec](../specs/beta-1-g1-first-invited-family.md) § Delta 9 item 1.
> One plan for three PRs. No code ships with it.

## Where this sits

- **Pillar:** Beta 1, after the invite. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar
  `adm`, which starts after `inv` (the first invite) and gates "Widen to 3–5".
- **Beside it:** the second adult's join and `DEL-1`. The join needs PR 1's core.
- **Waits on:** the step-up helper, `hasRecentSignIn`, before PR 2. The join plan's PR 0 builds it
  once for all three ([#1172](https://github.com/ralamode/mat-plan/pull/1172), not yet on `main`; D4).
- _Roadmap alignment (2026-12-23), against the public rows: advances `MANUAL-1` row A1; gates the
  widening; `ID-1`'s six keep-open items are answered in § `ID-1`. No roadmap item moves._

## Goal

The operator (today the maintainer) admits an adult from a phone: they open a page only they can
reach, type the adult's Google address, confirm it, and the app sends Clerk's invitation and writes
the create admission. Today that takes a laptop, a production database string and a Clerk secret key
in a shell ([runbooks.md](../runbooks.md) → "Admit a family"). The rules for who gets an admission
do not change: the screen and the correction run the same code.

## Acceptance

From § Delta 9 item 1, verbatim: _"an **operator Admit screen** replaces the CLI, in three PRs: the
admit core re-hosted as a runtime module with the CLI as its wrapper; an operator gate (an allowlist
of user ids plus step-up); the screen. Its privacy conditions: no household id in the operator's
input, with a boundary test; "has an account" and "holds a join admission" collapse into one refusal;
an inventory line for the allowlist; and a scrub test that a Clerk error carrying the address never
reaches Sentry or the logs. `--recover`, `--fresh` and `--remove` stay on the CLI. Its plan adds the
operator kind to ADR 0010 § 1."_

Done when:

- An allowlisted, freshly signed-in operator admits a new address from a 360px screen, and the row
  and the invitation are the ones `admit --apply` would have made.
- Anyone else signed in gets the app's ordinary not-found page, and the action answers `not_found` (or `retry`, past the app-wide limit every action shares: D8).
- Two admits of one address at once, from two tabs or from a tab and the CLI, send one invitation.
- A retry after any failure never sends a second email for an invitation that is still usable.
- `admit.test.ts` passes on PR 1 with its expected output lines unedited.

## What is true today (`origin/main` at `361ba91d7`)

| Fact                                                                                                         | Where                                                                |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| The decision (K13) runs in `admitApply`; it answers in printed lines and `CorrectionRefusal` prose           | `packages/db/scripts/corrections/admit.ts`                           |
| A create that loses the unique index **after** sending prints the same line as one that sent nothing         | same file, `writeAdmission` → `ALREADY_LINE`                         |
| It holds a **session** advisory lock on a dedicated client, on the direct string                             | `admitLockOn`, same file; `packages/db/src/writers/locks.ts`, header |
| The app's pool goes through PgBouncer, where a session lock can outlive its request                          | `locks.ts`, header                                                   |
| Clerk is reached through `ClerkInvitationsPort`; a failure leaves as a status and a code only                | `packages/db/scripts/corrections/clerk-invitations.ts`, `clerkCall`  |
| The app already makes one Backend API call through `clerkClient()`, dropping any error unread                | `apps/web/lib/dal/setup/setup.ts`, `projectClerkUser`                |
| There is no operator, no allowlist and no step-up anywhere in `apps/web`                                     | grep, 2026-12-23                                                     |
| The Sentry scrub masks `ann@example.com` but **not** `ann%40example.com`, the form a query string carries    | `apps/web/lib/sentry-scrub.ts`, `EMAIL_ANYWHERE`; probed 2026-12-23  |
| Sentry's own query collection is off (`urlQueryParams: false`), so that gap is in the second line of defence | same file, `SENTRY_DATA_COLLECTION`                                  |

## Decisions

### D1. The lock: transaction-scoped in the app, on the CLI's own key

The core needs one run at a time. Without it, an admit that interleaves with `--remove` can leave an
invitation and an admission behind for someone who asked to be removed.

**In the app, a holder transaction takes `pg_try_advisory_xact_lock(ADVISORY_LOCK.admitCorrection, 0)`
on one connection and stays open across the Clerk calls.** Until those calls are done it touches no
table, so it holds no table or row lock while it waits. The core's reads run on a second connection.
**The admission is then written on the holder itself,** in a savepoint, and the holder commits. Losing
the lock and losing the write are therefore the same event: there is no gap between a check and an insert.

- PgBouncer pins one server connection to a transaction until it ends, so the lock holds there.
- A transaction lock and a session lock on the same key exclude each other, so the screen and the
  CLI (admit, remove and purge alike) cannot overlap. No migration, no second mechanism.
- **The holder is a client checked out by hand, with its own `error` listener.** `pg-pool` 3.14.0
  removes its listener at checkout, and `pg` 8.23.1 emits `error` when the server ends an idle
  connection. With no listener that is an uncaught exception, which would take down the function and
  every other request in it. The listener records the loss; the answer is `unsure`.
- The holder sets `idle_in_transaction_session_timeout` to 60 s, `SET LOCAL`, so a frozen function
  loses the lock and can write nothing.
- **The deadline lives in the port.** The SDK's calls can't be aborted, so racing the whole core
  against a timer would leave it running, able to send after the lock is gone. Instead no Clerk call
  _starts_ after 20 s, a read in flight is abandoned then, and a send in flight is awaited until 45 s, both measured from taking the lock.
  Once the holder ends, a `released` flag makes every later port call and write throw.
- **What is left:** a send that Clerk accepts after 45 s of silence. A retry finds that invitation
  and writes the admission, with no second email. A `--remove` in between can miss it, and so can its read-back in Clerk's
  dashboard, if Clerk accepts the send after both. So PR 3's runbook edit adds a rule: when the last
  answer for an address was `unsure`, a removal is not finished until Clerk's list is read again 15
  minutes later. The person could not set up a group from such an invitation: it has no admission. The weekly
  purge also counts a pending invitation with no admission.
- Cost: two of the pool's ten connections for a few seconds, a few times a month. PR 3 sets the
  route's `maxDuration` to 60 s.
- `locks.ts`'s header says no transaction may span a Clerk call. PR 1 amends it to name this
  exception and why.

| Alternative                            | Why not                                                                          |
| -------------------------------------- | -------------------------------------------------------------------------------- |
| The direct string in the app's runtime | Gives the web app the migration credential, for one screen                       |
| A lease row in a new table             | A migration and an expiry rule for what the existing key already does            |
| No lock: the unique index as backstop  | Stops two admissions, but not two emails, and not an admit crossing a `--remove` |

### D2. The core answers in words; each caller writes its own sentences

`packages/db/src/admit/` gets the decision, with a typed result. The CLI maps each word to the exact
line it prints today. The app maps each to a public word (D5).

- **The result is a tagged union** carrying what a sentence needs: `expiresAt` where an admission
  stands, the counts the CLI prints, and whether **this run** sent an invitation.
- **Moved:** `admitApply` and its helpers, `ADMIT_DAYS`, the email check, the port's type,
  `clerkCall`, `guardedPort`, and the port's body over a structural client type. No SDK import enters
  `src`: the CLI passes `createClerkClient`'s client and the app passes `clerkClient()`'s.
- **Stays in the script:** flags, `--remove`, `--purge`, the dry run, the production host pin, the
  key check, and every printed line.
- **The app cannot reach `--recover` or `--fresh`:** the package exports `admitAddress`, which fixes
  the mode to a plain admit. `program-imports.test.ts` pins its one importer.
- **The port keeps what the correction keeps and drops the rest in the function:** an account's primary
  address and whether it is verified; an invitation's id, address, status and creation time. Clerk's
  whole records now arrive inside a Vercel function instead of on the maintainer's machine.
- **The app never sends with a live key outside Production.** The CLI checks its key against its
  database host, because a shell can pair any key with any database, and so can a developer's
  `.env.local`. The app's port refuses to be built when the session bypass is armed, whatever key is
  set, and when the key starts `sk_live_` and `VERCEL_ENV` is not `production`. The answer is `unsure`.

### D3. The allowlist: a server environment variable

`OPERATOR_CLERK_USER_IDS`, comma-separated. `operatorUserIds()` in `env.ts` reads it from
`process.env` directly, as the session bypass does, because `SKIP_ENV_VALIDATION` turns the zod
schema off. It returns a `Set`, so membership is an exact match, never a substring.

- **Unset or empty means nobody.** An entry that isn't a Clerk user id (`CLERK_USER_ID_PATTERN`)
  throws, which fails the build that would have carried it.
- **Always empty on a Vercel Preview,** whatever the variable holds. It is read in Production and on a
  developer's machine. It never carries `NEXT_PUBLIC_`.
- **Not a table:** a row can be written by any bug that can write rows, and it needs a migration.
- **Not a household role:** an operator's authority is over no household, and roles stay a shared
  const plus a CHECK (`ID-1` item 6). `OperatorPrincipal` is for admitting only; `CAT-4`'s curator
  gets its own.
- Adding or removing an operator is an environment edit and a redeploy, by the maintainer. A real
  user id is never written in the repo, a PR or an issue: the runbook shows a placeholder.
- **An operator other than the maintainer is a privacy-notice change first:** the notice says the
  maintainer invites people.

### D4. Step-up: a sign-in within the last 10 minutes

**The helper is not built here.** `hasRecentSignIn` in `lib/dal/session.ts`, and the probe of a
Google-only account, are the join plan's PR 0 ([#1172](https://github.com/ralamode/mat-plan/pull/1172)): a PR of its own, built before whichever
of the join, `DEL-1` or this plan's PR 2 needs it first. This section says what the Admit page needs
from it.

The server asks `has({ reverification: 'strict' })`. At `@clerk/shared` 4.53.0
(`authorization.mjs`, `checkReverificationAuthorization`) this passes when the first factor was
verified under 10 minutes ago and no second factor exists; with a second factor, that one must be
fresh. A missing or malformed claim fails. So it fails closed, and it tightens by itself if the
operator enrolls a second factor.

**The page asks for 5 minutes and the action for 10** (`{ level: 'second_factor', afterMinutes: 5 }`
is the same check with another age). So a form that opens has at least five minutes left to be sent.

An impersonated session (Clerk's `actor` claim) is never an operator, however fresh. PR 2's allowlist
check refuses it itself, whatever the helper does.

**To refresh it, the operator signs out and signs in again with Google.** Clerk's in-place dialog
(`useReverification`) is not used:

- Its first factors are email code, phone code, password and passkey. Google is not one of them, and
  production allows Google only (runbooks.md, "Google only"). Clerk's guide says users without a
  listed factor "cannot reverify". Whether it would offer a code to a Google account's address is
  not documented.
- Clerk labels the `has({ reverification })` option a public beta, "not recommended for production
  use". The check is still used, because it fails closed and the CLI remains if it breaks.

**What it proves, plainly:** someone completed a Google sign-in in this browser within 10 minutes; or,
once the operator has a second factor, passed that one within 10 minutes, however old the Google sign-in. It
stops an old or stolen session. It does **not** stop a person holding the operator's unlocked phone,
where Google may sign back in with one tap. That matters here too: athletes use an adult's session on
a shared phone (SECURITY.md). Three things limit it: ten admits an hour (D8), a Sentry event on every
admit (D6), and an admission opens only a new, empty group, never an existing one.

⚠️ **Unverified until PR 0's probe:** that a Google sign-in resets the age claim (`fva`). If it does
not, PR 2 does not start and D4 is planned again. This page needs four things from PR 0:

- an age it can choose (5 and 10 minutes), with a missing claim, a malformed one or a throw read as
  not recent, each tested; and read as recent under the local-only test login, so the smoke can reach
  the form;
- the `fva` answer, read just after a sign-in and again 11 minutes later;
- whether Clerk's `oidcPrompt` option makes Google ask for the password again; if so, the page's button uses it;
- whether `/sign-in` returns to a `redirect_url` ahead of the provider's fallback path. PR 3 needs
  this one, and tries it first if PR 0 did not.

### D5. What the operator is told

The date is the stored end date, shown in the browser's time zone.

| Core answer                                                                             | Public word     | The screen says                                                                                                                                                    | Then                       |
| --------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- |
| This run sent, and an admission stands (its own, or another run's that landed first)    | `sent`          | "Invitation sent. It works until 6 January."                                                                                                                       | Admit someone else         |
| A usable pending invitation; the admission written                                      | `completed`     | "Their earlier invitation still works, so no new email was sent. It works until 6 January."                                                                        | Admit someone else         |
| A live admission already stood, and this run sent nothing                               | `standing`      | "Already admitted, until 6 January. This try sent no new email."                                                                                                   | Admit someone else         |
| An account exists, or a join admission stands                                           | `not_here`      | "This address can't be admitted from here. See "Admit a family" in the runbook."                                                                                   | Change address             |
| Their create admission expired                                                          | `expired`       | "Their admission ran out. Confirm with them again, then use the correction: --fresh, or --recover if they have already signed in."                                 | Change address             |
| An invitation that is accepted with no account, revoked, expired or too old; or several | `start_over`    | "An earlier invitation is in the way. Use the correction with --remove, then admit them again."                                                                    | Change address             |
| Clerk failed or timed out, an unreadable invitation, a lost lock, a database failure    | `unsure`        | "Couldn't confirm this went through. Try again: it won't send a second email. If it says this again, check the address, then see "Admit a family" in the runbook." | Try again · Change address |
| Another run holds the lock                                                              | `busy`          | "Another admit is running, maybe your last try. Try again in a minute."                                                                                            | Try again · Change address |
| (transport) the hourly limit, or the limiter can't be reached                           | `retry`         | "This try sent nothing. Too many tries, or the limit couldn't be checked. Wait a few minutes and try again."                                                       | Try again · Change address |
| (transport) the address fails the shared check                                          | `invalid`       | "That isn't a full email address. Check it and try again."                                                                                                         | Back at the field          |
| (transport) no sign-in proved within 10 minutes                                         | `confirm_again` | "This try sent nothing. We couldn't confirm a recent sign-in. Copy the address, then sign in again."                                                               | Sign in again              |
| (transport) no session, or not an operator                                              | `not_found`     | "This page isn't available for this sign-in. This try sent nothing."                                                                                               | Sign in again              |

- **A call that throws or never answers is shown as `unsure`.**
- **An accepted invitation with no account is `start_over`, not `not_here`.** The spec collapses only
  the account and the join. For this one, plain admit, `--recover` and `--fresh` all refuse, and
  `--remove` then admit is what works. The runbook's table has no row for it; PR 3 adds one.
- `not_here`'s join case answers before Clerk is called, so timing can still tell the two apart.
  Accepted: the only person who can measure it is the operator, who can run the correction.
- **The address check is one helper in `packages/shared`,** used by the zod schema and by a plain
  admit: printable ASCII, at most 254 characters, and a dot in the domain. The dot is new, and it stops
  `ann@gmail` before Clerk rejects it on every retry. **`--remove`, `--recover` and `--fresh` keep
  today's check without the dot,** so an address stored before the change can still be removed.

### D6. What leaves the server

- **To Clerk:** the address, as today. **To the client:** a word and an end date, never the address.
  The screen shows the address from its own field.
- **To Sentry:** one `info` event per attempt that passes the gate, tagged `admit_outcome` with the
  word. No address, no user id, so with two operators it would not say which. An admit the operator
  didn't make shows up here.
- **To logs:** nothing. Database errors go through `quietDbErrors`, and Clerk errors through
  `clerkCall`, which keeps a status and a code.
- **The scrub gains `%40`** as an address separator, because the account lookup puts the address in a
  query string, and an outgoing-request breadcrumb rides on the `admit_outcome` event too.

### D7. No `clientId`

AGENTS.md asks for a client id with a UNIQUE key on a mutation. Here the address is the key: at most
one live create admission per email is already a unique index. A replay of a `sent` has one effect and
answers `standing`, not the identical first answer; its sentence says only that _this try_ sent no
email. Storing an id would take a migration to turn one correct sentence into another.

**One replay is not covered:** an admit whose reply was lost, then a `--remove`, then "Try again" on the
old page. That sends a new invitation. It takes a deliberate tap by the person who just ran the removal,
and step-up refuses it once the sign-in is 10 minutes old. The runbook's removal says to close the page first.

### D8. Ten admits an hour, and closed when the limiter is down

`OPERATOR_ADMIT_RATE_LIMIT`, 10 per hour per user, with its own checker as the export limit has. The
shared entry check still runs first with its usual budget, so anyone signed in who has used that up is
answered `retry` before the allowlist is read. It is the same answer every action gives them. Unlike every other limit in the app this
one **refuses** when Upstash errors or times out, or when it is not configured in production: each call
can email a stranger, and the CLI is there if Upstash is down. Unconfigured on a developer's machine
or in CI, it allows.

## The flow

```mermaid
sequenceDiagram
  participant O as Operator
  participant A as admitAction
  participant H as Holder transaction
  participant D as Database
  participant C as Clerk
  O->>A: address
  A->>A: session, allowlist, step-up, hourly limit, body
  A->>H: take the admit lock
  H-->>A: held (or busy)
  A->>D: does an admission already stand?
  A->>C: accounts, then invitations, for this address
  A->>C: create the invitation
  A->>H: write the admission on the holder
  H->>D: commit, which releases the lock
  A-->>O: one word and the end date
```

## PR 1 — the admit core as a runtime module

`refactor(db): the admit correction's rules move to a module the app can call`. Strict (corrections;
the write path). About 400 moved lines and 200 new ones.

| Path                                                           | Change | What & why                                                                                                                                              |
| -------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/admit/core.ts`                                | NEW    | The K13 decision, returning `AdmitOutcome`; `admitAddress` (plain mode only)                                                                            |
| `packages/db/src/admit/clerk-port.ts`                          | NEW    | The port's type, `clerkCall`, `guardedPort`, `isForAddress`, the port body over a structural client                                                     |
| `packages/db/src/admit/lock.ts`                                | NEW    | `withAdmitLockTx`: the holder, its `error` listener, the `released` flag, the write on it (D1)                                                          |
| `packages/db/src/admit/driver-error.ts`                        | NEW    | `driverErrorOf`, moved from `redact.ts` (which re-exports it): the core needs it to recognise the unique-index loss, and `src` may not import `scripts` |
| `packages/shared/src/admission-email.ts` + test                | NEW    | The one address check (D5)                                                                                                                              |
| `packages/db/scripts/corrections/fake-clerk.ts`                | EDIT   | Imports the port's type from its new home                                                                                                               |
| `docs/privacy/data-inventory.md`                               | EDIT   | Its staleness command also watches `packages/db/src/admit`                                                                                              |
| `packages/db/src/index.ts`                                     | EDIT   | Exports `admitAddress`, `withAdmitLockTx`, the port factory and their types; nothing for recover or fresh                                               |
| `packages/db/src/writers/locks.ts`                             | EDIT   | The header names the exception and its reason                                                                                                           |
| `packages/db/scripts/corrections/{admit,clerk-invitations}.ts` | EDIT   | The wrapper: flags, checks, remove, purge, and words mapped to today's lines                                                                            |
| `packages/db/scripts/{verify,concurrency}/admit.ts`            | EDIT   | Import paths; the two new race cases below                                                                                                              |
| `packages/db/scripts/mutations/` 680, 948–965                  | EDIT   | Those whose target moved are cut again; each must still turn `db:verify` red                                                                            |
| `apps/web/test/program-imports.test.ts`                        | EDIT   | The new exports, pinned to no importer until PR 3                                                                                                       |
| `docs/features/write-path.md`, `.github/SECURITY.md`           | EDIT   | The paths they cite                                                                                                                                     |

`clerkCall` throws a port error of its own instead of `CorrectionRefusal`; the script turns it back into
today's line.

**Tests.** `admit.test.ts` keeps every expected line; only its imports change, plus two new cases: a plain admit refuses an address with no dot in its domain, and `--remove` still
takes one. New:

- **Every core answer** through `admitAddress` with a fake Clerk on PGlite, one `it.each`: the answer,
  the exact port calls, and the row count.
- **The deadline:** the fake holds `listInvitations` open past it. After `unsure`, the gate opens; no
  further port call happens and no row exists. Two more hold `createInvitation`: let go between 20 s and
  45 s, `sent` and one row; held past 45 s, `unsure`, and no row once it lands.
- **In `db:concurrency`** (two real connections; PGlite has one): a transaction holder refuses a session
  holder, and the reverse; a holder terminated during the Clerk calls gives `unsure`, no row, and a
  process that is still running.
- **A mutation patch** for the concurrency runner that takes the lock outside the holder transaction.
  The exclusion case must go red.
- `fake-clerk.ts` answers as the real port does for each invitation status in D5, checked row by row.

## PR 2 — the operator allowlist

`feat(auth): a list of who may open operator pages, not used by any page yet`. Strict (auth). Starts
after the join plan's PR 0 (D4).

| Path                                          | Change   | What & why                                                                                                                                                                     |
| --------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/lib/env.ts`                         | EDIT     | `operatorUserIds()`: read outside zod, exact-match `Set`, throws on a malformed id, empty on Preview (D3)                                                                      |
| `apps/web/lib/dal/session.ts`                 | EDIT     | `sessionIsBypassed()`, for PR 3's port (D2). `hasRecentSignIn` is already there, from PR 0                                                                                     |
| `apps/web/lib/dal/operator.ts`                | NEW      | `operatorOrNull()` refuses an `actor` session and returns a branded `OperatorPrincipal`, which PR 3's DAL call requires by type                                                |
| `apps/web/lib/dal/{session,operator}.test.ts` | EDIT/NEW | Unset, empty, listed, unlisted, no session; an `actor` claim; `auth()` throwing; the variable on Preview, and with `SKIP_ENV_VALIDATION` set; `sessionIsBypassed()` on and off |
| `apps/web/test/bypass-is-contained.test.ts`   | EDIT     | The bypass is still read in `session.ts` alone, which gains `sessionIsBypassed()` for PR 3's port                                                                              |
| `.github/SECURITY.md`                         | EDIT     | The operator: who, how they are listed, and what step-up does and doesn't prove for this page (D4)                                                                             |
| `docs/runbooks.md`                            | EDIT     | "Add or remove an operator": the variable, Production only, redeploy, read back; a placeholder id only, and the notice rule (D3)                                               |
| `docs/privacy/data-inventory.md`              | EDIT     | The allowlist: an operator's Clerk user id, held in Vercel's environment settings, until removed                                                                               |

`getHouseholdScope()` is not involved: the gate opens no household's data.

## PR 3 — the screen

`feat(operator): admit an adult from a page only the operator can open`. Strict (it writes
admissions and sends invitations). Its three-lens UX panel ran on this plan.

| Path                                                                           | Change | What & why                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/shared/src/operator/admit.ts`                                        | NEW    | `admitInputSchema = z.strictObject({ email })`; the public words; the result schema                                                                                                                                            |
| `apps/web/lib/dal/operator-admit.ts`                                           | NEW    | `admitForOperator(principal, email)`: the port over `clerkClient()`, the lock, the core, D5's mapping, D6's event                                                                                                              |
| `apps/web/lib/dal/scoped.test.ts`                                              | EDIT   | `admitForOperator` joins `ALLOWED_UNSCOPED`. The reason: an admission comes before any household, so there is no scope to hand it. It reads and writes `admissions` only, and learns that a join admission exists, never whose |
| `apps/web/lib/rate-limit.ts` + test                                            | EDIT   | `OPERATOR_ADMIT_RATE_LIMIT` and its checker (D8)                                                                                                                                                                               |
| `apps/web/app/operator/layout.tsx`                                             | NEW    | `<ClerkRoot>`, which the sign-in-again button needs and `pages-need-a-session.test.ts` requires                                                                                                                                |
| `apps/web/components/operator/sign-in-again.tsx` + test                        | NEW    | The button, and its placeholder for the harnesses that run without Clerk keys                                                                                                                                                  |
| `apps/web/app/operator/admit/page.tsx`                                         | NEW    | `requireSession()`, then `notFound()` unless an operator; the recent-sign-in check picks which state renders                                                                                                                   |
| `apps/web/app/operator/admit/actions.ts` + registry                            | NEW    | Order: Sentry wrapper with no options, `enterMutation(TRANSPORT_REFUSALS)`, operator, step-up, hourly limit, zod, DAL. The gate is before zod, so a bad body tells a stranger nothing                                          |
| `apps/web/components/operator/admit-form.tsx` + copy                           | NEW    | The form below                                                                                                                                                                                                                 |
| `apps/web/lib/sentry-scrub.ts` + test                                          | EDIT   | `%40` (D6)                                                                                                                                                                                                                     |
| `apps/web/test/{action-matrix,program-imports.test}.ts`, `server-actions.json` | EDIT   | The new action and its one permitted importer                                                                                                                                                                                  |
| `apps/web/app/design/program/preview-harness.tsx`                              | EDIT   | Every state of the screen, driven by fake actions                                                                                                                                                                              |
| `apps/web/scripts/e2e-local.ts`, `.github/workflows/ci.yml`, `.env.example`    | EDIT   | The committed fixture user is listed as an operator, in the harnesses only                                                                                                                                                     |
| `docs/decisions/0010-api-transports.md`                                        | EDIT   | A dated delta: § 1 gains **Operator actions** (admit): Server Action → DAL on the web; **none** for a native client                                                                                                            |
| `docs/runbooks.md`                                                             | EDIT   | "Admit a family" opens with the screen and its address; the correction's plain admit is the fallback. Two new entries: an accepted invitation with no account (D5), and "Sent to a wrong address"                              |
| `docs/specs/manual-1-what-is-still-done-by-hand.md`                            | EDIT   | Row A1's stopgap retires                                                                                                                                                                                                       |
| `docs/privacy/data-inventory.md`                                               | EDIT   | § What the privacy documents must say                                                                                                                                                                                          |
| `docs/privacy/notice.md`                                                       | EDIT   | § What the privacy documents must say                                                                                                                                                                                          |

PR 3 changes `ci.yml`, `server-actions.json` and `action-matrix.ts`, all in `.github/verifier-paths`, so
the maintainer approves its `verifiers` run and merges it.

### What the privacy documents must say

These lines are true today and stop being true in PR 3. Each is edited there, with a dated re-read
line in both files.

| Document  | The line today                                                                  | What changes                                                                                                                   |
| --------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Notice    | The app reads an account at Clerk "while you have no group"                     | An operator's admit also looks up whether the typed address has an account, members included                                   |
| Notice    | "If you were invited": who holds the address                                    | It also passes through Vercel when the maintainer types it                                                                     |
| Notice    | "One thing is sent on purpose" to Sentry                                        | Three: that one, setup's outcome (already missing today), and the admit's outcome                                              |
| Notice    | "This app never asks you to type an email address"                              | Re-read: still true for everyone who isn't an operator. It gains "except the maintainer, to invite someone"                    |
| Inventory | `admissions`, and the admission-email retention row                             | Written by the app as well as by the correction                                                                                |
| Inventory | "read by two things"                                                            | A third reader                                                                                                                 |
| Inventory | Clerk, at an invitation: "by the maintainer-run admit correction"               | The app can send it. Clerk's whole records arrive in a Vercel function, and D2's fields are kept                               |
| Inventory | Clerk, read at setup: "never read for a member"                                 | True of setup's read only; the admit's lookup is separate and can match a member                                               |
| Inventory | The Sentry row                                                                  | The `admit_outcome` event                                                                                                      |
| Both      | Upstash: three kinds of counter (inventory), which expire "in minutes" (notice) | A fourth, the hourly admit limit, for an operator only: it lasts an hour and shows that an operator admitted, and roughly when |

### The screen

One column at `/operator/admit`, headed and titled "Admit someone". The app shell is given no
athletes; it has the same Home link Settings has. The "Signed in as …" line shows on every state.

1. **If the last sign-in is over 5 minutes old,** there is no form, so nobody types an address and then
   loses it. "Sign in again to admit someone. This page needs a recent sign-in. Choose this same
   account." One button, "Sign in again", forgets the rail's athletes, signs out, and comes back here
   after Google. The way back is a constant in the code, never read from the URL.
2. **The form.** One field, "Their Google email address", with the hint "Paste it from their message.
   They can't get in with a different one." Above it: "Only after you've confirmed the request with
   them." Both lines describe the field to a screen reader. `type="email"`, `autocomplete="off"`,
   `autocapitalize="none"`, `spellcheck="false"` (some browsers send spell-checked text to a server),
   `noValidate` on the form, and our own error under the field (`role="alert"`, `aria-invalid`).
   Button: "Continue".
3. **Confirm.** The address as it will be sent (trimmed, lower case) on its own line, under "Check it
   against their message, letter by letter." Then: "Clerk emails them an invitation now, unless an earlier one still works. A new one works for 14 days and lets them set up one group." Buttons: "Send invitation" and "Change address". An email
   can't be taken back, so this step earns its tap.
4. **While it sends:** "Sending the invitation… this can take up to a minute", announced from a live
   region that was already on the page. Both buttons are `aria-disabled` and keep focus. A second send
   is ignored, and so is an answer that arrives after the screen has moved on.
5. **The result** is D5's sentence with the address above it and D5's buttons below. On `sent` and `unsure` it adds:
   "Wrong address? Run the correction with --remove now. See "Sent to a wrong address" in the runbook."
   On `completed` and `standing` it adds instead: "If nobody should have been invited at this address, see
   "Sent to a wrong address" in the runbook." There the address may be someone else's valid invitation. On `confirm_again` the address stays on screen, selectable.

**Focus never falls to the page:**

| After                                 | Focus goes to                                                                                        |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Continue                              | The confirm step's heading, described by the address. **Never "Send invitation"**                    |
| Change address                        | The field, with its value kept                                                                       |
| A result, the same one twice included | The result's text (`tabIndex={-1}`, from a counter effect, as setup does). No `role="alert"` as well |
| Try again                             | Stays on that button, which stays in place, `aria-disabled`, while it sends; the old sentence clears |
| Admit someone else                    | The field, empty                                                                                     |
| `invalid`                             | The field, with its error                                                                            |

**A double tap cannot send.** "Send invitation" ignores a tap within `DOUBLE_TAP_MS` of "Continue"
(`isSameTap`) and a held Enter (`event.repeat`).

Buttons use `CTA_CLASS`, stacked, because the pair does not fit 360px at 200% text. The address wraps
with `NAME_WRAP_CLASS`. Success does not use the green "done" token, which means "logged" here.

The address is never put in the URL, the page title or browser storage. Published screenshots show an
`example.com` address.

**"Sent to a wrong address" (new runbook entry):** first check that nobody was meant to be invited at
that address. Then close the page, run `--remove` for it at once and read it back. If
someone already made a Clerk account from it, follow "Before setup", steps 3 and 4. If they already set
up a group, that is the household path.

### Tests

- **Boundary, at the action:** no session, a signed-in non-operator, a stale sign-in, the hourly limit
  reached, the limiter down, and a bad body, each with zero Clerk and zero admission calls. The first
  two answers are byte-identical.
- **No household id:** a body with `householdId` or `household_id` beside a valid email is `invalid`,
  with zero calls.
- **Every word in D5** through `admitForOperator`, one `it.each` with a fake Clerk on PGlite: the word,
  the end date, the port calls and the row count.
- **No live key outside Production:** the bypass armed with a live-shaped or a test-shaped key, and a
  live-shaped key on a
  developer's machine, each make zero Clerk calls.
- **Replay:** the same address twice gives `sent` then `standing`, one invitation created and one row.
- **The collapse:** an account and a join admission give byte-identical answers.
- **The scrub:** a Clerk error whose message, `errors[].meta` and `cause` all hold the address, raised
  through the real action, wrapper and `beforeSend`. The address, plain or `%40`-encoded, is in no
  event, breadcrumb or console call, and the breadcrumb's URL is asserted whole, with no query, using a
  long local part that holds a `+`: the mask alone can leave the start of one. Deleting `clerkCall`'s catch must turn it red. The same check runs
  on the `admit_outcome` event of a `sent` and a `not_here`, with request breadcrumbs that carry the
  address; it also holds no `user` and no `user_…` id.
- **The page and form:** a non-operator gets not-found; each row of the focus table, with focus moved
  elsewhere first; a double tap and a held Enter send nothing; a thrown call shows `unsure`.
- **e2e:** the fixture user is an operator and there are no Clerk keys, so a submit ends at `unsure`.
  The other states run through the preview harness: axe, 360px, and 200% text on each.
- **By hand, on the development instance:** the sign-in-again round trip, and two tabs at once through a
  pooled connection string, expecting one `busy`. CI's race cases run on plain Postgres, so this is the
  only check of the PgBouncer claim in D1.
- **By hand after deploy:** one real admit on production by the maintainer, read back with the
  correction's dry run, and in Clerk's dashboard: one pending invitation for that address. The dry run
  alone never asks Clerk.

## What the other rows reuse

- **The join:** PR 1's port and lock. Its admission carries a household id, so it needs its own entry
  point in the core, not `admitAddress`. [beta-1.md](../milestones/beta-1.md) says whichever of the
  two starts first does the re-hosting; if the join does, PR 1 here shrinks to `admitAddress`.
- **A stranded invitation** (sent, but no admission written) is a gap the data inventory already
  records: once expired it is neither counted nor deleted. This screen can make one through `unsure`, so that
  sentence asks for a retry, which finishes it.
- **`PURGE-1`** ([plan](./purge-1-scheduled-purge.md)) counts unused admissions and reminds; a person
  deletes, with `--purge`. The screen writes the same rows, so its counts need no change, and
  `--purge` shares the lock (D1). This plan neither lists nor deletes unused admissions.
- **The "No group for this account" screen** (`INVITE-1`'s) is where an invitee lands with the wrong
  Google account. This plan only lowers the odds, with the hint on the field.

## `ID-1`

1. The operator is a login in an environment variable; no profile is tied to it.
2. `getHouseholdScope()` stays the only way to a household's data. The admit takes no scope because it
   comes before one: it reads and writes `admissions` alone, and is named in `ALLOWED_UNSCOPED`.
3. An admission says nothing about how many memberships a login has.
4. No athlete-to-household key is added.
5. Nothing depends on age.
6. Household roles are untouched.

## Risks / rollback

- **The core changes behaviour while it moves.** The CLI's expected lines are unedited, the mutation
  patches still turn red, and PR 1 ships with no app importer.
- **`unsure` leaves an invitation with no admission.** Retry finishes it; `--remove` clears it. Both are
  in the sentence or the runbook.
- **A Clerk update changes the claim.** The gate fails closed; the CLI still admits.
- **The allowlist is wrong in production.** Too short: the operator sees not-found. An id not
  theirs: the runbook reads the value back, and each admit raises an event.
- **Rollback:** unset the variable and the screen is gone for everyone, with no deploy of old code.
  No migration, so nothing to reverse.

## Out of scope

`--recover`, `--fresh`, `--remove` and `--purge` on screen; a list of who was admitted; inviting a
second adult; a public request form (`INVITE-1`); any other operator page; a link to the page from
the app's menus (one user, a few times a month: the runbook gives its address).

## Open questions

None for the maintainer. D4's unverified point is settled by the join plan's PR 0.

## Review-response log (adversarial panel)

### Round 1, 2026-12-23

> Lenses: security, privacy, correctness; UX lenses 1–3. Models: security, privacy, correctness · fable;
> UX lenses 1–3 · opus. About 770k subagent tokens. P0 0 · P1 23 · P2 27, before duplicates. Every P1
> was checked against the code; all 23 hold.

| Finding                                                                        | Verdict | What changed                                                                                                                  |
| ------------------------------------------------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Security P1-1: the send runs on the 120-per-5-minutes budget, which fails open | holds   | D8                                                                                                                            |
| Security P1-2: a third unscoped DAL function, not named                        | holds   | PR 3's `scoped.test.ts` row; `ID-1` item 2                                                                                    |
| Security P1-3: the allowlist check rests on zod, which can be switched off     | holds   | D3. Pushed back in part: a developer's machine may list an operator, or the by-hand checks can't run. Preview is always empty |
| Privacy P1-1: no edit to the notice                                            | holds   | § What the privacy documents must say                                                                                         |
| Privacy P1-2: the inventory row covers two of eight places                     | holds   | Same section; D2 names the fields kept                                                                                        |
| Privacy P1-3: the `admit_outcome` event has no scrub test                      | holds   | Tests, the scrub                                                                                                              |
| Correctness P1-1: the deadline drops the lock while the core can still send    | holds   | D1: the deadline is in the port; the `released` flag; PR 1's deadline test                                                    |
| Correctness P1-2: a terminated holder is an uncaught exception                 | holds   | D1: own client and listener; the race case asserts the process survives                                                       |
| Correctness P1-3: most answers and the lock have no test that can fail         | holds   | PR 1's and PR 3's `it.each`, the replay case, the mutation patch                                                              |
| UX 1 P1-1 and UX 2 P1-1: "Sign in again" has no provider and no way back       | holds   | The layout and button rows; screen state 1; PR 0's probe                                                                      |
| UX 1 P1-2: a sign-in that goes stale mid-flow has no screen                    | holds   | D4's 5 and 10 minutes; `confirm_again` keeps the address on screen                                                            |
| UX 1 P1-3 and UX 2 P1-5: no waiting state                                      | holds   | Screen state 4                                                                                                                |
| UX 1 P1-4 and UX 3 F4: `standing` can say nothing was sent after an email went | holds   | D2 records whether this run sent; both sentences                                                                              |
| UX 1 P1-5: the end date is never shown                                         | holds   | D2's `expiresAt`; D5                                                                                                          |
| UX 2 P1-2: focus is lost between steps                                         | holds   | The focus table                                                                                                               |
| UX 2 P1-3: a double tap or held Enter can send                                 | holds   | Screen, "A double tap cannot send"                                                                                            |
| UX 2 P1-4: refusals have no button, four answers have no words                 | holds   | D5's last column and transport rows                                                                                           |
| UX 3 F1: undoing a wrong address is one vague line on one state                | holds   | Screen state 5; the runbook entry                                                                                             |
| UX 3 F2: `unsure` says "try again" for failures that never clear               | holds   | D5: the sentence, and the dot in the domain                                                                                   |
| UX 3 F3: two refusals name a command that then refuses                         | holds   | D5: `expired`, `not_here`, and accepted-with-no-account moves to `start_over`                                                 |

**P2s.** All taken in the plan except these:

- _A Settings link for the operator_ (UX 1 P2-4): not built. One user, a few times a month; the runbook
  gives the address.
- _Name who admitted in the Sentry event_ (security, also found): not added. There is one operator, and
  the event holds no identity on purpose. A second operator reopens it, with the notice (D3).

**The re-check.** Each lens re-read the fixes to its own findings: P0 0, P1 0, every P1 closed. The fixes
themselves brought six P2s, all taken: "Nothing was sent" after a retry (UX 1 and UX 3), the wrong-address
line on `standing` (UX 3), no focus row for "Try again" (UX 2), the Upstash line in the notice (privacy), a
live key on a developer's machine (security), and the untested send in flight (correctness).

**The external read,** once, by Codex on the plan at `a42c3f80a`. It isn't owed for a plan; it ran
because the screen will write to production. P0 2 · P1 6 · P2 2 as raised.

| Finding                                                              | Verdict                                                                                                                                                                                                                              | What changed                         |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| C1 (P0): the test bypass plus a live key sends real invitations      | holds at P1: it takes both misconfigurations on a developer's own machine, and a deployment can't arm the bypass                                                                                                                     | D2, and its test                     |
| C2 (P0): a send can land after a removal was read back               | holds at P1: the invitation has no admission, so it opens nothing; D1's claim that the read-back catches it was false                                                                                                                | D1's 15-minute second read           |
| C3 (P1): a late "Try again" re-admits someone just removed           | held at P2: one deliberate tap, within 10 minutes of a sign-in                                                                                                                                                                       | D7; the runbook entry                |
| C4 (P1): the stricter address check blocks `--remove`                | holds                                                                                                                                                                                                                                | D5; PR 1's new case                  |
| C5 (P1): a fresh second factor passes with an old Google sign-in     | held at P2: the check is the one intended, but two sentences overstated it                                                                                                                                                           | D4; `confirm_again`                  |
| C6 (P1): an unreadable answer to the send still writes the admission | rejected: Clerk accepted the send, so the email went. Writing with a computed date finishes the job in one step, where refusing would need a retry. It is the correction's behaviour today, and a failed send already writes nothing | none                                 |
| C7 (P1): the mask can leave the start of a long encoded address      | held at P2: queries are cut before the mask, which is the second defence                                                                                                                                                             | The scrub test asserts the whole URL |
| C8 (P1): a rate-limited stranger gets `retry`, not `not_found`       | held at P2: every action answers so, and it says nothing about operators                                                                                                                                                             | Acceptance; D8                       |
| C9 (P2): the confirm step promises an email that may not go          | holds                                                                                                                                                                                                                                | Screen state 3                       |
| C10 (P2): the production check never asks Clerk                      | holds                                                                                                                                                                                                                                | The by-hand check                    |

### After the reviews, 2026-12-23

The step-up helper and its probe moved out of PR 2 to the join plan's PR 0 ([#1172](https://github.com/ralamode/mat-plan/pull/1172)), so that three
plans share one. What the lenses checked is kept as D4's four needs. The `actor` refusal stays here, in the allowlist check.
