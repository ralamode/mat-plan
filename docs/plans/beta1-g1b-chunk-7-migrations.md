# Beta 1 G1b, chunk 7 — the G1b migrations, one at a time

> Backlog: [plan.md](../plan.md) row [`BETA1-G1`](../plan.md#beta1-g1). Spec:
> [beta-1-g1-first-invited-family](../specs/beta-1-g1-first-invited-family.md) § Chunks (chunk 7's
> five letters), K1–K3, K8, K10, C1–C3, L1, L2, L8, L17, assumption A1, and § What blocks the freeze
> (the `basis` row). Branch for this plan: `docs/beta1-g1b-chunk-7-plan`. Each letter is then its own
> PR, on its own branch `db/beta1-g1b-7<letter>-<slug>`. Builder: lane A, the migration queue, under
> the contract owner ([beta-1.md → Every builder](../milestones/beta-1.md#every-builder-its-files-and-its-guides)).
> Mutations: `1015`–`1029`, assigned for these five letters (chunk 1's `772`–`777` and `783`–`788`
> stay its own); the five letters use 14 of the 15. (a) appends the block to the `migrations` entry in
> `packages/shared/src/program/fixtures/lanes.ts`, marked `// 1015–1029: board, 2026-12-23`. (a) appends two
> library-fixture movements and two logged rows to the `every-type-once` day, in the contract's own
> ordinals. No test athletes.

## Where this sits

- **Pillar:** the write path's schema, as for chunk 1: `packages/db/src/schema.ts`,
  `packages/db/migrations/`, `packages/db/scripts/verify/schema.ts`, the seed.
- **Milestone:** [Beta 1](../milestones/beta-1.md), gate 1, second half (G1b). This plan fills the
  Gantt's "Chunk 7 - G1b migrations" bar, and sizes the "G1b shapes and fixtures" bar the milestone
  asks it to (§ The shapes bar, below).
- **This plan:** every G1b migration, one letter per PR, in the queue's order, each with what it
  waits for, its SQL, locks, proofs and rollback, so building it is mechanical.
- **Before it:** the last G1a letter of [chunk 1](./beta1-g1-chunk-1-migrations.md) seen applied. The
  queue never holds two unapplied migrations, so chunk 7 cannot start earlier.
- **After it:** chunk 8 (the catalog's load-class map and the retype) and chunk 9 (the weight screens
  and their writers). Chunk 8 needs (a) and (c); chunk 9 needs all five.
- _Roadmap alignment (2026-12-23): advances `BETA1-G1` chunks 7 and 8, delivers `V1-32`'s schema
  half and the structured added load `GAP-3` PR 4b deferred, and lays the slots `V1-8a` and
  `TIMER-1` later log into; gates chunk 9; keeps `ID-1`'s six items open (no new household-keyed
  athlete data; the weigh-in mode is a household display setting, never part of a row key or gated
  by athlete kind or age); respects `CAT-3`/`CAT-5`'s set-once type outside the dated retype, and
  `CAT-4`'s later field corrections. Checked against the private roadmap: a later catalog correction
  to a movement's load basis must not change logged history or exports, so the per-row basis stamp
  beside `kind` is part of migration (b) (D1)._

## Goal

Give G1b's weight work the columns, slots and constraints it writes, before any writer or screen
uses them, and without changing what a G1a reader sees. Every letter is expand-only. Nothing in
this chunk writes a value into a new column; chunk 9's writers do.

## Decisions

**D1 — `basis` is stamped on each quantity row, beside `kind`** _(maintainer, 2026-12-23)_. The spec
left this open until (b) (§ What blocks the freeze, :862; :1327). A nullable `basis` text column
(`total`, `each_hand`, `each_side`) goes on `entry_set_quantities` and `prescription_quantities` in
(b), in the same `ALTER` as `kind`.

- **What it records:** the basis the person was shown when they confirmed the number, for a logged
  weight and for a prescribed one. It is not the movement's basis at the moment the write arrives:
  the two differ when the library is corrected while a page is open. The screens show the basis in
  the column header and beside the value (chunk 9's plan); nobody chooses it row by row.
- **NULL means "not stated"**: every row written before chunk 9's writers, and any non-mass
  quantity. A reader never guesses a basis for a NULL row from today's movement.
- **This chunk adds the column only. Who sets it, and how the shown basis reaches the server, is a
  writer rule in G1b's Delta to the spec** (the contract owner's), checked against ADR 0010 §5, "the
  write carries what it showed" (`docs/decisions/0010-api-transports.md:147-153`). The Delta keeps
  these conditions _(correctness CO-6, Codex, and the reads of the decision)_:
  - a fill, a copy and a target never cross a basis change: a number stored under one basis is never
    offered or stored under another, and L9 never compares two weights that state different bases;
  - an amend, and a prescription saved in place, keep an unchanged weight's stamp, NULL included;
  - the Delta also states the NULL cases _(CO-11)_. ⚠️ _Changed 2026-12-24, see § Amendment
    2026-12-24. This read: "proposed: NULL matches no stated basis, so L9 does not compare them; and a
    weight on an item whose `load_basis` is NULL is stamped NULL"._ Spec § Delta 11 settles it. A
    number that states no basis never fills an each-hand or each-side column, and does fill a `total`
    one, still stating none (decision 3). When either side of a comparison states no basis, either of
    L9's two predicates fires the note (decision 6);
  - an `added` weight states a basis only where its kind has one (a worn pair is one `total`, spec
    :1817); `held` or no label states none _(CO-7)_;
  - chunk 9 proves it with a regression case: a basis correction, then an empty ✓ whose source was
    logged before it.
- **The export carries `basis`, and `kind`, from the first PR that stores one**, with the
  inventory's §6 and the notice's export lines updated in the same PR _(privacy PR-2)_. The CSV
  already names a worn weight's slot (`packages/shared/src/csv/load.ts:72-75` writes `+8 (vest)`).
- **Why stamp:** chunk 8's reviewed map will hold errors, and `CAT-4` corrects catalog fields later.
  If the basis lived only on the movement, correcting a dumbbell row from `total` to `each_hand`
  would silently halve or double every weight already logged against it, in the day page, in progress
  and in the export. The column costs nothing in (b)'s `ALTER`, which already scans both tables for
  `kind`. Added later it has no reliable backfill: the basis each old row was logged under is not
  recorded anywhere.
- **Alternative rejected:** basis on the movement only, with "a basis change is a new movement" (as
  C3 has it for a type). It holds only if every correction goes through the dated exception, and
  `CAT-4`'s corrections are exactly the edits that would not.

**D2 — (a) stores the two new types; a named offered list keeps them out of every way in until chunk 9.**
`TRACKING_TYPES` is enumerated by the "+ New item" type select
(`apps/web/components/program-builder/item-picker/item-picker.tsx:410`) and validated by
`newItemSchema` through `trackingTypeSchema` (`packages/shared/src/program/program-shapes.ts:609`),
which the public `newItem` action parses (`apps/web/app/programs/actions.ts:159`) before
`findOrCreateTypedMovement` stores the type (`packages/db/src/writers/program/new-item.ts:77`).
Widening it in (a) would offer `weight_distance` and `weight_time` at once, before any screen can log
them. So (a) adds `OFFERED_TRACKING_TYPES` (the seven of today) beside `TRACKING_TYPES` in
`packages/shared/src/movements.ts`. Chunk 9's K10 PR deletes it.

- **What follows which list** _(db-safety DB-1, correctness CO-1, CO-3)_. Only what a person can
  **create** follows `OFFERED_TRACKING_TYPES`: the select and `newItemSchema` (`:609`). Everything
  **stored or read** follows `TRACKING_TYPES`: the CHECK, the read shapes, and
  `workoutDraftItemSchema.trackingType` (`program-shapes.ts:85`), which stays wide because after
  chunk 8's retype a saved workout holds `weight_distance` items, and narrowing it would refuse that
  save.
- **The tests keep two coverages apart, and neither is thinned.** _Nine supported:_ every test that
  covers "every type" keeps `TRACKING_TYPES`, and (a) gives `CATALOG_FIXTURE` and the
  `every-type-once` day one item of each new type, so the read path is tested before any real item
  has one. Fixture databases' pickers then list the two items
  (`apps/web/lib/dal/catalog-library.ts:21`); they log as a distance and a timed hold (§ (a)).
  Production never reads that library. _Seven offered:_ a new contract test pins
  `OFFERED_TRACKING_TYPES`' members, and the picker's test pins the select to them.
- **Proof on the server, not only the screen:** a `db:verify` proof that the `newItem` writer, which
  parses `newItemSchema` itself (`packages/db/src/writers/program/new-item.ts:77`), refuses each new
  type and writes no movement row, and a mutation that puts `newItemSchema` back on
  `trackingTypeSchema` (that proof goes red, which `db:mutations` can see) _(CO-9, N1)_.
- **When the offered list goes.** K10's PR deletes it and moves the select and `newItemSchema` back
  to `TRACKING_TYPES`. No other test or fixture has to change back _(CO-10)_.
- _Alternative rejected:_ keep `TRACKING_TYPES` at seven and widen only the CHECK. The CHECK's parity
  proof (`verify/schema.ts:206`) pins it to the const both ways, and a second "stored" list beside it
  is the drift that proof exists to prevent.

**D3 — `kind` and `basis` may be non-NULL only on a mass quantity.** `dimension` is a column of both
quantity tables (`schema.ts:792`, `:1748`), so each table gets, per column, a member CHECK and a
dimension CHECK (`kind IS NULL OR dimension = 'mass'`). Two CHECKs, not one combined predicate, so
`assertCheckCoversConst` reads the member list alone.

**D4 — The weigh-in mode is a household column:** `households.weigh_ins_mode text NOT NULL DEFAULT
'simple'` with a member CHECK from `WEIGH_INS_MODES` (K8). A constant default on PG 11+ is
metadata-only, so no rewrite. It is a display setting (Simple shows one weigh-in a day, Detailed the
four contexts), never an access rule, and never a permission input with athlete kind or age (`ID-1`
item 5); L17 reads `profiles.kind` only to choose wording. It is the household-default half of
`ID-1` item 4 (`docs/plan.md:387`: a per-athlete setting sits on the athlete with a household
default): a later per-athlete override on `profiles` is additive, because (d) puts no key or index on
the column _(privacy PR-5)_. It is personal (§ Privacy).

**D5 — The weigh-in context CHECK is scoped to bodyweight rows.** `entries.context` is a general
qualifier (`schema.ts:570`: "warmup/working/amrap"), so the CHECK is `metric_key IS DISTINCT FROM
'bodyweight' OR context IS NULL OR context IN ('morning','pre-practice','post-practice','bedtime')`,
literals in SQL (a const renders as `$1` in DDL; `schema.ts:653`). The unique index on
`coalesce(context, 'morning')` (`schema.ts:657`) is unchanged: a new context is a new slot of it.
Because the predicate also quotes `'bodyweight'`, `assertCheckCoversConst` (which reads every quoted
token as a member, `packages/db/scripts/verify/harness.ts:303-308`) cannot pin it; § (d) names the
proof that can _(DB-2, CO-4)_.

**D6 — Each constant lands in the letter whose CHECK pins it**, never earlier, so the parity proof
and the const always change together: `TRACKING_TYPES` and `OFFERED_TRACKING_TYPES` in (a);
`QUANTITY_SLOT_CODES`' `load` and `added`, `WEIGHT_KINDS` and `LOAD_BASES` in (b); `LOAD_CLASSES` in
(c); `BODYWEIGHT_CONTEXTS`' three and `WEIGH_INS_MODES` in (d). K8's thresholds (`FAR_WEIGHT` and the
rest) pin no column, so they belong to the shapes bar.

> **Amended 2026-12-23 (#1192, chunk 9's R19 (a)): one exception.** The check on a prescribed weight
> ships before these migrations and its rule needs the words, so the array and type of `LOAD_BASES`,
> and `FAR_WEIGHT`, are on `main` first. No column holds a basis until (b), which adds the zod enum,
> the CHECKs and their parity proof against that array, and never a second one.

**D7 — K2's "at most two mass values per set" is chunk 9's writer proof, not a schema letter.** The
unique index is per slot (`schema.ts:825`), so the cap is the app's (K2 says so); its `db:verify`
assertion needs the writer that could break it.

**D8 — Remove and its Undo are two columns on `entry_set_quantities`, in (b)** _(added 2026-12-24,
from spec § Delta 11, decisions 7, 8 and 10)_. ⋯ More weight lets a person take an added weight off a
day's sets and put it back. The removed rows are the snapshot: each is soft-deleted with its number,
kind, basis, origin and mark still on it, so no snapshot table is needed. Two facts are missing from
such a row, and each gets a nullable column with no default:

- **`removed_by_client_id uuid`**: the `clientId` of the Remove that hid the row. A retried Remove finds
  it and writes nothing. Undo keeps it on the restored rows, so a Remove retried after its Undo is
  still recognised, if the lookup reads the rows named next; only a later Remove replaces it.
  - 🔴 **The lookup must read hidden sets too** _(DB-20)_. The ✓ that brings back an un-ticked or cleared row hides
    its old set and inserts a new one (`log-row.ts:522-525`, `:604-607`), and the new quantity rows
    carry neither of these columns (`session-rows.ts:122-133`). The stamped rows stay under the hidden
    set, their own `deleted_at` still telling "removed" from "restored". So chunk 9's lookup for a
    Remove's id, and its withdrawal of `undo_open`, read **every quantity row under the item's entries
    that day, whatever the set's or the entry's `deleted_at`**. They are the exception to the table's
    rule that a reader joins through a live set (`schema.ts:779-781`). Otherwise a late copy of Remove
    takes a restored weight off again, and an Undo stays open after the ✓ that should withdraw it.
  - **It is not the row's own identity**, which stays `client_id`, so AGENTS.md's "`client_id` is UNIQUE"
    does not apply (`workout_moves.cleared_by_client_id` is the precedent, `schema.ts:2019`). One Remove
    stamps one row per set, so a unique index would refuse any Remove of two sets.
  - **It has a partial index**, `WHERE removed_by_client_id IS NOT NULL`, as the Delta asks: empty until
    chunk 9, and small after it.
  - **It authorizes nothing.** A device mints the id, so chunk 9's writers look for it among the rows of
    the item they have already resolved in the household's scope, never by the id alone.
- **`undo_open boolean`, TRUE or NULL**, with `CHECK (undo_open)`, exactly as `no_copy` has: TRUE while
  Undo is still offered, set back to NULL by Undo and by the next write that stores something on the item.
- **An open Undo sits only on a removed row** _(DB-21; the contract owner's yes, 2026-12-24)_:
  `CHECK (undo_open IS NULL OR (removed_by_client_id IS NOT NULL AND deleted_at IS NOT NULL))`. It
  refuses no state that § Delta 11's decisions 7 and 8 allow, and in (b) it joins a scan already paid
  for. So Undo clears `deleted_at` and `undo_open` in one UPDATE. It doesn't replace `CHECK (undo_open)`,
  since a FALSE on a removed row passes it. Whether Undo was withdrawn when it should be stays with
  chunk 9's writers, each with a `db:verify` proof.
- **The slot index also guards Undo** _(DB-22)_: `uq_entry_set_quantities_set_slot` (`schema.ts:825`) refuses a
  restore into a slot a live weight already holds. That can happen only if a writer stored without
  withdrawing Undo. Chunk 9's Undo maps that index to `item_changed`, never a throw.
- **What chunk 9 proves for these columns:** Remove, Undo, un-tick, ✓, then the first Remove again, which
  writes nothing; Remove on a live and an un-ticked set, ✓ the un-ticked one, then Undo, which answers
  `item_changed`; the occupied slot above; and a removed weight under a live set absent from the export
  and the day read, with a mutation that drops each filter _(PR-25)_.
- **Not on `prescription_quantities`:** only a weight added on the day can be removed; a built-in or
  prescribed column is refused.

## The shapes bar (sized here, built by the contract owner)

The milestone (:1124–1128) asks this plan to size the step that hands lanes L and P their G1b
fixtures. **About two PRs, the contract owner's, before chunk 9's first screen,** each waiting for
the letter whose constants it uses _(Codex P2)_:

1. **After (b) is seen applied:** `builtInWeightSlot` in `TRACKING_TYPE_FIELDS` (K2: `primary` for
   `weight_reps`, `weight_distance`, `distance`, `reps`; `load` for `weight_time`, `time_sets`,
   `duration`, `count`; none for `check`), `DayItem`'s weight-column fields (`kind`, `basis`), and
   K8's thresholds (`FAR_WEIGHT` landed early, D6's amendment).
2. **After (d) is seen applied** (so (c)'s `LOAD_CLASSES` and (d)'s contexts and `WEIGH_INS_MODES`
   exist): K10's new-item shape and its frozen map (:1199–1210), the weigh-in context and mode
   fixtures, and the fixtures lanes L and P build on.

Neither is a migration, so neither is in the queue, and no letter waits for them.

## The queue

**Order:** (a), (b), (c), (d), (e), after chunk 1's last letter. Each rule of chunk 1's
[§ The queue](./beta1-g1-chunk-1-migrations.md#the-queue) applies unchanged and is not restated:
one unapplied migration on `main`; "seen applied" is `migrate.yml` **and** `migrate-preview.yml`
green on a SHA containing the commit, plus M10's catalog read; a failed apply is an incident; the
board and the maintainer's double-check clear every merge; draft first, through `ship-pr`, with a
changelog fragment and the Gantt bar marked `active`; Fable lenses on the schema; `SET lock_timeout`
and `SET statement_timeout = '60s'`, each followed by a breakpoint; Squawk's output in the PR;
`-- squawk-ignore` directly above its statement with the reason above that; each mutation's
`.expect` names the property it breaks, never a definition string.

**Deploy windows and the promotion gate.** (b), (c) and (d) add a column to an existing table, so the
build from the merge fails that table's inserts with `42703` until `migrate.yml` has applied (drizzle
names every column in `schema.ts`, chunk 1 § The queue). Each carries chunk 1's promotion gate
(maintainer, 2026-12-01) in its merge checklist, and merges outside logging hours:

| Letter | Inserts that fail in the window                                                                                                                                       |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (b)    | every ✓ and every Change that writes a quantity, every builder save that writes a prescribed quantity, and every workout copy (`writers/program/copy-workout.ts:235`) |
| (c)    | every new household item (`findOrCreateTypedMovement`); the seed runs after the migrate, so it doesn't                                                                |
| (d)    | every household created (the setup action, once #1161 is live)                                                                                                        |

(a) and (e) add no column, and need no gate. (a) merges outside logging hours because it locks
`movements`, which every day page reads.

**What waits for what:**

| Letter | Waits for                                                                                                                 |
| ------ | ------------------------------------------------------------------------------------------------------------------------- |
| (a)    | Chunk 1's last letter seen applied; its cross-lane files checked by the board against the lanes then running (§ (a))      |
| (b)    | (a) seen applied; M11 (A1's counts) read; a nonzero count becomes a chunk 9 reader rule, not a mapping (§ (b)); M13 sizes |
| (c)    | (b) seen applied                                                                                                          |
| (d)    | (c) seen applied; M12 is zero                                                                                             |
| (e)    | (d) seen applied; M12 is zero again, read just before merge                                                               |

(a) before chunk 8's retype; (b) before any weight column is written; (c) before "+ New item" writes
a class (the spec's order line, :2194). (d) and (e) gate only chunk 9's weigh-in screens.

## The letters

Names are what `drizzle-kit generate --name` gets; numbers are assigned at generation, on top of the
newest migration on `main`.

### (a) `beta1_g1b_7a_tracking_types` — the types CHECK, widened (K1)

```sql
-- One ACCESS EXCLUSIVE lock on movements, held to commit. The new CHECK is strictly weaker than the
-- old (two members added, none removed), so every existing row already satisfies it.
LOCK TABLE movements IN ACCESS EXCLUSIVE MODE;
ALTER TABLE movements DROP CONSTRAINT movements_tracking_type_check;
-- The validating scan runs under the lock above, over a few hundred rows (M13); a NOT VALID +
-- VALIDATE pair would buy nothing for a constraint no row can fail.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE movements ADD CONSTRAINT movements_tracking_type_check CHECK (tracking_type IN
  ('check','count','reps','weight_reps','duration','time_sets','distance','weight_distance','weight_time'));
```

- **Seen applied (M10):** the constraint keeps its name and stays valid, so M10 reads its text:
  `pg_get_constraintdef` contains `weight_time` _(DB-5)_.
- **Precedent:** `0032_cat3_a1_catalog_tables.sql:59-67`, the same drop-and-re-add under one lock
  with the same ignore and reason. Lock timeout `'2s'`: the day page reads `movements`.
- **No `42703` window, no gate:** no column changes. The build may serve before the apply, because
  D2 keeps the new types unoffered, so nothing writes one.
- **Schema:** the literal list in `schema.ts:1076` gains the two members.
- **Proofs (`verify/schema.ts`):** the existing `assertCheckCoversConst('movements_tracking_type_check',
TRACKING_TYPES)` (:206) now covers nine, both ways; an insert of each new type is accepted; the
  existing per-type loops (`verify/schema.ts:2024`, `verify/day.ts:257`) then cover them too.
- **Mutations** (each patches the migration SQL, as patches 43 and 44 do, because `db:verify` builds
  from the migrations, never from `schema.ts`; _CO-5_): one drops `weight_time` from the CHECK
  (parity goes red); one puts `newItemSchema` back on `trackingTypeSchema` (D2's `db:verify` refusal
  proof goes red; a zod patch, the one that is not SQL).
- **What (a)'s review owes.** The contract owner reads the `pieces.ts` and `movements.ts` hunks, and
  that read blocks the merge: chunk 8's retype makes those entries live. (a) matches four
  engineering lenses against the cap of three, so `architecture-reviewer` is dropped and named, and
  the contract owner's read stands in for it. A visible label change in `item-picker.tsx` or
  `builder-text.ts` owes one `ux-reviewer` pass before it is built.
- **Outside the queue's files.** The const and the CHECK must change in one PR (K1), so (a) edits
  the files below itself, minimum entries only _(granted by the board, 2026-12-23, for this chunk's
  letters)_. (a)'s description names them, and the board checks them against the lanes then running
  before the PR opens. Typecheck cannot prove the list complete. There are three kinds, found by a
  consumer audit at `da7a9377` and by the panel: a `Record<TrackingType, …>` or exhaustive switch
  that fails to compile without its two entries; a branch, a `default:` or a `Partial` lookup that
  compiles and silently reads a retyped item differently _(CO-2)_; and a test that pins a list or
  compares a fixture with `TRACKING_TYPES` at runtime _(CO-1)_.

  **The rule for the new types until chunk 9:** `weight_distance` reads and stores exactly as
  `distance` does, and `weight_time` as `time_sets`, so chunk 8's retype changes nothing a person sees
  (C2, RG17: "read the same after the retype"). That includes the type's own name: until chunk 9,
  `TRACKING_TYPE_LABELS` gives `weight_distance` `distance`'s label and `weight_time` `time_sets`'s,
  since it renders on each item (`components/movements/movement-picker.tsx:280`,
  `components/day/add-extra-sheet.tsx:266`, `components/program-builder/item-card.tsx:204`); chunk 9
  names them with its UX read _(CO-2, re-check)_. (a) adds a test that a `weight_distance` item's
  type label, prescribed text, field labels and extra fields equal a `distance` item's, and the same
  for `weight_time` and `time_sets`.

  | File                                                                                                                                         | Owner          | Entry (a) adds                                                                                                                                                                                                                                                                              |
  | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `packages/shared/src/movements.ts:45`, `:73`                                                                                                 | contract owner | the two members; their labels, `distance`'s and `time_sets`'s until chunk 9; `OFFERED_TRACKING_TYPES` (D2)                                                                                                                                                                                  |
  | `packages/shared/src/program/pieces.ts:289`                                                                                                  | contract owner | `weight_distance` = `distance`'s entry; `weight_time` = `time_sets`'s (K2: the measure stays where it is; the weight's slot is the shapes bar's)                                                                                                                                            |
  | `packages/shared/src/program/program-shapes.ts:609`                                                                                          | contract owner | `newItemSchema` takes `OFFERED_TRACKING_TYPES`; `:85` stays wide (D2)                                                                                                                                                                                                                       |
  | `packages/shared/src/program/prescribed-text.ts:65`                                                                                          | contract owner | the one-distance rule (`400 m`, not `1 × 400 m`) covers `weight_distance`; that text is stored (`log-row.ts:431`)                                                                                                                                                                           |
  | `packages/shared/src/catalog/fixture.ts`; the `every-type-once` day in `packages/shared/src/program/fixtures/index.ts` (its rows, `:586`)    | contract owner | one item of each new type, **appended** to `CATALOG_FIXTURE` (its ids are positional, `fixture.ts:344-346`). The day takes them through a catalog override that names their library slugs, as `:219-223` does: the item keys and `seedWorld()` are pinned to the prototype _(CO-13, CO-14)_ |
  | `packages/shared/src/catalog/catalog.test.ts:413`, `program/fixtures/fixtures.test.ts:1556`, `program/fixtures/fixtures.snapshot.test.ts:59` | contract owner | the first two stay on `TRACKING_TYPES`, met by the new items; the second also gains two prescribed texts (`:1557`). The day's digest changes, with the reason written beside it as that file asks                                                                                           |
  | `packages/shared/src/program/shapes.test.ts:98`, `:110`, `:141`, `:204`; `program/prescribed-text.test.ts:34`                                | contract owner | the two members in each pinned list and map                                                                                                                                                                                                                                                 |
  | `packages/shared/src/program/save-workout.test.ts:66`, `:144`, `:164`                                                                        | contract owner | the two members in each pinned list; a workout with one of each                                                                                                                                                                                                                             |
  | `apps/web/app/design/program/fakes.test.ts:167`, `preview-registry.test.ts:209`                                                              | contract owner | stay on `TRACKING_TYPES`, met by the two new items                                                                                                                                                                                                                                          |
  | `packages/shared/src/program/fixtures/build.ts:81`                                                                                           | contract owner | `PROTO_FIELD`: `dist` and `sec`                                                                                                                                                                                                                                                             |
  | `apps/web/components/program-builder/item-picker/item-picker.tsx:410`                                                                        | lane P         | the select maps `OFFERED_TRACKING_TYPES`                                                                                                                                                                                                                                                    |
  | `apps/web/components/program-builder/builder-text.ts:494`, `:252`                                                                            | lane P         | two examples (copy the UX lens reads with chunk 9, unseen until then); `QUANTITY_WORDS`, a `Partial` that `quantityLabel` reads, gives `weight_distance` `distance`'s word                                                                                                                  |
  | `apps/web/components/program-builder/workout-editor-screen.test.tsx:881`                                                                     | lane P         | two entries                                                                                                                                                                                                                                                                                 |
  | `apps/web/components/day/extra-values.ts:33`, `:52`                                                                                          | lane L         | two cases with `distance`'s and `time_sets`'s answers, in both switches (the second has a `default:`)                                                                                                                                                                                       |
  | `apps/web/components/day/row-parts.tsx:510`                                                                                                  | lane L         | `fixNoun` treats `weight_distance` as `distance`                                                                                                                                                                                                                                            |

  The list is dated, so before opening the builder repeats the audit on the then-current `main`:
  `TRACKING_TYPES`, `Record<TrackingType`, `TRACKING_TYPE.distance`, `TRACKING_TYPE.time_sets`, and
  each literal list of types. A file it, typecheck or the suite adds is named in the PR and to the
  board before it is edited.
  Each owner's guide (`program-contract.md`, `program-builder.md`, `day-page.md`) is touched only if
  `guides:check` asks.

### (b) `beta1_g1b_7b_weight_kind_basis` — `load` and `added` slots, `kind` and `basis`, Remove's two columns (K2, D1, D3, D8)

```sql
-- Lock order: prescription_quantities, then entry_set_quantities. The ✓ reads the prescription's
-- quantities (row-steps.ts:173-184, from log-row.ts:316) before it writes the set's (log-row.ts:604),
-- and Change does the same (amend-row.ts:90, then :112), so this order cannot deadlock against
-- either. Household erasure takes them in the other order (erasure/graph.ts:347, :383): no erasure
-- runs during this apply (merge checklist).
LOCK TABLE prescription_quantities, entry_set_quantities IN ACCESS EXCLUSIVE MODE;
ALTER TABLE prescription_quantities ADD COLUMN kind text, ADD COLUMN basis text;
-- Every row is NULL in the columns these check, scanned under the lock above (as 0033:43-52).
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE prescription_quantities
  ADD CONSTRAINT prescription_quantities_kind_check
    CHECK (kind IN ('held','pack','vest','ankle','wrist','ankle_wrist')),
  ADD CONSTRAINT prescription_quantities_kind_mass_check CHECK (kind IS NULL OR dimension = 'mass'),
  ADD CONSTRAINT prescription_quantities_basis_check CHECK (basis IN ('total','each_hand','each_side')),
  ADD CONSTRAINT prescription_quantities_basis_mass_check CHECK (basis IS NULL OR dimension = 'mass');
-- …and the same two statements, with the same reason and ignore, on entry_set_quantities, whose
-- ADD COLUMN and ADD CONSTRAINT also carry D8's:
--   ADD COLUMN removed_by_client_id uuid, ADD COLUMN undo_open boolean
--   ADD CONSTRAINT entry_set_quantities_undo_open_check CHECK (undo_open)
--   ADD CONSTRAINT entry_set_quantities_undo_open_removed_check CHECK (undo_open IS NULL
--     OR (removed_by_client_id IS NOT NULL AND deleted_at IS NOT NULL))
-- CONCURRENTLY cannot run inside drizzle's one transaction. The table is already locked above, and the
-- column is NULL on every row, so this is one more short scan that indexes nothing. M13 must read under
-- 100,000 rows here; at or above that, stop and plan the build again.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX idx_entry_set_quantities_removed_by ON entry_set_quantities (removed_by_client_id)
  WHERE removed_by_client_id IS NOT NULL;
```

- **Nullable, no default.** Every existing row, and every insert from G1a's writers, stores NULL,
  which passes each CHECK. Each CHECK scans a column that is NULL on every row (M13's sizes), under the
  lock, so no NOT VALID step is needed (precedent `0033`'s columns on the same tables, `:43-52`).
- **D8's columns add one scan** of `entry_set_quantities`, the index build; its two CHECKs join the scan
  `kind` and `basis` already cost. The locks, their order and the `42703` window stay as they are: the
  window's inserts already fail on `kind`. **Seen applied:** M10 also reads the two columns, both
  CHECKs, and the index's definition from `pg_indexes`.
- **The slots need no DDL.** `load` and `added` are appended to `QUANTITY_SLOT_CODES`
  (`packages/shared/src/quantity-slots.ts:26`), at the end (array order ranks fields, `workout.ts:103`),
  with `mass` only in `QUANTITY_SLOT_DIMENSIONS_BY_CODE` (:55) and labels in `QUANTITY_SLOT_LABELS`
  (:35). The seed inserts the two `quantity_slots` rows `ON CONFLICT DO NOTHING` (`seed.ts:349`), on
  the same push, after the migrate. `MAX_QUANTITIES` (`pieces.ts:202`) follows the array, five to
  seven. **Seen applied** also reads `SELECT count(*) FROM quantity_slots WHERE code IN
('load','added');` = 2, after `db:seed` (`.github/workflows/migrate.yml:105-106`), which M10's
  catalog read does not see _(DB-5)_.
- **Inert until chunk 9:** both writers' pairing checks refuse a slot that is not the type's
  (the request guard `packages/shared/src/program/pieces.ts:497-498` and
  `writers/program/save-workout.ts:59-65`), so no request can store `load`, `added`, `kind` or
  `basis` yet. No writer names D8's two columns, and no Remove or Undo action exists.
- **A1 (M11) before (b) opens.** No app writer writes `vest`, `ankle` or `wrist` (only `verify.ts`
  fixtures do), so the counts are expected to be 0. K2 leaves the old slots as they are, and a mapping
  could not run before (b) anyway (it needs the `added` slot and `kind`; _DB-4, CO-8_). So a nonzero
  count is not a correction: it becomes a reader rule chunk 9 owes before its first reader of
  `added`, stated in chunk 9's plan, so one set never shows two `added` values.
- **Lock timeout `'2s'`:** both tables are on the ✓ and the builder save. Promotion gate, and the
  merge checklist adds "no household or athlete erasure runs during the apply".
- **Schema:** the two columns on both tables, each CHECK's literals mirroring `WEIGHT_KINDS` (new) and
  `LOAD_BASES` (`packages/shared/src/quantity-slots.ts`, with zod enums and types; `LOAD_BASES`' array
  and type are already there, D6's amendment). D8's two on `entry_set_quantities` only, `undo_open`
  typed `$type<true>()` as `no_copy` is (`schema.ts:803`), and the partial index.
- **Proofs:** `columnsOf` for the four columns; `assertCheckCoversConst` for the four member CHECKs
  against their consts; `expectRejectedBy` for an unknown kind, an unknown basis, and a `kind` and a
  `basis` on a `length` quantity, on each table; an insert that omits both stores NULL; the two new
  `quantity_slots` rows exist with `mass` only. For D8: `columnCatalogShape` for both columns
  (nullable, no default); on a hidden row with an id, `undo_open` FALSE is refused by
  `entry_set_quantities_undo_open_check` (the only CHECK it breaks), and TRUE and NULL are accepted; TRUE
  is refused by `entry_set_quantities_undo_open_removed_check` on a live row with an id, and on a hidden row
  without one; two sets' rows
  accept the same `removed_by_client_id`, run under `orFail` (`verify/harness.ts:379`) and before the
  index read, so the UNIQUE mutation fails on a named property _(DB-23)_; the index's definition read from `pg_indexes`, its predicate
  included; and `prescription_quantities` has neither column.
- **Mutations** (migration SQL or the const, never `schema.ts` alone): one drops a member from
  `entry_set_quantities_kind_check` (parity red); one drops `prescription_quantities_basis_mass_check`
  (a basis on a length is accepted); one gives `added` a `length` dimension in the const (the slot
  proof goes red); one drops `entry_set_quantities_undo_open_check` (a FALSE is stored); one drops
  `entry_set_quantities_undo_open_removed_check` (an open Undo on a live row is stored); one makes D8's
  index UNIQUE (the second set's row is refused).

### (c) `beta1_g1b_7c_load_class_basis` — `movements.load_class` and `movements.load_basis` (K3)

```sql
LOCK TABLE movements IN ACCESS EXCLUSIVE MODE;
-- Both CHECKs scan columns that are NULL on every row, under the lock above (a few hundred rows, M13).
-- Each ADD CONSTRAINT is split into its own statement in the generated file, with this directly above:
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE movements
  ADD COLUMN load_class text,
  ADD COLUMN load_basis text,
  ADD CONSTRAINT movements_load_class_check CHECK (load_class IN ('loaded_strength','often_loaded',
    'loaded_carry','loaded_time','calisthenics','static_hold','conditioning','mobility_skill')),
  ADD CONSTRAINT movements_load_basis_check CHECK (load_basis IN ('total','each_hand','each_side'));
```

- **Nullable, and stays so in G1b.** Chunk 8's reviewed map fills the catalog (C1's test fails a
  catalog slug with none); a household item made before chunk 9's K10 has none. Its reader decides from
  the type: a NULL-class item whose type is a weight reads as loaded, with no backfill
  _(maintainer, 2026-12-23)_; chunk 9 proves it. A later NOT NULL is not planned.
- **Bodyweight-allowed stays derived** (K3), so no column for it.
- **Set once, like a type** (spec :1327). The append-only check that enforces it on the catalog is
  chunk 8's (C3), not this letter's.
- **Lock timeout `'2s'`; promotion gate** (`42703` on `findOrCreateTypedMovement` in the window).
  M13 is re-run before (c) opens.
- **Schema / consts:** `LOAD_CLASSES` (new, `packages/shared/src/movements.ts`); the basis CHECK reuses
  `LOAD_BASES` from (b).
- **Proofs:** `columnCatalogShape` for both (text, nullable, no default); both CHECKs' parity; an
  unknown class and basis refused; an insert that omits both stores NULL.
- **Mutations:** one drops a member from `movements_load_class_check` in the migration (parity red);
  one adds `DEFAULT 'calisthenics'` to `load_class` in the migration (the `columnCatalogShape` proof
  of a NULL default goes red; a `schema.ts`-only default would be invisible, since drizzle sends
  `default` for an omitted column, _CO-5_).

### (d) `beta1_g1b_7d_weigh_in_contexts` — the context CHECK, NOT VALID, and the household mode (K8)

```sql
-- Lock order: households, then entries, the order household erasure takes them
-- (erasure/erase.ts:484-489). The weigh-in writer locks neither table explicitly.
LOCK TABLE households, entries IN ACCESS EXCLUSIVE MODE;
ALTER TABLE households ADD COLUMN weigh_ins_mode text NOT NULL DEFAULT 'simple';
-- The households CHECK scans a handful of rows, all 'simple', under the lock above.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE households ADD CONSTRAINT households_weigh_ins_mode_check
  CHECK (weigh_ins_mode IN ('simple','detailed'));
ALTER TABLE entries ADD CONSTRAINT entries_bodyweight_context_check CHECK (
  metric_key IS DISTINCT FROM 'bodyweight' OR context IS NULL
  OR context IN ('morning','pre-practice','post-practice','bedtime')) NOT VALID;
```

- **`NOT VALID` on `entries`**, the spec's split (:2194), so the lock is held for no scan of the
  table logging writes most. New rows are checked from the commit. (e) validates.
- **The constant default** on `households` is metadata-only (PG 11+), and the CHECK it carries scans a
  handful of rows.
- **Consts:** `BODYWEIGHT_CONTEXTS` (`packages/shared/src/bodyweight.ts:27`) gains `pre-practice`,
  `post-practice` and `bedtime`, V1-32's spelling (the export writes `context` empty today,
  `packages/shared/src/csv/bodyweight.ts:40`).
  Only its own test reads it today, so the widening offers nothing. `DEFAULT_BODYWEIGHT_CONTEXT` stays
  `'morning'`. `WEIGH_INS_MODES` (new, same file).
- **The seed never names `weigh_ins_mode`:** the default sets it, as `synthetic`'s rule has it
  (`schema.ts:164`).
- **Lock timeout `'2s'`; promotion gate** (`42703` on a household insert in the window). M13 is
  re-run before (d) opens.
- **Existing proofs that insert the row (d) forbids** _(DB-3)_: `packages/db/scripts/verify.ts:2792`
  and `:3039`, and `packages/db/scripts/verify/single-values.ts:393`, write a bodyweight row with
  `context: 'evening'`. A NOT VALID CHECK checks new rows, so each moves to `'bedtime'` in (d)
  (`verify/single-values.ts` is outside the queue's files, so (d)'s PR names it).
- **Proofs:** `columnCatalogShape` for the mode (text, NOT NULL, default `'simple'`; `columnsOf` reads
  names and types only, _Codex P2_); the mode CHECK's parity with
  `assertCheckCoversConst`; the context CHECK's member parity read from its `ARRAY[…]` list alone, by a text
  sibling of `assertCheckCoversIntConst` (`packages/db/scripts/verify/schema.ts:451`, the queue's own
  file), and `'bodyweight'` pinned separately against `SEED_METRIC_KEYS.bodyweight`, plus each context
  accepted on a bodyweight row by behaviour _(DB-2, CO-4, Codex)_; a bodyweight row with `context = 'noon'` refused by name; a
  non-bodyweight row with any context accepted; `convalidated = false` on the new CHECK.
- **Mutations** (migration SQL): one drops `bedtime` from the CHECK (parity and the accept proof go
  red); one drops the `metric_key` arm (a `warmup` on a set row is refused, so its accept proof goes
  red); one adds `'evening'` to the migration's member list (the array parity goes red).
- **Dark until chunk 9** _(privacy PR-1)_: `weigh_ins_mode` is never read into `HouseholdScope`, a
  Sentry tag or Clerk metadata. (d) adds a dark test beside `apps/web/lib/household-synthetic-is-dark.test.ts`
  (`household-weigh-ins-mode-is-dark.test.ts`, named in (d)'s PR as outside the queue's files) that fails on any reader outside the
  schema; chunk 9's settings PR narrows it to its one reader.

### (e) `beta1_g1b_7e_validate_weigh_in_contexts` — its VALIDATE

```sql
ALTER TABLE entries VALIDATE CONSTRAINT entries_bodyweight_context_check;
```

- `SHARE UPDATE EXCLUSIVE`: writes go on during the scan. Lock timeout `'5s'`.
- **M12 is zero just before merge.** A nonzero count is the retryable case: a guarded correction
  fixes the rows first (chunk 1 § The queue).
- **Proof:** `convalidated = true`. **Mutation:** the VALIDATE omitted (`convalidated` stays false).
- **Rollback:** a forward migration drops the CHECK.

## Privacy

Each new column on a `HOUSEHOLD_GRAPH` table must appear in `docs/privacy/data-inventory.md` §1a,
because O4's test (`packages/db/src/privacy-inventory.test.ts:180-195`) admits only surrogate and
structural keys to its non-personal list; all four tables are in the graph
(`packages/db/src/erasure/graph.ts:347`, `:383`, `:414`, `:420`). The privacy lens ruled every column
personal. A column no writer stores yet is registered as chunk 1 registered its own
(`beta1-g1-chunk-1-migrations.md:424-426`): a §1a line, a §2 row, a §6 line, and a re-review trigger
3 entry naming what the first writer owes _(PR-4)_. Each letter's PR writes its own
lines as the privacy lens rules them, and the erasure lane, which owns `docs/privacy/`, reads them
without blocking. (a) owes none:

| Letter | Columns                                     | Proposed §1a reading (the privacy lens rules)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------ | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| (b)    | `kind`, `basis` on both quantity tables     | Part of the logged or prescribed weight: how a load was carried. Same row as the quantity's value, erased with it. Trigger 3: the first writer adds both to the export (D1)                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| (b)    | `entry_set_quantities.removed_by_client_id` | Personal. The id a device mints for one Remove, stamped on every row that Remove hid. App-minted ids are UUIDv7 (the version is not checked), so it holds the device's clock at the tap: with the rows' `deleted_at`, one clock-offset sample per Remove, the weak device link `entries.client_id` has. It records no member. It stays on the weight after Undo, with no end but a later Remove or an erasure, so a live weight shows it was once removed. Matched only among an item's rows already resolved in the household's scope. §1a, §2, §6, trigger 3                                                     |
| (b)    | `entry_set_quantities.undo_open`            | Personal by position; no value and no new category. TRUE from a Remove until Undo or the next write that stores something on the item; never FALSE. TRUE says a weight was removed and nothing was stored on that exercise since, and it stays TRUE after the day closes, when Undo is no longer accepted, until the row is erased. §1a, §2, §6, trigger 3                                                                                                                                                                                                                                                         |
| (c)    | `movements.load_class`, `load_basis`        | On a household's own item, part of what the household wrote about it (low sensitivity). Catalog rows are not household data                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| (d)    | `households.weigh_ins_mode`                 | Whether the group logs weigh-ins around practice and at bedtime. In a group with one 13–17 athlete it is about that athlete, and it stays on the household after that athlete's erasure. A §2 row and the dark test, as `households.synthetic` has (`data-inventory.md:1048`, `:856`). Trigger 3 names chunk 9's settings PR as the owner of two questions: whether erasing an athlete resets it, and whether the export carries it (§6) _(PR-8)_                                                                                                                                                                  |
| (d)    | `entries.context`, three new values         | Already a §1a column, so O4 does not see the change. Several weigh-ins a day around practice and sleep make a 13–17's within-day change derivable, which the notice does not say today (`docs/privacy/notice.md:55`, `:168-174`). Trigger 3 names what chunk 9 owes before a second context is stored: the notice, and `context` in the bodyweight export, which writes it empty today (`packages/shared/src/csv/bodyweight.ts:40`), so a day's several weigh-ins never export as rows nobody can tell apart; §6 updated with it. `V1-32`'s youth-safety item (`docs/plan.md:3552-3555`) is the row _(PR-3, PR-7)_ |

- **Remove's two columns, what the first writer owes** _(D8; spec § Delta 11, decision 7 and
  "Cross-lane impact"; PR-20 to PR-25)_. (b) writes the inventory lines above itself, though the Delta
  lists them with the first writer: O4's test fails as soon as a new column is in `schema.ts` without
  its §1a line. Trigger 3 names the rest for chunk 9's Remove PR:
  - **the export:** neither column is in it, and a removed weight isn't either: both reads already skip a
    hidden quantity (`queries/export-month.ts:144`, `queries/live-sets.ts:109`). (b)'s §6 line says so;
  - **the full copy** a person can ask for has both columns and the removed rows, and once Undo is gone it
    is their only way back. It is made by hand, so the Remove PR adds "a removed weight, hidden under a
    live set" to the runbook's step 1 (`docs/runbooks.md:2241-2243`);
  - **§4, who sees it:** a removed weight's numbers go back to a page (Undo, its refusal, a replay);
    whether the id is returned to a device or logged; that no member is recorded; and Remove and the kind
    change as two new setters of `entries.amended`;
  - **the notice, §5 and §8:** Remove is a new writer of a hidden row, at a new grain, and one more way a
    number is hidden and still kept, until the athlete or the group is erased (ADR 0008). Its id is one
    more that a device mints, and it stays on a restored weight;
  - **`PRIV-3`'s later purge of hidden rows** must name a removed weight whose set is still live, since a
    purge that starts from hidden entries would never reach it. A trigger 3 line is deleted once met, so
    the Remove PR also writes this in inventory §5 and §8 and in `PRIV-3` item 2 of
    [plan.md](../plan.md).
- **Nothing new leaves the app.** No export reads a new column in this chunk, and no new column
  holds a value before chunk 9. A failed insert in a `42703` window reaches Sentry without values
  (`apps/web/lib/sentry-scrub.ts:26-31`, `:107`). Chunk 9's first writer of `kind` or `basis` carries
  both into the export (D1).
- **L17** holds by vacuity: no weigh-in words are added here. The new contexts' labels go to the copy
  deck under L17's test in chunk 9, never into `packages/shared/src/bodyweight.ts` _(PR-6)_.
- **Erasure:** no new table. Every new column sits on a row the erasure graph already deletes. That
  holds for a removed weight too: the graph's predicate reaches a quantity through its set and does not
  look at `deleted_at`, for a household (`graph.ts:347-349`) or for one athlete (`:108-112`). D8's columns are no foreign key, so the graph's order and
  the pre-flights do not change.

## Maintainer steps (routed through the board)

Read-only against production. **Prerequisites:** `psql` 15 or later (`brew install libpq`, then
`export PATH="/opt/homebrew/opt/libpq/bin:$PATH"`), and the direct production string from the
password manager entry the runbooks name. Each statement ends with `;`. Results go in the PR named:
M11 and M12 as "0" or "nonzero" only, with any nonzero detail to the board, never the PR, M13 as magnitudes only ("under 1,000"), never exact production
row counts, which in a public repo describe one family's logging.

| Id  | When                                          | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M10 | After every apply                             | Chunk 1's catalog read, for the letter's column or constraint (`information_schema.columns`, `pg_constraint` with `convalidated`, and `pg_indexes` for (b))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| M11 | Before (b) opens (assumption A1)              | `SELECT 'entry_set_quantities' AS t, slot, count(*) AS all_rows, count(*) FILTER (WHERE deleted_at IS NULL) AS live FROM entry_set_quantities WHERE slot IN ('vest','ankle','wrist') GROUP BY slot UNION ALL SELECT 'prescription_quantities', slot, count(*), count(*) FILTER (WHERE deleted_at IS NULL) FROM prescription_quantities WHERE slot IN ('vest','ankle','wrist') GROUP BY slot;` Expected: no rows. Then the hazard itself: `SELECT count(*) FROM (SELECT entry_set_id FROM entry_set_quantities WHERE slot IN ('vest','ankle','wrist') AND deleted_at IS NULL GROUP BY entry_set_id HAVING count(*) > 1) s;` and the same on `prescription_quantities` grouped by `prescription_id`. Expected: 0 and 0 _(CO-12)_ |
| M12 | Before (d) opens, and before (e) merges       | `SELECT count(*) FROM entries WHERE metric_key = 'bodyweight' AND context IS NOT NULL AND context NOT IN ('morning','pre-practice','post-practice','bedtime');` Expected: 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| M13 | Before (a) opens; re-run before (b), (c), (d) | `SELECT (SELECT count(*) FROM movements) AS movements, (SELECT count(*) FROM entry_set_quantities) AS quantities, (SELECT count(*) FROM prescription_quantities) AS prescribed, (SELECT count(*) FROM entries) AS entries, (SELECT count(*) FROM households) AS households;` The lock estimates above rest on these                                                                                                                                                                                                                                                                                                                                                                                                            |

No restore branch is owed: no letter rewrites or backfills a row.

## Test plan

- **Each letter:** `pnpm --filter @mat-plan/db db:verify` for its proofs and `db:mutations --only
<n>` for each patch it adds, one heavy run at a time, inside the board's lock; `pnpm db:generate`
  leaves a clean tree; Squawk on the new file. CI runs the rest, including the `migrate-upgrade` job.
- **After adding a verify block,** run `db:mutations` on every existing patch whose target file the
  block reads (Beta 1 lessons, #1083).
- **(a):** the consumer audit, then typecheck across the four projects, the full suite and CI's `e2e`,
  whose day-page spec walks `every-type-once`; the
  read-the-same test (§ (a)) covers the branches none of them would name; the `newItem`
  boundary test proves the server refuses the new types, and the offered-seven
  contract test and the picker's own test pin what is offered.
- **No writer behaviour is tested here.** Chunk 9's writers test what they store.

## Risks / rollback

| Risk                                                                   | Mitigation                                                                                            |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| The new types are offered before a screen can log them                 | D2's offered list; the picker test pins seven                                                         |
| The build serves before its migration applies (`42703`)                | The promotion gate on (b), (c), (d); M10 confirms; Vercel rollback and re-dispatch if the apply fails |
| (b) deadlocks against a ✓                                              | Lock order matches the ✓'s read-then-write order, cited from the writer in (b)'s header               |
| A `vest`/`ankle`/`wrist` row reads as a second `added` later           | M11 before (b); a nonzero count is a chunk 9 reader rule                                              |
| A catalog basis correction rewrites the meaning of logged weights      | D1's per-row stamp                                                                                    |
| (e) fails on a stray context and blocks the queue                      | M12 before (d) and again before (e); a correction is the retryable case                               |
| A device's id for one Remove is used to reach another household's rows | D8: chunk 9 looks for it only among rows already resolved in scope, with a wrong-household test       |
| Lock waits on hot tables                                               | `2s` lock timeouts, outside logging hours                                                             |

**Rollback:** every letter is expand-only. (a)–(d) are undone by omission (nothing reads the new
columns or members until chunk 9); a forward migration can drop a column or re-narrow a CHECK while no
row uses it. (e) is undone by a forward migration dropping the CHECK.

## Out of scope

- **Every writer, read and screen** that uses these columns, and the two-mass cap's proof (chunk 9).
- **The load-class map, C1's test, the retype and C3's append-only exception** (chunk 8).
- **The shapes bar's PRs** (sized above; the contract owner's).
- **The export's own change** for `kind` and `basis` (chunk 9's first PR that stores one, D1).
- **The writer rule for `basis`** (spec § Delta 11, D1).
- **Remove, Undo and the write that withdraws Undo** (spec § Delta 11, decisions 7, 8 and 10; chunk 9).
- **A dated CHECK that every new mass row carries a basis**, the way chunk 1 (j) does for origins
  (chunk 9 may plan one, once its writers are live).

## Decided

1. **D1** _(maintainer, 2026-12-23)_: stamp `basis` on each quantity row, as what the person was shown.

## Review-response log (adversarial panel)

### Round 1 (at `c5300e88`): db-safety, privacy and correctness on Fable, and one Codex read

Counts: db-safety P0 0 · P1 3 · P2 4; privacy P0 0 · P1 2 · P2 4; correctness P0 0 · P1 6 · P2 2;
Codex P0 0 · P1 6 · P2 4. Every P1 was checked against `main` before a fix; each holds. Several were
raised by more than one reader, shown on one row.

| Finding                                                                                                                                                                                                                                                                   | Raised by                           | Verdict  | Where it is fixed                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | -------- | ----------------------------------------------------------------------------------- |
| D2 named `workoutDraftItemSchema` (`:85`), not `newItemSchema` (`:609`); a UI test was its only proof                                                                                                                                                                     | DB-1, CO-3, Codex 1                 | holds P1 | D2: what follows which list; the `newItem` boundary test and its mutation           |
| The context CHECK quotes `'bodyweight'`, so the parity helper cannot pass                                                                                                                                                                                                 | DB-2, CO-4, Codex 2                 | holds P1 | D5, § (d) proofs: a text sibling of `assertCheckCoversIntConst`                     |
| Three proofs insert `context: 'evening'`, which (d) forbids                                                                                                                                                                                                               | DB-3, Codex 3                       | holds P1 | § (d): moved to `'bedtime'`                                                         |
| `'detailed'` is personal and needs a dark column's handling                                                                                                                                                                                                               | PR-1                                | holds P1 | § Privacy, § (d): §1a wording, §2 row, trigger 3, the dark test                     |
| The table promised an export the plan deferred; the CSV already names the slot                                                                                                                                                                                            | PR-2                                | holds P1 | D1: chunk 9's first writer carries both into the export                             |
| Runtime tests compare fixtures with `TRACKING_TYPES`; typecheck cannot find them                                                                                                                                                                                          | CO-1, Codex 5                       | holds P1 | D2's list rule; § (a) seam table                                                    |
| Branches on one type silently read a retyped carry differently                                                                                                                                                                                                            | CO-2                                | holds P1 | § (a): the read-the-same rule, its test, four more rows                             |
| Two mutations edit only `schema.ts`, which `db:verify` never reads                                                                                                                                                                                                        | CO-5, Codex 4                       | holds P1 | § (a), (c) mutations patch the migration SQL                                        |
| A filled weight stamped from the movement changes meaning after a correction                                                                                                                                                                                              | CO-6, Codex 6                       | holds P1 | D1: the basis follows the number; NULL sources stay NULL; chunk 9's regression case |
| P2s: A1's remedy order; M10 for (a) and (b); lock-order reasons; window list, Squawk reasons, cites; `entries.context` row; §2/§6/trigger 3; `ID-1` item 4; L17; `added` basis; per-set hazard count; `columnCatalogShape`; the shapes bar's dependencies; M13 magnitudes | DB-4–7, PR-3–6, CO-7–8, Codex P2 ×4 | folded   | Each in the section it names; re-checked with the P1 fixes                          |

Tech-debt: filed 0 · folded 14 · repeated 0.

### Round 2 (fix-only re-checks at `e72a05aaf`)

Counts: db-safety P1 0; privacy P1 1; correctness P1 1; no P0. Both P1s hold.

| Finding                                                                                                                                                              | Raised by                  | Verdict  | Where it is fixed                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | -------- | --------------------------------------------------------------------------------------- |
| A second weigh-in context would export as rows nobody can tell apart                                                                                                 | PR-7                       | holds P1 | § Privacy: chunk 9 carries `context` in the bodyweight export first                     |
| The type's own label changes after chunk 8's retype                                                                                                                  | CO-2                       | holds P1 | § (a): `distance`'s and `time_sets`'s labels until chunk 9, and the test that pins them |
| P2s: the `newItem` proof's runner; when fixtures widen; M11 on prescriptions; who owns `'detailed'` after an erasure; M11's posted counts; the rest of the re-checks | CO-9–12, PR-8–9, db-safety | folded   | Each in the section it names                                                            |

Tech-debt: filed 0 · folded 9 · repeated 0.

### Round 3 (fix-only re-checks at `1de6bb628`)

Counts: privacy P0 0 · P1 0 · P2 0; correctness P0 0 · P1 0 · P2 4. Every round 2 finding is closed
but CO-11, half open. The four P2s (CO-11, CO-13, CO-14, CO-15) are text corrections, folded in D1's
Delta conditions, the header, § (a)'s file table and the risk table.

Tech-debt: filed 0 · folded 4 · repeated 0.

### Answers folded in after round 2

- D1 is decided. The first draft had the server take a typed weight's basis from the movement at
  write time; both independent reads of the question rejected that, since a correction between the
  page and the write would stamp a basis the person never saw. The rule is now "what was shown", and
  how it reaches the server is G1b's Delta's.
- D2's fixtures gain both types in (a), in place of narrowing the coverage tests until chunk 8, so
  CO-1's and CO-10's fixes are reached by adding cases, not by moving a list twice.
- The audit was repeated on `main`: the second pinned `save-workout.test.ts` is in
  `packages/shared`, and three more pinned lists joined the table.

### Amendment 2026-12-24: Remove's two columns join (b)

Spec § Delta 11 (#1222, which merges first) adds `removed_by_client_id` and `undo_open` to migration
(b), and settles D1's NULL cases. This edit adds D8, its SQL, proofs, three mutations, its privacy lines
and a risk. The other letters are unchanged.

| Superseded passage                                                   | Now                                                                             |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| D1: "NULL matches no stated basis, so L9 does not compare them"      | § Delta 11, decision 6: when either side states none, either predicate can fire |
| D1: "a weight on an item whose `load_basis` is NULL is stamped NULL" | § Delta 11, decisions 1 to 3: the basis is the one shown with the number        |

_Roadmap alignment (2026-12-24): advances `BETA1-G1` chunk 7 and gates chunk 9's Remove and Undo.
`ID-1`'s six items hold as in the table below: neither column names a login, a profile or a household.
Checked against `ID-1` and the `BETA1-G1` row in plan.md._

**Round 1 (at `95140ad05`): db-safety and privacy on Fable, on this edit only.** Counts: db-safety
P0 0 · P1 1 · P2 6; privacy P0 0 · P1 0 · P2 7. Checked against `main` at `2557a7919`.

| Finding                                                                                                                                     | Raised by      | Verdict  | Where it is fixed                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | -------- | --------------------------------------------------------- |
| The ✓ that revives a row leaves the stamped rows under a hidden set, so a lookup through live sets misses the id and leaves Undo open       | DB-20          | holds P1 | D8: which rows the lookup and the withdrawal read; proofs |
| A cross-column CHECK on `undo_open` is free only in (b)                                                                                     | DB-21          | holds P2 | D8, § (b): added, on the contract owner's yes             |
| The slot index on restore; the UNIQUE mutation's proof; merge order; M10's index read; the index's size limit                               | DB-22 to DB-26 | holds P2 | D8, § (b), M10, above                                     |
| The two inventory readings; the full copy's runbook step; §4, §5 and §8; the purge's lasting home; the export proof; the athlete-grain cite | PR-20 to PR-26 | holds P2 | § Privacy, D8                                             |

**Re-check of DB-20's fix (at `ef3dcd371`, the same lens): closed.** P0 0 · P1 0 · P2 0.

Tech-debt: filed 0 · folded 13 · repeated 0.

### `ID-1`'s six keep-open items

| #   | Item                                                 | Verdict                                                                                                                                                                                                               |
| --- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile            | Holds: no column names a login or a profile                                                                                                                                                                           |
| 2   | Every access decision via `getHouseholdScope()`      | Holds: no DAL here                                                                                                                                                                                                    |
| 3   | Two memberships is a Beta 0 invariant, not the model | Holds: nothing relies on one household per person                                                                                                                                                                     |
| 4   | Nothing pins an athlete to a household               | Holds: no new household-keyed athlete data. The weigh-in mode is the household-default half of a per-athlete setting (`docs/plan.md:387`); a `profiles` override later is additive, as (d) puts no key or index on it |
| 5   | No age-based permission logic                        | Holds: the mode is no permission input; L17 reads `profiles.kind` for wording only (chunk 9)                                                                                                                          |
| 6   | Household roles stay a shared const plus a CHECK     | Holds: no role is added                                                                                                                                                                                               |
