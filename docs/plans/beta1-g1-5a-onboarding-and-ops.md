# BETA1-G1 chunk 5a — lane O: household setup, the starter screen, and the launch documents

> Backlog: [plan.md](../plan.md#beta1-g1) row `BETA1-G1`, chunk 5a of the
> [G1 spec](../specs/beta-1-g1-first-invited-family.md#chunks-in-order). Branch of this plan:
> `docs/beta1-g1-5a-lane-o-plan`. Each later PR cuts its own branch (§ The PRs).
> Written against `main` at `ab5da661`; reshaped by a ten-lens panel the same day (§ Review-response log).

## Where this sits

- **Pillar:** Beta 1, gate 1 (G1a, the invite). **Milestone:** [beta-1.md](../milestones/beta-1.md),
  bars `o4`, `o5r`, `o0`, `o5`, `s2e` and `o5s` of its Gantt.
- **This plan:** lane O's whole G1a queue. That covers the A3 probe's answer, O3's and O4's tests,
  O5's documents, the setup and "not linked yet" screens (O1), lane O's e2e over them, and the
  starter screen (O2).
- **What gates it:** the documents and tests need no contract. The screens wait for Gate A (chunk 0
  frozen, PR 11). Each screen goes live only at its Gate B, through the contract owner's integration
  PR.
- **What waits on it:**
  - migration (a) waits for O4's test;
  - migration (c) waits for O5's runbook sections, and for PRIV-3 2b and 3, which follow them
    (sequencing thread, 2026-12-01: (c) carries the admissions row of the household-delete table;
    (d) no longer edits `docs/runbooks.md` and is independent of all three);
  - slice 2's milestone, "Signing in with an invite creates a household", waits for lane O's e2e.

_Roadmap alignment (2026-12-01): advances `BETA1-G1` chunk 5a and slice 2. It keeps `INVITE-1` and
G2's in-app invites open, because the "not linked yet" copy is true of a join admission too (RG48).
It keeps `ID-1`'s six items (§ Review-response log). It gates nothing outside G1a. Checked against
the private roadmap; nothing to add here._

## Goal

Lane O makes the first invited family's first five minutes work. An admitted adult signs in, reads
the privacy notice, names the household and adds the first athlete. Anyone else is told plainly that
the account is not linked, and nothing is created for them. Around that, lane O writes the documents
the invite cannot go out without: the tester guide, the incident page and O5's runbooks. It also adds
the two tests that keep the data inventory and the no-age rule honest as G1's migrations land.

**Lane O owns no writer, DAL or action.** Those are the contract owner's: `setupHousehold` in
`apps/web/app/setup-actions.ts`, `copyStarter`, the screen resolver, the e2e principal seam, and
every composing page under `app/p/` and `app/programs/`. Lane O builds the screens they call,
against chunk 0's fixtures, and then the e2e over them once they are live.

## The A3 probe — answered: yes, and closed live on the development instance

The spec's assumption A3 reads: _"The DAL can read a user's verified primary email from Clerk's
Backend API"_. It gates slice 2: if it failed, `setupHousehold` would wait. The board was told on
2026-12-01.

**What was checked.** The check ran against the pinned SDK, `@clerk/nextjs` 7.10.4 (`apps/web/package.json`).
That pin brings `@clerk/backend` 3.31.1 and `@clerk/shared` 4.48.0. It ran in a worktree installed
from the lockfile. The security and correctness lenses re-checked every claim below against the same
`node_modules`.

- **The call.** `(await clerkClient()).users.getUser(userId)` sends `GET /v1/users/{id}` to the
  Backend API, authenticated by `CLERK_SECRET_KEY`. `lib/env.ts` already holds that key, server only.
  `currentUser()` makes the same call inside
  (`@clerk/nextjs/dist/cjs/app-router/server/currentUser.js:30-34`: `auth()`, then `users.getUser`).
  No dashboard-set claim is involved, so the read stays inside A3 as the spec bounds it.
- **The field.** `User.primaryEmailAddress` is a getter that finds the `emailAddresses` entry whose
  `id` matches `primaryEmailAddressId` (`@clerk/backend` `dist/index.js:3930`). It returns `null` when
  there is no match. `EmailAddress.fromJSON` keeps `verification`, which may itself be `null`
  (`:3687`). Its `status` is typed `'unverified' | 'verified' | 'transferable' | 'failed' | 'expired'`
  (`@clerk/shared` `dist/types/verification.d.ts:31`). `transferable` belongs to an OAuth attempt
  for an account that does not exist yet; the match refuses it like every other non-`verified` value.
- **The runtime proof.** An offline script drove the real `users.getUser` path. `fetch` was stubbed
  before the SDK was imported, and each user was shaped like a Google sign-in:

  | Case                                                  | `primaryEmailAddress` | `status`     | Verified primary email |
  | ----------------------------------------------------- | --------------------- | ------------ | ---------------------- |
  | A verified Google email                               | the email             | `verified`   | **the email**          |
  | An unverified primary, with a verified second address | the primary           | `unverified` | **none**               |
  | No primary address                                    | none                  | none         | **none**               |

**The live read: closed, 2026-12-01.** The maintainer signed in once with their own Google account
on the **development** Clerk instance (M1), and a read-only script listed the most recent sign-in. It
printed only these fields: `signedInWithGoogle: true`, `primaryExists: true`,
`primaryStatus: 'verified'`, `primaryStrategy: 'from_oauth_google'`. The sign-in time matched the
maintainer's sign-in. No email, name or user id was printed, and nothing was written. **The
maintainer decided that development is enough, and production is not read** (M4). If production
ever differs, O1's first end-to-end test there fails closed with "not linked yet", because every
non-`verified` answer refuses.

### What the setup DAL owes (chunk 2w, the contract owner's)

Lane O writes no DAL. These are the obligations the probe and the panel found, handed to chunk 2w's
setup PR and its plan, which cites this section rather than restating it.

1. **The identity is the primary address, by its own status.** The compared value is
   `primaryEmailAddress.emailAddress`, trimmed and lower-cased by the same helper the admit
   correction uses (K13 stores the email lower-cased), and only when that same object's
   `verification?.status === 'verified'`. Never "any verified address" and never
   `emailAddresses[0]`. The reason is the spec's: one deterministic identity per login (K13), and
   the status read from the object whose address is compared. A verified secondary address is the
   adult's too, but it is not the identity the admission was issued against.
2. **The order** (K13: the same-id check runs first; RG10):
   1. session, then the shared transport's rate limit, then zod;
   2. the replay lookup by `used_client_id` among the caller's memberships, then any membership:
      both answered **with no Clerk call**;
   3. the Clerk read, outside any transaction;
   4. one transaction: re-check no membership, then consume the admission with a single conditional
      statement (`UPDATE admissions SET used_at = now(), used_client_id = $c WHERE email = $e AND
used_at IS NULL AND household_id IS NULL AND expires_at > now() RETURNING …`, the database's
      clock), then the household and the owner membership, then the same admission's use is
      completed: `household_id` set to the new household and `email` cleared (K13: "on use its email
      is cleared and it records its household"), so it is erased with the household;
   5. `23505` on `uq_household_members_clerk_user` is mapped to K13's rows, never thrown.
3. **One predicate.** The eligibility predicate is one exported function, imported by both the
   screen resolver and the writer, and the import is pinned. A join admission fails it at both call
   sites (RG48).
4. **The cost rule.** Clerk is read only for a signed-in adult with no membership, wrapped in React
   `cache()` so one render makes one call. A reload of the not-linked page is one Backend API call;
   the resolver has no per-user limit at G1, accepted as a `docs/tech-debt.md` row by chunk 2w.
5. **Clerk failing.** A throw, 429, 5xx or 404 from `getUser` answers `retry` from the writer and
   "not linked yet" from the resolver. Sentry gets a fixed tag, never Clerk's message or body.
6. **What the server now receives, and where it must not go.** `getUser` returns the whole user:
   every address, the name, the picture URL, the Google account and sign-in times. This is the
   app's first Backend API read (`git grep clerkClient` finds none today), so:
   - the DAL projects the `User` to `{ verifiedPrimaryEmail: string | null }` inside one function,
     and the object never leaves it; `Sentry.setUser` is never called;
   - **the scrubber learns two masks:** a Clerk user id (`user_[A-Za-z0-9]+`) and an email-shaped
     string, or drops `http` breadcrumbs to `api.clerk.com`. Today `apps/web/lib/sentry-scrub.ts`
     masks UUIDs only, and `@sentry/nextjs` keeps the outgoing-fetch breadcrumb, so the not-linked
     path's tagged event would carry `GET https://api.clerk.com/v1/users/user_…`;
   - the predicate's `admissions WHERE email = $1` read goes through `lib/dal/quiet-db-errors.ts`,
     as the membership read does, so a failed query never prints the email to Vercel's log;
   - `notice.md`'s "This app reads none of it except to know which account signed in" (lines 92-94)
     and the §7 Clerk row become false with this read. Chunk 2w's setup PR rewrites them.
7. **Tests it owes** (`program/owed.test.ts` gains them for chunk 2w's setup PR), with the Clerk
   client mocked by `vi.mock`:
   - a verified primary matches, case-insensitively against the stored lower-cased email;
   - an unverified primary with a verified secondary refuses;
   - a `null` primary refuses, and so does a `verification: null` primary;
   - `transferable`, `expired` and `failed` each refuse;
   - a member and a replay each cause **zero** `getUser` calls;
   - a Clerk throw answers `retry`, and its tag carries no Clerk text;
   - a scrubber test: a breadcrumb carrying a Clerk user id and an email is masked;
   - after a successful setup, the used admission has `household_id` set and `email` NULL.

**A trap the probe hit, recorded in [lessons.md](../lessons.md).** `@clerk/backend` binds `fetch`
when it is imported (`dist/index.js:1596`, `fetch.bind(globalThis)` at module scope). A stub
installed after the import is never called, and the request goes to `api.clerk.com`. The first run
did exactly that, with a made-up key: Clerk answered 401, and no real key or user data was sent.

## Acceptance

From the spec's [§ Onboarding and ops](../specs/beta-1-g1-first-invited-family.md#onboarding-and-ops).
Each criterion is quoted at its "shall" lines; the spec's text governs.

- **O1:** _"An adult with an unused, unexpired **create** admission (`household_id IS NULL`) for
  their verified email and no household **shall** land on setup at their first sign-in: the privacy
  notice, the household name, then the first athlete. … An adult with no admission **shall** see
  'not linked yet'. That copy **shall** also be true of an adult who holds only a join admission: it
  **shall** not say that nobody has invited them, and it **shall** show nothing about the household
  that admission names (RG48)."_
- **O2:** _"'Try the starter' **shall** show The Daily Five read-only with two copy-deck strings …
  'Make an editable copy' **shall** create one household program, and a second tap **shall** say
  'You already have a copy'."_
- **O3:** _"No zod schema in `packages/shared` and no component or form in `apps/web` **shall** name
  `birthdate`, `age` or `dob` (a test greps for them)."_
- **O4:** _"Every column of a table in `HOUSEHOLD_GRAPH` **shall** appear in
  `docs/privacy/data-inventory.md` §1a, or in the test's named list of non-personal columns, each
  with its reason (a test)."_
- **O5:** the checklist items lane O writes: the feedback route, the tester guide, the runbooks for
  a wrong entry, account recovery and consent withdrawal, the one-page incident procedure, the
  waitlist's retention stated, and the withdrawn-movement runbook. The restore drill (OPS-3) is the
  maintainer's. **The Daily Five is confirmed** (#873, `docs/programs/daily-five-default.md`).

**Done when:**

- O3's and O4's tests are on `main`, each with controls that turn it red.
- O5's runbook sections are on `main` before migration (c) opens. Each section that can be walked
  today was walked once against the **preview** database; each step that needs the admit correction
  is marked owed by that PR, which walks it (§ O-3).
- The setup screen renders every Setup fixture on the preview route, and lane O's own a11y spec taps
  into each result state and scans it at 360px, in light and dark, and at 200% text.
- After the integration PR, lane O's e2e drives setup on the live route through the contract
  owner's non-member principal: a create admission ends on the first-athlete page, and an adult
  without one sees the no-household page with nothing written for that principal.
- The starter screen renders the Starter fixtures with both O2 strings.

## The PRs

One concern per PR, in this order. Each one gets its own worktree, opens as a draft, goes through
`ship-pr`, carries a changelog fragment, and embeds the Beta 1 Gantt with its bar marked `active`.
Heavy local runs need an Orchestrator slot; CI gates (maintainer, 2026-12-01).

| #   | PR                                                    | Bar   | Waits for                                                         | Size | Model                                     |
| --- | ----------------------------------------------------- | ----- | ----------------------------------------------------------------- | ---- | ----------------------------------------- |
| O-1 | This plan, the A3 record, the lessons entry           | `o0`  | —                                                                 | docs | Opus; Fable for the privacy lens          |
| O-3 | O5's runbook sections, in one PR                      | `o5r` | O-1 approved                                                      | docs | **Fable** (an erasure path), privacy lens |
| O-2 | O4's inventory test                                   | `o4`  | O-1 approved; the contract owner's inventory PR (§ O-2)           | ~200 | Opus, **privacy lens on Fable**           |
| O-4 | O3's test                                             | `o0`  | O-1 approved                                                      | ~150 | Opus                                      |
| O-5 | The tester guide and the incident page                | `o0`  | O-1 approved (anchors agreed with O-3)                            | docs | Opus                                      |
| O-6 | The setup screen, its a11y spec, on the preview route | `o5`  | Gate A; the asks in § O-6                                         | ~350 | Opus                                      |
| O-7 | Lane O's e2e over the live setup screen               | `s2e` | The integration PR **and** the contract owner's principal seam PR | ~120 | Opus                                      |
| O-8 | The starter screen, on the preview route              | `o5s` | O-6; the Starter fixtures                                         | ~250 | Opus                                      |

**O-3 moved ahead of O-2.** O-2 waits on the contract owner's inventory PR, which is larger than
first thought (§ O-2), so O-3 is the one that can move first. They share no file and can run side by side.

**`docs/runbooks.md`'s writers, in order** (one open PR at a time; Lane B's overflow read, P1-3):
O-3, then PRIV-3 2b and 3's runbook edits, then (c), which also adds the admissions row to the
household-delete table (or drops it, if 2b lands first). (d) edits no runbook. PRIV-3 2b, 3 and
3b also edit lane A's files and `erasure.md`; the board orders them, ahead of (c). O-3's consent-withdrawal walk stops at Precondition 2, which 2b rewrites, so the full walk is
re-recorded once 2b lands, and O5's checklist item stays open until then. The sequencing thread owns
the chart bars for PRIV-3, OSS-1 and the principal seam.

## File-by-file changes

### O-1 · this plan

| Path                                                        | Change | What & why                                                                                                 |
| ----------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| `docs/plans/beta1-g1-5a-onboarding-and-ops.md`              | NEW    | This file                                                                                                  |
| `docs/lessons.md`                                           | EDIT   | One entry: Clerk's backend SDK binds `fetch` at import, so a stub must come first and refuse unknown hosts |
| `docs/plan.md`                                              | EDIT   | The `BETA1-G1` row links this plan (a bullet, not a table cell)                                            |
| `docs/milestones/beta-1.md`                                 | EDIT   | One line: bar `o0` becomes `active`. Nothing else                                                          |
| `docs/changelog/2026-12-01-docs-beta1-g1-5a-lane-o-plan.md` | NEW    | The fragment                                                                                               |

### O-2 · O4's inventory test

| Path                                        | Change | What & why                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/privacy-inventory.test.ts` | NEW    | The test, with its parser and checker unexported inside it. It sits beside `schema.ts`, not inside `erasure/` (the contract owner's directory). `apps/web`'s Vitest already runs `packages/*/src/**/*.test.ts` (`apps/web/vitest.config.ts:24`); `program-imports.test.ts` keeps `apps/web` out of `src/erasure/`, which is why it is not under `apps/web/test/` |

**O-2 never edits `docs/privacy/data-inventory.md`** (Q2). The panel ran the planned parse against
the real graph: about 130 of 232 graph columns are not in any "Personal columns" cell today,
among them `movements.cues` and `movements.video_url` (free text), `entries.kind` and
`entries.event_at`, every `public_id`, and `client_id` on four tables. Several of those are
personal by the inventory's own standards (§2 calls a UUIDv7 a clock reading and `client_id`
device-linkable). So the order is:

1. Lane O hands the board the uncovered list, produced by the test's first local run.
2. **The contract owner lands the inventory PR**, a pre-existing privacy defect fixed in its own PR,
   with a privacy lens. It moves the columns §1a's Notes name into the Personal columns cell, puts `public_id`, `client_id`, `created_at` and `deleted_at` in **each row's** Personal columns
   cell where the table has them (the parser reads only that cell, so a line elsewhere covers
   nothing), and moves the detached
   `household_members` row into the table. It also updates the sentence at `data-inventory.md:544-545`
   ("It proves the set of tables, not the column descriptions below"), which O-2 makes stale.
3. O-2 then merges green. **No `NON_PERSONAL` entry ever hides a personal column.**

O4's lines with no column (the signed form as a processor, an invitee's email at Clerk, the
waitlist's retention, and the maintainer's mailbox as a store of households' messages) ride with migration (d), as the slicing says.

**The test's shape:**

- **Coverage reads only the "Personal columns" cell**, found by its header text, row by row, for the
  table named in the first cell. The Notes cell never covers: "No `public_id`." must not count as
  listing `public_id`. Tokens are intersected with that table's real columns. The section is sliced
  fence-aware, ending at the next heading of the same or higher level.
- **The graph side** reads each `HOUSEHOLD_GRAPH` entry's columns with `getTableConfig`, and names
  the table with the existing `graphTableName` (`packages/db/src/erasure/graph.ts:74`).
- **`NON_PERSONAL` is a closed set of kinds, each checked against the schema,** not free-text
  reasons:
  - `surrogate-key`: only a column that is the identity primary key;
  - `structural-fk`: only a column whose foreign key targets a **graph table's `id`**, and only when
    §1a does not list it (§1a lists `program_assignments.profile_id` as personal, and that wins). A
    foreign key to a reference table says what a child did (`entries.unit`, `metric_key`,
    `movement_id`), so it is never this kind.

  There is no timestamp kind: `updated_at` says when a named child last changed a row, the same kind
  of fact as `created_at`, so it is in §1a too (Lane B's inventory PR, 2026-12-01).

  A kind whose check fails is a red test. Everything else (any `text`, `jsonb`, numeric, date or
  `timestamptz`, and `created_at`, `updated_at`, `deleted_at`, `public_id`, `client_id`) must be in §1a. So a new
  table joins the check the moment it joins the graph, and its personal columns cannot be waved
  through with a reason.

- **Four assertions:**
  1. every graph column is covered by §1a's cell or by a valid kind; the failure names each column;
  2. a `NON_PERSONAL` entry whose column no longer exists is reported (no rot);
  3. a column in both §1a's cell and `NON_PERSONAL` is reported;
  4. a §1a row for a table that is no longer in the graph is reported.
- **Its controls, in the same file:**
  - the real graph against a copy of the inventory with `profiles.name` deleted from the
    **`profiles` row's** cell must name it;
  - an inventory whose Notes cell says "No `x`" must leave `x` uncovered;
  - a `structural-fk` kind on a column with no foreign key must fail;
  - an inventory with the `### 1a.` heading missing must throw, not return an empty map.

### O-3 · O5's runbook sections (one PR, written on Fable)

`docs/runbooks.md` is also edited by PRIV-3 2b and 3 and by migration (c), so this PR lands first. Sections follow the house shape: ⛔ preconditions, numbered steps, what is proven and what is
not. **One ledger and one "what remains" list:** consent withdrawal extends "Delete a household" and
its ledger rather than writing a second copy, and links `notice.md` → "Deleting your data" for what
remains (`runbooks.md:2119-2121`, `:2138`).

| Section                                       | What it says                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A tester reports a wrong entry** (new)      | First, what they can fix in the app (un-tick, Change, Clear day and Restore, the bodyweight amend). Then [Correct wrong data in prod](../runbooks.md#correct-wrong-data-in-prod-dbcorrect) for the rest, never a hand edit. A household name typed wrong needs a rename correction, which does not exist yet: written when first needed, by the data-correction skill                                                                                                                                                                                                                                          |
| **A tester can't get in** (new)               | The causes in order, each told apart by asking the person on the invitation channel. Its diagnostics **extend the existing `scope_outcome` table** in "A cross-household scope miss" (`runbooks.md:1417-1422`) with the admission causes, rather than a second mapping. An admission's state is read with the admit correction's dry run, the email taken from the environment as that correction does, printing state only. A used admission has its email cleared, so that case is found through `household_members` and the Clerk dashboard                                                                 |
| **A family withdraws consent** (new; Fable)   | The entry point, not a second procedure: the scope decision (whole household, one athlete, or a form signed with no household yet), Precondition 1 by link, then the existing runbook, then the stores only consent withdrawal reaches. A store checklist, one row per store in inventory §7 and §8 plus the maintainer's mailbox and Drive's trash, each saying which step erases it or how long it is kept and why, cited to the inventory rather than restated                                                                                                                                              |
| **"Delete a household"** (edit)               | Two new steps and their ledger fields: delete the signed form from Drive (and empty it from Drive's trash), and remove any waitlist entry and pending invitation for the household's adults. Both are keyed by email, which the database no longer holds, so they are found from the Clerk users recorded at step 0b, **before** step 6 deletes those users. The new ledger fields are dates only, never an address. Step 6, which still calls itself a no-op and rotates the retired gate's password, is corrected: sign-in has been on since 1c-3b, and the notice promises the sign-in accounts are deleted |
| **A library movement is withdrawn** (new)     | States what is true today: a shipped catalog movement cannot be withdrawn. CI's append-only guards block removing its slug (`check-catalog-append-only.mjs`, `approvals.ts:66`), the seed only inserts (`seed.ts:470,509`), and nothing may set `movements.deleted_at` (`schema.ts:872`). The interim: tell households not to use it. The capability itself is the maintainer's question (M6)                                                                                                                                                                                                                  |
| **Waitlist** (edit of the existing owed line) | Only the clearing procedure, linking inventory §8 for the retention, and keeping the "⏳ Owed" line at `runbooks.md:2930` until migration (d) lands the §8 row it links; (c)'s runbook edit, the next after (d), removes it. The retention value itself is M7's answer and lands in §8 and `notice.md` with migration (d)                                                                                                                                                                                                                                                                                      |

**What waits for the admit correction** (chunk 2w): the account-recovery steps that run its dry run,
and consent withdrawal's "remove the unused admission and the pending Clerk invitation". O-3 writes
them as **owed by the admit-correction PR**, and that PR's Done-when fills them in and walks them on
preview with a household made by `create-household` and a throwaway admitted address on the preview
Clerk instance.

**Walked once:** each section that can run today is walked against the preview database, and the PR
body records the commands and what each printed, with no personal data. Consent withdrawal is walked
as a dry run of "Delete a household" on a non-seed preview household, up to Precondition 2.

**Before this PR's consent section merges:** the maintainer's double-check, through the Orchestrator.

### O-4 · O3's test

| Path                                  | Change | What & why                                                                                                                                                                                                                                                            |
| ------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/test/no-age-fields.test.ts` | NEW    | Walks the TypeScript AST (`ts.createSourceFile`), not a regex. It reads `apps/web/{app,components,lib}` through `source-scan.ts`'s `appSources()`, and `packages/shared/src` through `SRC` in `packages/shared/src/test-support/source-graph.ts`, test files excepted |

**What it checks:** identifiers, property names (string-literal ones included), JSX attribute names,
the string values of `name`, `id` and `htmlFor`, and string arguments to `.get`, `.getAll` and
`.has` (FormData at the edge). Each name is split on camelCase, snake_case and kebab-case, and fails
on the part sequences `age`, `dob`, `birthdate`, `birth date`, `date of birth`, `birth year` and
`birthday`. **Copy is not checked:** JSX text and other string contents are prose, and the notice
legitimately says a birthdate is not asked (`lib/privacy/notice-content.ts:376`). A named exception
list starts with the part sequence `max age`, whatever its spelling (`maxAge`, `max-age`,
`COOKIE_MAX_AGE`: the timezone cookie, `lib/constants.ts:534`, `components/layout/tz-sync.tsx:6,24`),
with its reason.

**Its controls:** each of these must be caught: `z.object({ age: z.number() })`,
`<input name="dob">`, `formData.get('dob')`, `const athleteAge`, `{ 'date_of_birth': x }`. Each of
these must pass: `'any age'` in a string, `// age` in a comment, `<p>Your age</p>`,
`max-age=${COOKIE_MAX_AGE}` and `const COOKIE_MAX_AGE`.

### O-5 · the tester guide and the incident page

| Path                              | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/beta/README.md`             | NEW    | One paragraph: this directory holds the beta programme's operator and tester material only, and it retires or moves at the Pilot (Q3)                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `docs/beta/tester-guide.md`       | NEW    | For the invited adult. What the app is for; how sign-in works (the invited Google address); what setup asks and why; **the same privacy lines the setup screen shows**, because a second adult bound by `household-claim` never sees setup; how to add an athlete and log a day; how to send feedback and how to leave, both by **writing to the address in the notice** (M5), linking `notice.md` → "Asking for anything", never a second copy of the address; and it says not to reply to Clerk's automated invitation, whose reply is not known to reach anyone (M10) |
| `docs/beta/incident-procedure.md` | NEW    | One page. What counts as an incident (wrong data shown to the wrong household, data that should not exist, an outage, a leaked secret), each linking the runbook that handles it by heading rather than restating its first steps. Who is told, and within how long. What is written afterwards: the ledger line, and a `lessons.md` entry that carries no household-identifying detail, because lessons is public. It links `SECURITY.md` for anything security-shaped                                                                                                  |
| `AGENTS.md`                       | EDIT   | One line in "File organization": `docs/` lists `beta/` (M2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

### O-6 · the setup screen (preview route only)

**The flow.** One screen, not a wizard. The privacy notice and the household name sit on one page in
the spec's order, and a line says what comes next. Submitting creates the household and goes to the
existing add-athlete page (`/p/new`) for the first athlete. Lane O does not build a second athlete
form. On "not linked", the screen hands back to the server, which renders the existing no-household
page with its heading and Sign out.

| Path                                                         | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/components/onboarding/setup-screen.tsx`            | NEW    | `'use client'`. Props: `{ clientId: string; actions: SetupActions }`, both serialisable (the composing page is a Server Component). `clientId` is held in a ref from the first mount (`create-program.tsx`'s pattern) and reused on every retry. The result is **typed, not parsed**: `import type { SetupResult }`, so no zod reaches the client (`client-routes-are-zod-free.test.ts` roots `app/p/page.tsx`). The `<form>` carries `method="post"` and no action: the action takes an object, not FormData, so a tap before hydration only reloads the page, and the name never lands in a URL (`e2e/form-before-hydration.spec.ts` is the precedent for the risk) It routes itself on a result (table below) |
| `apps/web/components/onboarding/setup-screen.test.tsx`       | NEW    | One case per row of the table below, each asserting the focus target (`document.activeElement`) and the announcement. A double tap sends one request. A rejected action (a lost response) behaves as `retry`. `maxLength` is asserted as an attribute, because jsdom ignores it on input                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/e2e/onboarding.a11y.spec.ts`                       | NEW    | Lane O's a11y spec on the preview route: taps into each result state (with the fake's `fail=next` or a result fixture, whichever the board gives), then `expectNoAxeViolations`, `expectTapTargets`, `expectLinkTargets` and `expectNoHorizontalOverflow`, in light and dark (`seedStoredTheme`), and at 200% text (`documentElement.style.fontSize = '200%'`, `movement-picker.a11y.spec.ts:187`). In lane O's list by the sequencing thread's frontmatter PR                                                                                                                                                                                                                                                   |
| `apps/web/components/onboarding/no-household-state.test.tsx` | EDIT   | RG48: the existing negative regex over the rendered copy gains `not invited`, `wasn't invited`, `not been invited`, `uninvited`, `no invitation`, `no invite`, `nobody` and `haven't been invited`. Its header says the human read against the causes list is the real control                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `ONBOARDING_COPY`, where chunk 0 PR 9 puts it                | EDIT   | The setup strings, keyed (below), with a docblock naming the `notice.md` section each privacy line comes from                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `apps/web/app/settings/page.tsx`                             | EDIT   | **The one existing file that gains a string** (PR 9's rule). The prototype's "Help → Feedback" entry, which meets O5's "an email to the maintainer" because the notice's address is the maintainer's role mailbox, as prose linking `notice.md` → "Asking for anything" (M5), with no copy of the address                                                                                                                                                                                                                                                                                                                                                                                                        |

**The form reuses the builder's name form** rather than hand-building it: `NameField`, `useNameForm`
and `useAttempt` (`components/program-builder/`), generalised to any `{ ok: true, … } | { ok: false,
reason }` result. They are lane P's files, so the promotion to a shared form home is its own PR
through the board. **If the board refuses,** the setup screen imports them in place as a read-only
cross-lane import, recorded in beta-1.md's crossings table.

**The name field:** prefilled with `HOUSEHOLD_DEFAULT_NAME` (`'Home'`, `packages/shared/src/values.ts`, zod-free; `enums.ts` re-exports it),
required, `maxLength` from a zod-free export of `HOUSEHOLD_NAME_MAX` (asked of chunk 0 PR 3),
`autoCapitalize="words"`, `spellCheck={false}`, `enterKeyHint="go"`, the hint and any error both in
`aria-describedby`, the error `role="alert"` and the field `aria-invalid`. The prefill answers PRIV-3
RC D8 ("no name is asked for"), which O1 and K13 reopened by requiring the step: a parent who does
not care submits with one tap, and nobody is invited to type a surname. Whether to drop the field
entirely is M8.

**Results, by K13's table and the transport** (`setup-shapes.ts`, `program/actions.ts:75-77`):

| Result                                                  | What the screen does                                                                                                                                                                                                                                              | Focus and announcement                                                                            |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `{ ok: true, existed: false }`                          | `router.replace(ADD_ATHLETE_PATH)`                                                                                                                                                                                                                                | The button stays pending until the route changes (a transition), so there is no second-tap window |
| `{ ok: true, existed: true }`                           | `router.replace(APP_HOME_PATH)`: the picker, whatever the household holds. Never `/p/new`, so a second device never adds a duplicate athlete                                                                                                                      | As above                                                                                          |
| `{ ok: false, reason: 'not_linked' }`                   | `router.replace(APP_HOME_PATH)`, a navigation, so the route announcer reads the title; `/p` renders its no-household branch, with its `<h1>` and Sign out                                                                                                         | Next's route announcer                                                                            |
| `{ ok: false, reason: 'not_found' }`                    | A full load of `APP_HOME_PATH`, never a soft navigation: the `clientId` was refused and must not be sent again, and a load makes the server mint a new one. Also the transport's no-session answer (ADR 0006), where the load sends a signed-out adult to sign in | As above                                                                                          |
| `{ ok: false, reason: 'invalid' }`                      | `ONBOARDING_COPY.setup.nameInvalid` under the field                                                                                                                                                                                                               | Focus to the field; the error is `role="alert"`                                                   |
| `{ ok: false, reason: 'retry' }`, or the action rejects | The retry callout; name and `clientId` kept; the button re-enabled                                                                                                                                                                                                | Focus to the callout (`tabIndex={-1}`)                                                            |

An unknown reason word behaves as `retry` (the result is typed, not parsed). Any `ok: true` routes by
`existed` alone, so § Delta 4's reserved `joined` field arrives later
without a change here.

**Copy (`ONBOARDING_COPY.setup`), from the accepted prototype** (`docs/prototypes/beta-1/index.html`,
`setup.*`), each privacy line checked against `notice.md`:

- heading: _"Set up your household"_
- what comes next: _"Needed: a household name, then one athlete. Everything after that is optional."_
- privacy heading: _"Privacy notice"_ (an `<h2>`, its `<section>` `aria-labelledby` it)
- _"The app keeps what you enter: names, Child or Adult, programs, what was logged, weigh-ins, and
  the reasons given for moving a workout. "_ Then: _"Clerk, which runs sign-in, keeps the email you sign in with."_ (`notice.md:89-92`;
  the prototype said the app keeps it, which the notice does not) _(2026-12-14: superseded; the line
  is `onboarding-copy.ts` → `setup.privacy[0]`, which drops the move reasons and names the email
  address, name and profile picture.)_
- _"Anyone using a phone signed in to this household, children included, can see every athlete's
  history, each other's weigh-ins too."_ (the notice's "the thing to know before you hand over the phone")
- _"The person who runs ${APP_NAME} can also see everything in the database."_ (`notice.md:124`;
  added by the panel, because the prototype's lines are silent on it)
- the link to `PRIVACY_PATH`, reusing `SIGN_IN_COPY.privacyLink`'s label, with `INLINE_LINK_CLASS`
- name label: _"Household name"_; hint: _"A label for your household, such as Home."_ (no screen
  shows the name yet, so the hint promises nothing about who sees it)
- submit: _"Create household"_ (`CTA_CLASS`, which already wraps at 200% text)
- invalid: the prototype's _"Give the household a name."_
- retry: aligned with the day page's _"Couldn't save. Try again."_ (`day-copy.ts:144`)

A component test pins that the privacy lines contain "weigh-ins" and "children", and none says
"only your household can see". The integration PR's privacy lens re-reads them against the notice as
it stands then.

**The asks O-6 makes of the board,** before it starts: the `setup` entries in `preview-registry.ts`
and in the pending-screen list (chunk 0 PR 10); a zod-free `HOUSEHOLD_NAME_MAX` (PR 3); the
builder-form promotion (lane P); `setupHousehold` required on `SetupActions` (PR 8); a result-preloaded preview state for
each `SetupResult` and `CopyStarterResult`, because the fake's `fail=next` yields only `retry` (if the
board offers only that, the other states are listed as owed by lane O's a11y spec); and, from the
contract owner, two edits: `NO_HOUSEHOLD_COPY`'s docblock (in
`components/onboarding/onboarding-copy.ts` since chunk 0 PR 9) becomes the one home of the causes list, both the environment-level five and the
admission-level six, each with why the copy holds, with the copies in `no-household-state.tsx`, its
test, `app/p/new/page.tsx:47`, `lib/dal/household.ts:350` and its test turned into pointers; and
(for O-8) `PICKER_EMPTY_COPY`'s "It doesn't write the plan", reworded to the true limit, the app
never sets weights. Lane O edits none of those, though the first now sits in its folder.

### O-7 · lane O's e2e over the live screen

**What blocked it as first written:** the e2e has one principal per server, pinned to the committed
`E2E_SESSION_BYPASS_USER` (`lib/env.ts:224-240`), and that principal is the seeded household's
member. So neither flow is reachable, and a fake verified email would be a second bypass effect.

**The arrangement, the contract owner's seam PR** (a new bar the sequencing thread draws; `s2e`
waits for it):

- a third Playwright server armed with a **second committed principal** that has no membership,
  accepted by `env.ts` as a closed set and still behind `sessionBypassAllowed()`;
- its verified email a committed reserved-domain constant (`…@example.invalid`), returned only from
  `lib/dal/session.ts`'s projection, in place of the Clerk read;
- `bypass-is-contained.test.ts` extended to pin both as named effects;
- never a header, cookie or query parameter that selects the principal or the email;
- the admission seeded through the Q5 seam, test-only, beside the admit correction.

The security lens reviews that PR.

| Path                              | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/e2e/onboarding.spec.ts` | NEW    | Lane O's own e2e file, on the non-member server. Two flows, run **serially** because they share the one principal. Each attempt resets that principal's membership and household and reseeds through the seam (the reset is the contract owner's seam PR's, `e2e/`-only, behind `assertLocalDbUrl`, never a route, action or correction, and pinned by its containment test), so CI's `retries: 1` replays cleanly. Ids and ranges come from chunk 0 PR 10's `fixtures/ids.ts` |

**Two flows:**

- A create admission → setup → `/p/new`, then `/p` shows the household's empty picker.
- No admission → the no-household page, and that principal's membership count is still zero.

### O-8 · the starter screen (preview route only)

| Path                                                     | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/components/onboarding/starter-screen.tsx`      | NEW    | A Server Component, read-only, with its own markup: one `<h1>` (the program's name); each workout a `<section aria-labelledby>` with an `<h2>`; under it, the workout's item count and weekdays in the program page's words (`workoutSummary`), not per-item lines: the frozen `ProgramView` carries no items (O-8's correction); names wrapped by `NAME_WRAP_CLASS`; no links and no inputs. Both O2 strings, always: the starter is confirmed (#873), and K11 commits the constant only after confirmation. A client island holds one button, `CTA_CLASS` (wraps at 200%) |
| `apps/web/components/onboarding/starter-copy.tsx`        | NEW    | The island. `clientId` minted on the server and held in a ref; while pending the button is `aria-disabled`, not `disabled`, so focus stays; results below                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/components/onboarding/starter-screen.test.tsx` | NEW    | Each `CopyStarterResult` against its next step and announcement; a double tap sends one request                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

| Result                         | What happens                                                                                                                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{ ok: true, existed: false }` | Set an arrival message with `takeArrival`'s writer, then navigate to the copy's program page, where `ProgramScreen` focuses the Workouts heading (`program-screen.tsx:49-54`) |
| `{ ok: true, existed: true }`  | "You already have a copy" in an always-mounted `<Announcer>`, tied to the button by `aria-describedby`; a visible "Open your copy" link beside it (`INLINE_LINK_CLASS`)       |
| A refusal (the cap, `retry`)   | A `role="alert"` line beside the button                                                                                                                                       |

**The entry point** is lane L's "Try the starter" on an athlete's not-on-a-program page; the
integration PR passes the athlete through, so the program page can offer "put them on it" next. A
line under the button, _"Nobody is put on it until you choose."_, ships only if the contract owner
confirms K11's `World` path assigns nobody.

## Test plan

- **Unit and component tests** in Vitest, single files run locally, the suite on CI:
  - O-2: four assertions and four controls;
  - O-4: the AST walk with five positive and four negative controls;
  - O-6: every result row with its focus target, the double tap, the rejected action, the RG48 regex;
  - O-8: every `CopyStarterResult` and its next step, the double tap.
- **Lane O's a11y spec** (O-6) on CI, covering what the preview route's own scan does not: tapped
  states, dark, and 200% text.
- **O-7's e2e** on CI's `e2e` job. A local run needs an Orchestrator slot.
- **What no test here covers:** whether production marks a Google email `verified` (M4 accepts the
  development read), and the copy's truth, which is the privacy lens's at each Gate B.

## Alternatives considered and rejected

| Alternative                                                          | Why not                                                                                                                                             |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| A two-step setup wizard: notice, then name                           | It adds state, a back button that has to work, and a second tap on a phone, and holds nothing back: the notice is three lines                       |
| A consent checkbox on the setup screen                               | Consent is the signed form, held off-app (D18). A checkbox would be theatre beside the real thing, and a second record that could disagree with it  |
| Rendering `NoHouseholdState` inside the setup screen on `not_linked` | Its host must supply the `<h1>` and Sign out (its docblock); the setup screen has neither. A refresh lets the resolver render the page that does    |
| An `onCreated` callback prop                                         | A function cannot cross from the Server Component page, and one callback cannot route the two `ok` rows apart                                       |
| Parsing the result with zod on the client                            | Pulls zod onto `/p`, which a guard keeps zod-free; no sibling screen parses its result                                                              |
| O4 counting any backticked token in §1a                              | The Notes cell would cover columns it says do not exist (`program_assignment_weekdays.public_id`)                                                   |
| O4's non-personal list as free-text reasons                          | The panel's sample reasons already contradicted §2. A closed set of kinds checked against the schema cannot be argued into hiding a personal column |
| O3 as a regex over strings-kept code                                 | It flags the notice's own prose and misses `athleteAge`; an AST walk reads names and leaves copy alone                                              |
| O3 as an ESLint rule                                                 | A lint rule is skipped by `eslint-disable` without a test noticing; the spec asks for a test                                                        |
| A standalone consent-withdrawal procedure                            | `runbooks.md` keeps one ledger and one "what remains" list; a second copy is how a store gets missed in one of them                                 |
| Lane O builds the first-athlete step                                 | `/p/new` exists, has its UX panel, and serves every later athlete                                                                                   |
| A fake verified email returned for the existing e2e principal        | That principal is a member, and a second effect of the bypass on the household-creation path is the containment test's exact concern                |

## Risks / rollback

| Risk                                                             | Mitigation                                                                                                       |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Production marks a Google email something other than `verified`  | Every non-`verified` answer refuses; O1's first production test shows "not linked yet" (M4)                      |
| The Clerk read leaks the account id or email to Sentry or Vercel | § What the setup DAL owes, item 6, with a scrubber test                                                          |
| The setup screen's privacy lines drift from the notice           | Each line names its notice section; a test pins the two facts that matter most; a privacy lens at each Gate B    |
| The "not linked yet" copy implies nobody invited the adult       | The widened RG48 regex, and the causes list read against the copy                                                |
| O-2 stalls on a large inventory fix                              | O-3 moved ahead of it; the inventory PR is the contract owner's, with the uncovered list handed over on day one  |
| `docs/runbooks.md` has two open PRs at once                      | The writer order above; the board holds it                                                                       |
| The consent-withdrawal runbook misses a store                    | The store checklist row by row from §7 and §8, plus the mailbox and Drive's trash; the maintainer's double-check |
| A screen reaches the app before its Gate B                       | The pending-screen guard in `program-imports.test.ts` (scoped by `runImportPins`)                                |

**Rollback:** every lane O PR is additive and app-dark until its Gate B. Nothing lane O ships writes
data.

## Out of scope / deferred

- The setup writer, the screen resolver, the admit correction and its Clerk step, the e2e principal
  seam, and every composing page: the contract owner's.
- Showing "Signed in as …" on the no-household page (UX lens 1): the contract owner's page; passed
  to them as a suggestion.
- A join admission's flow (`INVITE-1`, G2). Lane O only keeps the copy true for it.
- In-app consent withdrawal: a runbook at G1 (D18).
- PRIV-3 2b, 3 and 3b, and the OSS-1 reference scan: on lane O's list behind this queue, PRIV-3's
  runbook edits slotted as above.

## Open questions

None. The maintainer answered M5–M10 on 2026-12-01 (§ Maintainer decisions).

## Review-response log (adversarial panel)

> Panel cost: correctness 152k · 7m19s (a first run was blocked by a read permission and re-run),
> scope 102k · 3m41s, architecture 154k · 6m49s, reuse 175k · 7m13s, security 116k · 4m26s,
> privacy 203k · 7m08s, UX lens 1 107k · 3m36s, UX lens 2 127k · 3m33s, UX lens 3 105k · 4m26s; and
> Lane B's overflow read (cross-lane and schedule fit), posted on #878.
> Models: high-stakes privacy and an erasure path · privacy: fable; every other lens: opus.

### Engineering, security and privacy lenses

| #   | Lens         | Critique (short)                                                                                                                                                | Verdict                           | Resolution                                                                                                                                                     |
| --- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Correctness  | Q4 dropped `not_found`, but the transport answers it for no session                                                                                             | **accepted**                      | Kept, with `retry`; the sequencing thread reversed Q4. Results table                                                                                           |
| C2  | Correctness  | O4's loose parse counts Notes mentions as coverage                                                                                                              | **accepted**                      | Personal-columns cell only; a Notes control                                                                                                                    |
| C3  | Correctness  | O3's string strip defeats its own control; misses compounds and FormData                                                                                        | **accepted**                      | AST walk, name splitting, nine controls                                                                                                                        |
| C4  | Correctness  | O-7 can't run on today's harness                                                                                                                                | **accepted**                      | The contract owner's principal seam; serial flows; per-principal counts                                                                                        |
| C5  | Correctness  | Lost response, callback routing, `NoHouseholdState` coupling, `clientId` stability                                                                              | **accepted**                      | Results table; ref-held `clientId`                                                                                                                             |
| C6  | Correctness  | The DAL guidance contradicts K13's order and skips lower-casing                                                                                                 | **accepted**                      | § What the setup DAL owes, items 1–2                                                                                                                           |
| C7  | Correctness  | Sample `NON_PERSONAL` reasons contradict §2; O-2 undersized                                                                                                     | **accepted**                      | Closed kinds; resized; contract owner's inventory PR first                                                                                                     |
| C8  | Correctness  | NIT: no reverse check; `###` slice; `maxLength` in jsdom                                                                                                        | **accepted**                      | Assertion 4; fence-aware slice; attribute assertion                                                                                                            |
| S1  | Scope        | O3's helper can't do what's described                                                                                                                           | **accepted, differently**         | The AST walk (C3) rather than a regex over kept strings, which flags the notice's own prose                                                                    |
| S2  | Scope        | O-8's "confirmed" flag is dead logic                                                                                                                            | **accepted**                      | Dropped; both strings always                                                                                                                                   |
| S3  | Scope        | Feedback route and waitlist written in several places                                                                                                           | **accepted**                      | The guide links the notice; settings is one line; retention in §8 only                                                                                         |
| S4  | Scope        | O-3's admission steps can't be walked when O-3 merges                                                                                                           | **accepted**                      | Owed by the admit-correction PR, which walks them                                                                                                              |
| S5  | Scope        | `onCreated` can't be passed from a Server Component                                                                                                             | **accepted**                      | The screen routes itself                                                                                                                                       |
| S6  | Scope        | `NON_PERSONAL` per column will be huge                                                                                                                          | **accepted, with privacy's form** | Closed kinds (P3) rather than a name-based rule, which would wave through `created_at` and `public_id`                                                         |
| S7  | Scope        | NIT: the RG48 test duplicates an existing one                                                                                                                   | **accepted**                      | The existing regex widened                                                                                                                                     |
| S8  | Scope        | NIT: the lessons entry's heading; the `docs/beta` README                                                                                                        | **rejected**                      | The recurrence is a Vitest mock of Clerk, so the Vitest heading is where it is looked for; the README is the sequencing thread's condition for Q3              |
| A1  | Architecture | `not_found` (as C1)                                                                                                                                             | **accepted**                      | As C1                                                                                                                                                          |
| A2  | Architecture | Props don't fit the page or `SetupActions`                                                                                                                      | **accepted**                      | Serialisable props; `setupHousehold` is required on `SetupActions`, told to chunk 0 PR 8                                                                       |
| A3  | Architecture | A client zod parse breaks the zod-free guard                                                                                                                    | **accepted**                      | Typed result; a zod-free `HOUSEHOLD_NAME_MAX` asked of PR 3                                                                                                    |
| A4  | Architecture | `NoHouseholdState` coupling (as C5)                                                                                                                             | **accepted**                      | `router.refresh()`                                                                                                                                             |
| A5  | Architecture | Lane O's e2e files in no lane list                                                                                                                              | **accepted**                      | The sequencing thread's frontmatter PR adds both specs                                                                                                         |
| A6  | Architecture | O3's scan contradicts itself (as C3)                                                                                                                            | **accepted**                      | As C3                                                                                                                                                          |
| A7  | Architecture | The invented "confirmed" flag (as S2)                                                                                                                           | **accepted**                      | As S2                                                                                                                                                          |
| A8  | Architecture | O4 parses Notes (as C2); `data-inventory.md:544-545` goes stale                                                                                                 | **accepted**                      | As C2; the line handed to the contract owner's inventory PR                                                                                                    |
| A9  | Architecture | Also: pending-screen entries not asked; existing files gaining strings; uncited ranges; `joined`; pre-hydration submit; the O-8 cross-lane import; O4's exports | **accepted**                      | § O-6's asks; settings named; ranges from `fixtures/ids.ts`; `joined` sentence; form submits through the action; O-8 writes its own markup; helpers unexported |
| R1  | Reuse        | The privacy lines are a second copy of the notice, one already false                                                                                            | **accepted**                      | Prototype lines, each tied to its notice section, plus the maintainer line                                                                                     |
| R2  | Reuse        | The form hand-builds `NameField`/`useNameForm`/`useAttempt`                                                                                                     | **accepted**                      | Promotion through the board; read-only import if refused                                                                                                       |
| R3  | Reuse        | `NoHouseholdPage` exists; the causes list has six copies                                                                                                        | **accepted, partly**              | One causes list in `NO_HOUSEHOLD_COPY`'s docblock, the rest pointers. `NoHouseholdPage` is not rendered inside setup; the refresh renders `/p`'s branch (A4)   |
| R4  | Reuse        | `source-scan.ts` doesn't strip strings; shared's file list exists                                                                                               | **accepted**                      | `appSources()` and `source-graph.ts`'s `SRC`                                                                                                                   |
| R5  | Reuse        | Structural columns re-typed per table; `graphTableName` exists                                                                                                  | **accepted, with privacy's form** | Closed kinds; `graphTableName`                                                                                                                                 |
| R6  | Reuse        | The runbooks restate "Delete a household" and the scope-miss table                                                                                              | **accepted**                      | Consent withdrawal is an entry point; the scope-miss table is extended                                                                                         |
| R7  | Reuse        | The contact route and retention already have homes                                                                                                              | **accepted**                      | The notice's route; §8. M5 re-asked with the corrected fact                                                                                                    |
| R8  | Reuse        | Client-side zod (as A3)                                                                                                                                         | **accepted**                      | As A3                                                                                                                                                          |
| R9  | Reuse        | NITs: no read-only builder rows; no e2e DB helper; ranges; `PRIVACY_PATH`; incident steps; a third markdown slicer; retry copy                                  | **accepted**                      | Each in the text above                                                                                                                                         |
| SE1 | Security     | O-7's fake email widens the bypass                                                                                                                              | **accepted**                      | The seam's arrangement in § O-7, reviewed by the security lens                                                                                                 |
| SE2 | Security     | Order and atomicity are prose; 23505 thrown                                                                                                                     | **accepted**                      | Items 2 and 5 of the DAL's obligations                                                                                                                         |
| SE3 | Security     | No named test obligations                                                                                                                                       | **accepted**                      | Item 7                                                                                                                                                         |
| SE4 | Security     | `not_found` (as C1)                                                                                                                                             | **accepted**                      | As C1                                                                                                                                                          |
| SE5 | Security     | Clerk failure unspecified; one call per render                                                                                                                  | **accepted**                      | Items 4–5; the resolver limit accepted as tech debt                                                                                                            |
| SE6 | Security     | "Reply to the invitation" is ambiguous after § Delta 4                                                                                                          | **accepted**                      | M5                                                                                                                                                             |
| SE7 | Security     | NIT: rule 1's reason is wrong                                                                                                                                   | **accepted**                      | Restated in item 1                                                                                                                                             |
| P1  | Privacy      | A false line in the privacy summary; weigh-ins omitted; a surname invited                                                                                       | **accepted**                      | As R1; the name hint and prefill                                                                                                                               |
| P2  | Privacy      | The Notes cell covers columns it says don't exist                                                                                                               | **accepted**                      | As C2                                                                                                                                                          |
| P3  | Privacy      | `NON_PERSONAL` can hide a personal column; 130 uncovered                                                                                                        | **accepted**                      | Closed kinds; the contract owner's inventory PR first; privacy lens on O-2                                                                                     |
| P4  | Privacy      | The Clerk read would send the account id to Sentry; the email to Vercel's log                                                                                   | **accepted**                      | Item 6                                                                                                                                                         |
| P5  | Privacy      | The withdrawal store list has a false sentence and misses stores                                                                                                | **accepted**                      | The store checklist; the Sentry row says what the inventory says                                                                                               |
| P6  | Privacy      | The withdrawal runbook lands before what it describes                                                                                                           | **accepted**                      | As S4                                                                                                                                                          |
| P7  | Privacy      | Waitlist retention cannot be stated yet                                                                                                                         | **accepted**                      | M7; §8 and the notice through (d)                                                                                                                              |
| P8  | Privacy      | The feedback premise is false                                                                                                                                   | **accepted**                      | M5                                                                                                                                                             |
| P9  | Privacy      | Also: recovery reads; the O-2 control row; `household_members`' row; lessons detail; the second adult never sees setup                                          | **accepted**                      | Each in the text above                                                                                                                                         |

### UX panel

| #   | Lens           | Critique (short)                                                   | Verdict           | Resolution                                                                                 |
| --- | -------------- | ------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------ |
| U1  | 1 Interaction  | Two privacy lines false or incomplete                              | **accepted**      | As R1                                                                                      |
| U2  | 1 Interaction  | The name field reopens PRIV-3 RC D8                                | **accepted, (b)** | Prefilled with `HOUSEHOLD_DEFAULT_NAME`; (a), no field, is M8                              |
| U3  | 1 Interaction  | `not_linked` strands the user                                      | **accepted**      | As A4                                                                                      |
| U4  | 1 Interaction  | One callback, two destinations                                     | **accepted**      | As A2                                                                                      |
| U5  | 1 Interaction  | No warning of the second step                                      | **accepted**      | The "what comes next" line. A first-run heading on `/p/new` is asked of the contract owner |
| U6  | 1 Interaction  | The starter's entry and next step undefined                        | **accepted**      | O-8's entry point and results                                                              |
| U7  | 1 Interaction  | The not-linked page doesn't say which account                      | **deferred**      | The contract owner's page; passed on as a suggestion (out of scope)                        |
| U8  | 1 Interaction  | The empty picker says the app "doesn't write the plan"             | **accepted**      | O-8 rewords it through the board                                                           |
| U9  | 2 A11y / 360px | **Blocking.** Focus and announcement unspecified for three results | **accepted**      | The results table's focus column; tests assert `activeElement`                             |
| U10 | 2 A11y / 360px | `not_linked` heading contract                                      | **accepted**      | As A4                                                                                      |
| U11 | 2 A11y / 360px | The axe claim covers no tapped state, no dark, no 200%             | **accepted, (b)** | Lane O's a11y spec                                                                         |
| U12 | 2 A11y / 360px | The starter's markup unspecified                                   | **accepted**      | Specified in O-8                                                                           |
| U13 | 2 A11y / 360px | The starter's results unannounced                                  | **accepted**      | O-8's results table                                                                        |
| U14 | 2 A11y / 360px | The starter button overflows at 200%                               | **accepted**      | `CTA_CLASS` (`whitespace-normal`); the 200% check                                          |
| U15 | 2 A11y / 360px | `invalid` has no text; phone attributes missing                    | **accepted**      | The name field paragraph                                                                   |
| U16 | 2 A11y / 360px | NITs: button width, link class, section label                      | **accepted**      | `CTA_CLASS`, `INLINE_LINK_CLASS`, `aria-labelledby`                                        |
| U17 | 3 Trust        | **Blocking.** "Only people in your household" is false             | **accepted**      | As R1                                                                                      |
| U18 | 3 Trust        | Bodyweight and sibling visibility missing; "everything" overstates | **accepted**      | The prototype's two lines; "ask for everything" removed                                    |
| U19 | 3 Trust        | The name field asks for a surname; no recovery                     | **accepted**      | As U2; a wrong name is a correction (O-3)                                                  |
| U20 | 3 Trust        | `NoHouseholdState` host contract                                   | **accepted**      | As A4                                                                                      |
| U21 | 3 Trust        | The causes bookkeeping mixes two lists; the deny-list is narrow    | **accepted**      | Both axes in one docblock; the widened regex                                               |
| U22 | 3 Trust        | `existed: true` sends a second device to `/p/new`                  | **accepted**      | `existed: true` goes to the picker                                                         |
| U23 | 3 Trust        | A lost response isn't handled                                      | **accepted**      | A rejection is `retry`                                                                     |
| U24 | 3 Trust        | The starter copy's feedback and permanence unstated                | **accepted**      | O-8's results; the "nobody is put on it" line, conditional                                 |

### Re-review (round 2, the six lenses with blocking findings, at `d943f40b`)

Every round-1 finding was confirmed fixed in the text. The fixes raised these, all fixed here:

| #   | Lens         | Critique (short)                                                                 | Verdict      | Resolution                                                                 |
| --- | ------------ | -------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------- |
| SE8 | Security     | The use step never sets the admission's `household_id` or clears its email (K13) | **accepted** | DAL item 2.4 completes the use; item 7 tests both columns                  |
| SE9 | Security     | O-7's reset is an unspecified destructive seam                                   | **accepted** | The seam PR's, `e2e/`-only, behind `assertLocalDbUrl`, pinned              |
| A10 | Architecture | "Submits through the action" conflicts with an object input                      | **accepted** | `method="post"` with no action: an early tap reloads the page              |
| A11 | Architecture | Lane O's tables list files it does not own                                       | **accepted** | Moved into O-6's asks, each the contract owner's edit                      |
| A12 | Architecture | The `SetupActions`-required ask is missing from the list                         | **accepted** | Added                                                                      |
| U25 | 3 Trust      | "It also keeps the email you sign in with" is false of the app                   | **accepted** | "Clerk, which runs sign-in, keeps the email you sign in with"              |
| U26 | 3 Trust      | "Can see all of it" now sweeps the email in                                      | **accepted** | "Every athlete's history", the notice's wording                            |
| U27 | 3 Trust      | The name hint promises a screen that doesn't exist; no rename correction exists  | **accepted** | Hint trimmed; the runbook says the correction is written when first needed |
| U28 | 2 A11y       | `router.refresh()` is silent and `/p`'s `<h1>` takes no focus                    | **accepted** | `router.replace(APP_HOME_PATH)`, read by the route announcer               |
| U29 | 2 A11y       | The starter's program page focuses its Workouts heading, not its `<h1>`          | **accepted** | Arrival message via `takeArrival`; row corrected                           |
| U30 | 2 A11y       | A link inside an `sr-only` `<Announcer>`                                         | **accepted** | The sentence announced; a visible link beside the button                   |
| U31 | 2 A11y       | NIT: `fail=next` reaches only `retry`                                            | **accepted** | Result-preloaded states asked; otherwise listed as owed                    |
| C9  | Correctness  | `COOKIE_MAX_AGE` fails O3's own control and today's tree                         | **accepted** | The exception is the part sequence `max age`; a control added              |
| C10 | Correctness  | A class line outside the table covers nothing                                    | **accepted** | The inventory PR puts the tokens in each row's cell                        |
| C11 | Correctness  | NIT: a new reason word reaches no branch                                         | **accepted** | Unknown reasons behave as `retry`                                          |
| C12 | Correctness  | NIT: the e2e reset needs a delete path                                           | **accepted** | As SE9                                                                     |
| P10 | Privacy      | `structural-fk` still admits content through reference-table keys                | **accepted** | Limited to foreign keys to a graph table's `id`                            |
| P11 | Privacy      | The mailbox is missing from the inventory lines riding with (d)                  | **accepted** | Added                                                                      |
| P12 | Privacy      | Waitlist and invitation are keyed by email the database no longer holds          | **accepted** | Found from step 0b's Clerk users before step 6; ledger dates only          |
| P13 | Privacy      | Closing runbooks' "⏳ Owed" before §8 has the row                                | **accepted** | The marker stays until (d)                                                 |

### Lane B's overflow read (cross-lane and schedule fit)

| #     | Critique (short)                                                      | Verdict      | Resolution                                                                                            |
| ----- | --------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------- |
| LB1   | O-7's seam has no PR or bar                                           | **accepted** | § O-7; the sequencing thread draws the bar                                                            |
| LB2   | The privacy draft leaves out the prototype's weigh-in and email lines | **accepted** | The prototype's lines                                                                                 |
| LB3   | PRIV-3 2b and 3 rewrite `runbooks.md` with no slot                    | **accepted** | The writer order in § The PRs                                                                         |
| LB-P2 | AGENTS.md is Tech Debt's; O-8 imports lane P's rows; the e2e file     | **accepted** | AGENTS.md's one line goes past Tech Debt; O-8 writes its own markup; the e2e files join the lane list |

### Maintainer decisions

| #   | Question                                    | Decision                                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | The live check of A3                        | The maintainer signs in once with their own Google account on the **development** Clerk instance, and lane O reads the result. The read prints whether a primary email exists and its verification status, never the address. The reserved test Google account stays untouched _(maintainer, 2026-12-01)_                                                                                                             |
| M2  | Where the tester guide and incident page go | A new `docs/beta/`, with one line added to AGENTS.md's file organization in the same PR _(maintainer, 2026-12-01)_                                                                                                                                                                                                                                                                                                    |
| M3  | How a family sends feedback                 | They reply to their invitation email; no address in the repo or the app _(maintainer, 2026-12-01)_. **Superseded by M5**, re-asked on two facts the panel found                                                                                                                                                                                                                                                       |
| M4  | Whether the development read closes A3      | Yes. Production is not read; if it differs, O1's first production test fails closed with "not linked yet" _(maintainer, 2026-12-01)_                                                                                                                                                                                                                                                                                  |
| M5  | The feedback and withdrawal route           | Testers write to the address in the privacy notice, under "Asking for anything". Help → Feedback and the tester guide link to the notice; no new copy of the address anywhere. Replaces M3 _(maintainer, 2026-12-01)_                                                                                                                                                                                                 |
| M6  | Withdrawing a library movement              | The runbook states the gap and the interim (tell households not to use it). A backlog row for a guarded "withdraw one catalog movement" correction, the contract owner's, after the invite; not built before it. O-3 files the row _(maintainer, 2026-12-01)_                                                                                                                                                         |
| M7  | The waitlist's retention                    | A rule the maintainer controls: an entry is removed when its invite goes out, and every 30 days otherwise. In inventory §8 and the notice, with migration (d) _(maintainer, 2026-12-01)_                                                                                                                                                                                                                              |
| M8  | The household name field                    | Kept, prefilled with "Home" (`HOUSEHOLD_DEFAULT_NAME`); O1 stays as written _(maintainer, 2026-12-01)_                                                                                                                                                                                                                                                                                                                |
| M9  | The consent form's scope                    | One form per household, covering every child. Any owner may withdraw for a child. Withdrawing everyone erases the household; withdrawing one child erases that athlete, and the form is re-signed without them. The form is deleted on the day its erasure is applied _(maintainer, 2026-12-01)_                                                                                                                      |
| M10 | Where a reply to Clerk's invitation lands   | Not known to reach the maintainer: the production template's From and Reply-to are a role address on the app's domain with no confirmed mailbox behind it, and changing them needs a paid Clerk plan. The tester guide says not to reply to the automated invitation and to write to the address in the notice; M5's route is unchanged _(maintainer, 2026-12-01; read in Clerk's dashboard, corrected the same day)_ |

### Sequencing thread's answers (2026-12-01)

1. **Q1. Preview registry:** the contract owner's; chunk 0 PR 10 registers every pending screen.
   Lane O asks and never edits it.
2. **Q2. Inventory gaps:** the contract owner's fix PR first, then O-2 merges green. No allowlist
   entry hides a gap.
3. **Q3. `docs/beta/`:** approved, scoped to operator and tester material, with a README.
4. **Q4. `not_found`:** first answered "drop it", then **reversed** on the security lens's finding:
   `not_found` and `retry` both stay, the transport's two words.
5. **Q5. The e2e admission seam:** the contract owner's, beside the admit correction, with Clerk
   faked.
6. **Q6. The feedback address:** see M3 and M5.

### ID-1's six keep-open items

| #   | Item                                            | Answer for lane O                                                                                                              |
| --- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1   | The principal is a login, never a profile       | Kept. The setup screen sends a `clientId` and a name; nothing ties a login to a profile. The e2e's second principal is a login |
| 2   | Every access goes through `getHouseholdScope()` | Kept. Lane O reads no data. Setup's pre-household exception is the contract owner's, as the spec names it                      |
| 3   | Nothing relies on one household per person      | Kept. `existed: true` goes to the picker without error, and the not-linked copy holds for a join admission                     |
| 4   | Nothing pins an athlete to a household          | Kept. The first athlete is created by the existing `/p/new` flow, unchanged                                                    |
| 5   | No age-based permission logic                   | Kept, and now guarded: O3's test                                                                                               |
| 6   | Roles stay a shared const plus a CHECK          | Kept. No role is added                                                                                                         |
