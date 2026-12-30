# Beta 1 G1, chunk 2w: the contract owner's G1a writers, in thirteen PRs

> Backlog: [plan.md](../plan.md#beta1-g1) row `BETA1-G1`. Spec:
> [beta-1-g1-first-invited-family](../specs/beta-1-g1-first-invited-family.md), the chunk 2w row
> (`:2074`), criteria **P1–P4**, **L3**, **L11**, **O1**, **O2**, K6, K7, K9, K11–K14, § Delta 4 (the
> admit correction's prerequisites, `:497-505`), § Delta 6 decisions 3 and 4, § Delta 8, assumption
> A5. Milestone: [beta-1.md](../milestones/beta-1.md), slices 2–5, the Gantt's `w2h`, `seam`, `w2d`,
> `w2x`, `w2s` and `s2i` bars. Branch for this plan: `docs/beta1-g1-chunk-2w-plan`. Each PR below is
> its own PR, `feat/beta1-g1-2w<n>-<slug>` (`test/` for 2w0; 2w adds no migration). Builder: the
> contract owner. Mutation numbers: `930`–`999` (Decided 1). Fixture ordinals below `19000`;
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
confirmed on 2026-12-01 (Decided 3: confirmed).

## Decisions

**D1. Thirteen PRs, in the milestone's slice order, one builder's queue.** The spec sizes 2w at 7–11;
round 1 of this plan's panel added two that each carry their own risk: a real-Postgres runner (2w0),
since every concurrency proof needs two connections, and the e2e admission seam (2w2b), which widens
the test-session bypass and is the milestone's own `seam` bar. Approved (Decided 6). Four of the
thirteen are small (2w0, 2w3 and 2w11 are harness or integration PRs, 2w7 is one writer step).

| PR   | Slice | What it does                                                                | Waits for                                        | Goes live in it                            |
| ---- | ----- | --------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------ |
| 2w0  | —     | A real-Postgres runner for concurrency proofs, two connections              | nothing                                          | Nothing (a test harness and its CI step)   |
| 2w1  | 2     | `setupHousehold`: the writer, the DAL, the action module                    | 2w0; (d) applied (done)                          | Nothing: the screen is still pending       |
| 2w2  | 2     | The admit correction: admit, recover, fresh, remove and purge, with Clerk   | 2w0, 2w1 (the shared eligibility predicate)      | Nothing in the app                         |
| 2w2b | 2     | The e2e admission seam: a second committed principal with no membership     | 2w1                                              | Nothing (test-only)                        |
| 2w3  | 2     | Slice 2's integration: the setup screen goes live                           | 2w1, 2w2, 2c merged (Gate B), lane O's, 13+ PR 5 | Setup and "not linked yet"                 |
| 2w4  | 3     | Dated weekdays; the ✓ checks weekdays; logging writes join the lock domain  | (b) applied (#1073)                              | Nothing visible (every row is all seven)   |
| 2w5  | 3     | The day and program reads fill the moves fields from `workout_moves`        | (c) applied                                      | Nothing visible (the table is empty)       |
| 2w6  | 3     | `moveWorkout`, wired on both pages; the ✓ becomes move-aware                | 2w4, 2w5                                         | Move day, the missed sheet, Move back      |
| 2w7  | 4\*   | Change records `amended`; an amended replay answers `applied: false` (P79)  | nothing                                          | Nothing visible                            |
| 2w8  | 4     | `addExtra`, `removeExtra`, `restoreExtra`, wired                            | nothing after (a)                                | Extras on the day page                     |
| 2w9  | 3     | `changeDays` and Put on with chosen days; the all-seven check deleted (P27) | (h)–(i) applied, so (e), (f) and (g) before it   | The day chooser, the Change days sheet     |
| 2w10 | 5     | `copyStarter` and The Daily Five constant                                   | (e) applied; The Daily Five confirmed            | Nothing: the screen is still pending       |
| 2w11 | 5     | Slice 5's integration: the starter screen goes live                         | 2w10                                             | "Try the starter", "Make an editable copy" |

\* 2w7 belongs to no slice; it fills the queue's wait while (f) to (i) apply.

**D2. A writer PR wires its own action live** (the milestone's ownership table: "Live action
wiring … Contract owner, the writer's own PR"). A control in a shipped file shows only once its
optional member is wired, so 2w6, 2w8 and 2w9 make their screens live and carry that shape's Gate B.
Where a screen needs more than the member (the day card's move control and extras picker are props
of `day-screen.tsx:49-59`), the writer's PR passes those props too, and names them in its table. A
screen with a `// pending-screen:` marker (setup, starter) goes live in a separate integration PR
(2w3, 2w11), which drops the marker, so the writer can merge and be proved before any person can
reach it.

_Changed for 2w8 (board `lane/feat-extras/split`, 2026-12-27): the extras picker's data is not a prop.
A prop would put several hundred options in the day page and send them again with every ✓. It is a
GET Route Handler, `app/programs/items/route.ts`, authorised and scoped as the How to read is, loaded
on the first tap of Add; a client module (`live-day-screen.tsx`) hands `DayScreen` the loader.
ADR 0010: the read is the web app's own, outside `/api/v1`; a native client would get its own route
over the same `getItemPickerData`. It is not paginated, because the picker searches and filters in the
client. The answer drops unknown keys, as § 4 asks._

**D3. Change days goes last in slice 3, after extras, because its key does.** Change days writes a
closed and an open row for one weekday, which the old unique key `(assignment, weekday)` refuses.
The new key arrives in (h)–(i), which waits for (g), which waits for (f). (f) opens only on chunk 1's
positive cutover (c1 `:609-628`): (e) seen applied, and with it (c) and its gates (c1 `:180-182`);
the dated `putOn` (2w4) deployed to production; no NULL `effective_from` since that deploy; and the
Skew Protection age passed (M4). So 2w9 cannot run before (h)–(i) is applied, and the queue fills that
wait with 2w5–2w8. The milestone draws one `w2d` bar before `w2x`; Decided 2: 2w4's PR splits it in
the chart. Nothing targets the old key: `assign.ts` has no `ON CONFLICT`, and 2w4's PR proves it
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
values, so it writes no origin. (j) and (k), the origin CHECK and its VALIDATE, wait for 2w8 and for
(h)–(i) applied (c1 `:185`).

**D7. The admit correction's three prerequisites** (spec `:497-505`; the plan is not approved
without them). Approved as written, with `ADMIT_DAYS` 14 (Decided 4).

- **Where the Clerk call lives:** behind a port, `packages/db/scripts/corrections/clerk-invitations.ts`,
  with four calls: find users by email (`users.getUserList({ emailAddress: [e] })`), list
  invitations for an address, create (`invitations.createInvitation({ emailAddress: e, notify: true,
ignoreExisting: false, expiresInDays: ADMIT_DAYS })`) and **delete**
  (`invitations.deleteInvitation(id)`: "permanently deletes … and the copies of the invitation email",
  any status, `InvitationApi.d.ts:101-109`). **The listing is one call per status** (`pending`,
  `accepted`, `expired`, `revoked`), each `query: e` and paged to the end with `limit`/`offset`, then
  unioned: the default listing returns non-revoked invitations only (`InvitationApi.d.ts:72`), and the
  fake port models that omission. A listing that cannot finish fails closed. A match is exact, on the
  trimmed, lower-cased address (the helper setup uses, 5a item 1). The real port uses
  `createClerkClient({ secretKey })` from `@clerk/backend`, a `packages/db` **devDependency** (the
  corrections are scripts) at the exact version `@clerk/nextjs` resolves (3.36.0); a test pins the two
  versions equal, and the import-pins guard keeps `@clerk/backend` out of `packages/db/src`. Tests
  inject a fake port; RG49 and RG50 run against it.
- **What it sends to Clerk: the email, and nothing else** (spec `:462`, `:1181`). No metadata rides
  on the invitation, so nothing is copied to the person's Clerk account.
- **Inputs and the key.** The address comes from `ADMIT_EMAIL` in the operator's environment (spec
  `:1805`; the runbook's "address taken from the environment"), the key from `CLERK_SECRET_KEY`;
  neither is ever an argument or printed. **The key must match the target**, compared directly: an
  `sk_live_` key runs only when `productionHostDigest(host) === PRODUCTION_DB_HOST_SHA256`
  (`erasure-gates.ts:77`, `:182`), and an `sk_test_` key never does. Not through the erasure gate,
  which also accepts the rehearsal host (`erasure-gates.ts:174`); a test runs `sk_live_` against the
  rehearsal host and expects the refusal. Anything else refuses before any call. The runner gains
  named modes (`correct.ts:18-23` accepts only `--apply`): a correction declares its flags and the
  runner refuses any other.
- **Which invitations a run may touch: only those of the addresses it names.** `--remove` names the
  one address in `ADMIT_EMAIL`; `--purge` names each address whose due admission it deletes in the
  same run. Invitations for any other address are never read for action or touched, whoever made
  them. Because the lock below keeps admit, remove and purge apart, no admit is half done while a
  purge or removal reads.
- **The SDK behind K13's five rows (A5): read first, then act.** The outcome is decided from reads,
  not from error codes, in this order. Steps 1 to 3 only decide; nothing is written, at Clerk or in
  the database, until step 4.
  1. **A standing admission** (through D8's module): a live, unexpired create admission → returned
     unchanged (RG50(b)); a join admission → refused, never touched; an expired unused one → refused
     unless `--fresh` (RG50(e)). This runs before any Clerk call.
  2. **An account:** a user whose **verified primary** address matches exactly → "already exists",
     nothing written. `--recover` writes the admission and sends nothing, and only for that exact
     verified-primary match; a secondary, unverified or second match refuses (A3, RG50(d)).
  3. **The invitations for that address:**
     - exactly one with `status === 'pending'`, `revoked !== true` and `createdAt` plus `ADMIT_DAYS`
       at least one day ahead → "matching pending, confirmed usable", whoever made it (a run that
       crashed between its two steps, or the maintainer approving a Waitlist entry in the dashboard,
       spec `:448-449`): write the admission, send nothing (RG50(a)). Its expiry is the invitation's
       `createdAt` plus `ADMIT_DAYS`, so it never outlives an invitation the correction created. A
       dashboard invitation's own expiry cannot be read (the SDK's `Invitation` has none), so that
       one can outlive the admission until the purge or `--remove` deletes it;
     - a pending one older than that → nothing written, reported as its own row, unless `--fresh`
       (which deletes it in step 4); otherwise the operator runs `--remove`, then a plain admit (a
       test and a mutation for it);
     - a `revoked` or `expired` one and no pending one → nothing written (RG50(c)), unless `--fresh`;
       the operator's other route is `--remove`, then a plain admit;
     - an `accepted` one with no step-2 match (its account deleted), two pending, an unknown status
       or a missing field → fail closed.
  4. **Act.** `--fresh` refuses unless step 1 found an expired row, and refuses when step 3 found a
     usable pending invitation (that row is step 3's: no second email). Without `--fresh`: create the
     invitation, then write the admission → "created". With `--fresh`: delete that address's invitations, any status, create a
     new one, then replace the row (delete the expired one, insert the new one) in one transaction. A
     create error (a race between the read and the create included) fails closed; a re-run reads the
     result. One test per RG50 vector.
     Any throw, timeout or permission failure → fail closed (RG49): nothing written; the output names
     K13's row and the HTTP status and Clerk's error `code` only. Pending alone is never taken as usable
     (A5): only the conjunction above, and anything it cannot confirm fails closed.
- **Two runs at once** (RG50(f)). Each run checks out **one dedicated client** (`db.$client.connect()`,
  then `drizzle(client)` for its queries; `correction.run` receives drizzle over the pool) and holds it
  to the end: a pooled query could land the lock on a connection the pool then closes
  while idle (`client.ts:75-80` sets no `idleTimeoutMillis`, so pg's default applies), which releases
  it. On that client, `pg_try_advisory_lock` with a key added to `writers/locks.ts`, whose header
  (`:5-8`, "transaction-scoped locks only") gains the one session-scoped exception and why it is safe
  (a script on a direct connection, never behind PgBouncer); a run that finds
  it held refuses. Every write runs on that client, after a `pg_locks` check that it still holds the
  lock; `finally` releases it. A 2w0 case proves a second run refuses. The partial unique key
  `uq_admissions_live_create_email` is the backstop: its `23505` aborts the transaction, so the run
  rolls back and re-reads in a fresh transaction, then answers row (b), never a throw.
- **Retention, removal and the purge.** The invitation is created first and the admission written
  second (rule-7 departure: the invitation is outside the transaction, named in
  `corrections/README.md`); a crash between them leaves a pending invitation that the next admit
  reads as "matching pending" and completes, or that `--remove` deletes.
  - **Every delete matches the address exactly** (trimmed, lower-cased), on the delete path itself:
    `query: e` is a search and can return other addresses. A mutation drops the exact match.
  - `--remove` (one address, from `ADMIT_EMAIL`): deletes its unused admission and every invitation
    for it, any status. It is the undo of an admit and the runbook's "remove the unused admission"
    (`runbooks.md:2403`, `:3883`).
  - `--purge` (K13's weekly run, the operator's, as PURGE-1 option A leaves it) uses the purge
    predicate exported once from `packages/db/src/queries/setup/purge.ts`, with PURGE-1's
    `countDue` and `countOverdue` (no Clerk import, numbers only; `purge-1-scheduled-purge.md:384-398`).
    For each due unused admission it **deletes** every invitation for that address, any status, then
    the admission; a Clerk failure stops the run with the admission left, so the address is still
    there to retry. If the address still holds another unused admission (a due join admission beside
    a live create one), it deletes the due row only and leaves the invitations. An unused **join**
    admission is in the predicate: it expires the same way, and RG48 keeps it from being used
    (recorded for `INVITE-1`).
  - **Stranded** invitations (pending, for an address with no unused admission) are a **count** that
    `--purge --apply` prints after its deletes, from reads only; acting on one is `--remove` for that
    address, never a sweep.
  - PURGE-1's optional ask (remove the Waitlist entry at `--apply`) is declined for 2w: production's
    Waitlist entries are read in the dashboard, and the runbook's step stays by hand. The `--remove`
    and `--purge` runbook steps say to check the Waitlist for each address: whether deleting a
    Waitlist approval's invitation removes its entry is unverified, an assumption 2w2 checks on the
    development instance.
- **The consent-form step needs the due addresses** (`runbooks.md:3979-3990`). The purge's dry run
  prints them only with `--show-due-addresses`, as one marked block on stdout. The flag refuses unless
  `process.stdout.isTTY` is true and `CI` is unset, so a redirect, a pipe, CI or a captured shell gets
  nothing; it also refuses beside `--apply`. The check proves no redirect or pipe, not that the terminal itself is unrecorded: the runbook says
  not to run it under a recorded session (`script`, a multiplexer's pipe, terminal logging) and to
  clear the terminal after step 1. Tests
  pin both refusals and that no other mode or path prints an address; a mutation drops the TTY check.
- **Nothing reaches the output raw** (`correct.ts:98-108` prints message, cause and stack). The
  correction's whole body, its own code included, runs inside one wrapper that rethrows through
  `redact.ts` (`redactedFailure`, `CorrectionRefusal`), whose output carries counts, positions, a
  SQLSTATE and a constraint name only. A test runs each failure path with a canary address and a
  Clerk-shaped id in the error's message and cause, and asserts neither stream contains either; a
  mutation drops the wrapper.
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
throw. A `23505` aborts the transaction, so the mapping rolls back and re-reads in a fresh
transaction, or wraps the insert in a savepoint; the PR names which.

## The PRs

Every PR also carries: its changelog fragment; `docs/status.md` where it moves the pointer; the
guide that owns each touched file (`pnpm guides:check`); its rows in
`docs/privacy/data-inventory.md` and `docs/privacy/notice.md` where it starts storing, reading or
sending something (O4; named per PR below); the owed lines it closes turned from `it.todo` into
tests; and `db:mutations` patches from the block `930`–`999` (Decided 1), each turning `db:verify` red,
or, for a race only an interleaving reaches, 2w0's runner red.

### 2w0 · Concurrency proofs run on a real Postgres

`packages/db/scripts/concurrency/` (new): a runner that migrates and seeds the Postgres named by its
URL, opens two connections, and runs cases that interleave two transactions at a named point (a
barrier between statements, not a sleep). One proof of the harness itself: two `FOR UPDATE`s on one
row, the second waits, shown by `pg_locks`.

- **Local only.** `assertLocalDbUrl` moves from `apps/web/scripts/embedded-pg.ts:65` to
  `@mat-plan/shared`, beside `isLocalDbHost`, which `embedded-pg.ts:9` already imports from there
  (`packages/db` exports only `.`, so a script there is not importable by `apps/web`). The runner calls it before it connects, so a shell holding
  production's URL gets a refusal, never a test row; a test passes a Neon-shaped URL.
- **Where it runs.** Locally, `pnpm --filter web db:concurrency:local` boots `embedded-pg` and hands
  the runner its URL; in CI, a step in the e2e job against its Postgres service, **outside** the
  `steps.guard.outputs.skip` condition and `ci-skip-e2e` (`ci.yml:503-527`), so neither skips it. The
  pnpm and Node setup steps are gated on that condition too (`:527` on), so 2w0 un-gates them (they
  are cheap) rather than duplicating them.
  The e2e job is not a required check, so until it is, the shipit's "CI green" is this step's gate.
- **Race mutations.** A mutation only an interleaving reaches (setup's re-check, the move cap, the
  admit lock) must turn this runner red, not stand as a patch `db:verify` cannot catch. Today
  `mutations.mjs:285` runs `db:verify` only, the `mutations` shards have no Postgres
  (`ci.yml:688-722`), and `--verify-reports` wants every committed patch exactly once (`:358-390`).
  So 2w0 changes:
  - `packages/db/scripts/mutations.mjs`: a per-patch `.runner` file (`verify`, the default, or
    `concurrency`); `--runner verify|concurrency` selects which patches a run applies; the report
    check counts both sets, so a race patch is neither skipped nor run twice;
  - `mutations.test.sh` and the mutations README;
  - `.github/workflows/ci.yml`: the shards pass `--runner verify`; the e2e job's concurrency step
    runs `db:mutations --runner concurrency` against its Postgres service, and `mutations-total`
    reads its report;
  - `pnpm verify` runs `--runner verify` only; a race patch is proved locally by
    `db:concurrency:local` with `--only <n>`;
  - the details that fail loudly if missed: `mutations-total` gains `needs: e2e`, and the e2e job
    uploads its report under a matching name with `if: always()`, so a failed smoke never reads as
    "never run"; the concurrency report is its own kind, outside `verifyReports`' shard-index check
    (`mutations.mjs:366-373`); 2w0 ships one harness patch (the proof's `FOR UPDATE` dropped), since an
    empty set fails the gate (`:422-430`); each race patch runs on a database created for that run,
    not the smoke's `mat_plan_test`; the mutation half runs only when `run_mutations` is true.
- Later PRs add their cases here: RG02's second half and the ✓ against a move home (2w6), P3's cap
  (2w6), setup's race (2w1), RG50(f) and the lock refusal (2w2). Lenses: correctness, security (a
  workflow change).
- _As built (2026-12-15):_ the runner's own `--only <text>` selects race cases by name, so a race
  patch runs locally with `db:concurrency:local --mutations --only <n>`; `assertLocalDbUrl`'s
  message no longer names the host, under `db-environment.ts`'s no-URL-in-a-message rule.

### 2w1 · Setting up a household writes it (O1, K13's setup table)

Cites 5a's list (`beta1-g1-5a-onboarding-and-ops.md:84-138`) as its own; each item is a row below.

| File                                                                               | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/queries/setup/admission.ts` (new)                                 | D8's predicate, point form, read through `quiet-db-errors` at the DAL                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `packages/db/src/writers/setup/setup-household.ts` (new), `writers/index.ts`       | 5a item 2's order. The replay by `used_client_id` among the caller's memberships, then any membership, **with no Clerk call**; then one transaction: re-check membership, the conditional `UPDATE … RETURNING`, the household, the owner membership, the admission completed. **If the update returns no row, the replay and membership checks run again** before answering `not_linked`, so the loser of a race answers the winner's result or `existed: true` (spec `:1140-1145`). `23505` on `uq_household_members_clerk_user` or `uq_admissions_used_client_id` is mapped to K13's rows, never thrown |
| `packages/db/src/writers/setup/scope.ts` (new)                                     | `setupScope(id)`: one named constructor private to `writers/setup/`, through `makeHouseholdScope`, called only with the id the same transaction's `RETURNING` gave; `scope.test.ts` pins the caller list                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/web/lib/dal/setup/setup.ts` (new)                                            | `getCurrentUser()`, then the Clerk read outside any transaction, projected inside one function to `{ verifiedPrimaryEmail }` (5a items 1, 6); `Sentry.setUser` never called; Clerk failing answers `retry` with a fixed tag (item 5); the resolver `cache()`d (item 4). DTO only                                                                                                                                                                                                                                                                                                                          |
| `apps/web/lib/sentry-scrub.ts`, its test                                           | Two masks: a Clerk user id and an email-shaped string (5a item 6)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/app/setup-actions.ts`, `.registry.ts`, `.test.ts` (new)                  | FAM-1's pattern: Sentry wrap, zod, rate limit, `publicSetupRefusal`, `revalidatePath`. A test fails if any file under `apps/web/app` other than its own imports it before 2w3                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/app/p/[profileId]/mutating-actions.ts`, `apps/web/test/action-matrix.ts` | A third scope, `principal` (the caller's login, no household yet), with its rows: another email's admission, an unverified primary with a verified secondary, a join admission, another household's `clientId` → `not_found`, a member → `existed: true` with zero writes                                                                                                                                                                                                                                                                                                                                 |
| `packages/db/scripts/concurrency/setup.ts` (new)                                   | 2w0's runner: the race (`:58`), the double submit (`:64`), both orders                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `packages/db/scripts/verify/setup.ts` (new), its runner hook                       | Another household's `clientId` (`:49`); after setup the admission has `household_id` set and `email` NULL                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/test/case-table/register.ts`, `cases/rg10.ts`, `cases/rg48.ts`           | Flip `setup`; the two cases' steps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `apps/web/app/design/program/fakes.ts`                                             | Only if the seed-shape table (D4) finds a fake answer the real writer does not give                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `packages/shared/src/program/owed.test.ts`                                         | Setup's ten lines (`:46-73`) and 5a item 7's tests become tests or point at them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `docs/features/program-writers.md`                                                 | `owns:` gains `writers/setup/`, `queries/setup/`, `verify/setup.ts`, `concurrency/setup.ts`, `app/setup-actions*`, `lib/dal/setup/` (invariant 1)                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `docs/privacy/data-inventory.md`, `notice.md`, `docs/tech-debt.md`                 | Inventory `:686` and trigger 3 (`:632`): the household name and the used admission; §7's Clerk row and `notice.md:92-94`: the app now reads the verified primary address; the resolver's per-user cost as a tech-debt row (5a item 4)                                                                                                                                                                                                                                                                                                                                                                     |

Mutations: the replay check dropped; the re-check after an empty update dropped; the predicate's
expiry dropped; a join admission accepted; the admission left unused after the household is made;
the scope constructor called with an id not from `RETURNING`; a scrubber mask removed.

- _As built (2026-12-16):_ the transaction inserts the household BEFORE the one conditional
  `UPDATE` that consumes the admission (5a item 2.4 consumed it first): `admissions_used_cleared_check`
  forces `used_at`, `household_id` and `email = NULL` into one statement, and an empty update rolls
  the household back. The writer's barrel is `writers/setup/index.ts` (there is no
  `writers/index.ts`); `HOUSEHOLD_MEMBER_CLERK_USER_UNIQUE_INDEX` is exported from `schema.ts`; the
  DAL's resolver checks membership through `getHouseholdScope()`; `lib/dal/scoped.test.ts` gains one
  exception for setup (its caller has no household). The PR also carries three race-runner fixes:
  the barrier waits on the session a case names, the race report is keyed on the run attempt, and a
  red race step no longer skips the smoke. Mutations `931`–`939` run on `db:verify`; `941` and
  `942` on the race runner.

### 2w2 · The admit correction: one command admits a family (K13, RG49, RG50)

| File                                                            | Change                                                                                                                                                                                                       |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/db/scripts/corrections/admit.ts` (new), `registry.ts` | Modes: dry run (default), `--apply`, `--recover`, `--fresh`, `--remove`, `--purge`, `--show-due-addresses` (purge dry run only). D7's order, outcomes, lock and redaction                                    |
| `packages/db/scripts/corrections/clerk-invitations.ts` (new)    | D7's port and its real implementation; paging; the key-target pairing                                                                                                                                        |
| `packages/db/scripts/correct.ts`                                | A correction declares its flags; the runner refuses an undeclared one                                                                                                                                        |
| `packages/db/src/queries/setup/purge.ts` (new)                  | The purge predicate, `countDue`, `countOverdue` (PURGE-1's ask 1), no Clerk import                                                                                                                           |
| `packages/db/package.json`, `pnpm-lock.yaml`                    | `@clerk/backend` 3.36.0 as a devDependency; a version-equality test with `@clerk/nextjs`'s resolution; the import pin                                                                                        |
| `packages/db/scripts/corrections/admit.test.ts` (new)           | One test per K13 row and RG49/RG50 vector, the repeat admit, the crash-between case, the dry run's throwing port, remove, purge, the key-target refusal, a canary per failure path                           |
| `packages/db/scripts/concurrency/admit.ts` (new)                | RG50(f) and the lock refusal on 2w0's runner                                                                                                                                                                 |
| `packages/db/scripts/verify/admissions.ts`                      | The purge predicate on PGlite: due, not yet due, used, join (K13's purge proof)                                                                                                                              |
| `schema.ts` (admissions docblock)                               | The purge is this correction's `--purge`, run weekly by the operator                                                                                                                                         |
| `docs/runbooks.md`, `corrections/README.md`                     | "Admit a family", "Remove an unused admission" and the weekly purge, each with prerequisites stated (the #1022 lesson); the three 🚧 steps filled (`:2403`, `:3769`, `:3883`, `:3972`); the rule-7 departure |
| `docs/privacy/data-inventory.md`, `notice.md`                   | §7 (`:1218`): the correction sends the address to Clerk, and a purge or removal deletes the invitation and its email copies; §4, §8 (`:1354`), §2 (`:790`); `notice.md:115`, `:252`                          |
| `.github/SECURITY.md`                                           | The correction's use of the Clerk secret, operator-only, paired to its target                                                                                                                                |

Mutations: the admission written before the invitation; a revoked invitation treated as usable; the
dry run calling the port; the purge deleting invitations of an address it does not name; revoke in
place of delete; the `revoked` listing dropped; the redaction wrapper removed; the key-target check
skipped, or `sk_live_` accepted on the rehearsal host; `--recover` accepting a secondary address;
`--show-due-addresses` without its TTY check; the lock taken through a pooled query (on 2w0's
runner); `--fresh` writing the row before Clerk answers.

### 2w2b · The e2e admission seam (lane O's O-7; the milestone's `seam`)

5a's arrangement (`5a :429-440`), as its own PR with the security lens: a third Playwright server
armed with a **second committed principal** that has no membership, accepted by `env.ts` as a closed
set and still behind `sessionBypassAllowed()`; its verified email a committed reserved-domain
constant (`…@example.invalid`), returned only from `lib/dal/setup/setup.ts` in place of its
Clerk read; `bypass-is-contained.test.ts` extended to pin both as named effects; never a header,
cookie or query parameter that selects the principal or the email; the admission seeded through the
correction's test seam, test-only, with the seed and the reset both behind `assertLocalDbUrl`; the
real admit refuses the committed `example.invalid` address. `SECURITY.md` (`:177-188`)
gains the second principal. Lenses: security, correctness, privacy.

### 2w3 · Signing in with an invite creates a household (slice 2 closes)

Gate B for setup (spec `:1438-1445`): (d) applied, the thin slice green (2c merged), parity, RG10.
Drops `// pending-screen:` from `components/onboarding/setup-screen.tsx`; the landing a signed-in
adult reaches calls the DAL's screen resolver (D8) and mounts setup or "not linked yet"; wires the
real `SetupActions`. Lane O's e2e over the live screens follows in its own file (the milestone's
`s2e`), on 2w2b's principal. `notice.md:26` ("named Home for now") is checked against the live
screen. Screenshots at three widths.

**Addendum (2026-12-23), written before the panel read it.** Main is `b3d83ea49`. A local draft of
the page change exists; it follows the panel, not the reverse.

_Roadmap alignment (2026-12-23): advances `BETA1-G1` slice 2; the `ID-1` answers above are unchanged
(this PR adds no column, scope or identity)._

- **Order.** Merges after 13+ PR 5 (the tick), so the live screen never creates a group without the
  13+ statement. 2w1 (#1103) and 2w2 (#1114) are on `main`. 2w2b is not, and does not hold this PR:
  the milestone chart, newer than the table above, makes only lane O's e2e (`s2e`) wait for it.
- **`app/p/page.tsx`, one branch.** No household and `getSetupEligibility().eligible` → `SetupScreen`
  replaces the page's header and `NoHouseholdState`. Everyone else sees what they see today. The title
  follows the same answer. The resolver is `cache()`d, so the title and the page share one Clerk read,
  and a member costs none. Clerk failing, or no keys, is ineligible: "not linked yet", never setup.
- **Which account.** `SetupScreen` has its own `<h1>` and no slot for the account line, so the line
  moves beside Sign out, which stays described by it.
- **`clientId`.** The page mints one per render and the screen holds the first in a ref, so a refresh
  cannot swap it under a retry. `not_found` is already a full load, which mints a new one
  (`lane O § O-6`). The screen is **not keyed**: a key would drop a typed name on any refresh.
- **Known edge.** If the write answers `not_linked` while the next render still reads eligible, the
  screen stays mounted with its button on "Creating…" until a reload (the panel reproduced it). The
  fix is `not_linked` as a full load in `setup-screen.tsx`, outside this PR's grant: asked
  (contract-shapes-22).
- **The action's importer.** `app/p/page.tsx` becomes the one importer of `app/setup-actions.ts`; both
  pins (`setup-actions.test.ts`, `test/program-imports.test.ts`) go from "none" to exactly that file.
- **Not touched:** `setupHouseholdSchema`, `setup-shapes.ts`, `writers/setup/**`, `ownership.ts`. In
  `setup-screen.tsx`, only the `// pending-screen: setup` line goes.
- **Docs.** The notice says what the group's name is, that no screen shows it, that the export omits
  it and who can change it; its free-text, export and Sentry paragraphs follow; `privacy:generate`.
  The maintainer approves that wording. The inventory: header, trigger 3, §1a, §3, §4, §6, §7, §8.
  `program-writers.md`, `program-contract.md`, the runbook's "A tester can't get in", the tester guide.
- **Tests.** `/p`: eligible → setup alone, one `<h1>`, the account line beside Sign out, the title, and
  Create sends a UUID `clientId` and the name to the real action prop; not eligible → today's state; a
  member → the resolver is not asked. Probes, one each: remove the branch; ignore `.eligible`; drop
  the `noHousehold` guard. `home-nav.test.tsx` and `home-programs.test.tsx` mock the two new imports.
- **Screenshots** only under `screenshot:ephemeral`, which blanks Clerk's keys so the example address
  stands in, with `householdState` and eligibility patched locally and not committed. Never a real
  sign-in: the page shows its address, and the repo is public.
- **What nothing here proves.** No harness can sign in as an adult with no household and an admission
  until 2w2b, so no e2e reaches live setup, and this PR does not close slice 2. Owed before any
  invite, on a preview (seed-only database), and by `s2e`: an uninvited account sees no form; an
  invited one makes one group; a repeated submit answers the same group.
- **Rollback:** revert. The action loses its importer and `/p` returns to "not linked yet"; groups
  already created keep working.

### 2w4 · Each athlete's weekdays are dated, and logging joins the lock domain (P1's read half)

| File                                                                                                                      | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/program/assign.ts`                                                                               | Put on writes `effective_from` (the start day), still all seven (the check stays, `lane/contract-shapes/change-days-order`)                                                                                                                                                                                                                                                                                                                                                     |
| `packages/db/src/queries/program-assignments.ts`, `queries/program/*`                                                     | `assignmentDueOn` and the day's read take the rows effective on the day: `coalesce(w.effective_from, a.active_from) <= day AND (w.effective_to IS NULL OR w.effective_to >= day)` (c1 `:406-409`); `ProgramView.athletes[].days` gets its producer                                                                                                                                                                                                                              |
| `packages/db/src/writers/day/log-row.ts`, `amend-row.ts`; docblocks `writers/hide.ts:599-603`, `erasure/erase.ts:141-145` | The ✓ refuses `not_scheduled` when the day is not among the athlete's weekdays effective that day, at the step K12 names. ✓, un-tick, re-tick (in `log-row.ts`, before un-tick's due check `:565-581`, not in the shared `hideEntries`) and Change take the profile `FOR SHARE` first, profile before entries (spec `:887-897`), each under `setLocalLockTimeout` as the clear is (`hide.ts:612`), so a ✓ cannot hang behind an erasure; the two docblocks name the new lockers |
| `packages/db/scripts/verify/program.ts`, `day.ts`, `day-plan.ts`, `schema.ts`                                             | On seeded subsets: the read and the ✓ follow the dated rows; the NULL-start fallback and both inclusive bounds; a past day's list is unchanged after a later dated row (P1's last line); the lock's mode and order pinned from source; every fixture that inserts weekday rows, listed by grep in the PR (today `verify/schema.ts:2312`, `:2417`, `:2574`, `:2825`, `verify/day-plan.ts:413-414`), dated, one kept undated for the fallback                                     |
| `apps/web/lib/dal/program/*`, `day-page.reads.test.ts`                                                                    | The new field passed through; the resolver's round count re-pinned if it changes                                                                                                                                                                                                                                                                                                                                                                                                |
| `docs/milestones/beta-1.md`                                                                                               | The Gantt's slice 3 split (Decided 2)                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `docs/privacy/data-inventory.md`                                                                                          | The weekday rows are now dated (O4; `schema.ts` says it owes a privacy re-read). Not yet a child's own schedule: every row is all seven until 2w9                                                                                                                                                                                                                                                                                                                               |

Mutations: the read ignores `effective_to`; the read drops the `coalesce` fallback; the ✓ skips the
weekday check; Put on writes no `effective_from`; a logging write skips the profile lock. c1's grep
(D3) proves no writer targets the old key.

**Rollback, by phase** (c1 `:394-401`):

| Phase                                   | What is allowed                                                                                                                              |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 2w4 merged, not yet deployed            | Revert the PR                                                                                                                                |
| The dated `putOn` deployed, (f) not yet | Fix forward only, keeping the dated periods it wrote; a revert, or a Vercel rollback past the dated deploy, would re-open NULL writes for M4 |
| (f) applied                             | Fix forward only: a reverted `putOn` would be refused with `23514`                                                                           |

_As built, 2026-12-27._ The weekday check is its own step, 8b (`isDueThatDay`), after step 8's
`program_changed`, so an athlete on the program on a weekday not in effect answers `not_scheduled`
(K12) and one off it still answers `program_changed`. The day keeps `programs` and `onProgram` on
`onProgramOn` and lists a program's week slots only where a row is `dueOnDay`, so a weekday the
athlete doesn't train shows the program with nothing due, not "not on a program". The lock is taken
once, in `openProfile` (step 1 of all four row writers), not per writer. Un-tick and Change keep
checking the week slot only: the plan's weekday check is the ✓'s, and no day can tell them apart until
2w9. `athletes[].days` is `scheduleKeys().days`, which 2w5's facts already compute. Mutations are from
the lane's block, 1110 to 1119 (numbers/push-1227/db-mutations), not `930`–`999`.

### 2w5 · The reads fill a move's fields (P4's read half)

`day-plan.ts` and the program view fill `moved`, `movedAway`, `canMoveBack` and `occurrences` from
`workout_moves` through D4's facts (owed `:92-103`); the read never returns `movedBy` (chunk 0a's
proof). The table is empty until 2w6, so nothing changes on screen; `db:verify` proves the fills on
seeded moves. Mutations: a superseded move still read; `canMoveBack` true past the window; a read
returns `movedBy`.

_As built, 2026-12-25._ `schedule-facts.ts` arrives here, not in 2w6 (whose table still says new), as one
statement for all of a page's athletes. It reads active moves only; 2w6 adds the marked rows a replay
looks up. The day still lists what is due at home from `weekSlotsOn`, less what moved away, so the page
and the ✓ agree until 2w4 and 2w6 move both to the facts. A future day that falls back takes one round
trip more (13); today's page takes none. `athletes[].days` stays 2w4's.

### 2w6 · Move day works (P2, P3, P4)

| File                                                                                               | Change                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/program/move-workout.ts` (new), `queries/program/schedule-facts.ts` (new) | The eight steps (ownership, replay, horizon, then `decideMove`'s refusals in order), the cap under the lock, the move home clearing `reason` and `moved_by` (spec `:815-818`); the 48-hour purge (below) |
| `packages/db/src/writers/day/log-row.ts`                                                           | The ✓'s schedule check becomes `workoutDueOn` over the facts, under the profile lock (2w4), so a moved destination is due and a vacated source is not (P4, spec `:1333-1335`)                            |
| `apps/web/lib/dal/program/writes.ts`                                                               | `moveWorkout`, the existing pattern; D9's checks                                                                                                                                                         |
| `apps/web/app/programs/actions.ts`, `.registry.ts`, `.contract.ts`, `.test.ts`                     | The action, `PROGRAM_ACTIONS.moveWorkout`, its boundary tests                                                                                                                                            |
| `apps/web/app/p/[profileId]/row-actions.ts`, its page, `day-screen.tsx`'s props                    | `dayActions.moveWorkout` wired and the day card's move control passed (D2)                                                                                                                               |
| `packages/db/scripts/concurrency/moves.ts` (new)                                                   | 2w0's runner: the cap under two requests (`:160`), the ✓ racing a move home in both orders (`:161`), RG02's second half (`:156`)                                                                         |
| `packages/db/src/writers/program/purge-schedule.ts` (new), `assign.ts`, `take-off.ts`              | The shared purge (below), called by Move day, Put on and Take off                                                                                                                                        |
| `packages/db/scripts/verify/program.ts`                                                            | The 48-hour purge per caller; a move home leaves no `moved_by`; D9's foreign-id lines                                                                                                                    |
| `register.ts`, `cases/rg02.ts` … `rg47.ts`                                                         | Flip `moves`; ten cases (D5)                                                                                                                                                                             |
| `docs/privacy/data-inventory.md`, `notice.md`                                                      | The first writer of a move's reason and `moved_by`; `notice.md:187` made true (spec `:2007`); §6, whether the export carries moves                                                                       |

**The purge** (spec `:973-975`): one shared step, `writers/program/purge-schedule.ts` (new), which
hard-deletes the athlete's cleared moves **and** soft-deleted weekday rows older than 48 hours. Every
schedule write calls it inside its transaction, under `lockAthletes`, after its own write: Move day,
Put on and Take off from this PR, Change days from 2w9. Each caller has a `db:verify` line. Gate B for moves: (c) applied, parity,
its replay case. Mutations: the purge skipped; a move home leaves `moved_by`; the ✓ keeps the block
slot check. Screenshots of the three sheets live.

_As built, 2026-12-28._

- **One action for both pages.** `moveWorkoutAction` is the program page's, and the day page hands the same
  one to its cards, so `dayActions.moveWorkout` is not a second action in `row-actions.ts`.
- **The ✓ asks `workoutDueOn`; the un-tick and Change ask a wider question** (`isScheduledOn`: the week, or
  a move that lands there), so a set already logged stays correctable after Take off or a week edit. A
  re-tick still checks no schedule: Change days (2w9) is the first write that needs it to.
- **An old move no longer widens a page's read** of logged days; the writer reads the named occurrence's
  own day, however old, because `started` is answered before `out_of_window`.
- **The proofs are in `verify/move-workout.ts`** (new), not `verify/program.ts`. Mutations 1160 to 1168;
  27 older patches were cut again for the moved code, with the same break.
- **Who moved it is never stored** _(maintainer, 2026-12-28)_. The table above has the writer store
  `moved_by`; nothing shows or reads it, so the writer leaves it NULL on every path and no login reaches
  it. No migration: the column stays, empty. Patch 1161 fills it and must go red; the patch for a member
  of another household (1169) has nothing left to break and is retired.
- **The writer's own check that the workout is the athlete's has no patch of its own.** The facts are read
  under the same scope, so without the check a foreign workout is still absent from them and is still
  refused. Patches 404 (the athlete), 1164 and 1165 (the facts) prove what decides.
- **The missed-workout link is not here.** A day before yesterday shows no card for a workout nobody
  started, and the program page's sheet lists today onward, so one missed two to seven days ago cannot be
  moved from any screen yet. The write accepts it. P3's missed-workout sheet owes it, before Gate B.
- **Moves are not restored by `OPS-3` yet.** They are to be, with `moved_by` NULL, in a PR of its own.
- **The notice's words land first**, in a PR of their own, so this one changes no file of the notice.

### 2w7 · An edited set says so, and its replay is honest (P79, RG37)

`amend-row.ts` sets `entries.amended`; a replay of an amended row answers `applied: false`
(`day-shapes.ts:517-518`, `:609-611`); the three docblocks become true; flip `amended-replay` with
RG37. Inventory: the first writer of `entries.amended` (`data-inventory.md:626-628`). Mutations:
`amended` not set; the replay answers `applied: true`.

_Built 2026-12-27, with three additions to the paragraph above._ (1) `row-actions.ts` passes `applied`
on: its answer is built field by field, so the writer's `applied: false` never reached the app.
(2) A replay takes its entry `FOR SHARE` before reading the flag and the numbers, which are separate
statements: a Change committed between them would have answered its numbers with no `applied`. It
reads the `client_id` again under the lock, since a new ✓ may have taken the entry over. Two race
cases and mutations 1134 and 1135 prove both. (3) Mutations 1132 (a new ✓ keeps the flag) and 1133 (a re-tick
clears it). This PR's patches are 1130 to 1135, from the block 1130–1139, not 930–999.

### 2w8 · Extras are saved (L11)

`packages/db/src/writers/day/extras.ts` (new): add (one entry for today, `workout_id` NULL, values
with D6's origins), remove (the hide path) and restore; `DayPlan.extras`' producer in `day-plan.ts`;
the DAL and `row-actions.ts`; `dayActions` wired and the extras picker's props passed (D2), so lane
L's extras (#1023) go live. D9's check on `itemPublicId`. The per-type table (owed `:176-178`); the
export includes an extra (L11), proved by a test on the export path. Inventory: extras (O4). (j) opens
once it has merged and (h)–(i) is applied (c1 `:185`).

_Split into two PRs (board, 2026-12-27)._ The first holds the writer, the read, the proofs, the DAL
and the three actions, unwired: no page passes them, so no control shows. The second wires
`dayActions`, adds the picker's read and the browser tests, and records its change to D2. The rule
for what each type takes (`extraAmountFits`) is one function in `packages/shared`, used by the
writer, the details sheet and the preview fake.

_Not in either, waiting for the maintainer:_ where a distance's unit comes from (the sheet logs a plain
✓ and says so), and a limit on extras per day.

### 2w9 · Each athlete trains on their own days (P1, Change days)

| File                                                                       | Change                                                                                                                                                                                                       |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/db/src/writers/program/change-days.ts` (new)                     | Close and open dated rows with change-id stamps; P24's one `already_on_day` refuses the whole change; the replay bounds (`lane/contract-shapes/change-days-replay-bounds`); calls 2w6's shared 48-hour purge |
| `packages/db/src/writers/program/assign.ts`                                | Put on writes exactly the chosen weekdays                                                                                                                                                                    |
| `apps/web/app/programs/actions.ts`, `.contract.ts`, `.test.ts`             | Delete the all-seven check and its test; `PROGRAM_ACTIONS.changeDays` wired, which shows Put on's day chooser; #1093's test now passes with both; D9's checks                                                |
| Every P27 pointer                                                          | `owed.test.ts:80-82`, program-writers invariants 23 and 26, program-contract invariant 39, program-builder's Put on note, and the pointers #981 and earlier PRs added (found by grep, listed in the PR)      |
| `packages/db/scripts/verify/program.ts`                                    | A Put on with chosen days writes exactly those weekday rows; a past day's list is unchanged after Change days; the purge                                                                                     |
| `register.ts`, `cases/rg01.ts`, `rg09.ts`, `rg19.ts`, `rg22.ts`, `rg46.ts` | Flip `dated-weekdays`                                                                                                                                                                                        |
| `docs/privacy/data-inventory.md`                                           | The weekday rows become a child's own schedule (`:701`)                                                                                                                                                      |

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

_2026-12-27, as built (the open choices settled on the board):_

- **The constant is plain data**, checked row by row against the record; `starterWorld` turns it into a
  `World`. The world's item keys are pinned to the prototype and lack three of the movements.
- **Each movement is resolved by its library slug, not through `newItem`.** A household's own item of
  the same name is left alone, and a movement missing from the library throws with nothing written.
- **So `limit_reached` names no cap today**, and the docblock says so.
- **The notes are the record's "How to do it" text**, less what was not written for a person: an
  attribution, a code name and a row number. A per-side dose starts its note with "Each side."
- **A program already named "Daily Five" answers `name_taken`.**
- **Two taps at once are one at a time**, under a per-household lock; (e)'s key is the backstop.
- **For 2w11:** the test library holds one of the eight movements, so an e2e or preview database can't
  copy the starter until it holds them all.
- **`docs/privacy/data-inventory.md`:** the dated note, who reads `starter_slug` (§4), that no export
  carries it (§6), and that the server mints a copy's workout and item ids (§2).
- **Also for 2w11, when the copy becomes reachable:** a notice sentence that a ready-made program can be
  copied in and that the app keeps which program is that copy (the notice lane's file).
- **A plain `createProgram` takes no starter lock**, so it can win the copy's `clientId` or its name in
  between. The copy then writes nothing into that program and answers `invalid` or `retry`.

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
  read; deletes only the invitations of the addresses a run names, under one lock; the key must match
  the target; a dry run calls nothing at Clerk; the operator runs it, never a Claude session.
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

## Decided (maintainer, 2026-12-15)

The six questions this plan raised, answered by the maintainer on the PR.

1. **Mutation block: `930`–`999`** for the contract owner (not the proposed `900`–`969`: the board
   gave `900`–`929` to erasure on 2026-12-12). 2w0 appends it to `lanes.ts` and moves
   `mutations-readme.test.ts`'s "past every block" control past `999`.
2. **The milestone chart's slice 3 split** (D3): yes. `w2d` becomes "dated weekdays and moves"
   (2w4–2w6) after `s2i` and (c), and "Change days" (2w9) after (h)–(i); extras (2w8) start after
   2w6. `beta-1.md`'s Gantt changes in 2w4's PR.
3. **The Daily Five is confirmed** (as recorded 2026-12-01). The spec's next Delta updates K11
   `:1803`, `:753` and `:2032`, and 2w10 is unblocked.
4. **The admit correction's prerequisites (D7) are approved as written:** the port, the
   devDependency and the key-target pairing; read-first outcomes; delete (not revoke) on purge and
   removal, only for the addresses a run names (no stamp: the correction sends Clerk the email and
   nothing else); the purge's TTY-only `--show-due-addresses` block, the one place an address is
   printed; and **`ADMIT_DAYS` = 14**, the admission's lifetime, which K13 leaves unset.
5. **2w9 after 2w8:** extras before Change days, because of D3's key. Approved.
6. **Thirteen PRs, over the spec's 7–11:** approved, 2w0 (the real-Postgres runner) and 2w2b (the
   e2e seam, the milestone's `seam` bar) included.

## Review-response log (adversarial panel)

**Round 1** (2026-12-14, head `a8732f84`): db-safety (Fable), privacy (Fable), security (Opus), and
one Codex read on the plan text (the plan's implementation writes production through 2w2). Dropped
under the three-lens cap: architecture, then correctness; each PR's own panel above carries them.
Codex P0 0 · P1 9 · P2 3; privacy P0 1 · P1 6 · P2 3; security P0 0 · P1 7 · P2 3; db-safety P0 0 ·
P1 7 · P2 6. Merged into 21 distinct P0/P1 issues, each with a verdict before any fix (PR comments
`issuecomment-7720604440`, `-7721013583`). All 21 hold.

| #   | Finding (raised by)                                                                                                | Verdict | Where the plan answers it                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------ | ------- | -------------------------------------------------------------------------------------- |
| A   | Purge must delete Clerk invitations, any status, not revoke (privacy P0-1, Codex)                                  | P0      | D7 port, `--remove`, `--purge`; 2w2 inventory and notice                               |
| B   | Act only on invitations the correction owns; stranded is a report; page every listing (Codex, security, db-safety) | P1      | Round 1: a stamp. Round 2: the addresses a run names, under one lock (D7); port paging |
| C   | Every failure path redacted; canary tests (Codex, privacy, security)                                               | P1      | D7 "Nothing reaches the output raw"; Acceptance                                        |
| D   | Revoked/expired writes nothing (RG50(c)); the fresh-admission flag (RG50(e)) (Codex)                               | P1      | D7 steps 1 and 3; `--fresh`                                                            |
| E   | `--recover` only on an exact verified-primary match (Codex, privacy)                                               | P1      | D7 step 2                                                                              |
| F   | `pending` alone is not usable (Codex)                                                                              | P1      | D7 step 3's conjunction, step 4's `expiresInDays`                                      |
| G   | A remove / undo mode (privacy, db-safety)                                                                          | P1      | `--remove`; runbook 🚧 steps filled                                                    |
| H   | Clerk key paired to the database target (security)                                                                 | P1      | D7 Inputs and the key                                                                  |
| I   | The consent-form step needs the due addresses (privacy)                                                            | P1      | `--show-due-addresses`; Decided 4                                                      |
| J   | PURGE-1's count module; join admissions; the waitlist ask (privacy)                                                | P1      | `queries/setup/purge.ts`; D7's purge bullets                                           |
| K   | Setup's race; `23505`s answered (Codex, db-safety, security)                                                       | P1      | 2w1's re-check after an empty update; D9                                               |
| L   | 5a's DAL list, the setup scope constructor, a `principal` matrix scope (security)                                  | P1      | 2w1's table, row by row                                                                |
| M   | The e2e seam as its own PR (security)                                                                              | P1      | 2w2b                                                                                   |
| N   | A two-connection real-Postgres runner (Codex, db-safety)                                                           | P1      | 2w0                                                                                    |
| O   | The ✓ move-aware before moves go live (Codex)                                                                      | P1      | 2w6's `log-row.ts` row                                                                 |
| P   | Logging writes take the profile `FOR SHARE` (db-safety)                                                            | P1      | 2w4's `log-row.ts`, `hide.ts`, `amend-row.ts` row                                      |
| Q   | 2w4's NULL-start fallback, undated fixtures, (f)'s release evidence (Codex, db-safety)                             | P1      | 2w4's query and verify rows; D3                                                        |
| R   | "Revert the PR" is false for 2w4 after deploy (db-safety)                                                          | P1      | 2w4's phase table; Risks                                                               |
| S   | An ownership predicate per client-sent id (security)                                                               | P1      | D9                                                                                     |
| T   | Inventory and notice rows per PR; 2w9 makes it a child's own schedule (privacy)                                    | P1      | Each PR's inventory row; 2w4 vs 2w9                                                    |
| U   | The 48-hour hard-delete (privacy, db-safety)                                                                       | P1      | 2w6's purge, 2w9's purge, their mutations                                              |

**P2s, taken:** paged lookups and the exact user match (Codex, privacy); the day card's control and
picker props (Codex, D2); the world writer's extraction (Codex, 2w10); the stranded definition
(privacy P2-8, D7); `ID-1`'s six items (privacy, § Where this sits); global keys mapped by name
(security P2-1, D9); the lockfile claim (security P2-2, D7); the import guard not cited (security
P2-3, 2w1); (f)'s full wait (db-safety 8, D3); D3's conflict-target wording and c1's grep
(db-safety); the runner change (db-safety, 2w2); the purge query's proof (db-safety, 2w2);
`copyStarter`'s two `clientId`s (db-safety, 2w10); the overstated old-key risk (db-safety, Risks).
**Outside the diff:** `restore/plan.ts:36`, recorded under Risks for chunk 1's M4.

**Round 2** (2026-12-14, head `84ee956a`; fix-only re-checks, `effort: medium`): privacy (Fable) P0 0 ·
P1 2 · P2 2, 8/10 resolved; security (Opus) P0 0 · P1 1 · P2 4, 10/10; db-safety (Fable) P0 0 · P1 2 ·
P2 4, 12/14; correctness (Opus, re-checking Codex's) P0 0 · P1 2 · P2 5, 8/12. Each new P1 checked
against the code before the fix; all seven hold.

| #   | Finding (raised by)                                                                                        | Verdict | Fix                                                                                                    |
| --- | ---------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------ |
| V   | The default listing omits revoked invitations (`InvitationApi.d.ts:72`) (privacy, correctness)             | P1      | D7: one listing per status, unioned; the fake models the omission                                      |
| W   | `--show-due-addresses` "never a file" has no mechanism (privacy)                                           | P1      | D7: TTY and no `CI`, refused beside `--apply`; tests, a mutation                                       |
| X   | 2w0's runner writes to any URL it is given (security)                                                      | P1      | 2w0: `assertLocalDbUrl` moved to `packages/db`, called first                                           |
| Y   | The advisory lock on a pooled query can be released by the pool (db-safety; security at P2)                | P1      | D7: one dedicated client, `pg_try_advisory_lock`, a `pg_locks` check                                   |
| Z   | Race mutations cannot turn `db:verify` red (db-safety)                                                     | P1      | 2w0: a patch can name `db:concurrency` as its runner                                                   |
| AA  | `--fresh` can never succeed: its invitation has expired too, so step 3 refuses (correctness)               | P1      | D7 steps 1–4: decide first; `--fresh` deletes, creates, then replaces                                  |
| AB  | An unstamped pending invitation (a Waitlist approval) blocks the admit and nothing clears it (correctness) | P1      | The stamp is dropped: any one usable pending invitation is matched; deletes keyed on the named address |

Dropping the stamp also answers two P2s (the spec's "the email, and nothing else", `:462`, `:1181`;
the inventory's wording) and keeps B's protection by scope: a run touches only the invitations of the
addresses it names, under one lock. **P2s, taken:** the shared 48-hour purge called by every schedule
write (privacy, db-safety); the direct host-digest pairing and an `sk_live_`-on-rehearsal test
(security); 2w2b's seed behind the guard and the reserved address refused (security); 2w0 outside
the e2e skip and the e2e job named as not required (security, db-safety); a `23505` rolls back
before its re-read (correctness, db-safety); the whole correction body redacted (correctness); the
admission's expiry bound by the invitation's `createdAt` (correctness); a purge of a due join
admission leaves the invitations of a live create one (correctness); (j) waits for (h)–(i) too
(db-safety); the fixtures listed by grep (db-safety, correctness); 2w4's lock placement, lock
timeout and docblocks (db-safety); a Vercel rollback barred past the dated deploy (db-safety); the
matrix file's path (security NIT). **Owed as a Tech-Debt (Beta 1) row, not fixed here:** `restore/plan.ts:36`, for chunk 1's M4.

**Round 3** (2026-12-14, head `da0804c1`; fix-only, `effort: medium`): privacy (Fable) P0 0 · P1 0 ·
P2 2, 2/2 resolved; security (Opus) P0 0 · P1 0 · P2 2, 5/5; db-safety (Fable) P0 0 · P1 1 · P2 2,
7/8; correctness (Opus) P0 0 · P1 1 · P2 3, 7/7, with RG49 and RG50 (a)–(f) walked through the new
steps. Both new P1s checked against the code; both hold.

| #   | Finding (raised by)                                                                                                                    | Verdict | Fix                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------- |
| AC  | "A patch can name `db:concurrency`" does not work: `mutations.mjs:285` runs `db:verify` only; shards have no Postgres (db-safety)      | P1      | 2w0: a per-patch runner, `--runner`, both sets counted, CI and `verify` |
| AD  | A dashboard invitation older than `ADMIT_DAYS` but still pending yields an already-expired admission reported as success (correctness) | P1      | D7 step 3: usable only with a day left; older is its own refusal        |

**P2s, taken:** a recorded terminal named in the runbook (privacy); the Waitlist entry checked by hand
and Clerk's behaviour named as an assumption (privacy); `assertLocalDbUrl` in `@mat-plan/shared`
(security); the CI setup steps un-gated (security); the exact match on the delete path, with a
mutation (security); the session-lock exception in `locks.ts`'s header and how the dedicated client
is obtained (db-safety); `erasure/erase.ts`'s path (db-safety); a dashboard invitation can outlive its
admission, said (correctness); `--fresh` refused with no expired row or beside a usable pending one
(correctness); `ADMIT_DAYS` given a value, under Decided 4 (correctness).

**Round 4** (2026-12-14, head `cee3ca07`; the desk raised the cap once, B-20261214-2140): db-safety
(Fable) P0 0 · P1 0 · P2 4, AC resolved; correctness (Opus) P0 0 · P1 0 · P2 2, AD resolved. No P0 or
P1 open. **P2s, taken** (one line each, no re-check): `mutations-total`'s wait on e2e, the
concurrency report's own kind, a harness patch so the set is never empty, a database per race patch,
the mutation half scoped by `run_mutations` (db-safety, § 2w0); an `accepted` invitation with no
account fails closed, and `--fresh` wins over an old pending invitation (correctness, D7 step 3).

### 2w3's addendum (2026-12-23): UX, correctness, security (Opus), privacy (Fable)

| #   | Finding (raised by)                                                                 | Verdict    | Fix                                                                                                      |
| --- | ----------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------- |
| 1   | Two `/p` test files stop loading once the page imports setup (correctness)          | P1 holds   | Both mock the two imports                                                                                |
| 2   | Screenshots taken with a real sign-in would publish its address (security, privacy) | P1 holds   | Keyless harness only                                                                                     |
| 3   | "After the tick" is prose; the chart allows the other order (security)              | P1 holds   | `s2i` waits on `a13t` in the chart; the table row                                                        |
| 4   | The proposed notice sentence leaves out display, export and rename (privacy)        | P1 holds   | Rewritten                                                                                                |
| 5   | Four more notice lines go false or incomplete (privacy)                             | P1 holds   | Edited                                                                                                   |
| 6   | Inventory §3, §4, §6, §8 and header owed (privacy)                                  | P1 holds   | Added                                                                                                    |
| 7   | The setup screen never says the app holds the invited address (privacy)             | P1 holds   | Asked, contract-shapes-22: another lane's file; before the shipit                                        |
| 8   | A Clerk outage reads as "not linked yet" (UX)                                       | Held at P2 | Failing to ineligible is decided (5a item 5); the runbook names the cause; a "Check again" link is filed |
| 9   | Create to Add an athlete might lose its navigation (UX)                             | Rejected   | 28 of 28 runs of the real screen on Next 16.5.1 arrived, slow page and slow CPU included                 |

**P2s, taken:** one probe per test, the wiring assertion, the stale order in the table (correctness);
"your device made", the second Sentry report, the tester guide (privacy, UX); the live walk's three
cases (security). **Asked:** the dead button. **Filed:** the rest.

### 2w8's second PR (2026-12-27): UX, before building

P0 0 · P1 8 · P2 9, each checked against the code.

| #   | Finding                                                                                     | Verdict  | Fix                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | Off a program, Remove on the only extra takes the screen, and its Undo, away                | P1 holds | `LiveDayScreen` stays once shown; an extra alone shows the screen                                                          |
| 2   | The first tap waits on the network with nothing said, then a sheet can open over other work | P1 holds | "Loading items…"; opens only if the person has not moved on; gives up after 10 s                                           |
| 3   | A sheet whose code fails to load ends in the page's error screen                            | P1 holds | Loaded with the items; one line under the button, and the next tap tries again                                             |
| 4   | An Add that meets midnight closes the whole day and never names what was lost               | P1 holds | Only Add goes, the line names the item, and the tap on Add checks first                                                    |
| 5   | Cancel while sending drops the answer, so an extra can appear, or be lost, unsaid           | P1 holds | Closing is allowed and the answer is always said; no automatic re-read after a dropped connection, which could lose typing |
| 6   | An old Undo stays under a second Remove, so a tap can restore the wrong extra               | P1 holds | One write at a time; the old Undo is off the screen while it saves                                                         |
| 7   | A duration is asked for in seconds: "30" for a run stores 30 seconds                        | P1 holds | Typed and shown in minutes, stored in seconds                                                                              |
| 8   | A lift's sheet does not say its weight is not logged                                        | P1 holds | Said under the fields                                                                                                      |

**P2s, taken:** the list read again after an item is refused as gone; How to on the live sheet; no
distance field without a unit; Clear this day counts extras; "{item} is back." after focus lands; the
failure words name the item and the next step; reps and counts state their range; long names wrap;
"not on a program" names the athlete, not the item.

### 2w8's second PR (2026-12-27): the diff

Read at `bf5433736`. The verdict on each P0 and P1; every P2 left unfixed is a row on the tracker.

| Read                        | P0 / P1 / P2 | P1s, and what was done                                                                                                                                                                                                                                                                  |
| --------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Security                    | 0 / 0 / 3    | —                                                                                                                                                                                                                                                                                       |
| Privacy                     | 0 / 0 / 6    | —                                                                                                                                                                                                                                                                                       |
| Correctness                 | 0 / 2 / 6    | An Add sent again after its extra was removed said "added" and stored nothing: **holds**, sent once more with a new id. A count with no unit was not proved: **held at P2**, proved in `db:verify`; the preview fixture's copy of the rule is a tracker row (the contract owner's file) |
| External                    | 0 / 4 / 2    | The same Add: **holds**, one fix. A dropped answer worded as a sure failure: **held at P2**, since trying again stores one extra. A stale list behind "Change item": **held at P2**. Midnight while the items load: **held at P2**, fixed                                               |
| Second opinion on the route | 0 / 1 / 2    | The items' schema had its own UUID check: **holds**, uses `uuidSchema`. Taken too: unknown keys are dropped, not refused                                                                                                                                                                |

**Taken from the first PR's rows:** an old Undo no longer restores an extra cleared with its whole day
(`clearedWithDay`), and `db:verify` proves that, Restore all, and a retry whose item is gone.

### 2w6's addendum (2026-12-28): UX, before the screens were built

One reviewer, all three sub-lenses: the sheet, the lines and Move back each had their own pass when
they were built, and this one read how they join.

| ID       | Finding                                                                                                                             | Verdict                                                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| B1       | A closed past day shows no card for a workout nobody started, so one missed two to seven days ago cannot be moved from its day      | Holds. No other screen offers it either: the program page's sheet lists today onward. P3's missed-workout sheet owes it; the PR says so |
| B2       | Move back was hidden on all six days ahead                                                                                          | Fixed: the move's own rule decides, not whether the day takes a ✓                                                                       |
| S1       | Showing the button by the list's contents would take it away after the first ✓ on yesterday                                         | Fixed: shown when the read has the list at all, and the athlete is not archived                                                         |
| S2       | A move stored after Cancel took the card away in silence                                                                            | Fixed: the day says it, with Move back, and takes focus                                                                                 |
| S3       | "It now shows today" is untrue on a day page that stays on its day                                                                  | Fixed: words true on both pages                                                                                                         |
| S4       | "Coming up. This is what … has on Tuesdays" is false of a day a move changed                                                        | Fixed: names no weekday then                                                                                                            |
| S5       | The reason was collected and never shown                                                                                            | Fixed: both days' lines say it                                                                                                          |
| S6       | A workout due every day got a button that led nowhere                                                                               | Fixed: no button when every day in reach has it                                                                                         |
| N1 to N3 | Mount the sheet on the first tap, keyed by athlete and day; line the button's words up with the card; hand the day's move up on tap | Taken                                                                                                                                   |
