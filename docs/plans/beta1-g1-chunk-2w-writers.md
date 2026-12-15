# Beta 1 G1, chunk 2w: the contract owner's G1a writers, in eleven PRs

> Backlog: [plan.md](../plan.md#beta1-g1) row `BETA1-G1`. Spec:
> [beta-1-g1-first-invited-family](../specs/beta-1-g1-first-invited-family.md), the chunk 2w row
> (`:2074`), criteria **P1–P4**, **L3**, **L11**, **O1**, **O2**, K6, K7, K9, K11–K14, § Delta 4 (the
> admit correction's prerequisites, `:497-505`), § Delta 6 decisions 3 and 4, § Delta 8, assumption
> A5. Milestone: [beta-1.md](../milestones/beta-1.md), slices 2–5, the Gantt's `w2h`, `w2d`, `w2x`,
> `w2s` and `s2i` bars. Branch for this plan: `docs/beta1-g1-chunk-2w-plan`. Each PR below is its
> own PR, `feat/beta1-g1-2w<n>-<slug>` (`db/` for none: 2w adds no migration). Builder: the contract
> owner. Mutation numbers: a new block (Needs a decision 1). Fixture ordinals below `19000`; test
> athletes `a1`–`a14`.

## Where this sits

- **Pillar:** the write path (`packages/db/src/writers/**`, `queries/**`, `apps/web/lib/dal/**`, the
  action modules), with [program-writers.md](../features/program-writers.md),
  [day-writers.md](../features/day-writers.md) and [write-path.md](../features/write-path.md) as its
  guides.
- **Milestone:** [Beta 1](../milestones/beta-1.md), gate 1 (G1a). Chunk 2w is "the serial path: each
  lane's screen waits for its writer" (spec `:2074`). Its PRs are the writer bars of slices 2–5.
- **This plan:** every 2w item as one PR, in the milestone's slice order, with the gate each waits
  for and the lenses each owes.
- **Before it:** chunk 2's 2c (the ✓ copies reps), which closes slice 1; every slice's Gate B waits
  for "the thin slice is green" (spec `:1440`).
- **After it:** chunk 1's letters (f) to (k), which wait for the dated writer and the value writers;
  then chunk 6, the invite week.
- _Roadmap alignment (2026-12-14): advances `BETA1-G1` (chunk 2w, slices 2–5). `setupHousehold`
  keeps `ID-1`'s keep-open item 3 open exactly as spec § Delta 4 settles it (a replay looks for an
  admission whose household is **among** the caller's memberships; no second membership is built),
  and the reserved `joined` row stays unbuilt for `INVITE-1`. Checked against the private roadmap;
  nothing to add here. `docs/roadmap.md` moves nothing: `BETA1-G1` stays in flight. ADR 0010
  (2026-12-14): every action here was placed by its § 1 in chunk 0b-i, and no request or response
  shape changes; each writer PR implements § 5's rows as written, so the second transport is
  unaffected._

## Goal

Every G1a shape is frozen, faked and rendered on the preview route, and the lanes' screens are built
against those fakes. None of them writes yet: setup, the starter, moves, Change days, chosen
weekdays and extras all answer from `apps/web/app/design/program/fakes.ts`. This chunk writes the real
writers, one at a time, each proved against its fake on both case-table runners, and wires each one
live in the PR that makes it real, so a screen goes live only when its writer and its Gate B are
both there.

## What is on `main` today (2026-12-14, `f6cb9c23`)

| Piece                       | State                                                                                                                                                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Migrations                  | (a) `0033` and (d) `0034` applied. (b) weekday dates is #1073, open. (c) `workout_moves` and (e) `starter_slug`: not written. (f)–(k) wait for this chunk                                                                                               |
| Shapes                      | All frozen in `packages/shared/src/program/writes.ts` (`moveWorkoutSchema` `:182`, `changeDaysSchema` `:215`, extras `:37-81`, `setupHouseholdSchema` `:127`, `copyStarterSchema` `:90`); refusal sets in `actions.ts:116-165`; `setup-shapes.ts:30-59` |
| Members                     | `ProgramActions.moveWorkout?`, `changeDays?`, `copyStarter?` (`actions.ts:261-263`); `DayActions.addExtra?`…`copyStarter?` (`:279-285`); `SetupActions.setupHousehold` (`:292`). `PROGRAM_ACTIONS` wires none of them                                   |
| Put on                      | Parses 1–7 weekdays (`program-shapes.ts:626-636`), refuses fewer than seven at the action (`actions.ts:195`), writes all seven (`assign.ts:243`). #1093's test pins that `changeDays` is never wired while that check stands                            |
| The ✓'s schedule check      | Block week slots (`isScheduledOn`, `log-row.ts:264`, `queries/day/scheduled.ts:49`); no weekday check. `assignmentDueOn` (`queries/program-assignments.ts:53`) counts any live weekday row and ignores dates                                            |
| Pure rules                  | `schedule-rules.ts` (`decideMove` `:236`, `decideChangeDays` `:397`, `canMoveBack` `:294`) and `dueness.ts` (`workoutDueOn` `:231`, `occurrencesOn` `:261`). Called by the fake only: no DB code builds `ScheduleFacts`                                 |
| Register                    | Pending: `moves`, `dated-weekdays`, `amended-replay`, `copied-fill` (2c), `setup` (`register.ts:26-41`). 2w's cases: RG01–03, 09, 10, 19, 22, 23, 26, 37, 38, 40, 43–48; RG49–50 at the correction layer. `cases/` holds none of them                   |
| Setup                       | `apps/web/app/setup-actions.ts` does not exist; no guide owns it (program-writers invariant 1 says the 2w PR adds it). `setup-screen.tsx` and `starter-screen.tsx` carry `// pending-screen:`                                                           |
| The admit correction        | Not in `corrections/registry.ts`; no purge code. `packages/db` has no Clerk dependency; `@clerk/nextjs` 7.11.0 pins `@clerk/backend` 3.36.0 (`pnpm-lock.yaml`)                                                                                          |
| Owed lines (`owed.test.ts`) | P27 `:80-82`; P24 `:83-85`; the replay bounds `:86-91`; the resolver's fills `:92-103`; setup `:46-73`; P79 `:120-122`; copyStarter's cap `:130-132`; dueness agreement `:135-146`; real-PG concurrency `:156-163`; extras per type `:176-178`          |

**Docblocks and docs that claim more than the code does** (each fixed in the PR named):
`schema.ts`'s admissions docblock (the weekly purge: 2w2); `writes.ts:86-88` ("migration (e)'s CHECK
reads the list", present tense: 2w10); `writes.ts:96-101` (no cap named, owed `:130`: 2w10); the
amended docblocks `schema.ts:462-466`, `day-shapes.ts:517-518`, `:609-611` (P79: 2w7). The spec's
K11 (`:1803`) and freeze table (`:753`) still call The Daily Five unconfirmed, while
`docs/programs/daily-five-default.md:8` and the milestone chart record it confirmed on 2026-12-01
(Needs a decision 3).

## Decisions

**D1. Eleven PRs, in the milestone's slice order, one builder's queue.** The spec sizes 2w at 7–11;
this is the top of it. Three of the eleven are small (2w3 and 2w11 are integration PRs, 2w7 is
one writer step). The order is slice 2, then 3, 4, 5, with one change inside slice 3 (D3).

| PR   | Slice | What it does                                                                | Waits for                                      | Goes live in it                            |
| ---- | ----- | --------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------ |
| 2w1  | 2     | `setupHousehold`: the writer, the DAL, the action module                    | (d) applied (done)                             | Nothing: the screen is still pending       |
| 2w2  | 2     | The admit correction: admit, recover and purge, with its Clerk step         | 2w1 (the shared eligibility predicate)         | Nothing in the app                         |
| 2w3  | 2     | Slice 2's integration: the setup screen goes live; the e2e admission seam   | 2w1, 2w2, 2c merged (Gate B), lane O's screens | Setup and "not linked yet"                 |
| 2w4  | 3     | Dated weekdays: Put on writes dated rows, the read and the ✓ check use them | (b) applied (#1073)                            | Nothing visible (every row is all seven)   |
| 2w5  | 3     | The day and program reads fill the moves fields from `workout_moves`        | (c) applied                                    | Nothing visible (the table is empty)       |
| 2w6  | 3     | `moveWorkout`, wired on both pages                                          | 2w5                                            | Move day, the missed sheet, Move back      |
| 2w7  | 4\*   | Change records `amended`; an amended replay answers `applied: false` (P79)  | nothing                                        | Nothing visible                            |
| 2w8  | 4     | `addExtra`, `removeExtra`, `restoreExtra`, wired                            | nothing after (a)                              | Extras on the day page                     |
| 2w9  | 3     | `changeDays` and Put on with chosen days; the all-seven check deleted (P27) | (h)–(i) applied, so (f) and (g) before it      | The day chooser, the Change days sheet     |
| 2w10 | 5     | `copyStarter` and The Daily Five constant                                   | (e) applied; The Daily Five confirmed          | Nothing: the screen is still pending       |
| 2w11 | 5     | Slice 5's integration: the starter screen goes live                         | 2w10                                           | "Try the starter", "Make an editable copy" |

\* 2w7 belongs to no slice; it fills the queue's wait while (f) to (i) apply.

**D2. A writer PR wires its own action live** (the milestone's ownership table: "Live action
wiring … Contract owner, the writer's own PR"). A control in a shipped file shows only once its
optional member is wired, so 2w6, 2w8 and 2w9 make their screens live and carry that shape's Gate B.
A screen with a `// pending-screen:` marker (setup, starter) goes live in a separate integration PR
(2w3, 2w11), which drops the marker, so the writer can merge and be proved before any person can
reach it.

**D3. Change days goes last in slice 3, after extras, because its key does.** Change days writes a
closed and an open row for one weekday, which the old unique key `(assignment, weekday)` refuses.
The new key arrives in (h)–(i), which waits for (g), which waits for (f), which waits for "the dated
writer is live" (spec `:1529`): that is 2w4. So 2w9 cannot run before (h)–(i) is applied, and the
queue fills that wait with 2w5–2w8. The milestone draws one `w2d` bar before `w2x`; Needs a decision
2 proposes the chart's change. Nothing targets the old key by name today (`assign.ts` has no `ON CONFLICT`); 2w4 adds a
`db:verify` line that fails if a writer starts to, so (i) can drop it.

**D4. The real writers decide through the pure rules the fake already uses.** `moveWorkout` and
`changeDays` call `decideMove` and `decideChangeDays` (`schedule-rules.ts`) over `ScheduleFacts`
built from the database by one new query, `queries/program/schedule-facts.ts`, under the writer's
locks. The day and program reads call `workoutDueOn`, `occurrencesOn` and `canMoveBack`
(`dueness.ts`) over the same facts. One rule, imported (owed `:135-146`), so the fake and the real
runner cannot disagree on a refusal or its order. Per the Beta 1 lesson from #946, each PR first
lists the real writer's answer for **every** seed shape the fake can meet and tests the fake against
that table.

**D5. Each writer PR takes its RG cases off pending and writes their steps** (spec `:1511`;
`register.ts:9-10`: a case lands with the PR that flips its last capability).

| Capability       | Flips in | Cases that land                                            |
| ---------------- | -------- | ---------------------------------------------------------- |
| `setup`          | 2w1      | RG10, RG48                                                 |
| `moves`          | 2w6      | RG02, RG03, RG23, RG26, RG38, RG40, RG43, RG44, RG45, RG47 |
| `amended-replay` | 2w7      | RG37                                                       |
| `dated-weekdays` | 2w9      | RG09; RG01, RG19, RG22, RG46 (they need `moves` too)       |
| (correction)     | 2w2      | RG49, RG50, against the correction's own seam              |

`dated-weekdays` flips in 2w9, not 2w4: until Change days exists, every assignment's rows are the
seven Put on writes, so a dated case could not fail on the real runner. 2w4 proves its read and its
✓ check in `db:verify` on seeded subsets instead.

**D6. Origins (L3) for the new value writers use the chunk 2 helpers.** The extras store each value
through `insertEntrySetRows` with the `origins` argument it now requires (2a's D6), from `rowOrigins`
(`value-origins.ts:110`); a sent value is `typed`. `copyStarter` stores prescriptions, not logged
values, so it writes no origin. (j) and (k), the origin CHECK and its VALIDATE, wait for 2w8.

**D7. The admit correction's three prerequisites** (spec `:497-505`; the plan is not approved
without them). Proposed answers, each under Needs a decision 4:

- **Where the Clerk call lives:** behind a port, `packages/db/scripts/corrections/clerk-invitations.ts`,
  with four calls: find a user by email (`users.getUserList({ emailAddress: [e] })`), list
  invitations for an email (`invitations.getInvitationList({ query: e })`, matched exactly and
  case-folded), create (`invitations.createInvitation({ emailAddress: e, notify: true,
ignoreExisting: false })`) and revoke (`invitations.revokeInvitation(id)`). The real port uses
  `createClerkClient({ secretKey })` from `@clerk/backend`, added to `packages/db`'s dependencies at
  the **exact version the lockfile already resolves** (3.36.0), so no new package enters the tree. The
  key is `CLERK_SECRET_KEY` from the operator's environment, as the corrections read
  `DATABASE_URL_UNPOOLED` today; it is never printed. Tests inject a fake port; RG49 and RG50 run
  against it.
- **The SDK behind K13's five rows (A5): read first, then create.** The outcome is decided from
  reads, not from error codes: an account with that email → "already exists" (write nothing; the
  `--recover` flag writes the admission and sends nothing); a `pending` invitation for that email →
  "matching pending, usable" (write the admission, send nothing); `revoked`, `expired` or `accepted`
  invitations are never usable and are ignored; otherwise create → "created". Any throw, timeout,
  unexpected status or a second matching invitation → fail closed, writing nothing and printing the
  HTTP status and Clerk's error `code` only (InvitationStatus is `pending | accepted | revoked |
expired` in 3.36.0). A race between the read and the create surfaces as a create error, which fails
  closed; a re-run then reads the pending invitation. So A5 holds for every row without relying on an
  undocumented error code.
- **Retention, revocation and cleanup:** the invitation is sent first and the admission written
  second; a crash between them leaves a pending invitation that the next admit reads as "matching
  pending" and completes. `--purge` (K13's weekly run, the operator's, as PURGE-1 option A leaves it)
  deletes admissions the spec's purge predicate names and, for each unused one, revokes that email's
  pending invitation; it also lists pending invitations whose email holds no live admission
  (stranded) and revokes them on `--apply`. What Clerk keeps after a revoke stays the inventory's
  open ⏳ item (§7); this chunk does not answer it.
- **A dry run sends nothing to Clerk** (spec `:461`): the dry-run path is built without a port, and a
  test passes a port that throws on any call.

**D8. One shared eligibility predicate for setup.** `packages/db/src/queries/setup/admission.ts`
(new) answers "this verified email holds an unused, unexpired create admission" (O1). The screen
resolver (2w3, through the DAL) and `setupHousehold` (2w1, under its lock) both call it; a join
admission is never eligible (RG48). The admit correction (2w2) checks a standing live create
admission through the same module.

## The PRs

Every PR also carries: its changelog fragment; `docs/status.md` where it moves the pointer; the
guide that owns each touched file (`pnpm guides:check`); `docs/privacy/data-inventory.md` where it
starts storing something (O4); the owed lines it closes turned from `it.todo` into tests; and
`db:mutations` patches from the block in Needs a decision 1, each turning `db:verify` red.

### 2w1 · Setting up a household writes it (O1, K13's setup table)

| File                                                                         | Change                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/queries/setup/admission.ts` (new)                           | D8's predicate, point form, with the `FOR UPDATE` variant for the writer                                                                                                                                                                                                   |
| `packages/db/src/writers/setup/setup-household.ts` (new), `writers/index.ts` | One transaction: the replay by `used_client_id` scoped to the caller's memberships (else `not_found`), then member → `existed: true`, then the locked create admission → household, owner membership (`insertHouseholdMember`), admission used and its email cleared (K13) |
| `apps/web/lib/dal/setup/setup.ts` (new)                                      | `getCurrentUser()`, the verified primary email (A3), the writer; DTO only                                                                                                                                                                                                  |
| `apps/web/app/setup-actions.ts`, `.registry.ts`, `.test.ts` (new)            | FAM-1's pattern: Sentry wrap, zod, rate limit, `publicSetupRefusal`, `revalidatePath`. Not imported by any route until 2w3                                                                                                                                                 |
| `packages/db/scripts/verify/setup.ts` (new), its runner hook                 | The real-PG owed lines: the race (`:58`), the double submit (`:64`), another household's `clientId` (`:49`)                                                                                                                                                                |
| `apps/web/test/case-table/register.ts`, `cases/rg10.ts`, `cases/rg48.ts`     | Flip `setup`; the two cases' steps                                                                                                                                                                                                                                         |
| `apps/web/app/design/program/fakes.ts`                                       | Only if the seed-shape table (D4) finds a fake answer the real writer does not give                                                                                                                                                                                        |
| `packages/shared/src/program/owed.test.ts`                                   | Setup's ten lines (`:46-73`) become tests or point at them                                                                                                                                                                                                                 |
| `docs/features/program-writers.md`                                           | `owns:` gains `writers/setup/`, `queries/setup/`, `verify/setup.ts`, `app/setup-actions*`, `lib/dal/setup/` (invariant 1)                                                                                                                                                  |
| `docs/privacy/data-inventory.md`                                             | The household name and the used admission, if §1a does not already list them                                                                                                                                                                                               |

Mutations: the replay check dropped; the predicate's expiry dropped; a join admission accepted; the
admission left unused after the household is made.

### 2w2 · The admit correction: one command admits a family (K13, RG49, RG50)

| File                                                            | Change                                                                                                                      |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/scripts/corrections/admit.ts` (new), `registry.ts` | Modes: dry run (default), `--apply`, `--recover`, `--purge`. D7's order and outcomes. Prints counts and ids, never an email |
| `packages/db/scripts/corrections/clerk-invitations.ts` (new)    | D7's port and its real implementation                                                                                       |
| `packages/db/package.json`, `pnpm-lock.yaml`                    | `@clerk/backend` 3.36.0 (already resolved; the lockfile gains an importer line, not a package)                              |
| `packages/db/scripts/corrections/admit.test.ts` (new)           | One test per K13 row, the repeat admit, the crash-between case, the dry run's throwing port, the purge                      |
| `schema.ts` (admissions docblock)                               | The purge is this correction's `--purge`, run weekly by the operator                                                        |
| `docs/runbooks.md`, `corrections/README.md`                     | "Admit a family" and the weekly purge, each with prerequisites stated (the #1022 lesson)                                    |
| `docs/privacy/data-inventory.md`                                | The invitee line: the correction is what sends the email to Clerk (spec `:462-466`)                                         |
| `.github/SECURITY.md`                                           | The correction's use of the Clerk secret, operator-only                                                                     |

Mutations: the admission written before the invitation; a "revoked" invitation treated as usable;
the dry run calling the port.

### 2w3 · Signing in with an invite creates a household (slice 2 closes)

Gate B for setup (spec `:1438-1445`): (d) applied, the thin slice green (2c merged), parity, RG10.
Drops `// pending-screen:` from `components/onboarding/setup-screen.tsx`; the landing a signed-in
adult reaches calls the DAL's screen resolver (D8) and mounts setup or "not linked yet"; wires the
real `SetupActions`. Adds lane O's admission seam (O-7) to `e2e/steps.ts` and `e2e/contexts.ts`: a
seeded create admission for the e2e user. Lane O's e2e over the live screens follows in its own file
(the milestone's `s2e`). Screenshots at three widths.

### 2w4 · Each athlete's weekdays are dated (P1, its read half)

| File                                                                  | Change                                                                                                                                            |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/program/assign.ts`                           | Put on writes `effective_from` (the start day), still all seven (the check stays, `lane/contract-shapes/change-days-order`); D3's conflict target |
| `packages/db/src/queries/program-assignments.ts`, `queries/program/*` | `assignmentDueOn` and the day's read take the weekday rows effective on the day; `ProgramView.athletes[].days` gets its producer                  |
| `packages/db/src/writers/day/log-row.ts`                              | The ✓ refuses `not_scheduled` when the day is not among the athlete's weekdays effective that day, at the step K12 names                          |
| `packages/db/scripts/verify/program.ts`, `day.ts`                     | On seeded subsets: the read and the ✓ follow the dated rows; a past day's list is unchanged after a later dated row (P1's last line)              |
| `apps/web/lib/dal/program/*`, `day-page.reads.test.ts`                | The new field passed through; the resolver's round count re-pinned if it changes                                                                  |
| `docs/privacy/data-inventory.md`                                      | A child's weekly schedule, dated (O4; `schema.ts` says it owes a privacy re-read)                                                                 |

Mutations: the read ignores `effective_to`; the ✓ skips the weekday check; Put on writes no
`effective_from`. After it merges, chunk 1's (f) can open.

### 2w5 · The reads fill a move's fields (P4's read half)

`day-plan.ts` and the program view fill `moved`, `movedAway`, `canMoveBack` and `occurrences` from
`workout_moves` through D4's facts (owed `:92-103`); the read never returns `movedBy` (chunk 0a's
proof). The table is empty until 2w6, so nothing changes on screen; `db:verify` proves the fills on
seeded moves. Mutations: a superseded move still read; `canMoveBack` true past the window.

### 2w6 · Move day works (P2, P3, P4)

| File                                                                                               | Change                                                                                                                      |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/program/move-workout.ts` (new), `queries/program/schedule-facts.ts` (new) | The eight steps (ownership, replay, horizon, then `decideMove`'s refusals in order), the cap under the lock, the move home  |
| `apps/web/lib/dal/program/writes.ts`                                                               | `moveWorkout`, the existing pattern                                                                                         |
| `apps/web/app/programs/actions.ts`, `.registry.ts`, `.contract.ts`, `.test.ts`                     | The action, `PROGRAM_ACTIONS.moveWorkout`, its boundary tests                                                               |
| `apps/web/app/p/[profileId]/row-actions.ts`, its page                                              | `dayActions.moveWorkout` wired (Move back on the day page)                                                                  |
| `packages/db/scripts/verify/program.ts`                                                            | The real-PG owed lines: the cap under two requests (`:160`), the ✓ racing a move home (`:161`), RG02's second half (`:156`) |
| `register.ts`, `cases/rg02.ts` … `rg47.ts`                                                         | Flip `moves`; ten cases (D5)                                                                                                |

Gate B for moves: (c) applied, parity, its replay case. Screenshots of the three sheets live.

### 2w7 · An edited set says so, and its replay is honest (P79, RG37)

`amend-row.ts` sets `entries.amended`; a replay of an amended row answers `applied: false`
(`day-shapes.ts:517-518`, `:609-611`); the three docblocks become true; flip `amended-replay` with
RG37. Mutations: `amended` not set; the replay answers `applied: true`.

### 2w8 · Extras are saved (L11)

`packages/db/src/writers/day/extras.ts` (new): add (one entry for today, `workout_id` NULL, values
with D6's origins), remove (the hide path) and restore; `DayPlan.extras`' producer in `day-plan.ts`;
the DAL and `row-actions.ts`; `dayActions` wired, so lane L's extras (#1023) go live. The per-type
table (owed `:176-178`); the export includes an extra (L11), proved by a test on the export path.
Inventory: extras (O4). After it merges, (j) can open.

### 2w9 · Each athlete trains on their own days (P1, Change days)

| File                                                                       | Change                                                                                                                                                                                                  |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/program/change-days.ts` (new)                     | Close and open dated rows with change-id stamps; P24's one `already_on_day` refuses the whole change; the replay bounds (`lane/contract-shapes/change-days-replay-bounds`)                              |
| `packages/db/src/writers/program/assign.ts`                                | Put on writes exactly the chosen weekdays                                                                                                                                                               |
| `apps/web/app/programs/actions.ts`, `.contract.ts`, `.test.ts`             | Delete the all-seven check and its test; `PROGRAM_ACTIONS.changeDays` wired, which shows Put on's day chooser; #1093's test now passes with both                                                        |
| Every P27 pointer                                                          | `owed.test.ts:80-82`, program-writers invariants 23 and 26, program-contract invariant 39, program-builder's Put on note, and the pointers #981 and earlier PRs added (found by grep, listed in the PR) |
| `packages/db/scripts/verify/program.ts`                                    | A Put on with chosen days writes exactly those weekday rows; a past day's list is unchanged after Change days                                                                                           |
| `register.ts`, `cases/rg01.ts`, `rg09.ts`, `rg19.ts`, `rg22.ts`, `rg46.ts` | Flip `dated-weekdays`                                                                                                                                                                                   |

Gate B for Change days: (h)–(i) applied (spec `:1444`). Folds in the Tech-Debt (Beta 1) rows
"owed.test.ts's P27 line lists only some of the all-seven check's pointers" and "No owed proof says a
Put on with chosen days writes exactly those weekday rows", and, where the same lines are open, "No
test pins that the program page passes PROGRAM_ACTIONS to the program screen unchanged".

### 2w10 · The starter can be copied (O2, K11)

The Daily Five as one `World`-shaped constant in `packages/shared/src/program/starters.ts` (read by
the read-only screen and by the writer), with O2's test that fails on a set with no fixed target;
`writers/program/copy-starter.ts` through `seedProgramFixtures`' `World` path, once per household by
`starter_slug` (`existed: true` on a second tap); the cap named in `copyStarterResultSchema`'s
docblock (owed `:130`); `writes.ts:86-88` made true. The DAL and the action, **not wired**: the
starter screen is still pending. The constant is model-drafted; the maintainer's confirmation is
its gate (K11), and it is never changed by a lens.

### 2w11 · "Try the starter" is live (slice 5 closes)

Gate B for the starter: (e) applied, parity, its replay case. Drops `// pending-screen:` from
`starter-screen.tsx`, mounts it, and wires `PROGRAM_ACTIONS.copyStarter` and `dayActions.copyStarter`.
Lane O's and lane L's e2e follow in their own files. Screenshots at three widths.

## Review: who reads each PR

From AGENTS.md → Review by risk, by the paths each PR touches. Engineering lenses are capped at three;
`privacy`, `security` and `db-safety` are never dropped, so where four apply, `architecture` is
dropped and named in that PR's description. Fable for the reserved lenses (write path, contract,
schema, privacy); Opus otherwise. The external read is one Codex pass on the diff.

| PR   | Lenses                                           | Dropped      | External read | UX                    |
| ---- | ------------------------------------------------ | ------------ | ------------- | --------------------- |
| 2w1  | correctness (Fable) · security · privacy (Fable) | architecture | yes           | —                     |
| 2w2  | db-safety (Fable) · privacy (Fable) · security   | correctness  | yes           | —                     |
| 2w3  | correctness · security · privacy (Fable)         | architecture | yes           | once, before building |
| 2w4  | correctness (Fable) · security · privacy (Fable) | architecture | yes           | —                     |
| 2w5  | correctness (Fable) · security · privacy (Fable) | architecture | yes           | —                     |
| 2w6  | correctness (Fable) · security · privacy (Fable) | architecture | yes           | once, before building |
| 2w7  | correctness (Fable) · architecture (Fable)       | —            | yes           | —                     |
| 2w8  | correctness (Fable) · security · privacy (Fable) | architecture | yes           | once, before building |
| 2w9  | correctness (Fable) · security · privacy (Fable) | architecture | yes           | once, before building |
| 2w10 | correctness (Fable) · security · privacy (Fable) | architecture | yes           | —                     |
| 2w11 | correctness · architecture                       | —            | yes           | once, before building |

The UX pass on an integration or wiring PR reads the live states the fake never produced (a real
refusal, a slow answer) on screens whose own PRs already had their panels. 2w2 is the one PR that
writes production: its Codex read is owed in round 1 (the Beta 1 lesson from #949). Each PR above the
plan threshold carries a short section here (this plan) rather than its own plan file; a PR whose
build departs from its section records the change in a dated line below its table and gets a
`doubt-check` before it is committed.

## Acceptance

- Each criterion is green on both case-table runners where it has a case, and in `db:verify` where
  it is real-only: O1 and K13's setup table (2w1, 2w3); K13's Clerk table, RG49, RG50 (2w2); P1
  (2w4, 2w9); P2, P3, P4 (2w5, 2w6); P79, RG37 (2w7); L11 and L3 for extras (2w8); O2 (2w10, 2w11).
- Each writer's `db:mutations` patches turn `db:verify` red, and every patch whose target file a new
  verify block reads is re-run (the #1083 lesson).
- No screen is reachable from the app before its PR in D1's last column; the pending-screen guard
  stays green throughout.
- After 2w9, `owed.test.ts` holds no P27 line and no pointer to the all-seven check remains (grep in
  the PR).

## Test plan

Unit tests beside each writer and action (the boundary tests: unauthenticated, wrong owner, bad
body, replay); the case table on both runners; `db:verify` on PGlite for the real-only lines;
`pnpm e2e:local` for 2w3, 2w6, 2w8, 2w9 and 2w11, which change covered flows; `pnpm verify` is CI's.

## Risks / rollback

- **A writer goes live with its fake wrong.** D4's seed-shape table, before each fake parity test.
- **Change days live before its key** would refuse every real change with a unique violation: D3
  ties 2w9 to (h)–(i) applied, as Gate B.
- **The admit correction reaches Clerk wrongly.** Fails closed on anything it cannot read; dry run
  sends nothing; the operator runs it, never a Claude session.
- **Rollback:** revert the PR. A writer PR's revert un-wires its action (the controls hide). 2w4 and
  2w9 write rows that a revert leaves in place: the old code reads them as it reads any live weekday
  row, so a revert of 2w9 shows every chosen-days athlete as due on their chosen days only until
  someone puts them on again. That is accepted, because the data stays true.

## Out of scope

The migrations (chunk 1's); lane screens (3a, 4a, 5a); G1b's writers (L9, P5–P7, K10); a join
admission (`INVITE-1`); what Clerk keeps after a revoke (the inventory's ⏳); the scheduled purge job
(PURGE-1, which leaves the purge to the operator under its option A).

## Needs a decision

1. **A mutation block for 2w.** The contract block `700`–`719` has two numbers left (`714`, `719`);
   2w needs roughly forty. Proposed: `900`–`949` for the contract owner, appended to `lanes.ts` in
   2w1. The board assigns blocks.
2. **The milestone chart's slice 3.** D3 splits `w2d` in two: "dated weekdays and moves" (2w4–2w6)
   after `s2i` and (c), and "Change days" (2w9) after (h)–(i); extras (2w8) then start after 2w6, not
   after all of `w2d`. Proposed: edit `beta-1.md`'s Gantt in 2w4's PR, once this plan is approved.
3. **The Daily Five's status.** The spec (K11 `:1803`, `:753`, `:2032`) says unconfirmed; the
   definition file and the milestone chart say confirmed on 2026-12-01. If confirmed, the spec's next
   Delta updates those lines and 2w10 is unblocked; if not, 2w10 waits.
4. **The admit correction's three prerequisites (D7)**: the port and the dependency, read-first
   outcomes, and invitation cleanup in `--purge`. The spec says the correction's plan is not approved
   without them.
5. **2w9 after 2w8.** The milestone draws extras after the days writers; this plan puts Change days
   after extras because of D3's key. Approve the order, or hold extras until 2w9.

## Review-response log (adversarial panel)

_Round 1 pending: db-safety (Fable), privacy (Fable), security (Opus), and one Codex read on the plan
text (the plan's implementation writes production through 2w2). Dropped under the three-lens cap:
architecture, then correctness; each PR's own panel above carries them._
