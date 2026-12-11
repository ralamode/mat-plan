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
  and the ✓ copies reps from the set before (2c), landed as a pair with lane L's L1-2.
- **Before it:** migration (a) applied (`0033`, seen in `migrate.yml`'s log; spec Gate B item 1).
- **After it:** every other shape's Gate B, which waits for "the thin slice is green" (spec § Gate
  B), and chunk 2w's writers. Slice 1 closes with lane L's L1-e e2e over the live page (3a plan).
- _Roadmap alignment (2026-12-11): advances `BETA1-G1` (chunk 2, slice 1); gates every later
  shape's Gate B. Checked against the private roadmap; nothing to add here. `docs/roadmap.md`
  moves nothing: `BETA1-G1` stays in flight._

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

**D1. Three PRs, in this order: 2a (write), 2b (read), 2c (copy).** 2a and 2b change nothing a
person sees except what L5 already promises (2b), so they can merge as soon as they are green. 2c
changes what an untouched ✓ stores, so it lands with the screen that shows it (D4). The spec's row
says "2–3 PRs"; three keeps each under the line target and gives each one register flip.

**D2. One rule, imported: the writer calls the shared helpers and never re-states them** (owed
line P80, "never a copy of the rule"). Step 10 of `logRow` becomes `fillRowWithOrigins(item,
write.values, target, held, copy)`, with `held` and `copy` read from the database (below), and
`amendRow` uses `rowOrigins(trackingType, values, sent, held)` over the row as logged. The helpers'
inputs are plain values (`HeldRow`, `RowCopyInput`), so the writer builds them from rows and the
fake builds them from its world; the derivation is one function for both.

**D3. Two new capabilities split what the thin slice does not finish.** The register's header
allows a change only when a Delta adds or retires an id, or a writer PR flips a capability with its
cases. The owed line for RG37 already says its own capability "joins its `requires` no later than
the PR that flips `stored-value-origins`". So 2a adds, in one hunk, with a sentence in the header:

- `amended-replay` (chunk 2w, P79: `entries.amended` and the `applied: false` replay) to RG37;
- `copied-fill` (2c) to RG07 and RG20, whose steps need a copied set.

2a then flips `stored-value-origins` with RG08 and RG11, its only cases left; 2b flips
`unticked-read`, whose only case, RG07, still waits on `copied-fill`, so 2b also adds one contract
case (L5's, below); 2c flips `copied-fill` with RG07 and RG20.

**D4. The copy (2c) and lane L's L1-2 merge back to back, 2c first, in one quiet window.** The
live components are not behind a pending gate (no `pending` reference in `page.tsx` or
`day-screen.tsx`). Either PR alone is wrong on the live page for a moment: 2c alone stores set 1's
reps while the field's placeholder shows the prescription's; L1-2 alone shows "as set 1" and stores
the prescription's (the 3a plan's own reason for its order, `beta1-g1-3a-day-page.md` § L1-2). Both
are reps, never a load (G1a copies no quantity, L4), and the stored row is re-read by `refresh()`
right after the ✓, so the wrong number is on screen, not hidden. Still, nobody should log through
the gap. So: both reach their shipit; the desk merges 2c, then L1-2 within minutes, outside logging
hours (logging happens after 18:30 ET); if L1-2 cannot merge after 2c has, 2c is reverted the same
day. **This changes the 3a plan's "L1-2 merges only after 2w's writer PR wires `copied`"** to "L1-2
merges right after 2c" (2c is that writer PR, moved from 2w to chunk 2). Lane L's plan is not this
lane's file: the desk records it (Needs a decision, item 1).

_Rejected:_ one PR carrying both the writer and the screen (crosses lane L's files and its UX
reviews); a runtime flag (no flag system exists, and the spec adds none); stacking L1-2 on 2c (a
stack only on a shipped parent; memory rule).

**D5. The held row and the copy source are read inside the ✓'s transaction, with no new lock.**

- **`held`**: the hidden entry this ✓ would revive, for the same session, item and set, read in
  step 10 with its set's values and origins (one select joining `entry_sets` and
  `entry_set_quantities`). **Which hidden entry is the revive's own choice** (`classifyRowHolder`),
  never a second rule: `hide_reason` cannot tell an un-tick from a blank amend, a swap or a
  correction (all NULL; only `clear_day` is named, `packages/shared/src/hide.ts:120-128`), so the
  held row is "the entry this ✓ revives", whatever hid it. 2a reads its values there rather than
  adding a second lookup, if the order allows (the build confirms which; either way one select).
- **`copy`** (2c): the item's live logged rows in this session, `set < write.set`, as
  `RowCopyInput.rows`; `rowCopy` picks the nearest.
- **No lock on either.** Two ✓s at once on sets 1 and 2 of one item: set 2 may not see set 1 and
  stores `prescribed`, which is what the screen showed when set 1 was not yet logged on it. The
  ✓ never reads its own slot's rows, so the slot arbiter is unchanged. Named in 2c's guide line as
  a known, harmless order effect, not a race to close.

**D6. Origins are written by the two set helpers, from one argument.** `insertEntrySetRows` and
`updateEntrySetRows` (`session-rows.ts`) gain an `origins?: ValueOrigins` on the set they take and
write `reps_origin`, `reps_origin_set`, `value_origin`, `origin_set` from it; absent writes NULL.
They are the only two writers of set rows (`git grep insertEntrySetRows`), so "every value a G1
writer stores carries an origin" (L3) holds by construction for the day path. `no_copy` is G1b's
(L9) and stays NULL. The weigh-in and the single-value check-ins write no set row and are not in
L3's reach.

**D7. The read maps NULL to absent at every level, and `noCopy` only as `true`.** `loggedRows`
selects the origin columns and builds `valueOriginsSchema`'s object: a NULL origin is no key, a
row with no origin at all has no `origins`, and `no_copy` is `noCopy: true` or nothing (owed line
`writers/day/owed.test.ts:31`). A pre-G1 row reads as absent, which `originOf` reads as `unknown`
(L3's "Pre-G1 row" vector).

**D8. `unticked` is listed by the fake's rule** (owed line P78, `owed.test.ts:133`): only on a row
whose `logged` is null, only on a writable day (today and yesterday, the read's existing rule), and
only for a prescribed set with a hidden entry the ✓ would revive (D5's choice, shared by the read
and the writer through one query helper, so the field holds what the ✓ then keeps); a removed
prescription's or an added set's hidden row is on no list. A day cleared with "Clear day" keeps its
own Restore and is listed as the fake lists it (the build reads `fakes.ts:294-304` and matches it;
a difference is a question, not a choice).

## The PRs

### 2a · The ✓ and Change store the origin the server worked out (L3)

| File                                                                     | Change                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/session-rows.ts`                                | D6: `origins` on the set; the four columns written, NULL when absent                                                                                                                                                                         |
| `packages/db/src/writers/day/log-row.ts`                                 | Step 10: `fillRowWithOrigins` with `held` (D5), no `copy` yet; the revive path passes the fill's origins; a Check item stores none (RG11)                                                                                                    |
| `packages/db/src/writers/day/amend-row.ts`                               | `rowOrigins` over the row as logged (a copy, then amended, is `typed`; a number sent unchanged keeps its origin)                                                                                                                             |
| `packages/db/src/schema.ts`, `packages/shared/src/program/day-shapes.ts` | The four docblocks above: `:598-599` true now; the `amended` and `applied: false` lines dated "chunk 2w (P79)"                                                                                                                               |
| `packages/db/scripts/verify/day.ts`                                      | `verifyStoredOrigins`: through `logRow`, `untickRow`, `logRow` (revive) and `amendRow` on PGlite, reads the columns back for L3's vectors that need no copy: typed equal to the target, untouched target, unchanged revive, amended, a Check |
| `packages/db/scripts/mutations/705-*.patch`                              | The ✓ stores `typed` for every value: `verifyStoredOrigins` goes RED (L3's mutation)                                                                                                                                                         |
| `packages/db/scripts/mutations/706-*.patch`                              | Change keeps the stored origin instead of recomputing: RED                                                                                                                                                                                   |
| `apps/web/test/case-table/register.ts`                                   | D3: `amended-replay`, `copied-fill`; `stored-value-origins` → `implemented`                                                                                                                                                                  |
| `apps/web/test/case-table/cases/rg08-*.ts`, `rg11-*.ts`, `index.ts`      | RG08 (type the prescribed value: `typed`), RG11 (✓ a Check: no origin), on both runners                                                                                                                                                      |
| `packages/db/src/writers/day/owed.test.ts`                               | Delete `:27` ("the row writer stores an origin it recomputed")                                                                                                                                                                               |
| `docs/features/day-writers.md`                                           | The fill's step 10, the origins argument, the held read                                                                                                                                                                                      |

The live writer's tests (`log-row` and `amend-row` integration tests on PGlite) gain one case per
vector above, asserting the stored columns with `toEqual`, not the answer alone (the answer carries
no origins: `rowResultSchema`).

### 2b · The day's read hands back origins and an un-ticked set (L5 across a reload)

| File                                                                                   | Change                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/queries/day/day-plan.ts`                                              | D7 on `loggedRows`; D8: a second select for the hidden entries on a writable day, keyed like the live rows                                                                                                                            |
| `packages/shared/src/program/fixtures/pending.ts` and the main fixture maps            | `unticked-set` and `unticked-yesterday` move to the main map under their names (spec Gate B: "each pending fixture moves … in the PR that passes its Gate B"); `origins-and-marked-weight` stays pending (its marked weight is G1b's) |
| `apps/web/app/design/program/pending-render.test.tsx`, `G1_READ_PATHS`                 | The two paths leave the G1 list only as their fixtures move; the test's control for each stays                                                                                                                                        |
| `packages/db/scripts/verify/day-plan.ts`                                               | Compares the moved fixtures (the existing loop does once they are in the main map)                                                                                                                                                    |
| `packages/db/scripts/mutations/707-*.patch`                                            | The read drops `origins`: `verifyDayPlan` RED                                                                                                                                                                                         |
| `packages/db/scripts/mutations/708-*.patch`                                            | The read lists an added set's hidden row as `unticked`: RED                                                                                                                                                                           |
| `apps/web/test/case-table/register.ts`                                                 | `unticked-read` → `implemented` (RG07 still waits on `copied-fill`)                                                                                                                                                                   |
| `apps/web/test/case-table/cases/untick-reload-retick.ts`                               | A contract case, both runners: ✓ a typed set, un-tick, read (the row lists `unticked` with its values and origin), ✓ with the held numbers, read: the stored set equals the first, ids and `client_id` excepted (L5)                  |
| `packages/db/src/writers/day/owed.test.ts`, `packages/shared/src/program/owed.test.ts` | Delete `:29`, `:31` and P78's `:133`                                                                                                                                                                                                  |
| `docs/features/day-writers.md`                                                         | The read's two additions                                                                                                                                                                                                              |

**What a person sees change:** after a reload, an un-ticked set's fields hold what it held,
instead of opening empty (L5). The screen half exists (`use-row.ts:705`); 2b only feeds it. One UX
reviewer, all sub-lenses, reads this before 2b is built (AGENTS.md → UI PR rules), at 360 px.

### 2c · The ✓ copies reps from the set before (L4), paired with L1-2

| File                                                                   | Change                                                                                                                                                                                                           |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/day/log-row.ts`                               | D5's copy read; `rowCopy` passed to the fill                                                                                                                                                                     |
| `packages/db/scripts/verify/day.ts`                                    | `verifyStoredOrigins` gains the copy vectors: untouched copy `copied` with its set; the equal case (target 8, set 1 logged 8: set 2 `prescribed`); a replay after set 1 is amended returns the copied row (RG20) |
| `packages/db/scripts/mutations/709-*.patch`                            | The ✓ ignores the copy: RED                                                                                                                                                                                      |
| `apps/web/test/case-table/register.ts`, `cases/rg07-*.ts`, `rg20-*.ts` | `copied-fill` → `implemented`, with RG07 and RG20 on both runners                                                                                                                                                |
| `packages/shared/src/program/owed.test.ts`                             | Delete P80's `:127` (both halves are then live: 2a's `rowOrigins` and `fillRowWithOrigins`, 2c's `rowCopy`)                                                                                                      |
| `apps/web/app/design/program/fakes.ts`                                 | Delete the "⚠️ The live writer fills from the prescription only until 2w" line (`:435`) and `day-shapes.ts:483-486`'s twin                                                                                       |
| `docs/features/day-writers.md`                                         | The copy source and D5's order effect                                                                                                                                                                            |

2c merges under D4. Lane L's L1-e (slice 1's e2e over the live page: L4 and L5 across a reload)
runs after both, and closes the slice (milestone: "the lane's e2e over the live screen is green on
`main`").

## Acceptance

- **L3** (2a, 2c): every value `logRow` and `amendRow` store carries the origin the server worked
  out, read back from the columns; mutation 705 turns `db:verify` red. L3's vector table passes on
  `verifyStoredOrigins` (the far-weight rows are G1b's).
- **L4** (2c): an untouched set after a logged one stores that set's reps `copied` with its number,
  unless they equal the prescription's; a typed value stores `typed`. The screen's half is L1-2.
- **L5** (2b): an un-ticked set's numbers and origins come back on the read, today and yesterday,
  and a ✓ with them unchanged stores the set as before, ids and `client_id` excepted. The held
  quantity in another unit keeps § Delta 7 decision 2 (unchanged: the writer already refuses it).
- **Both runners green** on RG07, RG08, RG11, RG20 and the L5 contract case, with
  `stored-value-origins`, `unticked-read` and `copied-fill` implemented.

## Test plan

Per PR: the writer's or the read's integration tests on PGlite, the `db:verify` proof and its
mutations RED, the case table on both runners (`fake-runner.test.ts`, `real-runner.test.ts`), and
`pnpm e2e:local` for 2b and 2c (the day page's existing journeys tick, un-tick and re-tick).

## Risks / rollback

- **The live ✓ changes in 2a**, invisibly: same numbers, plus origin columns. A bug there refuses
  or mis-fills a ✓ for every family. Mitigation: the existing journeys and `verifyDayPlan` cover the
  values; 2a's tests assert values and origins together. Rollback: revert; the columns are nullable
  and nothing reads them until 2b.
- **2b changes what a reload shows.** A wrong `unticked` (an added set's row) would offer numbers
  from a row the athlete removed. Mutation 708 and D8 close it.
- **2c's pairing (D4)** is an ordering promise, kept by the desk. Rollback: revert 2c.

## Out of scope

`entries.amended` and the `applied: false` replay (P79, RG37: chunk 2w), weights and the never-copy
mark (G1b), the origin CHECK (f)/(g) (after every writer that stores a value, chunk 1), the screen
copy for origins (lane L's L1-2), the e2e over the live page (lane L's L1-e).

## Needs a decision

1. **D4, the pairing, edits the 3a plan's merge order for L1-2.** Recommended: the desk records
   "L1-2 merges right after 2c, outside logging hours; 2c reverts if L1-2 cannot follow" as a ruling
   for both lanes, and day-page dates one line in the 3a plan.
2. **D3, two capabilities added to the register.** Recommended: accepted as a contract-owner edit
   under the owed line's own wording for RG37, with one header sentence naming the third way the
   file changes.

## Review-response log (adversarial panel)

_Round 1: correctness (Fable), architecture (Fable), UX (one reviewer, 2b's visible change and
D4's gap). Pending._
