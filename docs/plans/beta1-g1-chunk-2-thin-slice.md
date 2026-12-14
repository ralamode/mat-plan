# Beta 1 G1, chunk 2: the thin slice (a set keeps where its numbers came from)

> Backlog: [plan.md](../plan.md#beta1-g1) row `BETA1-G1`. Spec:
> [beta-1-g1-first-invited-family](../specs/beta-1-g1-first-invited-family.md), the chunk 2 row,
> criteria **L3**, **L4** and **L5**, K4 and K5, § Delta 7 decisions 2 and 3, the register's RG07,
> RG08, RG11 and RG20. Milestone: [beta-1.md](../milestones/beta-1.md), slice 1, the Gantt's `ts`
> bar. Branch for this plan: `docs/beta1-g1-2-thin-slice-plan`. Each PR below is then its own PR on
> its own branch, `feat/beta1-g1-2<letter>-<slug>`. Builder: the contract owner. Mutations from
> `705` (the contract owner's block, `700`–`719`; `700`–`704` are used). Fixture ordinals below
> `19000`. Test athletes `a1`–`a14`.

## Where this sits

- **Pillar:** the write path (`packages/db/src/writers/day/**`, `packages/db/src/queries/day/**`),
  with [day-writers.md](../features/day-writers.md) as its guide.
- **Milestone:** [Beta 1](../milestones/beta-1.md), gate 1 (G1a), slice 1, "A set keeps where its
  numbers came from". This plan fills the Gantt's "Chunk 2 - the thin slice" bar.
- **This plan:** the spec's thin slice as three PRs. The ✓ and Change store the origin the server
  worked out (2a), the day's read hands origins and an un-ticked set back to the live page (2b),
  and the ✓ copies reps from the set before (2c), which also turns on lane L's L1-2 screen (D4).
- **Before it:** migration (a) applied (`0033`, seen in `migrate.yml`'s log; spec Gate B item 1).
- **After it:** every other shape's Gate B, which waits for "the thin slice is green" (spec § Gate
  B), and chunk 2w's writers. Slice 1 closes with lane L's L1-e e2e over the live page (3a plan).
- _Roadmap alignment (2026-12-11): advances `BETA1-G1` (chunk 2, slice 1); gates every later
  shape's Gate B. Checked against the private roadmap; nothing to add here. `docs/roadmap.md`
  moves nothing: `BETA1-G1` stays in flight. ADR 0010 (2026-12-11): 2a and 2c implement §5's ✓
  and Change rows as written (`0010-api-transports.md:91,93`); no request or response shape
  changes, so the second transport is unaffected._

## Goal

Today the live ✓ stores numbers and nothing about where they came from, the day's read never
returns an un-ticked set, and an untouched field is always filled from the prescription. The
preview's fake already does all three, through the shared helpers in `value-origins.ts`. This
chunk puts the real writer and the real read on those same helpers, for a reps item, and proves
the pair on both case-table runners, so every later writer widens a path that is known to work.

## What is on `main` today (2026-12-11, `0a995ea4`)

| Piece                                          | State                                                                                                                                                                                                                                                                |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The columns                                    | Migration (a), `0033`: `entry_sets.reps_origin`, `reps_origin_set`; `entry_set_quantities.value_origin`, `origin_set`, `no_copy`; `entries.amended`. All nullable, CHECKed (`schema.ts:600-626`, `:677-728`, `:466`, `:504`). Pinned by `verify/schema.ts:3044-3093` |
| The ✓ (`logRow`, `log-row.ts:220`)             | Step 10 fills with `fillRowValues(..., target)` (`:283`): the prescription only. `insertEntrySetRows` (`:506`, `session-rows.ts:41`) writes no origin. A replay answers the stored row (`answerHolder`, `:241-243`)                                                  |
| Change (`amendRow`, `amend-row.ts:34`)         | `updateEntrySetRows` (`session-rows.ts:117`) with `fillRowValues(..., null)`; no origin, no `amended`                                                                                                                                                                |
| Un-tick, re-tick                               | `untickRow` (`log-row.ts:520`) hides the entry (`hide.ts:211`: `deleted_at`, `hide_reason`); its set rows stay. `retickRow` (`:594`) restores it                                                                                                                     |
| The read (`resolveDayPlan`, `day-plan.ts:101`) | `loggedRows` (`:420`) reads live entries only (`isNull(e.deletedAt)`, `:478`). No `origins`, no `unticked`                                                                                                                                                           |
| The shared helpers (`value-origins.ts`)        | `fillRowWithOrigins` (`:204`), `rowCopy` (`:177`), `rowOrigins` (`:110`), `originOf` (`:79`); tested in `value-origins.test.ts`, called by the fake only (`fakes.ts:436-441`, `:590`)                                                                                |
| The live screen                                | `use-row.ts` already opens a row the read lists as `unticked` holding its numbers (`:211`, `:300-352`, `:705`), and sends an empty field as absent (`row-values.ts:136`). It shows no origin: `DAY_COPY.asSet` and `copiedFrom` have no caller (lane L's L1-2)       |
| The register (`test/case-table/register.ts`)   | `stored-value-origins` and `unticked-read` are `pending`; RG07, RG08, RG11, RG20 and RG37 wait on them. `cases/` holds three contract cases and no RG case, so a flip today activates nothing                                                                        |

**Docblocks that claim more than the code does** (2a corrects or dates each): `schema.ts:462-466`
(`amended` "set by `amendRow`", "cleared in `log-row.ts`"), `schema.ts:598-599` ("the server derives
both"), `day-shapes.ts:517-518` and `:609-611` (an amended replay answers `applied: false`). The
first and last are chunk 2w's (owed line P79); the middle one becomes true in 2a.

## Decisions

**D1. Three PRs, in this order: 2a (write), 2b (read), 2c (copy).** 2a changes nothing a person
sees. 2b feeds the reload half of L5 to a screen that already reads it. 2c changes what an
untouched ✓ stores and turns on the screen that shows it (D4). The spec's row says "2–3 PRs"; three
keeps each under the line target. The live ✓'s half moves from 2w to here by spec § Delta 8 (this
PR), which the chunk table's row 2 and the milestone's slice 1 already implied.

**D2. One rule, imported: the writer calls the shared helpers and never re-states them** (owed
line P80). `logRow` calls `fillRowWithOrigins(item, write.values, target, held, copy)`, and
`amendRow` calls `rowOrigins(trackingType, values, sent, held)` over the row as logged (locked). The
helpers take plain values (`HeldRow`, `RowCopyInput`), so the writer builds them from rows and the
fake from its world.

**D3. Two new capabilities, and the flips move to 2b and 2c** (the desk, board#78,
B-20261211-0401-2). 2a adds, in one hunk with a header sentence naming this third way the file
changes:

- `amended-replay` (chunk 2w, P79: `entries.amended` and the `applied: false` replay) to RG37, as
  owed line `owed.test.ts:121` says it must before `stored-value-origins` flips;
- `copied-fill` (2c) to RG07 and RG20, whose steps need a copied set.

**2a flips nothing.** A case observes through `readDay` (and the real-only `stored`,
`case.ts:25-62`), and the real read returns no origins until 2b, so RG08 would be red on the real
runner and RG11 could not fail. **2b flips `stored-value-origins` and `unticked-read` together**,
with RG08 and RG11 asserting through `readDay`, and the L5 contract case (RG07, their third case,
waits on `copied-fill`). **2c flips `copied-fill`** with RG07 and RG20.

**D4. L1-2 is gated on a page prop, merges first and inert; 2c turns it on.** The 3a plan gates
every other control in a shipped file on an optional member (`beta1-g1-3a-day-page.md:89-108`);
L4's copy was the one row with "no runtime gate". It gets one: the day screen shows the copy (the
placeholder, the predicted shown value, "as set n", the announcement) only when the page passes
`copiesReps` (an optional `true`, a contract request to lane L), and otherwise behaves as today.
L1-2 merges whenever it is ready, inert on the live page. **2c passes `copiesReps` from `page.tsx`
in the same commit that wires `rowCopy` into the writer**, so the writer and the screen change in
one deploy, and 2c is slice 1's integration PR. Rollback: revert 2c; L1-2 goes inert again. No
merge window, no ordering promise. The 3a plan's L4 row and its "L1-2 merges only after 2w's
writer PR" change to this (day-page's file: a cross-lane note, Needs a decision item 1).

_Rejected:_ merging 2c and L1-2 back to back (the panel: a CI cycle of production with one half
live, and the behind-by-one merge owes a fresh `quality` run); one PR with both halves (crosses
lane L's files and its UX reviews).

**D5. The held row: an un-tick's only, read after the revive's lock, chosen by one helper.**

- **Which entry.** An un-tick hides with `hide_reason` NULL; "Clear day" hides with `clear_day`
  (`hide.ts:596-600`). A blank amend is refused (`amend-row.ts:94-103`) and a swap is bodyweight's,
  so for a program row NULL means an un-tick or an operator correction. **A held row is a hidden
  entry with `hide_reason IS NULL`** (spec § Delta 8 decision 2). The revive still revives a
  cleared entry (`log-row.ts:384-392`), with no held row, so its origins are worked out as for a
  new ✓.
- **One rule, in `packages/db/src/queries/day/held-row.ts`** (new; queries may not import writers):
  the slot's newest hidden entry, `deleted_at` then `id` descending, as the revive sorts, **held
  only if its `hide_reason` is NULL**. The same entry the revive picks, so the read and the ✓
  never disagree when a slot holds two hidden entries (an older un-tick under a newer clear: neither
  is held, and the field opens empty). The ✓ calls its point form; the read calls its day form.
  `hide.ts:364` nulls a cleared entry's reason only on a restore that answers `slot_taken`; whether
  that can leave a hidden program row with a NULL reason is checked in 2a, and if it can, it is a
  question to the desk, not a choice.
- **When the ✓ reads it.** Step 10's fill stays for the refusal (`unticked` feeds only
  `rowOrigins`, so `bad_value` and the check order are unchanged). The origins are worked out again
  inside `revive()`, from the picked entry's set rows, after its `FOR UPDATE` and before the set
  rows are replaced (`log-row.ts:403-436`), so another phone's un-tick or revive between step 10 and
  the lock cannot leave a stale held origin.
- **A pre-G1 held row** (logged before 2a) holds NULL origins, and a ✓ that keeps it unchanged
  stores NULL (`value-origins.ts:98-99`). That is correct (`unknown` is the truth) and it lasts as
  long as yesterday stays writable; CHECK (f)/(g) must allow for it (a note for chunk 1).

**D6. Origins are written by the two set helpers, from a required argument.**
`insertEntrySetRows` and `updateEntrySetRows` (`session-rows.ts:41`, `:117`) take `origins:
ValueOrigins | null` on the set (required, so no caller forgets it; `null` writes NULL) and write
`reps_origin`, `reps_origin_set`, `value_origin`, `origin_set`. They are the only runtime writers of
set values. `no_copy` is G1b's (L9) and stays NULL.

**D7. The read: origins from the shared set reader, NULL as absent, assembled once.** The origin
columns are read in `readLiveSets` / `readRowValues` (`queries/live-sets.ts:50-86`), the reader the
day plan, the writers' answers and `listEntriesForDay` share, as `origins` beside `values`
(`valueOriginsSchema`; NULL is no key; `no_copy` only as `true`). A pre-G1 row has no `origins`, which
`originOf` reads as `unknown`.

**D8. `unticked`: by the fake's rule and D5's helper, set at assembly.** Only on a row whose
`logged` is null, only on a writable day, only for a prescribed set with a held row (D5); a removed
prescription's or an added set's hidden row is on no list (P78). The read runs several statements
on a pool (`day-plan.ts:169-180`), so "`logged` is null" is decided when the row is assembled: a
row a racing ✓ made live carries `logged` and no `unticked`, never both (`day-shapes.ts:103`).

**D9. RG case files: `rg08.ts`, mapped to its id.** `fake-runner.test.ts:48-62` requires file name
= case id, and an RG id is `RG\d{2}`. 2b's first RG case names the file in lower case, and the check
compares an RG file's upper-cased name with the id, with a control that a misnamed file fails.

## The PRs

### 2a · The ✓ and Change store the origin the server worked out (L3)

| File                                                                                                             | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/session-rows.ts`                                                                        | D6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `packages/db/src/queries/day/held-row.ts` (new)                                                                  | D5's predicate and tie-break, point and day forms                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `packages/db/src/writers/day/log-row.ts`                                                                         | Step 10 keeps `fillRowValues`' refusal; the insert and the revive store `fillRowWithOrigins`' origins, the revive's from D5's held row after the lock (its select gains `hide_reason`, the picked entry's set rows are read before the savepoint replaces them, and `revive()` returns the origins to the set write); no copy yet; a Check stores none                                                                                                                                                                                                                                                  |
| `packages/db/src/writers/day/amend-row.ts`                                                                       | `rowOrigins` over the locked row as logged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `packages/db/src/schema.ts`, `packages/shared/src/program/day-shapes.ts`                                         | The docblocks above: `:598-599` true now; `amended` and `applied: false` dated "chunk 2w (P79)"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `packages/db/scripts/verify/test-database.ts`, `apps/web/test/case-table/case.ts`                                | `storedSetsOf` and `StoredSet` carry the four origin columns, so the real runner and the proof can read them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `packages/db/scripts/verify/day.ts`                                                                              | `verifyStoredOrigins`, through the real writers on PGlite, reading the columns back: typed equal to the target (`typed`); untouched target (`prescribed`); un-tick then ✓ unchanged (kept); un-tick then one number changed (`typed`, the other kept); Change of a `prescribed` number (`typed`); Change sending a number unchanged (kept); a Check (none); Clear day then ✓ (as a new ✓); a pre-G1 held row (NULL)                                                                                                                                                                                     |
| `packages/db/scripts/mutations/705`–`708`                                                                        | 705 `insertEntrySetRows` drops the origins (L3's patch, spec `:1807`); 706 the ✓ stores `typed` for every value (L3's misclassify); 707 Change keeps the stored origin; 708 the held row includes `clear_day` (red on the vector: ✓ untouched, `prescribed`; Clear day; ✓ with that number typed: `typed`, where 708 keeps `prescribed`). No mutation for the lock's order: PGlite cannot interleave two writers without a seam, so the order is pinned by a test of `revive()`'s statement order instead. Each with its `.expect` and README row; patches that stop applying on these files are re-cut |
| `apps/web/test/case-table/register.ts`                                                                           | D3's two capabilities and header sentence; nothing flipped                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `packages/shared/src/program/owed.test.ts`, `packages/db/src/writers/day/owed.test.ts`                           | Retag P80 (`:127`) and P78 (`:133`) "2:"; delete `writers/day/owed.test.ts:27`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `docs/features/day-writers.md`, `strength-logging.md` (owns `session-rows.ts`), `program-contract.md` (register) | The fill, the origins argument, the held row; the register's third way                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

The writers' integration tests assert stored values and origins together, with `toEqual`. An
action-level test pins that a client-sent origin is stripped (L3's "client sends an origin").

### 2b · The day's read hands back origins and an un-ticked set (L5 across a reload)

| File                                                                                                              | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/queries/live-sets.ts`                                                                            | D7                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `packages/db/src/queries/day/day-plan.ts`                                                                         | D8, through `held-row.ts`'s day form                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `packages/db/scripts/verify/day-plan.ts`                                                                          | The world writer plants `world.unticked` (a hidden entry with its sets and origins) and `world.origins`, and compares the pending fixtures `unticked-set`, `unticked-yesterday` and `origins-and-marked-weight` with the keys no producer emits yet (`extras`, `movedAway`, `occurrences`, and `noCopy`) removed by `withoutPaths`. **The fixtures stay pending**: they are G1 worlds, and their move to the main map rides the 2w PR that produces the last key (Gate B) |
| `packages/db/scripts/verify/day.ts`                                                                               | Read vectors: ✓ through `logRow`, read `logged.origins`; an added set and a removed prescription's row, each un-ticked, on no list; a cleared day's rows on no list                                                                                                                                                                                                                                                                                                       |
| `packages/db/scripts/mutations/710`–`713`                                                                         | 710 the read drops `origins`; 711 an added set's hidden row is listed; 712 a cleared day's row is listed; 713 the read and the ✓ choose different held entries (the day form's tie-break flipped)                                                                                                                                                                                                                                                                         |
| `apps/web/test/case-table/register.ts`                                                                            | `stored-value-origins` and `unticked-read` → `implemented`                                                                                                                                                                                                                                                                                                                                                                                                                |
| `apps/web/test/case-table/cases/rg08.ts`, `rg11.ts`, `untick-reload-retick.ts`, `index.ts`, `fake-runner.test.ts` | RG08 (type the prescribed value: `typed`), RG11 (✓ a Check: no origin), the L5 contract case (✓ a typed set, un-tick, read: `unticked` with values and origin; ✓ with the held numbers; read: the set equals the first, ids and `client_id` excepted); D9                                                                                                                                                                                                                 |
| `apps/web/test/case-table/cases/tick-read-untick.ts`                                                              | Its expected reads gain `origins` and `unticked` (its docblock, `:12-13`, says chunk 2 changes them)                                                                                                                                                                                                                                                                                                                                                                      |
| (lane L, a request)                                                                                               | `unticked-reload.test.tsx` already pins a held row as an input with `aria-pressed="false"` (`:222`); one assertion that it is not counted in progress joins it, lane L's file, by request (the contract owner does not edit `components/day/`)                                                                                                                                                                                                                            |
| `packages/db/src/writers/day/owed.test.ts`, `packages/shared/src/program/owed.test.ts`                            | Delete `writers/day/owed.test.ts:29` and P78 (`:133`). `:31` (`noCopy` only as `true`) stays until a writer stores `no_copy` (G1b)                                                                                                                                                                                                                                                                                                                                        |
| `docs/features/day-writers.md`, `write-path.md` (owns `live-sets.ts`), `program-contract.md`                      | The read's additions; the register                                                                                                                                                                                                                                                                                                                                                                                                                                        |

_2026-12-12, the hide clock, landed before 2b:_ 2b shows the held row to a person, so the hide-stamp
race that 2a accepted (#1047 round 1, held at P2) is cured first, in its own PR. Every entry hide in
`hide.ts` writes `HIDE_CLOCK`: one instant per transaction, read with `clock_timestamp()` after the
first hide's row lock, never `now()` (the transaction's start). A slot holds one live entry at a
time, so its hides are now stamped in the order they happened, and `slotRevivePick` cannot take a
cleared row for an un-ticked one. One transaction still makes one token (delete-and-restore.md
invariant 5, which also states the condition: a transaction hides a program slot at most once); mutations 715–718.

**What a person sees change:** after a reload, an un-ticked set's fields hold what it held. A
cleared day's rows do not (D5). The screen half exists (`use-row.ts:705`). Screenshots at 390 and
1280 px of a held set beside a logged set ride with 2b. `e2e/day-page.spec.ts:134-148` reloads after
an un-tick but never reads the field, and it is lane L's file, so L5's browser proof is L1-e's.

_2026-12-13, as built:_ four differences from the table above, each named in the PR.

- **Mutation 711 proves a different property.** An added set's hidden row cannot be listed without
  rewriting R3: the read lists a set past N only while it is logged (`setsOf`), so no one-line patch
  makes the read list it. The vector stays (`verifyUntickedRead` P78 5). The number went instead,
  after round 1, to the day form's athlete conjunct: 711 makes `heldEntriesOnDay`'s slot day-only,
  and vector 7 plants a sibling's newer hidden entry in the athlete's session (R5's plant) so the
  read would hold it. 710–713 are the proofs.
- **Two files outside the table.** `apps/web/app/p/[profileId]/day-page.reads.test.ts` counts the
  held-slots read (20 statements, still 10 rounds, widest 4), and the fixtures gain one helper,
  `untickedValues` (`fixtures/build.ts`), so the fixture's `unticked` and the world writer's ✓
  compute an un-ticked set's numbers once.
- **`noCopy` is compared, not removed.** No writer stores it until G1b, but the read hands back a
  planted mark, and `origins-and-marked-weight` plants one, so the comparison removes only
  `extras`, `movedAway` and `occurrences`.
- **RG11 starts on `heavy-a-supersets`** (the second athlete, yesterday): the seed logs today's
  Checks.

### 2c · The ✓ copies reps from the set before (L4), and the screen shows it

| File                                                                                                                                               | Change                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/day/log-row.ts`                                                                                                           | The copy source: the item's live logged rows in this session, `set < write.set`, as `RowCopyInput.rows`; `rowCopy` passed to the fill. No lock: two ✓s on one phone are sequential (Server Actions dispatch one at a time), and two phones at once at worst store `prescribed`, what set 2's screen showed |
| `apps/web/app/p/[profileId]/page.tsx`                                                                                                              | Passes `copiesReps` (D4)                                                                                                                                                                                                                                                                                   |
| `packages/db/scripts/verify/day.ts`                                                                                                                | Copy vectors: untouched copy (`copied`, its set); the equal case (target 8, set 1 logged 8: set 2 `prescribed`); a replay after set 1 is amended returns the copied row (RG20)                                                                                                                             |
| `packages/db/scripts/mutations/714`                                                                                                                | The ✓ ignores the copy: RED                                                                                                                                                                                                                                                                                |
| `apps/web/test/case-table/register.ts`, `cases/rg07.ts`, `rg20.ts`                                                                                 | `copied-fill` → `implemented`, with RG07 and RG20                                                                                                                                                                                                                                                          |
| `packages/shared/src/program/owed.test.ts`, `value-origins.ts:94,159`, `apps/web/app/design/program/fakes.ts:233-236,435`, `day-shapes.ts:483-486` | Delete P80; drop the "until 2w" lines                                                                                                                                                                                                                                                                      |
| `docs/features/day-writers.md`, `program-contract.md` (the fake, the shared helpers' docblocks)                                                    | The copy source                                                                                                                                                                                                                                                                                            |

Before 2c's shipit: `pnpm e2e:local` on 2c's head with L1-2 on `main`, plus one probe: type 10 on
set 1, ✓ set 2 untouched; set 2 shows 10 and "as set 1", before and after a reload. L1-e then
runs on `main` and closes slice 1.

## Acceptance

- **L3** (2a, 2c): every value `logRow` and `amendRow` store carries the origin the server worked
  out, read back from the columns; mutations 705 and 706 turn `db:verify` red. L3's vector table
  passes on `verifyStoredOrigins` (the far-weight rows are G1b's).
- **L4** (2c): an untouched set after a logged one stores that set's reps `copied` with its number,
  unless they equal the prescription's; a typed value stores `typed`; the screen shows it (L1-2,
  turned on by 2c).
- **L5** (2b): an un-ticked set's numbers and origins come back on the read, today and yesterday,
  and a ✓ with them unchanged stores the set as before, ids and `client_id` excepted. A cleared
  day's rows do not (spec § Delta 8). The held quantity in another unit keeps § Delta 7 decision 2.
- **Both runners green** on RG07, RG08, RG11, RG20 and the L5 contract case, with
  `stored-value-origins`, `unticked-read` and `copied-fill` implemented.

## Test plan

Per PR: the writer's or the read's integration tests on PGlite, the `db:verify` proof and its
mutations RED, the case table on both runners (`fake-runner.test.ts`, `real-runner.test.ts`), and
`pnpm e2e:local` for 2b and 2c.

## Risks / rollback

- **2a changes the live ✓**, invisibly: the same numbers, plus four columns. A bug there refuses or
  mis-fills a ✓ for every family. The existing journeys and `verifyDayPlan` cover the values; 2a's
  tests assert values and origins together. Rollback: revert; the columns are nullable and nothing
  reads them until 2b.
- **2b changes what a reload shows.** A wrong `unticked` offers numbers from a row the athlete
  removed or cleared: mutations 711–713 and D5 close it. Rollback: revert 2b.
- **2c**: revert it, and L1-2 goes inert with it (D4). A tab opened before 2c's deploy has no
  `copiesReps`: set 2 shows the target while the ✓ stores the copy, and the logged cell shows the
  stored number straight after; the reverse holds across a revert. Any writer change has this gap;
  2c's probe includes a tab left open across the deploy.

## Out of scope

`entries.amended` and the `applied: false` replay (P79, RG37: chunk 2w); weights and the never-copy
mark (G1b); the origin CHECK (f)/(g) (chunk 1, after every writer that stores a value); the screen's
copy (lane L's L1-2); the e2e over the live page (lane L's L1-e).

## Needs a decision

1. **D4 asks lane L for a gate.** L1-2 shows the copy only when the page passes `copiesReps`, and
   the 3a plan's L4 row reads "the page passes `copiesReps` | 2c". This replaces the back-to-back
   merge asked on board#78 (its D4 night-call is superseded). Recommended: a ruling for day-page and
   one dated line in the 3a plan.
2. **Spec § Delta 8** (this PR) moves the live ✓'s origins and copy from 2w to chunk 2, and keeps
   a cleared day's rows out of `unticked`. Recommended: the desk's ruling. It changes no shape,
   refusal or check order, and the chunk table's row 2 already gives the thin slice L3 and L4. The
   Clear-day rule follows L5's own wording ("when a set is unticked").

## Review-response log (adversarial panel)

Round 1, at `e3818ff8`: correctness (Fable) P0 0 · P1 2 · P2 4; architecture (Fable) P0 1 · P1 5 ·
P2 2; UX (Opus, all sub-lenses) P0 0 · P1 3 · P2 3. No Codex read (a plan that writes no production
data). Each finding was checked against the code before its verdict.

| #              | Finding                                                                                                                  | Verdict                      | What changed                                                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A-P0           | The two un-ticked fixtures cannot join the main map in 2b: G1 worlds; `occurrences` is 2w's (`build.ts:283-288,658-660`) | holds                        | They stay pending; 2b's proof compares them with the unproduced keys removed (2b's table)                                                                                                      |
| A-P1-2, C-P1-1 | RG08 and RG11 cannot see an origin on the real runner in 2a (`case.ts:25-62`)                                            | holds                        | D3: 2a flips nothing; 2b flips both capabilities; `StoredSet` gains the columns in 2a                                                                                                          |
| A-P1-3         | A gate exists that removes D4's merge window (3a plan's gate table)                                                      | holds                        | D4 rewritten: `copiesReps`; L1-2 merges first, inert; 2c turns it on                                                                                                                           |
| A-P1-4         | The plan contradicts § Delta 7 decision 3 and row 2w                                                                     | holds                        | Spec § Delta 8 in this PR; the 2w lines retagged in 2a and dropped in 2c                                                                                                                       |
| A-P1-5         | The shared held-row helper had no file, PR or shape                                                                      | holds                        | D5: `queries/day/held-row.ts` in 2a; mutation 713                                                                                                                                              |
| A-P1-6         | `rg08-*.ts` fails the case-file check (`fake-runner.test.ts:48-62`)                                                      | holds                        | D9                                                                                                                                                                                             |
| C-P1-2, U-P1-1 | A cleared day would reappear filled in after a reload; the fake has no Clear day                                         | holds                        | D5 and § Delta 8 decision 2: `hide_reason IS NULL`; vectors and mutations 708, 712                                                                                                             |
| U-P1-2         | Reverting 2c alone leaves L1-2 live and wrong                                                                            | holds                        | Moot under the new D4: reverting 2c turns L1-2 off                                                                                                                                             |
| U-P1-3         | D4's mitigation was timing, not structure; the pair first met in production                                              | holds                        | New D4; 2c's `e2e:local` probe with L1-2 on `main`; the clock time and the refresh argument removed                                                                                            |
| C-P2-1         | The held read in step 10 is before the lock                                                                              | accepted (one-line plan fix) | D5: worked out again inside `revive()`, after the lock (no mutation: it could not go red on PGlite)                                                                                            |
| C-P2-2         | 707/708 could not go red: no main fixture holds origins; the world writer plants no `unticked`                           | accepted                     | 2b's planter and read vectors; mutations renumbered 710–713                                                                                                                                    |
| C-P2-2b        | Deleting `:31` leaves nothing that can fail                                                                              | accepted                     | `:31` stays until G1b                                                                                                                                                                          |
| C-P2-3         | 706 under-specified; no "unchanged keeps" vector; L3's literal drop patch missing                                        | accepted                     | 705 drops, 706 misclassifies; the "sent unchanged" vectors                                                                                                                                     |
| C-also         | D7 named the wrong reader; assembly race; pre-G1 held rows; client-sent origin test                                      | accepted                     | D7, D8, D5's last bullet, 2a's action-level test                                                                                                                                               |
| A-P2-7         | Guides missing (`program-contract.md`, `strength-logging.md`)                                                            | accepted                     | Added to the tables                                                                                                                                                                            |
| A-P2-8         | D6's optional `origins` is not "by construction"; absent erases on update                                                | accepted                     | Required `ValueOrigins \| null`                                                                                                                                                                |
| A-also         | ADR 0010 line; `.expect`/README rows and re-cuts; public wording                                                         | accepted                     | Alignment line; 2a's mutation row; D4 no longer names a time                                                                                                                                   |
| U-P2-1         | A held set looks typed; nothing pins that it is not logged                                                               | accepted                     | 2b's component test and screenshots                                                                                                                                                            |
| U-P2-2         | Other hides would reappear                                                                                               | rejected                     | A blank amend is refused and a swap is bodyweight's (`amend-row.ts:94-103`); a NULL reason on a program row is an un-tick or an operator correction, which should come back as an un-tick does |
| U-P2-3         | The cited e2e proves nothing about L5                                                                                    | accepted                     | 2b says so; L5's browser proof is lane L's L1-e                                                                                                                                                |

Fix-only re-checks of `e3818ff8..c7bc922d`, effort medium: correctness (Fable) P0 0 · P1 0 · P2 3;
architecture (Fable) P0 0 · P1 0 · P2 2; UX P0 0 · P1 0 · P2 1. Every round-1 P0 and P1 closed.
The new P2s were each one plan line, taken here:

| #      | Finding                                                                                  | What changed                                                        |
| ------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| C-N1   | The helper (newest NULL-reason entry) and the revive (newest of any reason) can disagree | D5: the slot's newest hidden entry, held only if its reason is NULL |
| C-N2   | Mutation 709 (a pre-lock read) cannot go red on PGlite                                   | Dropped; a statement-order test instead                             |
| C-N3   | 708's vector under-specified; `hide.ts:364` unmentioned                                  | 708's red vector named; `hide.ts:364` checked in 2a                 |
| C-also | The revive's three changes unnamed                                                       | Named in 2a's `log-row.ts` row                                      |
| A-P2   | Guides still missing for `live-sets.ts` (`write-path.md`) and 2c's shared files          | Added                                                               |
| A-new  | 2b's component test sat in lane L's directory                                            | A request to lane L: one assertion in `unticked-reload.test.tsx`    |
| A-nit  | Spec `:147` "2w's writer will call"                                                      | "chunk 2's writer"                                                  |
| U-new  | A tab open across 2c's deploy                                                            | One Risks line; 2c's probe covers it                                |
