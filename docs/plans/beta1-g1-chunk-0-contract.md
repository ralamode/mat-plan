# BETA1-G1 chunk 0 — the contract the lanes build against

> Backlog: [plan.md](../plan.md#beta1-g1) row `BETA1-G1`. Spec:
> [beta-1-g1-first-invited-family.md](../specs/beta-1-g1-first-invited-family.md), § Chunks.
> This plan's branch: `docs/beta1-g1-chunk-0-plan`, stacked on #859 (the spec's Delta 2). Each PR
> below gets its own branch, `<type>/beta1-g1-<step>-<slug>`, cut from `main` after #859 merges.
>
> **Status: panelled on 2026-11-30 by four lenses (correctness, scope, architecture, reuse), then
> read by an external reviewer at `138225d8`. Both rounds are reconciled in § Review-response log.**
> The maintainer has answered its two questions (§ Open questions). No implementation code is
> written until the maintainer has approved this plan and #859 has merged.

## Goal

Gate 1 of Beta 1 is built by three UI lanes and one contract owner. Chunk 0 is everything they must
agree on before any of them starts: the shapes that pass between a screen and its data, the refusal
words, the constants, named fixtures of each shape, the rules for a move and for dated weekdays as
ADR text, a case table two runners can drive, and the ownership that keeps the lanes off each
other's files. Beta 0's contract changed 36 times after its freeze (spec § What Beta 0 taught); the
aim here is to find those changes before the lanes exist, not after.

Chunk 0 stores nothing and shows nothing. It has no migration, no writer and no screen.

## Where this sits

- **Pillar:** the program contract ([program-contract.md](../features/program-contract.md) owns
  most of the files), listed under Product & Spec in [roadmap.md](../roadmap.md)'s "In flight".
  Nothing moves on the roadmap with this plan PR; the row moves in PR 11.
- **Milestone:** [Beta 1](../milestones/beta-1.md), gate 1, release G1a.
- **This plan is:** chunk 0 of the spec's chunk order, as eleven PRs (twelve if PR 8 splits).
- **Next:** chunk 1 (migrations (a)–(e)), chunk 2 (the thin slice) and chunk 2w (the writers), all
  the contract owner's. The lanes start at Gate A, which is chunk 0 merged (spec § Lanes: two gates).
- **Gated by:** #859 merging (this plan is stacked on it). #859's external review is answered: the
  spec at `138225d8` carries its reviewer's verdict to merge, with no P0 and no P1.
- _Roadmap alignment (2026-11-30): chunk 0 of BETA1-G1; checked against MOT-1, ID-1, API-1 in the
  spec's Delta 2; ID-1's six keep-open items answered in the log._

Every PR is tagged at creation: milestone `Beta 1`, label `BETA1-G1`.

## Acceptance

The `BETA1-G1` row carries no criterion of its own; it points at the spec. The criterion is the
spec's [§ Chunks](../specs/beta-1-g1-first-invited-family.md#chunks) list, items 0a to 0f, read
there and not copied here. **That list now carries what this plan's panel changed** (#859, Delta
2): chunk 0 is 11 PRs, the personal-name removal is in 0b-i, and four items left chunk 0:

- **the `btree_gist` probe,** for chunk 1's plan, which records its result beside the migration it
  decides;
- **the starter constant, and O2's tests on it,** for chunk 2w's `copyStarter` PR. A constant with
  no reader is not contract. The Daily Five's confirmation gates that PR, not Gate A;
- **each RG case's steps,** for the chunk 2 or 2w writer PR that makes the case's capability real
  (PR 10);
- **K8's `FAR_WEIGHT`,** which is G1b's and arrives with L9.

Done when (Gate A, as the spec lists it):

- every G1a K-shape (K4–K7, K9, K11–K13) has a zod schema and an inferred type, its results
  included, and a named fixture parsed in a test;
- each pending fixture renders on the existing screens exactly as it does with its new keys taken
  out (PR 7's proof says what that does and does not show);
- **each lane, L, P and O, has buildable inputs:** every row of PR 7's inventory that names the lane
  has its named fixtures on `main`, each parsed by its schema and reached by a fake (PR 11 checks
  it lane by lane);
- the real runner's write case and its first parity case are green in CI, and every live RG id (37)
  is registered against the capability it requires;
- the cold dry run is recorded, and no helper is on two lanes' lists;
- **`parallel-work.md` gate 1 is re-run against chunk 2w's file list,** and no file on it is inside
  a lane's list or owes a lane's guide;
- the id, test-athlete and `db:mutations` ranges are assigned, and the board exists;
- `pnpm typecheck`, `pnpm test`, `pnpm guides:check` and `pnpm db:verify` are green on `main` after
  each PR, with no change to what any shipped screen shows.

## What the code says today

Each row is something this plan rests on, read on this branch on 2026-11-30.

| #   | Fact                                                                                                                                                                                                                                  | Where                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| F1  | A refusal list is an `as const` array, a zod enum and a `keyBySelf` map. `PROGRAM_REFUSALS` has six words; `not_scheduled` is **not** one of them (it is a row word only)                                                             | `packages/shared/src/program/actions.ts:PROGRAM_REFUSALS`; `day-shapes.ts:ROW_REFUSALS`                                    |
| F2  | A transport's two refusals must be members of both lists, held by a `satisfies`                                                                                                                                                       | `actions.ts:TRANSPORT_REFUSALS`                                                                                            |
| F3  | `rowValuesSchema` is one schema for what a ✓ sends **and** what a logged row reads back, and its `slot` is the strict `quantitySlotSchema`. A row write's result has a zod schema; a program write's result is a TypeScript type only | `program/pieces.ts:rowValuesSchema`; `day-shapes.ts:rowResultSchema`; `actions.ts:ProgramResult`                           |
| F4  | No shape in the contract is strict about keys: zod drops a key the schema does not name. Probed on the installed zod 4.6.7 (§ Assumptions A1)                                                                                         | probe                                                                                                                      |
| F5  | An optional read flag is written `z.literal(true).optional()`: present and true, or absent                                                                                                                                            | `day-shapes.ts:dayPlanSchema` (`currentPrograms[].endsToday`)                                                              |
| F6  | The named fixtures are built from one transcribed world by the prototype's rules, deep-frozen, and exported from a subpath. Each map of fixtures has a paired map of sources                                                          | `program/fixtures/index.ts:DAY_PLAN_FIXTURE_SOURCES`, `DAY_PLAN_FIXTURES`; `build.ts:dayPlan`, `edit`                      |
| F7  | A fixture in `DAY_PLAN_FIXTURE_SOURCES` **must** be in exactly one producer group, or `db:verify` fails. So a fixture whose producer cannot exist yet cannot go in that map                                                           | `packages/db/scripts/verify/day-plan.ts:verifyFixtures`                                                                    |
| F8  | The FAM-1 fixture names are pinned as a literal list                                                                                                                                                                                  | `program/fixtures/fixtures.test.ts` ("carries the plan's fixture names, and no others")                                    |
| F9  | Both fakes return **every** member of their actions object, and lane L's test utilities spy on every member. A new optional member therefore fails to compile until its fake exists                                                   | `apps/web/app/design/program/fakes.ts:FakeDay`, `FakePrograms`; `apps/web/components/day/day-test-utils.tsx:Spies`         |
| F10 | Lane P's test pins the whole of `PROGRAM_REFUSALS` against the words each shows. `nameRefusal` has a default branch, so a new word needs a line in the pin and no code                                                                | `apps/web/components/program-builder/builder-text.test.ts`; `builder-text.ts:nameRefusal`                                  |
| F11 | **Dueness is written three times.** As SQL conjuncts in `packages/db`; as a private pure rule in the fixture builder; and again, in part, in the program fake. None is shared                                                         | `queries/day/scheduled.ts:isScheduledOn`; `queries/program-assignments.ts:assignmentDueOn`; `fixtures/build.ts:onPrograms` |
| F12 | Schedule writers lock the athlete's profile row with `lockAthletes`. A ✓ does not take it today. The row writers find a program row through one predicate, which an extra (an entry outside any prescription) does not match          | `packages/db/src/writers/program/assign.ts:lockAthletes`; `queries/day/program-rows.ts:programRowOf`                       |
| F13 | `db:verify` runs on one in-process PGlite, with three casts that let a writer typed for node-postgres take it                                                                                                                         | `packages/db/scripts/verify/harness.ts:db`, `asPg`, `asTx`                                                                 |
| F14 | The app's DB client is a module singleton that reads the environment. The DAL's own proofs read emitted SQL from a recording pool. Vitest already aliases `server-only` to a stub                                                     | `apps/web/lib/dal/db.ts:db`; `lib/dal/recording-db.ts`; `apps/web/vitest.config.ts` (the `server-only` alias)              |
| F15 | The action tests share one refusal suite, with a table of the six boundaries it mocks. `vi.mock` is declared per test file, as that suite's header says. A registry lists every Server Action                                         | `apps/web/test/action-matrix.ts:describeActionMatrices`; `test/action-registry.ts:MUTATING_ACTIONS`                        |
| F16 | Lane L's guide owns `apps/web/lib/dal/day/` and the four `row-actions*` files; lane P's guide owns `apps/web/lib/dal/program/` and all of `apps/web/app/programs/`, where the program Server Actions live                             | `docs/features/day-page.md`, `program-builder.md` (`owns:`); the spec's frontmatter (`lane-p-programs-ui`)                 |
| F17 | `PROFILE_KIND` is defined in `packages/shared`, and `schema.ts` mirrors it in a comment. Weekday rows carry no dates and one partial unique key                                                                                       | `packages/shared/src/enums.ts:PROFILE_KIND`; `packages/db/src/schema.ts:profiles`, `programAssignmentWeekdays`             |
| F18 | Drizzle's `insert()` names every column the schema declares, so a column in `schema.ts` before its migration is applied breaks inserts                                                                                                | [lessons.md](../lessons.md) → "A column shipped dark fails `42703`"                                                        |
| F19 | The highest `db:mutations` number on this branch is 639. One patch edits a contract shape file: 143, in `program-shapes.ts`                                                                                                           | `packages/db/scripts/mutations/143-schema-takes-case-twin-cards.patch`                                                     |
| F20 | The Daily Five's doc carries a personal name on 12 lines, and the `ONB-2` row carries it too                                                                                                                                          | `docs/programs/daily-five-default.md`; [plan.md → `ONB-2`](../plan.md#onb-2)                                               |
| F21 | The day page opens at most `LOOK_AHEAD_DAYS = 6` days ahead; a later day renders today                                                                                                                                                | `apps/web/lib/constants.ts:LOOK_AHEAD_DAYS`; `lib/entries/declared-day.ts`                                                 |
| F22 | A ✓ ignores a tap within `TICK_DOUBLE_TAP_MS = 300` of the one before it                                                                                                                                                              | `apps/web/lib/constants.ts:TICK_DOUBLE_TAP_MS`; `components/day/use-row.ts`                                                |
| F23 | Copy lives in per-feature modules, one `*_COPY` map each                                                                                                                                                                              | `components/day/day-copy.ts:DAY_COPY`; `components/program-builder/builder-text.ts`; `lib/constants.ts:SIGN_IN_COPY`       |
| F24 | The import-pins guard holds, per module, the files that may import it, and runs when a file it reads changes                                                                                                                          | `apps/web/test/program-imports.test.ts:MODULES`; `.github/scripts/changed-scopes.mjs:runImportPins`                        |
| F25 | An unscoped DAL function is allow-listed by name, with its reason                                                                                                                                                                     | `apps/web/lib/dal/scoped.test.ts:ALLOWED_UNSCOPED`                                                                         |
| F26 | The contract's tables of schemas: every schema that reads an id, every typed text, every required name                                                                                                                                | `program/id-case.test.ts:READS_AN_ID`; `control-chars.test.ts`; `visible-names.test.ts`                                    |

## The PRs

**Sizes are source lines: no tests, no docblocks, no docs,** the count TEN-1's plan used. The target
is under 400 (AGENTS.md). A PR that is expected to reach it is flagged, with where it would be cut.

| #   | PR            | What it delivers                                                                                                                       | Source | Needs        | Flag                                                                                                                                        |
| --- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **0a-i**      | Value origins and the day shape (K4, K5); the tolerant read; the later-build fixture; the ADR 0010 check                               | ~170   | —            |                                                                                                                                             |
| 2   | **0a-ii**     | The extras' inputs and results (K9), `copyStarter`'s (K11), the refusal words (K12), the read-shape proof and the registry-wide checks | ~110   | 1            |                                                                                                                                             |
| 3   | **0a-iii**    | Household setup's shapes (K13) and the soft-note constants (K8)                                                                        | ~60    | 2            |                                                                                                                                             |
| 4   | **0b-i**      | ADR 0007 Amendment 6, ADR 0010's Delta, the fold's diagram, and the personal name removed (docs only)                                  | 0      | —            |                                                                                                                                             |
| 5   | **0b-ii**     | The move and Change days shapes, results and constants (K6, K7, K14). No rule                                                          | ~160   | 2, 4         | A file table before code                                                                                                                    |
| 6   | **0c-i**      | The real runner on PGlite (the spike), the case type, the write case and the first parity case                                         | ~380   | —            | **At the target.** A file table before code; cut: the bootstrap and the seeder first                                                        |
| 7   | **0d-i**      | The G1a fixtures in paired pending maps, by the inventory in its section; one shared dueness-and-fold function                         | ~420   | 3, 5         | **Likely over,** by the inventory's result values. Cut: the function and the builder's move to it first                                     |
| 8   | **0d-ii**     | The new members of the actions objects, their fakes, and `decideMove` with the fake as its first caller                                | ~585   | 5, 7, 0b-iii | **Cut taken** (§ Refresh · PR 8): 8a the rules (~230; needs 5 and 7a), 8b the members and fakes (~355, at the target; needs 8a, 7b, 0b-iii) |
| 9   | **0d-iii**    | The G1a copy, in the modules that hold copy today; L17's word list; the copy guard                                                     | ~250   | 2            |                                                                                                                                             |
| 10  | **0e-ii**     | The board, the per-lane ranges, the pending-screen pins, and the RG register                                                           | ~360   | 6, 7, 8      | ~300 of it is 37 one-entry files                                                                                                            |
| 11  | **0e-i + 0f** | The guide moves, the docs fixes, the roadmap row, and the freeze (docs only)                                                           | 0      | all          |                                                                                                                                             |

**Eleven PRs, twelve if PR 8 splits: the maintainer's answer (2026-11-30), and the spec's figure
now.** If PR 7 takes its cut as well, that is one more. With chunk 0 at 11, **G1a is about 44 to 57
PRs,** as the spec's § Chunks, in order has it. The status pointer reports this as _planned_ and
whatever the dry run adds as _discovered_.

**A refresh** is what PRs 5 to 10 each get before their code: a dated section appended to **this
file** with that PR's file table, panelled by lenses scaled to its risk, and reconciled in the log
below. PRs 5 and 6 are named above because their tables hold open choices. PRs 1 to 4 are specified
here and need none.

### The order, and why

```mermaid
flowchart LR
  P859["#859 merged"] --> A1["1 · 0a-i"] --> A2["2 · 0a-ii"] --> A3["3 · 0a-iii"]
  P859 --> B1["4 · 0b-i (docs)"]
  A2 --> B2["5 · 0b-ii"]
  B1 --> B2
  C1["6 · 0c-i (spike)"]
  B2 --> D1["7 · 0d-i"] --> D2a["8a · 0d-ii rules"] --> D2["8b · 0d-ii members"]
  A3 --> D1
  A2 --> D3["9 · 0d-iii"]
  C1 --> E2["10 · 0e-ii"]
  D2 --> E2
  E2 --> F["11 · 0e-i + 0f"]
  A3 --> F
  D3 --> F
```

| Constraint                            | Reason                                                                                                                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 to 5 do not merge before #859       | The refusal words, the `cleared` marker and the absence of Undo are Delta 2's. PR 6 encodes none of it, but this plan is stacked on #859, so in practice nothing starts before it |
| 1, then 2, then 3                     | They share `day-shapes.ts`, `actions.ts` (PR 3 widens a `satisfies` there), the schema registry and `program-contract.md`                                                         |
| 4 before 5                            | The shapes encode rules the amendment states. Written the other way round, the ADR describes the code                                                                             |
| 7 before 8, and both before 10        | A fake works over a fixture (F6). A registered case names its action, and that name is checked against the members, so the members must exist                                     |
| 11 last                               | It moves ownership for files the earlier PRs touch, and it checks the others                                                                                                      |
| **Can start on day one, beside PR 1** | PR 4 (docs) and PR 6 (test infrastructure under `apps/web/test/` and `packages/db`). Neither shares a file with PR 1 beyond the changelog directory                               |
| **#859's external review**            | Answered at `138225d8`, with no P0 and no P1, so it gates nothing here any more. A finding that changes PRs 1 to 10 after they merge is a contract change, made before the freeze |
| **Waits on the maintainer**           | Nothing in chunk 0. The starter constant has left it, and both of this plan's questions are answered (§ Open questions)                                                           |

## Decisions this plan makes that the spec leaves open

The spec fixes what each shape means. These are the choices of form it leaves. P3, P5 and P9 were
rewritten by the panel; the log says how.

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                           | Why                                                                                                                                                                                                     | Rejected                                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| P1  | **Origins sit in a block beside `values`, never inside it.** `logged.origins` is a sibling of `logged.values`                                                                                                                                                                                                                                                                                      | `rowValuesSchema` is also the write input (F3). A key the write schema names is a key a client can send. The strip (F4) is what makes "no origin can be claimed by the client" true, and a test pins it | An `origin` on each quantity of `rowValuesSchema`                                                               |
| P2  | **Every new read field is optional, and absent reads as `unknown`** through one exported helper, `originOf`                                                                                                                                                                                                                                                                                        | The resolver must keep compiling until chunk 2 produces origins. The spec asks that a reader tolerates absence (K5)                                                                                     | Required fields now: the resolver and twenty fixtures change in a PR meant to change nothing                    |
| P3  | **`dayPlanSchema` stays strict. One derived schema, `tolerantDayPlanSchema`, is what a consumer of another build's payload parses with.** Producer proofs (`verify/day-plan.ts`, `fakes.test.ts`) keep the strict one. **"Strict" is about members:** an origin or a slot outside its list fails the parse, while a key the schema does not name is still dropped (F4). It is not `z.strictObject` | A producer that emits an origin or a slot this build does not know has a bug, and the strict schema is what catches it. Only a reader of a _later_ build needs tolerance, and it gets it in one place   | Tolerance inside `dayPlanSchema` (this plan's first draft): it would have let the resolver's own mistakes parse |
| P4  | **A fixture whose producer does not exist yet lives in a pending map,** paired with its sources as the FAM-1 maps are, for `DayPlan` and for `ProgramView`                                                                                                                                                                                                                                         | F6, F7, F8. This is the spec's "pending fixture": it moves to the main maps in the PR that passes its Gate B                                                                                            | Adding them to `DAY_PLAN_FIXTURES`: `db:verify` goes red until chunk 2                                          |
| P5  | **PRs 1 to 5 add inputs, results and words, each with a zod schema. A member of an actions object arrives with its fake, in PR 8**                                                                                                                                                                                                                                                                 | F9. A result that is only a TypeScript type cannot be parsed by a second transport (ADR 0010 §4)                                                                                                        | A member with a stub fake that answers `retry`                                                                  |
| P6  | **An un-ticked set reads as `unticked: { values, origins? }`, with no re-tick handle,** and never beside `logged`                                                                                                                                                                                                                                                                                  | K5 names values and origins only. A ✓ after a reload is a new ✓, which revives the entry (`rowWriteSchema`'s docblock), and L5 excepts ids and `client_id`. A handle can be added later                 | Carrying `entryPublicId` and `hiddenAt` now                                                                     |
| P7  | **K9's `amount` is one bounded number, and its meaning comes from the item's type.** The writer checks it                                                                                                                                                                                                                                                                                          | The spec's shape is `{ sets?, amount? }`. An extra in G1a carries no weight, so `fillRowValues`, which requires one on a `weight_reps` item, does not fit                                               | Reusing `rowValuesSchema` for an extra                                                                          |
| P8  | **A constant, a table or a function arrives with its first reader.** K12's "anyone, or owner only" column is a table in the guide; the starter constant and the purge window are chunk 2w's; `decideMove` arrives with the fake that calls it                                                                                                                                                      | At G1 every authority cell is "anyone". A constant with one value and no reader is ceremony (AGENTS.md → "Don't over-abstract")                                                                         | An `ACTION_AUTHORITY` record, a starter constant and a rule function with no caller, all in chunk 0             |
| P9  | **`BODYWEIGHT_SOFT_CHANGE` goes in `bodyweight.ts`; `SURE_GRACE_MS` and `LATE_GRACE_MS` go in a new `soft-notes.ts`.** `FAR_WEIGHT` is not in chunk 0                                                                                                                                                                                                                                              | K8 names `bodyweight.ts` for all of them, but the two graces serve both soft notes and the late ✓ (L6). `FAR_WEIGHT` has no G1a reader                                                                  | All of them in `bodyweight.ts`                                                                                  |
| P10 | **K8's new weigh-in contexts and `WEIGH_INS_MODES` are not in chunk 0**                                                                                                                                                                                                                                                                                                                            | Both are G1b, both feed a CHECK, and a const ships with its CHECK. `BODYWEIGHT_CONTEXTS` is read by the shipped weigh-in form                                                                           | Adding the members now                                                                                          |
| P11 | **On a row write, ADR 0010's `current` is the answer's own `values`.** `rowResultSchema`'s success gains only `applied: false`                                                                                                                                                                                                                                                                     | The success already promises that `values` is the row as it is now stored. A second field holding the same row could disagree with it                                                                   | A new `current` key beside `values`                                                                             |
| P12 | **Three contract-owner answers** (they were this plan's Q1 to Q3): `not_scheduled` joins `PROGRAM_REFUSALS`; setup answers by K13's four-outcome table (PR 3), so a member calling again with another `clientId` gets `{ ok: true, existed: true }` and there is no public `already_member`; a second tap on the starter answers `{ ok: true, existed: true }`                                     | F1. For setup: a state-based success tells a member nothing they do not know, and it is **a G1 rule of that action, not the model** (ID-1 item 3). For the starter: the `newItem` precedent             | A public `already_member` word; a new refusal word for the second tap                                           |

## Who calls what (the members PR 8 adds)

Every member is optional, as `reorderPrograms?` is, so a route that has not wired it hides its
control. "Wires it" is the chunk 2w PR that adds the Server Action and the entry in its contract
object; only an integration step edits a composing page.

| Member           | On                                | Called from (lane)                                                                  | Wires it at Gate B        |
| ---------------- | --------------------------------- | ----------------------------------------------------------------------------------- | ------------------------- |
| `addExtra`       | `DayActions`                      | The day page's "Add an extra" sheet (L)                                             | 2w, `addExtra`'s PR       |
| `removeExtra`    | `DayActions`                      | An extra's Remove (L)                                                               | 2w, the same PR           |
| `restoreExtra`   | `DayActions`                      | Undo after Remove (L)                                                               | 2w, the same PR           |
| `moveWorkout`    | `ProgramActions` and `DayActions` | The Move day and missed-workout sheets (P); the move toast's Move back on a day (L) | 2w, `moveWorkout`'s PR    |
| `changeDays`     | `ProgramActions`                  | The Change days sheet (P)                                                           | 2w, `changeDays`' PR      |
| `copyStarter`    | `ProgramActions` and `DayActions` | The starter screen (O); the not-on-a-program page's "Try the starter" (L)           | 2w, `copyStarter`'s PR    |
| `setupHousehold` | `SetupActions` (new)              | The setup screen (O)                                                                | 2w, `setupHousehold`'s PR |

## PR 1 · 0a-i — value origins and the day shape (K4, K5)

**Scope.** The origin vocabulary, where an origin sits in a day's read, how an un-ticked set reads,
the never-copy mark as a read flag, the tolerant read, one fixture from "a later build", and the
check that ADR 0010's confirmed value can still be added.

| Path                                                   | Change | What and why                                                                                                                                                                                                       |
| ------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/shared/src/program/value-origins.ts`         | NEW    | `VALUE_ORIGINS` (what is stored), `READ_VALUE_ORIGINS` (stored plus `unknown`), their schemas and `keyBySelf` maps, `valueOriginsSchema`, and `originOf`                                                           |
| `packages/shared/src/program/pieces.ts`                | EDIT   | Export `MAX_QUANTITIES` (it is module-private today, and the origins list needs the same bound)                                                                                                                    |
| `packages/shared/src/program/day-shapes.ts`            | EDIT   | `dayRowSchema`: `logged.origins` (optional), `unticked` (optional), and a refinement that refuses a row with both. `tolerantDayPlanSchema` and its type. `rowWriteSchema` and `rowAmendSchema` are **not** touched |
| `packages/shared/src/program/index.ts`                 | EDIT   | `export * from './value-origins'`                                                                                                                                                                                  |
| `packages/shared/src/program/fixtures/later-build.ts`  | NEW    | `LATER_BUILD_DAY_WIRE` (typed `unknown`) and `laterBuildDayAsRead`. **Its permanent home:** no producer ever makes it, so it is never pending and never joins `DAY_PLAN_FIXTURES`                                  |
| `packages/shared/src/program/fixtures/index.ts`        | EDIT   | Re-export the two names                                                                                                                                                                                            |
| `packages/shared/src/program/value-origins.test.ts`    | NEW    | Tests 1 to 4 and 7 to 9 below                                                                                                                                                                                      |
| `packages/shared/src/program/tolerant-read.test.ts`    | NEW    | Tests 5 and 6 below                                                                                                                                                                                                |
| `packages/shared/src/program/owed.test.ts`             | EDIT   | The contract owner's `it.todo` lines (below)                                                                                                                                                                       |
| `packages/db/src/writers/day/owed.test.ts`             | EDIT   | The writers' and the resolver's `it.todo` lines (below). That file is where writer lines live, so they are not kept in the contract's list                                                                         |
| `apps/web/app/design/program/contract-exports.test.ts` | EDIT   | `ValueOrigins`, `ReadValueOrigin`, `originOf` and `tolerantDayPlanSchema` import from the root barrel, and `DayRow['logged']` may carry `origins` (a type test must live where `tsc` reads it)                     |
| `docs/features/program-contract.md`, `day-writers.md`  | EDIT   | Files rows and four invariants (below); one line in `day-writers.md` for its `owed.test.ts`                                                                                                                        |
| `docs/changelog/<date>-<branch>.md`                    | NEW    | The fragment `status:check` asks for                                                                                                                                                                               |

**The shapes.**

```ts
// value-origins.ts
/** What a G1 writer may STORE. Chunk 1 (a)'s member CHECK is pinned to this list, both ways. */
export const VALUE_ORIGINS = ['typed', 'copied', 'prescribed', 'last'] as const;
export const valueOriginSchema = z.enum(VALUE_ORIGINS);
export const VALUE_ORIGIN = keyBySelf(VALUE_ORIGINS);

/** How an origin READS. `unknown` is a NULL column. Never stored. Strict: no other word parses. */
export const READ_VALUE_ORIGINS = [...VALUE_ORIGINS, 'unknown'] as const;
export const READ_VALUE_ORIGIN = keyBySelf(READ_VALUE_ORIGINS);
export const readValueOriginSchema = z.enum(READ_VALUE_ORIGINS);

/** `set` is K4's `origin_set`: the set a `copied` value came from. Display only, one hop (L4). */
const originSchema = z.object({ origin: readValueOriginSchema, set: setNumberSchema.optional() });

export const valueOriginsSchema = z.object({
  reps: originSchema.optional(),
  quantities: z
    .array(originSchema.extend({ slot: quantitySlotSchema, noCopy: z.literal(true).optional() }))
    .max(MAX_QUANTITIES),
});

/** The origin of a row's reps, or of its quantity in `slot`. Absent, at any level, reads `unknown`. */
export function originOf(
  origins: ValueOrigins | undefined,
  of: 'reps' | QuantitySlot,
): ReadValueOrigin;
```

```ts
// day-shapes.ts, dayRowSchema
z.object({
  set: setNumberSchema,
  previous: rowValuesSchema.nullable(),
  logged: z
    .object({
      entryPublicId: lowerCaseUuidSchema,
      values: rowValuesSchema,
      prescribedText: prescribedTextSchema,
      origins: valueOriginsSchema.optional(), // absent: nothing stored for this row, or not produced yet
    })
    .nullable(),
  /** Only where `logged` is null, on a writable day, for a set that was un-ticked (K5, L5). */
  unticked: z
    .object({ values: rowValuesSchema, origins: valueOriginsSchema.optional() })
    .optional(),
}).refine((row) => row.logged === null || row.unticked === undefined);

/**
 * What a consumer of ANOTHER build's payload parses with. It builds a normalised COPY of the raw
 * value (the input is never mutated), with two repairs at any depth: a quantity whose `slot` is not
 * a `QuantitySlot` is left out of its list, and an `origin` that is not a `ReadValueOrigin` becomes
 * `unknown`. The copy is then parsed by `dayPlanSchema` itself, so there is one set of member rules,
 * and an unnamed key is dropped by zod as always. Its output type is `DayPlan`.
 */
export const tolerantDayPlanSchema = z.preprocess(withoutALaterBuildsMembers, dayPlanSchema);
```

- `noCopy` is on a quantity only, `true` or absent (F5). No G1a writer sets it; the field is in the
  freeze because its column arrives in migration (a).
- `set` carries no refinement tying it to `copied`: it is a display hint.
- **"Strict" means strict about members, not about keys.** `dayPlanSchema` fails on an origin or a
  slot outside its list. It still drops a key it does not name, as every shape here does (F4). It
  is not a `z.strictObject`, and the tolerant schema drops the same keys.
- **The repair never mutates its input.** The fixtures are deep-frozen, and a caller may still hold
  the payload. It normalises a copy and hands that copy to `dayPlanSchema`.
- The repair goes by key name. PR 2's walker holds those names to one meaning (its item 8), because
  the walker arrives there.
- `LATER_BUILD_DAY_WIRE` starts from a day built from the fixture world through `build.ts:edit`, as
  the other fixtures that are not prototype states are. A world cannot hold a later build's member,
  so three keys are then added to a `structuredClone` of that day: one origin spelled
  `origin_from_a_later_build`, one quantity in the slot `slot_from_a_later_build`, and a `revision`
  beside one logged value and one target. The names are deliberately not G1b's (`load`, `added`).
- `laterBuildDayAsRead` is **written out independently**, from the same day: the origin as
  `unknown`, no quantity in the unknown slot, no `revision`. It is never the output of the schema
  under test.

**Invariants added to the guide.** An origin is never taken from a write. `dayPlanSchema` is strict
and producers are proved against it. A consumer of another build parses with
`tolerantDayPlanSchema`. **And no writer may read absence as removal:** a tolerant reader can be
missing a value the server holds, so a write that sends back what it read must never be taken to
delete what it left out. Every G1 write names what it changes (a ✓, an amend, an un-tick), and a
later write that sends a whole row owes this rule a check.

**Tests.**

1. The stored list is pinned once, by literal. `unknown` is not in it and is in the read list.
2. `readValueOriginSchema` takes each of its members and refuses any other word.
3. **No origin from a write:** `rowWriteSchema` and `rowAmendSchema` each parse a payload carrying
   an origin at three depths (an `origins` block at the top, one inside `values`, and `origin`,
   `set` and `noCopy` on a quantity) and return none of them. **Control, at each of the three
   depths:** the same payload through a `z.looseObject` at that depth keeps the key.
4. **ADR 0010 §5 is not foreclosed, on the concrete shapes:** an untouched ✓ parses as
   `values: { quantities: [] }`, with no `reps` key and an **empty list, never an omitted one**
   (`rowValuesSchema` requires the array, and a payload without it is refused); a `confirmed`
   block beside `values`, and a `revision` beside a logged value and beside `target`, each parse
   and are dropped. **The registry-wide half is PR 2's** (its item 7: no schema names `confirmed`
   or `revision`), because the registry and the walker arrive there. This PR needs neither.
5. **The later build:** `dayPlanSchema` refuses `LATER_BUILD_DAY_WIRE`.
   `tolerantDayPlanSchema.parse` of it deep-equals `laterBuildDayAsRead`, which itself round-trips
   through the strict schema. The wire value is deep-frozen, and equals a clone taken before the
   parse: the repair worked on a copy.
6. **The repair keeps what it should:** for **every** member of `QUANTITY_SLOT_CODES`, a quantity
   in that slot survives `tolerantDayPlanSchema` unchanged; for every member of
   `READ_VALUE_ORIGINS`, so does that origin. A repair that dropped a real slot fails here by name.
7. `originOf`, one case for each branch: no `origins`; `reps` present; `reps` absent; a slot
   present; a slot absent.
8. `noCopy: false` is refused.
9. A row with both `logged` and `unticked` is refused; either alone parses.
10. `fixtures.test.ts`, unchanged: all twenty FAM-1 day fixtures still round-trip.

**Owed.** In `program/owed.test.ts`: (1a) the origin CHECK is pinned to `VALUE_ORIGINS` both ways.
In `writers/day/owed.test.ts`: (2) the row writer stores an origin it recomputed, and a mutation
that stores `typed` everywhere turns L3's table red; (2) an un-ticked set's values and origins
survive a reload; (2) the resolver emits `noCopy` only as `true`, mapping a stored `false` or NULL
to absent; (2) each pending fixture's producer proof deep-equals it under the strict schema.

**Importers of what changes:** `dayPlanSchema` and `DayRow` are read by `apps/web/components/day/*`
(lane L), the resolver, `verify/day-plan.ts`, `fakes.ts` and `fixtures/build.ts`. Every addition is
optional, so none changes here. **Mutation patches:** none added. Patch 143 (F19) does not touch a
file this PR edits.

**It must not foreclose:** a `confirmed` block and a `revision` (test 4); a second weight column in
G1b, whose origin and mark are already keyed by slot; a later origin member, which an older reader
shows as `unknown`; `basis` beside `kind`, which is decided before chunk 7 (b).

## Amendment (2026-12-01): where the write schemas live

_Contract owner, in #876 (PR 2); the sequencing thread raised no objection, on two conditions this
block and #876 meet. Roadmap alignment: advances `BETA1-G1` chunk 0; changes no shape, only the
module a shape is exported from._

**What changed.** PR 2's six write schemas, in the root barrel, cost every program and day route
480–612 B of client JavaScript: the difference between PR 2's two heads, the first with them in the
barrel and the last with them on the subpath (CI runs 46667906236 and 46676049891). `/` and
`/privacy` did not move. Net, PR 2 adds about 0.4 KiB per program and day route on the subpath,
against about 0.8–1.0 KiB had the schemas stayed in the barrel (each run against #877's, which
touches no shared code). A zod schema is built at module scope and is not tree-shaken, so the
barrel's cost is paid on every route that imports it; that is the lesson PR 1 took for the tolerant
reader (#865, ~600 B). So:

_Corrected 2026-12-01: this block first said "+3.0 to +3.2 KiB on every program and day route, and
+739 B on `/` and `/privacy`". That was the bundle step's delta against `.github/bundle-baseline.json`,
which lags `main`; a PR that touches no shared code (#877) showed about 2.4 KiB of the same delta.
The decision stood on the corrected figure (sequencing thread, informed the same day)._

- **Types come from the root barrel** (`@mat-plan/shared`), as `export type`, which costs nothing.
- **A write's input and result schemas come from `@mat-plan/shared/program/writes`**
  (`packages/shared/src/program/writes.ts`): what a Server Action, a fake or a later transport
  parses with.
- **Read shapes stay in the barrel** (`dayPlanSchema`, `dayExtraSchema`, `programViewSchema`, …).
- **A client component that really parses on the client may import the subpath explicitly**, as
  `row-values.ts` parses `rowValuesSchema` before a ✓. Allowed, not forbidden; the import pins hold
  only the barrel to it.
- **The proofs reach the subpath:** the registry lists its schemas, `read-shapes.test.ts` walks it
  with the barrel and fails on a `./program/*` subpath it does not list, the id-case table is the
  registry's, and `control-chars.test.ts` now discovers every registered input that takes text,
  with a control for a moved write that gains one. `read-shapes.test.ts` also keeps every
  registered input and result off the root barrel, except a frozen list of FAM-1's
  ([tech-debt](../tech-debt.md)).

| Superseded passage                                                                                                         | Now                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR 2's file table, row `day-shapes.ts`: "`addExtraSchema`, `removeExtraSchema`, `restoreExtraSchema`, `extraResultSchema`" | Those four are in `program/writes.ts`; `day-shapes.ts` keeps `dayExtraSchema`, `dayPlanSchema.extras` and `rowResultSchema`'s `applied`                                                             |
| PR 2's file table, row `program-shapes.ts`: "`copyStarterSchema` … and `copyStarterResultSchema`"                          | Both are in `program/writes.ts`                                                                                                                                                                     |
| PR 2's code block, "`// day-shapes.ts`" and "`// program-shapes.ts`"                                                       | The extras' writes and the starter's are `program/writes.ts`; the shapes themselves are as written                                                                                                  |
| PR 3's file table, row `setup-shapes.ts` ("`setupHouseholdSchema`; `SETUP_REF…`"), and row `index.ts`: "Two export lines"  | `setupHouseholdSchema` and `setupResultSchema` are exported from `/program/writes`; the barrel takes their types and the plain constants; `householdNameSchema` follows the client-parse rule above |
| PR 5's "**Inputs:** `moveWorkoutSchema` … and `changeDaysSchema`" and "**Results, as zod schemas.**"                       | All four schemas are exported from `/program/writes`; their types from the barrel                                                                                                                   |

No PR is added, and none changes size.

## Amendment (2026-12-01): the sequencing thread's rulings on #876

_The sequencing thread, on PR 2's open calls. No list gains a value, so the spec needs no Delta;
this block is the note against spec P2 and K12, which list no word for the first._

| Superseded or silent passage                                                    | Now                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR 8, `decideMove`'s order: "3. Then the refusals, in P2's order: `started`, …" | A move past `MOVE_AHEAD_DAYS` answers `invalid`, checked with the input, before steps 1 to 3: transport, then `invalid`, then `started` … `limit_reached`. RG47 gains `invalid` with `started`                                                                |
| Spec K9, "`{ …, sets?, amount? }`" (what `amount` means)                        | Per type, in `dayExtraSchema`'s docblock: whole reps for `reps` and `weight_reps` (the load is G1b's `weight`), seconds for `time_sets`, a distance; `duration` (seconds) and `count` (a whole count) as one value with `sets: 1`; `unit` is the amount's own |

## Amendment (2026-12-03): PR 3 as built

_Contract owner, in PR 3 (0a-iii). Roadmap alignment (2026-12-03): advances `BETA1-G1` chunk 0;
keeps `INVITE-1`, G2's in-app invites and `ID-1` keep-open item 3 open (`joined` is reserved, and
setup's input names no household); ADR 0010 §2 checked: `joined` is an additive optional field;
§5 and §6 checked for the setup rows below. Checked against the private roadmap; nothing to add
here._

| Superseded or silent passage                                                                                              | Now                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P8: "the starter constant … chunk 2w's"                                                                                   | **`STARTER_SLUGS` arrives in PR 3** (`program/program-shapes.ts`: the `as const` list and `STARTER_SLUG`, one member, `daily_five`; `starterSlugSchema` on `/program/writes`, a write's parser). **Its first reader is migration (e)'s member CHECK** ([chunk 1 plan](./beta1-g1-chunk-1-migrations.md), (e), which waits for it on `main`). The Daily Five's `World` and `copyStarter`'s optional slug stay chunk 2w's                                                                                                                                                                                                                                                                                                       |
| PR 3's code block: `setupResultSchema`'s success `{ ok: true, existed }`                                                  | It also carries **`joined`, an optional boolean that no G1 writer sets** (spec § Delta 4, which postdates this plan's PR 3). Its docblock carries K13's whole table, the reserved row included                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| PR 3's file table, row `setup-shapes.ts`: "`HOUSEHOLD_NAME_MAX = 60`"                                                     | **Re-exported zod-free by `@mat-plan/shared/values`**, with `SETUP_PUBLIC_REFUSAL(S)`, `SetupPublicRefusal` and `HOUSEHOLD_DEFAULT_NAME` (moved from `enums.ts` to `values.ts`, re-exported by `enums.ts`), because lane O's setup screen is a client component that reads the limit, prefills the name and routes on the public words ([lane O's plan](./beta1-g1-5a-onboarding-and-ops.md), A3)                                                                                                                                                                                                                                                                                                                             |
| PR 3's file table, row `setup-shapes.ts`, after § Amendment (2026-12-01)                                                  | `setup-shapes.ts` is **zod-free**: the two lists, their `keyBySelf` maps and `publicSetupRefusal`. `householdNameSchema`, `setupHouseholdSchema` and `setupResultSchema` are on `/program/writes`. `SETUP_REFUSALS` has no zod enum: it is never on the wire and nothing parses it (P8); the public list's enum is inside `setupResultSchema`                                                                                                                                                                                                                                                                                                                                                                                 |
| PR 3's code block: `clientId: uuidSchema`                                                                                 | `lowerCaseUuidSchema`, as every contract id is (C25); the id-case proof holds it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| PR 2's id-case check "reaches the write schemas on the `/program/writes` subpath"                                         | Held to every subpath schema except a **named set that takes no id** (`TAKES_NO_ID`: the household name, setup's result and the starter slug), each checked to take none and to exist; the detector has positive controls                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| K13's reserved row, `{ ok: true, existed: false, joined: true }` (spec § Delta 4)                                         | **A forward note, not a change:** a client that routes on `existed` alone (lane O's setup screen, by design at G1) would send a joiner down the new-household path. Whichever PR builds the join (`INVITE-1`, G2) changes that routing or that row; `setupResultSchema`'s docblock says so                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| PR 3, "the retry is found by `used_client_id` before any membership is looked at"                                         | **Scoped:** the replay lookup is `used_client_id` on a consumed admission whose household is **among the caller's memberships** (ADR 0010 §5, the spec's replay row), and it runs before the member-calling-again branch. A `clientId` another household used is not a replay. Both are `program/owed.test.ts` lines                                                                                                                                                                                                                                                                                                                                                                                                          |
| PR 2's file table, row `program-shapes.ts`: "the slug and its `starterSlugSchema` arrive in chunk 2w with the constant"   | The list and its schema arrive here (row P8 above); the slug key on `copyStarterSchema` is still chunk 2w's                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Silent: a `clientId` another household's setup used, from an adult who is not a member and holds a valid create admission | **`not_found`**, nothing written, the admission still unused: ADR 0010 §6's answer for another household's id, and the row writers' for a reused `client_id` (`log-row.ts`). `invalid` would mark the name field, and `retry` invites the same id again. **The setup screen owes the other half: after `not_found` it never resends that `clientId`** (keyed by it, or a full load); asked of the onboarding lane through the board. Checked against ADR 0010 §5 (the lookup stays scoped; nothing of the other household is returned) and §6. No list changes. Owed by chunk 2w's setup writer, one line per caller state, the unique-violation race included. K13 is silent: PR 11's freeze item 4 carries it into the spec |

No PR is added, and none changes size.

## PR 2 · 0a-ii — extras, the starter's input, the refusal words, the read-shape proof (K9, K11, K12)

**Scope.** What `addExtra`, `removeExtra`, `restoreExtra` and `copyStarter` take and answer, each
with a result schema; how an extra reads on a day; a replayed ✓'s `applied: false`; the six refusal
words; the proof that no read or result shape carries `movedBy` or `clientId`; and the
registry-wide checks PR 1 could not make without the registry. No member (P5).

| Path                                                       | Change | What and why                                                                                                                                                                                                                                       |
| ---------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/src/program/actions.ts`                   | EDIT   | `PROGRAM_REFUSALS` gains `not_scheduled`, `already_on_day`, `past_day`, `started`, `out_of_window`, `moved_home`, appended after `retry`. **Its docblock is the one home for what each word means;** the guide links to it and restates nothing    |
| `packages/shared/src/program/pieces.ts`                    | EDIT   | Export `quantityValueSchema` (module-private today), for an extra's `amount`                                                                                                                                                                       |
| `packages/shared/src/program/day-shapes.ts`                | EDIT   | `addExtraSchema`, `removeExtraSchema`, `restoreExtraSchema`, `extraResultSchema`, `dayExtraSchema`, `dayPlanSchema.extras` (optional). `rowResultSchema`'s success gains `applied: z.literal(false).optional()` (P11). `ROW_REFUSALS` is unchanged |
| `packages/shared/src/program/program-shapes.ts`            | EDIT   | `copyStarterSchema` (`{ clientId }`: G1 has one starter, so the input names none; the slug and its `starterSlugSchema` arrive in chunk 2w with the constant) and `copyStarterResultSchema`                                                         |
| `packages/shared/src/test-support/contract-schemas.ts`     | NEW    | **The one registry:** every schema the contract exports, classed READ, INPUT or RESULT, each with an input it accepts. The read-shape proof, the id-case table and the strip test all read it                                                      |
| `packages/shared/src/test-support/deep-keys.ts`            | NEW    | **The one deep walker:** the property names of a JSON Schema at any depth (through `properties`, `items`, `anyOf` and `oneOf`), and the keys of a value at any depth                                                                               |
| `packages/shared/src/program/read-shapes.test.ts`          | NEW    | The read-shape proof (below)                                                                                                                                                                                                                       |
| `packages/shared/src/program/extras.test.ts`               | NEW    | The extras' and the starter's input tests (below)                                                                                                                                                                                                  |
| `packages/shared/src/program/id-case.test.ts`              | EDIT   | `READS_AN_ID` is built from the registry's INPUT rows, so the four new inputs are in it; its source scan for a second uuid validator widens to the new files                                                                                       |
| `packages/shared/src/program/shapes.test.ts`               | EDIT   | The pinned `PROGRAM_REFUSALS` list grows by six; `rowResultSchema` takes `applied: false` and refuses `applied: true`                                                                                                                              |
| `apps/web/components/program-builder/builder-text.test.ts` | EDIT   | Lane P's pin (F10) gains six lines, each the default words until chunk 4a writes its own                                                                                                                                                           |
| `apps/web/app/design/program/contract-exports.test.ts`     | EDIT   | The new types import from the root barrel                                                                                                                                                                                                          |
| `docs/features/program-contract.md`                        | EDIT   | `owns:` gains the two `test-support` files. K12's authority column as a table (P8). The invariant "a read or a result carries no `movedBy` and no `clientId`"                                                                                      |
| `docs/features/program-builder.md`                         | EDIT   | One line: the pinned list grew (`guides:check` asks for the guide when a file under `components/program-builder/` changes)                                                                                                                         |

⚠️ Superseded 2026-12-01 — see § Amendment (2026-12-01): where the write schemas live. (rows `day-shapes.ts` and `program-shapes.ts`)

⚠️ Superseded 2026-12-01 — see § Amendment (2026-12-01): where the write schemas live.

**The shapes.**

```ts
// day-shapes.ts
/** One item, logged to today outside any program (K9). */
export const addExtraSchema = z
  .object({
    clientId: lowerCaseUuidSchema, // one attempt; the entry's client_id (UNIQUE)
    profilePublicId: lowerCaseUuidSchema,
    day: isoDaySchema,
    itemPublicId: lowerCaseUuidSchema,
    sets: setNumberSchema.optional(),
    amount: quantityValueSchema.optional(), // reps, seconds or distance, by the item's type (P7)
  })
  .refine((extra) => (extra.sets === undefined) === (extra.amount === undefined)); // both, or a plain ✓

/**
 * Un-tick's three fields and a `clientId` (K9, K12: each new write carries one). Recognised by
 * state at G1, as un-tick is. The answer carries the `hiddenAt` it was hidden at.
 */
export const removeExtraSchema = rowUntickSchema.extend({ clientId: lowerCaseUuidSchema });

/** Undo of a Remove: the same four fields. Recognised by state, as a re-tick is. */
export const restoreExtraSchema = rowUntickSchema.extend({ clientId: lowerCaseUuidSchema });

/** An extra as a day lists it: an item's own display fields, `supervision` included, and what was logged. */
export const dayExtraSchema = dayItemSchema
  .pick({ itemPublicId: true, name: true, trackingType: true, supervision: true, unit: true })
  .extend({
    entryPublicId: lowerCaseUuidSchema,
    sets: setNumberSchema.nullable(),
    amount: quantityValueSchema.nullable(),
  });

/** What all three extra writes answer. Its own schema: an extra has no `RowValues`. */
export const extraResultSchema = z.discriminatedUnion('ok', [
  dayExtraSchema
    .pick({ entryPublicId: true, sets: true, amount: true, unit: true })
    .extend({ ok: z.literal(true), hiddenAt: hiddenAtSchema.optional() }),
  z.object({ ok: z.literal(false), reason: rowRefusalSchema }),
]);
```

```ts
// program-shapes.ts
export const copyStarterSchema = z.object({ clientId: lowerCaseUuidSchema }); // the new program's client_id
/** `existed`: the household already has a live copy, made by another attempt (P12; the `newItem` precedent). */
export const copyStarterResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), programPublicId: lowerCaseUuidSchema, existed: z.boolean() }),
  z.object({ ok: z.literal(false), reason: programRefusalSchema }),
]);
```

**Why `restoreExtra` exists.** The spec has Undo restore a removed extra, and the only restore the
contract has is `retickRow`. The row writers find their entry through one predicate for a program
row (F12), which an extra is not. Widening that predicate to reach entries outside a prescription
would loosen a pin that sixteen `db:mutations` patches name (121 and 170 among them). So an extra
gets its own restore, its own lookup in chunk 2w, and its own result. The spec's K9, L11 and replay
table say so since Delta 2 (§ What #859 carries).

**What an extra write refuses.** Row words only; `ROW_REFUSALS` gains none.

| Case                                                                                        | Answer                                                                   |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `addExtra` for a day that is not today                                                      | `closed_day`                                                             |
| `removeExtra` or `restoreExtra` outside the writable window                                 | `closed_day`                                                             |
| Any of the three for an archived athlete                                                    | `closed_day`, as the row writer answers (`log-row.ts`)                   |
| An unknown item, another household's, or an entry that is not this athlete's extra that day | `not_found`                                                              |
| A `check` item sent with an amount                                                          | `bad_value`                                                              |
| One of `sets` and `amount` alone, or anything else the schema refuses                       | `bad_value` (contract invariant 29: a row action's word)                 |
| `addExtra` for an athlete on no program that day                                            | `not_scheduled` (K9). The not-on-a-program page offers no "Add an extra" |

**Replays.** `addExtra`: the entry's `client_id`, the stored entry. `removeExtra`: by state, the
token it was hidden at. `restoreExtra`: by state, the entry as it is. The two state-based writes
carry a `clientId`, and G1 neither stores it nor looks it up; ADR 0010 §5 owes both the kept ids it
owes un-tick and re-tick (PR 4).

**The refusal words.** The order a move checks them in is `decideMove`'s (PR 8).

| Word             | Answered by                      | Spec                    |
| ---------------- | -------------------------------- | ----------------------- |
| `started`        | `moveWorkout`                    | P2, RG19, RG38          |
| `out_of_window`  | `moveWorkout`                    | P3, RG44                |
| `past_day`       | `moveWorkout`                    | P2, RG44                |
| `not_scheduled`  | `moveWorkout` (a move home)      | P2, RG45 (P12)          |
| `already_on_day` | `moveWorkout`, `changeDays`      | P2, P3, § Occurrences   |
| `moved_home`     | `moveWorkout` (a replay)         | § Replay contract, RG40 |
| `limit_reached`  | `moveWorkout` (already a member) | P3                      |

Not added, and held out by the pinned list: `reason_required`, `undo_expired`, `changed_elsewhere`,
`logged_after` (Delta 2).

**Tests.**

- `extras.test.ts`: `addExtraSchema` takes both of `sets` and `amount` or neither, and refuses one
  alone; `removeExtraSchema` and `restoreExtraSchema` are each `rowUntickSchema`'s three fields plus
  `clientId`, and each refuses a payload without it; `dayExtraSchema` keeps `supervision` and drops
  a `target`; `extraResultSchema` takes each `ROW_REFUSALS` word. **Two proofs that an extra's
  result is its own:** a valid extra success sent with a stray `values` parses, and the result has
  no `values` (zod strips the key, F4; the schema does not refuse it); and a plain `RowResult`
  success, with `entryPublicId` and `values` but no `sets`, `amount` or `unit`, is **refused**, so
  a row's result cannot stand in for an extra's. `copyStarterSchema`'s keys are exactly `clientId`;
  a `TransportRefusal` parses as an extra result and as a starter result.
- `read-shapes.test.ts`, **the omission proof:**
  1. Every export of `program/index.ts` and `setup-shapes.ts` whose name ends in `Schema` is in the
     registry, as a READ, an INPUT or a RESULT. An export in none fails the test.
  2. For each READ and each RESULT, the walker's names for
     `z.toJSONSchema(schema, { io: 'input' })` include neither `movedBy` nor `clientId`.
  3. **The walker reaches depth:** for `dayPlanSchema` it finds `entryPublicId` (under a nullable
     object, inside three arrays) and `prescribedText`; for `rowResultSchema` it finds `hiddenAt`
     (inside a `oneOf`). A walker that stopped at `anyOf` or `oneOf` fails here.
  4. No fixture, in the FAM-1 maps or `laterBuildDayAsRead`, has either key at any depth.
  5. A day payload with `movedBy` and `clientId` on a workout parses, and the result has neither.
  6. **Control:** a local schema with `clientId` on a **nullable object inside an array** is caught.
  7. **ADR 0010 §5, registry-wide** (moved here from PR 1): no schema in the registry, of any
     class, has a key named `confirmed` or `revision`. PR 1 proves both are dropped today; this
     proves neither name is taken.
  8. **The tolerant repair's key names have one meaning:** every `slot` and every `origin` property
     under `dayPlanSchema` is the quantity slot's or the origin's enum.
  9. **The wrapper hides nothing:** `tolerantDayPlanSchema` is registered as a READ, and the
     walker's names for it equal `dayPlanSchema`'s. A `z.preprocess` converts as its inner schema
     (§ Assumptions A3).

  `workoutDraftSchema` is registered as an INPUT that is also loaded. Its `workoutClientId` and
  `prescriptionClientId` are the editor's own stable keys (ADR 0007 Amendment 3), and the registry
  says so beside the entry.

**Importers of what changes:** `ProgramRefusal` is read by `fakes.ts`, `builder-text.ts`,
`apps/web/app/programs/actions.ts` and `lib/dal/program/writes.ts:ProgramAnswer`. A search found no
exhaustive `Record` or `satisfies` over it; `pnpm typecheck` is the proof (§ A8). **Mutation
patches:** none added. **Patch 143 (F19) patches `program-shapes.ts`,** which this PR edits about
four hundred lines below the patch's hunk; CI's `mutations` job proves it still applies, and a
failure there is this PR's to fix.

**It must not foreclose:** PR 5's move fields, which the walker binds the day they are added; a unit
on an extra; a second starter (an optional `starterSlug`); an owner-only action (P8); `API-1`'s
`forbidden` and `unauthenticated`, which ADR 0010 §6 keeps out of both lists.

## PR 3 · 0a-iii — household setup's shapes and the soft-note constants (K13, K8)

⚠️ Superseded 2026-12-01 — see § Amendment (2026-12-01): where the write schemas live. (rows `setup-shapes.ts` and `index.ts`) Changed again 2026-12-03 — see § Amendment (2026-12-03): PR 3 as built.

| Path                                                                         | Change | What and why                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/src/setup-shapes.ts`                                        | NEW    | `HOUSEHOLD_NAME_MAX = 60`; `householdNameSchema = shortTextSchema(HOUSEHOLD_NAME_MAX)` (K13's rule is `pieces.ts:shortTextSchema`'s); `setupHouseholdSchema`; `SETUP_REFUSALS`; `SETUP_PUBLIC_REFUSALS`; `publicSetupRefusal`; `setupResultSchema`; `SetupResult` |
| `packages/shared/src/soft-notes.ts`                                          | NEW    | `SURE_GRACE_MS = 1000`, `LATE_GRACE_MS = 700` (P9)                                                                                                                                                                                                                |
| `packages/shared/src/bodyweight.ts`                                          | EDIT   | `BODYWEIGHT_SOFT_CHANGE = 0.08`, beside `BODYWEIGHT_BOUNDS`. No new context and no mode (P10)                                                                                                                                                                     |
| `packages/shared/src/program/actions.ts`                                     | EDIT   | `TRANSPORT_REFUSALS`' `satisfies` widens to `ProgramRefusal & RowRefusal & SetupPublicRefusal`, so one transport refusal is a valid answer to every action (F2)                                                                                                   |
| `packages/shared/src/index.ts`                                               | EDIT   | Two export lines                                                                                                                                                                                                                                                  |
| `packages/shared/src/test-support/contract-schemas.ts`                       | EDIT   | `setupHouseholdSchema` as an INPUT and `setupResultSchema` as a RESULT, so PR 2's proof and the id-case table cover them                                                                                                                                          |
| `packages/shared/src/program/control-chars.test.ts`, `visible-names.test.ts` | EDIT   | The household name joins each table: a control character is refused, and so is a name of only invisible characters (F26)                                                                                                                                          |
| `packages/shared/src/setup-shapes.test.ts`, `soft-notes.test.ts`             | NEW    | Below; each constant pinned once, by literal                                                                                                                                                                                                                      |
| `docs/features/program-contract.md`                                          | EDIT   | `owns:` gains `setup-shapes.ts`, `soft-notes.ts` and `bodyweight.ts`, none of which a guide owns today                                                                                                                                                            |

```ts
export const setupHouseholdSchema = z.object({ clientId: uuidSchema, name: householdNameSchema });
/** The writer's own answer, and a Sentry tag with no email and no id (O1). Never sent to a client. */
export const SETUP_REFUSALS = ['no_admission', 'admission_used', 'admission_expired'] as const;
/** What a client sees. The three admission words are one outcome: "not linked yet". */
export const SETUP_PUBLIC_REFUSALS = ['not_linked', 'invalid', 'not_found', 'retry'] as const;
export function publicSetupRefusal(reason: SetupRefusal): SetupPublicRefusal;
/**
 * K13's four outcomes. `existed` is true when the household already existed INDEPENDENTLY of this
 * attempt: a member calling again with another `clientId`. It is false for the first setup that
 * commits AND for a retry with the same `clientId`, which answers the identical first result.
 */
export const setupResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), existed: z.boolean() }),
  z.object({ ok: z.literal(false), reason: z.enum(SETUP_PUBLIC_REFUSALS) }),
]);
export type SetupResult = z.infer<typeof setupResultSchema>;
```

**Setup's outcomes are K13's four-outcome table,** carried here unchanged:

| Request                                        | Answer                                                                     |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| The first setup that commits                   | `{ ok: true, existed: false }`, one household made                         |
| A retry with the same `clientId`               | The identical first result (`existed: false`); nothing is made             |
| A member calling again with another `clientId` | `{ ok: true, existed: true }`; nothing is made                             |
| Two concurrent submits                         | One household. Each answers by the rows above once the first has committed |

**The same-id check runs first,** so a retry never turns into `existed: true`. A schema cannot hold
that order; the writer does. So `program/owed.test.ts` gains, for chunk 2w's setup PR: the retry is
found by `used_client_id` before any membership is looked at; and **both double-submit vectors,**
on a real Postgres: two submits with one `clientId` (the identical result, `existed: false`, both
times) and two with different ones (one `existed: false`, one `existed: true`, one household). PR
8's setup fake follows the same table, the same id first.

**The two graces, beside the double-tap window.** `soft-notes.ts`'s docblock points at
`TICK_DOUBLE_TAP_MS` (F22) and states the order: **the double-tap window is judged first.** A tap
inside 300 ms of the tap before it is dropped before anything else, as today, and a grace is only
ever judged on a tap that survived it. The three answer different questions and none replaces
another. Lane L's plan for L6 and L13 confirms the order against `use-row.ts`.

**Tests:** the name takes 60 characters and refuses 61 and a blank; `setupHouseholdSchema`'s keys
are exactly `clientId` and `name` (no email, no household id: the email is read from Clerk on the
server, K13); `publicSetupRefusal` maps every member of `SETUP_REFUSALS` to `not_linked`, and its
return type cannot hold an admission word; a `TransportRefusal` parses as a setup result; a success
without `existed` is refused, and both of its values parse (which request gets which is the
writer's, above).

**It must not foreclose:** ID-1 (no field ties a login to a profile, and the input names no
household); `INVITE-1` (the waitlist's email is not this shape); an in-app invite at G2.

**Left to chunk 2w:** the purge window (30 days), which is the correction's own constant in
`packages/db`, and how long an admission lasts, which the spec does not state.

## PR 4 · 0b-i — the two ADRs, the fold's diagram, the personal name (docs only)

- **`docs/decisions/0007-scheduling-model.md`, Amendment 6,** written from the spec's § Workout
  occurrences and § The way back, and saying nothing they do not: dated weekday rows; a move as a
  stored fact with an occurrence key; the fold; `workoutDueOn` with both branches and their
  live-parent conjuncts; the one lock domain and its two modes; the way back; the settle invariant,
  with no mechanism (it tells the snapshot of a day's due set from the final verdict, and keeps
  decision 5's rule that an excused day needs a reason until `MOT-1` amends it); what is kept
  across G2's first day. It marks decisions 1 and 5 with a pointer,
  as the earlier amendments do. The non-overlap paragraph is written for both outcomes of chunk 1's
  probe. **It ends with the signature line the earlier amendments carry:** signed by the maintainer
  by merging the PR.
- **`docs/decisions/0010-api-transports.md`, a `## Delta <date>` block at the top,** dated the day
  the PR is written:
  - the replay table as G1's contract, with the RG id that is each row's case. Setup's row is
    K13's four-outcome table: the same-id check runs first, and the lookup is worded "an admission
    whose household is among the caller's memberships";
  - the bound for a schedule write that changes nothing: it stores nothing, so its retry after an
    intervening change is a new request (RG46);
  - three rules for a later out-of-order transport (a confirmation keeps the value it showed, with
    RG34; a soft note never becomes a late refusal; work shown as due is not dropped by a later
    schedule edit);
  - **where each new action sits in §1's table:** `addExtra`, `removeExtra` and `restoreExtra` are
    logging writes; `moveWorkout`, `changeDays` and `copyStarter` are planning writes, online only;
    `setupHousehold` is household admin, web only;
  - **`removeExtra` and `restoreExtra` are recognised by state at G1.** Each already carries a
    `clientId`; what §5 still owes them, with un-tick and re-tick, is the kept ids;
  - **on a row write, `current` is spelled `values`** (P11).
- **`docs/architecture.md`:** a state diagram of the fold (home; moved, active; superseded;
  cleared), which the amendment links to. The two must agree.
- **The personal name:** all 12 lines of `docs/programs/daily-five-default.md` that carry it, and
  the [`ONB-2`](../plan.md#onb-2) row's status and name, each rewritten to the role. The doc's
  status stays "not yet confirmed"; the confirmation is the maintainer's, and lands with chunk 2w's
  starter PR. **Checked by a search of `docs/programs/` and that row in the PR, not by a committed
  test:** a test for the name would have to hold the name.

**It must not foreclose:** `MOT-1`'s settle mechanism and its reading of a reason; whether moves
join the export; the outbox rules (text only); G2's stored zone; either outcome of the probe.

## PR 5 · 0b-ii — the move and Change days shapes (K6, K7, K14)

> **Refreshed 2026-12-03:** [§ Refresh · PR 5](#refresh--pr-5-0b-ii--2026-12-03-before-its-code)
> carries the file table, the shapes and what the code says. Where it differs from this section,
> the refresh is the current text.

Shapes, results and constants. **No rule:** the fold and the refusal order are PR 7's and PR 8's.
Its refresh carries the file table; what it must hold:

- **Constants:** `MOVE_REASONS` (`rest`, `competition`, `travel`, `family`, `other`),
  `MISSED_MOVE_WINDOW_DAYS = 7` and `MAX_MOVED_ONTO_DAY = 2`, each pinned once.
- **`MOVE_AHEAD_DAYS` is the day page's look-ahead, and is never typed twice** (maintainer,
  2026-11-30). `LOOK_AHEAD_DAYS` lives in the app today (F21), where `packages/shared` cannot read
  it. So it moves to `packages/shared`, `apps/web/lib/constants.ts` re-exports it under the same
  name, and `MOVE_AHEAD_DAYS = LOOK_AHEAD_DAYS`. One literal `6`, in one file, pinned by the test
  that pins it today (`lib/entries/declared-day.test.ts`).
- ⚠️ Superseded 2026-12-01 — see § Amendment (2026-12-01): where the write schemas live. (The next two bullets.)
- **Inputs:** `moveWorkoutSchema` (its `clientId` is the `change_id`; `reason` is optional) and
  `changeDaysSchema`.
- **Results, as zod schemas.** `moveWorkoutResultSchema` is a **durable receipt:** the day the
  workout left and the day it is on. The stored move row holds both, so a replay answers it
  identically whatever has changed since. **It carries no `canMoveBack`.**
  `changeDaysResultSchema` holds what was added, what was dropped, and the day it applies from.
  Both join PR 2's registry as RESULTs, so the walker holds them to no `movedBy` and no `clientId`.
- **Reads:** how a move reaches a day (a moved-in workout says the day it came from; the source day
  lists what moved away, where to, and the reason when one was given) and an athlete's own weekdays
  on `ProgramView`. Every read field optional (P2).
- **`canMoveBack` is a read flag,** on a move as a day lists it, `true` or absent (F5). It is
  advisory, and belongs to the read it came in (PR 8 says how it is worked out).
- **`assignDraftSchema.weekdays` becomes required in this PR,** one or more. There is no external
  client and no deploy split, so it never ships optional. Its one web caller, the Put-on dialog
  (`components/program-builder/put-on-dialog.tsx`), sends all seven in the same PR, and so do the
  fixtures and tests that build a draft. **One addition this exposes:** the deployed writer writes
  all seven whatever it is sent (`schema.ts:programAssignmentWeekdays`' docblock). Until chunk 2w's
  dated writer, `putOnAction` and the fake's `putOn` answer `invalid` for a list that is not all
  seven, so no request is accepted for days it will not get. That check is deleted by the 2w PR.
  It owes `program-builder.md`, which owns the dialog and the action until PR 11.
- **One list rule, tested by name for both `weekdays` inputs:** `[]` is refused; a repeated weekday
  is refused; a weekday outside 0 to 6 is refused; all seven are accepted.

**Mutation patches:** patch 143 (F19) patches `program-shapes.ts`; as in PR 2, CI proves it applies.

**It must not foreclose:** `MOT-1`'s reading of a reason; a stored zone (every day in these shapes
is a declared local date); the EXCLUDE.

## PR 6 · 0c-i — the real runner, and whether it can exist (the spike)

> **Refreshed 2026-12-01:** [§ Refresh · PR 6](#refresh--pr-6-0c-i--2026-12-01-before-its-code)
> carries the file table, the exit tests and a probe's result. Where it differs from this section,
> the refresh is the current text.

**The question:** can the real Server Actions run in Vitest against an in-process, migrated PGlite?
Its refresh carries the file table and settles three choices before any code:

- **One bootstrap for a migrated PGlite,** importable, used by `verify/harness.ts` and by the web
  runner. Today the harness builds its own (F13). Where it lives, and how `apps/web` may import it
  under the import-pins allow-list (F24), is the table's first row.
- **One function from a world to writer calls,** lifted from `writers/program/seed-fixtures.ts`,
  taking a narrow program-definition type that lives **outside** `fixtures/`. `db:verify`, the e2e
  seed and the runner then seed one way, and chunk 2w's starter constant has a type to be written
  in without production code importing test data.
- **The boundary mocks are the action suite's.** The factories behind `action-matrix.ts`'s table of
  six boundaries are extracted to one helper that both it and the runner use. The `vi.mock` calls
  stay in each test file, because `vi.mock` is hoisted per file (F15). `server-only` needs nothing:
  it is already aliased (F14).

**What the runner is.** The seam is `vi.mock('@/lib/dal/db')`, handing the DAL the bootstrap's
client. No production file changes. `getHouseholdScope()` is not mocked: the runner mocks Clerk's
`auth()`, the limiter and `next/cache`, so every case crosses the real scope. **The case type
carries who is signed in, and one value of that is a login with no household,** so setup, the one
unscoped path (F25), is driven as itself. **Coverage is read from the registry:** every action in
`MUTATING_ACTIONS` (F15) has a case or a named exemption, and a new action with neither fails.

**Its exit, written before it starts.** Both in CI's `quality` job:

1. **A write case, on the real runner.** A seeded athlete is put on a program through the real
   `putOnAction`, which takes `lockAthletes` (F12). Then a ✓ through the real `logRowAction`; the
   row read back **through the day's DTO**; then an un-tick, and the DTO read again. It crosses the
   real scope, a transaction and the lock. **It asserts exact persisted state, not only that the
   calls answered:** after the ✓, the DTO's `logged.values` deep-equal the numbers sent, under the
   answer's `entryPublicId`; after the un-tick, the DTO's row has `logged: null`, and the entry's
   row, read directly, is hidden at exactly the `hiddenAt` the answer carried.
2. **The control for it.** The same case with the mocked `db` replaced by a `Proxy` that throws on
   any access must go **red**. A case that stays green with no database behind it was never
   reaching one. The control proves a database was reached; item 1's values prove what it holds.
3. **The first parity case, on both runners:** contract change C31, Beta 0's un-tick with a refused
   input, where the fake answered "not found" and the action "bad value".

**Its fallback, if the exit is not reached:** the real runner moves to an embedded Postgres in CI,
as `pnpm e2e:local` uses, about two more PRs. Concurrency cases are real-Postgres only either way.

**It must not foreclose:** a second transport driving the same table (a case is a call and an
answer, not a Server Action).

## PR 7 · 0d-i — the fixtures, and one rule for what is due

- **One shared, pure dueness-and-fold function,** in `packages/shared/src/program/`: given an
  athlete's assignments, weekday periods and moves, which move of an occurrence is active, and
  whether a workout is due on a day (the spec's `workoutDueOn`, both branches). **Its first caller
  is the fixture builder,** which drops its private rule (`build.ts:onPrograms`, F11). PR 8's
  `decideMove` and both fakes call it too, and chunk 2w's SQL is held to it by the case table. This
  is the FAM-1 precedent: `showsOnlyLogged`, `programsByStay` and `dayOpenFor` are each one function
  that the fixture builder, the fake and the real reader share.
- **The fixtures.** One named fixture for each G1a shape, the spec's six risky cases, and one
  launch-scale worst case per shape. They extend the existing world (`world.ts:ProtoWorld` gains
  moves, per-athlete weekdays, extras and origins), so there is one set of made-up people and one
  id file.
- **Paired pending maps, for both read shapes:** `PENDING_DAY_PLAN_FIXTURE_SOURCES` with
  `PENDING_DAY_PLAN_FIXTURES satisfies Record<keyof typeof PENDING_DAY_PLAN_FIXTURE_SOURCES, DayPlan>`,
  and the same pair for `ProgramView`. A fixture and its source move to the main maps together, in
  the PR that passes its Gate B.
- **The starter screen's fixture is a stand-in** built from the existing world, marked as one. The
  Daily Five's own content arrives with its constant, in chunk 2w.
- **What Gate A's consumer proof is, by its true name: "a render with the new keys equals a render
  without them."** Each pending fixture is rendered by the existing day and program screens, and
  the output is compared with the same fixture's with its G1 keys removed. It proves the shipped
  screens neither break on the new keys nor show anything for them. It does **not** prove any
  screen uses them; that is each lane's own test, listed in its `owed.test.ts`.
- The pending fixtures join the preview registry, `fixtures.test.ts`' generic checks, and PR 2's
  scan for `movedBy` and `clientId`.

**The inventory: what each lane builds against.** A schema that accepts a sample input is not a
fixture a lane can render. Each row below is named fixtures in the maps and the builder that exist:
read states in the pending maps, and results as named values beside them, each parsed by its
result schema in a test. No third read model is added.

| Contract    | Minimum fixtures                                             | Form                                                                                                                                                                                                 | Lane |
| ----------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Setup       | A new household; an existing member; not linked; retry       | Four `SetupResult` values, by K13's table                                                                                                                                                            | O    |
| Starter     | Created; already existed; a refusal                          | Three `CopyStarterResult` values, and the stand-in starter view                                                                                                                                      | O, L |
| Extras      | Added; removed; restored; a refusal                          | A day with a live extra, and that day after a Remove (pending `DayPlan`); four `ExtraResult` values                                                                                                  | L    |
| Scheduling  | A move; a move home; a refusal; changed weekdays             | A move's destination day and its source day, and the day after a move home (pending `DayPlan`); an athlete's own weekdays (pending `ProgramView`); `MoveWorkoutResult` and `ChangeDaysResult` values | P, L |
| Day logging | The new read fields; hidden rows; origins; a replayed result | A day with each origin and a marked weight; a day with an un-ticked set; a `RowResult` with `applied: false`                                                                                         | L    |

PR 8's fakes reach each result by a listed step, and each fake's test asserts its answer
deep-equals the named value, so a fixture and its fake cannot drift apart. **Gate A checks the
inventory lane by lane** (PR 11): for L, P and O, every fixture the lane's rows name exists on
`main`, parses, and is reached by a fake.

**Size.** About 420 source lines with the result values, so likely over the target. The cut is the
one named: the function and the builder's move to it first, the fixtures second.

**It must not foreclose:** a screen's Gate B; a second starter.

## PR 8 · 0d-ii — the members, their fakes, and `decideMove`

> **Refreshed 2026-12-04:** [§ Refresh · PR 8](#refresh--pr-8-0d-ii--2026-12-04-before-its-code)
> carries the cut, the rules module, the fakes' facts and what the code says. Where it differs from
> this section, the refresh is the current text.

The members are § Who calls what. Each arrives with its fake and the fake's tests (F9). The fakes
import the same schemas and refusal lists the real actions will, and each reaches the result
values PR 7's inventory names. The setup fake answers by K13's four-outcome table, the same
`clientId` first (PR 3); its tests are those four outcomes.

**`decideMove(facts, input, today)`** is one pure function in `packages/shared`: the write to make,
or the refusal. The fake is its first caller; chunk 2w's writer loads the same facts under the
profile lock and calls it. What it decides, in this order:

⚠️ Superseded 2026-12-01 — see § Amendment (2026-12-01): the sequencing thread's rulings on #876. (`invalid` first.)

1. **Replay first.** A `change_id` already on a move row of that occurrence is answered before any
   refusal is considered: the identical receipt for a live or superseded row, rebuilt from that
   row's own two days (RG22); `moved_home` for a cleared one (RG40); and a move home's own id
   before anything else (RG43).
2. **A move to the day the occurrence is already on writes nothing and answers success,** even with
   a set logged there. This is judged before `started`.
3. Then the refusals, in P2's order: `started`, `out_of_window`, `past_day`, `not_scheduled`,
   `already_on_day`, `limit_reached`.

**Vectors.** Each is built from **occurrence facts** (assignments, weekday periods, move rows,
logged sets and today), never from booleans that stand for a refusal. So a vector exercises the
eligibility logic, not a table of flags.

- **RG47's five combinations,** the ones that can hold at once:

  | Conditions that both hold                         | Answer           |
  | ------------------------------------------------- | ---------------- |
  | `started` and `out_of_window`                     | `started`        |
  | `out_of_window` and `past_day`                    | `out_of_window`  |
  | `started` and `limit_reached`                     | `started`        |
  | `already_on_day` and `limit_reached`              | `already_on_day` |
  | A move home: `not_scheduled` and `already_on_day` | `not_scheduled`  |

  Adjacent pairs of P2's order are not the test, because some cannot both hold: a move home inside
  the window is exempt from `past_day`, and a move home is never `limit_reached`.

- **A replay after eligibility has changed:** a move succeeds; a later move supersedes it, or its
  window passes; the first request is replayed. The receipt is identical, and the read's
  `canMoveBack` for that move is now absent.
- RG22 and RG38 by id. The same-day success with a logged set. RG02, RG03, RG23, RG40, RG43, RG44
  and RG45 at the rule's level. RG46's (a) and (c): a move that changed nothing left no stamp, so
  its retry after a newer move is decided as a new request.

**`canMoveBack` is derived from the current read, never stored and never in the receipt.** For a
move a day lists, it is whether `decideMove` would accept the Move back **against the facts of
that read**. PR 8 wires it into the fixture builder and the fake's re-read, and chunk 2w's resolver
does the same. **It is valid for that snapshot only.** Another device can change the schedule
between the read and the tap, and the Move back then gets the refusal any move would. Nothing is
stored for it, and a replayed move never recomputes it.

**Size.** About 450 source lines, knowingly over. **8a:** `decideMove`, its vectors, and the
program fake's `moveWorkout`. **8b:** every other member and fake.

**It must not foreclose:** `MOT-1` reading the same facts.

## PR 9 · 0d-iii — the G1a copy

> **Refreshed 2026-12-04:** [§ Refresh · PR 9](#refresh--pr-9-0d-iii--2026-12-04-before-its-code)
> carries the file table, the strings and what the code says. Where it differs from this section,
> the refresh is the current text.

The spec decided where copy lives: in the per-feature modules that hold it today (F23). So:

- **The G1a strings the spec names** go into `DAY_COPY` (lane L), the builder's `*_COPY` maps
  (lane P) and a new `ONBOARDING_COPY` (lane O), each keyed. No second deck.
- **In `packages/shared`:** L17's exported list of words a child's weigh-in line may not carry, and
  one selector, `isChildProfile`, so "a profile whose `kind` is `kid`" is asked one way.
- **The guard** fails on a user-facing string with no key. **Scoped so it can be right:** files
  added after this PR, inside a lane's list, and JSX text only. The shipped files are full of
  unkeyed strings and are not scanned. **Its self-test plants** an unkeyed string in a scratch file
  inside a lane's list and asserts the guard goes red.
- **Its limit, stated:** it does not see a string added to a file that existed before this PR, and
  much of the lanes' work lands in such files. Extending it there was weighed and not done. It
  needs either a baseline of today's unkeyed strings, which is one more file every lane edits, or
  a scan of each PR's added lines for JSX text by pattern, which is wrong in both directions. For
  an existing file the rule is held as it is today, by that module's copy tests and by review, and
  each lane's plan lists the existing files it will add strings to.

**It must not foreclose:** G1b's strings in the same maps.

## PR 10 · 0e-ii — the board, the ranges, the pending pins, the register

- **The board.** `docs/milestones/beta-1-g1-board.md` holds the order book (a builder and a second
  builder for each chunk) and the dry run's lists. **Each question is a file of its own** under a
  `questions/` directory beside it (asked, answered, recommendation first), so two lanes asking on
  the same day do not edit one table.
- **The ranges.** Fixture ids and a test-athlete budget per lane in `fixtures/ids.ts`, with a test;
  `db:mutations` 700–729 for the contract owner, 730–739 lane L, 740–749 lane P, 750–759 lane O
  (F19).
- **The pending-screen pins. Not a second guard:** a list file beside the preview registry, one
  screen per line and sorted, from which entries in `program-imports.test.ts:MODULES` are
  generated: each pending screen may be imported only from `apps/web/app/design/program/`. The list
  file is added to `runImportPins`' inputs (F24), so a PR that only edits it still runs the guard.
  **Its self-test plants** an import of a pending screen from a route under `app/p/` and asserts
  the guard goes red. A screen leaves the list in the PR that passes its Gate B.
- **The RG register: one file per live id,** 37 of them (RG01 to RG47, less the ten retired: 22
  G1a, 14 G1b, and RG34), in `apps/web/test/case-table/rg/`, discovered by a glob and pinned to the
  spec's list of live ids, so a missing file, an extra one and a retired id each fail. A file holds
  the spec's expected outcome and five fields, and no steps:

  ```ts
  { id: 'RG20', action: 'logRow', requires: 'stored-value-origins', layer: 'action', status: 'pending' }
  ```

  - **`requires` names an implementation capability, not a member.** The capabilities are one short
    `as const` list beside the register (stored value origins, the un-ticked read, extras, moves,
    dated weekdays, the starter copy, setup, the late grace), each `pending` or `implemented`. A
    member existing on an actions object means nothing here, and **a fake is never "implemented":**
    PR 8's members and fakes leave every capability pending.
  - **Only a writer PR flips a capability, and it does so atomically.** The chunk 2 or 2w PR that
    makes the real behaviour sets the capability to `implemented`, writes the steps of **every**
    case that requires it, and sets each to `active`. The guard is two independent assertions, because
    one equality lets a flipped capability with a case left stepless pass:
    `expect(isActive).toBe(isImplemented)`, and, when `isImplemented`, `expect(hasSteps).toBe(true)`.
    A capability flipped with a case left behind fails, and so does a case activated early.
    Component-layer cases (RG06) are activated by their implementing UI PR the same way; RG34, a
    contract example that never executes, is excluded by name.
  - **An existing action with new behaviour is keyed the same way.** RG07 and RG20 are `untickRow`
    and `logRow`, which exist today. They wait on `stored-value-origins`, not on a member.
  - **RG06 is a component-layer case,** owned by lane L: it is about a tap inside `LATE_GRACE_MS`,
    which no action sees. Its `layer` says so, and no action runner executes it.
  - RG34 is a contract example no runner executes.
  - **This is two fields on PR 6's case type and one list,** read by the runner that exists. It
    orders nothing and generates nothing: it is not a test framework.

**It must not foreclose:** a writer moving into a lane later (the spec makes that its own Delta).

## PR 11 · 0e-i and 0f — ownership, the docs fixes, and the freeze (docs only)

**Ownership.**

- `apps/web/lib/dal/day/` and the four `row-actions*` files move from `day-page.md` to
  `day-writers.md`; `apps/web/lib/dal/program/` moves from `program-builder.md` to
  `program-writers.md` (F16), with the invariants that describe them.
- **The four `apps/web/app/programs/actions*` files move to `program-writers.md`** as exact entries.
  Chunk 2w adds `moveWorkout`, `changeDays` and `copyStarter` there, and those are the contract
  owner's PRs. For that to hold, lane P's list in the spec's frontmatter is an enumerated list of
  its pages, which leaves those four files out (Delta 2).
- **The setup action's module is named now, outside lane O's lists:** `apps/web/app/setup-actions.ts`
  with its registry and test beside it, owned by the contract owner. Lane O's screens call it
  through `SetupActions`.

**Docs.** The six fixes the spec lists under Out of scope (the CRUD-1 one as a dated Delta in that
spec). [`ASSIGN-1`](../plan.md#assign-1)'s row, which still says "with Undo". The `BETA1-G1` item
moves in [roadmap.md](../roadmap.md), and [beta-1.md](../milestones/beta-1.md) gains gate 1's step
chart, which each later G1 PR copies into its description.

**The freeze.** Recorded on the board and in `program-contract.md`:

1. **The cold dry run:** for lanes L, P and O, the helpers, writers and shapes each lane's first PR
   would add. Anything on two lists moves into the contract in a PR of its own, before this one.
2. **Gate 1, re-run with chunk 2w's file list** (§ Acceptance).
3. **The inventory, lane by lane:** for L, P and O, each fixture PR 7's inventory names exists,
   parses and is reached by a fake. A lane with a schema and no state to render is not ready.
4. **The replay check:** each row of the replay table against the column that holds its fact, by
   migration letter. A row with no stored fact changes the contract by a Delta, before this PR.
   Setup's answer for a `clientId` another household's setup used (§ Amendment 2026-12-03, `not_found`)
   enters K13's table by the same Delta.
5. **ADR 0010, re-read** section by section against the frozen shapes.
6. **The commit the contract is frozen at.** From there a change is a contract change with a
   cross-lane impact note.

## What #859 carries

Each of these changed the signed-off spec, and each is in #859's Delta 2 at `138225d8`. They are
listed so a reader can find where a rule in this plan came from.

| #   | Change                                                                                                                                                               | In the spec                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1   | **Extras:** `restoreExtra` as a third write, the extras' own result, their refusal table, and `not_scheduled` for an athlete on no program                           | K9, L11, § Replay contract |
| 2   | **Lane P's list is enumerated,** leaving out `app/programs/actions*`, and the setup action's module is named outside lane O's lists                                  | The frontmatter, § Lanes   |
| 3   | **Moves reach as far as the day page does:** `MOVE_AHEAD_DAYS` is derived from `LOOK_AHEAD_DAYS`                                                                     | Delta 2, decision 6; K6    |
| 4   | **K11 to K13:** `not_scheduled` is a program refusal too; `already_member` left `SETUP_REFUSALS`; setup's four outcomes; the starter's second tap is `existed: true` | K11, K12, K13              |
| 5   | **§ Chunks:** chunk 0 is 11 PRs, four items left it, and G1a is about 44 to 57                                                                                       | § Chunks                   |

## Test plan

- **What runs where.** Every test in PRs 1 to 5 is a Vitest unit test in `packages/shared`, run by
  `apps/web`'s Vitest config (its `include` covers `../../packages/*/src/**/*.test.ts`). Type-level
  assertions go in `apps/web/app/design/program/contract-exports.test.ts`, which `tsc` reads.
- **Locally:** the one file being written, then `pnpm typecheck` and `pnpm guides:check`. The whole
  suite, `db:verify`, the mutation proof and the smoke run on CI (AGENTS.md → "When to run locally").
- **No test may be unable to fail.** Each proof that could pass vacuously carries a control: the
  strip test (a loose object at each depth), the tolerant read (an expected value written by hand,
  and every slot by name), the read-shape walker (a planted key under a nullable object in an
  array, and known deep names), the real runner (a `Proxy` for `db`, and exact persisted values),
  the copy guard and the pending pins (a planted string and a planted import), the RG pin (a
  retired id), the capability guard (a capability flipped with a case left pending), and the
  extras' result (a row's result that must be refused).
- **Nothing a user sees changes,** so no screenshots and no UX panel are owed by chunk 0. The lanes'
  screens owe both, in their own plans.

## Alternatives considered and rejected

| Alternative                                             | Why not                                                                                                                                                                                                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One contract PR                                         | Shapes, two ADRs, a test-infrastructure spike with a fallback, fixtures and fakes in one diff. FAM-1 planned its contract as one PR of "≈ 200 lines" and built five (#415, #416, #417, #419, #420)                                                |
| The shapes in `apps/web`                                | `packages/db` reads them (the writers, `db:verify`'s CHECK pins) and may not import from the app (the allow-list in `program-imports.test.ts`). AGENTS.md puts cross-boundary values in `packages/shared`, and ADR 0010 §4 wants a read DTO there |
| A directory or file prefix named for the milestone      | The shapes extend `dayPlanSchema` and `PROGRAM_REFUSALS`, and the files outlive the milestone. Files are named for what they hold (`value-origins.ts`, `setup-shapes.ts`, `fixtures/pending.ts`)                                                  |
| One keyed copy deck for all three lanes                 | The spec decided against it, and a single file three lanes edit is the merge hotspot the spec's own lesson names                                                                                                                                  |
| A second guard for pending screens                      | The import-pins guard already holds "who may import this module" on the resolved graph. A second scanner would restate it less carefully                                                                                                          |
| Two implementations of the move rule, held by the cases | That is how Beta 0's fake and writer came to disagree. FAM-1's answer was one function shared by the builder, the fake and the reader                                                                                                             |
| The real runner on embedded Postgres from the start     | PGlite is what `db:verify` already runs writers on, in-process and in seconds. An embedded cluster is a heavy local run, and the machine allows one at a time. It stays the fallback                                                              |
| Freezing first and building the runner after            | The freeze's own condition is that every replay row is answered from a stored fact, which the case table is how we check                                                                                                                          |

## Risks / rollback

| Risk                                                                                                                                    | Mitigation                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A later finding changes Delta 2 after PRs 1 to 5 have merged                                                                            | #859's review is answered and its spec is final at `138225d8`. Nothing merges before #859 does. After that, a renamed word has no producer and no reader until chunk 2w, so a change is one mechanical PR |
| An optional field stays optional, and no reader comes to depend on it (lessons.md: "a prop reached the component and rendered nothing") | PR 7 names its proof for what it is. Each pending fixture's Gate B asks for a producer proof under the strict schema and a consumer test that asserts what is rendered                                    |
| A tolerant reader drops a value, and a later write sends the row back without it                                                        | The invariant in PR 1: no writer reads absence as removal. No G1 write sends a whole row                                                                                                                  |
| A weekday list is accepted and then ignored by the deployed writer                                                                      | PR 5's `invalid` for anything but all seven, until the dated writer                                                                                                                                       |
| The read-shape proof guards nothing, because a new schema is not registered                                                             | Every `*Schema` export must be in the registry, and the walker has a control and known deep names                                                                                                         |
| A wider `PROGRAM_REFUSALS` breaks an exhaustive consumer in a lane's file                                                               | One is known (F10) and edited in PR 2. `pnpm typecheck` finds any other before merge                                                                                                                      |
| The spike fails, or its case is green without a database                                                                                | The fallback is named and sized. The `Proxy` control is part of the exit                                                                                                                                  |
| A fixture carries something real                                                                                                        | The pending maps join `fixtures.test.ts`' "names only the prototype's made-up people". `setupHouseholdSchema` has no email field, by test. The doc loses its personal name in PR 4                        |
| A move lands on a day the day page cannot open (F21)                                                                                    | Closed by the maintainer: `MOVE_AHEAD_DAYS` is the day page's look-ahead, from one constant (PR 5)                                                                                                        |
| A capability is marked done because a fake exists, and cases go green on nothing                                                        | PR 10: only a writer PR flips a capability, and one equality ties each case to it                                                                                                                         |
| A lane starts with a schema and no state to render                                                                                      | PR 7's inventory, checked lane by lane at the freeze                                                                                                                                                      |
| A toast offers a Move back the server then refuses                                                                                      | Expected, and said: `canMoveBack` belongs to one read (PR 8). The refusal is the same any move gets                                                                                                       |

**Rollback.** Every PR here is additive except PR 5's required `weekdays`, whose one caller changes
with it. None stores anything: reverting one is a revert, with no data step and no migration.

## Out of scope

- **Any migration, and the `btree_gist` probe.** Chunk 1. No edit to `packages/db/src/schema.ts`,
  because a declared column is not dark (F18).
- **Any writer, Server Action, DAL function or resolver change,** beyond PR 5's one `invalid`.
  Chunks 2 and 2w. That includes the starter constant, O2's tests on it as exported predicates with
  planted controls, the purge window, and each RG case's steps.
- **Any screen, and any change to what a shipped screen shows.** Chunks 3a, 4a and 5a.
- **G1b's shapes:** K1–K3, K10, `FAR_WEIGHT`, the weight columns on a day's item, the new weigh-in
  contexts and the household mode. Chunks 7–9.
- **The data inventory.** Chunk 0 stores nothing. Each later PR that stores something adds its line.
- **Anything of `API-1`:** no route, no outbox, no generated contract document, no `confirmed`
  block. Chunk 0 only proves they are still possible.
- **`MOT-1`'s questions:** the settle mechanism, whether a move with no reason excuses its day, and
  whether moves join the export.

## Assumptions and unverified claims

"Verified" means probed on this branch on 2026-11-30 against the installed version. Everything else
is unverified, with the probe that settles it.

| #   | Claim                                                                                                                                                                                           | Status                                                                                                                                            | Probe                                                              |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| A1  | zod 4.6.7's `z.object` drops unnamed keys, at any depth of the contract's shapes                                                                                                                | Verified: `rowWriteSchema` returned a payload without its `origins`, `origin`, `noCopy` and `confirmed`                                           | PR 1's test 3 pins it                                              |
| A2  | A refined object nests in an array and still converts to JSON Schema; `.pick().extend()` gives the picked keys plus the new ones                                                                | Verified on small schemas                                                                                                                         | PR 1's test 9; PR 2's `extras.test.ts`                             |
| A3  | `z.toJSONSchema(schema, { io: 'input' })` converts the three read schemas, spelling a nullable object as `anyOf` and a discriminated union as `oneOf`, and a `z.preprocess` as its inner schema | Verified: 45, 20 and 3 property names for the read schemas; `anyOf`, `oneOf` and a preprocess on small schemas. Output mode throws on a transform | PR 2's walker follows both, and fails if a schema cannot convert   |
| A4  | `z.preprocess(fn, dayPlanSchema)` has `DayPlan` as its output type                                                                                                                              | **Unverified** on the real shape                                                                                                                  | `pnpm typecheck` on PR 1's branch, before anything else is written |
| A5  | `btree_gist` in PGlite, embedded Postgres, CI's image and production                                                                                                                            | **Unverified, and no longer chunk 0's.** The installed PGlite ships the module; lessons.md recorded "not available" on 0.5.13 with none loaded    | Chunk 1's plan                                                     |
| A6  | A Server Action runs in Vitest 5.1.1 against PGlite with the DB client, Clerk's `auth()`, the limiter and `next/cache` mocked                                                                   | **Unverified.** `server-only` is already aliased (verified). Known obstacles: the env module, `refresh()`, PGlite's one connection                | PR 6 is the probe                                                  |
| A7  | drizzle-orm 0.45.4 emits the same SQL through its PGlite driver as through node-postgres for the app's DAL                                                                                      | **Unverified** for the DAL. `db:verify` already runs the writers this way, which is evidence, not proof                                           | PR 6's write case                                                  |
| A8  | No file holds an exhaustive `Record` or `switch` over `ProgramRefusal` besides the pin in F10                                                                                                   | Searched, not proved                                                                                                                              | `pnpm typecheck` on PR 2's branch                                  |
| A9  | The Put-on dialog is `assignDraftSchema`'s only web caller besides the action and the fake                                                                                                      | Searched, not proved                                                                                                                              | `pnpm typecheck` on PR 5's branch                                  |
| A10 | The lanes check accepts a lane entry for a directory that does not exist yet, and an enumerated list of files                                                                                   | Verified for both: `pnpm guides:check` passes on this branch, whose spec has lane P's list enumerated file by file                                | —                                                                  |
| A11 | Delta 2 merges as #859 has it at `138225d8`                                                                                                                                                     | Its spec is final, with its external reviewer's verdict to merge. It is not merged yet                                                            | The ordering above                                                 |

## Open questions

**None is open.** The two put to the maintainer are answered (2026-11-30), and the spec records
both:

1. **Chunk 0 is 11 PRs,** 12 if PR 8 splits. The scope lens's 8-PR merge (log row S7) was not
   taken.
2. **Moves reach as far as the day page does.** `MOVE_AHEAD_DAYS` is the day page's six-day
   look-ahead, derived from that one constant (PR 5).

**Closed by the contract owner** (P12), and in the spec since Delta 2: `not_scheduled` joins
`PROGRAM_REFUSALS`; setup answers by K13's four outcomes and has no public `already_member`; the
starter's second tap answers `existed: true`.

**Left to a refresh:** PR 6's three choices; PR 7's choice to extend the FAM-1 world over
transcribing the Beta 1 prototype's seed.

## Refresh · PR 6 (0c-i) — 2026-12-01, before its code

Read against `main` at `ab5da661`, after PR 1 (#865) merged and with PR 2 (#876) open. § PR 6
stands except where this section says otherwise. Ids continue the plan's: facts from F27, decisions
from P13, assumptions from A12. No implementation code is written until this section is panelled
and its log is reconciled (§ Review-response log → PR 6 refresh panel).

_Roadmap alignment (2026-12-01): advances `BETA1-G1` chunk 0 (PR 6) and gates PR 10. A case calls
contract members, so ADR 0010's second transport can drive the same table. `ID-1`'s items 1 to 3
hold: who is signed in is a login, every case crosses `getHouseholdScope()`, and one actor has no
household. Checked against the private roadmap; nothing to add here._

**In one paragraph.** A scratch probe ran the real `putOnAction`, `logRowAction`, the day's DTO read
and `untickRowAction` under Vitest against a migrated, seeded PGlite, and they worked (§ What a
probe found). So the spike's question is mostly answered before its PR, and the embedded-Postgres
fallback is unlikely to be needed. The refresh also found that two of § PR 6's three seams rest on
a wrong premise: the action suite holds no mock factories to extract (F33), and the seeder the
runner needs is already one function that `db:verify` and every e2e database call (F28). The
decisions below follow the code. One of them, P14, reverses part of log rows A6 and R5 and needs a
yes.

### What the code says today (PR 6's ground)

| #   | Fact                                                                                                                                                                                                                                                                                                                                                                      | Where                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F27 | `db:verify`'s database is built **unmigrated** when the harness is first imported, and `verify.ts` migrates it before any proof runs. The harness's own test depends on that: it runs against the same module's empty database                                                                                                                                            | `packages/db/scripts/verify/harness.ts:db`; `scripts/verify.ts` (the `migrate` call); `verify/harness.test.ts` (its header)                                   |
| F28 | `seed(db, { fixtures: true })` already writes a household, its athletes and the fixture world's programs **through the real program writers** (`seedProgramFixtures`, then `seedWorld`). `db:verify`, CI's e2e job and the three local harnesses all seed through it. It writes no membership, on purpose                                                                 | `packages/db/src/seed.ts:seed`; `writers/program/seed-fixtures.ts`; `scripts/verify.ts`; `apps/web/scripts/embedded-pg.ts:migrateAndSeed`                     |
| F29 | A second `seedWorld`, in `db:verify`'s day proofs, writes by **direct insert in reverse order**, so that no internal id matches an `idx`. Its header says the writers cannot produce that. It is a different instrument, not a duplicate                                                                                                                                  | `packages/db/scripts/verify/day-plan.ts:seedWorld` (the module header, "The seeder")                                                                          |
| F30 | A household scope can be minted only inside `packages/db`. Nothing under `apps/web`, tests included, may name `householdScopeForScript`, and only the scope resolver may name `householdScopeForRequest`. A module under `scripts/verify/` may mint one, as a named `const`                                                                                               | `packages/db/src/scope.test.ts` (`WEB_SOURCES`; "apps/web never names the script constructor"; "a db:verify proof module never mints a scope at a call site") |
| F31 | The import pins scan every tracked **non-test** file under `apps/web`. Such a file may land in `packages/db` only on `src/index.ts` (anything else is `deep packages/db`), and may import `row-actions.ts` or the program actions only if it is their page (`MODULES`). A `*.test.ts` file is not scanned as an importer                                                  | `apps/web/test/program-imports.test.ts:webDomain`, `violations`, `MODULES`                                                                                    |
| F32 | `packages/db` exports only its entry, pinned as a premise, and the entry's import closure may not leave `src/`. A `@mat-plan/db/testing` subpath, or an entry that re-exports a script, fails both                                                                                                                                                                        | `program-imports.test.ts` ("packages/db exports only its entry"; `dbClosure`)                                                                                 |
| F33 | **`action-matrix.ts` holds no mock factory.** Its header lists what a calling test must mock, and each of six test files declares the mocks inline. Three are the same text in all six: `next/cache`, `next/navigation` with a `redirect` that throws, and the partial `@/lib/rate-limit`. The other two, the session and the profile lookup, are the matrices' own layer | `apps/web/test/action-matrix.ts` (header); `app/p/profile-actions.test.ts` and the five like it                                                               |
| F34 | A test on `main` already runs the four row actions for real down to the DAL, with the DB client, Clerk's `auth()`, the limiter, the time-zone read and `next/cache` replaced, and builds the mocked client in an async `vi.hoisted`. Only its writers and its database are stand-ins                                                                                      | `apps/web/app/p/[profileId]/row-actions.statements.test.ts`                                                                                                   |
| F35 | Outside the module that defines it, the session bypass predicate may be named by one non-test file. So a shared helper cannot hold the `@/lib/env` mock, and a test file can                                                                                                                                                                                              | `apps/web/test/bypass-is-contained.test.ts`; `test/source-scan.ts:appSources`                                                                                 |
| F36 | The programs pages are handed one object, `PROGRAM_ACTIONS`, that `satisfies ProgramActions`. The day page builds its `DayActions` inline                                                                                                                                                                                                                                 | `apps/web/app/programs/actions.contract.ts`; `app/p/[profileId]/page.tsx`                                                                                     |
| F37 | 24 Server Actions are registered, in five registry files. 16 speak the contract and 8 are form actions                                                                                                                                                                                                                                                                    | the five `*.registry.ts` files; `test/action-registry.ts:MUTATING_ACTIONS`                                                                                    |
| F38 | Seven mutation patches edit `seed-fixtures.ts`. Four sit in the half of `seedWorld` that makes items, programs, workouts and the week (411, 416, 588, 601). None edits the harness, and the one that edits `verify.ts` (02) is far from the `migrate` call                                                                                                                | `packages/db/scripts/mutations/`                                                                                                                              |
| F39 | The day fake works over one `DayPlan`, and the program fake over a separate state. A put-on in one cannot change a day in the other                                                                                                                                                                                                                                       | `apps/web/app/design/program/fakes.ts:createFakeDayActions`, `createFakeProgramActions`                                                                       |
| F40 | A hide token is the stored `deleted_at` rendered by one SQL expression. PGlite's clock resolves to milliseconds                                                                                                                                                                                                                                                           | `packages/db/src/queries/clear-events.ts:hiddenAtText`; [lessons.md](../lessons.md) → "A microsecond-precision proof cannot fail on PGlite"                   |

### What a probe found

One scratch test file, written under `apps/web`, run alone and deleted. None of it is in this PR.
It ran on macOS with Node 26.0.0, against the installed `@electric-sql/pglite` 0.5.16, `drizzle-orm`
0.45.4, `vitest` 5.1.1 and `next` 16.4.6. CI's `quality` job runs Node 22 on Linux.

**What it did.** In an async `vi.hoisted` it built a PGlite client the way the harness does
(`drizzle(new PGlite(), { schema, casing: 'snake_case' })`) and wrapped it in a forwarding `Proxy`
with a switch. It mocked seven modules: `@/lib/dal/db` (that client), `@clerk/nextjs/server`,
`@/lib/clerk`, `@/lib/env` (the bypass off), `@/lib/rate-limit` (the check only),
`@/lib/active-timezone` and `next/cache`. In `beforeAll` it applied all 33 migrations with
`drizzle-orm/pglite/migrator`, ran `seed(db, { fixtures: true })`, and inserted one
`household_members` row for a made-up login. No production file was changed.

| Step                                                                           | Result                                                                                                                                                                                 |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getHouseholdScope()` as that login                                            | A scope, through the real membership lookup                                                                                                                                            |
| `putOnAction`: a seeded athlete onto the seeded program nobody is on           | `{ ok: true }`. The day's DTO, read before and after through `getDayPlan`, gained that program's workout                                                                               |
| `logRowAction`: set 1 of a `3 × 30 s` item, sent as 25 seconds                 | `{ ok: true, entryPublicId, values }` with the 25 sent. The DTO's row then held `logged` with that id, those values and the item's prescribed text                                     |
| `untickRowAction`, with the switch thrown so every access to the client throws | Rejected at the scope's own lookup, before any writer ran: `DbWriteError: getHouseholdScope failed (DbTouched)`                                                                        |
| `untickRowAction` with a day the schema refuses (C31's input), switch thrown   | **Still `{ ok: false, reason: 'bad_value' }`.** It never reaches a database, which is log row C1's point, observed                                                                     |
| `untickRowAction`, switch back                                                 | `{ ok: true, …, hiddenAt }`. The stored `deleted_at`, rendered by the token's SQL, equals `hiddenAt`. The DTO's row reads `logged: null`                                               |
| `logRowAction` as a login with no membership, then with nobody signed in       | `{ ok: false, reason: 'not_found' }` both times                                                                                                                                        |
| Time                                                                           | Import and construct 2.1 s; migrate 0.29 s; seed 0.37 s; each action or read 7 to 15 ms. The file took 4.2 s, 5.3 s and 11.9 s over three runs, on a machine other sessions were using |
| `pnpm --filter web exec tsc --noEmit`, scratch file present                    | Exit 0. A test file under `apps/web` that imports `packages/db` by relative path type-checks under the app's project                                                                   |

**What it does not show.** One machine and three runs (the first failed on the probe's own wrong
slot name, and the action answered `bad_value`). The spread in the file's time is not explained. It
did not run on CI, beside the rest of the suite, or through the files this refresh names. It used
another seeded athlete and another day than E1 names. It took the seed by relative path from
`packages/db/src`, where PR 6 takes a module under `scripts/verify/`. § Assumptions A12 to A22 list
what is still unverified.

### What this refresh settles

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Why                                                                                                                                                                                                                                                                                                                                                                    | Rejected                                                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P13 | **The one bootstrap is `packages/db/scripts/verify/pglite.ts`:** `createPglite()` and `migratePglite(db)`. The harness calls the first and `verify.ts` the second, under the names they export today. **`apps/web` reaches it from one file, the runner's own `*.test.ts`,** by relative path inside `vi.hoisted`. No allow-list row is widened. A new pin says that file and that target are the only such edge, and fails closed (E6)                                                                                                                | F27: the harness's own test needs an unmigrated database, so the bootstrap is two functions and not one. F31 and F32: a non-test helper cannot land there, and `vi.mock` and `vi.hoisted` have to be in the test file anyway. Test files are unpinned today, so the new pin tightens                                                                                   | A `SCRIPTS_MAY_LAND`-style row for a helper under `apps/web/test/`: an exception where none is needed. A `@mat-plan/db/testing` subpath: fails two pins (F32) and puts a dev dependency in `src/`. A second bootstrap written in the app |
| P14 | **The runner's database is `seed(db, { fixtures: true })` plus one membership for each login a case signs in.** That is `seedTestHousehold`, in `packages/db/scripts/verify/test-database.ts`. **PR 6 lifts no seeder and adds no program-definition type.** The lift becomes a move-only PR of its own before chunk 2w's `copyStarter` PR, whose plan inherits it. _Settled by the panel (2026-12-03); it supersedes part of log rows A6 and R5_                                                                                                      | F28: the function the plan wanted "one way" already exists, and the runner calling it adds no second seeder. F30: the membership needs a scope, so it is written in `packages/db`. F29: the day proofs' seeder cannot adopt writer calls. The type's reader is the starter constant, which P8 and log row S3 moved to chunk 2w. F38: the lift regenerates four patches | The lift in PR 6, as § PR 6 has it. Its rows are in the file table, marked, in case the panel keeps it                                                                                                                                   |
| P15 | **`apps/web/test/action-boundaries.ts` holds the three factories six tests repeat, and the runner's own edges** (who is signed in, today). Each test keeps its `vi.mock` lines and reads the helper through one async `vi.hoisted` import. **PR 6 adopts it in the three tests no guide owns** (`[profileId]/actions.test.ts`, `profile-actions.test.ts`, `action-matrix.contract.test.ts`). The three a lane's guide owns adopt it in one tests-only PR after PR 11 (§ Open questions, 2). **The `@/lib/env` mock stays inline in the runner's test** | F33 corrects § PR 6: there is nothing to extract from `action-matrix.ts`, and the session and profile mocks are the layer the runner must cross for real. F34: the `vi.hoisted` form is in use on `main`. F35                                                                                                                                                          | Sharing all "six boundaries": two of them are what the runner exists not to mock. A `vi.mock` inside the helper: it is hoisted per file (F15)                                                                                            |
| P16 | **A case is steps over a transport: the contract's own action objects and the day's read.** The real transport is built in the test file from `PROGRAM_ACTIONS`, the row actions and `getDayPlan`. The fake transport is the day fake over a named fixture. A case finds what it acts on by reading the day and looking an item up by name. It never holds an id                                                                                                                                                                                       | F31: only a test file may import the action modules. It also keeps § PR 6's rule that a case is a call and an answer, not a Server Action. Reading by name is how the fakes' own tests find a row, and it needs no map between fixture ids and stored ids                                                                                                              | A case as pure data with an expression for "the id the last step returned": a test framework (PR 10 rules one out). A helper that imports the actions: refused by `MODULES`                                                              |
| P17 | **The control is a gate, not a second client.** The mocked `db` forwards to the real client until a test cuts it: every access, or `transaction` alone. **It also observes:** the first property a cut refused, and, for each `transaction` call, that it started, that its callback was entered and that the callback completed. A test resets the observations before the action it watches                                                                                                                                                          | One stable object, so no test depends on how Vitest serves a mocked export. Cut whole, nothing can be written, so the control and the real run share a database. Cut at `transaction`, the scope still resolves and each writer fails as it opens its transaction, which shows which writer was reached                                                                | A second test file whose `db` always throws: it shows only that the first access is reached                                                                                                                                              |
| P18 | **Coverage is by name, from the registry.** Each of the 24 registered actions is the function behind some case's `action`, or is in a list of names with a reason. Both, or neither, fails                                                                                                                                                                                                                                                                                                                                                             | § PR 6. The function name is the link (`PROGRAM_ACTIONS.putOn.name` is `putOnAction`), which the matrices already rely on. **It is a floor:** it stops a new action landing with no case and no stated reason. It says nothing about what a case proves                                                                                                                | Coverage observed from calls at run time: it fails under `-t`                                                                                                                                                                            |
| P19 | **One database for the runner's file, and each case owns the rows it writes.** PR 6's three cases each act on a different item or write nothing. **The isolation contract, from now:** every case runs alone (`-t`), sets up its own preconditions and gives the same result in any order. Before PR 10 admits a case that changes shared household, assignment or history state, PR 10's refresh picks an isolation strategy by measurement (a verified `clone()`, fresh fixture households, or a reset)                                              | A case cannot run inside a rolled-back transaction: the actions open their own, and PGlite has one connection. A fresh database for each case costs at least 0.7 s (the probe's migrate and seed, before the instance's own start)                                                                                                                                     | A fresh PGlite for each case now. PGlite's `clone()`: unprobed (A19), and for PR 10 to weigh when 37 cases share a file                                                                                                                  |
| P20 | **The capability registry is PR 10's, not PR 6's** (§ The capability registry)                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | PR 6's cases exercise behaviour that shipped in Beta 0, so nothing in it waits on a capability                                                                                                                                                                                                                                                                         | A one-entry list with no reader (P8)                                                                                                                                                                                                     |

### The files

Paths are exact. "Source" is the plan's count: no tests, no docblocks, no docs. Test-support files
that are not `*.test.ts` count as source.

| #   | Path                                                               |      | What it holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Source |
| --- | ------------------------------------------------------------------ | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | `packages/db/scripts/verify/pglite.ts`                             | NEW  | `createPglite({ extensions? })`: the harness's one line, moved; `extensions` loads `btree_gist` only for chunk 1's EXCLUDE proofs. `migratePglite(db)`: `verify.ts`'s `migrate` call with its folder, moved. `PgliteDb`, and the `NodePgDatabase` cast as a function. Imports neither `harness.ts` nor `verify.ts`, which build or run on import                                                                                                                                                                                                                                                                                                                                                                                                                    | ~18    |
| 2   | `packages/db/scripts/verify/harness.ts`                            | EDIT | `db` and `asPg` keep their names and are built from row 1. Nothing else moves, so no proof module changes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | ~4     |
| 3   | `packages/db/scripts/verify.ts`                                    | EDIT | Its `migrate` call becomes `migratePglite(db)`. The line it prints stays                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ~2     |
| 4   | `packages/db/scripts/verify/test-database.ts`                      | NEW  | `seedTestHousehold(db, logins)`: `seed(db, { fixtures: true })`, then one `household_members` row for each login, through `insertHouseholdMember` under a named scope `const`. Returns public ids only: the fixture programs by fixture id. `hiddenAtOf(db, entryPublicId)`, by `hiddenAtText`, and `storedSetsOf(db, entryPublicId)`: each stored set's number and its quantities' slot, unit and value, read with plain SQL on the handle it is given, never through a resolver or a value helper. Re-exports row 1's two functions, so the app has one module to import. Takes no URL                                                                                                                                                                            | ~55    |
| 5   | `packages/db/scripts/verify/test-database.test.ts`                 | NEW  | `createPglite()` is empty until migrated (F27). A given login resolves one membership and another resolves none. The fixture programs come back, and the one the write case uses has nobody on it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | test   |
| 6   | `apps/web/test/action-boundaries.ts`                               | NEW  | `nextCache()`, `nextNavigation()`, `rateLimit(importOriginal)`: the three repeated factories. `signedIn`: one mutable login, read by the `@clerk/nextjs/server` and `@/lib/clerk` factories. `localDay`: the `@/lib/active-timezone` factory. Imports `vitest` only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | ~28    |
| 7   | `apps/web/test/case-table/case.ts`                                 | NEW  | The `Case` and `Transport` types (§ The case type), and the two readers a case uses to find an item and a row by name. Both go through `exactlyOne`: no match and several matches each fail with what was looked for and where                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | ~45    |
| 8   | `apps/web/test/case-table/gate.ts`                                 | NEW  | `gated(db)`: the forwarding client, `cut('all' \| 'transaction')`, `mend()`, the `DbTouched` error it throws, and `observed`: the first property a cut refused, and each transaction's started, entered and completed counts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | ~25    |
| 9   | `apps/web/test/case-table/fake-transport.ts`                       | NEW  | A transport from `createFakeDayActions` over a named fixture                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | ~22    |
| 10  | `apps/web/test/case-table/cases/tick-read-untick.ts`               | NEW  | The write case (E1)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | ~55    |
| 11  | `apps/web/test/case-table/cases/untick-refused-input.ts`           | NEW  | C31, the first parity case (E3)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | ~30    |
| 12  | `apps/web/test/case-table/cases/no-household-tick.ts`              | NEW  | A ✓ by a login with no household (E4)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | ~20    |
| 13  | `apps/web/test/case-table/cases/index.ts`                          | NEW  | The three cases as one list                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | ~6     |
| 14  | `apps/web/test/case-table/coverage.ts`                             | NEW  | `WITHOUT_A_CASE`: 22 action names, each with one of three reasons (a form action; shipped before the case table; a step of another case)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ~35    |
| 15  | `apps/web/test/case-table/real-runner.test.ts`                     | NEW  | The seven `vi.mock` lines, the `vi.hoisted` that builds the gated client, `beforeAll` that migrates and seeds, the real transport, every case that lists `real`, the controls (E2), coverage (E5) and the day-object pin (E6)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | test   |
| 16  | `apps/web/test/case-table/fake-runner.test.ts`                     | NEW  | Every case that lists `fake`, and the check that the `cases/` directory and row 13's list agree                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | test   |
| 17  | `apps/web/test/program-imports.test.ts`                            | EDIT | One `describe`, failing closed. **On the resolved graph:** over every tracked test file under `apps/web`, the imports that resolve into `packages/db` anywhere but its entry are exactly row 15 onto row 4, and that edge must exist. **What the target reaches:** row 4's and row 1's runtime closure stays in `pglite.ts`, `test-database.ts` and `packages/db/src/`. **On specifier text as well, never instead:** no `vi.mock`, `vi.importActual` or `vi.doMock` string in a test file names `packages/db/scripts`, which the graph does not read. Planted negatives: a second importer, another relative spelling, a dynamic `import()`, and a `vi.mock` string. `packages/db/scripts/verify/` joins `IMPORT_PINS_SCOPE`, with a `changed-scopes.test.sh` case | test   |
| 18  | `apps/web/test/action-matrix.ts`                                   | EDIT | The header's table names row 6 as where three of its rows come from. No code changes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 0      |
| 19  | The three unowned tests among the six that call the matrices (F33) | EDIT | Each `vi.mock` for the three repeated boundaries reads row 6. Their session and profile mocks stay. The other three wait for the tests-only PR after PR 11                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | test   |
| 20  | `docs/features/program-contract.md`                                | EDIT | `owns:` gains `apps/web/test/case-table/` and rows 1, 4 and 5, and a short section says what a case is, what each runner mocks, and what the real runner does not prove                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | docs   |
| 21  | `write-path.md`                                                    | EDIT | `owns:` gains row 6. No lane's guide is touched in PR 6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | docs   |
| 22  | This plan, and a changelog fragment                                | EDIT | A6 and A7 take their result. [lessons.md](../lessons.md) gains an entry only if something takes more than one attempt                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | docs   |

**Only if the panel keeps the lift in chunk 0** (P14's rejected column), these are added, as a PR
of their own before the rows above:

| #   | Path                                                   |      | What it holds                                                                                                                                                                                                                           | Source      |
| --- | ------------------------------------------------------ | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| L1  | `packages/shared/src/program/definition.ts`            | NEW  | `ProgramDefinition`, derived from `WorkoutDraft` and `WeekDraft` and never re-typed: a workout's draft less the ids a writer run supplies, with each item named by a key; a week whose slots name a workout by key. Outside `fixtures/` | ~30         |
| L2  | `packages/db/src/writers/program/write-definitions.ts` | NEW  | `writeProgramDefinitions(tx, scope, definitions, clientIdOf, library)`: the half of today's `seedWorld` that makes items, programs, workouts and the week, with its skips. Imports nothing from `fixtures/`                             | ~110, moved |
| L3  | `packages/db/src/writers/program/seed-fixtures.ts`     | EDIT | A world becomes definitions through `workoutDraft` and `programView`, then calls L2. The put-on loop, the counts and `seedProgramFixtures` stay                                                                                         | ~40         |
| L4  | Mutation patches 411, 416, 588, 601                    | EDIT | Regenerated against L2, same intent, each still red on its unchanged `.expect`. 415, 587 and 589 stay where they are                                                                                                                    | not source  |
| L5  | `apps/web/test/program-imports.test.ts:DB_IMPORTERS`   | EDIT | L2 joins the importers of `writers/ownership.ts`                                                                                                                                                                                        | test        |

**Who shares what, either way.** The harness shares the bootstrap (rows 1 and 2). `verify.ts`
reaches the writer-calls seeder as it does today, through `seed()`, and the program proofs call
`seedProgramFixtures` themselves. The web runner reaches it through `seedTestHousehold`, which
calls `seed()`. The day proofs' own `seedWorld` is shared with nothing, by design (F29).

### The case type's first shape

```ts
type Transport = {
  day: DayActions; // the object a day screen is handed
  programs?: ProgramActions; // real only in PR 6: the two fakes share no state (F39)
  readDay(): Promise<DayPlan>; // the case's athlete and day, as a screen reads them
  stored?: {
    // real only: plain SQL on the ungated handle, never the app's read path
    hiddenAt(entryPublicId: string): Promise<string | null>;
    sets(
      entryPublicId: string,
    ): Promise<{ set: number; quantities: { slot: string; unit: string; value: number }[] }[]>;
  };
};

type Case = {
  id: string; // 'tick-read-untick' here; an RG id in PR 10's register
  action: keyof DayActions | keyof ProgramActions; // the member the case is about
  layer: 'action'; // PR 10 widens this for RG06
  as: 'owner' | 'no-household'; // who is signed in: a login, never a profile
  from: keyof typeof DAY_PLAN_FIXTURE_SOURCES; // whose world, athlete and day it starts on
  runners: readonly ('real' | 'fake')[];
  only?: string; // why a runner is left out; required when one is
  steps(t: Transport): Promise<void>; // calls members, asserts answers and the day's read
};
```

- **`from` is one fixture source.** The fake is built over that fixture. The real database is
  seeded with the same world (`seed-fixtures.ts` takes `today-two-programs`' world), and the runner
  signs in, sets today and reads the day for that source's athlete. **The two starts are not
  identical:** the fixture has logged rows and the seed logs none. So each case asserts the state it
  needs before it acts, and a wrong pick fails by name.
- **`as` other than `owner` is real only.** The fakes have no session. The list check refuses such
  a case that names `fake`.
- **A second transport** supplies the same members from HTTP calls. Nothing in a case names a
  Server Action, `FormData` or a module path.

### The exit tests and their controls

All are Vitest files run by `pnpm test`, so by CI's `quality` job.

**E1 · The write case, on the real runner** (`tick-read-untick`; log rows C1 and X12). As the
owner, on `today-two-programs`' athlete and day:

1. The day does not list the workout of the seeded program nobody is on. This is asserted first.
2. `programs.putOn` for that athlete and program, from today: exactly `{ ok: true }`. The day now
   lists the workout.
3. `day.logRow` on set 1 of its timed item, **sending 25 seconds where 30 is prescribed.** The
   answer is `ok` with an `entryPublicId` and values that deep-equal a literal written in the case:
   `{ quantities: [{ slot: 'primary', unit: 'sec', value: 25 }] }`. **And read directly,**
   `stored.sets(entryPublicId)` is exactly one set, number 1, with one quantity of `primary`,
   `sec`, 25. A writer that stored 30, or two quantity rows, fails here whatever the read says.
4. The day, read again: that row is exactly `set: 1`, `previous: null` and a `logged` of three
   keys: the answer's `entryPublicId`, **the same hand-written literal** as `values`, and the
   item's `prescribedText`. Sets 2 and 3 read `logged: null`. A writer that stored the target, or
   a read that echoed something else, fails here.
5. `day.untickRow`: `ok`, the same id and values, and a `hiddenAt` that parses as a hide token.
6. The day, read again: the row is `{ set: 1, previous: null, logged: null }`. And **read
   directly,** `stored.hiddenAt(entryPublicId)` equals the answer's `hiddenAt`, and
   `stored.sets(entryPublicId)` still holds the set: hidden, never deleted.
7. **The transaction ran.** For each of steps 2, 3 and 5, the gate's `observed` shows a
   transaction started, its callback entered and completed.

**What it crosses, and what it asserts.** The path is the real one: `enterMutation`, the session,
`getHouseholdScope()`, the DAL, the writer's transaction, `lockAthletes` inside the put-on, and the
resolver. It asserts answers, the DTO, the stored set and its quantity, and the hide stamp, the last three read with plain SQL that shares no code with the writer or the resolver. It does **not** assert the lock was
taken; `db:verify` proves the lock's mode. Step 6 cannot tell a token cut to milliseconds from a
whole one, because PGlite's clock stops at milliseconds (F40); `db:verify`'s pinned stamp owns
that. **These literals are today's read.** Chunk 2's origin and un-ticked PRs change them in the
same PR as the resolver, which is what a golden value is for.

**E2 · Its controls.** A case that is green with no database behind it was never reaching one.

| Control                                                                                              | Must happen                                                                                                                                                                                                                                                   | Shows                                                                                     |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| (a) E1's own steps with the gate cut whole, run before E1                                            | Rejects with `name === 'DbWriteError'`, a message ending `failed (DbTouched)`, and `observed` naming the first property refused. Stored state, read directly, is the same before and after. Then E1 runs green on the same database, so the cut wrote nothing | E1 reaches a database, and fails for the gate's reason and no other (§ PR 6's exit, 2)    |
| (b) Part of E1's scenario, after its step 6, with `transaction` alone cut: a put-on, a ✓, an un-tick | Each rejects with its own writer's name (`putOn`, `logRow`, `untickRow`) and `DbTouched`. `observed` shows no callback entered, and the stored state, read directly, is unchanged                                                                             | Each writer was reached, with the client the runner handed the DAL, past the real scope   |
| (c) E3's two refused inputs, with the gate cut whole for those two calls only                        | Each is still `bad_value`; E3's setup and its final read run with the gate open                                                                                                                                                                               | Why a refusal is not the exit: it needs no database. The gate breaks only what touches it |

**E1 and its controls are one declared, ordered scenario** (one `describe`, sequential), and (b) is
part of the exit, never cut for size. Every cut is inside `try { … } finally { gate.mend() }`, and
`afterEach` mends the gate and resets the login and the local day as well. **The assertions never
name the scope function:** `packages/db/src/scope.test.ts`'s tenancy guard refuses any `apps/web`
file outside `lib/dal/` that does, tests included, and it gets no exemption.

(b) and (c) go beyond what C1 and X12 asked. They cost about twenty-five test lines.

**E3 · The first parity case, on both runners** (`untick-refused-input`; contract change C31). As
the owner: ✓ an unlogged set of a named item, asserted unlogged first. Un-tick it with a day cut
short, then with an id that is no UUID (both, every run): `{ ok: false, reason: 'bad_value' }` both times. Read the
day: the row is still logged under the same id. The same steps and the same expected values run
over the fake and over the real actions. Each runner is held to the case's values, which is how
the two are held to each other.

**E4 · The actor is real** (`no-household-tick`, real only). First, as the owner, the target
row is read and is valid and unlogged. Then, signed in as a login with no membership (the case
asserts the mocked session returned that login, and that no membership row exists for it), a
valid ✓ on the owner's athlete answers `{ ok: false, reason: 'not_found' }`. Read again as the
owner, the day is non-null and unchanged, and the stored state, read directly, is too. If the runner ignored `as`, this case would log a row. It is the
first reader of the actor § PR 6 asks the case type to carry. Setup's own case arrives with setup.

**E5 · Coverage** (P18). Over `MUTATING_ACTIONS`: every name is covered or listed with a reason,
never both; every listed name is still registered; every case's `action` is a member of the real
transport. After PR 6, `logRowAction` and `untickRowAction` are covered and 22 names are listed. **The registry counts a case's primary action only.** `putOnAction` runs in E1 as setup and is listed as "a step of another case"; no second coverage mechanism is added for it.

**E6 · Three pins that keep the runner honest.** The runner's day object matches the page's, member
for member, read from `page.tsx`'s source (F36). The `cases/` directory and the list agree. Row
17's importer pin, failing closed, with its four planted negatives.

### The capability registry

**PR 10 introduces it, as § PR 10 has it:** one `as const` list of capabilities beside the register,
each `pending` or `implemented`, and two fields on the case type, `requires` and `status` (log rows
X3 and X14). PR 6 adds none of the three. What PR 6 leaves ready for it:

- `id`, `action` and `layer` are named as PR 10's register names them, and `action` is a contract
  member (`logRow`), never a Server Action's name. P18's function-name link is what turns one into
  the other.
- `steps` is one member, so PR 10 can make it optional for a `pending` case without reshaping a
  case that has it.
- PR 6's three cases are not RG ids and do not enter the register. They require nothing, because
  what they exercise shipped in Beta 0. The register is pinned to the spec's 37 live ids.
- X14's two assertions (active exactly when implemented; implemented means steps) read only
  registered cases.

### Size

| PR 6 as                               | Source                                                                                         | Verdict                                                                                          |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| One PR, rows 1 to 22 (P14 accepted)   | About 375 after the panel: about 95 in `packages/db`, about 280 in `apps/web/test`             | **Under the target, with little room.** The plan's ~380 holds, just. Chunk 0 stays at eleven PRs |
| Two PRs (P14 refused: the lift stays) | 6a: rows 1 to 5 and L1 to L5, about 260, of which about 110 moves. 6b: rows 6 to 22, about 265 | Each under the target. Chunk 0 is twelve, thirteen if PR 8 splits                                |

**If the one PR grows past 400,** it is cut in this order: row 19 first (six test files, no source),
then rows 1 to 5 as a PR of their own, which § The PRs already names as PR 6's cut. Tests and docs
are not in the count: about 340 test lines and two guide edits ride with it.

### Assumptions and unverified claims (PR 6)

"Probed" means the scratch run above. Everything else is unverified, with what settles it.

| #   | Claim                                                                                                                                                              | Status                                                                                                                                                                                                    | Probe                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| A6  | A Server Action runs in Vitest 5.1.1 against PGlite with the DB client, Clerk's `auth()`, the limiter and `next/cache` mocked                                      | **Probed, for three actions and the day's read.** The env module loads on the config's test `DATABASE_URL`, and `refresh()` is covered by the `next/cache` mock                                           | PR 6's `real-runner.test.ts` on CI                                                                                                                  |
| A7  | drizzle-orm 0.45.4 serves the app's DAL through its PGlite driver                                                                                                  | **Probed for the paths those calls take:** the membership lookup, the athlete read, the activity type, the put-on's locking read, the row writers' transactions, the resolver. Not for every DAL function | Each later case widens it                                                                                                                           |
| A12 | PGlite 0.5.16 boots and migrates inside a Vitest worker on CI's Linux runner under Node 22                                                                         | **Unverified.** `db:verify` runs the same PGlite there under `tsx`, not under Vitest                                                                                                                      | Row 5's test, on the PR's first CI run                                                                                                              |
| A13 | A test file under `apps/web` may import a module under `packages/db/scripts/verify/` by relative path, and it type-checks                                          | Probed for a module under `packages/db/src`. Both trees are in the db project's `include`                                                                                                                 | `pnpm typecheck` on PR 6's branch                                                                                                                   |
| A14 | No DAL function or writer the runner drives sends a statement on the root client while its own transaction is open. On PGlite's one connection that waits for ever | Read: nothing under `apps/web/lib` or `app` opens a transaction. Probed for the three writers. **A hang would not fail by name**                                                                          | A per-test timeout fails fast. A hang holds PGlite's one connection, so every later case would time out too: the first timeout is the one to read   |
| A15 | With `transaction` alone cut, each writer fails as `<its name> failed (DbTouched)`                                                                                 | **Read, not run:** `putOn`, `logRow` and `untickRow` each open `db.transaction` first. The whole cut was probed                                                                                           | E2 (b) is the probe                                                                                                                                 |
| A16 | The forwarding `Proxy` changes nothing a query does                                                                                                                | Probed: every step above ran through it, with methods bound to the real client                                                                                                                            | E1, which runs through the gate                                                                                                                     |
| A17 | An async `vi.hoisted` that imports a helper, read by `vi.mock` factories, works at Vitest 5.1.1                                                                    | In use on `main` (F34), and probed                                                                                                                                                                        | —                                                                                                                                                   |
| A18 | The import graph reads a dynamic `import()` inside `vi.hoisted` in a test file, so row 17's pin sees the edge it allows                                            | **Unverified**                                                                                                                                                                                            | The pin's planted dynamic-import negative. **No specifier-text fallback:** if the graph cannot see the edge, the pin fails and PR 6 fixes the graph |
| A19 | PGlite's `clone()` gives a case a private copy of a seeded database cheaply                                                                                        | **Unverified.** The method is declared in 0.5.16's types. Not needed by PR 6 (P19)                                                                                                                        | A timing probe, in PR 10's refresh                                                                                                                  |
| A20 | One PGlite for each runner file is affordable in memory beside the rest of the suite                                                                               | **Unmeasured**                                                                                                                                                                                            | The worker's resident size before and after boot, recorded in PR 6                                                                                  |
| A21 | The runner adds about 4 to 12 seconds to `pnpm test`                                                                                                               | Probed on one machine, alone                                                                                                                                                                              | The `quality` job's duration, before and after                                                                                                      |
| A22 | Nothing the runner needs arrives with PR 2 (#876)                                                                                                                  | Read: its `applied: false` is absent on a first success, and PR 6 asserts first successes only. Both PRs add a `describe` to `program-imports.test.ts`                                                    | Whichever merges second merges `main` in                                                                                                            |

### Risks (PR 6)

| Risk                                                                                                   | Mitigation                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Test time.** A PGlite boot in every runner file, in a suite several sessions run at once             | One runner file, one boot, closed in `afterAll` (and on a failed setup). Construction is in `vi.hoisted`, which no `beforeAll` budget bounds; migrate and seed are in `beforeAll` with one stated budget. PR 6 records module init, migrate, seed, cases and teardown separately. PR 10's 37 cases join this file's database, at milliseconds each |
| **Flakiness from load** ([lessons.md](../lessons.md) → "Load timeouts that look like failures")        | No case sleeps or reads the wall clock. Today is the fixture's, through the mocked time-zone read. A failure is re-run alone before it is called a defect, and no timeout is padded                                                                                                                                                                |
| **Flakiness from shared state.** Cases share one database                                              | P19's isolation contract: each case runs alone, owns its rows and asserts its start. The whole-cut control runs before E1 and can write nothing. A case that needs a clean household waits on A19                                                                                                                                                  |
| **A hang, not a failure,** if a writer ever uses the root client inside its transaction (A14)          | Not in that case alone: the held connection times out every later case. The runner fails fast and reads the first timeout. `db:verify` runs every writer on the same one connection, so a writer that did this would hang there first                                                                                                              |
| **The heavy-run rule.** The runner tempts a full local `pnpm test`                                     | Locally, the one file: `pnpm --filter web exec vitest run test/case-table`. The suite, `db:verify` and the mutation proof run on CI. Rows 1 to 3 change `packages/db/scripts`, so CI runs the mutation shards for the PR; no patch's context is touched (F38)                                                                                      |
| **Parity that is not honest: a fake counted as proof**                                                 | A case's expected values are written in the case, and both runners are held to them. PR 10's rule stands: a fake is never "implemented". E5 is a floor and says so                                                                                                                                                                                 |
| **Parity that is not honest: the two starts differ** (the fixture has logged rows, the seed has none)  | P16 and § The case type: a case asserts its start and finds rows by name. A case that needs the fixture's logged rows on the real side logs them as its own first steps                                                                                                                                                                            |
| **Parity that is not honest: the runner's objects are not the page's**                                 | The programs object is the page's own (`PROGRAM_ACTIONS`). The day object is pinned to `page.tsx` (E6). Extracting a day contract object is a production change in a file a lane's guide owns, and is left to the integration step that first wires a new member                                                                                   |
| **What the real runner does not prove:** revalidation, the limiter, the time-zone cookie, Clerk itself | Each is mocked at its edge and stays with its own test: the matrices, `rate-limit`'s tests, the session's tests, the smoke. The guide's new section lists them, so nobody reads a green case as covering them                                                                                                                                      |
| **The spike's database drifts from `db:verify`'s**                                                     | One bootstrap (rows 1 to 3) and one seed (F28). Row 5 pins that `createPglite()` stays unmigrated, which the harness's own test needs                                                                                                                                                                                                              |
| **A test-only membership writer is mistaken for a way to bind a real login**                           | Row 4 takes a PGlite handle it is given and no URL, mints its scope as a named `const` under `scripts/verify/` (F30), and row 17 pins its one importer in `apps/web`                                                                                                                                                                               |
| **The fallback is needed after all** (CI differs from the probe: A12)                                  | § PR 6's fallback stands: embedded Postgres in CI, about two more PRs. Run locally, it takes the heavy-run slot. Rows 6 to 14 do not depend on PGlite and carry over. Concurrency cases are real-Postgres only either way                                                                                                                          |

### Open questions (PR 6)

Both settled by the panel (2026-12-03):

1. **P14: the seeder's lift leaves PR 6.** It becomes a move-only PR of its own before chunk 2w's
   `copyStarter` PR (it regenerates four mutation patches), and that PR's plan inherits it.
   Production starter code never imports a fixture world. Log rows A6 and R5 are superseded on
   this point, not silently dropped.
2. **PR 6 adopts the shared factories in the three tests no guide owns.** Open #876, #877 and #883
   edit `program-builder.md` and `day-page.md`, so "while no lane is running" no longer holds. The
   three owned tests adopt them in one tests-only PR after PR 11 re-homes them.

**Not open:** where the bootstrap lives (P13), what a case is (P16), the control (P17), and which
PR owns the capability registry (P20).

### Amendment (2026-12-03): PR 6 is cut in two, by § Size's rule

Built, PR 6 came to about 455 source lines against the 400 target (the refresh estimated about 375):
the case type gained four real-only members, the gate observes transactions, and the three cases
each assert their start. So it is cut as § Size says, after row 19, which holds no source:

- **PR 6a: rows 1 to 5.** The bootstrap (`pglite.ts`), the harness and `verify.ts` built and
  migrated by it, and `seedTestHousehold` with its test. About 70 source lines. The direct reads row
  4 lists (`hiddenAtOf`, `storedSetsOf`) move to 6b, their first reader, so 6a exports nothing
  without one.
- **PR 6b: row 4's reads and rows 6 to 22.** The case table, both runners, the controls, coverage and
  the pins, stacked on 6a. About 385 source lines.

Neither half changes what the other proves. PR 10 still waits on both.

**What 6b built differently from § The case type and § The files, each for a reason in the code:**

- **The transport gained four real-only members.** `programNamed` (Put on needs a program, and a
  case never holds an id); `stored.counts` (E2 (a), (b) and E4 assert "stored state unchanged");
  `session` (E4 asserts who the mocked session returned and that they have no membership); and
  `withNoDatabase`. `readDay` always reads as the owner: reading is how a case observes.
- **E2 (c) runs inside E3,** through `withNoDatabase`, rather than as a second run of E3: on one
  database a second run would find its own row already logged, against P19.
- **E1 step 7 is the runner's,** not the case's: the real transport records the gate's
  observations around each Put on, ✓ and un-tick, so the case stays free of the gate.
- **`Case.from` is a string, checked by each runner, and the fake transport lives in
  `fake-runner.test.ts`** (row 9 folded into row 16). Outside the preview route only a test file may
  import the fakes and the fixtures (`app/design/program/fakes.test.ts`, `preview-registry.test.ts`),
  and a lane does not widen another guide's guard.
- **Row 17's pin also fails closed on blind spots:** every `apps/web` test file the graph cannot
  fully read is named (two, each loading third-party code through `createRequire`).

**Results.** A6 and A7: the real `putOnAction`, `logRowAction` and `untickRowAction` and the day's
read ran through the real household resolver, DAL and writers against the bootstrap's PGlite (E1,
E3, E4). A18: the graph reads the `import()` inside `vi.hoisted` (row 17's "the edge exists"). A15:
each writer fails as `<writer> failed (DbTouched)` with `transaction` cut (E2 (b)). A12 is settled
by the PR's first `quality` run. A20 and A21, locally over three runs: migrate 0.18 to 0.23 s, seed
0.25 to 0.30 s, the five real tests 0.15 to 0.2 s together, teardown 3 ms; the file 2.2 to 2.7 s,
two thirds of it import. The worker's resident size was about 1 GB before the database was built,
and seeding added about 12 MB, within the run-to-run spread. On CI the runner's file took 2.9 s;
the `quality` job ran 425 s on 6b, 472 s on 6a alone and 354 s on the `main` run before them, so
the job's run-to-run spread is larger than the file's cost.

**From the review panel (2026-12-03)**, each fixed in 6a or 6b:

- The stored-set read reports the prescription's set (`entries.prescription_set`), not the row's
  `idx`, keeps a soft-deleted row apart from a live one, and reads `reps`. The hide read compares
  the answer's token cast by Postgres with the stored stamp, and reads `hide_reason`, so it no
  longer prints the stamp with the writer's `hiddenAtText`.
- `seedTestHousehold` refuses any handle but a PGlite's at run time (`assertPglite`).
- A case may only start on the seeded world. E5 counts only cases the real runner runs. E1 step 7
  asserts exactly one transaction per write. (b) no longer depends on E1's rows. A refusal by a
  login with no household is asserted to open no transaction, so nothing was written to any table.
- The blind-spot pin lists each file's spots, so one more in a known file fails.

## Refresh · PR 5 (0b-ii) — 2026-12-03, before its code

Read against `main` at `59cc555f`, after PR 2 (#876) merged, with PR 3 (#900) open. § PR 5 stands
except where this section says otherwise. Ids continue the plan's: facts from F41, decisions from
P21, assumptions from A23. Panelled and reconciled on 2026-12-03 (§ Review-response log → PR 5
refresh panel). No implementation code is written before that.

_Roadmap alignment (2026-12-03): advances `BETA1-G1` chunk 0 (PR 5); gates PR 7, and migration (c),
whose reason CHECK waits for `MOVE_REASONS` on `main`. `MOT-1` reads the same reason list.
`BLOCK-1`'s odd and even weeks are the program's week, not an athlete's weekdays, so a weekday list
stays a set. `ID-1`'s six items hold: no shape names a login, a household or an age; the four writes
resolve the athlete through `getHouseholdScope()` when chunk 2w wires them; no role is added; no
shape carries `movedBy` or a zone. Checked against the private roadmap; nothing to add here._

**What changed from § PR 5.** `LOOK_AHEAD_DAYS` lands in a zod-free module, because
`lib/constants.ts` is client code on every route (F43). A required `weekdays` reaches the program
writer too, so `db:verify`'s 33 put-on drafts and the seed change with it (F45). A move names its
occurrence by its key (P23). The source day's "Moved to …" is a list of its own, on the
occurrence's home day (P28). **Two screens have no read in the spec:** the missed-workout sheet and
Move day opened from the program page (F49). They are not added here; § Open questions (PR 5), 1
asks the maintainer.

### What the code says today (PR 5's ground)

| #   | Fact                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Where                                                                                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F42 | `LOOK_AHEAD_DAYS = 6` is in the app, read by `day-nav.tsx`, `declared-day.ts` and `e2e/day-page.spec.ts`, and pinned by literal in `declared-day.test.ts`; `day-nav.test.ts` covers it through `day-nav.tsx`, naming it only in a title. Its docblock says it "bounds a view, never a write"                                                                                                                                                                                                                                                    | `apps/web/lib/constants.ts:LOOK_AHEAD_DAYS`                                                                                                                                                   |
| F43 | `lib/constants.ts` is client code on every route and takes values from `packages/shared` only through `@mat-plan/shared/values`, whose modules import no zod. A guard holds it, and PR 3 (#900) follows it for setup's constants                                                                                                                                                                                                                                                                                                                | `apps/web/test/client-routes-are-zod-free.test.ts`; `packages/shared/src/values.ts` (header)                                                                                                  |
| F44 | One weekday-list rule is already written twice inline: `usedOn` (Monday first by its docblock only) and `copyDraftSchema.weekdays` (may be empty)                                                                                                                                                                                                                                                                                                                                                                                               | `packages/shared/src/program/program-shapes.ts:usedOn`, `copyDraftSchema`, `distinct`                                                                                                         |
| F45 | **`assignDraftSchema` is parsed by the writer too.** `db:verify` builds **33** put-on drafts, most through `verifyPutOn`'s `tryIt` and `put`, which take `unknown`, so typecheck sees none. Five refusal rows expect `invalid` (a start yesterday, two days ahead, no athlete, an athlete twice, a program id that is no UUID): left without `weekdays` they would pass for the missing key, and patch 402's proof with them. The registry's `assignDraftSchema` example, the seed's put-on loop and 14 test drafts in `apps/web` build one too | `writers/program/assign.ts:putOn`; `scripts/verify/program.ts` (`tryIt`, `put`, the refusal table); `writers/program/seed-fixtures.ts`; `test-support/contract-schemas.ts`; `mutations/402-*` |
| F48 | A day's workout carries no move field. The source of a move stops listing the workout (Amendment 6, point 4). Ids on a day are ones the household can use now; hidden or purged they are `null` (C21, invariant 25)                                                                                                                                                                                                                                                                                                                             | `program/day-shapes.ts:dayWorkoutSchema`                                                                                                                                                      |
| F49 | **Two screens have no read.** The missed-workout sheet (chunk 4a, P3) and Move day opened from an athlete's row on the program page, which lists that program's occurrences from seven days back to the horizon, with home, "already moved" and started (prototype `moveOccurrences`, `pickOcc`). No K-row names either, and `ProgramView` carries no occurrence                                                                                                                                                                                | spec § Chunks (4a), D12, P3; `docs/prototypes/beta-1/index.html`                                                                                                                              |
| F50 | `tolerantDayPlanSchema` has no production reader; it serves the later-build fixture and the registry. It already fails on any unknown enum member other than a slot or an origin                                                                                                                                                                                                                                                                                                                                                                | `program/tolerant.ts`; `fixtures/later-build.ts`                                                                                                                                              |
| F52 | `ProgramView.athletes` carries `since`, `lastDay` and `alsoOn`, and no weekdays. It lists an athlete who starts tomorrow                                                                                                                                                                                                                                                                                                                                                                                                                        | `program-shapes.ts:programViewSchema`                                                                                                                                                         |
| F54 | ADR 0010 recognises a replayed move by its `change_id` on a move row of that athlete and program, and a replayed Change days by the stamps on a weekday row of that assignment                                                                                                                                                                                                                                                                                                                                                                  | `docs/decisions/0010-api-transports.md` (the replay table)                                                                                                                                    |
| F55 | A workout belongs to one program (`workouts.block_id`). Two live assignments of one athlete and program never cover one day: writer-held, flagged by `db:verify`                                                                                                                                                                                                                                                                                                                                                                                | `schema.ts:workouts`, `programAssignments` (docblock)                                                                                                                                         |

F41, F46, F47, F51 and F53 were in the draft and are cut: each restated a cited file.

### What this refresh settles

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Why                                                                                                                                                                                                                                                                                                                          | Rejected                                                                                                                                                                                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P21 | **One zod-free module, `packages/shared/src/program/schedule.ts`, values only:** `LOOK_AHEAD_DAYS` (moved, still `6`), `MOVE_AHEAD_DAYS = LOOK_AHEAD_DAYS`, `MISSED_MOVE_WINDOW_DAYS = 7`, `MAX_MOVED_ONTO_DAY = 2`, and `MOVE_REASONS` with `MoveReason` and `MOVE_REASON`. `values.ts` and the program barrel re-export them; `lib/constants.ts` re-exports `LOOK_AHEAD_DAYS` from `/values`, so none of its readers change. Its header says "values only, zod-free", so PR 7's dueness function goes elsewhere. The moved docblock is reworded: it now bounds a move as well as a view                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | F43. The two horizons share one literal, so they share one module, which the contract guide already owns                                                                                                                                                                                                                     | In `day.ts`, which imports zod. Left in the app, which `packages/shared` cannot import                                                                                                                                                                                                       |
| P22 | **Each value is pinned once, beside it.** `schedule.test.ts` pins `LOOK_AHEAD_DAYS`, the window, the cap and the reasons by literal; `declared-day.test.ts` keeps its behaviour test and loses its literal. **`MOVE_AHEAD_DAYS = LOOK_AHEAD_DAYS` is held by that one source line and review, not by a test:** `toBe` compares numbers, so a second `6` would pass                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Colocation (AGENTS.md). A test that cannot fail on what it names is worse than none                                                                                                                                                                                                                                          | The draft's "pinned by identity" assertion                                                                                                                                                                                                                                                   |
| P23 | **A move names its occurrence by K14's key.** `moveWorkoutSchema` is `{ clientId, profilePublicId, workoutPublicId, firstDueDay, toDay, reason? }`; the workout names its program (F55); a move home is `toDay === firstDueDay`. **An unmoved workout's `firstDueDay` is its day,** and `dayWorkoutSchema`'s docblock says so. **Two inputs get an answer now,** in `PROGRAM_REFUSALS`' order docblock: a `firstDueDay` past today + `MOVE_AHEAD_DAYS` is `invalid`, checked with the input; a `firstDueDay` on which no occurrence of W exists for that athlete is `not_found`, as an unknown id is. **An occurrence with a move row on that key exists whatever the week now says,** so a move home to a day W is no longer regularly due on reaches P2 and answers `not_scheduled` (RG45), never `not_found`; without a move row, it exists when W was regularly due on `firstDueDay`. **The full order, written once in that docblock:** the transport words, then `invalid` (the input, the horizon), then **replay**, looked up by `clientId` on that athlete and program's move rows and never through current dueness (F54; § PR 8, step 1), then a move to the day the occurrence is on, then `not_found`, then P2's refusals. So a week edit that removes home after a move home still answers that move's replay with its success (RG43), and an older move's replay with `moved_home` (RG40)                                                              | The spec lets a day list W once while both its regular and a moved occurrence land there, so a day does not name an occurrence. ADR 0010 looks a move up by athlete and program (F54). Without the two answers, PR 8's fake and 2w's writer would each pick one                                                              | A `fromDay` key: ambiguous on that day. A `programPublicId` as well: a second way to name the program, and a mismatch to refuse. A new word for a missing occurrence: P2 lists none, and `not_found` already means "no such thing of yours"                                                  |
| P24 | **The receipts.** `moveWorkoutResultSchema`'s success is `{ ok: true, fromDay, toDay }`; `fromDay` equals `toDay` for a move to the day the occurrence is on. `changeDaysResultSchema`'s is `{ ok: true, added, dropped, from }`: two disjoint weekday lists, either may be empty, and the day the change applies from. **A Change days is all or nothing:** one `already_on_day` refuses the whole change. **A move home's replay rebuilds `fromDay` from the one row of its cleared group with no `superseded_at`:** the row that was active when it was cleared, whose `to_day` is where the occurrence sat. Every row of the chain carries the same `cleared_by_client_id` once (c) drops its one-marker CHECK, so the stamp alone names several `to_day`s. **A Change days replay never writes again once a stamp is recognised;** where its `from` or a dropped day cannot be rebuilt (§ Risks (PR 5), bounds (b) and (c)), what it answers is the Delta's (§ PR 11, item 4)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | § PR 5: a durable receipt, rebuilt from stored rows. A no-op stores nothing and still answers                                                                                                                                                                                                                                | `canMoveBack`, a reason or ids in a receipt                                                                                                                                                                                                                                                  |
| P25 | **`changeDaysSchema` is `{ clientId, profilePublicId, programPublicId, weekdays }`.** No effective day is sent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | The spec's rule (§ The way back)                                                                                                                                                                                                                                                                                             | An `effectiveFrom` in the input                                                                                                                                                                                                                                                              |
| P26 | **One weekday-list piece, two strengths.** `weekdayListSchema` (zero to seven, each once) beside `distinct`; `usedOn`, `copyDraftSchema.weekdays` and the receipt's two lists use it. `athleteWeekdaysSchema = weekdayListSchema.min(1)`, for Put on's and Change days' `weekdays` and the read's `days.weekdays`. **"Monday first" is a reader's order, stated in docblocks as `usedOn` states it, not refined**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | F44: the rule's third and fourth copies are the trigger to extract it. An order refine on an input would refuse a valid set                                                                                                                                                                                                  | Four inline spellings. An order refine                                                                                                                                                                                                                                                       |
| P27 | **Put on's `weekdays` is required, and only the action guards "all seven"** (`invalid` otherwise), inline, until chunk 2w's dated Put on deletes it. **The schema states the final contract** (one to seven), and **the fake accepts any valid list,** so lane P can build Put on's input against it; it neither keeps nor returns the list, so a re-read shows no `days` until PR 8's fake does (owed). Every writer caller sends all seven: one file-scoped `draft()` builder in `verify/program.ts` for its 33 drafts (27 in `verifyPutOn`, six in `verifyProgramReads`, `verifyReorderPrograms`, `verifyTakeOff` and `seedViewWorld`), two new writer refusal rows (no `weekdays`; `[]`), and the seed's one put-on. Six weekdays is the action's refusal and is tested there; the writer takes six and writes seven                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | The deployed writer writes all seven whatever it is sent, and the action is the one path to it at G1. F45: the builder keeps each refusal row testing its own defect                                                                                                                                                         | The guard as a `.refine` on the schema: the frozen contract would then change at 2w, and the fake could not accept a subset. The guard in the writer: patch 402's function, which 2w replaces. A `[...WEEKDAYS]` typed 33 times. A builder local to `verifyPutOn`: six drafts sit outside it |
| P28 | **A move on a day: one piece, two places.** `dayMoveSchema` is `{ fromDay, toDay, firstDueDay, reason?, canMoveBack? }`, the occurrence's active move. **On the destination,** `dayWorkoutSchema.moved?`. When W's regular occurrence and a moved one both land on D, D's one entry carries `moved` and is the moved occurrence. **On home,** `dayPlanSchema.movedAway?`: `dayMoveSchema` with a non-null `{ programPublicId, workoutPublicId, name }` piece, in the order `workouts` would list them. So a chained move (D → T1 → T2) reads "Moved to T2" on D, and T1 lists nothing. **Only a live workout of a live program is listed** in either place. `canMoveBack` is `z.literal(true).optional()` (F5): the standing flag on a re-read. **The toast's Move back targets the receipt's `fromDay`.** When that is not `firstDueDay`, the client decides from its receipt and the constants (a past day is never offered). **When it is `firstDueDay` (a move home), the toast offers it only when the re-read after the move shows that occurrence with `canMoveBack: true`,** in `moved` on the destination or `movedAway` on home: whether W is still regularly due at home is a fact only the server has. A move retried after a lost response and a week edit gets its old receipt (RG22) and a re-read with no `canMoveBack`, so no Move back (RG45). Where no re-read shows the occurrence (Move day from the program page), it is open question 1's read | Home is where the occurrence key leads (chunk 1's index note) and where P4's "Moved to" belongs. An entry in `workouts` would be rendered and counted by the shipped screens, which PR 7's proof refuses. Live-only keeps C21 without nullable ids. The receipt alone cannot tell whether home is still due (Codex read, C4) | A `movedTo` on a workout kept in `workouts`. Listing on the last source day (T1). Nullable ids                                                                                                                                                                                               |
| P30 | **An athlete's weekdays on the program page: `programViewSchema.athletes[].days?`,** `{ weekdays, from }`. `from` is the later of the change's effective day (today, or tomorrow when that program is logged today) and the athlete's `since`; `weekdays` are those in effect on `from`. `changeDaysResultSchema.from` follows the same rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | The spec opens the sheet on the proposed effective day's weekdays. An athlete who starts tomorrow has none in effect today, and P5 (G1b) makes later starts common                                                                                                                                                           | Today's weekdays only: wrong when today is logged, and empty for a later start                                                                                                                                                                                                               |
| P32 | **No `started` and no `canMove` flag.** A screen offers Move day on a workout with no row `logged` or `unticked`, inside the window and the horizon; the server's refusal decides                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Every fact is already on the read. `canMoveBack` is a flag because it needs facts the read lacks                                                                                                                                                                                                                             | A `movable` flag: a fourth copy of `decideMove`                                                                                                                                                                                                                                              |

P29 and P31 were in the draft and are withdrawn (log rows R1 and R6). P33 is folded into the rows
below.

### The shapes

```ts
// program/schedule.ts: values only, zod-free (P21)
export const LOOK_AHEAD_DAYS = 6;
export const MOVE_AHEAD_DAYS = LOOK_AHEAD_DAYS;
export const MISSED_MOVE_WINDOW_DAYS = 7;
export const MAX_MOVED_ONTO_DAY = 2;
export const MOVE_REASONS = ['rest', 'competition', 'travel', 'family', 'other'] as const;

// program/pieces.ts
export const moveReasonSchema = z.enum(MOVE_REASONS);

// program/program-shapes.ts (P26, P30)
export const weekdayListSchema = z.array(weekdaySchema).max(WEEKDAYS.length).refine(distinct);
export const athleteWeekdaysSchema = weekdayListSchema.min(1);
// usedOn, copyDraftSchema.weekdays            → weekdayListSchema
// assignDraftSchema gains                     weekdays: athleteWeekdaysSchema
// programViewSchema.athletes[] gains          days: z.object({ weekdays: athleteWeekdaysSchema, from: isoDaySchema }).optional()

// program/writes.ts (P23 to P25)
export const moveWorkoutSchema = z.object({
  clientId: lowerCaseUuidSchema, // the move's change_id
  profilePublicId: lowerCaseUuidSchema,
  workoutPublicId: lowerCaseUuidSchema,
  firstDueDay: isoDaySchema, // with the athlete and the workout, the occurrence (K14)
  toDay: isoDaySchema, // both horizons need today: decideMove's (PR 8)
  reason: moveReasonSchema.optional(),
});
export const moveWorkoutResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), fromDay: isoDaySchema, toDay: isoDaySchema }),
  z.object({ ok: z.literal(false), reason: programRefusalSchema }),
]);
export const changeDaysSchema = z.object({
  clientId: lowerCaseUuidSchema,
  profilePublicId: lowerCaseUuidSchema,
  programPublicId: lowerCaseUuidSchema,
  weekdays: athleteWeekdaysSchema,
});
export const changeDaysResultSchema = z.discriminatedUnion('ok', [
  z
    .object({
      ok: z.literal(true),
      added: weekdayListSchema,
      dropped: weekdayListSchema,
      from: isoDaySchema,
    })
    .refine((r) => r.added.every((d) => !r.dropped.includes(d))), // disjoint
  z.object({ ok: z.literal(false), reason: programRefusalSchema }),
]);

// program/day-shapes.ts (P28)
const dayMoveSchema = z.object({
  fromDay: isoDaySchema,
  toDay: isoDaySchema,
  firstDueDay: isoDaySchema,
  reason: moveReasonSchema.optional(),
  canMoveBack: z.literal(true).optional(),
});
const liveWorkoutRefSchema = z.object({
  programPublicId: lowerCaseUuidSchema,
  workoutPublicId: lowerCaseUuidSchema,
  name: workoutNameSchema,
});
// dayWorkoutSchema gains  moved: dayMoveSchema.optional()
// dayPlanSchema gains     movedAway: z.array(dayMoveSchema.extend(liveWorkoutRefSchema.shape)).optional()
```

### The files

"Source" is the plan's count: no tests, no docblocks, no docs; test-support files that are not
`*.test.ts` count as source, as in PR 6's refresh.

| #   | Path                                                                                                                                                                                                                                  | Change | What                                                                                                                                                           | Source |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | `packages/shared/src/program/schedule.ts`                                                                                                                                                                                             | NEW    | P21's five values, `MoveReason`, `MOVE_REASON`. Imports only `../key-by-self`                                                                                  | ~10    |
| 2   | `packages/shared/src/values.ts`, `program/index.ts`                                                                                                                                                                                   | EDIT   | Re-export row 1; the four write types                                                                                                                          | ~5     |
| 3   | `apps/web/lib/constants.ts`                                                                                                                                                                                                           | EDIT   | `LOOK_AHEAD_DAYS` re-exported from `/values`; its docblock moves to row 1, reworded                                                                            | ~1     |
| 4   | `packages/shared/src/program/pieces.ts`                                                                                                                                                                                               | EDIT   | `moveReasonSchema`                                                                                                                                             | ~1     |
| 5   | `packages/shared/src/program/program-shapes.ts`                                                                                                                                                                                       | EDIT   | `weekdayListSchema`, `athleteWeekdaysSchema`, `usedOn` and `copyDraftSchema` onto the piece, `assignDraftSchema.weekdays`, `programViewSchema.athletes[].days` | ~10    |
| 6   | `packages/shared/src/program/day-shapes.ts`                                                                                                                                                                                           | EDIT   | `dayMoveSchema`, `liveWorkoutRefSchema`, `moved`, `movedAway`                                                                                                  | ~18    |
| 7   | `packages/shared/src/program/writes.ts`                                                                                                                                                                                               | EDIT   | The four write schemas and their types                                                                                                                         | ~32    |
| 8   | `packages/shared/src/program/actions.ts`                                                                                                                                                                                              | EDIT   | The order docblock gains the two answers of P23. No word is added                                                                                              | 0      |
| 9   | `packages/shared/src/test-support/contract-schemas.ts`                                                                                                                                                                                | EDIT   | Four writes (two inputs, two results) and three pieces, each with an input it accepts; `assignDraftSchema`'s example gains `weekdays`                          | ~40    |
| 10  | `apps/web/app/programs/actions.ts`                                                                                                                                                                                                    | EDIT   | `putOnAction`: `invalid` unless all seven, before the DAL (P27)                                                                                                | ~2     |
| 11  | `apps/web/components/program-builder/put-on-dialog.tsx`                                                                                                                                                                               | EDIT   | Sends `weekdays: [...WEEKDAYS]`. Nothing on the screen changes                                                                                                 | ~2     |
| 12  | `packages/db/src/writers/program/seed-fixtures.ts`                                                                                                                                                                                    | EDIT   | The put-on sends `[...WEEKDAYS]`, with its import                                                                                                              | ~5     |
| 13  | `packages/db/scripts/verify/program.ts`                                                                                                                                                                                               | EDIT   | One file-scoped `draft()` for its 33 drafts, in five functions; two refusal rows                                                                               | ~15    |
| 14  | `packages/shared/src/program/schedule.test.ts`, `moves.test.ts`                                                                                                                                                                       | NEW    | Below                                                                                                                                                          | test   |
| 15  | `read-shapes.test.ts`, `shapes.test.ts`, `id-case.test.ts`, `owed.test.ts` (all `program/`)                                                                                                                                           | EDIT   | Below                                                                                                                                                          | test   |
| 16  | `apps/web`: `app/programs/actions.test.ts`, `lib/dal/program/program-dal.test.ts`, `app/design/program/fakes.test.ts` (one local `draft()`), `put-on-dialog.test.tsx`, `contract-exports.test.ts`, `lib/entries/declared-day.test.ts` | EDIT   | Drafts gain seven weekdays; the guard's tests; the new types from the barrel; the literal pin moves to row 14                                                  | test   |
| 17  | `docs/features/program-contract.md`, `program-builder.md`, `program-writers.md`                                                                                                                                                       | EDIT   | The move's reads and the weekday rule; one line each for Put on's guard and the 33 drafts                                                                      | docs   |
| 18  | This plan and a changelog fragment                                                                                                                                                                                                    | EDIT   | A9 takes its result                                                                                                                                            | docs   |

**No fixture, member or fake member** (P5). The fake's `putOn` is unchanged: it parses the new
schema and accepts any valid list. That proves input acceptance only; keeping and returning the
list is PR 8's fake (owed).

### Tests and their controls

- **`schedule.test.ts`:** `LOOK_AHEAD_DAYS` 6, the window 7, the cap 2, the five reasons by name in
  order. The zod-free guard (F43) reaches row 1 through `constants.ts`.
- **`moves.test.ts`:**
  - **The list rule, by name, for both inputs:** `[]`, a repeat and `7` are refused; one weekday
    and all seven, in any order, parse. **Control:** `copyDraftSchema` and the receipt's lists take
    `[]`.
  - `moveWorkoutSchema`'s keys are exactly the six; `reason` may be left out and refuses `null` and
    an unknown word; `toDay === firstDueDay` parses.
  - The receipts: `fromDay === toDay` parses; a success without `fromDay` is refused; `added` and
    `dropped` both empty parse, and a weekday in both is refused. Each `PROGRAM_REFUSALS` word and
    a `TransportRefusal` parse as both results.
  - **The reads, by hand:** a day with a moved-in workout and a `movedAway` entry parses with
    exact keys; `canMoveBack: false` is refused; a `movedAway` entry with a `null` id is refused;
    `days.weekdays: []` is refused; a `ProgramView` without `days` still parses.
- **`read-shapes.test.ts`:** the premise lists gain the four writes; the walker finds
  `canMoveBack` under `movedAway` (inside an array, so a walker that stopped early fails).
- **The guard:** `putOnAction` answers `invalid` for six weekdays **without calling the DAL**, and
  `ok` for seven. The fake answers `ok` for six (the control that it is the action's rule only; input acceptance, not a
  re-read).
- **`db:verify`:** the two new rows (no `weekdays`; `[]`) answer `invalid` from the writer's
  parse, and every other row, in all five functions, carries all seven through `draft()`, so each
  still tests its own defect.
- **`owed.test.ts` gains:** chunk 2w's dated Put on deletes the action's guard; Change days'
  replay reads both stamps on soft-deleted rows too; PR 8's vectors for P23's two answers, the
  listed-once case, a move home's replay after a week edit removed home (its success, RG43) and an
  older move's (`moved_home`, RG40), and a move home's replay `fromDay` from its terminal row; PR 8's
  fake keeps Put on's weekdays and returns them as `days`; a toast offers a move home's Move back
  only from the re-read's `canMoveBack`; the resolver fills `moved`, `movedAway`, both `canMoveBack`s and `days`, live
  workouts only; the tolerant read decides every enum on a day's read together, with the second
  transport (R6).

### Size

About **140 source lines** (rows 1 to 13): about 65 in the shapes, 40 in the registry, 35 in callers.
Tests are about 200 more. **Under the target.**

### Assumptions and unverified claims (PR 5)

| #   | Claim                                                                                      | Status                                                                                                  | Probe                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| A9  | The Put-on dialog is `assignDraftSchema`'s only web caller besides the action and the fake | **Searched (2026-12-03):** no e2e builds a draft                                                        | `pnpm typecheck` covers the web callers only                                                                                     |
| A23 | Every `AssignDraft` built in `packages/db` is in rows 12 and 13                            | Searched by `profilePublicIds:`, not by `putOn(`: `tryIt` takes `unknown`, so typecheck cannot see them | `db:verify` and the e2e seed on CI; the two new refusal rows. Grep at `1c3d8861`: 27 in `verifyPutOn`, 6 in four other functions |
| A25 | `values.ts` re-exporting row 1 keeps the six roots zod-free                                | Read: row 1 imports only `key-by-self.ts`, which is zod-free                                            | `client-routes-are-zod-free.test.ts` on the branch                                                                               |
| A26 | The new read pieces cost the program and day routes under 0.5 KiB                          | **Unmeasured.** The writes are on the subpath                                                           | CI's bundle step, against #900's head                                                                                            |

### Risks (PR 5)

| Risk                                                                  | Mitigation                                                                                                                                                                                          |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A `db:verify` draft missed by the builder passes for the wrong reason | Every draft goes through `draft()`; the two new rows prove a missing or empty list is refused (six weekdays is the action's refusal, not the writer's)                                              |
| A tab holding the pre-deploy page sends no `weekdays`                 | It gets `invalid` once, which the dialog shows as "the day changed"; a reload heals it. Making a key required is breaking under ADR 0010 §2, and is safe only because no other transport exists yet |
| `canMoveBack` and `days` are stale by the time of the tap             | Both belong to one read, as § PR 8 says of `canMoveBack`. The write decides, with a word every screen handles                                                                                       |
| PR 5 edits lane P's dialog, its test and its guide                    | Before Gate A, with no lane P PR open on them (parallel-work gate 1)                                                                                                                                |
| A Change days replay cannot be answered from a stored fact (below)    | Stated bounds in a spec Delta before the freeze (§ PR 11, item 4; Q&A Desk, 2026-12-03)                                                                                                             |

**Change days' replay, four bounds** (the correctness lens, R11). (a) The replay lookup must read
soft-deleted rows for **both** stamps, or adding Wednesday and dropping it the same day lets a
replay of the add re-add it. (b) When every row a change touched was soft-deleted, no stored column
holds its `from`. (c) After the 48-hour purge, a change recognised by a surviving stamp answers a
shorter `dropped`. (d) All or nothing (P24). (a) is an `owed.test.ts` line; (b) and (c) are replay
rows with no stored fact, which the spec says change the contract by a Delta before the freeze. They
were answered by the Q&A Desk, maintainer-confirmed (2026-12-03): both become stated bounds in a spec Delta before the freeze (§ PR 11, item 4), with no new column in (b). **The answer this refresh recommends for that Delta** (the Codex read, C1): a change recognised by a
surviving stamp never writes again; where its `from` cannot be rebuilt, it answers the replay's own
effective day as `from`; `dropped` and `added` hold what the surviving stamps show. That is the
"smaller success" the ruling's wording for (c) already names, applied to (b) as well, pinned beside
RG22. `questions/contract-refresh-2.md` on the board carries it to the Delta's author.

### Open questions (PR 5)

1. **For the maintainer: what do the missed-workout sheet and Move day on the program page read?**
   Neither has a read (F49). The draft proposed `DayPlan.missed` for the first, and the panel found
   the second. Both are shapes the spec does not name, so each needs the maintainer's yes and a
   dated spec Delta before its code. **The recommendation:** one per-athlete list of that athlete's
   movable occurrences, from `MISSED_MOVE_WINDOW_DAYS` back to `MOVE_AHEAD_DAYS` ahead, each with
   its `firstDueDay`, the day it sits on and whether it is started, on `ProgramView.athletes[]`, and
   its missed part on today's `DayPlan`. It is built in a PR of its own before PR 7, whose
   inventory then gains "a today with a missed list" and "an athlete's occurrences". The other
   answer, that G1's Move day opens only from a day's workout, removes the program page's half.
2. **Not PR 5's:** whether a past day's own page names its missed workout, as the prototype does.
   Today's resolver omits a workout with no logged row from a closed day. It is chunk 2's resolver
   and lane L's screen.

**Not open:** where the constants live (P21), how a move names its occurrence (P23), the receipts
(P24), where "Moved to …" sits (P28), Put on's guard (P27).

## Refresh · PR 9 (0d-iii) — 2026-12-04, before its code

Read against `main` at `b2f8bde2`, after PR 2 (#876) merged, with PR 3 (#900) and PR 5's refresh
(#905) open. § PR 9 stands except where this section says otherwise. Ids continue after #905's:
facts from F56, decisions from P34, assumptions from A27. Panelled and reconciled on 2026-12-04
(§ Review-response log → PR 9 refresh panel). No implementation code is written before that.

_Roadmap alignment (2026-12-04): advances `BETA1-G1` chunk 0 (PR 9); gates PR 11's freeze and the
screens of chunks 3a, 4a and 5a. It is `I18N-1`'s first step: that row plans a rule against raw
strings in JSX, and this guard is that rule for the lanes' files (P39). L17 keeps a child's
weigh-in lines a plain difference; nothing in G1 stores a weight goal, and `FUEL-1` (adults first)
is the first row that could make a weigh-in line differ by profile kind. ADR 0010: copy is not on
the wire, and L17's list sits in `packages/shared` so a second client is held to the same words.
`ID-1`'s six items hold: nothing here names a login, a household, a role or an age, and L17 reads
the existing `kind` (whether through a selector is § Open questions (PR 9), 1). Checked against the
private roadmap; nothing to add here._

**What changed from § PR 9.**

- **The guard scans every file in the lanes' lists, not only new ones** (P39): today eight
  strings in four of their 56 files are written inline in JSX (F57), and PR 9 keys them first.
- **PR 9 carries about 25 strings, not "the G1a strings"** (P34): the prototype has about 240
  (F62). Each lane's screen PR takes the rest from it, under P35's rule for the nine places it and
  the spec disagree, and the move's refusal lines go to chunk 4a with their shape settled (P40).
- **`isChildProfile` has no reader in G1a** (F60, F61). The refresh recommends it waits, and asks.

### What the code says today (PR 9's ground)

| #   | Fact                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Where                                                                                                                                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| F56 | Copy lives in 29 `*_COPY` maps. Lane L's is `DAY_COPY`; lane P's are the maps in `builder-text.ts`; **lane O has no copy module.** `BODYWEIGHT_COPY` and `NO_HOUSEHOLD_COPY` are in `lib/constants.ts`, which no lane owns and the spec's list of non-lane files does not name. `NO_HOUSEHOLD_COPY`'s importers are `app/p/page.tsx`, two `components/onboarding/` files and their tests; `sign-out.tsx` and the DAL name it only in comments                                                                                                                                                                                                                                                                           | `components/day/day-copy.ts`; `components/program-builder/builder-text.ts`; `lib/constants.ts`; spec frontmatter                     |
| F57 | **Of the 56 `.tsx` files in the three lanes' lists, four show JSX text that is not from a map, eight strings in all:** "Weight" and "Unit" (`bodyweight-form.tsx:125`, `:151`), "Loading…" (`app/programs/loading.tsx:14`), four in `day-nav.tsx` (`label` props at `:133` and `:144`, an `aria-label` inside a ternary at `:168`, an sr-only child at `:192`), and an `ariaLabel` prop on a component (`app/settings/athlete-list.tsx:330`). **Outside JSX, `day-nav.tsx:69–71`'s `relativeDay` builds three more** ("Today · …", "Yesterday · …", "Tomorrow · …"; its "Today" is a second spelling of `DAY_TODAY_COPY`'s). The first scan found six: it did not walk into a ternary and read six attribute names only | Three TypeScript-AST scans at `b2f8bde2`, the last with P39's rules (A27)                                                            |
| F58 | **`I18N-1` plans an ESLint rule** against raw strings in JSX. `react/jsx-no-literals` (installed through `eslint-config-next`) flags JSX text, a string child and a template child, and **misses a string in a ternary's branch or after `&&`, and flags a glyph-only child**: probed with this repo's config on nine planted cases                                                                                                                                                                                                                                                                                                                                                                                     | `docs/plan.md` → `I18N-1`; a scratch `ESLint.lintText` probe (2026-12-04)                                                            |
| F59 | An AST-walking source guard exists, over the file helper the new one needs. A guard that reads files rather than importing them runs before push only when listed as a scanner                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `apps/web/test/no-age-fields.test.ts`; `test/source-scan.ts:appSources`; `.github/scripts/test-changed.mjs:REQUIRED_SCANNERS`        |
| F60 | **No production code asks whether a profile is a child.** The one compare is `PROGRAM_READ_KIND`, in a query, whose docblock calls it a stopgap and not a rule of the domain                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `packages/shared/src/programming.ts:PROGRAM_READ_KIND`; `queries/program-day.ts`                                                     |
| F61 | **The prototype's weigh-in lines are one wording for every profile and carry no cut, goal or rate word.** L12's line passes the signed difference, not the weight: "Since Tue: −0.4 lb (0.4 lb less)"; another unit gets its own line. L13's note adds a percentage. G1a stores no goal and computes no rate                                                                                                                                                                                                                                                                                                                                                                                                            | `docs/prototypes/beta-1/index.html`: `bw.since`, `bw.sinceOther`, `bw.sure` (about lines 2938–2943, 3309–3310, 3419–3425, 8589–8593) |
| F62 | **The prototype carries about 240 G1a strings with no code equivalent** (lane L about 45, P about 150, O about 45); the spec quotes about 20. They disagree in nine places, each one a behaviour a spec Delta changed after the prototype was accepted, and **several prototype keys are now false** (P35)                                                                                                                                                                                                                                                                                                                                                                                                              | The prototype's `COPY` object (lines 2314–3735); spec § Acceptance criteria, § Deltas 2 and 5                                        |
| F63 | **`NO_HOUSEHOLD_COPY` forbids "yet"** by a recorded UX finding (F6, 2026-10-28): the wrong-account case never resolves by waiting. Spec O1 quotes "not linked yet". **Its `next` line is false at G1:** it says replying to the invitation reaches the person who set this up, and the runbook says a reply to Clerk's invitation is not known to reach anyone                                                                                                                                                                                                                                                                                                                                                          | `lib/constants.ts:NO_HOUSEHOLD_COPY`; spec O1; `docs/runbooks.md` (the deletion procedure)                                           |
| F64 | **None of the six move words (#876) has copy.** The prototype's lines take context (`{date}`, `{n}`, `{home}`; `started` has a today and a past form) and it has none for `not_scheduled`, `already_on_day` or `moved_home`. The day's refusals return `{ message, reload }` from an exhaustive `switch`; the builder's fall to `SAVE_FAILED` by `default`. **PR 5's move result answers any of the twelve program words**                                                                                                                                                                                                                                                                                              | `day-copy.ts:refusalCopy`; `builder-text.ts:saveRefusal`; `program/actions.ts:PROGRAM_REFUSALS`; #905's P24                          |
| F65 | **L15's "— × 20 sec" names a unit spelling the day page does not use.** The day's prescription text is `quantityText`, which writes "20 s", as the prototype does; `formatValueUnit` writes "20 sec"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `packages/shared/src/program/quantity-text.ts:SECONDS_SUFFIX`; `components/day/row-parts.tsx`; `lib/entries/format-value-unit.ts`    |

### What this refresh settles

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Why                                                                                                                                                                                                                                                      | Rejected                                                                                                                                                                                                                                                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P34 | **What PR 9 carries:** the G1a strings the spec quotes, and the weigh-in wording L17 governs (L12 Simple's line, L13's note), which the spec puts "in 0d's copy deck" (§ The strings). **Not the prototype's other ~215:** each lane's screen PR moves its screen's strings from the prototype into its own module, under its UX panel, with P35 applied; the guard makes them keyed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | The spec's lesson is met by an accepted source plus its conflicts settled before anyone builds. Copy with no screen is read twice, here blind and again beside the screen (log row S3's reasoning)                                                       | All ~240 here; or the refusal lines too (P40)                                                                                                                                                                                                                                                                                               |
| P35 | **Where the spec and the prototype disagree, the spec wins, and these prototype keys are struck:** `first.starterHint`, `starter.listLine`, `starter.written` (they say "not by AI"; the starter's line is Delta 2's, item 3); `move.missedIntro`'s "an older one needs one", `reason.hint` and `move.need.reason` (a reason is optional, item 2); `move.effect.noUndo`, every `undo.*` and `undone.*` key, `week.undoLabel` (no Undo; Move back, and Change days as its own way back, item 1); `move.noneComing`'s "next two weeks" (`MOVE_AHEAD_DAYS`, item 6); `setup.defaultName` ("Home", Delta 5's launch answers, item 4). The prototype's `past_day` line ("Pick today or later") predates the move-home exception and is chunk 4a's to reword (P40). **Two settled the other way:** the old day's line names the workout, because the card has left that day and P4's quote fixes the line's shape (reason only when given), not its subject; and L15's time unit is the day page's "s" (F65), with L15's text corrected in PR 11's docs fixes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | The prototype was accepted before Deltas 2 and 5; each item cites the Delta that changed it                                                                                                                                                              | Prototype-first: it brings back Undo, a required reason, and two contradicting claims about AI on one first-run screen                                                                                                                                                                                                                      |
| P36 | **Homes: lane copy in lane folders, and no lane writes `lib/constants.ts` after Gate A.** Lane L: `DAY_COPY` for L4, L7, L11, P4's lines and Move back; a new `components/day/weigh-in-copy.ts` (`WEIGH_IN_COPY`) for L12 and L13, which G1b's weigh-in lines join. Lane P: a new `components/program-builder/move-copy.ts` (`MOVE_COPY`), which chunk 4a fills; `ITEM_PICKER_COPY` for P8. Lane O: a new `components/onboarding/onboarding-copy.ts`, and **`NO_HOUSEHOLD_COPY` moves into it** (its readers are components and one page, F56). PR 11 records `lib/constants.ts` as integration-only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | The architecture lens: a shared file two lanes edit after Gate A is the deck § Alternatives rejects. `BODYWEIGHT_COPY` stays where it is (16 readers, and `singleValueCopy` is shared with `PRACTICE_COPY`); only new weigh-in lines go to lane L's file | One `G1_COPY` file; moving `BODYWEIGHT_COPY` whole                                                                                                                                                                                                                                                                                          |
| P37 | **L17's list is `CHILD_WEIGH_IN_EXCLUDED_WORDS`, in `packages/shared/src/bodyweight.ts`,** from the barrel only (no client reads it). The spec's eleven, their inflections, and the everyday descent words: cut, lose, loss, lost, drop, shed, down, goal, target, pace, left, to go, per day, per week, a day, a week, make weight, weight class. **One matcher, `excludedWordsIn(line)`, beside the list:** stems for the single words (so "cuts", "losing", "targets" and "pacing" match), whole phrases, case-insensitive, and `/day`, `/wk`, `/week`; a red and green table pins it. **Its first reader is PR 9's `weigh-in-copy.test.ts`,** the test chunk 3a's L17 test extends: every `WEIGH_IN_COPY` member rendered for a `PROFILE_KIND.kid` fixture with a loss, failing on any match, **and on any weight figure (a number with a weight unit) that is not the fixture's weight, its reference or their difference, or any percentage** (the spec's second clause, "a rate or an amount left to lose"). A reference's day and clock time are labels, not figures: the fixtures include a dated reference, formatted by `formatDayShort`, and one with a time. **The figure clause has red cases of its own, with no listed word in them:** a rate ("0.5 lb daily"), an amount left ("3 lb more to reach 80 lb") and a percentage ("1.2% lighter"); the word list's red cases are separate. **L13's note drops the percentage, for every profile:** it adds nothing to catching a typo, and a share of bodyweight is how a cut is talked about | The spec names one exported list, and the lines it rules on land here. One wording for every profile keeps P38's answer open                                                                                                                             | A list in `apps/web`: a second client would hold its own copy                                                                                                                                                                                                                                                                               |
| P38 | **`isChildProfile` is recommended to wait** for the first string that differs by kind. With one wording for every profile (F61, P37), it would choose between equal strings                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | No reader in G1a (F60). L17 is held by the list and its test on a `PROFILE_KIND.kid` fixture                                                                                                                                                             | Kept: a branch that cannot be told from its absence. **Asked** (§ Open questions (PR 9), 1): the spec says the wording "is keyed on the existing `kind`"                                                                                                                                                                                    |
| P39 | **The guard is a Vitest AST test, `apps/web/test/copy-is-keyed.test.ts`, over every `.tsx` under `COPY_KEYED_PATHS`.** That constant starts as the three lanes' UI entries (their `.tsx`-bearing directories and files), and **it widens toward `I18N-1`'s "every user-facing path" and does not narrow when G1's lanes end**: it is the rule's reach, not a copy of the lanes. **The floor is per entry, not a total:** each entry is read as a literal path (no glob, so `[profileId]` is not a character class) and must match at least one scanned file. **It flags** JSX text with a letter once entities are decoded; any string or template literal with a letter reached from a JSX child; and, **in any attribute but `className`, `style`, `sizes`, `srcSet` and SVG geometry (`d`, `viewBox`, `points`, `transform`)**, a prose-shaped one: a space inside a static part, a leading capital, or a closing `.`, `…`, `!` or `?`. So `ariaLabel`, `hint` and `legend` props are covered and an id or a key-shaped value is not. **It walks through `?:`, `&&`, `\|\|`, `??`, `+` and parentheses,** and reads a template's static parts only. On `main` it finds F57's eight and nothing else. It is added to `REQUIRED_SCANNERS`. **`I18N-1`'s row gains one line:** this test is its first step, and its later rule must cover a ternary's branches                                                                                                                                                                                            | F57's count makes the whole list cheap. F58: the planned ESLint rule misses the ternaries that F57 found. A constant decouples a lasting rule from one spec's frontmatter (the scope lens)                                                               | `react/jsx-no-literals` (F58); a prose scan of every literal in a `.tsx`, which found 30 at `b2f8bde2`, 19 of them class strings, ids and selectors; reading the spec's lane lists through a parser moved out of `check-feature-guides.mjs` (85 lines moved for one reader, and red when a lane is added); new files only, as § PR 9 has it |
| P40 | **The move's and Change days' refusal lines are chunk 4a's, in this shape:** `Record<MoveWorkoutRefusal, (ctx) => { message, reload }>`, and one for Change days, so a line can name its day and its way out from the shared constants (`MISSED_MOVE_WINDOW_DAYS`, `MAX_MOVED_ONTO_DAY`), and `started` and `out_of_window` can keep their two forms. **The subsets are the contract's:** `MOVE_WORKOUT_REFUSALS` (ten: `not_found`, `retry`, `invalid`, `started`, `out_of_window`, `past_day`, `not_scheduled`, `already_on_day`, `limit_reached`, `moved_home`) and `CHANGE_DAYS_REFUSALS` (four: `not_found`, `retry`, `invalid`, `already_on_day`), `as const satisfies readonly ProgramRefusal[]` beside `PROGRAM_REFUSALS`, with the result schemas' `reason` narrowed to them, so a screen indexes the `Record` with no cast and no default. `satisfies` goes on the inline object literal, the one spelling that fails on a dropped word. **Owed to PR 8** (it writes `decideMove`, which decides what comes out) before the freeze. `not_found` and `retry` reuse `NOT_FOUND_COPY` and `SAVE_FAILED`. The UX lens's lines for the three words the prototype lacks are in the log (row W12) for chunk 4a                                                                                                                                                                                                                                                                                                                                         | F64: a plain string cannot hold the prototype's own lines; a subset typed in the app is a second list of contract words                                                                                                                                  | Lines in PR 9 as plain strings                                                                                                                                                                                                                                                                                                              |

**Its limit, restated (it replaces § PR 9's).** The guard reads JSX in the files under
`COPY_KEYED_PATHS`. A sentence built outside JSX (a `.ts` module, a hook, a local `const` or an
`announce()` argument, as `relativeDay`'s three are today) is not seen, nor is a route outside the
constant. Those are held as today, by each module's copy tests and
review. X11's limit, a new string in an existing file, no longer applies to JSX in those files.

### The strings

The spec's wording where it quotes one; otherwise the prototype's, with P35 applied. A `day` is
`formatDayShort`'s; a weight is `formatValueUnit`'s, as `BODYWEIGHT_COPY.lastTime` takes them.

| Key                                                                                                           | Text                                                                                                                                                                                                                                                                                                                                                                                                                            | From                                                                                        |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `DAY_COPY.asSet(n)` · `copied` · `copiedFrom(n)`                                                              | "as set {n}" · "copied" · "copied from set {n}"                                                                                                                                                                                                                                                                                                                                                                                 | L4                                                                                          |
| `DAY_COPY.removeSet(item, n)`                                                                                 | "Remove {item} set {n}", through `setLabel`                                                                                                                                                                                                                                                                                                                                                                                     | L7                                                                                          |
| `DAY_COPY.addExtra`                                                                                           | "+ Add an extra"                                                                                                                                                                                                                                                                                                                                                                                                                | L11                                                                                         |
| `DAY_COPY.movedTo(workout, day, reason?)` · `goTo(day)`                                                       | "{workout} moved to {day} · {reason}", the reason part only when given · "Go to {day}"                                                                                                                                                                                                                                                                                                                                          | P4, P35                                                                                     |
| `DAY_COPY.movedHere(day, reason?)`                                                                            | "Moved here from {day} · {reason}"                                                                                                                                                                                                                                                                                                                                                                                              | P4; the prototype                                                                           |
| `DAY_COPY.moveBack` · `moveBackLabel(day)`                                                                    | "Move back" · "Move back to {day}"                                                                                                                                                                                                                                                                                                                                                                                              | P2                                                                                          |
| `WEIGH_IN_COPY.since(day, diff, change)` · `sinceOther(day, value)`                                           | "Since {day}: {diff} ({change})", e.g. "Since Tue: −0.4 lb (0.4 lb less)" · "{day}: {value} (another unit)"                                                                                                                                                                                                                                                                                                                     | L12 Simple                                                                                  |
| `WEIGH_IN_COPY.more(n)` · `less(n)` · `same` · `first`                                                        | "{n} more" · "{n} less" · "the same" · "First weigh-in"; `n` carries its unit                                                                                                                                                                                                                                                                                                                                                   | L12                                                                                         |
| `WEIGH_IN_COPY.checkNumber(value, diff, ref)` · `ref…` · `otherUnit(unit)` · `saveValue(value)` · `fixNumber` | "Check the number: {value} is {diff} from {ref}." · the prototype's `bw.ref.*` · "Did you mean {unit}? If so, tap Fix the number, switch the unit, then ✓." · "Save {value}" · "Fix the number"                                                                                                                                                                                                                                 | L13 (no percentage, P37)                                                                    |
| `MOVE_COPY.moveDay` · `changeDays`                                                                            | "Move day" · "Change days"                                                                                                                                                                                                                                                                                                                                                                                                      | P2                                                                                          |
| `ITEM_PICKER_COPY.pickedCount(n)` · `view` · `viewLabel(n)`                                                   | "{n} picked" · "View" · "View the {n} picked", "View the one picked" at one, through `plural`                                                                                                                                                                                                                                                                                                                                   | P8's "N picked · View"                                                                      |
| (no new key)                                                                                                  | "Home" is `HOUSEHOLD_DEFAULT_NAME` (`packages/shared/src/enums.ts`, moving to `/values` in #900), the setup field's editable initial value; the field keeps its own label (the prototype's `setup.name`, "Household name")                                                                                                                                                                                                      | O1, Delta 5's launch answers, item 4; the board's 2026-12-03 ruling                         |
| `ONBOARDING_COPY.tryStarter` · `aiLine` · `noFailure` · `noLoads`                                             | "Try the starter" · "Drafted with AI help; every rep checked by a person." · "No set ever goes to failure." · "A starter carries no weights. Any target weight is typed by someone in your household, on your own copy, never by AI."                                                                                                                                                                                           | O2; `noLoads` is the prototype's, kept beside `aiLine` to answer whether AI picked a weight |
| `ONBOARDING_COPY.makeCopy` · `alreadyHave`                                                                    | "Make an editable copy" · "You already have a copy", with a link to it                                                                                                                                                                                                                                                                                                                                                          | O2                                                                                          |
| `NO_HOUSEHOLD_COPY.wrongAccount` · `next` (moved, reworded)                                                   | "If you signed in with Google and the invitation went to a different address, this may be the wrong account: sign out and sign back in with that one." · "Otherwise, ask for help at the address in the privacy notice. Adding an account is done by hand, and nothing on this screen can do it." Neither promises the account can be added: a join-only admission cannot be, and the invited address can show this same screen | F63; the Codex read (W26)                                                                   |

**Not keys here:** "Today" (already `DAY_TODAY_COPY`), the refusal lines (P40), and "not linked
yet" (§ Open questions (PR 9), 2).

### The files

| #   | File                                                                                                                                                                                                                                     | Change                                                                                                                                                                                                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `apps/web/components/day/day-copy.ts`                                                                                                                                                                                                    | EDIT: P36's lane L keys; its private `SAVE_FAILED` copy becomes the import from `builder-text.ts` (one spelling)                                                                                                                                                                            |
| 2   | `apps/web/components/day/weigh-in-copy.ts` (+ `.test.ts`)                                                                                                                                                                                | NEW: `WEIGH_IN_COPY`; the test is P37's                                                                                                                                                                                                                                                     |
| 3   | `apps/web/lib/constants.ts`                                                                                                                                                                                                              | EDIT: `BODYWEIGHT_COPY` gains `weightLabel` and `unitLabel`, and `AMEND_COPY.valueLabel` builds on the first; `LOADING_LABEL`; `NO_HOUSEHOLD_COPY` leaves                                                                                                                                   |
| 4   | `app/p/[profileId]/bodyweight-form.tsx`; `day-arrow.ts`, `day-nav.tsx`; `app/settings/athlete-list.tsx`                                                                                                                                  | EDIT: F57's strings to keys; the day-nav labels and `relativeDay`'s three go to `day-arrow.ts` beside `DAY_TODAY_COPY`, whose "Today" they reuse; the export label beside `EXPORT_CSV_LABEL`                                                                                                |
| 5   | The five spellings of "Loading…": four `loading.tsx` files and `lib/movements/movement-picker-copy.ts:howToLoading`                                                                                                                      | EDIT: read `LOADING_LABEL`                                                                                                                                                                                                                                                                  |
| 6   | `apps/web/components/program-builder/move-copy.ts`; `builder-text.ts`                                                                                                                                                                    | NEW: `MOVE_COPY`'s two keys. EDIT: `ITEM_PICKER_COPY.pickedCount`, `view`, `viewLabel`; the existing `pickedText` builds on `pickedCount`, so the footer and the summary share one wording                                                                                                  |
| 7   | `apps/web/components/onboarding/onboarding-copy.ts` (+ `.test.ts`)                                                                                                                                                                       | NEW: `ONBOARDING_COPY` and the moved `NO_HOUSEHOLD_COPY`; the test pins O2's two lines by literal and asserts no value says "not by AI"                                                                                                                                                     |
| 8   | `NO_HOUSEHOLD_COPY`'s five importers: `app/p/page.tsx`, `components/onboarding/no-household-page.tsx`, `no-household-state.tsx` and their two tests                                                                                      | EDIT: the import path; the comments that name it (`sign-out.tsx`, `lib/dal/household.ts`) and the two docs that give its old path (`docs/runbooks.md`, the no-household screen; `docs/plans/beta1-g1-5a-onboarding-and-ops.md`, its § on the contract owner's edits) say where it now lives |
| 9   | `packages/shared/src/bodyweight.ts` (+ `.test.ts`)                                                                                                                                                                                       | EDIT: `CHILD_WEIGH_IN_EXCLUDED_WORDS` and `excludedWordsIn`, pinned by literal once and by a red and green table                                                                                                                                                                            |
| 10  | `apps/web/test/copy-is-keyed.test.ts`; `.github/scripts/test-changed.mjs`                                                                                                                                                                | NEW: the guard (P39). EDIT: one `REQUIRED_SCANNERS` entry                                                                                                                                                                                                                                   |
| 11  | Tests that spell a keyed literal: `loading.test.tsx`, `bodyweight-section.test.tsx`, `e2e/a11y.spec.ts`, `bodyweight-receipt.spec.ts`, `day-navigation.spec.ts`, `log-bodyweight.spec.ts`, `steps.ts`, `scripts/screenshot-ephemeral.ts` | EDIT: read the constant (AGENTS.md → Constants)                                                                                                                                                                                                                                             |
| 12  | `docs/features/day-page.md`, `program-builder.md`, `movement-picker.md` (it owns `movement-picker-copy.ts`, row 5), `write-path.md` (it owns `lib/dal/`, row 8's comment edit); `docs/plan.md` (`I18N-1`)                                | EDIT: one line each: the guard, `LOADING_LABEL`, and `I18N-1`'s first step. `movement-picker.md` goes with row 5, in 9a if the PR is cut                                                                                                                                                    |
| 13  | changelog fragment                                                                                                                                                                                                                       | NEW                                                                                                                                                                                                                                                                                         |

**Who shares what.** Rows 1, 2, 4, 6 and 7 touch lane files and folders, before Gate A with no lane
PR open on them (parallel-work gate 1), as PR 5 edits lane P's dialog.

### The guard's tests and controls

**G1 · The scan.** Every `.tsx` under `COPY_KEYED_PATHS`: zero findings, and each entry matching at
least one file.

**G2 · It goes red, once, for the right reason.** The scanner is a pure function of a source; each
case asserts exactly one finding, with its kind and text. The red cases: JSX
text ("Save"), a string child (`{'Save'}`), a template child, `{p ? 'Saving' : COPY.save}`,
`{p && 'Saved'}`, `{x ?? 'None'}`, ``aria-label={p ? `${d}, today` : d}``, and a prose value in each attribute shape: `title="Save set"`,
`hint="Pick a day"`, ``ariaLabel={`${x} for ${y}`}``, each on an element with no text. **One two-finding case,** `{p ? 'Saving' : 'Save'}`, proves both branches are visited.
**Controls, each green:** a keyed reference (`{DAY_COPY.heading}`), glyph-only text (`✓`, `·`), a call's string argument (`{fmt(d, 'short')}`), `className="px-2 py-1"`, `{' '}`, `{' · '}`,
`&middot;`, an id template (``id={`${ids}-name`}``) and a template with letters only inside `${}`. A control that went red would
mean the scanner matches something other than copy.

### Size

About **135 source lines** (rows 1 to 10): about 60 in new keys, 25 in `weigh-in-copy.ts`, 20 in
`onboarding-copy.ts`, 30 in the list, its matcher, the rekeys and `LOADING_LABEL`. The `NO_HOUSEHOLD_COPY` move
is about 40 lines on each side. Tests are about 230 more (the guard about 120). **The diff is about
430 lines, past the target, and is cut if the build bears that out:** 9a, the guard, F57's rekeys
and `LOADING_LABEL` (mechanical, and the guard green from its first commit); 9b, the new strings,
the list and the `NO_HOUSEHOLD_COPY` move (what the UX lens reads).

### Assumptions and unverified claims (PR 9)

| #   | Claim                                                        | Status                                                                             | Probe                                          |
| --- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ---------------------------------------------- |
| A27 | F57: eight JSX strings in four files, three more outside JSX | **Measured** three times; the last applies P39's rules and finds no false positive | G1 on the branch                               |
| A28 | The ESLint gap (F58) holds for the version CI runs           | Probed once, against the installed `eslint-plugin-react`                           | None needed: P39 does not use it               |
| A29 | The prototype's counts (F62) are about right                 | Counted by key family                                                              | None needed: P34 does not depend on the number |

### Risks (PR 9)

| Risk                                                                      | Mitigation                                                               |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| A lane builds a sentence in a `.ts` helper, which the guard does not read | The stated limit; each module's copy tests and review                    |
| A screen PR copies a struck prototype key                                 | P35 names them; `onboarding-copy.test.ts` fails on "not by AI"           |
| PR 8 does not narrow the refusal subsets before the freeze                | P40 records it as owed; chunk 4a's `Record` cannot be keyed without them |

### Open questions (PR 9)

1. **For the maintainer: does `isChildProfile` wait?** L17 says the weigh-in wording "is keyed on
   the existing `kind`". In G1a the wording is the same for every profile (F61), so the selector
   would choose between equal strings. **The recommendation:** it waits for the first string that
   differs by kind, and PR 11's spec Delta rewords L17's "How it is keyed". The other answer adds
   the selector and a branch that returns the same line.
2. **For the maintainer: "not linked yet" or the no-"yet" rule?** Spec O1 quotes "not linked yet";
   `NO_HOUSEHOLD_COPY` forbids "yet" because the wrong-account case never resolves by waiting (F63).
   **The recommendation:** "not linked yet" names O1's outcome, and the screen keeps its "Nothing is
   linked to this account." family, with its `wrongAccount` and `next` lines reworded (§ The strings) so neither promises the account can be added. Both are then true of an adult with no admission and of one holding only a join admission, as O1 requires; PR 9 makes that rewording whatever this question's answer.

**Owed to PR 11's docs fixes, from this refresh:** a dated spec Delta saying chunk 0 keys only the
spec's quotes and L17's lines, each screen PR moves its own prototype strings under P35, L15's unit
is "s", and, if question 1 says wait, L17's "How it is keyed"; and `lib/constants.ts` named
integration-only in the spec's list of non-lane files.

## Refresh · PR 8 (0d-ii) — 2026-12-04, before its code

Read against `main` at `32e3ae3d`, after PR 3 (#900) merged, with PR 5's code (#913) and PR 7's
refresh (#912) open as drafts. § PR 8 stands except where this section says otherwise. Ids continue
after #912's (F66–F73, P41–P52, A30–A32), so the two sections can merge in either order: facts from
F74, decisions from P53, assumptions from A33. Panelled and reconciled on 2026-12-04 (§
Review-response log → PR 8 refresh panel). No implementation code is written before that.

_Roadmap alignment (2026-12-04): advances `BETA1-G1` chunk 0 (PR 8); gates PR 10's register and
PR 11's inventory check, lane by lane. `MOT-1` will read the same occurrence facts the move rule
reads, never its answer. ADR 0010: every new member answers a zod-parsed result (§4), and a move's
replay is answered from stored facts the rule itself reads (§5). `ID-1`'s six items hold:
`SetupActions` takes no household id and names no role (item 3), and no shape names a login or an
age. Checked against the private roadmap; nothing to add here._

**What this refresh depends on, and does not assume.** It is written against `main`. Two open
drafts carry what PR 8 builds on, and each place below that uses them names the draft:

- **PR 5's code (#913):** `moveWorkoutSchema`, `changeDaysSchema`, their results, `dayMoveSchema`,
  `MOVE_AHEAD_DAYS` and the seven-step answer order in `PROGRAM_REFUSALS`' docblock (F79).
- **PR 7's refresh (#912):** `program/dueness.ts` and `ScheduleFacts` (its P45), `factsOf` (P46),
  `fixtures/results.ts` (P49), the pending maps (7b), and 0b-iii's `occurrences` (PR 12, its P41
  to P44). **If #912 changes any of these before it merges, this section follows it.** Two of its
  sentences change here, for PR 8's code: `dueness.ts` gains `inMoveHorizon` (P54), and the
  preview's fakes import it on the client (P58).

**What changed from § PR 8.**

- **PR 8 takes its cut from the start, at a different seam** (P53). 8a is the pure rules and
  needs only PR 5 and 7a. 8b is every member and fake, and needs 7b, 8a and PR 12. § PR 8's cut put
  a fake in 8a, and every fake needs 7b's worlds.
- **Change days gets a shared rule too** (P57). § PR 8 named only `decideMove`, which would have
  left the fake and chunk 2w's writer each writing K7's effective day and its `already_on_day`.
- **The fakes decide moves from facts, not from their views** (P59). A `DayPlan` holds one day
  and a `ProgramView` holds no sets, so neither can answer `started`, the cap or a replay (F75).
- **The setup fake answers by `writes.ts`' table** (P61), which carries one row more than the
  "four outcomes" § PR 8 and ADR 0010 name: a `clientId` another household's setup used, which
  § PR 11, item 4 carries into the spec.
- **Two questions for a ruling** (§ Open questions (PR 8)): what a move to a day outside the
  athlete's assignment answers, and whether an un-ticked set counts as "logged today" for Change
  days. 8a's code waits for both.

### What the code says today (PR 8's ground)

| #   | Fact                                                                                                                                                                                                                                                                                                                                                                                                                                              | Where                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F74 | **F9 holds for the day side only.** Both fakes are typed `Required<…Actions>`, so a new member fails to compile until its fake exists. Lane L's `Spies` map is typed over every `DayActions` member and lists five by hand, so it fails too. **The program side has no spy utility**; its only check is the `Required<>`                                                                                                                          | `apps/web/app/design/program/fakes.ts:101`, `:380`; `apps/web/components/day/day-test-utils.tsx:36`, `:103-109`                                                              |
| F75 | **The fakes hold views, not facts.** The day fake mutates a clone of one `DayPlan`; the program fake mutates `{ programs, program, items }`. Neither imports the fixture builder, and a re-read is the mutated view handed to `onChange`. The fakes are built in the preview's harness                                                                                                                                                            | `fakes.ts:129-160`, `:415-430`; `apps/web/app/design/program/preview-harness.tsx:28-33`                                                                                      |
| F76 | **No fake parses with `/program/writes`,** although that module's header says a fake does. No guard forbids it: the preview route is client code, and the zod-free guard covers the six light routes only. **The preview route has a bundle baseline,** which `quality` (a required check) holds to ±8 KiB                                                                                                                                        | `packages/shared/src/program/writes.ts:14-15`; `fakes.ts:1-44`; `apps/web/test/client-routes-are-zod-free.test.ts:47-61`; `.github/bundle-baseline.json` (`/design/program`) |
| F77 | **`SetupActions` does not exist,** on `main` or on #913, and there is no setup fake. The writer's words are `SETUP_REFUSALS` (`no_admission`, `admission_used`, `admission_expired`), mapped to `SETUP_PUBLIC_REFUSALS` by `publicSetupRefusal`                                                                                                                                                                                                   | `packages/shared/src/setup-shapes.ts:30-60`; `writes.ts:133-164`                                                                                                             |
| F78 | **A case names its member as `keyof DayActions \| keyof ProgramActions`** and starts from a `DAY_PLAN_FIXTURE_SOURCES` name. The fake runner supplies only `day` and `readDay`                                                                                                                                                                                                                                                                    | `apps/web/test/case-table/case.ts:78`, `:88`; `fake-runner.test.ts:30-37`                                                                                                    |
| F79 | **#913 (PR 5's code) carries the shapes § Refresh · PR 5 wrote,** and `PROGRAM_REFUSALS`' docblock carries P23's order in seven steps: transport, `invalid` (the horizon included), `not_found` for ownership only (an archived athlete or a hidden workout passes, so a retry still finds its move), replay, `not_found` for no occurrence, the no-op, then P2's words. Its `moves.test.ts` parses every `PROGRAM_REFUSALS` word on both results | #913: `program/actions.ts:67-88`, `moves.test.ts:157-166`                                                                                                                    |
| F80 | **An extra's read needs its item's name, tracking type, supervision and unit,** and a `DayPlan` holds those only for items already on it. Remove and Undo are un-tick's and re-tick's inputs with a `clientId`                                                                                                                                                                                                                                    | `day-shapes.ts:dayExtraFieldsSchema`; `writes.ts:56-65`                                                                                                                      |
| F81 | **A fake mints an id per `clientId` with `newId()`,** so the same request answers a different id in two runs                                                                                                                                                                                                                                                                                                                                      | `fakes.ts:422-454` (`minted`)                                                                                                                                                |

### What this refresh settles

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Why                                                                                                                                                                                                                                                       | Rejected                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| P53 | **Two PRs.** **8a, the rules:** `program/schedule-rules.ts` (P54 to P57) and the refusal subsets (P60), with their vectors. Needs PR 5 and 7a. **8b, the members:** every member of § Who calls what, each with its fake, `SetupActions`, the import pin, and the builder's G1 keys through `scheduleKeys`. Needs 8a, 7b and PR 12                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 8a is pure and reads only facts, so it can run beside 7b. Every fake needs a world with moves, which is 7b's                                                                                                                                              | § PR 8's cut. One PR: about 600 source lines                                                                                                        |
| P54 | **`packages/shared/src/program/schedule-rules.ts`, on its own subpath (`@mat-plan/shared/program/schedule-rules`), not in the barrel.** It imports `./dueness` (7a) and `./schedule` (PR 5). **Exports:** `moveHorizonRefusal`, `decideMove`, `canMoveBack`, `applyMove`, `changeDaysFrom`, `decideChangeDays`, `applyChangeDays` and `scheduleKeys` (P56). **The horizon is one predicate, `inMoveHorizon(day, today)`, added to `dueness.ts` beside `inMoveWindow`;** `movableOccurrences` (#912) and `moveHorizonRefusal` both call it. **Steps 1 and 3 of P23's order are the caller's** (the transport's words; ownership, which needs the household); the caller passes the program it resolved at step 3. `moveHorizonRefusal` is step 2's horizon, exported so a caller runs it before ownership, and `decideMove` calls it too, so its vectors stand alone. The schema parse is the caller's. **`applyMove` is the facts-level meaning of a write,** for the fakes and the vectors; the writer maps the write to SQL                                       | `dueness.ts` answers "is it due", for every reader including the ✓ check. This module answers what a schedule write does and what a read may offer, which only the builder, the fakes and 2w's schedule writers need                                      | In `dueness.ts`: every due-check reader would load the write rules. A `move-rules` name: it holds Change days too. A second horizon spelling        |
| P55 | **`decideMove(facts, program, input, today)` answers `{ result }` or `{ result, write }`.** `write` is `{ kind: 'move', insert, supersedes }` (`insert` a move row in `ScheduleFacts`' shape; `supersedes` the active row's `clientId`, or `null`) or `{ kind: 'home', clears }` (every row of the occurrence with no `clearedByClientId`, superseded ones included). `result` is the receipt. **Replay, step 4, reads the facts' move rows of that program, never what is due now:** first the request's id as a `clearedByClientId` (RG43): the success, `fromDay` from that chain's one row with no `supersededByChangeId` (P24); then its id as a row's `clientId`: `moved_home` when that row is cleared (RG40), else the receipt from the row's own two days (RG22). **Then liveness:** an archived athlete or a workout not live has no occurrence, so a new move of it is `not_found` even with an active row. Then steps 5 to 7. **The writer purges before it loads the facts,** so a purged row is never seen, which is § Replay contract's stated bound | The writer maps `write` to SQL under the profile lock; a fake applies it with `applyMove`. A sequence (RG03, RG23, RG43) is calls and applies on one set of facts. The caller's program covers a hidden workout, which the facts' live list does not name | A refusal-flag table. The facts carrying every hidden workout                                                                                       |
| P56 | **Steps 5 to 7 are one private `judge`, which calls dueness and repeats none of it:** the occurrence exists when `activeMove` has its key, or `regularlyDueOn(W, firstDueDay)`; `started` is `occurrenceStarted`; `out_of_window` is `inMoveWindow`; `not_scheduled` (home) is `regularlyDueOn`; `already_on_day` and `limit_reached` read `occurrencesOn(facts, toDay)`, the cap counting active moved destinations across programs. **`canMoveBack` is `moveHorizonRefusal` and `judge` against the move's `fromDay`,** with no replay: whether `decideMove` would accept the Move back against that read's facts (§ PR 8, unchanged). **`scheduleKeys(facts, today, day?)` is the one derivation of the G1 schedule keys:** `occurrences` with their `canMoveBack`, and for a day its `moved`, `movedAway` and their `canMoveBack`s, and each assignment's `days`. The builder and both fakes call it                                                                                                                                                            | One rule for the move and for the flag that offers it. One function for the keys, so the builder and a fake cannot derive them two ways                                                                                                                   | A fresh `clientId` passed to `decideMove` to skip the replay: a sentinel a real row could equal. The fake deriving the keys itself                  |
| P57 | **Change days' rule is shared as well, except its replay.** `changeDaysFrom` is P30's day: today, or tomorrow when a set of that program is logged today for that athlete, **live or un-ticked, as `started` counts it** (asked: § Open questions (PR 8), 2), and never before `since`. `decideChangeDays` diffs against the weekdays in effect on `from` and answers the no-op success (`added` and `dropped` empty, no write), or `already_on_day` when, after `applyChangeDays`, `regularlyDueOn` is true for W on the `toDay` of an active move of W in that program, or `{ result, write }`. `applyChangeDays` applies K7's row rule: a dropped row that starts on or after `from` is removed (soft-deleted), any other is closed the day before `from`, and an added weekday opens a new row. **The replay is the caller's,** before the rule: the writer by both stamps on soft-deleted rows too (bound (a)); the fake records a `clientId` only when the rule returned a write, so an unchanged Change days stores nothing (RG46 (b))                       | The effective day is read by the builder, the fake and the writer. The fake's re-read (`days`, `occurrences`) needs the rows after the change, so it needs the row rule anyway                                                                            | The fake replacing the weekdays by hand, and the row rule left to 2w: the re-read would then come from a second rule. The stamps in `ScheduleFacts` |
| P58 | **The preview's fakes import `/program/dueness` and `/program/schedule-rules`, and nothing else in `apps/web` may.** An entry in `program-imports.test.ts`' `MODULES` holds both to `packages/shared/src/program/`, `packages/db/src/` and `app/design/program/fakes.ts`, with a planted import from a lane file as its control. That amends #912's P45 ("no client imports it") for the preview only. **The preview route's bundle grows** by the two modules, the `/program/writes` schemas and the fakes; 8b measures it and updates the route's baseline, as the bundle step's header says                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | A fake that copies the rule is the drift PR 7 removes. A rule is held by a guard, not by prose                                                                                                                                                            | A server round trip in the preview                                                                                                                  |
| P59 | **The fakes decide from facts.** **The program fake** holds one athlete's `ScheduleFacts` per athlete on its view (`factsOf`, beside its seed). A move is `decideMove` then `applyMove`; Put on, Take off and Change days update the facts too; `scheduleKeys` re-derives `occurrences` and `days` after each. **The day fake** holds its athlete's facts, and its own ✓, un-tick, re-tick and Change keep that day's sets in them, so a ✓ made in the session counts as `started`. After any write it re-derives the day's schedule keys with `scheduleKeys`. A workout leaving the day is kept by id; one arriving is the kept one, or the seed's: **the source supplies, from the builder, each movable occurrence's workout as it would read on the shown day.** A fake with no facts (every FAM-1 fixture) answers a move `not_found`                                                                                                                                                                                                                          | F75: neither view can answer `started`, the cap or a replay. Re-deriving after every write keeps a flag from offering what the rule then refuses                                                                                                          | Rebuilding the day through the builder: it reads `world.entries`, not the session's rows. A ✓ in the session that does not count                    |
| P60 | **The refusal subsets P40 owes PR 8, in 8a:** `MOVE_WORKOUT_REFUSALS` (ten) and `CHANGE_DAYS_REFUSALS` (four), `as const satisfies readonly ProgramRefusal[]` on the inline literal, beside `PROGRAM_REFUSALS`; `moveWorkoutResultSchema`'s and `changeDaysResultSchema`'s `reason` narrowed to them. A word added to a subset later is additive on the wire (ADR 0010 §2), and a deliberate compile break for chunk 4a's `Record`, which has no default                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | P40 (the PR 9 refresh). No external client exists, so the narrowing is not a break                                                                                                                                                                        | A subset typed in the app                                                                                                                           |
| P61 | **The members are § Who calls what's,** optional on `DayActions` and `ProgramActions`. **`SetupActions` is new, in `actions.ts`: `{ setupHousehold(input: SetupHousehold): Promise<SetupResult> }`, required,** because the setup screen has no other member (this supersedes "Every member is optional" in § Who calls what for it). **The setup fake is seeded with the caller's state in the writer's words:** `member`, and the admission as `create` or a `SetupRefusal`, with any `clientId`s another household's setup used. It answers `writes.ts`' table in its order, the same `clientId` first, through `publicSetupRefusal`; `retry` is `failNext`'s                                                                                                                                                                                                                                                                                                                                                                                                    | F77                                                                                                                                                                                                                                                       | `setupHousehold` on `ProgramActions`: the setup screen has no program. An admission vocabulary of the fake's own                                    |
| P62 | **The other fakes,** each parsing with its `/program/writes` schema (F76) and failing through `failSwitch`: **extras** by K9's table over `plan.extras`, Remove and Undo through un-tick's `hideToken` and its `hidden` and `attempts` maps (F80), the item's fields from a seeded picker list (`items`, as the program fake has); an unknown item is `not_found`. **The starter,** on both fakes, each its own instance: the first `clientId` copies the stand-in starter (7b) under its fixture id, the same `clientId` answers the same, another answers `existed: true` with that id. **One helper, `firstClientWins`, beside `minted`,** holds that rule for the starter and the setup fake. **Put on** keeps its `weekdays` in the facts, so `days` is on the re-read (owed by PR 5)                                                                                                                                                                                                                                                                          | One behaviour per rule, from the contract's schemas and rules                                                                                                                                                                                             | A fake that reaches its values by flags. A second hide engine for extras                                                                            |
| P63 | **A fake's answer equals its named value in `results.ts`, its minted id taken from the answer,** through one helper in `fakes.test.ts`, `withMintedId(value, answer, key)`, which also asserts `lowerCaseUuidSchema.parse(id) === id`. The starter's copy is the stand-in's fixture id, so it is compared whole                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | F81: an exact compare of a minted id fails on every run                                                                                                                                                                                                   | `expect.any(String)`. Fixed ids in the fake. A second UUID check                                                                                    |
| P64 | **PR 8 adds no case, and does not widen the case type.** PR 10 registers the move and setup cases, widens `Case.action` with `SetupActions`, and passes each preview fake its source (beside its pending fixture listing). Until then, 8b's tests are what reach each fixture through a fake (PR 11's inventory check)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | F78. A fake-only case proves the fake agrees with itself                                                                                                                                                                                                  | The widening here, with no case to use it                                                                                                           |

### The files

"Source" is the plan's count. Paths are under `packages/shared/src/` unless they start `apps/web/`
or `.github/`.

| #   | PR   | Path                                                                                                                           | Change | What                                                                                                                            | Source |
| --- | ---- | ------------------------------------------------------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | 8a   | `program/schedule-rules.ts`                                                                                                    | NEW    | P54 to P57                                                                                                                      | ~215   |
| 2   | 8a   | `program/dueness.ts`; `package.json` (`packages/shared`)                                                                       | EDIT   | `inMoveHorizon`, and `movableOccurrences` on it; the `./program/schedule-rules` export                                          | ~5     |
| 3   | 8a   | `program/actions.ts`, `program/writes.ts`, `program/program-shapes.ts`                                                         | EDIT   | P60's subsets; the two results narrowed; the order docblock and `days`' docblock name `schedule-rules.ts`                       | ~12    |
| 4   | 8a   | `program/schedule-rules.test.ts`                                                                                               | NEW    | Below                                                                                                                           | test   |
| 5   | 8a   | `program/moves.test.ts` (#913), `shapes.test.ts`, `read-shapes.test.ts` (`CONTRACT_MODULES` gains the subpath), `owed.test.ts` | EDIT   | Each subset's words parse and the rest are refused; the subsets pinned by literal; PR 8's owed lines become tests or move to 8b | test   |
| 6   | 8b   | `program/actions.ts`                                                                                                           | EDIT   | The seven members, optional; `SetupActions`                                                                                     | ~16    |
| 7   | 8b   | `apps/web/app/design/program/fakes.ts`                                                                                         | EDIT   | The members' fakes; the setup fake; the facts each holds (P59, P61, P62)                                                        | ~300   |
| 8   | 8b   | `program/fixtures/build.ts`                                                                                                    | EDIT   | The G1 keys through `scheduleKeys`; a movable occurrence's workout on a day, for the day fake's seed                            | ~25    |
| 9   | 8b   | `apps/web/components/day/day-test-utils.tsx`                                                                                   | EDIT   | `Spies` built from the members, not listed (F74); `FakeFactory`'s optional seed                                                 | ~5     |
| 10  | 8b   | `apps/web/test/program-imports.test.ts`; `.github/bundle-baseline.json`                                                        | EDIT   | P58's pin and its control; the preview route's measured size                                                                    | ~8     |
| 11  | 8b   | `apps/web/app/design/program/fakes.test.ts`                                                                                    | EDIT   | Below; `withMintedId`                                                                                                           | test   |
| 12  | both | `docs/features/program-contract.md` (8a, 8b); `day-page.md` (8b, for row 9); a changelog fragment each                         | EDIT   | The rules module and its subpath; the members and their fakes; the spies                                                        | docs   |

### Tests and their controls

- **`schedule-rules.test.ts` (8a).** Every vector is built from facts by one local builder
  (assignments, weekday rows, move rows, sets, today), never from booleans that stand for a refusal.
  - **RG47's five pairs, and `invalid` with `started`.** **Each pair has its control:** the same
    facts with the earlier condition taken away answer the later word, so a vector whose second
    condition never held fails.
  - **Replay, as sequences on one set of facts** (`decideMove`, then `applyMove`): RG22 (a live and
    a superseded move's receipt; the active row unchanged), RG23 (and the first, superseded move
    replayed after the move home answers `moved_home`), RG40, RG43 (H's success twice; Z untouched;
    H2 marks only Z's row), and a move home's `fromDay` from its chain's last row (P24). **Control:**
    the same request with a new `clientId` is judged, not replayed.
  - **#913's step cases:** a retry after the athlete was archived, and after the workout was
    hidden, answers its receipt; a new move of either answers `not_found`, also with an active row;
    an occurrence with an active move row exists whatever the week says (RG45's `not_scheduled`);
    without one, a `firstDueDay` W is not due on is `not_found`, never the no-op; a `firstDueDay` or
    `toDay` past the horizon is `invalid`.
  - **The cap:** a cleared and a superseded row are not counted; moves of two programs onto one day
    are. RG03, RG19, RG38 (`started` four times, the set live and then un-ticked), RG44 (inside the
    window, with two other moves onto Monday, and past it), RG45 (both halves), RG46 (a) and (c),
    RG02's first half, and the same-day success with a logged set.
  - **`canMoveBack`:** absent after RG45's week edit, onto RG03's full T1, and past the window;
    present for P28's chained move and RG44's missed workout. **Control:** for each, `decideMove`
    with a new `clientId` gives the same verdict. **§ PR 8's replay vector:** a move succeeds, a
    later move supersedes it, the first is replayed: the receipt is identical, and the re-read's
    flag belongs to the active move, not to that receipt.
  - **Change days:** `changeDaysFrom` today, tomorrow with a set logged today, tomorrow with that
    set un-ticked, and `since` for a later start; the no-op; `already_on_day` from an active move;
    `applyChangeDays` removing a row that starts on `from` (RG09) and closing an older one; RG19's
    drop leaves the moved Wednesday due.
  - **The two words asked** (§ Open questions (PR 8)) get their vectors once answered: a move to a
    day before the athlete's start or after their last day, and a `canMoveBack` whose `fromDay` is
    outside the assignment.
- **The subsets (8a):** pinned by literal; each narrowed result refuses `name_taken`. **Control:**
  `programRefusalSchema` still takes it.
- **The fakes (8b):** each member reaches its `results.ts` values by a listed step (P63). The setup
  fake's table, in order, the same id first, and `not_found` leaves the admission usable. The day
  fake: a move off the day leaves a `movedAway` entry with `canMoveBack`, and Move back restores the
  workout with its rows; a missed workout moved onto today arrives from the seed. **Control for
  P59's facts:** a ✓ in the session, then a move of that workout, answers `started`, and so does an
  un-tick then a move; a ✓ on a moved-in workout X then a move of Y leaves X with no `canMoveBack`.
  The program fake: a move re-derives `occurrences`; Put on then a re-read shows `days`; Change
  days moves `days.from`; an unchanged Change days, then a changed one, then the first retried,
  applies the old selection again (RG46 (b)); a drop, an add back, then the drop retried leaves the
  weekday open (RG22). A FAM-1 fixture answers a move `not_found`.
- **`owed.test.ts` gains:** the resolver's three `canMoveBack`s and `days`, and the schedule
  writers' answers, agree with `schedule-rules.ts` on the case table (2w; the mechanism is 2w's
  plan's); lane L's toast trusts a re-read's `canMoveBack` only when that move's `fromDay` and
  `toDay` equal its receipt's; PR 10 registers the move and setup cases and seeds the preview's
  fakes.

### Size

**8a: about 230 source lines. 8b: about 355, at the target.** Its cut, if taken: the extras, the
starter, the setup fake and `SetupActions` first (they need only 7b), then the moves, Change days,
Put on's `days` and the builder's keys. The vectors are the bulk of 8a's diff, about 450 lines of
test.

### Assumptions and unverified claims (PR 8)

| #   | Claim                                                                                                                                                                                | Status                            | Probe                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- | ------------------------------------------------------------------------- |
| A33 | #912's `ScheduleFacts` carries what `movableOccurrences` needs to name an occurrence (the workout's and the program's names), so a fake can re-derive `occurrences` from facts alone | **Unverified:** 7a is not written | 8b's fake tests; if not, the fake keeps its view's names beside the facts |
| A34 | The preview route grows by under 8 KiB with 8b                                                                                                                                       | **Unmeasured**                    | CI's bundle step on 8b; the baseline is updated in 8b either way          |

### Risks (PR 8)

| Risk                                                                           | Mitigation                                                                                                                   |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| The program fake's moves read its facts, not a week edited in the same session | Stated in its docblock, as its Take off's "this fake holds no logged rows" is. RG45's week-edit half runs on the real runner |
| The pending fixtures gain the schedule keys' `canMoveBack` in 8b               | Pending maps only; no main fixture changes, and `db:verify` does not read them (#912's P46)                                  |
| 8b edits lane L's test utilities                                               | Before Gate A, with no lane PR open on them (parallel-work gate 1); `day-page.md` changes with it                            |

### Open questions (PR 8)

Both are on the board as `questions/contract-refresh-4.md`. Neither blocks the rest of 8a.

1. **What does a move to a day outside the athlete's assignment answer?** An athlete who starts
   tomorrow has tomorrow's occurrence on the read (#912's P42), and one taken off today has today
   as their last day. A move of it to today, or to tomorrow, passes every P2 word, and the move
   branch of `workoutDueOn` then lists it on no day (spec § Workout occurrences: the assignment
   must cover the day). **Recommended:** `not_scheduled`, checked where P2's order has it: no new
   word, and it already means "W cannot be due there". `canMoveBack` follows. PR 11's Delta names
   it in P2. **The other answer:** `invalid`, as an out-of-range input.
2. **Does an un-ticked set count as "logged today" for Change days' effective day?** The spec
   says "unless a set of that program is already logged today". Take off counts live rows only;
   a move's `started` counts un-ticked ones too. Counted live only, a ✓ then an un-tick moves
   `from` back to today, after a weekday was added from tomorrow: the next change sees a row not
   yet in effect and can open a second, overlapping one. **Recommended:** live or un-ticked, as
   `started`; PR 11's Delta words it.

**Overlap:** #912 inserts its section and its log rows at the same two places in this file, and
edits the PR table, the order chart and the milestone's chart. This PR edits row 8 and PR 8's node
and bar in both charts. Whichever merges second merges `main` in, keeping both.

## Review-response log (adversarial panel)

### Engineering panel (round 1, 2026-11-30)

> Panel cost: not recorded in the reconcile summary this log was written from.
> Lenses: correctness (C), scope (S), architecture (A), reuse (R). Findings the summary gave no
> number are numbered here in its order, after each lens's numbered ones; the scope lens's are
> numbered in the summary's order, with S6 keeping its own number.

| #   | Lens         | Critique (short)                                                                                                                                                                                                | Verdict                    | Resolution                                                                                                                                                                                                                                                                                                      |
| --- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Correctness  | **Blocking.** The spike's exit proves nothing about a write: a refusal case passes with no database behind it                                                                                                   | **accepted**               | PR 6's exit is a ✓, read back through the day DTO, then an un-tick, with a `Proxy` control that must go red. C31 stays as the first parity case. A ✓ does not take `lockAthletes` (F12), so the case reaches the lock through the real Put on                                                                   |
| C2  | Correctness  | **Blocking.** Undo of a removed extra has no write: `retickRow` cannot find an extra, and its result has no `RowValues`                                                                                         | **accepted**               | PR 2: `restoreExtraSchema`, `extraResultSchema`, the refusal table; the row predicate is not widened. Needs a spec Delta (§ What #859 carries, 1). One row of the table is left for that Delta to name                                                                                                          |
| C3  | Correctness  | Three tests cannot fail: the expected value came from the schema under test; one slot stood for all; `originOf` unbranched                                                                                      | **accepted**               | PR 1: `laterBuildDayAsRead` is written by hand (test 5); every `QUANTITY_SLOT_CODES` member by name (test 6); one case per `originOf` branch (test 7)                                                                                                                                                           |
| C4  | Correctness  | Tolerance inside `dayPlanSchema` lets a producer's own mistakes parse                                                                                                                                           | **accepted**               | P3 rewritten: the schema stays strict, `tolerantDayPlanSchema` is derived from it, producer proofs keep the strict one. The invariant "no writer reads absence as removal" is in PR 1 and in Risks                                                                                                              |
| C5  | Correctness  | The walker stops at `anyOf` and `oneOf`, and its control is planted where it cannot miss                                                                                                                        | **accepted**               | PR 2: `deep-keys.ts` follows both; the control sits under a nullable object inside an array; known deep names must be found (§ Assumptions A3 verifies how zod spells each)                                                                                                                                     |
| C6  | Correctness  | "The existing screens render the fixture" reads as proof the screens use the new keys                                                                                                                           | **accepted**               | PR 7 and § Acceptance: renamed "a render with the new keys equals a render without them", with what it does not prove                                                                                                                                                                                           |
| C7  | Correctness  | The move rule's order is under-tested, replay recognition is unplaced, and the same-day case is undefined                                                                                                       | **accepted**               | PR 8: replay first; the same-day success before `started`; a vector for each adjacent pair; RG22 and RG38; `canMoveBack` derived from `decideMove`. PR 5: the four weekday-list bounds by name                                                                                                                  |
| C8  | Correctness  | A pending case can stay pending for ever; RG06 is not an action case; two guards have no self-test                                                                                                              | **accepted**               | PR 10: a case names its member and fails once the member exists; RG06 is lane L's component case; the pending pins plant an import. The starter checks are exported predicates with planted controls, in chunk 2w (§ Out of scope)                                                                              |
| C9  | Correctness  | Nothing says who turns a stored `false` into an absent `noCopy`                                                                                                                                                 | **accepted**               | PR 1's owed line in `writers/day/owed.test.ts`                                                                                                                                                                                                                                                                  |
| C10 | Correctness  | The loose-object control is planted at one depth                                                                                                                                                                | **accepted**               | PR 1's test 3: three depths, a control at each                                                                                                                                                                                                                                                                  |
| C11 | Correctness  | A row may carry `unticked` and `logged` together                                                                                                                                                                | **accepted**               | PR 1: a refinement on `dayRowSchema`, and test 9                                                                                                                                                                                                                                                                |
| C12 | Correctness  | "Mutation patches: none" ignores a patch that edits a contract file                                                                                                                                             | **accepted**               | F19 names patch 143; PRs 2 and 5 say CI proves it still applies                                                                                                                                                                                                                                                 |
| C13 | Correctness  | The personal name is on 12 lines, not one, and nothing checks it is gone                                                                                                                                        | **accepted in part**       | PR 4 rewrites all 12 and the `ONB-2` row. **The check is a search run in the PR, not a committed test:** a test for the name would hold the name                                                                                                                                                                |
| S1  | Scope        | Fifteen PRs is too many; eleven hold the same contract                                                                                                                                                          | **accepted**               | § The PRs: eleven, twelve if PR 8 splits                                                                                                                                                                                                                                                                        |
| S2  | Scope        | The `btree_gist` probe decides a chunk 1 migration                                                                                                                                                              | **accepted**               | Left chunk 0 for chunk 1's plan (§ Acceptance, A5)                                                                                                                                                                                                                                                              |
| S3  | Scope        | The starter constant has no reader in chunk 0                                                                                                                                                                   | **accepted**               | Left for chunk 2w's `copyStarter` PR, with O2's tests (P8). The stand-in fixture is PR 7's                                                                                                                                                                                                                      |
| S4  | Scope        | Thirty-five cases with typed steps, written before any writer exists, will be rewritten                                                                                                                         | **accepted**               | PR 10 registers ids only; each 2w PR writes its case's steps                                                                                                                                                                                                                                                    |
| S5  | Scope        | `FAR_WEIGHT` is G1b                                                                                                                                                                                             | **accepted**               | Dropped from PR 3 (P9, § Out of scope)                                                                                                                                                                                                                                                                          |
| S6  | Scope        | A new copy deck is a second home for copy                                                                                                                                                                       | **accepted**               | PR 9: the existing `*_COPY` modules, plus `ONBOARDING_COPY`                                                                                                                                                                                                                                                     |
| S7  | Scope        | Eight PRs would do                                                                                                                                                                                              | **deferred**               | **Not taken, and put to the maintainer** (§ Open questions, 1). Eleven keeps each PR at or under the target but one; eight merges PRs that are already at it                                                                                                                                                    |
| S8  | Scope        | Sizes counted tests and docblocks                                                                                                                                                                               | **accepted**               | Source lines only; PRs 6 and 7 flagged at the target, PR 8 knowingly over, each with its cut                                                                                                                                                                                                                    |
| A1  | Architecture | **Blocking.** The new results are TypeScript types, and `applied: false` has no schema                                                                                                                          | **accepted**               | PR 2: `rowResultSchema` gains `applied: false`, and `current` is `values` (P11); `extraResultSchema`, `copyStarterResultSchema`. PR 3: `setupResultSchema`. PR 5: the move and Change days results. The registry's RESULT class covers `setup-shapes.ts`                                                        |
| A2  | Architecture | **Blocking.** Chunk 2w's actions would land inside lane P's list, and setup's inside lane O's                                                                                                                   | **accepted**               | PR 11: the four `actions*` files go to `program-writers.md`; lane P's list narrows (#859); the setup module is named. Done-when re-runs gate 1 against 2w's file list                                                                                                                                           |
| A3  | Architecture | Extras' restore and result                                                                                                                                                                                      | **accepted**               | As C2                                                                                                                                                                                                                                                                                                           |
| A4  | Architecture | Nothing says which screen calls which member, or who wires it                                                                                                                                                   | **accepted**               | § Who calls what. `moveWorkout` and `copyStarter` are on `DayActions` too, optional                                                                                                                                                                                                                             |
| A5  | Architecture | The tolerant read's placement                                                                                                                                                                                   | **accepted**               | As C4                                                                                                                                                                                                                                                                                                           |
| A6  | Architecture | The spike would grow a second bootstrap, a second seeder, and a case list nobody holds complete                                                                                                                 | **accepted**               | PR 6: one bootstrap, one world-to-writer-calls function with a program-definition type outside `fixtures/`, coverage read from `MUTATING_ACTIONS`                                                                                                                                                               |
| A7  | Architecture | Three new single files every lane edits: the register, the board's questions, the copy deck                                                                                                                     | **accepted**               | PR 10: one file per RG id and per question. PR 9: per-feature copy, L17's list and `isChildProfile` in `packages/shared`, the guard scoped and self-tested                                                                                                                                                      |
| A8  | Architecture | The ADR PR omits where the new actions sit, the state-based writes, a signature and a diagram                                                                                                                   | **accepted**               | PR 4: §1's placement (the six, and `restoreExtra`), the §5 reshape owed, the signature line, the fold's diagram in `architecture.md`                                                                                                                                                                            |
| A9  | Architecture | `weekdays` should be required from the start, not optional                                                                                                                                                      | **accepted, and added to** | PR 5: required, with its caller. **Added while applying it:** the deployed writer ignores the list, so the action and the fake answer `invalid` for anything but all seven until 2w. This is new since the panel read the plan                                                                                  |
| A10 | Architecture | Three shared files have no guide                                                                                                                                                                                | **accepted**               | PR 3: `setup-shapes.ts`, `soft-notes.ts` and `bodyweight.ts` join `program-contract.md`'s `owns:`                                                                                                                                                                                                               |
| A11 | Architecture | The roadmap row and the milestone's chart do not move                                                                                                                                                           | **accepted**               | PR 11                                                                                                                                                                                                                                                                                                           |
| A12 | Architecture | "Its refresh decides" is undefined                                                                                                                                                                              | **accepted**               | § The PRs → A refresh. PRs 5 and 6 carry a file table before code                                                                                                                                                                                                                                               |
| A13 | Architecture | NITs: a file named for the household, files named for the milestone, the purge constant's package, the Delta heading's date                                                                                     | **accepted**               | `setup-shapes.ts`; no milestone prefix on any file; the purge window is chunk 2w's, in `packages/db`; PR 4's heading is `## Delta <date>`                                                                                                                                                                       |
| A14 | Architecture | Two owning rows go stale                                                                                                                                                                                        | **accepted**               | `ASSIGN-1`'s "with Undo" in PR 11; `ONB-2`'s status and name in PR 4                                                                                                                                                                                                                                            |
| R1  | Reuse        | **Blocking.** One pending map breaks the FAM-1 pairing of fixtures and sources, and covers one read shape                                                                                                       | **accepted**               | PR 7: paired maps with a `satisfies`, for `DayPlan` and `ProgramView`. PR 1: the later-build fixture has a permanent home of its own                                                                                                                                                                            |
| R2  | Reuse        | The copy deck duplicates the copy modules                                                                                                                                                                       | **accepted**               | As S6 and A7                                                                                                                                                                                                                                                                                                    |
| R3  | Reuse        | The pending-screen guard restates the import-pins guard                                                                                                                                                         | **accepted**               | PR 10: generated `MODULES` entries, and the list file in `runImportPins`' inputs                                                                                                                                                                                                                                |
| R4  | Reuse        | F11 was wrong: the builder already has a pure dueness rule. A new one would be a fourth copy                                                                                                                    | **accepted**               | F11 corrected. PR 7: one function, the builder its first caller; PR 8's `decideMove` and the fakes call it. The question of adopting it is closed by the FAM-1 precedent                                                                                                                                        |
| R5  | Reuse        | The runner would re-declare the action suite's mocks; `server-only` is already aliased; the seeder exists                                                                                                       | **accepted in part**       | PR 6: the mock factories are extracted and shared, and the seeder is lifted. § Assumptions A6 corrected. **The `vi.mock` calls stay in each test file,** because `vi.mock` is hoisted per file (F15)                                                                                                            |
| R6  | Reuse        | The new schemas skip the contract's own tables, and two walkers would exist                                                                                                                                     | **accepted**               | PR 2: one registry, one walker, both in `test-support/`; `READS_AN_ID` built from it; the scan widened. PR 3: the control-character and visible-name tables                                                                                                                                                     |
| R7  | Reuse        | `SetupResult` hand-written beside its values; `TRANSPORT_REFUSALS` not held to it                                                                                                                               | **accepted**               | PR 3: `z.infer`, and the widened `satisfies`                                                                                                                                                                                                                                                                    |
| R8  | Reuse        | The extras read restates an item's fields and loses `supervision`                                                                                                                                               | **accepted**               | PR 2: `dayItemSchema.pick(…).extend(…)`; `quantityValueSchema` exported                                                                                                                                                                                                                                         |
| R9  | Reuse        | NITs: two homes for refusal meanings; the chunk list quoted; the graces beside the double-tap window; where writer owed lines go; the starter slug's schema; the wire fixture's derivation; a wrong PR citation | **accepted in part**       | One home (`actions.ts`); the list is linked; PR 3 states the order; writer lines go to `writers/day/owed.test.ts`; the slug is chunk 2w's; the citation drops #418. **`edit` in part:** the day is built through `edit`, but a world cannot hold a later build's member, so the three keys are added to a clone |

**Decisions the panel did not raise,** which stand as written: P6 (no re-tick handle on
`unticked`), P7 (an extra's `amount`), P8's authority table, P10.

**Changed since, by round 2:** C2's open row is filled (X2); C7's adjacent-pair vectors and its
`canMoveBack` give way to X6 and X5; C8's "fails once the member exists" gives way to X3; S7 is
answered by the maintainer (11).

### External second opinion (ChatGPT) at `138225d8` (round 2, 2026-11-30)

> Verdict: revise, with no P0, seven P1 and six P2; architecture and scope read as strong. X1 to
> X7 are its P1-1 to P1-7, and X8 to X13 its P2-1 to P2-6. Its three clarifications of PR 1 are
> under X8 and X9. Cost: not recorded.

| #   | Finding (short)                                                                                                                          | Verdict                        | Resolution                                                                                                                                                                                                                                                                                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X1  | PR 1's test 4 needs the registry and the walker, which PR 2 creates                                                                      | **accepted**                   | PR 1's test 4 keeps the concrete halves (the input strip, the dropped `confirmed` and `revision`). The registry-wide half is PR 2's item 7. **One more check moved with it, found while applying this:** the key-name check also needs the walker, and is PR 2's item 8                                                                                              |
| X2  | Extras: Remove has no `clientId`; a test asks zod to refuse a key it strips; a refusal the spec settled is left open                     | **accepted**                   | PR 2: both schemas are `rowUntickSchema.extend({ clientId })`; the test proves `values` is stripped and that a plain `RowResult` is refused as an extra's result; `addExtra` on no program answers `not_scheduled`                                                                                                                                                   |
| X3  | "A pending case whose member exists fails" trips on PR 8's own members and fakes, and cannot see new behaviour on an old action          | **accepted**                   | PR 10: each case is `{ id, action, requires, layer, status }`. A capability is flipped only by a writer PR, which activates its cases atomically; a fake is never "implemented"; RG07 and RG20 wait on a capability. Two fields and one list, not a framework                                                                                                        |
| X4  | Gate A has no fixtures for setup, the starter, extras or the results, so lane O has nothing to build against                             | **accepted, with a size flag** | PR 7's inventory, row for row from the review's table, in the fixture maps that exist; Done-when and the freeze check each lane. **It takes PR 7 to about 420 source lines,** so PR 7 is flagged likely over, with its cut                                                                                                                                           |
| X5  | The move result carries `canMoveBack`, which a replay cannot rebuild; "a toast can never offer what the next call would refuse" is false | **accepted**                   | PR 5: the result is a receipt (the day left, the day it is on). `canMoveBack` is a read flag, worked out from the current read and valid for that snapshot only (PR 8). The sentence is gone. A replay vector where eligibility changes after the first success                                                                                                      |
| X6  | Adjacent-pair vectors are not RG47, and some pairs cannot both hold                                                                      | **accepted**                   | PR 8: RG47's five combinations, each built from occurrence facts and not from booleans                                                                                                                                                                                                                                                                               |
| X7  | Setup is still described by the shorthand #859 corrected, and `existed`'s docblock is true of a same-id retry too                        | **accepted**                   | K13's four-outcome table is cited in P12, the result's docblock, PR 3 (carried whole), PR 4's replay row, PR 8's fake and the writer's owed lines. `existed` means the household existed independently of this attempt. Same id first, and both double-submit vectors                                                                                                |
| X8  | P2-1: an untouched quantity list                                                                                                         | **accepted**                   | PR 1's test 4: `quantities: []`, never an omitted array                                                                                                                                                                                                                                                                                                              |
| X9  | P2-2: what "strict" means; the tolerant wrapper in the walker. And its clarification: normalise a copy                                   | **accepted**                   | P3 and PR 1: strict about members, keys still strip, not `z.strictObject`. PR 2's item 9 registers the wrapper and compares its names. PR 1: the repair never mutates, and test 5 checks the frozen wire is unchanged                                                                                                                                                |
| X10 | P2-3: 37 live RG ids, not 35                                                                                                             | **accepted**                   | PR 10, § The PRs and Done-when: 37 (22 G1a, 14 G1b, RG34)                                                                                                                                                                                                                                                                                                            |
| X11 | P2-4: the copy guard misses new strings in existing files                                                                                | **accepted as a stated limit** | PR 9 states the limit and what holds the rule for an existing file. **The extension was weighed and not taken:** a baseline is one more file every lane edits, and a pattern scan of added lines is wrong in both directions                                                                                                                                         |
| X12 | P2-5: a `Proxy` control proves access, not what was persisted                                                                            | **accepted**                   | PR 6's write case asserts the exact values read back, and the hidden state at exactly the answer's `hiddenAt`                                                                                                                                                                                                                                                        |
| X13 | P2-6: stale references to questions #859 has answered                                                                                    | **accepted**                   | The status, the gating, the mermaid chart, § What #859 carries, § Open questions, Risks, A10 and A11. **Found while syncing:** "never typed twice" needs `LOOK_AHEAD_DAYS` in `packages/shared`, since the app holds it today; PR 5 moves it. PR 4 also gains the no-op replay bound (RG46) and the settle rule's snapshot clause, which the final spec asks of 0b-i |
| X14 | Re-check at `4db8b0a1`: the capability guard's one equality passes a flipped capability whose case has no steps                          | **accepted**                   | Two independent assertions (active ⇔ implemented; implemented ⇒ steps); RG06 activated by its UI PR; RG34 excluded by name                                                                                                                                                                                                                                           |
| X15 | Re-check: PR 7's fixtures need PR 3's `SetupResult`, but PR 7 depended on PR 5 only                                                      | **accepted**                   | PR 7 depends on 3 and 5; the diagram gains `A3 --> D1`                                                                                                                                                                                                                                                                                                               |

### PR 6 refresh panel (2026-12-01)

> **Not yet run.** This is the stub the refresh's panel fills (§ The PRs → A refresh). Proposed
> lenses, scaled to the risk (test infrastructure; no migration, no screen, no production file):
> correctness, scope, architecture and reuse. No UX panel is owed. No privacy lens is proposed: the
> runner adds no dependency (both workspaces already declare PGlite), no stored field and no log
> line, and its people are the fixtures' made-up ones. Cost: to be recorded.
>
> Where each lens is pointed:
>
> - **Correctness:** E1 and its controls. Can E1 pass with a writer that stores the wrong value?
>   Can E2 go red for a reason that is not the gate's? Is A14's hang the only way a case stalls?
> - **Scope:** P14 and § Open questions. Is the one-PR size honest, and is row 19 worth four guides?
> - **Architecture:** P13's route past the import pins, and whether row 17's pin is the right
>   weight. **This lens also checks `ID-1`'s items 1 to 3 and the scope pins (F30)** against row 4,
>   which writes a membership.
> - **Reuse:** F33 and P15 against the six tests; F28 against log rows A6 and R5; whether § The case
>   type restates anything `day-test-utils.tsx` or the fakes' tests already hold.

Run 2026-12-01 at `bb06a279`: correctness and architecture on Fable, and ChatGPT as an external
lens; all three said REVISE, none found a P0. The reuse lens was launched and did not report; its
questions are covered by architecture's answer 2 and ChatGPT's P2s. Reconciled 2026-12-03.

| #   | Lens         | Critique (short)                                                                                       | Verdict      | Resolution                                                                                                  |
| --- | ------------ | ------------------------------------------------------------------------------------------------------ | ------------ | ----------------------------------------------------------------------------------------------------------- |
| R1  | Correctness  | P1: E2 (a) asserted a message naming the scope function; `scope.test.ts`'s guard refuses that text     | **accepted** | Assert `DbWriteError`, the `failed (DbTouched)` suffix and the gate's record; no exemption (E2)             |
| R2  | Correctness  | P1: row 17 cannot see `vi.mock` / `vi.importActual` strings, which the graph does not read             | **accepted** | A specifier-text check as well as the graph, never instead (row 17)                                         |
| R3  | Architecture | P1: row 17 pins the importer, not what its target reaches (`harness.ts` and `verify.ts` act on import) | **accepted** | Row 17 pins the target's closure; row 1 imports neither; `scripts/verify/` joins `IMPORT_PINS_SCOPE`        |
| R4  | Architecture | P1: "while no lane is running" is false (#876, #877, #883 edit two guides)                             | **accepted** | Three unowned tests adopt now; the owned three after PR 11 (§ Open questions, 2)                            |
| R5  | ChatGPT      | P1-01: E1's only independent stored read is `deleted_at`                                               | **accepted** | `stored.sets`, plain SQL on the ungated handle: set, slot, unit, value, cardinality (E1 steps 3 and 6)      |
| R6  | ChatGPT      | P1-02: no control proves the transaction callback ran                                                  | **accepted** | The gate observes started, entered, completed; E1 step 7 and E2 (b) assert them                             |
| R7  | ChatGPT      | P1-03: E2 (b) depends on E1 having run                                                                 | **accepted** | E1 and its controls are one declared, ordered scenario; `try/finally` mend; state compared before and after |
| R8  | ChatGPT      | P1-04: row 17's specifier-text fallback reopens the hole the graph closed                              | **accepted** | Fallback removed (A18); the pin asserts the allowed edge exists, with four planted negatives                |
| R9  | ChatGPT      | P1-05: one shared database is not an isolation contract for 37 cases                                   | **accepted** | P19 states it: alone, own preconditions, any order; PR 10 picks the strategy by measurement                 |
| R10 | Correctness  | P2: control (b) must be in the exit, not cuttable                                                      | **accepted** | Part of E1's scenario (E2)                                                                                  |
| R11 | Both         | P2: E4's oracle is weak, and its read could be `null === null`                                         | **accepted** | Owner reads the target first; the session and no-membership asserted; the day is non-null (E4)              |
| R12 | Both         | P2: a hang is not "that case alone"; lifecycle and timings unstated                                    | **accepted** | Fail fast on the first timeout; `afterAll` close; `afterEach` resets; five timings recorded (Risks)         |
| R13 | ChatGPT      | P2-01: E3's whole cut is ambiguous; P2-03: `putOn` uncounted; P2-04: lookups by name                   | **accepted** | Cut only the two refused calls; primary action only, stated; `exactlyOne` (rows 7 and 14, E3, E5)           |
| R14 | Architecture | P2: the shared files have no `owns:`; P14 cites the Daily Five as unconfirmed (#873 confirmed it)      | **accepted** | Row 6 to `write-path.md`; rows 1, 4, 5 to `program-contract.md`; the stale clause struck                    |
| R15 | Correctness  | P2: patch 602 also edits `verify.ts`; rows 5 and 15 boot PGlite twice                                  | **noted**    | 602's edit is outside rows 1 to 3's context (F38 stands). Two boots, both in A21's measure                  |
| R16 | Board        | Chunk 1's EXCLUDE proofs need `btree_gist` in the shared bootstrap                                     | **accepted** | `createPglite({ extensions })`, loaded only for those proofs (row 1)                                        |

**Changes this refresh makes to earlier rows,** each for the panel to confirm or refuse:

| Row              | It said                                                                           | The refresh says                                                                                                                     |
| ---------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| A6, R5 (seeder)  | PR 6 lifts one world-to-writer-calls function, with a program-definition type     | **Settled (P14):** the runner calls `seed()`, which already calls that one function; the lift is a move-only PR before `copyStarter` |
| R5 (mocks)       | The factories behind `action-matrix.ts`'s six boundaries are extracted and shared | That file holds none (F33). Three repeated factories are shared; two are the layer the runner crosses for real (P15)                 |
| C1, X12          | A ✓, read back, an un-tick, a `Proxy` control, exact persisted values             | Kept (E1, E2 (a)). Added: the `transaction` cut and the refused input under the cut (E2 (b), (c))                                    |
| A6 (assumptions) | A Server Action in Vitest against PGlite is unverified, and PR 6 is the probe     | Probed for three actions and the day's read (§ What a probe found). CI is still unverified (A12)                                     |

### PR 5 refresh panel (2026-12-03)

Run at `fc0d0cf0`: correctness on Fable (the contract lens), architecture, reuse and scope on Opus.
All four said REVISE; none found a P0. No UX panel (nothing a user sees changes) and no privacy lens
(nothing is stored, logged or sent anywhere new). Reconciled the same day. An independent Codex read at `1c3d8861` (general, not the contract lens) said Revise with no P0,
five P1 and two P2; all seven are accepted as R18 to R24.

| #   | Lens                             | Critique (short)                                                                                                                                                                                                               | Verdict      | Resolution                                                                                                                                                                                                                                                                                                             |
| --- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Scope, Architecture              | P1: P29 (`missed`) is a read the spec does not name; it puts a maintainer question on the critical path, and needs a Delta before code, not a PR 11 note                                                                       | **accepted** | P29 withdrawn. § Open questions (PR 5), 1 puts it to the maintainer, with a Delta and a PR of its own before PR 7 if yes                                                                                                                                                                                               |
| R2  | Correctness                      | P1: Move day on the program page has no read either                                                                                                                                                                            | **accepted** | F49; joined to open question 1, with a recommendation and the narrower alternative                                                                                                                                                                                                                                     |
| R3  | All four                         | P1: `db:verify` builds 33 drafts, not seven; five `invalid` rows would pass for the missing key, patch 402's proof with them; the registry's example was missed                                                                | **accepted** | F45, P27: one `draft()` builder and two new refusal rows (row 13); the example (row 9); A23 searches by `profilePublicIds:`                                                                                                                                                                                            |
| R4  | Correctness, Scope               | P1: the `MOVE_AHEAD_DAYS` identity pin cannot fail (`toBe` on numbers)                                                                                                                                                         | **accepted** | P22: the derivation is held by its one line and review; the literal pins stay                                                                                                                                                                                                                                          |
| R5  | Correctness, Architecture, Reuse | P1/P2: `movedAway` ids against C21; which day carries it; the listed-once case; the toast on a day that is neither end                                                                                                         | **accepted** | P28: on home, live workouts only (non-null ids), the moved occurrence wins on D, a toast's first offer is the client's from its receipt                                                                                                                                                                                |
| R6  | Scope                            | P2: P31's tolerant repair has no reader, and fixes one enum of several                                                                                                                                                         | **accepted** | Withdrawn; an `owed.test.ts` line for the second transport, which decides every enum together. Architecture and correctness had found it sound, which still holds when it is built                                                                                                                                     |
| R7  | Reuse, Scope, Architecture       | P1/P2: the weekday rule in four spellings; `mondayFirstWeekdays` homeless; prose order against an any-order schema                                                                                                             | **accepted** | P26: `weekdayListSchema` and `athleteWeekdaysSchema`; Monday first stated, not refined (an order refine on an input refuses a valid set)                                                                                                                                                                               |
| R8  | Correctness                      | P1: `days` is empty for an athlete who starts tomorrow                                                                                                                                                                         | **accepted** | P30: `from` is the later of the effective day and `since`; the receipt's `from` follows it                                                                                                                                                                                                                             |
| R9  | Correctness                      | P1: no answer for a `firstDueDay` naming no occurrence, and none ahead of the horizon                                                                                                                                          | **accepted** | P23: `not_found` after `invalid`; `invalid` past today + `MOVE_AHEAD_DAYS`; `actions.ts`' order docblock; PR 8 vectors owed                                                                                                                                                                                            |
| R10 | Correctness                      | P1: the read fields have no direct test                                                                                                                                                                                        | **accepted** | `moves.test.ts` parses them by hand, with three refusals as controls                                                                                                                                                                                                                                                   |
| R11 | Correctness                      | P2: Change days' receipt has four unstated bounds                                                                                                                                                                              | **accepted** | P24 (all or nothing); the four bounds under § Risks (PR 5); (b) and (c) become stated bounds in a spec Delta before the freeze (Q&A Desk, 2026-12-03)                                                                                                                                                                  |
| R12 | Scope                            | P2: the guard as one `.refine` on the schema                                                                                                                                                                                   | **rejected** | The schema is the frozen contract: a `.refine` changes it at 2w and stops the fake taking a subset (R13). The guard is two inline lines in the action                                                                                                                                                                  |
| R13 | Correctness                      | P2: the fake's guard blocks lane P's Put on with days until 2w                                                                                                                                                                 | **accepted** | P27: the fake accepts any valid list; only the action guards; a control test says so                                                                                                                                                                                                                                   |
| R14 | Scope                            | P2: the refresh restates more than it decides                                                                                                                                                                                  | **accepted** | Five facts, P29, P31 and P33 cut; the summary paragraph rewritten                                                                                                                                                                                                                                                      |
| R15 | Architecture                     | P2: `schedule.ts` invites PR 7's function; the moved docblock becomes false; lane P's files; `ID-1` items 2, 5, 6                                                                                                              | **accepted** | P21's header and reworded docblock; a Risks row; the alignment line answers all six                                                                                                                                                                                                                                    |
| R16 | Correctness                      | Outside the diff: chunk 1 (c)'s `workout_moves_one_marker_check` forbids a cleared superseded row, which the fold requires ([architecture.md §2j](../architecture.md#2j-the-fold-where-a-moved-workout-is-due-beta1-g1), RG23) | **noted**    | Not this PR's file. Answered by the Q&A Desk, maintainer-confirmed (2026-12-03): (c) drops the CHECK, in lane A's (c) PR; ADR 0007 reads "no `cleared_at` yet" from PR 11. (c) is not applied before that amendment; mutation `769` (which drops the CHECK) becomes a proof that a superseded row can be cleared (R22) |
| R17 | Correctness                      | Also: a pre-deploy tab; ADR 0010 §2 on a required key; the guard's test should show the DAL was not called                                                                                                                     | **accepted** | Risks row; the guard's test                                                                                                                                                                                                                                                                                            |
| R18 | Codex (general read, `1c3d8861`) | P1: Change days' replay bounds (b) and (c) name no exact answer, and `from` is required                                                                                                                                        | **accepted** | § Risks (PR 5): a recommended answer for the PR 11 Delta (a recognised change never writes; `from` falls back to the replay's effective day; the lists are what the stamps show). On the board as `contract-refresh-2`                                                                                                 |
| R19 | Codex                            | P1: six `db:verify` drafts sit outside `verifyPutOn`; a six-weekday writer refusal contradicts P27                                                                                                                             | **accepted** | P27, row 13, the tests: one file-scoped `draft()` across five functions; the writer rows are no `weekdays` and `[]`; six is the action's test                                                                                                                                                                          |
| R20 | Codex                            | P1: replay's place against the new `not_found` is unstated; a week edit removing home could hide the marker (RG40, RG43)                                                                                                       | **accepted** | P23: the full order, replay looked up by `clientId` never through dueness; two owed PR 8 vectors                                                                                                                                                                                                                       |
| R21 | Codex                            | P1: the toast cannot tell from its receipt whether home is still due (P2, RG45)                                                                                                                                                | **accepted** | P28: a move home's Move back only from the re-read's `canMoveBack`; a plain Move back from the receipt; the lost-response case owed                                                                                                                                                                                    |
| R22 | Codex                            | P1: R16 has no migration gate; mutation `769`; a move home's replay `fromDay` once the whole chain shares its stamp                                                                                                            | **accepted** | R16: (c) waits on lane A's amendment, `769` becomes a cleared-superseded proof (`contract-refresh-2`, part 2: agreed and recorded for lane A's (c) PR, 2026-12-03). P24: `fromDay` from the group's row with no `superseded_at`                                                                                        |
| R23 | Codex                            | P2: the unchanged fake proves input acceptance only                                                                                                                                                                            | **accepted** | P27 and the tests say so; PR 8's fake keeps and returns the list (owed)                                                                                                                                                                                                                                                |
| R24 | Codex                            | P2: F42 overstates `day-nav.test.ts`                                                                                                                                                                                           | **accepted** | F42: indirect coverage, named in a title only                                                                                                                                                                                                                                                                          |
| R25 | Codex re-read (`b042b956`)       | P2: a Risks row still says the writer refuses a short list; P23's `not_found` could shadow RG45's `not_scheduled`                                                                                                              | **accepted** | The Risks row says empty; P23: a moved occurrence exists whatever the week says, so a move home past it answers `not_scheduled`                                                                                                                                                                                        |

**Changes this refresh makes to earlier rows:**

| Row                                                                   | It said                                                               | The refresh says                                                                                                                            |
| --------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| § PR 5, "pinned by the test that pins it today"                       | `LOOK_AHEAD_DAYS` pinned in `declared-day.test.ts`                    | Pinned in `schedule.test.ts`, beside it (P22)                                                                                               |
| § PR 5, the all-seven guard in "`putOnAction` and the fake's `putOn`" | Both                                                                  | The action only (P27, R13)                                                                                                                  |
| § PR 5, Reads                                                         | A moved-in workout says its day; the source day lists what moved away | On home; live workouts only (P28)                                                                                                           |
| `PROGRAM_REFUSALS`' order docblock                                    | transport, `invalid`, `started` …                                     | `invalid` includes a `firstDueDay` past the horizon; replay; a move to the day it is on; then `not_found` for no such occurrence (P23, R20) |

### PR 9 refresh panel (2026-12-04)

Run at `e214796e`: correctness on Fable (the contract lens); scope, reuse and architecture on Opus;
and one UX lens on Opus, because this PR settles words a family reads. All five said REVISE; none
found a P0. No privacy lens: nothing is stored, logged or sent anywhere new. Each finding was
checked against the code before it was taken; F57's count was re-measured twice. Reconciled the
same day.

| #   | Lens                                        | Critique (short)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Verdict                   | Resolution                                                                                                                                                                                                                                                                                           |
| --- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W1  | Correctness, Scope, Architecture            | P1: F57 is wrong. The scan missed a template in a ternary (`day-nav.tsx:168`), an `ariaLabel` prop (`athlete-list.tsx:330`) and `relativeDay`'s three; the guard as written passes `{p ? 'Saving' : 'Save'}`, so "no longer applies to JSX" overclaims                                                                                                                                                                                                                                                                                                                                                                                                                                                      | **accepted**              | F57: eight in JSX, three outside. P39 walks the operators, and checks every attribute but a short non-copy list for prose-shaped text; re-measured with no false positive. The limit names what stays outside                                                                                        |
| W2  | Scope, Correctness, Architecture            | P1: moving `readLanes` is 85 lines for one reader and ties a lasting rule to one spec's frontmatter; "three lanes, 50 files" is no floor (unread bracket paths leave exactly 50)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | **accepted**              | P39: `COPY_KEYED_PATHS`, a constant that widens toward `I18N-1`; each entry read as a literal path and matching at least one file. Architecture had called the move a clean seam, which stays true; it has one reader                                                                                |
| W3  | Reuse                                       | P1: `I18N-1` already plans an ESLint rule against raw JSX strings; this is a second plan of it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | **accepted, in part**     | Weighed and probed (F58): `react/jsx-no-literals` misses a ternary's branch and `&&`, which F57 found. The test stays; `I18N-1`'s row says it is that row's first step and its rule must cover ternaries                                                                                             |
| W4  | Scope                                       | P1: the size counts source lines only; the diff is past 400                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | **accepted**              | § Size counts the diff (about 430) and names the 9a / 9b cut                                                                                                                                                                                                                                         |
| W5  | Scope, UX, Architecture, Reuse, Correctness | P1: the refusal lines are copy with no reader; `Record<…, string>` cannot hold the prototype's lines; the subset is a contract list typed in the app; `satisfies` on a property catches nothing; `reason` is all twelve words at the call site; `limit_reached` missing; transport lines written a third time                                                                                                                                                                                                                                                                                                                                                                                               | **accepted**              | P40: the lines move to chunk 4a, as `(ctx) => { message, reload }` over a `Record` written as an inline `satisfies`. `MOVE_WORKOUT_REFUSALS` (ten) and `CHANGE_DAYS_REFUSALS` (four) in `packages/shared`, with the results narrowed, owed to PR 8. `not_found` and `retry` reuse the existing lines |
| W6  | Architecture, Reuse                         | P1: `lib/constants.ts` becomes a copy file lanes L and O both edit after Gate A. Reuse: `ONBOARDING_COPY` is a second home beside `NO_HOUSEHOLD_COPY`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | **accepted**              | P36: `WEIGH_IN_COPY` in `components/day/`; `NO_HOUSEHOLD_COPY` moves into `onboarding-copy.ts` (the DAL names it only in comments; its readers are components and one page). `BODYWEIGHT_COPY` stays (16 readers, a helper shared with `PRACTICE_COPY`). PR 11 names `constants.ts` integration-only |
| W7  | Architecture                                | P1: P34 and P35 change the signed-off spec's "copy deck" and bind the lanes from a plan refresh                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | **accepted**              | Owed to PR 11's docs fixes: a dated spec Delta, listed at the end of § Open questions (PR 9)                                                                                                                                                                                                         |
| W8  | UX, Correctness                             | P1: P35 lists behaviours, not the prototype keys now false; three say "not by AI" beside O2's "Drafted with AI help"; "Home" cites the wrong item                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | **accepted**              | P35 strikes the keys by name; `onboarding-copy.test.ts` fails on "not by AI"; `noLoads` sits beside `aiLine`; the citation is Delta 5's launch answers, item 4                                                                                                                                       |
| W9  | UX                                          | P1: "Moved to {day}" drops which workout moved, on a day the card has left                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | **accepted**              | `movedTo(workout, day, reason?)` and `goTo(day)`; P35 records it as the one wording settled toward the prototype, the quote fixing the line's shape                                                                                                                                                  |
| W10 | UX                                          | P1: open question 2 vouches for `NO_HOUSEHOLD_COPY.next`, which promises a reply to Clerk's invitation reaches someone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | **accepted**              | F63; the line is reworded in PR 9 to point at the privacy notice's address                                                                                                                                                                                                                           |
| W11 | UX, Correctness                             | P1/P2: L12 passes the difference, not the weight, and has another-unit line; L13 needs its reference lines and the unit recovery; the percentage reads as cut talk; the list passes "weight loss", "cuts", "a week", "3 lb left"; no red control; the spec's figure clause untested                                                                                                                                                                                                                                                                                                                                                                                                                         | **accepted**              | § The strings (`since(day, diff, change)`, `sinceOther`, `ref…`, `otherUnit`; no percentage for any profile). P37: stems and phrases, one `excludedWordsIn` with a red and green table, every member iterated, and the number clause                                                                 |
| W12 | UX                                          | Proposed lines for chunk 4a. Move: `not_scheduled` "{home} isn't one of its days any more, so it can't go back there. Pick another day."; `already_on_day` "{date} already has {workout}. Pick another day."; `moved_home` "It was moved back to {home} meanwhile, so this move wasn't made. Close this and look again." (reload); `invalid` "Couldn't move it. Close this and look again." (reload). Change days: `already_on_day` "{date} already has {workout}, moved there, so these days would show it twice. Move it off {date} first, or pick other days."; `invalid` the prototype's "Pick at least one day. To stop the program, use Take off." A Move back refusal on the toast names its way out | **recorded for chunk 4a** | P40. The proposed Change days `limit_reached` line is not carried: Change days answers four words, and that is not one (W5)                                                                                                                                                                          |
| W13 | Reuse, Architecture                         | P1: keys leave the old literals in tests and a fifth "Loading…"; `AMEND_COPY.valueLabel` spells "Weight" again                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | **accepted**              | Files rows 3, 5 and 11                                                                                                                                                                                                                                                                               |
| W14 | Reuse                                       | P2: the guard should reuse `lineOf` and the source-scan helpers, not copy them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | **accepted**              | The guard imports them; the lane parser is no longer used (W2)                                                                                                                                                                                                                                       |
| W15 | Reuse, Correctness                          | P2: A28 can be settled now. The day writes "20 s" through `quantityText`; `units.ts` keeps `sec` as a code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | **accepted**              | F65; L15's text is corrected in PR 11's Delta. The code `sec` is a stored id, not the displayed word                                                                                                                                                                                                 |
| W16 | Reuse, UX, Correctness                      | P2: `removeSet` should name its item; `viewLabel` through `plural` and "the one picked"; "N picked" has no key; Move back has no accessible name; days and weights arrive formatted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | **accepted**              | § The strings                                                                                                                                                                                                                                                                                        |
| W17 | Reuse                                       | Outside the diff: `SAVE_FAILED` is defined twice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | **accepted**              | Files row 1                                                                                                                                                                                                                                                                                          |
| W18 | Scope, Architecture                         | P2: the alignment line and `ID-1` item 5's answer still say L17 reads `kind` "through one selector (PR 9)"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | **accepted**              | Both now point at open question 1                                                                                                                                                                                                                                                                    |
| W19 | Scope                                       | P2: move L17's lines and their test to chunk 3a too, leaving only the list                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | **rejected**              | The spec puts the wording "in 0d's copy deck" (L17, "Where it lands"), and the list needs lines to rule on the day it lands                                                                                                                                                                          |
| W20 | Scope                                       | P2: the section restates more than it decides                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | **accepted**              | "What changed" is three bullets; restating Risks rows and "Not open" are cut                                                                                                                                                                                                                         |
| W21 | Scope                                       | P2: `LOADING_LABEL` pulls files no lane owns into a copy PR                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | **rejected**              | Reuse's W13 and AGENTS.md's second-occurrence rule: five spellings, one constant                                                                                                                                                                                                                     |
| W22 | Scope, Architecture, Correctness            | P2: G2's control "`bodyweight-form.tsx` as on `main`" disappears at merge                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | **accepted**              | Dropped; every case is an inline snippet                                                                                                                                                                                                                                                             |
| W23 | Architecture                                | P2: a file-reading guard runs before push only as a listed scanner; the test's home breaks colocation; row 14 overstated what `guides:check` owes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | **accepted**              | `REQUIRED_SCANNERS`; `weigh-in-copy.test.ts` beside its module; files row 12 names the two guides only                                                                                                                                                                                               |
| W24 | Correctness                                 | P2: G2 should assert exactly one finding of a kind; one attribute had a red case; no `{' '}`, entity or `${}`-only control                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | **accepted**              | § The guard's tests and controls                                                                                                                                                                                                                                                                     |

**Independent Codex read at `1afdad54`** (general, not the contract lens; Q&A Desk, 2026-12-04): no
P0, three P1 and four P2. All seven are accepted.

| #   | Lens  | Critique (short)                                                                                                                                                                                  | Verdict      | Resolution                                                                                                                       |
| --- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| W25 | Codex | P1: P37's number clause rejects a reference's day of the month and clock time, and a "Tue" fixture hides it                                                                                       | **accepted** | P37 checks weight figures only; dated and timed reference fixtures, and red cases for a rate and an amount left                  |
| W26 | Codex | P1: the reworded `next` promises the privacy contact can add the account, untrue for a join-only admission; `wrongAccount` calls the invited address "the fix" though it can show the same screen | **accepted** | § The strings rewords both, conditionally and as a place to ask for help; open question 2 says PR 9 makes it whatever the answer |
| W27 | Codex | P1: the `Loading…` rekey touches `movement-picker-copy.ts`, owned by `movement-picker.md`, which row 12 left out                                                                                  | **accepted** | Row 12 adds it, with row 5, in 9a if cut                                                                                         |
| W28 | Codex | P2: G2's ternary case has two findings where one is expected                                                                                                                                      | **accepted** | A one-finding ternary and a separate two-finding case                                                                            |
| W29 | Codex | P2: `householdName` blurs the field label with its editable prefill                                                                                                                               | **accepted** | `defaultHouseholdName`, the initial value; the field keeps its label                                                             |
| W30 | Codex | P2: F56 and row 8 name the wrong importers (`sign-out.tsx` names it in a comment only)                                                                                                            | **accepted** | F56 and row 8 list the five importers; comments handled separately                                                               |
| W31 | Codex | P2: `pickedCount` is in the strings table but not in row 6                                                                                                                                        | **accepted** | Row 6, with `pickedText` building on it                                                                                          |

**Re-review at `172af648`** (Q&A Desk, 2026-12-04): the seven above resolved; two P1 and four P2,
all accepted.

| #   | Lens      | Critique (short)                                                                                                                                                                 | Verdict      | Resolution                                                                   |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------- |
| W32 | Re-review | P1: row 8 edits `lib/dal/household.ts`, owned by `write-path.md`, which row 12 does not name                                                                                     | **accepted** | Row 12 names it                                                              |
| W33 | Re-review | P1: `defaultHouseholdName` duplicates `HOUSEHOLD_DEFAULT_NAME` (the board's 2026-12-03 ruling for the onboarding screens)                                                        | **accepted** | No new key; § The strings cites the constant                                 |
| W34 | Re-review | P2: the figure clause's red cases carry listed words, so it is never tested alone; the narrowed clause lets a percentage through; the dated fixture should be `formatDayShort`'s | **accepted** | P37: three figure-only red cases, percentages flagged, the fixture formatted |
| W35 | Re-review | P2: `docs/runbooks.md` and lane O's 5a plan give `NO_HOUSEHOLD_COPY`'s old path                                                                                                  | **accepted** | Row 8 updates both                                                           |

### PR 8 refresh panel (2026-12-04)

Four lenses on the draft of § Refresh · PR 8: correctness and the contract on Fable; scope, reuse
and architecture on Opus. No P0. Every finding was checked against the code, the spec, #912's text
or #913's branch before its verdict. Rows merge findings that two lenses made.

| #   | Lens                       | Critique (short)                                                                                                                                                                                                       | Verdict              | Resolution                                                                                                                                                                      |
| --- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | Correctness                | P1: a move to a day outside the assignment (a start tomorrow, a last day today) passes every P2 word and leaves W due on no day                                                                                        | **accepted, asked**  | § Open questions (PR 8), 1, recommending `not_scheduled`; vectors once answered                                                                                                 |
| N2  | Correctness                | P1: the facts list live workouts only, so a hidden W's replay names no program; the archived and hidden retries have no vector                                                                                         | **accepted**         | P55: the caller passes the program it resolved at step 3; liveness after replay; four vectors                                                                                   |
| N3  | Correctness                | P1: "logged today" is unstated; counted live only, `from` moves back and a second row overlaps                                                                                                                         | **accepted, asked**  | P57 counts un-ticked, as `started`; § Open questions (PR 8), 2; the vector                                                                                                      |
| N4  | Correctness, Scope         | P1: the rebuilt day reads `world.entries`, so its flags ignore the session's rows; P1: the rebuild and its inverse are the heaviest part of 8b                                                                         | **accepted**         | P59: no rebuild. The day fake keeps its sets in its facts and re-derives the keys after every write; an arriving workout comes from the seed. The inverse and its assumption go |
| N5  | Correctness                | P1: a fake recording every `clientId` answers RG46 (b)'s retry with the old no-op                                                                                                                                      | **accepted**         | P57: a `clientId` is recorded only with a write; RG46 (b) and RG22's drop tests                                                                                                 |
| N6  | Correctness                | P2: "rows with no marker yet" is ambiguous; RG23 passes with only the active row cleared                                                                                                                               | **accepted**         | P55: no `clearedByClientId`, superseded rows included; the superseded replay vector                                                                                             |
| N7  | Correctness                | P2: a toast holding a superseded move's receipt reads a flag judged for the active move                                                                                                                                | **accepted**         | § PR 8's replay vector restated; lane L's owed line                                                                                                                             |
| N8  | Correctness, Architecture  | P1: narrowing breaks #913's `moves.test.ts`; P2: no cap vector for cleared rows or two programs; a `satisfies` member test cannot fail; Take off must end the assignment in the facts; setup's `retry` and `not_found` | **accepted**         | Row 5; the cap vectors; the literal pin; P59 (Take off); P61 and the setup test                                                                                                 |
| N9  | Architecture               | P1: row 8, the order chart and the Gantt keep § PR 8's cut; #912 does not change them                                                                                                                                  | **accepted**         | This PR edits row 8, PR 8's node and its bars                                                                                                                                   |
| N10 | Architecture               | P1: "its own subpath keeps it off every route" is prose; nothing stops a lane importing it                                                                                                                             | **accepted**         | P58: a `MODULES` pin with a planted control                                                                                                                                     |
| N11 | Architecture               | P1: 8b grows the preview route's bundle, which a required check gates                                                                                                                                                  | **accepted**         | P58; row 10; A34                                                                                                                                                                |
| N12 | Architecture               | P2: the readers of the module are the same as dueness's under P56 and P57; `move-rules` also holds Change days                                                                                                         | **accepted**         | P54: `schedule-rules.ts`, with the reason restated; `CONTRACT_MODULES` gains it                                                                                                 |
| N13 | Architecture               | P2: owed lines bind 2w to a TypeScript load; #912 says the case table                                                                                                                                                  | **accepted**         | The owed line states what is observed; the mechanism is 2w's plan's                                                                                                             |
| N14 | Architecture               | P2: no PR passes the facts into the preview's fakes                                                                                                                                                                    | **accepted**         | P64: PR 10, beside its pending listing; 8b's tests until then                                                                                                                   |
| N15 | Architecture               | P2: a required `setupHousehold` contradicts "every member is optional"; five results contradict ADR 0010's four outcomes                                                                                               | **accepted**         | P61 marks the supersession; the fifth row is § PR 11, item 4's Delta, cited                                                                                                     |
| N16 | Architecture               | P2: `docs/architecture.md` §2j does not show the seam, and the purge's order against the facts' load is unstated                                                                                                       | **accepted in part** | P55 states the order (purge, then load). The diagram changes with 2w's writer, which builds the seam                                                                            |
| N17 | Reuse                      | P1: `judge` names no dueness call, so the rule could be written again                                                                                                                                                  | **accepted**         | P56 maps each step to `activeMove`, `regularlyDueOn`, `occurrenceStarted`, `inMoveWindow`, `occurrencesOn`                                                                      |
| N18 | Reuse                      | P1: the horizon would be written in `moveHorizonRefusal` and in `movableOccurrences`                                                                                                                                   | **accepted**         | P54: `inMoveHorizon` in `dueness.ts`, which both call                                                                                                                           |
| N19 | Reuse                      | P1: the builder and the program fake would each derive the G1 keys                                                                                                                                                     | **accepted**         | P56: `scheduleKeys`, called by the builder and both fakes                                                                                                                       |
| N20 | Reuse                      | P2: `already_on_day` in prose reads as weekday arithmetic; Take off's "logged today" is the same predicate                                                                                                             | **accepted in part** | P57: `applyChangeDays`, then `regularlyDueOn`. Take off's predicate counts live rows and N3's counts un-ticked too, so they are not one                                         |
| N21 | Reuse                      | P2: the setup seed invents words the writer has; the starter and setup repeat one idempotency rule; `failSwitch`                                                                                                       | **accepted**         | P61 (`SetupRefusal`, `publicSetupRefusal`); P62 (`firstClientWins`, `failSwitch`)                                                                                               |
| N22 | Reuse                      | P2: five more spies by hand; `FakeFactory`'s signature                                                                                                                                                                 | **accepted**         | Row 9                                                                                                                                                                           |
| N23 | Reuse, Scope, Architecture | P2: `withMintedId` in `test-support/` has one caller, belongs to no guide, and its UUID check is a second validator                                                                                                    | **accepted**         | P63: in `fakes.test.ts`, through `lowerCaseUuidSchema`                                                                                                                          |
| N24 | Reuse                      | P2: extras' Remove and Undo would get a second hide engine                                                                                                                                                             | **accepted**         | P62: un-tick's `hideToken` and maps                                                                                                                                             |
| N25 | Scope                      | P1: 8b's size is not credible against the existing members                                                                                                                                                             | **accepted**         | § Size: about 355, at the target, with its cut named                                                                                                                            |
| N26 | Scope                      | P1: Change days' shared rule goes beyond § PR 8; the fake can replace weekdays by hand                                                                                                                                 | **rejected**         | The fake's re-read needs the rows after the change, so a hand rule would be a second row rule (P57)                                                                             |
| N27 | Scope                      | P2: the case-type widening has no user                                                                                                                                                                                 | **accepted**         | P64: PR 10's                                                                                                                                                                    |
| N28 | Scope                      | P2: P58 amends an open draft conditionally; change #912 now                                                                                                                                                            | **rejected**         | #912 is shipit'd and waits for the maintainer; nothing waits on it (decisions.md, 2026-12-04). P58's pin encodes the amendment either way                                       |
| N29 | Scope, Reuse               | P2: three rows a reader does not need (a fact listing owed lines, an assumption about 2w, a risk restating the dependencies); a recount of the setup table                                                             | **accepted**         | Cut                                                                                                                                                                             |
| N30 | Scope                      | P2: `applyMove` is exported for a fake only                                                                                                                                                                            | **accepted in part** | P54: exported as the facts-level meaning of a write, for the fakes and the vectors; the writer maps the write to SQL                                                            |

### ID-1's six keep-open items

A standing obligation ([plan.md → `ID-1`](../plan.md#id-1)), answered for chunk 0 as a whole. Each
later chunk that adds a column, a key or an authority check answers them again in its own plan.

| #   | Item                                            | Answer for chunk 0                                                                                                                                                                                                                                                                                                                                                 |
| --- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | The principal is a login, never a profile       | Kept. No column is added at all. `setupHouseholdSchema` carries a `clientId` and a name; nothing in it, or in any read or result, ties a login to a profile. A move's `movedBy` is a membership, comes from the session, and is in no shape a client sends or reads (PR 2's proof)                                                                                 |
| 2   | Every access goes through `getHouseholdScope()` | Kept, with the one exception the spec already names: **setup runs before a household exists, so it is the one unscoped path,** allow-listed by function with its reason (`ALLOWED_UNSCOPED`, F25). Chunk 0 adds only its shapes. The case type carries a login with no household (PR 6), so that path is driven as itself; every other case crosses the real scope |
| 3   | Nothing relies on one household per person      | Kept. No input names "the" household. Setup answers by K13's four outcomes: a member calling again with another `clientId` gets a state-based success, **a G1 rule of that action and not the model** (P12). The replay lookup is worded "an admission whose household is among the caller's memberships", never "the caller's own membership" (PR 4)              |
| 4   | Nothing pins an athlete to a household          | Kept. Chunk 0 adds no key, index or cache key. The occurrence key PR 4 writes down is `(profile, assignment, workout, first_due_day)`, with no household in it. Every day in a shape is a declared local date, and no shape carries a zone                                                                                                                         |
| 5   | No age-based permission logic                   | Kept. Nothing reads `birthdate`, and no schema names an age (O3's test arrives in chunk 5a). L17 keys **wording** on `PROFILE_KIND.kid` (PR 9; whether through a selector is § Open questions (PR 9), 1); it is copy, not a permission                                                                                                                             |
| 6   | Roles stay a shared const plus a CHECK          | Kept. No role is added. K12's "anyone, or owner only" column is a table in the guide (P8), and "owner" there is `HOUSEHOLD_ROLE.owner`                                                                                                                                                                                                                             |
