# BETA1-G1 chunk 5a — lane O: household setup, the starter screen, and the launch documents

> Backlog: [plan.md](../plan.md#beta1-g1) row `BETA1-G1`, chunk 5a of the
> [G1 spec](../specs/beta-1-g1-first-invited-family.md#chunks-in-order). Branch of this plan:
> `docs/beta1-g1-5a-lane-o-plan`. Each later PR cuts its own branch (§ The PRs).
> Written against `main` at `ab5da661`.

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
  - migration (c) waits for O5's runbook sections;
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
`apps/web/app/setup-actions.ts`, `copyStarter`, the screen resolver, and every composing page under
`app/p/` and `app/programs/`. Lane O builds the screens they call, against chunk 0's fixtures, and
then the e2e over them once they are live.

## The A3 probe — answered: yes, at the SDK level

The spec's assumption A3 reads: _"The DAL can read a user's verified primary email from Clerk's
Backend API"_. It gates slice 2: if it failed, `setupHousehold` would wait. The board was told on
2026-12-01.

**What was checked.** The check ran against the pinned SDK, `@clerk/nextjs` 7.10.4 (`apps/web/package.json`).
That pin brings `@clerk/backend` 3.31.1 and `@clerk/shared` 4.48.0. It ran in a worktree installed
from the lockfile.

- **The call.** `(await clerkClient()).users.getUser(userId)` sends `GET /v1/users/{id}` to the
  Backend API, authenticated by `CLERK_SECRET_KEY`. `lib/env.ts` already holds that key, server only.
  `currentUser()` makes the same call inside
  (`@clerk/nextjs/dist/cjs/app-router/server/currentUser.js`: `auth()`, then `users.getUser`). No
  dashboard-set claim is involved, so the read stays inside A3 as the spec bounds it.
- **The field.** `User.primaryEmailAddress` is a getter that finds the `emailAddresses` entry whose
  `id` matches `primaryEmailAddressId` (`@clerk/backend` `dist/index.js`, `get primaryEmailAddress()`).
  It returns `null` when there is no match. Its `verification.status` is typed
  `'unverified' | 'verified' | 'transferable' | 'failed' | 'expired'`
  (`@clerk/shared` `dist/types/verification.d.ts:31`). `EmailAddress.fromJSON` keeps `verification`
  from the API's JSON.
- **The runtime proof.** An offline script drove the real `users.getUser` path. `fetch` was stubbed
  before the SDK was imported, and each user was shaped like a Google sign-in:

  | Case                                                  | `primaryEmailAddress` | `status`     | Verified primary email |
  | ----------------------------------------------------- | --------------------- | ------------ | ---------------------- |
  | A verified Google email                               | the email             | `verified`   | **the email**          |
  | An unverified primary, with a verified second address | the primary           | `unverified` | **none**               |
  | No primary address                                    | none                  | none         | **none**               |

**Two rules follow, and the setup DAL (chunk 2w, the contract owner's) carries both:**

1. **Read the primary's own status, never "any verified email".** The match is
   `primaryEmailAddress?.verification?.status === 'verified'`, and every other answer is "not linked
   yet". The second case above is why. An unverified primary can sit beside a verified secondary
   address, and matching on "any verified address" would admit an email the adult has not proved
   is theirs as their primary.
   **Where the read sits relative to the transaction.** A Clerk call cannot run inside a database
   transaction, so the DAL reads the verified primary email first, then opens setup's transaction
   and applies the one shared eligibility predicate (a create admission for that email: unused,
   unexpired, `household_id IS NULL`; and no membership) inside it. The screen resolver applies the
   same predicate, so a join admission never reaches setup (spec § Delta 4).
2. **The cost rule: read Clerk only when a signed-in adult has no membership.** Each read is one
   Backend API call. Most requests come from members, and the resolver answers those from
   `household_members` without calling Clerk. So the read happens on the setup and not-linked
   paths only, never on every render.

**The live read: closed, 2026-12-01.** The maintainer signed in once with their own Google account
on the **development** Clerk instance (M1), and a read-only script listed the most recent sign-in. It
printed only these fields: `signedInWithGoogle: true`, `primaryExists: true`,
`primaryStatus: 'verified'`, `primaryStrategy: 'from_oauth_google'`. The sign-in time matched the
maintainer's sign-in. No email, name or user id was printed, and nothing was written. **The
maintainer decided that development is enough, and production is not read** (M4). If production
ever differs, O1's first end-to-end test there fails closed with "not linked yet", because every
non-`verified` answer refuses.

**A trap the probe hit, recorded in [lessons.md](../lessons.md).** `@clerk/backend` binds `fetch`
when it is imported. A stub installed after the import is never called, and the request goes to
`api.clerk.com`. The first run did exactly that, with a made-up key: Clerk answered 401, and no
real key or user data was sent. Stub before the import, and make the stub refuse any host it does
not expect.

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
- **O5:** the checklist items lane O writes: the feedback link, the tester guide, the runbooks for a
  wrong entry, account recovery and consent withdrawal, the one-page incident procedure, the
  waitlist's retention stated, and the withdrawn-movement runbook. The restore drill (OPS-3) and The
  Daily Five's confirmation are the maintainer's.

**Done when:**

- O3's and O4's tests are on `main`, each with a control that turns it red.
- O5's runbook sections are on `main` in one PR, before migration (c) opens. Each was walked once
  against the preview database, and its PR records the walk.
- The setup and "not linked yet" screens render every Setup fixture on the preview route, and pass
  its axe scan at 360px in both themes.
- After the integration PR, lane O's e2e drives setup on the live route: a create admission ends on
  the first-athlete screen, and a signed-in adult without one sees "not linked yet".
- The starter screen renders the Starter fixtures, and its two strings appear only once The Daily
  Five is confirmed (O2 and O5).

## The PRs

One concern per PR, in this order. Each one gets its own worktree, opens as a draft, goes through
`ship-pr`, carries a changelog fragment, and embeds the Beta 1 Gantt with its bar marked `active`.

| #   | PR                                                           | Bar   | Waits for                                   | Size | Model                            |
| --- | ------------------------------------------------------------ | ----- | ------------------------------------------- | ---- | -------------------------------- |
| O-1 | This plan, the A3 record, the lessons entry                  | `o0`  | —                                           | docs | Opus; Fable for the privacy lens |
| O-2 | O4's inventory test                                          | `o4`  | O-1 approved                                | ~150 | Opus                             |
| O-3 | O5's runbook sections, in one PR                             | `o5r` | O-1 approved                                | docs | **Fable** (an erasure path)      |
| O-4 | O3's test                                                    | `o0`  | O-1 approved                                | ~80  | Opus                             |
| O-5 | The tester guide and the incident page                       | `o0`  | O-3 (each links to the runbooks)            | docs | Opus                             |
| O-6 | The setup and "not linked yet" screens, on the preview route | `o5`  | Gate A; the UX panel on this plan           | ~300 | Opus                             |
| O-7 | Lane O's e2e over the live setup screen                      | `s2e` | The contract owner's slice 2 integration PR | ~120 | Opus                             |
| O-8 | The starter screen, on the preview route                     | `o5s` | O-6; the Starter fixtures                   | ~250 | Opus                             |

**O-2 and O-3 can run beside each other**: they share no file. O-2 goes first if only one can,
because migration (a) waits on it and (c) comes three letters later.

## File-by-file changes

### O-1 · this plan

| Path                                                    | Change | What & why                                                                                                               |
| ------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------ |
| `docs/plans/beta1-g1-5a-onboarding-and-ops.md`          | NEW    | This file                                                                                                                |
| `docs/lessons.md`                                       | EDIT   | One entry: Clerk's backend SDK binds `fetch` at import, so a stub must come first and refuse unknown hosts               |
| `docs/plan.md`                                          | EDIT   | The `BETA1-G1` row links this plan, under its existing chunk list. The cell keeps its width (a bullet, not a table cell) |
| `docs/milestones/beta-1.md`                             | EDIT   | One line: bar `o0` becomes `active`. Nothing else                                                                        |
| `docs/changelog/<date>-docs-beta1-g1-5a-lane-o-plan.md` | NEW    | The fragment                                                                                                             |

### O-2 · O4's inventory test

| Path                                        | Change | What & why                                                                                                                                                                                                                              |
| ------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/privacy-inventory.test.ts` | NEW    | The test. It sits beside `schema.ts`, not inside `erasure/` (the contract owner's directory), and imports `HOUSEHOLD_GRAPH` relatively. `apps/web`'s Vitest already runs `packages/*/src/**/*.test.ts` (`apps/web/vitest.config.ts:24`) |

**O-2 never edits `docs/privacy/data-inventory.md`** (the contract owner's and the migration queue's; Q2). If the first run finds a personal column §1a omits, lane O raises it with the board, the contract owner lands a one-line inventory fix PR first (a pre-existing privacy defect, never a ride-along), and O-2 then merges green. **The test never merges with a `NON_PERSONAL` entry hiding a personal column.** O4's lines with no column (the signed form as a processor, an invitee's email at Clerk, the waitlist's retention) ride with migration (d), as the slicing says.

**The test's shape:**

```ts
// The columns a reader would not call personal, each with its reason. One entry per column, keyed
// by `<table>.<column>`, in SQL names: what a migration writes, not what Drizzle calls it.
const NON_PERSONAL: Record<string, string> = {
  'entries.id': 'internal key',
  'entries.public_id': 'random UUIDv7, no content',
  'entries.created_at': 'row bookkeeping',
  // … every remaining column the first run lists, each with a reason a reviewer can disagree with
};

/** §1a's table, parsed: table name → every backticked token in its row. */
export function inventoryColumns(markdown: string): Map<string, Set<string>>;
/** Every `<table>.<column>` of the graph that neither §1a nor NON_PERSONAL names. */
export function uncovered(graph, inventory, nonPersonal): string[];
```

- **The graph side** reads `getTableConfig(table).columns.map((c) => c.name)` for each
  `HOUSEHOLD_GRAPH` entry. So migration (d)'s `admissions` and every later table join the check the
  moment they join the graph, with nothing to edit here.
- **The inventory side** reads `### 1a.` up to the next `###` and splits it by table row. It takes
  the first cell's backticked table name and every backticked token after it. The parser is
  deliberately loose about bold and prose, because §1a is prose-heavy and gets edited by every G1 PR.
- **Three assertions:**
  1. `uncovered(...)` is empty. The failure names each column and the two places it could go.
  2. **A stale entry fails too.** A `NON_PERSONAL` key whose column no longer exists in the graph is
     reported, so the list cannot rot into a blanket pass.
  3. **No column is in both places.** A column listed as personal and as non-personal is a
     contradiction, reported as one.
- **Its controls, in the same file:** `uncovered` runs on the real graph against a copy of the
  inventory with one known personal column (`profiles.name`) deleted, and must name it. The parser
  runs on an inventory whose `### 1a.` heading is missing, and must throw rather than return an empty
  map. An empty map would make every column "uncovered", which is loud but wrong for the wrong
  reason.

### O-3 · O5's runbook sections (one PR, written on Fable)

All of these go in `docs/runbooks.md`, which migration (c) also edits. That is why this is one PR,
landing first. Each section follows the house shape: ⛔ preconditions, numbered steps, what is proven
and what is not, and a ledger line where something is erased.

| Section (new, in `docs/runbooks.md`)          | What it says                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A tester reports a wrong entry**            | First, what the tester can fix in the app themselves (Change, un-tick, Clear). Then, when it is a `db:correct` case, the link to "Correct wrong data in prod". Never a hand edit                                                                                                                                                                                                                                                                                                                                     |
| **A tester can't sign in (account recovery)** | Tells apart the wrong Google account (the `NO_HOUSEHOLD_COPY.wrongAccount` case), a missing admission, an expired or used admission, and a removed member, using `scope_outcome` and Sentry's setup tag (no email in either). Points to "Sign-in is broken in dev or preview" for the instance-level causes. Never re-admits without the invitation channel                                                                                                                                                          |
| **A family withdraws consent** (Fable)        | Verifies the requester through the invitation channel (Precondition 1 of "Delete a household", reused by link). Then: the household is erased by that runbook; the signed form is deleted from Google Drive; any unused admission and pending Clerk invitation for that email are removed; the waitlist entry, if any, is removed. The ledger line. What is not erased and why: backups inside Neon's restore window, and Sentry events, which carry no email or id. It cites `data-inventory.md` §5 and §8 for both |
| **A movement is withdrawn**                   | A library movement that has to go: the `CAT-3` route (hidden, never deleted) and what a household's logged rows keep (their stored name). Links to "Remove one program, workout or typed item on request" for a household's own movement                                                                                                                                                                                                                                                                             |
| **Waitlist retention**                        | One stated sentence: what Clerk's waitlist holds, for how long, and when the maintainer clears it. It is checked against `notice.md` and `data-inventory.md` §7 and §8; if they disagree, the sequencing thread hears about it before this lands                                                                                                                                                                                                                                                                     |
| **The feedback route**                        | What a tester does to report something: **reply to the invitation email**, which reaches the maintainer with no address in the repo. Never the public repo's issues. No `mailto:` and no address in any tracked file (PRIV-1 kept the contact route prose; Q6). If the maintainer chooses a role address instead, this line changes then                                                                                                                                                                             |

**Walked once:** each runbook is walked against the **preview** database, never production, and the
PR body records each walk: the commands run and what each printed, with no personal data. Consent
withdrawal is walked as a dry run of "Delete a household" on a seeded household with a seed id.
That stops at Precondition 2 by design, and the walk records that it stopped there.

### O-4 · O3's test

| Path                                  | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/test/no-age-fields.test.ts` | NEW    | Scans `packages/shared/src/**/*.ts` and `apps/web/{app,components,lib}/**/*.{ts,tsx}`, test files excepted, with the repo's `source-scan.ts` helper. It fails on an identifier, object key, `name=` or `id=` attribute spelled `birthdate`, `birth_date`, `birthDate`, `dateOfBirth`, `dob` or `age`, whole word and case-insensitive. It ignores prose and copy: string contents and comments are stripped first, so "a child who ages out" does not trip it |

- **Today it passes with zero exceptions:** no column, schema or form names any of them
  (`git grep` on `main` at `ab5da661`). The spec's exception (the column, and the erasure and
  ownership code that lists every column) lives in `packages/db`, which the test does not scan. So
  the exception list starts empty, with a comment saying where one would go.
- **Its control:** the scanner runs on planted strings, each of which must be caught:
  `z.object({ age: z.number() })`, `<input name="dob">` and `const birthDate = …`. Planted prose,
  `'ages 8 and up'`, must not be.

### O-5 · the tester guide and the incident page

| Path                              | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/beta/tester-guide.md`       | NEW    | For the invited adult: what the app is for, how sign-in works (the invited Google address), what setup asks and why, how to add an athlete, how to log a day, what to do when something looks wrong (reply to the invitation email), what is held about them (a link to `notice.md`), and how to leave (consent withdrawal, by email). Plain words, no repo jargon, no internal ids                             |
| `docs/beta/README.md`             | NEW    | One paragraph: this directory holds the beta programme's operator and tester material only, and it retires or moves at the Pilot. Nothing else grows here (Q3)                                                                                                                                                                                                                                                  |
| `docs/beta/incident-procedure.md` | NEW    | One page. What counts as an incident: wrong data shown to the wrong household, data that should not exist, an outage, a leaked secret. For each, the first three steps and the runbook that follows. Who is told, and within how long. What is written down afterwards: the ledger line, and a `lessons.md` entry when one is owed. It links `SECURITY.md` for anything security-shaped instead of restating it |
| `AGENTS.md`                       | EDIT   | One word in "File organization": `docs/` lists `beta/` (approved, Q3)                                                                                                                                                                                                                                                                                                                                           |

### O-6 · the setup and "not linked yet" screens (preview route only)

**The flow.** One screen, not a wizard. The spec's order is the privacy notice, then the household
name, then the first athlete. The first two sit on one page, in that order, and submitting it
creates the household. The first athlete is the existing add-athlete page (`/p/new`), which the
integration PR navigates to on success. Lane O does not build a second athlete form.

| Path                                                                                                | Change              | What & why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/components/onboarding/setup-screen.tsx`                                                   | NEW                 | `'use client'`. Props: `{ clientId: string; actions: SetupActions; onCreated: () => void }`. The composing page mints `clientId` with `newId()` on the server, as `/p/new` does (`app/p/new/add-athlete-form.tsx:84`), so a retry reuses it. It has an `<h1>`; a `<section>` with an `<h2>` for the privacy summary (three short lines and a link to `/privacy`); a `<form>` with one labelled text input (`householdName`, `maxLength={HOUSEHOLD_NAME_MAX}`, required, `autoComplete="off"`); and one submit button, at least 44px tall and full width under `sm`. It parses its result with `setupResultSchema` and answers by K13's table (below) |
| `apps/web/components/onboarding/setup-screen.test.tsx`                                              | NEW                 | Each `SetupResult` fixture → its rendered state. A double tap sends one request. The name field refuses 61 characters on the client too, and the server's `invalid` is still handled. `retry` keeps the typed name and the same `clientId`                                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/components/onboarding/no-household-state.tsx`                                             | EDIT, docblock only | It is already the "not linked yet" screen (`NO_HOUSEHOLD_COPY`, cause-free on purpose). The docblock gains the sixth cause, the join admission (RG48), and says why the copy already holds for it                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `apps/web/components/onboarding/no-household-state.test.tsx`                                        | EDIT                | **RG48, pinned:** the rendered text contains none of `not invited`, `no invitation`, `nobody` or `haven't been invited`, and the component takes no props, so it cannot be handed a household's name                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/components/onboarding/onboarding-copy.ts` or wherever chunk 0 PR 9 puts `ONBOARDING_COPY` | EDIT                | The setup strings, keyed (below). PR 9's guard holds new files, so these strings are keyed from the start                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `apps/web/app/settings/page.tsx`                                                                    | EDIT                | One line of text in the household section: to send feedback, reply to your invitation email. No address and no `mailto:` (M3)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

**Results, by K13's table** (`setup-shapes.ts`, chunk 0 PR 3):

| Result                                | What the screen does                                                                                                                               |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{ ok: true, existed: false }`        | `onCreated()`. The page navigates to the first athlete                                                                                             |
| `{ ok: true, existed: true }`         | `onCreated()` too. A member landing here again goes to their household, with no error                                                              |
| `{ ok: false, reason: 'not_linked' }` | Replaces the form with `<NoHouseholdState />` under the not-linked heading. The internal reason never reaches the client (`SETUP_PUBLIC_REFUSALS`) |
| `{ ok: false, reason: 'invalid' }`    | An inline error on the name field, linked by `aria-describedby`, with focus moved to the field                                                     |
| `{ ok: false, reason: 'retry' }`      | A callout, "That didn't go through. Try again.", with the name kept and the same `clientId`                                                        |

`not_found` is not handled: setup takes no resource id from the client, so it can never answer it, and the word leaves `SETUP_PUBLIC_REFUSALS` (Q4; the contract owner's edit to `setup-shapes.ts`, not lane O's).

**Copy (`ONBOARDING_COPY.setup`), a first draft for the UX panel:**

- heading: _"Set up your household"_
- privacy heading: _"Before you start"_
- privacy lines, all true today:
  - _"mat-plan keeps your family's training logs and the names you give it."_
  - _"Only people in your household can see them."_
  - _"You can ask for everything to be exported or deleted."_
  - Then the link: _"Read the privacy notice"_.
- name label: _"Household name"_; hint: _"Only your household sees this. For example, your family name."_
- submit: _"Create household"_

**Where each screen is mounted until its Gate B:** the fixture preview route only (spec § Lanes:
two gates). Lane O builds the screen files in its own directories and asks the board for the
`setup` and `starter` entries in `preview-registry.ts`, which chunk 0 PR 10 registers. Lane O never
edits that file (Q1).

### O-7 · lane O's e2e over the live screen

| Path                                                                 | Change | What & why                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/e2e/onboarding.spec.ts`                                    | NEW    | Lane O's own e2e file (spec § Delta 3: the lane that proves a live screen owns the file). It covers the two flows below. Fixture ordinals come from 22000–22999 and test athletes from `a40`–`a49`                                                                                                                                                                                 |
| `apps/web/e2e/onboarding.ts` (helper), if the fixture seam needs one | NEW    | Seeds an admission through whatever seam chunk 2w's correction exposes for tests. It never calls Clerk: the e2e runs with the session bypass and no Clerk keys, so the verified email comes from the bypass's fake. That seam is the contract owner's, beside the admit correction, test-only, with Clerk faked as in RG49 and RG50. The spec calls it; it does not define it (Q5) |

**Two flows:**

- A create admission → setup → the first-athlete page, then a reload lands on the picker.
- No admission → "not linked yet", and nothing is written. The second is checked by counting
  households before and after through the e2e's existing DB helper.

### O-8 · the starter screen (preview route only)

| Path                                                     | Change | What & why                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/components/onboarding/starter-screen.tsx`      | NEW    | A Server Component, read-only. It renders the starter `World` constant's workouts and items through the builder's existing read-only rows, imported, not copied (reuse lens). It shows the two O2 strings and a client island holding one button, "Make an editable copy", which calls `copyStarter` and shows "You already have a copy" on `existed: true` |
| `apps/web/components/onboarding/starter-screen.test.tsx` | NEW    | The three `CopyStarterResult` fixtures. The two strings render only when the starter is marked confirmed. That reads a flag chunk 2w's `copyStarter` PR sets with the constant; until then the screen shows neither string                                                                                                                                  |

O2's test that fails on a set with no fixed target lives on the starter constant, in chunk 2w's PR,
not here.

## Test plan

- **Unit and component tests**, all in Vitest, run by `pnpm test`, with `test:changed` pre-push:
  - O-2: three assertions and two controls;
  - O-4: the scan and its planted cases;
  - O-6: every `SetupResult`, the double tap, and the RG48 pin;
  - O-8: every `CopyStarterResult`, and the confirmation gate on the two strings.
- **The preview route's axe scan** (`e2e/program-preview-a11y.spec.ts`) picks up the `setup` and
  `starter` entries automatically once they are registered.
- **O-7's e2e** runs in CI's `e2e` job. Locally it runs as `pnpm e2e:local -- onboarding`, one heavy
  run at a time (DX-18).
- **What no test here covers:** whether the live Clerk instance marks a Google email `verified`.
  It is settled by the maintainer's one sign-in on the development instance (M1). It is also O1's first real end-to-end run, on
  the untouched test account, during the invite week.

## Alternatives considered and rejected

| Alternative                                       | Why not                                                                                                                                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A two-step setup wizard: notice, then name        | It adds state, a back button that has to work, and a second tap on a phone, and holds nothing back: the notice is three lines. One page keeps the spec's order top to bottom                           |
| A consent checkbox on the setup screen            | Consent is the signed form, held off-app (D18). A checkbox here would be theatre beside the real thing, and a second record of consent that could disagree with it                                     |
| A new "not linked yet" component                  | `NoHouseholdState` already is that screen, its copy is cause-free on purpose, and the RG48 check passes on today's text. A new component would split one state across two files                        |
| O4's test in `apps/web/test/`                     | It needs `HOUSEHOLD_GRAPH` and Drizzle's table config, both in `packages/db`. From `apps/web` it would be the import-pins guard's business for no gain                                                 |
| O4 parsing §1a strictly (a fixed column per cell) | §1a is prose-heavy, and every G1 PR edits it. A strict parser makes each of those edits a test fix. The loose parse, plus the stale-entry and contradiction checks, keeps the test honest without that |
| O3 as an ESLint rule                              | A lint rule is skipped by `eslint-disable` without a test noticing. The spec asks for a test, and `source-scan.ts` already does this job for other guards                                              |
| Lane O builds the first-athlete step              | `/p/new` exists, has its UX panel, and is shared with every later athlete. A second form would drift from it                                                                                           |

## Risks / rollback

| Risk                                                                      | Mitigation                                                                                                                                                                             |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The live read returns something other than `verified` for a Google email  | Every non-`verified` answer refuses ("not linked yet"). The failure is a refusal, never an admission. The maintainer's live check settles it before the invite                         |
| The resolver reads Clerk on every request                                 | The cost rule, stated in § The A3 probe for the contract owner's DAL. Lane O's screens never call Clerk                                                                                |
| The "not linked yet" copy says, or implies, that nobody invited the adult | The RG48 pin in O-6, plus a reviewer reading the copy against the six causes                                                                                                           |
| O4's first run finds a personal column §1a never listed                   | That is the test working. The board hears it; the contract owner lands the inventory line in its own PR first, and O-2 then merges green. Never an entry in the non-personal list (Q2) |
| O-3 merges after migration (c) opens                                      | O-3 is second in the queue, and the chart's `o5m` milestone gates (c). If O-3 slips, (c) waits; (c) never absorbs the runbook text                                                     |
| The consent-withdrawal runbook misses a store                             | It is written from `data-inventory.md` §7 (processors) and §8 (retention), store by store, and the privacy lens (Fable) reads it for a missed store                                    |
| A screen reaches the app before its Gate B                                | The pending-screen import guard (chunk 0 PR 10) fails the build                                                                                                                        |

**Rollback:** every lane O PR is additive and app-dark until its Gate B. Reverting one removes a
screen from the preview route, or removes a test or a document. Nothing lane O ships writes data.

## Out of scope / deferred

- The setup writer, the screen resolver, the admit correction and its Clerk invitation step, and
  every composing page. Those are the contract owner's (chunk 2w and the integration PRs).
- Any live Clerk read beyond M1's one development-instance read.
- A join admission's flow (`INVITE-1`, G2). Lane O only keeps the copy true for it.
- In-app consent withdrawal. That is a runbook at G1 (D18).
- PRIV-3 2b, 3 and 3b, and the OSS-1 reference scan. They stay on lane O's list behind this queue.

## Open questions

None left for the sequencing thread. Its answers (2026-12-01), each applied above:

1. **Q1. Preview registry:** the contract owner's file; chunk 0 PR 10 registers every pending
   screen. Lane O asks the board for the entries and never edits it.
2. **Q2. Inventory gaps:** the contract owner's fix PR first, then O-2 merges green. No allowlist
   entry hides a gap. The no-column lines ride with migration (d).
3. **Q3. `docs/beta/`:** approved, scoped to operator and tester material, with a README saying it
   retires or moves at the Pilot.
4. **Q4. `not_found`:** dropped from `SETUP_PUBLIC_REFUSALS` by the contract owner; the screen
   does not handle it.
5. **Q5. The e2e admission seam:** the contract owner's, beside the admit correction, with Clerk
   faked.
6. **Q6. The feedback address:** no address in any tracked file. The default is "reply to your
   invitation email". The maintainer confirmed it (M3).

## Review-response log (adversarial panel)

_To be filled by the panel, which runs through the "Beta 1 sequencing" thread. Planned lenses: the
four standing lenses; security (setup is the one path where a signed-in non-member reaches a
writer); privacy, on Fable (admissions, the consent-withdrawal runbook, the inventory test); and UX
three times, one per sub-lens (a new screen and flow)._

### Maintainer decisions

| #   | Question                                    | Decision                                                                                                                                                                                                                                                                                                  |
| --- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | The live check of A3                        | The maintainer signs in once with their own Google account on the **development** Clerk instance, and lane O reads the result. The read prints whether a primary email exists and its verification status, never the address. The reserved test Google account stays untouched _(maintainer, 2026-12-01)_ |
| M2  | Where the tester guide and incident page go | A new `docs/beta/`, with one line added to AGENTS.md's file organization in the same PR _(maintainer, 2026-12-01)_                                                                                                                                                                                        |
| M3  | How a family sends feedback                 | They reply to their invitation email. No address goes in the repo or the app, so O-6's settings line says that and links nothing _(maintainer, 2026-12-01)_                                                                                                                                               |
| M4  | Whether the development read closes A3      | Yes. Production is not read; if it differs, O1's first production test fails closed with "not linked yet" _(maintainer, 2026-12-01)_                                                                                                                                                                      |

### ID-1's six keep-open items

| #   | Item                                            | Answer for lane O                                                                                             |
| --- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile       | Kept. The setup screen sends a `clientId` and a name; nothing ties a login to a profile                       |
| 2   | Every access goes through `getHouseholdScope()` | Kept. Lane O reads no data. Setup's pre-household exception is the contract owner's, as the spec names it     |
| 3   | Nothing relies on one household per person      | Kept. `existed: true` goes to the household without error, and the not-linked copy holds for a join admission |
| 4   | Nothing pins an athlete to a household          | Kept. The first athlete is created by the existing `/p/new` flow, unchanged                                   |
| 5   | No age-based permission logic                   | Kept, and now guarded: O3's test                                                                              |
| 6   | Roles stay a shared const plus a CHECK          | Kept. No role is added                                                                                        |
