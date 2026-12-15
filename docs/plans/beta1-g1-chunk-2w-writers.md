# Beta 1 G1, chunk 2w: the contract owner's G1a writers, in thirteen PRs

> Backlog: [plan.md](../plan.md#beta1-g1) row `BETA1-G1`. Spec:
> [beta-1-g1-first-invited-family](../specs/beta-1-g1-first-invited-family.md), the chunk 2w row
> (`:2074`), criteria **P1–P4**, **L3**, **L11**, **O1**, **O2**, K6, K7, K9, K11–K14, § Delta 4 (the
> admit correction's prerequisites, `:497-505`), § Delta 6 decisions 3 and 4, § Delta 8, assumption
> A5. Milestone: [beta-1.md](../milestones/beta-1.md), slices 2–5, the Gantt's `w2h`, `seam`, `w2d`,
> `w2x`, `w2s` and `s2i` bars. Branch for this plan: `docs/beta1-g1-chunk-2w-plan`. Each PR below is
> its own PR, `feat/beta1-g1-2w<n>-<slug>` (`test/` for 2w0; 2w adds no migration). Builder: the
> contract owner. Mutation numbers: a new block (Needs a decision 1). Fixture ordinals below `19000`;
> test athletes `a1`–`a14`.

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
- _Roadmap alignment (2026-12-14): advances `BETA1-G1` (chunk 2w, slices 2–5). `setupHousehold` is
  the first write a login makes before it has a household, so it answers `ID-1`'s six keep-open items
  (`docs/plan.md:1524-1556`): (1) the membership keys on the Clerk user id, and no column ties a
  profile to a login; (2) setup's scope is built only inside `writers/setup/`, from the household its
  own transaction returned, and every later request still goes through `getHouseholdScope()`; (3)
  a replay looks for an admission whose household is **among** the caller's memberships, as spec
  § Delta 4 settles it, and no second membership is built; (4) setup makes no profile, so nothing
  pins an athlete; (5) no age logic; (6) the owner role comes from the shared role const. The
  reserved `joined` row stays unbuilt for `INVITE-1`. Checked against the private roadmap; nothing to
  add here. `docs/roadmap.md` moves nothing: `BETA1-G1` stays in flight. ADR 0010 (2026-12-14): every
  action here was placed by its § 1 in chunk 0b-i, and no request or response shape changes; each
  writer PR implements § 5's rows as written, so the second transport is unaffected._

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
| Logging locks               | A clear takes the profile `FOR SHARE` (`hide.ts:595-619`); a ✓, hide or amend takes no profile lock. The spec's lock domain (`:887-897`) needs one on every logging write                                                                               |
| Pure rules                  | `schedule-rules.ts` (`decideMove` `:236`, `decideChangeDays` `:397`, `canMoveBack` `:294`) and `dueness.ts` (`workoutDueOn` `:231`, `occurrencesOn` `:261`). Called by the fake only: no DB code builds `ScheduleFacts`                                 |
| Register                    | Pending: `moves`, `dated-weekdays`, `amended-replay`, `copied-fill` (2c), `setup` (`register.ts:26-41`). 2w's cases: RG01–03, 09, 10, 19, 22, 23, 26, 37, 38, 40, 43–48; RG49–50 at the correction layer. `cases/` holds none of them                   |
| Real-Postgres proofs        | None run. `db:verify` is PGlite, one connection (`verify.ts:7540`); `owed.test.ts:155-161` holds four concurrency lines for 2w. `apps/web/scripts/embedded-pg.ts` boots a throwaway cluster for `e2e:local`                                             |
| Setup                       | `apps/web/app/setup-actions.ts` does not exist; no guide owns it (program-writers invariant 1 says the 2w PR adds it). `setup-screen.tsx` and `starter-screen.tsx` carry `// pending-screen:`. 5a hands its DAL obligations to 2w1 (`5a :84-138`)       |
| Scopes                      | Two constructors: `householdScopeForRequest` (reserved to `lib/dal/household.ts`) and `makeHouseholdScope` (`scope.ts:120-135`). `ACTION_SCOPES` is `profile`, `household` (`mutating-actions.ts:79`)                                                   |
| The admit correction        | Not in `corrections/registry.ts`; no purge code. `packages/db` has no Clerk dependency; `@clerk/nextjs` 7.11.0 pins `@clerk/backend` 3.36.0 (`pnpm-lock.yaml`). The runner accepts `--apply` only (`correct.ts:18-23`)                                  |
| Owed lines (`owed.test.ts`) | P27 `:80-82`; P24 `:83-85`; the replay bounds `:86-91`; the resolver's fills `:92-103`; setup `:46-73`; P79 `:120-122`; copyStarter's cap `:130-132`; dueness agreement `:135-146`; real-PG concurrency `:155-161`; extras per type `:176-178`          |

**Docblocks and docs that claim more than the code does** (each fixed in the PR named):
`schema.ts`'s admissions docblock (the weekly purge: 2w2); `writes.ts:86-88` ("migration (e)'s CHECK
reads the list", present tense: 2w10); `writes.ts:96-101` (no cap named, owed `:130`: 2w10); the
amended docblocks `schema.ts:462-466`, `day-shapes.ts:517-518`, `:609-611` (P79: 2w7);
`notice.md:92-94` ("reads none of it except to know which account signed in": 2w1); the runbook's
three 🚧 steps owed to the admit correction (`runbooks.md:2403`, `:3769`, `:3883`, and § Purge
expired admissions `:3972`: 2w2). The spec's K11 (`:1803`) and freeze table (`:753`) still call The
Daily Five unconfirmed, while `docs/programs/daily-five-default.md:8` and the milestone chart record it
confirmed on 2026-12-01 (Needs a decision 3).

## Decisions

**D1. Thirteen PRs, in the milestone's slice order, one builder's queue.** The spec sizes 2w at 7–11;
round 1 of this plan's panel added two that each carry their own risk: a real-Postgres runner (2w0),
since every concurrency proof needs two connections, and the e2e admission seam (2w2b), which widens
the test-session bypass and is the milestone's own `seam` bar. Needs a decision 6. Four of the
thirteen are small (2w0, 2w3 and 2w11 are harness or integration PRs, 2w7 is one writer step).

| PR   | Slice | What it does                                                                | Waits for                                      | Goes live in it                            |
| ---- | ----- | --------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------ |
| 2w0  | —     | A real-Postgres runner for concurrency proofs, two connections              | nothing                                        | Nothing (a test harness and its CI step)   |
| 2w1  | 2     | `setupHousehold`: the writer, the DAL, the action module                    | 2w0; (d) applied (done)                        | Nothing: the screen is still pending       |
| 2w2  | 2     | The admit correction: admit, recover, fresh, remove and purge, with Clerk   | 2w0, 2w1 (the shared eligibility predicate)    | Nothing in the app                         |
| 2w2b | 2     | The e2e admission seam: a second committed principal with no membership     | 2w1                                            | Nothing (test-only)                        |
| 2w3  | 2     | Slice 2's integration: the setup screen goes live                           | 2w1, 2w2, 2w2b, 2c merged (Gate B), lane O's   | Setup and "not linked yet"                 |
| 2w4  | 3     | Dated weekdays; the ✓ checks weekdays; logging writes join the lock domain  | (b) applied (#1073)                            | Nothing visible (every row is all seven)   |
| 2w5  | 3     | The day and program reads fill the moves fields from `workout_moves`        | (c) applied                                    | Nothing visible (the table is empty)       |
| 2w6  | 3     | `moveWorkout`, wired on both pages; the ✓ becomes move-aware                | 2w4, 2w5                                       | Move day, the missed sheet, Move back      |
| 2w7  | 4\*   | Change records `amended`; an amended replay answers `applied: false` (P79)  | nothing                                        | Nothing visible                            |
| 2w8  | 4     | `addExtra`, `removeExtra`, `restoreExtra`, wired                            | nothing after (a)                              | Extras on the day page                     |
| 2w9  | 3     | `changeDays` and Put on with chosen days; the all-seven check deleted (P27) | (h)–(i) applied, so (e), (f) and (g) before it | The day chooser, the Change days sheet     |
| 2w10 | 5     | `copyStarter` and The Daily Five constant                                   | (e) applied; The Daily Five confirmed          | Nothing: the screen is still pending       |
| 2w11 | 5     | Slice 5's integration: the starter screen goes live                         | 2w10                                           | "Try the starter", "Make an editable copy" |

\* 2w7 belongs to no slice; it fills the queue's wait while (f) to (i) apply.

**D2. A writer PR wires its own action live** (the milestone's ownership table: "Live action
wiring … Contract owner, the writer's own PR"). A control in a shipped file shows only once its
optional member is wired, so 2w6, 2w8 and 2w9 make their screens live and carry that shape's Gate B.
Where a screen needs more than the member (the day card's move control and extras picker are props
of `day-screen.tsx:49-59`), the writer's PR passes those props too, and names them in its table. A
screen with a `// pending-screen:` marker (setup, starter) goes live in a separate integration PR
(2w3, 2w11), which drops the marker, so the writer can merge and be proved before any person can
reach it.

**D3. Change days goes last in slice 3, after extras, because its key does.** Change days writes a
closed and an open row for one weekday, which the old unique key `(assignment, weekday)` refuses.
The new key arrives in (h)–(i), which waits for (g), which waits for (f). (f) opens only on chunk 1's
positive cutover (c1 `:609-628`): (e) seen applied, and with it (c) and its gates (c1 `:180-182`);
the dated `putOn` (2w4) deployed to production; no NULL `effective_from` since that deploy; and the
Skew Protection age passed (M4). So 2w9 cannot run before (h)–(i) is applied, and the queue fills that
wait with 2w5–2w8. The milestone draws one `w2d` bar before `w2x`; Needs a decision 2 proposes the
chart's change. Nothing targets the old key: `assign.ts` has no `ON CONFLICT`, and 2w4's PR proves it
with c1's grep (`:672-674`) over `packages/db/src` and `apps/web`, so (i) can drop the key.

**D4. The real writers decide through the pure rules the fake already uses.** `moveWorkout` and
`changeDays` call `decideMove` and `decideChangeDays` (`schedule-rules.ts`) over `ScheduleFacts`
built from the database by one new query, `queries/program/schedule-facts.ts`, under the writer's
locks. The day and program reads call `workoutDueOn`, `occurrencesOn` and `canMoveBack`
(`dueness.ts`) over the same facts, and so does the ✓ once moves exist (2w6). One rule, imported
(owed `:135-146`), so the fake and the real runner cannot disagree on a refusal or its order. Per the
Beta 1 lesson from #946, each PR first lists the real writer's answer for **every** seed shape the
fake can meet and tests the fake against that table.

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
without them). Proposed answers, each under Needs a decision 4.

- **Where the Clerk call lives:** behind a port, `packages/db/scripts/corrections/clerk-invitations.ts`,
  with five calls: find users by email (`users.getUserList({ emailAddress: [e] })`), list
  invitations (`invitations.getInvitationList({ query: e })`), create
  (`invitations.createInvitation({ emailAddress: e, notify: true, ignoreExisting: false,
expiresInDays, publicMetadata: { [ADMIT_STAMP_KEY]: ADMIT_STAMP } })`), revoke and **delete**
  (`invitations.deleteInvitation(id)`: "permanently deletes … and the copies of the invitation email",
  any status, `InvitationApi.d.ts:101-109`). Every list call pages to the end with `limit`/`offset`;
  a listing that cannot finish fails closed. A match is exact, on the trimmed, lower-cased address
  (the helper setup uses, 5a item 1). The real port uses `createClerkClient({ secretKey })` from
  `@clerk/backend`, a `packages/db` **devDependency** (the corrections are scripts) at the exact
  version `@clerk/nextjs` resolves (3.36.0); a test pins the two versions equal, and the import-pins
  guard keeps `@clerk/backend` out of `packages/db/src`. Tests inject a fake port; RG49 and RG50 run
  against it.
- **Inputs and the key.** The address comes from `ADMIT_EMAIL` in the operator's environment (spec
  `:1805`; the runbook's "address taken from the environment"), the key from `CLERK_SECRET_KEY`;
  neither is ever an argument or printed. **The key must match the target:** an `sk_live_` key runs
  only against production's pinned host (`erasure-gates.ts`, `productionHostDigest` against
  `PRODUCTION_DB_HOST_SHA256`), and an `sk_test_` key never does; anything else refuses before any
  call. The runner gains named modes (`correct.ts:18-23` accepts only `--apply`): a correction
  declares its flags and the runner refuses any other.
- **Provenance.** Every invitation the correction creates carries one fixed, non-personal stamp in
  `publicMetadata` (`ADMIT_STAMP_KEY`, `ADMIT_STAMP`, constants in the correction). Every delete,
  revoke and stranded count reads stamped invitations only, so an invitation made in Clerk's
  dashboard or by a Waitlist approval (spec `:443`) is never touched. The stamp is copied to the
  user's public metadata on acceptance; it is a constant, so it says nothing about the person.
- **The SDK behind K13's five rows (A5): read first, then act.** The outcome is decided from reads,
  not from error codes, in this order:
  1. **A standing admission** (through D8's module): a live, unexpired create admission → returned
     unchanged (RG50(b)); a join admission → refused, never touched; an expired unused one → refused
     unless `--fresh`, which replaces it in one transaction (RG50(e)). This runs before any Clerk call.
  2. **An account:** a user whose **verified primary** address matches exactly → "already exists",
     nothing written. `--recover` writes the admission and sends nothing, and only for that exact
     verified-primary match; a secondary, unverified or second match refuses (A3, RG50(d)).
  3. **The invitations for that address:** one stamped invitation with `status === 'pending'` and
     `revoked !== true` → "matching pending, confirmed usable": write the admission, send nothing
     (RG50(a)). Any `revoked` or `expired` one, or a pending one the correction did not stamp, →
     nothing written (RG50(c)); the operator removes it with `--remove` and re-runs. Two matches, an
     unknown status or a missing field → fail closed.
  4. **Otherwise create** with `expiresInDays` equal to the admission's own expiry, so Clerk's
     invitation never outlives the admission, then write the admission → "created". A create error
     (a race between the read and the create included) fails closed; a re-run reads the result.
     Any throw, timeout or permission failure → fail closed (RG49): nothing written; the output names
     K13's row and the HTTP status and Clerk's error `code` only. Pending alone is never taken as usable
     (A5): only the conjunction above, and anything it cannot confirm fails closed.
- **Two runs at once** (RG50(f)): each mode holds one session advisory lock (a fixed key) for its
  whole run, Clerk calls included, so admit, remove and purge never interleave. The partial unique
  key `uq_admissions_live_create_email` is the backstop: its `23505` is answered as row (b) after a
  re-read, never thrown.
- **Retention, removal and the purge.** The invitation is created first and the admission written
  second (rule-7 departure: the invitation is outside the transaction, named in
  `corrections/README.md`); a crash between them leaves a stamped pending invitation that the next
  admit reads as "matching pending" and completes.
  - `--remove` (one address, from `ADMIT_EMAIL`): deletes its unused admission and every stamped
    invitation for it, any status. It is the undo of an admit and the runbook's "remove the unused
    admission" (`runbooks.md:2403`, `:3883`).
  - `--purge` (K13's weekly run, the operator's, as PURGE-1 option A leaves it) uses the purge
    predicate exported once from `packages/db/src/queries/setup/purge.ts`, with PURGE-1's
    `countDue` and `countOverdue` (no Clerk import, numbers only; `purge-1-scheduled-purge.md:384-398`).
    For each due unused admission it **deletes** every stamped invitation for that address, then the
    admission; a Clerk failure stops the run with the admission left, so the address is still there
    to retry. An unused **join** admission is in the predicate: it expires the same way, and RG48
    keeps it from being used (recorded for `INVITE-1`).
  - **Stranded** stamped invitations (no unused admission for their address) are a **count** that
    `--purge --apply` prints after its deletes, from reads only; acting on one is `--remove` for that
    address, never a sweep, because an admit between its two steps looks the same.
  - PURGE-1's optional ask (remove the Waitlist entry at `--apply`) is declined for 2w: production's
    Waitlist entries are read in the dashboard, and the runbook's step stays by hand.
- **The consent-form step needs the due addresses** (`runbooks.md:3979-3990`). The purge's dry run
  prints them only with `--show-due-addresses`, as one marked block on stdout, never stderr, a log or
  a file; the runbook says to clear the terminal after step 1. A test pins that no other mode or path
  prints an address.
- **Nothing reaches the output raw** (`correct.ts:98-108` prints message, cause and stack). Every
  port call and every database statement in the correction runs inside one wrapper that rethrows
  through `redact.ts` (`redactedFailure`, `CorrectionRefusal`), whose output carries counts,
  positions, a SQLSTATE and a constraint name only. A test runs each failure path with a canary
  address and a Clerk-shaped id in the error's message and cause, and asserts neither stream contains
  either; a mutation drops the wrapper.
- **A dry run calls nothing at Clerk, in every mode** (spec `:461`, `:1181`): the dry-run path is
  built without a port, and a test passes a port that throws on any call.

**D8. One shared eligibility predicate for setup.** `packages/db/src/queries/setup/admission.ts`
(new) answers "this verified primary email holds an unused, unexpired create admission" (O1, 5a item
3). The screen resolver (2w3, through the DAL) and `setupHousehold` (2w1, under its lock) both call
it, and the import is pinned; a join admission is never eligible (RG48). The admit correction (2w2)
checks a standing live create admission through the same module.

**D9. Every id a writer receives is checked in its household.** Per id, per PR: the ownership
predicate, a `db:verify` line (a foreign id → the refusal, zero rows) and a mutation dropping the
conjunct. `itemPublicId` (extras, `writes.ts:42`) → `movementIsAvailableTo(scope)`
(`ownership.ts:283`); `programPublicId` (`writes.ts:219`) → `programBlockInHousehold` and a live
assignment for that athlete; a move's and a Change's ids → the athlete's assignment in the scope.
A global unique key a scoped replay can still meet (`uq_admissions_used_client_id`, (c)'s change id,
(e)'s starter key) maps its `23505`, by constraint name, to the replay's answer or `not_found`, never a
throw.

## The PRs

Every PR also carries: its changelog fragment; `docs/status.md` where it moves the pointer; the
guide that owns each touched file (`pnpm guides:check`); its rows in
`docs/privacy/data-inventory.md` and `docs/privacy/notice.md` where it starts storing, reading or
sending something (O4; named per PR below); the owed lines it closes turned from `it.todo` into
tests; and `db:mutations` patches from the block in Needs a decision 1, each turning `db:verify` red.

### 2w0 · Concurrency proofs run on a real Postgres

`packages/db/scripts/concurrency/` (new): a runner that migrates and seeds a throwaway Postgres
(`apps/web/scripts/embedded-pg.ts` locally, the e2e job's Postgres service in CI), opens two
connections, and runs cases that interleave two transactions at a named point (a barrier between
statements, not a sleep). One proof of the harness itself: two `FOR UPDATE`s on one row, the second
waits, shown by `pg_locks`. `pnpm --filter @mat-plan/db db:concurrency`; a CI step in the e2e job,
before Playwright. Later PRs add their cases here: RG02's second half and the ✓ against a move home
(2w6), P3's cap (2w6), setup's race (2w1), RG50(f) (2w2). Lenses: correctness, security (a workflow
change).

### 2w1 · Setting up a household writes it (O1, K13's setup table)

Cites 5a's list (`beta1-g1-5a-onboarding-and-ops.md:84-138`) as its own; each item is a row below.

| File                                                                         | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/queries/setup/admission.ts` (new)                           | D8's predicate, point form, read through `quiet-db-errors` at the DAL                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `packages/db/src/writers/setup/setup-household.ts` (new), `writers/index.ts` | 5a item 2's order. The replay by `used_client_id` among the caller's memberships, then any membership, **with no Clerk call**; then one transaction: re-check membership, the conditional `UPDATE … RETURNING`, the household, the owner membership, the admission completed. **If the update returns no row, the replay and membership checks run again** before answering `not_linked`, so the loser of a race answers the winner's result or `existed: true` (spec `:1140-1145`). `23505` on `uq_household_members_clerk_user` or `uq_admissions_used_client_id` is mapped to K13's rows, never thrown |
| `packages/db/src/writers/setup/scope.ts` (new)                               | `setupScope(id)`: one named constructor private to `writers/setup/`, through `makeHouseholdScope`, called only with the id the same transaction's `RETURNING` gave; `scope.test.ts` pins the caller list                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/web/lib/dal/setup/setup.ts` (new)                                      | `getCurrentUser()`, then the Clerk read outside any transaction, projected inside one function to `{ verifiedPrimaryEmail }` (5a items 1, 6); `Sentry.setUser` never called; Clerk failing answers `retry` with a fixed tag (item 5); the resolver `cache()`d (item 4). DTO only                                                                                                                                                                                                                                                                                                                          |
| `apps/web/lib/sentry-scrub.ts`, its test                                     | Two masks: a Clerk user id and an email-shaped string (5a item 6)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/app/setup-actions.ts`, `.registry.ts`, `.test.ts` (new)            | FAM-1's pattern: Sentry wrap, zod, rate limit, `publicSetupRefusal`, `revalidatePath`. A test fails if any file under `apps/web/app` other than its own imports it before 2w3                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/test/mutating-actions.ts`, `action-matrix.ts`                      | A third scope, `principal` (the caller's login, no household yet), with its rows: another email's admission, an unverified primary with a verified secondary, a join admission, another household's `clientId` → `not_found`, a member → `existed: true` with zero writes                                                                                                                                                                                                                                                                                                                                 |
| `packages/db/scripts/concurrency/setup.ts` (new)                             | 2w0's runner: the race (`:58`), the double submit (`:64`), both orders                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `packages/db/scripts/verify/setup.ts` (new), its runner hook                 | Another household's `clientId` (`:49`); after setup the admission has `household_id` set and `email` NULL                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/test/case-table/register.ts`, `cases/rg10.ts`, `cases/rg48.ts`     | Flip `setup`; the two cases' steps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `apps/web/app/design/program/fakes.ts`                                       | Only if the seed-shape table (D4) finds a fake answer the real writer does not give                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `packages/shared/src/program/owed.test.ts`                                   | Setup's ten lines (`:46-73`) and 5a item 7's tests become tests or point at them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `docs/features/program-writers.md`                                           | `owns:` gains `writers/setup/`, `queries/setup/`, `verify/setup.ts`, `concurrency/setup.ts`, `app/setup-actions*`, `lib/dal/setup/` (invariant 1)                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `docs/privacy/data-inventory.md`, `notice.md`, `docs/tech-debt.md`           | Inventory `:686` and trigger 3 (`:632`): the household name and the used admission; §7's Clerk row and `notice.md:92-94`: the app now reads the verified primary address; the resolver's per-user cost as a tech-debt row (5a item 4)                                                                                                                                                                                                                                                                                                                                                                     |

Mutations: the replay check dropped; the re-check after an empty update dropped; the predicate's
expiry dropped; a join admission accepted; the admission left unused after the household is made;
the scope constructor called with an id not from `RETURNING`; a scrubber mask removed.

### 2w2 · The admit correction: one command admits a family (K13, RG49, RG50)

| File                                                            | Change                                                                                                                                                                                                       |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/db/scripts/corrections/admit.ts` (new), `registry.ts` | Modes: dry run (default), `--apply`, `--recover`, `--fresh`, `--remove`, `--purge`, `--show-due-addresses` (purge dry run only). D7's order, outcomes, lock and redaction                                    |
| `packages/db/scripts/corrections/clerk-invitations.ts` (new)    | D7's port and its real implementation; paging; the key-target pairing                                                                                                                                        |
| `packages/db/scripts/correct.ts`                                | A correction declares its flags; the runner refuses an undeclared one                                                                                                                                        |
| `packages/db/src/queries/setup/purge.ts` (new)                  | The purge predicate, `countDue`, `countOverdue` (PURGE-1's ask 1), no Clerk import                                                                                                                           |
| `packages/db/package.json`, `pnpm-lock.yaml`                    | `@clerk/backend` 3.36.0 as a devDependency; a version-equality test with `@clerk/nextjs`'s resolution; the import pin                                                                                        |
| `packages/db/scripts/corrections/admit.test.ts` (new)           | One test per K13 row and RG49/RG50 vector, the repeat admit, the crash-between case, the dry run's throwing port, remove, purge, the key-target refusal, a canary per failure path                           |
| `packages/db/scripts/concurrency/admit.ts` (new)                | RG50(f) on 2w0's runner                                                                                                                                                                                      |
| `packages/db/scripts/verify/admissions.ts`                      | The purge predicate on PGlite: due, not yet due, used, join (K13's purge proof)                                                                                                                              |
| `schema.ts` (admissions docblock)                               | The purge is this correction's `--purge`, run weekly by the operator                                                                                                                                         |
| `docs/runbooks.md`, `corrections/README.md`                     | "Admit a family", "Remove an unused admission" and the weekly purge, each with prerequisites stated (the #1022 lesson); the three 🚧 steps filled (`:2403`, `:3769`, `:3883`, `:3972`); the rule-7 departure |
| `docs/privacy/data-inventory.md`, `notice.md`                   | §7 (`:1218`): the correction sends the address to Clerk, and a purge or removal deletes the invitation and its email copies; §4, §8 (`:1354`), §2 (`:790`); `notice.md:115`, `:252`                          |
| `.github/SECURITY.md`                                           | The correction's use of the Clerk secret, operator-only, paired to its target                                                                                                                                |

Mutations: the admission written before the invitation; a revoked invitation treated as usable; the
dry run calling the port; the stamp filter dropped from the purge; revoke in place of delete; the
redaction wrapper removed; the key-target check skipped; `--recover` accepting a secondary address.

### 2w2b · The e2e admission seam (lane O's O-7; the milestone's `seam`)

5a's arrangement (`5a :429-440`), as its own PR with the security lens: a third Playwright server
armed with a **second committed principal** that has no membership, accepted by `env.ts` as a closed
set and still behind `sessionBypassAllowed()`; its verified email a committed reserved-domain
constant (`…@example.invalid`), returned only from `lib/dal/session.ts`'s projection in place of the
Clerk read; `bypass-is-contained.test.ts` extended to pin both as named effects; never a header,
cookie or query parameter that selects the principal or the email; the admission seeded through the
correction's test seam, test-only, with a reset behind `assertLocalDbUrl`. `SECURITY.md` (`:177-188`)
gains the second principal. Lenses: security, correctness, privacy.

### 2w3 · Signing in with an invite creates a household (slice 2 closes)

Gate B for setup (spec `:1438-1445`): (d) applied, the thin slice green (2c merged), parity, RG10.
Drops `// pending-screen:` from `components/onboarding/setup-screen.tsx`; the landing a signed-in
adult reaches calls the DAL's screen resolver (D8) and mounts setup or "not linked yet"; wires the
real `SetupActions`. Lane O's e2e over the live screens follows in its own file (the milestone's
`s2e`), on 2w2b's principal. `notice.md:26` ("named Home for now") is checked against the live
screen. Screenshots at three widths.

### 2w4 · Each athlete's weekdays are dated, and logging joins the lock domain (P1's read half)

| File                                                                  | Change                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/program/assign.ts`                           | Put on writes `effective_from` (the start day), still all seven (the check stays, `lane/contract-shapes/change-days-order`)                                                                                                                                                                                                                                                   |
| `packages/db/src/queries/program-assignments.ts`, `queries/program/*` | `assignmentDueOn` and the day's read take the rows effective on the day: `coalesce(w.effective_from, a.active_from) <= day AND (w.effective_to IS NULL OR w.effective_to >= day)` (c1 `:406-409`); `ProgramView.athletes[].days` gets its producer                                                                                                                            |
| `packages/db/src/writers/day/log-row.ts`, `hide.ts`, `amend-row.ts`   | The ✓ refuses `not_scheduled` when the day is not among the athlete's weekdays effective that day, at the step K12 names. ✓, un-tick, re-tick and Change take the profile `FOR SHARE` first, profile before entries (spec `:887-897`)                                                                                                                                         |
| `packages/db/scripts/verify/program.ts`, `day.ts`, `day-plan.ts`      | On seeded subsets: the read and the ✓ follow the dated rows; the NULL-start fallback and both inclusive bounds; a past day's list is unchanged after a later dated row (P1's last line); the lock's mode and order pinned from source; the fixtures that insert undated rows (`verify/schema.ts:2312`, `verify/day-plan.ts:413-414`) dated, one kept undated for the fallback |
| `apps/web/lib/dal/program/*`, `day-page.reads.test.ts`                | The new field passed through; the resolver's round count re-pinned if it changes                                                                                                                                                                                                                                                                                              |
| `docs/milestones/beta-1.md`                                           | The Gantt's slice 3 split, if Needs a decision 2 is approved                                                                                                                                                                                                                                                                                                                  |
| `docs/privacy/data-inventory.md`                                      | The weekday rows are now dated (O4; `schema.ts` says it owes a privacy re-read). Not yet a child's own schedule: every row is all seven until 2w9                                                                                                                                                                                                                             |

Mutations: the read ignores `effective_to`; the read drops the `coalesce` fallback; the ✓ skips the
weekday check; Put on writes no `effective_from`; a logging write skips the profile lock. c1's grep
(D3) proves no writer targets the old key.

**Rollback, by phase** (c1 `:394-401`):

| Phase                                   | What is allowed                                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 2w4 merged, not yet deployed            | Revert the PR                                                                                   |
| The dated `putOn` deployed, (f) not yet | Fix forward only, keeping the dated periods it wrote; a revert would re-open NULL writes for M4 |
| (f) applied                             | Fix forward only: a reverted `putOn` would be refused with `23514`                              |

### 2w5 · The reads fill a move's fields (P4's read half)

`day-plan.ts` and the program view fill `moved`, `movedAway`, `canMoveBack` and `occurrences` from
`workout_moves` through D4's facts (owed `:92-103`); the read never returns `movedBy` (chunk 0a's
proof). The table is empty until 2w6, so nothing changes on screen; `db:verify` proves the fills on
seeded moves. Mutations: a superseded move still read; `canMoveBack` true past the window; a read
returns `movedBy`.

### 2w6 · Move day works (P2, P3, P4)

| File                                                                                               | Change                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/program/move-workout.ts` (new), `queries/program/schedule-facts.ts` (new) | The eight steps (ownership, replay, horizon, then `decideMove`'s refusals in order), the cap under the lock, the move home clearing `reason` and `moved_by` (spec `:815-818`); the 48-hour purge (below) |
| `packages/db/src/writers/day/log-row.ts`                                                           | The ✓'s schedule check becomes `workoutDueOn` over the facts, under the profile lock (2w4), so a moved destination is due and a vacated source is not (P4, spec `:1333-1335`)                            |
| `apps/web/lib/dal/program/writes.ts`                                                               | `moveWorkout`, the existing pattern; D9's checks                                                                                                                                                         |
| `apps/web/app/programs/actions.ts`, `.registry.ts`, `.contract.ts`, `.test.ts`                     | The action, `PROGRAM_ACTIONS.moveWorkout`, its boundary tests                                                                                                                                            |
| `apps/web/app/p/[profileId]/row-actions.ts`, its page, `day-screen.tsx`'s props                    | `dayActions.moveWorkout` wired and the day card's move control passed (D2)                                                                                                                               |
| `packages/db/scripts/concurrency/moves.ts` (new)                                                   | 2w0's runner: the cap under two requests (`:160`), the ✓ racing a move home in both orders (`:161`), RG02's second half (`:156`)                                                                         |
| `packages/db/scripts/verify/program.ts`                                                            | The 48-hour purge; a move home leaves no `moved_by`; D9's foreign-id lines                                                                                                                               |
| `register.ts`, `cases/rg02.ts` … `rg47.ts`                                                         | Flip `moves`; ten cases (D5)                                                                                                                                                                             |
| `docs/privacy/data-inventory.md`, `notice.md`                                                      | The first writer of a move's reason and `moved_by`; `notice.md:187` made true (spec `:2007`); §6, whether the export carries moves                                                                       |

**The purge** (spec `:973-975`): the move writer, inside its transaction and after its own write,
hard-deletes that athlete's cleared moves older than 48 hours. Gate B for moves: (c) applied, parity,
its replay case. Mutations: the purge skipped; a move home leaves `moved_by`; the ✓ keeps the block
slot check. Screenshots of the three sheets live.

### 2w7 · An edited set says so, and its replay is honest (P79, RG37)

`amend-row.ts` sets `entries.amended`; a replay of an amended row answers `applied: false`
(`day-shapes.ts:517-518`, `:609-611`); the three docblocks become true; flip `amended-replay` with
RG37. Inventory: the first writer of `entries.amended` (`data-inventory.md:626-628`). Mutations:
`amended` not set; the replay answers `applied: true`.

### 2w8 · Extras are saved (L11)

`packages/db/src/writers/day/extras.ts` (new): add (one entry for today, `workout_id` NULL, values
with D6's origins), remove (the hide path) and restore; `DayPlan.extras`' producer in `day-plan.ts`;
the DAL and `row-actions.ts`; `dayActions` wired and the extras picker's props passed (D2), so lane
L's extras (#1023) go live. D9's check on `itemPublicId`. The per-type table (owed `:176-178`); the
export includes an extra (L11), proved by a test on the export path. Inventory: extras (O4). After it
merges, (j) can open.

### 2w9 · Each athlete trains on their own days (P1, Change days)

| File                                                                       | Change                                                                                                                                                                                                                     |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/program/change-days.ts` (new)                     | Close and open dated rows with change-id stamps; P24's one `already_on_day` refuses the whole change; the replay bounds (`lane/contract-shapes/change-days-replay-bounds`); the 48-hour purge of soft-deleted weekday rows |
| `packages/db/src/writers/program/assign.ts`                                | Put on writes exactly the chosen weekdays                                                                                                                                                                                  |
| `apps/web/app/programs/actions.ts`, `.contract.ts`, `.test.ts`             | Delete the all-seven check and its test; `PROGRAM_ACTIONS.changeDays` wired, which shows Put on's day chooser; #1093's test now passes with both; D9's checks                                                              |
| Every P27 pointer                                                          | `owed.test.ts:80-82`, program-writers invariants 23 and 26, program-contract invariant 39, program-builder's Put on note, and the pointers #981 and earlier PRs added (found by grep, listed in the PR)                    |
| `packages/db/scripts/verify/program.ts`                                    | A Put on with chosen days writes exactly those weekday rows; a past day's list is unchanged after Change days; the purge                                                                                                   |
| `register.ts`, `cases/rg01.ts`, `rg09.ts`, `rg19.ts`, `rg22.ts`, `rg46.ts` | Flip `dated-weekdays`                                                                                                                                                                                                      |
| `docs/privacy/data-inventory.md`                                           | The weekday rows become a child's own schedule (`:701`)                                                                                                                                                                    |

Gate B for Change days: (h)–(i) applied (spec `:1444`). Mutations: the purge skipped. Folds in the
Tech-Debt (Beta 1) rows "owed.test.ts's P27 line lists only some of the all-seven check's pointers"
and "No owed proof says a Put on with chosen days writes exactly those weekday rows", and, where the
same lines are open, "No test pins that the program page passes PROGRAM_ACTIONS to the program screen
unchanged".

### 2w10 · The starter can be copied (O2, K11)

The Daily Five as one `World`-shaped constant in `packages/shared/src/program/starters.ts` (read by
the read-only screen and by the writer), with O2's test that fails on a set with no fixed target;
`writers/program/copy-starter.ts` through a world writer extracted from `seedProgramFixtures`
(`seed-fixtures.ts:139-170` hardcodes the fixture worlds and athletes, so the extraction is this PR's),
once per household by `starter_slug` (`existed: true` on a second tap, and on two taps with different
`clientId`s meeting (e)'s key, D9); the cap named in `copyStarterResultSchema`'s docblock (owed
`:130`); `writes.ts:86-88` made true. The DAL and the action, **not wired**: the starter screen is
still pending. The constant is model-drafted; the maintainer's confirmation is its gate (K11), and it
is never changed by a lens.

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
| 2w0  | correctness · security                           | —            | no            | —                     |
| 2w1  | correctness (Fable) · security · privacy (Fable) | architecture | yes           | —                     |
| 2w2  | db-safety (Fable) · privacy (Fable) · security   | correctness  | yes           | —                     |
| 2w2b | security · correctness · privacy (Fable)         | —            | yes           | —                     |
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

- Each criterion is green on both case-table runners where it has a case, in `db:verify` where it is
  real-only, and on 2w0's runner where it is a race: O1 and K13's setup table (2w1, 2w3); K13's Clerk
  table, RG49, RG50 (2w2); P1 (2w4, 2w9); P2, P3, P4 (2w5, 2w6); P79, RG37 (2w7); L11 and L3 for
  extras (2w8); O2 (2w10, 2w11).
- `owed.test.ts:155-161`'s four concurrency lines are tests on 2w0's runner by the end of 2w6.
- Each writer's `db:mutations` patches turn `db:verify` red, and every patch whose target file a new
  verify block reads is re-run (the #1083 lesson).
- No screen is reachable from the app before its PR in D1's last column; the pending-screen guard
  stays green throughout.
- No mode of the admit correction prints an address, a Clerk id or Clerk's text, except the purge's
  `--show-due-addresses` block; a canary test per failure path proves it.
- After 2w9, `owed.test.ts` holds no P27 line and no pointer to the all-seven check remains (grep in
  the PR).

## Test plan

Unit tests beside each writer and action (the boundary tests: unauthenticated, wrong owner, bad
body, replay); the case table on both runners; `db:verify` on PGlite for the real-only lines; 2w0's
runner for the races; `pnpm e2e:local` for 2w2b, 2w3, 2w6, 2w8, 2w9 and 2w11, which change covered
flows; `pnpm verify` is CI's.

## Risks / rollback

- **A writer goes live with its fake wrong.** D4's seed-shape table, before each fake parity test.
- **Change days live before its key** would refuse, with a unique violation, any change that adds a
  weekday back (a closed and an open row for one weekday): D3 ties 2w9 to (h)–(i) applied, as Gate B.
- **The admit correction reaches Clerk wrongly.** Reads first and fails closed on anything it cannot
  read; acts only on stamped invitations; the key must match the target; the dry run writes nothing
  at Clerk; the operator runs it, never a Claude session.
- **Rollback:** revert the PR for every PR but 2w4 (its phase table) and 2w9. A writer PR's revert
  un-wires its action (the controls hide). 2w9 writes chosen-days rows: after (i) the old key cannot
  return, so 2w9 is fix-forward once a weekday has two periods (c1 `:399-400`). The admit
  correction's admit is undone by its own `--remove`.
- **Outside this plan:** `restore/plan.ts:36` copies weekday rows from a restore branch; one cut before
  (b) would fail `23514` after (f). Owed to chunk 1's M4 grep, as a cross-lane note.

## Out of scope

The migrations (chunk 1's); lane screens (3a, 4a, 5a); G1b's writers (L9, P5–P7, K10); a join
admission (`INVITE-1`); the scheduled purge job (PURGE-1, which leaves the purge to the operator under
its option A and imports 2w2's count module).

## Needs a decision

1. **A mutation block for 2w.** The contract block `700`–`719` has two numbers left (`714`, `719`);
   2w needs roughly sixty. Proposed: `900`–`969` for the contract owner, appended to `lanes.ts` in
   2w0. The board assigns blocks.
2. **The milestone chart's slice 3.** D3 splits `w2d` in two: "dated weekdays and moves" (2w4–2w6)
   after `s2i` and (c), and "Change days" (2w9) after (h)–(i); extras (2w8) then start after 2w6, not
   after all of `w2d`. Proposed: edit `beta-1.md`'s Gantt in 2w4's PR, once this plan is approved.
3. **The Daily Five's status.** The spec (K11 `:1803`, `:753`, `:2032`) says unconfirmed; the
   definition file and the milestone chart say confirmed on 2026-12-01. If confirmed, the spec's next
   Delta updates those lines and 2w10 is unblocked; if not, 2w10 waits.
4. **The admit correction's three prerequisites (D7)**: the port, the devDependency and the
   key-target pairing; read-first outcomes; delete (not revoke) on purge and removal, on stamped
   invitations only; and the purge's `--show-due-addresses` block, the one place an address is
   printed. The spec says the correction's plan is not approved without them.
5. **2w9 after 2w8.** The milestone draws extras after the days writers; this plan puts Change days
   after extras because of D3's key. Approve the order, or hold extras until 2w9.
6. **Thirteen PRs, over the spec's 7–11.** 2w0 (the real-Postgres runner) and 2w2b (the e2e seam,
   the milestone's `seam` bar) are new. Approve, or fold 2w0 into 2w1 (a larger first PR).

## Review-response log (adversarial panel)

**Round 1** (2026-12-14, head `a8732f84`): db-safety (Fable), privacy (Fable), security (Opus), and
one Codex read on the plan text (the plan's implementation writes production through 2w2). Dropped
under the three-lens cap: architecture, then correctness; each PR's own panel above carries them.
Codex P0 0 · P1 9 · P2 3; privacy P0 1 · P1 6 · P2 3; security P0 0 · P1 7 · P2 3; db-safety P0 0 ·
P1 7 · P2 6. Merged into 21 distinct P0/P1 issues, each with a verdict before any fix (PR comments
`issuecomment-7720604440`, `-7721013583`). All 21 hold.

| #   | Finding (raised by)                                                                                    | Verdict | Where the plan answers it                                |
| --- | ------------------------------------------------------------------------------------------------------ | ------- | -------------------------------------------------------- |
| A   | Purge must delete Clerk invitations, any status, not revoke (privacy P0-1, Codex)                      | P0      | D7 port, `--remove`, `--purge`; 2w2 inventory and notice |
| B   | Act only on stamped invitations; stranded is a report; page every listing (Codex, security, db-safety) | P1      | D7 Provenance, Retention; port paging                    |
| C   | Every failure path redacted; canary tests (Codex, privacy, security)                                   | P1      | D7 "Nothing reaches the output raw"; Acceptance          |
| D   | Revoked/expired writes nothing (RG50(c)); the fresh-admission flag (RG50(e)) (Codex)                   | P1      | D7 steps 1 and 3; `--fresh`                              |
| E   | `--recover` only on an exact verified-primary match (Codex, privacy)                                   | P1      | D7 step 2                                                |
| F   | `pending` alone is not usable (Codex)                                                                  | P1      | D7 step 3's conjunction, step 4's `expiresInDays`        |
| G   | A remove / undo mode (privacy, db-safety)                                                              | P1      | `--remove`; runbook 🚧 steps filled                      |
| H   | Clerk key paired to the database target (security)                                                     | P1      | D7 Inputs and the key                                    |
| I   | The consent-form step needs the due addresses (privacy)                                                | P1      | `--show-due-addresses`; Needs a decision 4               |
| J   | PURGE-1's count module; join admissions; the waitlist ask (privacy)                                    | P1      | `queries/setup/purge.ts`; D7's purge bullets             |
| K   | Setup's race; `23505`s answered (Codex, db-safety, security)                                           | P1      | 2w1's re-check after an empty update; D9                 |
| L   | 5a's DAL list, the setup scope constructor, a `principal` matrix scope (security)                      | P1      | 2w1's table, row by row                                  |
| M   | The e2e seam as its own PR (security)                                                                  | P1      | 2w2b                                                     |
| N   | A two-connection real-Postgres runner (Codex, db-safety)                                               | P1      | 2w0                                                      |
| O   | The ✓ move-aware before moves go live (Codex)                                                          | P1      | 2w6's `log-row.ts` row                                   |
| P   | Logging writes take the profile `FOR SHARE` (db-safety)                                                | P1      | 2w4's `log-row.ts`, `hide.ts`, `amend-row.ts` row        |
| Q   | 2w4's NULL-start fallback, undated fixtures, (f)'s release evidence (Codex, db-safety)                 | P1      | 2w4's query and verify rows; D3                          |
| R   | "Revert the PR" is false for 2w4 after deploy (db-safety)                                              | P1      | 2w4's phase table; Risks                                 |
| S   | An ownership predicate per client-sent id (security)                                                   | P1      | D9                                                       |
| T   | Inventory and notice rows per PR; 2w9 makes it a child's own schedule (privacy)                        | P1      | Each PR's inventory row; 2w4 vs 2w9                      |
| U   | The 48-hour hard-delete (privacy, db-safety)                                                           | P1      | 2w6's purge, 2w9's purge, their mutations                |

**P2s, taken:** paged lookups and the exact user match (Codex, privacy); the day card's control and
picker props (Codex, D2); the world writer's extraction (Codex, 2w10); the stranded definition
(privacy P2-8, D7); `ID-1`'s six items (privacy, § Where this sits); global keys mapped by name
(security P2-1, D9); the lockfile claim (security P2-2, D7); the import guard not cited (security
P2-3, 2w1); (f)'s full wait (db-safety 8, D3); D3's conflict-target wording and c1's grep
(db-safety); the runner change (db-safety, 2w2); the purge query's proof (db-safety, 2w2);
`copyStarter`'s two `clientId`s (db-safety, 2w10); the overstated old-key risk (db-safety, Risks).
**Outside the diff:** `restore/plan.ts:36`, recorded under Risks for chunk 1's M4.

**Round 2** (fix-only re-checks, `effort: medium`): pending.
