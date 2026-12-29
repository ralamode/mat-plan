# ADR 0007 — The scheduling model

**Status:** **Accepted** with Amendments 1 and 2, signed by the maintainer by merging PR #402 (2026-11-14); **Amendment 3** proposed by the FAM-1 plan (d2) and signed by merging it; **Amendment 4** signed by the maintainer on 2026-11-16; **Amendment 5** decided by the maintainer on 2026-11-18; **Amendment 6** proposed by BETA1-G1 chunk 0 and signed by the maintainer by merging PR #866 (2026-12-01); **Amendment 7** proposed by BETA1-G2 chunk F0 and signed by the maintainer by merging PR #1206 (2026-12-24); **Amendment 8** proposed by the BETA1-G2 spec's Delta 2 and signed by the maintainer by merging PR #1265 (2026-12-29); **Amendment 9** proposed by that spec's Delta 3, signed by the maintainer's merge of it ·
**Date:** 2026-10-07, amended 2026-11-13, 2026-11-14, 2026-11-15, 2026-11-16, 2026-11-18, 2026-11-30, 2026-12-23, 2026-12-24 and 2026-12-29 · **Scope:** Beta 0's last milestone (FAM-1) and later ·
**Continues:** [ADR 0005](./0005-programming-model.md), whose "What this does not settle" is this
document's charter · **Relates:** [ADR 0002](./0002-calisthenics-ramp-targets.md) (the one
materialized-plan table this repo already has)

## Signed with amendments (FAM-1 steps d1 and d2)

**Read the amendments first.** Where an amendment and the body below disagree, the amendment wins.
The body keeps its original reasoning, with a ⚠️ marker at each paragraph an amendment changes.

### Amendment 1 (2026-11-13): a week template, and workouts become the path

Decided by the maintainer in the
[PROG-1 re-scope](../specs/crud-1-fix-it-yourself.md#prog-1-re-scope-2026-11-13) (R1–R11).

- **Decision 1, "The assignment schedules a BLOCK, not a workout… Nothing in the backlog needs it":
  superseded.** Something now does. A program may carry a **week template**: per weekday, an ordered
  list of 0..n workouts, each slot with an optional display label. The **block** owns it, for the
  reason decision 2 gives for the anchor: athletes on one program must not drift apart invisibly.
  Shape: `block_day_workouts(block_id, weekday, idx, workout_id, label NULL)`,
  `UNIQUE (block_id, weekday, idx)`, the weekday from `WEEKDAYS`. The assignment's weekday rows keep
  their meaning (the days this athlete is on) and filter the template. Rotation (decision 2) is the
  other mode, and a block has one or the other.
- **Decision 2: unchanged** for rotation. The resolver's contract becomes an **ordered list** of the
  workouts due on a date (empty on a rest day). Rotation yields a list of one.
  ⚠️ _Amendment 7 (point 1) moves the rotation's anchor onto the assignment and counts scheduled days._
- **Decision 3, the `workouts` arc: re-priced, and now the path.** The cap on workouts goes (R1), so
  workouts need real identity: `prescriptions` key on `workout_id`. Two of the five named costs
  existed only for the export (the slug grammar and the export's `DAY_ROLES` gate), and they fall
  away under [ADR 0009](./0009-retire-the-byte-faithful-csv-contract.md). **What stays** is the rule
  that a rename must not rewrite history: what a logged session shows as its workout is frozen at log
  time, never a live join to an editable name.
- **Decision 5: unchanged.** Dueness stays derived, and the recorded verdict judges the day's ordered
  list.
  ⚠️ _Amendment 7 (points 3 and 4) changes when a verdict is recorded and what it judges._

### Amendment 2 (2026-11-14): what FAM-1 needs, authorized

[FAM-1](../milestones/fam-1-family-program.md) is Beta 0's last milestone. Its decisions table is
the maintainer's; this amendment records what those decisions do to the schema, and **authorizes the
expand-only half** of what the body withheld. Each table or column lands in its own migration step
with its own `db:verify` proofs. Reviewed by six lenses in two rounds (PR #402).

**0. Scope.** This ADR now gates **Beta 0**, not only Beta 1 and later.

**1. Two kinds of block. This narrows decision 4.**

- `program_blocks.kind`: text, `NOT NULL DEFAULT 'legacy'`, CHECK pinned to a shared
  `BLOCK_KINDS = ['legacy', 'template']` by `assertCheckCoversConst`. A constant default is
  metadata-only (Postgres 11+), so existing rows become `legacy` with no backfill. The seed's insert
  omits it; the program writer sets `'template'` **explicitly**, never by default.
- **A legacy block** is today's `day_role` block. It keeps the newest-block read and is **not
  migrated**.
- **A template block** is built in the app and reached **only through an open assignment**. Every
  legacy read **filters on `kind = 'legacy'`** (FAM-1 step 5b, byte-identical on legacy data): the
  reads through `programDayRows` (Today, the export, the snapshot writer, the DAL) and
  `householdHasProgram`, which counts any block and would change an adult's empty-state copy. A
  second guard: a template block's prescriptions never carry a `day_role` (§4), so `programDayRows`'
  inner join on it could not match one anyway. **The movement-ownership audits include template
  blocks on purpose**: their prescriptions own movements too.
- **An assignment points only at a template block** (writer, plus a `db:verify` assertion). This
  **supersedes SCHED-1 chunk 1d and V1-22 A4-4**, which put athletes on a legacy block; an
  assigned athlete's Today reads the week template, so a legacy assignment would blank it.
- **The effect on decision 4:** creating a block no longer waits for the one-block-to-N read, because
  template blocks never enter it, so two blocks can't collide in `liveMatchesFor` and **no exported
  cell moves**. Open question 2 is moot for FAM-1. The marker is a **kind**, not the `is_active` flag
  decision 4 rejected; activeness stays the assignment's date range.

**2. `workouts`: authorized, additive.**

- **Columns:** `id`, `public_id`, `client_id` (UUIDv7, NOT NULL), `block_id` FK with a covering
  index, `name`, `description NULL`, `copied_from_workout_id NULL` (a self-FK, `ON DELETE SET NULL`,
  covering index), `copied_from_program_name NULL`, shared timestamps, and `UNIQUE (id, block_id)` for the composite FKs in §3–4.
- **`client_id` is scoped, as the A4 plan chose:** `UNIQUE (block_id, client_id)` here and
  `UNIQUE (household_id, client_id)` on `program_blocks` (§5), non-partial. A global key would let
  one household probe another's ids. The reason these two tables get a `client_id` at all, unlike
  the assignment and weekday tables: they have no natural key.
- **Only template blocks own workouts** (writer, plus `db:verify`). A copy's
  `copied_from_workout_id` names a workout in the **same household** (writer, plus `db:verify`).
- **No workout slug.** Decision 3's slug existed to become the CSV's `session_type` bytes, which
  ADR 0009 retires; step 14 makes the export quote per RFC 4180 (today `csv/row.ts` still throws on a
  comma outside `notes` and `prescribed`). So `SLUG_PATTERN`, the reserved legacy codes, the per-block
  slug UNIQUE and cost 4 do not apply to template workouts. The **template block's** own `slug` stays
  NOT NULL and household-unique: it is `movementSlug(name)`, avoiding `RESERVED_PROGRAM_SLUGS`, as in
  the A4 plan. Name lengths are A4's `WORKOUT_NAME_MAX = 30` and `PROGRAM_NAME_MAX = 60` unless d2
  changes them.
- **Copy to program** (step 10b) writes an independent workout. Its provenance is
  `copied_from_workout_id` (identity) plus `copied_from_program_name`, nullable text **frozen at copy
  time**, and the copy's own `created_at`. The line "Copied from Family program · 14 Nov" reads the
  frozen name, so renaming or purging the source never changes it, as in the prototype _(maintainer,
  2026-11-15)_.
- **`session_type` for a template session** is d2's to settle. Recommendation: one fixed type, so
  `DAY_ROLE_TO_SESSION_TYPE` stays the fallback for the ten built-ins.

**3. The week template, `block_day_workouts`: authorized**, with three corrections to Amendment 1's
shape:

- the slot key is **partial**: `UNIQUE (block_id, weekday, idx) WHERE deleted_at IS NULL`, like
  every slot key in the schema, so a removed slot frees its place;
- `workout_id` is a composite FK `(workout_id, block_id) → workouts(id, block_id)`, so one block's
  week can't point at another block's workout;
- **a workout appears at most once per weekday:** partial `UNIQUE (block_id, weekday, workout_id)`.
  That keeps one session per workout per day (§6). Doing the same work twice in a day takes a copy
  ("Push-ups (evening)"). _(Maintainer, 2026-11-15: the prototype allowed a repeat; the week editor
  will instead not offer a workout already on that day.)_

`weekday` is pinned with `assertCheckCoversIntConst`, per SCHED-1's correction, not
`assertCheckCoversConst`, which reads quoted tokens only. `idx` is an `integer`, 0-based, with
`CHECK (idx >= 0)`. `label` is nullable text with a shared length const. How labels order workouts
across programs on Today is d2's call; the prototype used a fixed time-of-day order, then the
athlete's program order.

**4. `prescriptions`: expand only. No backfill, and no contract step.**

- **`workout_id`:** nullable, an FK with a covering index, as part of the composite FK
  `(workout_id, block_id) → workouts(id, block_id)`. `prescriptions.block_id` stays NOT NULL, and the
  composite FK makes it equal the workout's block. **This departs from ADR 0003 §4**, which chose a
  writer plus `db:verify` over a one-off composite FK. Here it is not a one-off (§3 needs the same
  key), and a mismatch would corrupt movement ownership, whose audit joins `prescriptions.block_id`.
  MATCH SIMPLE skips legacy rows, whose `workout_id` is NULL.
- **`day_role` drops `NOT NULL`**, replaced by `CHECK (num_nonnulls(day_role, workout_id) = 1)`. It
  needs `-- squawk-ignore ban-drop-not-null` on the line directly above it (see the arc paragraph
  below). The existing `day_role` CHECK is unchanged: a NULL passes it, and every non-null value
  still matches `DAY_ROLES`. **A template block's prescriptions all have `day_role` NULL** (writer,
  plus `db:verify`).
- **A new slot key:** partial `UNIQUE (workout_id, idx) WHERE workout_id IS NOT NULL AND deleted_at
IS NULL`. The old `(block_id, day_role, idx)` index stays; NULLs are distinct, so it never fires on
  template rows.
- **Additive nullable columns:**
  - `notes`, the author's instructions: the name `program_blocks.notes` and spec §4 already use,
    bounded by `FREE_TEXT_NOTE_MAX` unless d2 argues otherwise;
  - **`rest_after`**, nullable text, read only on a superset group's **last** prescription: the
    prototype's "Rest after each round" ("90 s after each round"). It is separate from `notes`,
    because the last item of a group has its own instructions too;
  - **superset grouping**, named as the log side and spec §4 name it (`superset_label`,
    `superset_order`), with the log side's pairing CHECK. The log inherits it as ADR 0003's
    `supersets` row.
- **Typed prescribed values** (Duration, Time per set, Distance, Count with its unit): **authorized;
  d2 sets the shape.** ADR 0004's superseding note moved performed quantities into rows
  (`entry_set_quantities`, keyed by `QUANTITY_SLOT_CODES`, with composite FKs to `quantity_slots` and
  `units`), after fixed columns overflowed on the second real program. **Recommendation: a
  `prescription_quantities` child that mirrors it**, with a min and max for a range, so step 11b's ✓
  copies rows to rows. Columns on `prescriptions` need a written reason. Either way, every unit is
  FK'd as `(unit, dimension)` (ADR 0004 §4–6).
- **Legacy rows keep `day_role` indefinitely.** The six-PR destructive arc below stays unauthorized.

**4b. How constraints land on live tables.** The FKs on `prescriptions` and `sessions`, the XOR
CHECK and `program_blocks_kind_check` are added to existing tables. Each step's plan picks one of
two routes:

- **NOT VALID, then a VALIDATE PR**, the 0015/0016 precedent (AGENTS.md's default); or
- **the same PR with Squawk ignores** and migration 0013's small-table justification in the header,
  only for tables small enough that the scan holds its lock briefly. No migration in the repo has used
  the `adding-foreign-key-constraint` ignore yet, so the first one says so.

The new partial UNIQUE indexes on `prescriptions`, `sessions` and `program_assignments` cover
all-NULL predicates at creation, so building them without `CONCURRENTLY` is brief; each header says
so.

**5. `program_blocks.client_id`:** UUIDv7, nullable (seeded and legacy blocks have none; the
docblock says so), `UNIQUE (household_id, client_id)` (§2).

**6. Sessions record their workout**: the "separate column and its own decision" decision 3 asked
for.

- `sessions.workout_id` (nullable FK, `ON DELETE SET NULL`, covering index) is **identity**, for
  MOT-1's swap and verdict. Nothing displays through it. It must name a workout **in the session
  profile's household** (writer, plus a `db:verify` assertion in the style of the
  `movement-ownership` audit, since `sessions` has no `household_id`).
- `sessions.workout_name` (nullable text) is the **display, frozen at log time**, so a rename never
  rewrites history. `sessions.day_role` stays NULL on template sessions.
- **The append arbiter:** partial `UNIQUE (profile_id, activity_date, workout_id) WHERE workout_id IS
NOT NULL AND deleted_at IS NULL`. Step 11b appends later sets to the workout's session that day.
  Without it, two first-row writes or an offline replay create twin sessions. **The writer must infer
  this arbiter**: today's insert targets only `client_id` (`writers/strength-session.ts`), so 11b
  uses a bare `ON CONFLICT DO NOTHING` and re-selects by (profile, day, workout), the bodyweight
  writer's pattern, repeating the predicate where a target is named (`docs/lessons.md`).
- **An inherited superset row** gets the same treatment. `supersets` has only `session_id`, a
  free-text `label` and `client_id` today, so this authorizes a nullable `supersets.prescription_group`
  (the prescription's `superset_label`) with partial `UNIQUE (session_id, prescription_group) WHERE
prescription_group IS NOT NULL AND deleted_at IS NULL`. Entries need no arbiter, because each row
  write carries its own `client_id`.

**7. Assignments (SCHED-1's two tables): authorized as in the body, with these changes.**

- **Several open assignments per athlete**, on different template blocks. "At most one open
  assignment per (profile, block)" stays.
- **`program_assignments.idx`** (integer, 0-based, `CHECK (idx >= 0)`) is the athlete's own program
  order, with partial `UNIQUE (profile_id, idx) WHERE active_to IS NULL AND deleted_at IS NULL`.
  - A new assignment defaults to its block's place in the household's Programs list, which is
    **creation order (`program_blocks.id`)**. Reordering that list is Beta 1.
  - Inserts, reopens and reorders all go through **one shifted-band writer**, the design in V1-22 W1
    (`docs/plans/v1-22-program-editor.md`), shared with §3's and §4's slot keys. It isn't built yet.
  - Take off frees the `idx` on the program's last day, so Today orders by `(idx, id)`.
    ⚠️ _Amendment 5 (2026-11-18) changes this to `(rank, idx, id)`: a program ending today goes last._
- ⚠️ _Amendment 4 adds two cases to the next paragraph: a start dated today, and reopening._
- **Take off** sets `active_to` to today, ending the program after today. `active_to` is the
  **inclusive last day** (the prototype stores the exclusive day after; the meaning is the same). An assignment that hasn't
  started is soft-deleted instead. Logged days keep their frozen workout.
- **FAM-1 writes all seven weekday rows.** An athlete's own days stay ASSIGN-1 (Beta 1).
- **Doing someone else's workout today** creates no assignment row; the session records the
  `workout_id` it performed (§6).

**8. Deletion and the household's data.** Every new table and pointer enters the erasure path
**in the step that creates it**, or a household delete fails on `23503` and rolls back: the defect
class AUTH-1 1b and TEN-2a already hit.

- **The runbook's household delete order** (`docs/runbooks.md`): after `prescriptions` and before
  `program_blocks`, in this order: weekday rows, `program_assignments`, `block_day_workouts`,
  `workouts`. Assignments reference both the block and the profile, and the runbook deletes blocks
  before profiles, so they go before blocks. The week references workouts through its composite FK, so
  it goes before them. The step-3 pre-flight also checks for another household's session or copy
  pointing at this household's workouts, because `SET NULL` would otherwise rewrite that row
  silently.
- **Deleting one athlete** (PROF-1c) removes their weekday rows, then their `program_assignments`.
- **`db:verify`'s erase proof** seeds a row in each new table.
- **ADR 0008's purge:** purging a workout purges its prescriptions and week slots first, because
  those FKs are NO ACTION. Its copies and sessions keep their rows, with the pointer set to NULL
  (`ON DELETE SET NULL`); sessions keep `workout_name`, and copies keep `copied_from_program_name`.
- **Both workout pointers stay inside one household** (§2, §6). Crossing households is the club
  pilot's, with its own decision.
- **`program_assignments` and a minor's session workout are personal data**, not household config:
  which child is on which program, from when. Each step adds its data-inventory row.
- **The export (step 14) carries `workout_name`, never an internal id**, and updates the privacy
  notice's export paragraph in the same PR.

**9. Still unauthorized:** the rotation anchor and slot list (FAM-1's programs don't rotate); the
destructive `workouts` arc; the MOT-1 tables (see decision 5's ⚠️ note); anything for
`routine_config`.

**10. Proofs owed for Amendment 2**, beside the table below:

- **blocks:** `kind`'s CHECK pinned to `BLOCK_KINDS`; the seed lands `legacy` and the writer
  `template`; every legacy read is byte-identical with a template block present, and
  `programDayRows` never returns one; an assignment to a legacy block is refused and flagged;
- **slots:** the XOR CHECK rejects both and neither; each slot key rejects a duplicate and a
  soft-deleted row frees it; a workout appears once per weekday; the old index accepts several
  template rows at one `idx`;
- **cross-parent:** the composite FKs reject a workout from another block, in prescriptions and in
  the week; a session or copy pointing at another household's workout is flagged; a workout on a
  legacy block, or a template prescription with a `day_role`, is refused and flagged;
- **identity:** each scoped `client_id` rejects a duplicate in its scope and accepts the same id in
  another; a soft-deleted holder still blocks;
- **append:** the session arbiter, and the superset arbiter, each reject a twin;
- **assignments:** two open programs on different blocks are accepted, on one block rejected; two
  open at one `idx` rejected;
- **erasure:** the household delete and the per-athlete erasure commit with a row in every new table.

### Amendment 3 (2026-11-15): a logged row names its prescription

Found by the [FAM-1 plan](../plans/fam-1-family-program.md)'s panel (d2, round 1): four of six
lenses showed that a row logged from a template workout cannot be tied back to what it was logged
against. `entries` has no prescription column, an item may appear twice in a workout (warm-up and
working), and Today logs **one row per ✓**, so set-by-set writes had no arbiter (twin rows on an
offline replay) and un-ticking one set would hide the whole item. Draft 1's fix, reading a workout
"as of" its session's start by never updating prescriptions in place, failed on the server's clock
(an offline ✓ synced after an edit vanished from its own day) and on ADR 0008's purge.

**Authorized, additive, on `entries`:**

- `prescription_id`: nullable, an FK to `prescriptions` **`ON DELETE SET NULL`** with a covering
  index. Set only on rows logged from a template workout. It must name a prescription **in the entry
  profile's household at write time** (writer, plus a `db:verify` audit in the style of §6's).
- `prescription_set`: nullable `integer`, `CHECK (prescription_set >= 1)`, the 1-based set row.
- **The row arbiter:** partial `UNIQUE (session_id, prescription_id, prescription_set) WHERE
prescription_id IS NOT NULL AND deleted_at IS NULL`. A second device's ✓ on the same row returns the
  first; a hidden row frees its place.
- `CHECK (prescription_id IS NULL OR prescription_set IS NOT NULL)`: a linked row names its set. It is
  one-way on purpose: a purge's `ON DELETE SET NULL` clears only `prescription_id`, and a
  both-or-neither CHECK would roll the purge back (d2 re-review). A leftover set number is harmless,
  because the arbiter is partial on `prescription_id IS NOT NULL`.
- `CHECK (prescription_id IS NULL OR session_id IS NOT NULL)`: a linked row has a session, so the
  arbiter always applies (NULLs are distinct in a unique index).

**Also authorized (d2 gap review, 2026-11-15):**

- **`uq_entries_superset_order` is recreated** as `UNIQUE (superset_id, superset_order) WHERE deleted_at
IS NULL AND prescription_set IS NULL`. Today it allows one live entry per place in a superset
  (`schema.ts:354`); with one entry per ✓ row, every set of a superset member holds the same place, so a
  second set would fail. A linked row is kept unique by the row arbiter above; unlinked rows keep
  today's rule. The predicate is on `prescription_set`, which a purge never clears; on
  `prescription_id` it would fail the purge, because `SET NULL` would drop two logged sets of one
  member into the index together.
- **`prescriptions.client_id`**: nullable UUIDv7 (legacy and seeded rows have none; a template row
  always has one, writer plus `db:verify`), with `UNIQUE (workout_id, client_id)`, non-partial like
  every `client_id`. The builder's save names each item by it, so a save matches rows whatever their
  order, a reorder never detaches a logged row from its prescription, and a replayed save adds nothing.
  This revises the body's "config → no `client_id`" for template prescriptions only.

**What this changes in Amendment 2:**

- **§6's "entries need no arbiter, because each row write carries its own `client_id`"** is
  superseded: a `client_id` stops a replay, not a second device. The row arbiter above does.
- **"Logged days keep their frozen workout" (§7)** is met per row: each entry keeps its
  `prescribed_snapshot` (ADR 0005 decision 5) and its prescription; the session keeps `workout_name`.
  The program writer edits prescriptions **in place**; nothing is versioned. A purged prescription
  leaves its entries with the snapshot and `prescription_id` NULL.
- **§8, erasure:** entries are deleted before `prescriptions` already, so the order is unchanged; the
  runbook's pre-flight also checks for another household's entry pointing at this household's
  prescriptions.
- **§1's `BLOCK_KINDS`** is named `PROGRAM_BLOCK_KINDS` in code (the short name is taken,
  `apps/web/lib/privacy/notice-model.ts:46`). **§2's `RESERVED_PROGRAM_SLUGS`** was never built and is
  not needed: a template block's slug takes a `-2`, `-3`… suffix on a household collision (d2, D9).
- **§10, proofs:** the arbiter rejects a twin ✓ and frees a hidden row's place; a linked row without
  a set or a session is refused; two sets of one superset member commit, and purging their prescription commits; a `client_id` is
  unique in its workout and a replayed save adds nothing;
  a cross-household prescription is flagged; purging a prescription that has a logged entry commits,
  with the pointer set to NULL and the snapshot kept, against the real CHECKs.

**Where it lands:** FAM-1 step 4a-ii, with the log side's other columns. The lock and route follow
§4b's small-table route (`entries` is small); the header says so.

### Amendment 4 (2026-11-16): same-day Put on and Take off

Decided by the maintainer on 2026-11-16, from the review of FAM-1's Copy and Put-on dialogs; the
plan carries it in rows 6c and 6d, and the contract in `takeOffSchema` and `assignDraftSchema`
(`packages/shared/src/program/program-shapes.ts`). It changes Amendment 2's "Take off" paragraph.

- **Take off also removes a start dated today**, when that athlete has no live row logged today in a
  workout of the program. A row ticked and un-ticked does not count. Before, only a start that had
  not begun was removed.
- **Put on reopens an assignment whose last day is today**: `active_to` is cleared on the same row,
  so the athlete has one stretch with no gap. The row takes its place in the athlete's program order
  again through the same writer that inserts and reorders use, because Take off freed that place and
  another Put on may have taken it since.
- **Unchanged:** `active_to` is the inclusive last day; logged days keep their frozen workout; at
  most one open assignment per athlete and program.

### Amendment 5 (2026-11-18): the day's program order puts a program ending today last

Decided by the maintainer on 2026-11-18: _"Lane E can proceed with the fix from adr0007"_ (relayed by
the FAM-1 board), choosing option (a) of lane E's question. It changes Amendment 2's line "Take off
frees the `idx` on the program's last day, so Today orders by `(idx, id)`".

- **Today orders the current programs `(rank, idx, id)`.** Rank 0 is a program that stays: its row
  is open, or starts later. Rank 1 is a program ending today. So every program that stays comes first,
  in its own `idx` order, and the ones ending today come after, among themselves by their old place
  (`idx`, then id; their rows no longer move).
- **Why:** a Put on compacts the OPEN rows' `idx` (Amendment 4's "another Put on may have taken it
  since"), and a row closing today keeps its number, so the two can tie. Under `(idx, id)` an unrelated
  Put on could then swap two programs on the day page. Ranked first, the order no longer depends on the
  way ids compare with the compacted `idx`. Found in lane P's review of FAM-1 6c-i (#588).
- **Visible effect:** a program taken off today goes after every program that stays, in the list for
  today and for any day viewed today (the page orders by today's `currentPrograms`).
- **Unchanged:** Amendment 4's compaction; the order of programs since left (`(idx, id)` among
  themselves, after the current ones).
- **Reordering** (decided under the maintainer's overnight delegation, 2026-11-18, by the roadmap
  thread; the maintainer may overturn it): since no order can move a program ending today above one
  that stays, the reorder dialog lists the ones ending today below the movable ones, with no arrows,
  counts only the movable ones for "N of M", and shows the Reorder button only when two or more stay.
  `ProgramOrder` stays a permutation of `currentPrograms`, and the writer keeps taking it.

### Amendment 6 (2026-11-30): an athlete's weekdays are dated, and a move is a stored fact

Proposed by [BETA1-G1](../plan.md#beta1-g1) chunk 0, as step 0b-i of
[its plan](../plans/beta1-g1-chunk-0-contract.md). It records as rules of this model what the
signed-off spec decides in
[§ Workout occurrences](../specs/beta-1-g1-first-invited-family.md#workout-occurrences-k14) and
[§ The way back](../specs/beta-1-g1-first-invited-family.md#the-way-back-server-side-undo-left-g1),
with the dated weekday rows of its K7. It says nothing they do not, but for one later maintainer
decision, dated in point 8. The spec keeps the detail:
each constant's value, the order a move checks its refusals in, and the cases (`RG…`). Nothing is
stored by this amendment. The migrations are BETA1-G1 chunk 1's, each with its own plan.

It changes **decision 1**, where a weekday row held for the whole assignment and a workout was due
only on its weekday, and **decision 5**, on when a verdict is final. Each carries a ⚠️ pointer here.
Below, W is one workout of a program an athlete is on, D is a day, and **home** is the day an
occurrence was first due.

**1. An athlete's weekday rows are dated.** A row of `program_assignment_weekdays` says the athlete
is on the program on that weekday **for a period**. So a past day's list never changes when the
days do.

- **The period** is `effective_from`, the first day the row holds for, and `effective_to`, the
  last: inclusive, and NULL while the row is open. Both are declared local dates. A CHECK keeps
  `effective_to >= effective_from`.
- **Change days applies from today,** unless a set of that program is already logged today for that
  athlete, when it applies from tomorrow. That day is the change's effective day.
  ⚠️ _Amendment 9 (point 1): another workout picked for today does the same._
- **Adding a weekday opens a new row from the effective day.** It never revives a closed or
  soft-deleted row, so the change that closed a row keeps its stamp on it (point 7).
- **Dropping a weekday closes its row on the day before the effective day.** A row that has not
  started by then, whose `effective_from` is on or after the effective day, is soft-deleted and
  never closed, because a row cannot end before it starts. That covers a weekday added and dropped
  on one day.
- **The key** is `(assignment_id, weekday, effective_from)` among live rows
  (`uq_program_assignment_weekdays_period`), on the table's own columns only.
- **No two live rows of one assignment and weekday cover the same day.** Adjacent periods are
  accepted, and a soft-deleted row is exempt. What holds the rule in the database depends on a probe
  that chunk 1's plan runs: whether `btree_gist` loads in `db:verify`'s PGlite, in `e2e:local` and
  in the CI service.
  - **If the probe passes,** an EXCLUDE constraint holds it. The extension gets a migration of its
    own and the constraint another, writers map `23P01`, and a `db:verify` proof reads the
    constraint's definition, because `schema.ts` and the drift guard cannot hold it.
  - **If it does not,** the unique key above refuses two rows with one start, and a `db:verify`
    overlap invariant with a concurrent case on a real Postgres covers the rest.

  The rule is the same either way.

- **`assignmentDueOn` stays weekday-only.** It says whether the athlete is on the program that
  day, and now reads the period. It does not decide whether a workout is due: that is
  `workoutDueOn` (point 4), which the resolver and the ✓ check both use for a workout's
  eligibility, so the page and the ✓ agree.

**2. A move is a stored fact, keyed by its occurrence.**

- **A workout occurrence** is `(profile, assignment, workout, first_due_day)`.
- **A move** is a row of a new household-scoped table, `workout_moves`. It holds the occurrence,
  the day it moved from (`from_day`), the day it moved to (`to_day`), an optional reason, who moved
  it and when. A move is not a weekday change, and it rewrites nothing on the schedule.
- **A reason is optional on every move.** It is a label on the old day until `MOT-1` reads it.
- **A move is not an excusal record.** It says where an occurrence is due, and nothing about
  whether a day was excused (point 8).
- **The key** is unique on `(profile, assignment, workout, first_due_day) WHERE superseded_at IS
NULL AND cleared_at IS NULL`, and every `ON CONFLICT` repeats the predicate. A `db:verify`
  invariant checks that a move's profile is its assignment's profile.

**3. The fold: one occurrence has at most one active destination.** The rows of one occurrence are
a chain. At most one is active (`superseded_at IS NULL AND cleared_at IS NULL`). Every other row
names the change that superseded it, or carries a move home's marker.
[architecture.md §2j](../architecture.md#2j-the-fold-where-a-moved-workout-is-due-beta1-g1) draws
the states.

- **A first move** inserts one active row. Its `from_day` is home.
- **A second move,** to a day that is not home, supersedes the active row (`superseded_at`,
  `superseded_by_change_id`) and inserts a new active one, whose `from_day` is the old destination.
  Each row keeps its own reason, and the source day shows the active row's.
- **A move home** marks every row of the occurrence that has no `cleared_at` yet, superseded rows
  included: `cleared_at`, and the move home's `clientId` as `cleared_by_client_id`. It clears each
  one's reason and `moved_by`. It never overwrites a `cleared_at` a row already has, so an earlier
  move home is still recognised by its own id. The occurrence is due at home again. _(Reworded 2026-12-09, Beta 1 chunk 0 PR 11: a
  superseded row can be cleared too, so the test is the column, not "a marker"; chunk 1's migration
  (c) drops `workout_moves_one_marker_check`, which forbade a superseded row to carry `cleared_at`.)_
- **A cleared row counts for nothing.** It takes no occurrence away from its source day, no day
  reads "Moved to …" from it, and the cap does not count it.
- **A move to the day the occurrence is already on** writes nothing and answers success.
  `already_on_day` is for a day that holds the workout as another occurrence.
- **Home may be a past day only for a move home,** and only inside `MISSED_MOVE_WINDOW_DAYS` of
  today, counted from the first due day. It restores the day the occurrence was missed on and
  changes nothing else there. Past the window it answers `out_of_window`. Any other move to a past
  day is `past_day`.
- **A move home never leaves W due on no day.** Home must still be regularly due for W: the
  assignment covers the day, W is live, the athlete's weekday period covers the day, and the week
  layout has W on that weekday. That is home's regular schedule, ignoring W's own displacement. It
  is not the full `workoutDueOn` (point 4), which is false at home until the chain is cleared.
  Otherwise the move home answers `not_scheduled` and writes nothing.
- **The cap,** `MAX_MOVED_ONTO_DAY`, counts active moved destinations per athlete, across programs,
  as they stand after the write. A move home adds none, so it is never `limit_reached`.
- **A logged set on the destination, live or un-ticked, freezes the chain.** A further move or a
  move home answers `started`.
- **Two concurrent moves of one occurrence** are serialized by the profile lock (point 6), and the
  later one supersedes the earlier.

**4. Due is decided per workout, at read time,** so no move is ever cancelled eagerly.
**`workoutDueOn(profile, W, D)`** is true when the assignment is on D (its period covers D), and W
is live in the program, and either:

- **the regular branch:** the athlete's weekday period covers D, the program's week has W on D's
  weekday, and no active move has taken this occurrence away from D (a cleared row takes nothing
  away); **or**
- **the move branch:** an active move of W lands on D.

**Both branches carry the live-parent conjuncts.** The move branch reads only the move, the
assignment's period and whether W is live. It reads neither the week layout nor the athlete's
weekdays.

- **A source day keeps "Moved to …" for as long as its move stands.** Only a move home removes a
  move, and it needs an unlogged destination.
- A workout removed from the program, or an assignment taken off, stops an **unlogged** moved
  occurrence being due. Nothing is rewritten.
- **If W becomes regularly due on D while a move already lands it there:** Change days refuses that
  one change (`already_on_day`); a program edit (`saveWeek`) is not refused, and D lists W once.
- **Who calls it:** the resolver, the ✓, un-tick and amend checks, and `isScheduledOn`, which gains
  the profile. A re-tick is checked as a ✓ is, because it puts a logged set back on that day.

⚠️ _Amendment 7 (point 2) adds two branches: a rotation, inside the regular branch, and a live
replacement. `workoutDueOn` stays the one function._
⚠️ _Amendment 8 (point 7) changes "Change days refuses that one change … D lists W once": two versions
that differ are both offered, the athlete picks one, and Change days no longer refuses._

**5. A later edit never invalidates a logged destination.** Once a set is logged on a move's
destination:

- **the move stands:** it cannot be superseded or moved home (`started`);
- **the day stays due:** a program edit or Change days cannot turn it `not_scheduled`, because the
  move branch reads neither. Take off ends the period on today or later, so a logged destination
  stays inside it;
- **its sets stay readable:** the resolver lists a logged workout whatever happened to its plan
  since;
- **its sets stay amendable as on any due day:** un-tick and Change are accepted inside the
  writable window.

**One exception: the workout itself is removed from the program afterwards.** A change to the
athlete's weekdays or to the week layout never invalidates a logged destination, as above. Removing
W is different, and keeps the refusals it has today: an un-tick or a Change then answers as it does
today on a regularly due day (`not_scheduled` or `program_changed`, in `amendRow`'s order). The
sets stay readable.

`db:verify` proves that no move was superseded or cleared while its destination held a logged set,
live or hidden.

**6. One lock domain, the athlete's profile row, taken in two modes.**

- **A schedule write** (Put on, Take off, Change days, Move day) takes it exclusively, with
  `lockAthletes` (`FOR NO KEY UPDATE` today, which a `FOR SHARE` waits on), then the assignment, in
  that order.
- **A logging write** (✓, un-tick, re-tick, Change) takes it `FOR SHARE` first, then calls
  `workoutDueOn`, then takes its entry locks as today. Two ✓s do not wait on each other.
- **So a ✓ and a schedule write for one athlete never interleave.** A ✓ cannot land on a
  destination a move is taking away, and a move's `started` check sees every ✓ that committed
  before it.
- **A program edit is outside the domain,** because it belongs to no one athlete. Point 5 is what
  makes that safe: a set that landed stays valid.
  ⚠️ _Superseded by Amendment 7 (point 5): a program edit locks the program, then the athletes whose
  days it must capture._

**7. The way back is the same write, sent again. No schedule change has an Undo.**

- **From a move: Move day again.** Move back is a plain move to that move's `from_day`, with a
  `clientId` of its own, and it faces every rule a move faces. When `from_day` is home it is a move
  home, and the chain is cleared. Otherwise it is one more move, which supersedes.
- **From Change days: Change days again,** an ordinary change with its own `clientId` and its own
  effective day.
- **Put on and Take off** keep the same-day inverses of Amendment 4. They add no new state.
- **Each schedule write carries a client UUIDv7 `change_id`, its `clientId`, stamped on the rows it
  writes:** `opened_by_change_id` and `closed_by_change_id` on weekday rows; `change_id` and
  `superseded_by_change_id` on moves; a move home's as `cleared_by_client_id`.
- **A stamp is an idempotency key and nothing else.** No rule reads the time inside one or compares
  two for order, so there is no "latest change" and no expiry, and a device's clock cannot change
  an answer. It is validated as any new `clientId` is, it is a plain UUID column with no foreign
  key, and a later change never erases it. What a replay answers from it is
  [ADR 0010](./0010-api-transports.md)'s Delta of the same date.
- **The purge.** The next schedule write for that athlete hard-deletes cleared moves and
  soft-deleted weekday rows older than 48 hours.

**8. When a verdict is final (decision 5).** Decision 5 freezes a verdict once it is written. A
day's due set can now change after the day has closed, so this amendment records **one invariant,
and no mechanism:**

> No verdict is final while any schedule write the window still allows could change that day's due
> set.

- **It runs both ways:** a move away from the day, and a move home onto it.
- **The snapshot is told apart from the final verdict.** The snapshot of a day's due set is taken
  at close, or before an edit, as decision 5 has it. The final verdict is the judgement that no
  longer changes. Decision 5's frozen-verdict rule is superseded only as far as the invariant needs.
- **An excused day still requires a reason.** Decision 5's rule is kept, for actual excusals, until
  `MOT-1` amends it.
- **A move is not itself an excusal record,** with a reason or without one. _(maintainer,
  2026-12-01): a move isn't an excuse; the day it left has nothing due, which is neutral._ How move
  facts feed a verdict is `MOT-1`'s decision.
  ⚠️ _Amendment 7 (point 4): that day is neutral under the schedule-based policy only. Amendment 7
  (point 3) is the settle mechanism this point leaves to `MOT-1`._
- **Left to `MOT-1`, with the streak policy:** when a day's due set is snapshotted, and whether the
  outcome is settled later, or settled and then replaced, keeping a trace.
- **Why no number is fixed here:** settling every day late would leave its due set open to a
  program edit for that whole time, because a program's week layout is undated, and decision 5
  settles a closed day before an edit to stop exactly that.
- G1 stores no verdict, so no G1 code depends on the choice.

**9. Across G2's first day.** G2's streaks count from the day G2 ships, and no past day is
reconstructed _(maintainer, 2026-11-30)_. An occurrence first due before that day can be moved onto
it, or onto a later day, and completed there.

- **What is kept:** the move row keeps `first_due_day`, `from_day` and `to_day`, and the occurrence
  keeps its key. Nothing is rewritten when G2 ships.
- **The completion counts as activity on its destination day,** the declared local date of its
  session.
- **No verdict is made up for a day before G2's first day.** The source day gets none, so it is
  neither a miss nor an excuse, and the athlete is not penalized for it.
- **How that completion counts toward a schedule-based streak is `MOT-1`'s decision.** G1 only
  keeps the facts it needs.
- **Declared local dates are authoritative:** a session's `activity_date`, a move's days and the
  effective days. G2 never recomputes them from a newly stored zone.

**What this amendment does not decide:** `MOT-1`'s settle mechanism, and how move facts feed a
verdict (⚠️ _both decided by Amendment 7, points 3 and 4_); whether moves join the export (they stay out of G1's, and that is decided under `MOT-1`
before streaks ship); the rules a later out-of-order transport needs, which are ADR 0010's; a
stored time zone; the outcome of the probe in point 1.

**Signature.**

_Signed: the maintainer, 2026-12-01 (by merging PR #866)._

### Amendment 7 (2026-12-23): rotation by scheduled days, capture and settle, and two more branches of due

Proposed by [BETA1-G2](../plan.md#beta1-g2) chunk F0, as PR 1 of
[its plan](../plans/beta1-g2-f0-contract.md). It records as rules of this model what the approved spec
decides in [§ The streak contract](../specs/beta-1-g2-three-to-five-groups.md#the-streak-contract),
[§ Rotation](../specs/beta-1-g2-three-to-five-groups.md#rotation) and
[Delta 1](../specs/beta-1-g2-three-to-five-groups.md#delta-1-2026-12-23-details-settled-before-the-freeze),
with the maintainer's decisions there
([D2, D4, D6, D11 and D24](../specs/beta-1-g2-three-to-five-groups.md#decisions-already-made)). It says
nothing the spec does not. The spec keeps the detail: each constant's value, the verdict's ten lines,
the shapes and refusal words, and the cases (`ST…`, `PG…`, the vectors). Nothing is stored by this
amendment. The tables are G2's slices', each with its own plan.

It changes **decision 2**, **decision 5** and the 2026-11-14 notes under it, and Amendment 6's
**points 4, 6 and 8**. Each carries a ⚠️ pointer here. **Where this amendment and an earlier one
disagree, this one wins**, as an amendment wins over the body. Below, W is a workout, D a day, and an
**ended day** is one before the athlete's today.

**1. Rotation counts scheduled days, from a dated place per assignment** _(maintainer, 2026-12-16,
D11)_. It replaces decision 2's single anchor indexed by calendar days, and the 2026-09-24 override
that decision kept.

- **A program is `fixed_week` or `rotation`.** `fixed_week` is Amendment 1's week template and stays
  the default. A rotation is an ordered list of **slots**. A slot has its own id and names a workout of
  the same program, so one workout may fill several slots.
- **The place belongs to the assignment, not the block.** An **anchor** is a dated row
  `(assignment, from day, slot)`. A day uses the newest anchor on or before it. Its slot is the
  anchor's, moved on by the number of days in between that the athlete's dated weekday rows
  (Amendment 6, point 1) cover, wrapping round. So a day the athlete is not on the program no longer
  moves the rotation on, and athletes on one program may be on different workouts. Every screen names
  the athlete's own.
- **Nothing an athlete does moves it.** Skips, moves, excusals, extras and replacements are not inputs.
  It counts scheduled days, never completed ones, so it is not the session-indexed rotation decision 2
  set aside.
- **A new assignment** starts at the first slot, or at one the person picks. A `fixed_week` program
  switched to `rotation` anchors each of its assignments at the first slot.
- **An edit never changes what a past day had,** which is ADR 0005 decision 7's "stable list". Changing
  the athlete's weekdays or the list writes a new anchor on the first scheduled day with nothing logged.
  It takes the slot after the latest one already due, started or moved, so a workout moved out of the
  old week is not asked for twice; if that slot was removed, the next surviving one in the old order. A
  today with anything logged keeps its slot: the same write first anchors today on the slot it had. A
  removed slot keeps its row while an anchor names it.
  ⚠️ _Amendment 9 (point 1): another workout picked for today keeps it too._
- **An empty list schedules nothing,** and saving one is refused as `invalid`.
- **Two slots with the same workout, or two assignments, are two occurrences.** Amendment 6's
  occurrence key is unchanged. After a list or weekday edit, a pending move whose first due day no
  longer matches keeps its destination, as for any program edit; moving it home answers `not_scheduled`.
- **There is no second resolver.** Rotation is a new branch of `regularlyDueOn`, fed by
  `ScheduleFacts`. The day page, the writers, previews, capture and the export all call `occurrencesOn`.

**2. Due gains two branches, and stays one function** (Amendment 6, point 4). `workoutDueOn` is still
the one eligibility function that the resolver and every ✓, un-tick and amend check call. Its regular
branch now also reads a rotation (point 1). That is the first new branch. The second is its own:

- **The replacement branch:** a live replacement names W for this athlete on D. So a ✓ on a
  replacement's rows is accepted.
- **A replacement** is picked for today or yesterday, with any live workout of the group, from a
  program the athlete is on or not. It is due for that athlete on that day only. The original stays on
  the day, marked. While the replacement counts, the original's own rows take no ✓ and answer
  `program_changed`; once it no longer counts, by a cancel or otherwise, they take one again. A replaced
  workout cannot be moved, and a moved one can be replaced where it now is. `replaceWorkout` answers
  `already_on_day` when the workout it picks is on that day in any way.
- **Until its day is captured** (point 3), a replacement counts only while its workout and its program
  have not been removed and the assignment it replaces still covers the day, as a move does under
  Amendment 6, point 4. Archiving is not removing. **Once its day is captured, the captured rows
  stand,** whatever is removed later, because that edit captured the day first.
- **A replacement with a set logged** stands as a logged destination does under Amendment 6, point 5:
  if its workout is then removed, the set and the replacement stay readable, and its other rows take no
  more ✓.

⚠️ _Amendment 8 (points 4, 5 and 7): a practice can stand in; a replacement can be taken off and put back
until the day is official; W standing in and due in its own right is two occurrences._

**3. An ended day is captured, and settled later** (decision 5; Amendment 6, point 8). This is the
mechanism Amendment 6 left to `MOT-1`. Two facts are stored, at two times.

- **Capture** freezes what an ended day asked for before anything can rewrite it: one row per athlete
  and day, **even when nothing was due**, holding whether the day was recognized rest; and one row per
  occurrence, taken when the first of its two days ends, holding its name, whether it counts, and every
  prescribed row with its sets, measure and optional flag. A live replacement's workout is captured
  under the occurrence it stands in for. **A replacement picked or cancelled for a day already captured
  adds or removes those rows in its own write.** Captures begin the day a group's time zone is confirmed.
- **A captured row is never updated** (`ON CONFLICT DO NOTHING`). Two writes change which rows a capture
  holds: a replacement picked or cancelled for a captured day, above; and a move that leaves an
  occurrence with neither of its days ended, which deletes that occurrence's capture, so it is captured
  afresh when a day ends. Moves themselves are not captured. They stay live facts, applied over the
  capture, until the day settles.
- **From then on every consumer reads the capture,** never the program: the verdict, the day page of the day a workout was
  moved to, Move day's list, History and the report. A set is accepted against a captured row even if a later edit
  removed it from the program. Decision 5's snapshot is this capture.
- **Settle** stores the final verdict, on a date that depends on the day's occurrences, not on a fixed
  number of days: `settlesOn(day)` is the later of the day and the latest first due day of the
  occurrences now on it, plus the longer of the missed-move and forgotten-work windows, plus one. A day
  is **settled once that date has come, whether or not its row is stored yet,** and it never opens
  again. That holds Amendment 6's invariant: no schedule write the windows allow can reach a settled
  day.
- **`bringUpToDate(tx, profile, today)`** stores what is due, oldest first: captures for ended days,
  then verdicts for settled ones. It runs before the write in every program, week, rotation, counting,
  optional and archive write; every schedule write (Put on, Take off, Change days, Move day, replace,
  excuse, policy, zone, copy-and-switch); archiving or restoring an athlete, and removing a program,
  workout or item on request; any log, correction, hide, restore or purge on a day older than
  yesterday; and a nightly job, in bounded batches. This keeps decision 5's settle-before-edit.
- **Logging today or yesterday never captures or settles,** so it cannot fail because of either. This
  replaces decision 5's settle-on-write inside the athlete's next log. A fault on an older day refuses
  that write with `retry` and is reported.
- **Reads never write.** A page judges a day from its capture, or from the live program when it has
  none, which is safe because no edit lands without capturing first.
- **One guard holds the list.** One const names the tables and columns that feed a verdict, and a test
  fails when a writer touches one without calling `bringUpToDate`. A second const names the only
  exemptions, the writers that log today and yesterday, and each owes a test that it refuses an older
  day.
- **`settled` is the excusals' word only.** `excuseDays`, `changeExcusal` and `revokeExcusal` answer it.
  Every other write that reaches a past day has a window that shuts before the day can settle, and keeps
  the word it has: `closed_day` for a forgotten set, `out_of_window` for a move, a late set from an
  offline client included. A settled day found behind an open window is a defect: the write rolls back,
  answers `retry` and is reported. **A correction, a delete or a restore is never refused for age;** on a
  settled day its success says so (`dayFinal`). Its rules are ADR 0008's Amendment 3.
- **Repair** of a wrong settled verdict stays an operator correction, as decision 5 has it. It adds a
  new revision beside the old row, with an audit row, and the calendar says the day was corrected.
  There is no in-app control.

⚠️ _Amendment 8 (points 1, 2, 3, 5 and 6) fixes the settle date when the day ends, withdraws the row for
every day and the nightly job, adds targets and today's started workouts to a capture, withdraws "`settled`
is the excusals' word only", and counts a day passed through as one moved away from._

**4. What the 2026-11-14 notes become.** The verdict is one pure function, `judgeDay`, in
`packages/shared/src/streak/`, with golden vectors. Each athlete has one of two policies, schedule-based
(the default) or daily activity _(D4)_. Three of the notes under decision 5 change:

- **"A day with no counting workout due is neutral"** becomes: a day on no program with no activity is
  **missed**, under both policies _(D24)_. Under the schedule-based policy, recognized rest (a day
  with no counting workout regularly due, for an athlete on at least one program that schedules one on some day) is
  not missed: it is neutral, or earned if there was activity.
- **"An adult excuses their own day and a parent a child's"** becomes: only an owner of the group
  excuses a day _(D2)_.
- **"Consider a fixed reason category with optional free text"** becomes: one of five reasons, no free
  text and no health category, seen only by owners _(D6)_. Decision 5's "a reason is required", which
  Amendment 6 kept, stands as one of the five.

Amendment 6 point 8's **"the day a workout was moved off is neutral" now holds under the
schedule-based policy only.** A move is still not an excuse _(D5)_. The spec's
[§ The verdict](../specs/beta-1-g2-three-to-five-groups.md#the-verdict) holds every line.

**5. A program edit takes the lock domain** (Amendment 6, point 6). A program edit is no longer outside
it, because it must capture the days of the athletes it changes. The order is the one `main` already
keeps:

1. the program, `FOR NO KEY UPDATE`;
2. the athletes, in id order, archived ones included: everyone whose assignment to it covers an ended
   day with no capture, counted from the day the group's zone was confirmed, and everyone with a live
   replacement that uses one of its workouts on such a day. Put on needs the program's lock, so nobody
   can be added meanwhile;
3. capture and settle, then the write.

- **An athlete-only write starts at 2.** Amendment 6's two modes stand: a schedule write takes the
  profile row exclusively, and a logging write takes it `FOR SHARE`.
- **A zone change for the household** locks every athlete with no zone of their own, archived ones
  included, in id order, and brings each up to date before it is stored.
- **A membership write** takes the household, then the membership, and no athlete.
- **Each sets the lock timeout and answers `retry`.** The settled check is its own statement after the
  lock, every time. The athlete's today is read inside the lock; if a day at or after it is already
  captured, the action takes the day again and runs once more.

**6. Twelve cases, settled here,** which G2's program slice turns into tests:

| Case                                                                                                                | Answer                                                                   |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| A replacement from a program the athlete is not on                                                                  | Accepted. Due for that athlete on that day only                          |
| Its workout is removed from its program with no set logged, and the day is not captured yet                         | The original is owed again                                               |
| The same, once the day is captured                                                                                  | The captured replacement stands                                          |
| Its program is archived                                                                                             | It stands                                                                |
| A move puts workout W on a day where W already stands in for another                                                | `already_on_day`                                                         |
| A program edit or a change of days makes W due on a day where W already stands in                                   | The day lists W once; its sets count for both                            |
| A rotation holds W twice, and Wednesday's W is moved to Friday, whose own slot is W                                 | `already_on_day`                                                         |
| ✓ on the original's own row while a replacement counts                                                              | `program_changed`; cancel the replacement first                          |
| Its workout is removed from its program with a set already logged                                                   | The set and the replacement stand, and its other rows take no more ✓     |
| A workout is moved past what becomes the last day, by Take off or by archiving, even if put on again on a later day | It is owed nowhere, and the old day stays neutral                        |
| The same, and the athlete is put on again the same day                                                              | The assignment is reopened, and the moved workout is owed on its new day |
| The same, but the start was dated today, so Take off removed it                                                     | A new assignment; the workout is due on its home day                     |

The last three follow from Amendments 4 and 6, with archiving a program ending its assignments as
Take off does. "Neutral" there is under the schedule-based policy, as point 4 has it.

⚠️ _Amendment 8 (point 7) changes the sixth case: D lists both, and W done once counts only for the
workout it replaced._

**What this amendment does not decide:** the shapes, words and constants, which are the spec's and F0's
shape PRs'; the athlete's day and the stored time zone (the spec's
[§ The training day](../specs/beta-1-g2-three-to-five-groups.md#the-training-day), with AGENTS.md's
Time rule changed in the PR that builds it); corrections and deletes at any age, which are
[ADR 0008](./0008-deletion.md)'s Amendment 3 (F0 PR 6); what a replay answers, which is
[ADR 0010](./0010-api-transports.md)'s Delta (F0 PR 7); a third program mode (`BLOCK-1`) and a swap
inside a workout (`SWAP-1`), each additive later as the plan's gate records.

**Signature.**

_Signed: the maintainer, 2026-12-24 (by merging PR #1206)._

### Amendment 8 (2026-12-24): when a day is final, what it keeps, and what can stand in

Proposed by the [G2 spec's Delta 2](../specs/beta-1-g2-three-to-five-groups.md#delta-2-2026-12-24-the-maintainers-later-decisions),
which records the maintainer's decisions of 2026-12-23 and 2026-12-24. Like Amendment 7, it says nothing the spec does
not. The spec keeps the detail: the formula, the vectors (29 to 38) and the cases (ST7, ST20 to ST22, PG5, PG12 and
PG17 to PG21). Nothing is stored by this amendment.

It changes Amendment 6's **point 4**, Amendment 7's **points 2, 3 and 6**, and the 2026-11-14 notes under decision 5.
Each carries a ⚠️ pointer here. **Where this amendment and an earlier one disagree, this one wins.** W is a workout and
D a day, as in Amendment 7.

**1. A day's official date is fixed when the day ends** (Amendment 7, point 3, "Settle"; Delta 2, item 2). `settlesOn(D)`
is no longer read from "the occurrences now on it". It is the later of D and the latest first due day among the
workouts pulled forward onto D and not started when D ended, plus the longer of the two windows, plus one, so never
later than D + 14. A later move does not change it, and a pulled-forward workout that was done gives the usual date. A
day is still settled once its date has come, and Amendment 6's invariant still holds: no schedule write the windows
allow can reach a settled day.

**2. No row for every day, and no nightly job** (Amendment 7, point 3, "Capture" and "`bringUpToDate`"; Delta 2,
item 3). "One row per athlete and day, **even when nothing was due**" and "a nightly job, in bounded batches" are
withdrawn. While nothing destructive has acted, a closed day's facts are worked out from dated facts. Every writer that
would destroy a fact first settles each of its athletes' days whose date has come, then copies the facts of every other
ended day, in its own transaction, through one shared helper. One transaction catches up at most 300 athlete-days; a
longer backlog is worked off first, in batches, inside the same call. The kept facts last as long as the athlete's
training history and go with either erasure. Decision 5's settle-before-edit still holds.

**3. What a capture keeps, and when** (Amendment 7, point 3, "Capture"; Delta 2, items 9 and 10). Beside its sets,
measure and optional flag, each captured row keeps the reps, time, distance and weight as a person wrote them, and
whether each came from the program or from the athlete's own target. An edit that would change a workout already
started today copies that day first, and applies from the next occurrence; a failed copy refuses the edit, never a ✓.
Logging today or yesterday still never captures or settles.

**4. A practice can stand in for a due workout** (Amendment 7, point 2; Delta 2, item 4). A replacement is any live
workout of the group **or a practice**. A practice is named on today or yesterday, before or after it happened, and
counts only with its "this was completed" tick, given today or yesterday, at any length within practice's 10-minute
floor. One practice earns for one workout. This also replaces the 2026-11-14 note "**Practice** keeps the streak only
when nothing counting is due": logged on its own, a practice still earns only when no commitment is left.

**5. A replacement can be taken off, and put back, until the day is official** (Amendment 7, points 2 and 3; Delta 2,
item 5). Choosing one stays today or yesterday. Taking it off is allowed until the day is official, even once its sets
are confirmed; its confirmed work stays as activity, and the original is owed again. Putting the same one back, on the
day the original still sits on and with nothing ticked on the original since, is a new record that names the ended
one, and is allowed until the day is official. ⚠️ _Amendment 9 (point 2) adds a condition._ So:

- **"`settled` is the excusals' word only" is withdrawn.** Taking off and putting back answer it once the day is
  official.
- **A capture loses no row to it.** A captured day keeps the original's rows and a replacement's beside them; taking off
  and putting back change which the day reads. "A replacement picked or cancelled for a day already captured adds or
  removes those rows in its own write" becomes: one picked adds its rows, and none is removed.

**6. A day a moved workout passed through is a day it moved away from** (Amendment 7, point 3; Delta 2, item 6).
"Moved away" no longer means only the first due day. Every day W was moved away from, its first due day or one it
passed through, shows "Moved to …" and counts as moved away, which under the schedule-based policy is neutral. A moved
workout whose days are all still ahead again is planned work again, as Amendment 7 has it, even if an edit had already
copied what an earlier day asked for; a day it passed through keeps its own fact.

**7. One workout on a day twice** (Amendment 6, point 4; Amendment 7, point 6; Delta 2, items 8 and 11).

- **Two versions of W:** Amendment 6's "Change days refuses that one change (`already_on_day`) … and D lists W once"
  becomes: when the two versions match, D lists W once; when they differ, D offers both and the athlete picks one, and
  the one not picked is let go and never counts as missed. A change of days that brings it about is accepted. A move
  straight onto a day that already has W stays `already_on_day`.
- **W standing in, and due in its own right:** Amendment 7's case "The day lists W once; its sets count for both"
  becomes: D lists both, W done once counts for the workout it replaced, and D still asks for W in its own right.
  Whether an occurrence was started is told per occurrence, not per workout and day.

**8. The 2026-11-14 notes brought into line** (Amendment 7, point 4). "**A swap:** someone else's workout replaces a due
counting workout the athlete picks" becomes: an adult of the group picks the replacement, any live workout of the group
or a practice (point 4). "Excused days: … neutral" becomes the outcome `excused`, which neither adds to nor breaks a
streak.

**What this amendment does not decide:** where the pick between two versions is kept, and whether it can change before
a set is logged (⚠️ _Amendment 9, point 3, says both_); the lock order between an edit and a first ✓ (F0);
the action and refusal names (F0's shape PRs). Delta 2's items 12 and 13, a switched-off workout and its replacement
earning nothing and an empty save asking first, change no outcome this record decides.

**Signature.**

_Signed: the maintainer, 2026-12-29 (by merging PR #1265)._

### Amendment 9 (2026-12-29): what the sign-off settled

Proposed by the [G2 spec's Delta 3](../specs/beta-1-g2-three-to-five-groups.md#delta-3-2026-12-29-what-the-prototypes-sign-off-settled),
which records the maintainer's answers of 2026-12-27 and the prototype they signed off on 2026-12-29. It says nothing
the spec does not (PG3, PG16, PG18 and PG22 to PG25), and nothing is built by it. **Where it and an earlier amendment
disagree, this one wins.**

**1. Another workout, or a practice, picked for today keeps today as it is** (Amendment 6, point 1; Amendment 7,
point 1). Both let a change of days, order or mode reach today until a set is logged. A live replacement picked for
today now holds it as a logged set does, and the change applies from tomorrow for that athlete. Otherwise the replacement would stand in for a
workout that is no longer due. One that was taken off doesn't hold it, even with sets in it.

**2. Putting a replacement back needs something still logged in it** (Amendment 8, point 5). With nothing logged, the
person picks it again, today or yesterday. After one is taken off, its unlogged sets take no ✓ and no forgotten set,
unless that workout is due that day in its own right.

**3. The pick between two versions of a workout can change** (Amendment 8, point 7, and what it left open)
until a set of the picked version is logged, for as long as a set can still be added to that day: seven days back. The pick is saved with that first set, on the day's session, and nothing
else is stored _(maintainer, 2026-12-29)_. Until then a reload or another phone shows the choice again.
A cleared day that is restored gets its pick back with its sets
(the spec's Delta 3, item 8).

**Signature.**

_Proposed by the pull request that adds Delta 3; signed by the maintainer by merging it._

### Signature

**Signed by the maintainer by merging PR #402**, with Amendments 1 and 2. FAM-1 steps 4a, 4b and 5
may now be planned and built against them.

**Amendment 4 was signed by the maintainer on 2026-11-16**, having read its three points as written
above.

**Amendments 6 to 9 each carry their own signature line,** at their end.

> **This is the second draft.** The first decided the same five questions and then **authorized five
> new tables and a `DROP COLUMN` on live data** on the strength of them. A five-lens panel found that
> three of those tables have no consumer in the backlog, that the destructive arc is **six PRs rather
> than three** and makes the one feature it claims to unblock unexecutable for the first two of them,
> that four of the draft's single-sourcing guarantees could not be delivered because the helpers they
> name live in the wrong package, and that its headline sequencing dividend contradicted the document
> twice. The review-response log at the bottom records what was accepted and what was pushed back.
>
> **The central correction: deciding a shape and authorizing a migration are different acts.** This
> ADR now does the first for all five questions and the second for **two additive tables only.**

> ⚠️ **Superseded by Amendment 2 §0:** FAM-1 brings this into Beta 0.
>
> **Scope honesty, because it changes how this should be read.**
> [beta-1.md](../milestones/beta-1.md) §3b defers all of this to **after beta** — _"Deferred to a
> scheduling ADR, after beta: RRULE recurrence, rotation as data, `day_role` becoming rows, workout
> creation, and the planned-occurrence row."_ So this unblocks **Beta 1 and later** rows, not the
> Beta 0 critical path. It is wanted because `SCHED-1`, `MOT-1` and `V1-22 A4` cannot be planned
> without it, and because two of its questions close windows quietly if the first implementation
> answers them instead of this document.

## Context

The entire scheduling layer this app has is **43 lines with one exported function**:
`apps/web/lib/programming/day-role-schedule.ts`, whose `resolveDayRole(day)` (`:41-43`) is epoch-day
parity over the whole installation. It carries no household, no athlete and no program.
`docs/tech-debt.md:335-349` records it as debt and names its own promotion trigger.

Everything a schedule would hang off is missing or hardcoded:

- **`program_blocks` has no `profile_id`** (`packages/db/src/schema.ts:629-648`). The only per-athlete
  link is `prescription_targets.profile_id`, which carries loads. The model can say _"both kids do
  this block, at different loads"_ and cannot say _"Athlete One does S&C, Athlete Two doesn't."_
- **No date range anywhere.** Grepped: no `active_from`, `starts_at`, `season` or `effective` column.
  A block is active forever until soft-deleted.
- **Which block answers today is `id DESC LIMIT 1`** among blocks that program the requested
  `day_role` (`packages/db/src/queries/program-day.ts:19-27, 48-62`). That is why V1-22 hard-disables
  block creation, and the query's own docblock names the intended fix: _"An explicit active-block
  marker is the real fix when multi-block authoring lands"_ (`:26`).
- **`routine_config` has no schedule at all** — implicitly every day, so "mobility only on practice
  days" is unrepresentable (`docs/plan.md:1048-1049`).
- **Nothing records what was due.** `MOT-1` has no "due today" to read, and `docs/plan.md:1122-1130`
  states why recomputing it is unacceptable: a program edit re-judges history and the kid's number
  moves for reasons they cannot see.

Four measured facts bound every option below.

1. **There is no date library.** A grep for `date-fns|dayjs|luxon|rrule|temporal` across every
   `package.json` returns nothing. All date math is hand-rolled and dependency-free in
   `apps/web/lib/date.ts` — `localDayIso` (`:49`), `isoDayDiff` (`:108`), `addDays` (`:121`),
   `localWeekStartIso` (`:128`), `localWeekday` (`:143`) — and `isIanaTimeZone` (`:89`) says so out
   loud: _"Dependency-free: the Intl constructor throws."_
2. **⚠️ Every one of those helpers lives in `apps/web`, and no file under `packages/` imports any of
   them.** `grep -rn "T00:00:00Z\|getUTCDay\|86_400_000" packages/` returns zero hits. Dependency
   direction is app → packages, so **any pure resolver placed in `packages/` today can reach none of
   this** — which is decision 1 and 2's largest hidden cost, and the first draft missed it.
3. **There is no scheduled-job infrastructure.** `.github/workflows/` holds five workflows and the
   only `schedule:` trigger is CodeQL's weekly scan (`codeql.yml:23-27`). There is no `vercel.json`,
   so no Vercel cron. Anything that must "run nightly" is net-new infrastructure.
4. **`day_role` is a byte in a byte-faithful contract.** `csvSessionType` emits `sessions.day_role`
   into the CSV's `session_type` column with `_`→`-` and nothing else
   (`packages/shared/src/csv/columns.ts:40-42`); `session_type` is **not** in the quotable set
   (`QUOTABLE = {notes, prescribed}`, `packages/shared/src/csv/row.ts:21`), so a comma in it **throws
   and fails the whole export** (`row.ts:31-41`). `day_role` / `DayRole` appears in **41 files**
   across `apps/` and `packages/`, four of them migrations.

## Decisions

### 1. Recurrence is a weekday SET, as rows. Not RRULE, and `daily` is not a kind

⚠️ **Amended by Amendment 6:** each weekday row carries the period it holds for, so dueness by
weekday also reads that period; and one occurrence of a workout can be moved, as a stored fact, to a
day its weekday does not name.

A schedule says **which days of the week** a program is due, as rows on the assignment row of
decision 4. Dueness is `EXISTS (… WHERE weekday = localWeekday(day))`: a lookup, which is the
property `docs/plan.md:1081-1085` chose it for and the one that keeps `MOT-1` arithmetic-free.

**`daily` is seven rows, not a `schedule_kind` member.** That deletes a discriminant the V1-22 plan
proposed carrying, and makes the live Youth Daily Program and the archived Mon/Wed/Fri block the same
shape with different rows.

⚠️ **The weekday origin is `0 = Sunday … 6 = Saturday`, the `localWeekday` convention, and it must be
stated because this repo holds both.** `localWeekday` is `getUTCDay()` (`date.ts:143-145`), while
`localWeekStartIso` three lines above is Monday-first ISO-8601 to match `ramp_targets.week_start`
(`date.ts:128-131`). A seeder that writes ISO weekdays (`1 = Mon … 7 = Sun`) yields a **silently
one-day-shifted program**: values 1–6 all resolve to the wrong day and only `7` trips a range CHECK.
That is the same class as the bug `localWeekday`'s own docblock names — _"a Monday program would
render on Sunday"_ (`date.ts:134-141`). So the weekday is a **`packages/shared` const**
(`WEEKDAYS` + a zod enum + `z.infer`, the canonical enum home AGENTS.md names), anchored in its
docblock to `localWeekday`, with `CHECK (weekday BETWEEN 0 AND 6)` pinned by
`assertCheckCoversConst` the way both `day_role` CHECKs are (`packages/db/scripts/verify.ts:770`,
called at `:2392` and `:3416`). **Not** a reference table — seven universal values are the
"don't over-abstract" case.

⚠️ **Superseded by Amendment 1:** a block may carry a week template of workouts.

**The assignment schedules a BLOCK, not a workout.** A per-workout schedule would let "Day A on
Mondays, Day B on Thursdays" be expressed with no rotation at all — a third shape that makes
decisions 1 and 2 overlap. Nothing in the backlog needs it. Settled here rather than left open,
because it is the parent FK of the one table SCHED-1 is told to build first, and reopening it after
that table has children is a second migration.

**RRULE (RFC 5545) is rejected, on three grounds, in increasing order of force.**

- **Cost.** It needs a library, and this repo has deliberately bought zero date dependencies. On a
  public repo whose `audit:check` gate landed _because_ four advisories reached `main` with CI green
  (`docs/roadmap.md:121-125`), a new runtime dependency on the scheduling path is a standing cost.
- **Model mismatch.** RRULE recurs over **instants** with a `DTSTART` and `TZID`. This app's
  scheduling unit is a bare local calendar date, by a correctness V1-6c already paid for; adopting
  RRULE means re-deriving it inside someone else's expansion logic.
- **It does not answer the live question.** The Youth Daily Program runs every day; "is it due
  today?" is always **yes**. The open question is _which variant_ — decision 2 — which no recurrence
  rule expresses. RRULE would buy a dependency, a timezone hazard and an expansion horizon, and leave
  the program on `main` needing the other mechanism anyway.

**Also rejected: a quota (`3×/week`, any days).** Already settled against
(`docs/plan.md:1081-1085`), tradeoff recorded and accepted at `:1794-1806`. Not reopened.

**Also rejected: a packed `smallint` bitmask.** One column, but dueness becomes `(mask >> weekday) & 1`
— bit arithmetic in SQL, unindexable, and a packed value, which is the shape AGENTS.md's "values stay
in fixed typed columns" refuses. Rows are also the repo's idiom for an enumerated set.

**What this cannot express, and why that is accepted:** "every other Tuesday", "the first Monday of
the month", and a one-week tournament exception. The first two have no case anywhere in
`docs/plan.md` or the samples. The third is answered by the assignment's date range — close one,
open another. **The door is not nailed shut:** an `rrule text` column beside the weekday rows is
purely additive if a case ever arrives, with the rows staying the fast path.

**The honest bill.** The weekday table implies a **recurrence editor**, which ADR 0005's deferral
list names as its own item and which `docs/tech-debt.md:338-342` prices as the real objection to this
exact table — _"a `block_schedule` table would ship a migration plus an authoring UI for data exactly
one household can author."_ That editor drags a **mandatory UX panel** with it (AGENTS.md → UI PR
rules). Both belong in SCHED-1's estimate.

### 2. Rotation becomes data as an ANCHOR plus an ORDERED LIST — on the BLOCK — and stays calendar-indexed

⚠️ **Superseded by [Amendment 7](#amendment-7-2026-12-23-rotation-by-scheduled-days-capture-and-settle-and-two-more-branches-of-due) (point 1):** the place in a rotation is a dated anchor
per assignment, moved on by the athlete's scheduled days, not one anchor on the block indexed by
calendar days _(maintainer, 2026-12-16)_. The reasoning below is kept as written.
`day-role-schedule.ts`, which it cites, was deleted in #725; `git show d725b4e8a:apps/web/lib/programming/day-role-schedule.ts` prints its last version.

The A/B letter is computed today and stays computed. "Rotation as data" moves the **inputs** out of an
app const: a `rotation_anchor_date` and ordered rows `(block, idx, workout)`. The resolver stays pure:

```
slot = floorMod(isoDayDiff(day, anchor), slotCount)
```

**Written with `isoDayDiff`, not a new `epochDay`.** `epochDay(day) - epochDay(anchor)` _is_
`isoDayDiff(day, anchor)` (`date.ts:108`) spelled longhand; the live `epochDay` is module-private
(`day-role-schedule.ts:27`) and `floorMod` exists nowhere in the tree. The ordinal is **`idx`**, not
`position` — `prescriptions.idx` is "0-based order within the day (matches `entry_sets.idx` idiom)"
(`schema.ts:673`), and a second spelling for one concept is what the constants rule forbids.

**⚠️ The anchor belongs on `program_blocks`, not on the assignment.** The first draft put it on the
assignment; the panel was right that this is wrong. `resolveDayRole` is global today, so **both kids
always see the same letter** (feature guide invariant 3b) — and the YDP is one program the two
athletes run **together**. One anchor per assignment means N anchors for one program, and a coach
editing one kid's anchor puts siblings on different letters at the same practice, invisibly. The
citation the draft leaned on (`docs/plan.md:1103`) argues the **schedule** belongs on the assignment
because only the assignment can say one athlete runs this and a sibling does not — that is
**enrollment**, not rotation **phase**, which is a property of the program's calendar. So: weekday set
and date range on the assignment; anchor and rotation list on the block.

**The equivalence with today's behaviour is checkable, and the acceptance criterion is stronger than
the first draft's.** With anchor `2026-09-24` and list `[strength_b, strength_a]`:
`isoDayDiff('2026-09-24', epoch)` is **20720**, even, so the live `resolveDayRole` returns
`strength_b` and the generalized form returns slot 0, which is `strength_b` — confirmed by running it
over ±30,000 days with zero mismatches. ⚠️ **But that agreement partly survives on luck**: the live
test is `% 2 === 0` and `-0 === 0`, so `%` and `floorMod` only diverge **before the anchor** or at
`slotCount ≥ 3`. The migration's equivalence test must therefore span dates **before** the anchor and
include a three-slot case, or it proves the one arrangement that cannot fail.

⚠️ **Calendar-indexing is preserved as the deliberate override it is, and this ADR does not reopen
it.** The reasoning is already recorded in three places — `day-role-schedule.ts:10-20` with the
maintainer's 2026-09-24 quote, `docs/plan.md:1651-1662` (YDP-1), and invariant 3b of
[features/programming.md](../features/programming.md). This ADR points rather than writing a fourth
copy. **Session-indexed rotation stays YDP-1, deferred by the maintainer, blocked on decision 5's
recorded verdicts**, and nothing here is designed to make it the default later.

**List stability is load-bearing, and reordering has a known hazard.** ADR 0005 decision 7 named the
first half: _"a calendar index over an ordered list needs an anchor and a stable list, or editing
`[A,B]` to `[A,B,C]` silently changes which workout every past date had."_ The second half is
mechanical: a non-deferrable partial UNIQUE on `(block_id, idx)` rejects a 0↔1 swap mid-statement, so
a reorder needs the shifted-band writer ADR 0005 item 3 already parks for V1-22 A3. Decision 2
inherits that proof rather than inventing one.

**Rejected: materializing the letter per day.** It is a pure function of (anchor, list, date);
recomputing it is three operations. A row per athlete per day to store it is decision 5's mistake in a
smaller hat.

### 3. `day_role` splits in two: a ROW on the authored side, frozen TEXT on the logged side

⚠️ **Amended:** for **template** blocks, Amendment 2 §2, §4 and §6 replace the slug and its costs
with a block-owned `workouts` row with no slug, `prescriptions.workout_id`, and a session's frozen
workout name. Legacy blocks keep everything below.

"`day_role` becoming rows" means two different things, with different answers.

**(a) A global `day_roles` reference table — rejected.** A table plus two FKs plus two covering
indexes plus the removal of two CHECKs, buying nothing a household can use: a reference table is the
idiom for **global reference data** (`units`, `activity_type_categories`, `quantity_slots`), not for
authored content, and it would not let anyone add a day. Most of what it would hold is labels, which
`quantity_slots`' own docblock refuses on principle — _"labels are a rendering concern and live in
@mat-plan/shared"_ (`schema.ts:84-85`).

**(b) A household-authored `workouts` row — this is the shape, because ADR 0005 decision 1 already
decided it.** That decision says a workout becomes "a named, household-owned row" carrying "a stable
`slug` as well as a display name, and every machine consumer reads the slug". `prescriptions` is where
that identity is needed: the slot key `(block_id, day_role, idx)`
(`uq_prescriptions_block_day_role_idx`, `schema.ts:680-683`) becomes `(workout_id, idx)`.

**The owning parent is the BLOCK, and the slug is unique per block.** ADR 0005 said "household-owned";
the panel showed household-scoped uniqueness does not survive contact with the data. The archived Kids
S&C block also uses `strength_a`/`strength_b` and the feature guide says it _"can be re-seeded when it
returns"_ (invariant 3) — so `uq_workouts_household_slug` would **reject the second workout on
re-import**. `workouts(block_id, slug)` does not. Consequence, stated because it is the cost of the
choice: `sessions.day_role`'s frozen slug then identifies a **workout name**, not a workout row, and
is ambiguous across two concurrent blocks. That is acceptable only because the frozen text is
export-only and never read back as identity — the same boundary ADR 0005 decision 5 draws around
`prescribed_snapshot`. Anything that needs row identity on a logged session needs a separate column and
its own decision.

⚠️ **`sessions.day_role` must NOT become an FK. It stays frozen text, and the text is the slug.** An
FK to a household-editable row means **renaming a workout rewrites the CSV's `session_type` column for
every past session** — the identical defect `entries.prescribed_snapshot` exists to prevent one column
over (`schema.ts:185-198`). So the logged side keeps the verbatim-text treatment `raw_load` /
`raw_reps` / `prescribed_snapshot` already use.

⚠️ **The claim "the logged past is already safe" is true only for non-null sessions.**
`sessions.day_role` is nullable (`schema.ts:501`) and the CHECK's comment says NULL passes
(`:518-524`); the provenance docblock is explicitly conditional — _"a **non-null** value means A HUMAN
ASSERTED IT"_ (`:493-497`). `entries.session_id` is nullable too (`csv/columns.ts:36-39`), so a day can
hold logged work with no session row at all. For those days nothing records which workout was
fulfilled. **Therefore decision 5's verdict must key on occurrence existence, not on day-role
identity** — which is what makes it immune to this, and to the amend path.

**Five costs, named rather than discovered later:**

1. **The slug grammar is a new `packages/shared` const, and "the `movementSlug()` charset" is not it.**
   `movementSlug` is `name.trim().toLowerCase().replace(/\s+/g, '_')`
   (`packages/shared/src/movements.ts:34-36`) — it defines no charset and **strips no punctuation**,
   which ADR 0005 decision 1 already recorded (`movementSlug('Strength A, heavy')` →
   `'strength_a,_heavy'`). Writing that into `sessions.day_role` re-opens the comma-throws-the-export
   defect of context fact 4. So: a **`SLUG_PATTERN` / `slugSchema`** in `packages/shared` beside
   `movementSlug`, as the single source for the zod boundary on a workout name **and** the DB CHECK
   (SQL is the one place that cannot import a const, so without a named const the grammar is defined
   twice), plus ADR 0005's `hasCommaOrLineBreak` (`packages/shared/src/text.ts:38`) carried forward at
   the input boundary. Both halves, or the guarantee is two-thirds of one.
2. **Two exact-set CHECKs loosen, and both `db:verify` pins die.** `assertCheckCoversConst` ends in
   `assert.deepEqual(inlined, [...values].sort())` (`verify.ts:784-788`), and a regex CHECK's only
   quoted token is the pattern, so the assertion can never pass. `sessions_day_role_check`
   (`verify.ts:2392`) is **replaced**; `prescriptions_day_role_check` (`:3416`) **dies with the
   column**, and `assertCheckCoversConst`'s own `assert.equal(rows.length, 1, …)` (`:775`) then fails.
   This is a guard getting weaker and belongs in a PR description as one. A form that keeps a real
   guard: `CHECK (day_role IS NULL OR day_role ~ '<SLUG_PATTERN>')`, plus a retained **one-directional**
   assertion that all ten `DAY_ROLES` members still pass (the loop at `verify.ts:777-780` without the
   `deepEqual`), plus `expectRejectedBy` for each byte that breaks the export — `'strength a'`,
   `'Strength_A'`, `'a,b'`, `"a\nb"`, `''`.
3. **A workout must declare its `session_type`.** `logStrengthSessionSchema` refines
   `DAY_ROLE_TO_SESSION_TYPE[dayRole] === sessionType`
   (`packages/shared/src/strength-session.ts:131-139`) over an exhaustive `Record<DayRole, SessionType>`
   (`programming.ts:51-62`) with no entry for an authored slug. So `workouts` carries a `session_type`
   constrained to `SESSION_TYPES`, pinned by `assertCheckCoversConst`, and the hardcoded Record survives
   only as the fallback for the ten built-ins. The ten legacy codes are therefore **reserved** against
   household authoring, or the fallback silently claims an authored `push`.
4. **The export has a hard `DAY_ROLES` gate, and nobody has noticed.** `prescribedFor` begins
   `if (!(DAY_ROLES as readonly string[]).includes(role)) continue;`
   (`apps/web/lib/dal/export.ts:101`). An authored slug falls through it, so `prescribed` emits
   **empty** for every authored workout with no error. Decision 3 cannot ship without changing that
   line, and the first draft did not know it existed.
5. **Invariant 4 grows a fifth soft-delete level.** The feature guide's invariant 4 is "block,
   prescription, target, movement — `db:verify` proves each one independently". `workouts` adds one, so
   `programDayRows` needs `isNull(workouts.deletedAt)` and its own proof. And
   `docs/csv-export-contract.md`'s `session_type` section enumerates the legal values; it changes in the
   same PR as the CHECK, and that contract's seam owner is **Insight**, not Authoring
   (`docs/roadmap.md:112-116`).

**One thing this buys for free.** Invariant 3c calls `strength_a`/`strength_b`-as-Day-A/B _"temporary"_
and prices the fix as a migration altering two CHECKs. Under (b) the YDP's two days become authored
workouts **whose slugs are `strength_a` and `strength_b`** — not one CSV byte changes, and 3c resolves
by naming. The seed does the same mapping the backfill needs (`seed.ts:295-313` keys prescriptions on
`(blockId, dayRole, idx)`), so they share one source — unlike ADR 0005 finding D3's unreachable one.

### 4. A household can create a workout. The thing that unblocks it is the ASSIGNMENT row, not a marker

⚠️ **Narrowed by Amendment 2 §1:** a template block is reached only through an assignment and never
by a legacy read, so creating one does not wait on the one-block-to-N read change.

**In two steps, with different blockers.**

**Create a workout (a day) inside a block the household already has.** The shape is decision 3's
`workouts` table — but see "What this ADR does not authorize": it is **not** reachable at the start of
that arc, and there is a cheaper interim that needs no schema at all.

**Create a block** — blocked by the read path, not a missing column. `programDayRows` resolves one
block by `id DESC LIMIT 1`, and the feature guide pins that as deliberate (invariant 3). Creation is
safe only once Today renders the athlete's **set** of active assignments.

⚠️ **That read change is bigger than a Today card, and the first draft under-priced it.** The export
follows the same read: `prescribedFor` keys on `` `${dayRole}:${movementSlug}` `` and sets `null` —
emitting `''` — on any duplicate (`export.ts:98-116, 134-135`). Today a duplicate can only arise
_within_ one block (the documented warm-up/working case). Under N concurrent assignments, two blocks
prescribing the same movement on the same day collide, and cells that previously exported a non-empty
`prescribed` **export empty**. ADR 0005 records that the legacy `(day_role, movement)` match persists
**permanently** for pre-snapshot entries, so chunk 1's `prescribed_snapshot` does not cover them. So
the N-assignments change is a **byte-affecting** change to a contract owned by another pillar, and its
resolution — the legacy path reads one designated assignment, or the match key gains a discriminator —
must be decided before it ships.

⚠️ **This withdraws a column the Authoring spec promised**, and the correction has already landed in
this PR (`docs/specs/v1-22-authoring-program-editing.md` → Out of scope). The spec said _"That ADR also
needs an active-block marker on `program_blocks`."_ It does not. Once a block reaches an athlete through
an assignment carrying a schedule and a nullable `active_from`/`active_to` (`docs/plan.md:1115-1120`),
"which block answers today" is a query over live assignments and "is this block active" is its date
range. One row does dueness, seasonality and activeness; a boolean beside a date range is a second,
drifting answer to one question.

### 5. Dueness is DERIVED. The verdict is RECORDED, and it SNAPSHOTS what it judged

⚠️ **Amended by Amendment 6 (point 8):** the snapshot of a day's due set is told apart from the final
verdict, and no verdict is final while a schedule write the window still allows could change that
day's due set. The frozen-verdict rule below is superseded only that far. Dueness is also decided per
workout (`workoutDueOn`, point 4), because a move can make one due on a day its weekday does not
name.

⚠️ **Amended by [Amendment 7](#amendment-7-2026-12-23-rotation-by-scheduled-days-capture-and-settle-and-two-more-branches-of-due) (points 3 and 4):** an ended day is captured, then
settled on a date of its own. Logging today or yesterday never captures or settles, so the
settle-on-write trigger below is replaced; settle-before-edit is kept, as `bringUpToDate`. Three of
the 2026-11-14 notes at the end of this decision change.

**A scheduled-but-not-yet-logged session gets no row.** Not today, not tomorrow, not for any future
date. The plan is a function of (assignment, schedule, date) and stays one.

**A day that has closed gets exactly one verdict row** per athlete, in its own table. **And the row
carries the dueness it was judged against, not only the judgement.** The first draft called the row "a
cache of a derivation"; all three of correctness, DB-safety and architecture showed independently that
this is false and that the draft contradicted itself. Nothing settles a day at the moment it closes —
there is no cron (context fact 3) — so a verdict written on the athlete's next visit is derived from
the schedule **as it then stands**, which is exactly the retroactive re-judging `docs/plan.md:1122-1130`
exists to forbid. A cache whose source has already changed is not a cache.

**So the verdict snapshots.** This is the `entries.prescribed_snapshot` idiom one table over, chosen for
the same reason: a reference resolved later reads today's values, and only the frozen fact survives an
edit. Concretely the row records **what was due and how much of it was done** alongside the verdict, so
"why did Tuesday not count" is answerable without recomputation — which also closes the first draft's
open question 2 rather than deferring it.

⚠️ **The snapshot's inputs must be facts no out-of-window writer can change.** Occurrence existence and
the occurrence-grain skip qualify; performed **values** do not. That matters because the draft's claim
_"nothing can be logged into a settled day"_ is **false against the tree**: the V1-24 amend path
deliberately has no day bound and says so — _"**No `resolveDeclaredDay`** — an amend never moves the
entry's date, so a ±1 day bound buys no integrity and would render a dead control on exactly the history
days a typo is found on"_ (`apps/web/app/p/[profileId]/actions.ts:504-509`) — and `/api/sync` and
`db:correct` write arbitrary past days by design. The narrower true claim is that **no new occurrence**
can be created in a settled day, and the invariant that makes it sufficient is that an amend changes a
performed value, never whether the day was done.

**Why not materialized ahead of time:**

- **Nothing could write the rows** (context fact 3), and a lazy expander writing _future_ rows must
  invalidate them on every schedule edit.
- **A machine-authored row must not reach `entries` or `sessions`.** ADR 0005 decision 6 settles it: the
  strength CSV derives `SKIPPED` from `entries.status` and a generated row would be indistinguishable
  from a human's.
- **The repo's one materialized-plan table has never been populated.** `ramp_targets` has a migration
  and a `db:verify` proof, and `CALISTHENICS_RAMP_SCHEDULE` ships **empty** — `ramp-schedule.ts:49` is a
  bare `[]`. Not an argument that ADR 0002 was wrong; a measured caution against a second one.

**When does a day close — and the boundary needs one more day than the first draft gave it.** A verdict
must never be written for a day that can still change. `WRITABLE_DAY_RADIUS = 1`
(`apps/web/lib/entries/declared-day.ts:37`) is the write window, enforced by `resolveDeclaredDay`
(`:20-30`) with `isWritableDay` as the UI half (`:40-42`). But "today" comes from `getActiveLocalDay()`,
which resolves the zone from the request's **`tz` cookie** with household timezone explicitly deferred
(`apps/web/lib/active-timezone.ts:9-25`) — so it is **per-device**. A device one day ahead settles `D-1`
while a device one day behind can still write to `D-1`: the overlap consumes the entire slack. The ±1
skew is the documented **in-scope** case (`declared-day.ts:16-18` puts only ≥2-day zones out of scope).

So the boundary is **strictly older than `addDays(today, -(WRITABLE_DAY_RADIUS + 1))`**, derived from
the constant and never a re-typed `2`, and the settle "today" must come from **one server-side notion of
the athlete's day** once `households.timezone` lands — not the requesting device's cookie. The same root
cause hits decision 1: two devices can disagree about whether today is Monday, so dueness differs per
device until that lands.

⚠️ **The constant has to move for that to be true.** `WRITABLE_DAY_RADIUS` sits in a module whose first
line is `import 'server-only'` (`declared-day.ts:1`), and a `packages/db` writer cannot import it — the
repo records exactly this (`packages/db/src/writers/bodyweight.ts:11`: _"the reason it cannot live in
`apps/web/lib/dal`: `verify.ts` imports only `../src/*`"_). So either the radius is promoted to
`packages/shared` with the verdict work, or the boundary is computed app-side and passed into the writer
as an argument. Unsaid is how the `2` lands.

**Idempotency, and the repair path.** The natural key is `(profile_id, verdict_date)`, partial UNIQUE on
`deleted_at IS NULL` — the `day_readiness` / `ramp_targets` shape (`schema.ts:564-584`). Two mechanics
are **not** optional: the upsert must **repeat the partial index's predicate**
(`targetWhere: isNull(t.deletedAt)`), which is a recorded trap (`docs/lessons.md` → _"A partial index
only arbitrates when the statement repeats its predicate"_); and it is `DO NOTHING`, never `DO UPDATE`,
because a second settle must not overwrite a frozen verdict. ⚠️ **That makes a wrong verdict
uncorrectable through the app**, which is deliberate and needs its named path: a guarded
`packages/db/scripts/corrections/` script, AGENTS.md's own answer for "wrong data in a live DB that the
app cannot fix". A growth of `WRITABLE_DAY_RADIUS` is such an event.

⚠️ **Two honest corrections to the first draft's precedent.** `day_readiness` has **no writer anywhere
in the tree** (`grep -rln dayReadiness apps packages` → `schema.ts`, `verify.ts`, `types.ts` only), so
"the `day_readiness` arbiter" is a docblock, not an exercised idiom — and its CHECK is proven only
**negatively** (`verify.ts:278` inserts `'purple'`), unlike the two `day_role` CHECKs. Copying the idiom
inherits the weaker guard, so the verdict's status CHECK is pinned with `assertCheckCoversConst`
instead. And **`SKIP_REASONS` does not exist yet** — it is proposed by ADR 0005 decision 6, not
available to import.

**The verdict's vocabulary is a `packages/shared` enum** (`as const` + zod + `z.infer`), placed beside
the four adjacent status lists already in `packages/shared/src/enums.ts` — `ENTRY_STATUSES` (`:34`),
`MOVEMENT_STATUSES` (`:53`), `SET_STATUSES` with its `satisfies readonly EntryStatus[]` subset proof
(`:75-79`) — and either built from `ENTRY_STATUS` members or explicitly distinguished from them, because
ADR 0005 decision 6 already warns this grain is a **fourth** `skipped` spelling.

**Who writes it, and the constraints that are not negotiable.** A verdict write is a mutation, so it
cannot ride a Server Component render. Two triggers, one helper:

- **settle-on-write**, inside the athlete's next mutation; and
- ⚠️ **settle-before-edit**, inside the authoring mutations, so no schedule change is applied over
  unsettled closed days. Without this second trigger the property fails silently for any athlete who
  stops logging, and the first draft shipped only the weaker half.

The constraints SCHED-1's plan must answer, named here because each has a rule behind it: **one shared
helper**, not six copies (the `resolveDeclaredDay` precedent — _"ONE seam shared by all three
writers"_, `declared-day.ts:12-18`); a **bounded** batch, because an athlete back after three weeks
otherwise pays ~21 inserts on a log tap; a failure that is **swallowed with Sentry context**, never a
typed field error and never a thrown `error.tsx`, because a failed verdict must not fail the athlete's
log (⚠️ _Amendment 7, point 3: a log today or yesterday never settles, and on an older day a fault
refuses the write with `retry`_); and `revalidatePath('/p')` **as well as** the per-profile path — MOT-1's streak renders in both
places (`docs/plan.md:1729-1740`) and all 13 existing `revalidatePath` calls target only
`` `/p/${profile.id}` ``.

**The CSV contract does not move.** The verdict table writes nothing to `entries` or `sessions`, so the
strength CSV's `session_type`, its `0,0,SKIPPED` byte — derived from `entries.status`, never a set's,
and pinned at `packages/shared/src/csv/aggregate.ts:30-52` and
`apps/web/lib/csv/strength-log.test.ts:96` — and `weeklyAdherenceRows`' shape
(`packages/db/src/queries/weekly-adherence.ts:42-67`) are untouched. ⚠️ The _"Gaps are normal … do not
backfill"_ line (`docs/csv-export-contract.md:160`) sits in the **bodyweight** section and governs
weigh-in gaps; ADR 0005's panel corrected a mis-cite of that exact line and it is not re-used here.

⚠️ **What the maintainer settled for MOT-1 (2026-11-14).** Recorded here, not authorized: every
table and column below ships with MOT-1 (Beta 1), and adding them then is cheap.
⚠️ _Amendment 7 (point 4) changes three of these: a day with nothing counting due, who excuses a
day, and the reason category._
⚠️ _Amendment 8 (points 4 and 8) changes three more: practice, who picks a swap, and "neutral" for an
excused day._

- **Open question 1 is answered:** a day with **no counting workout due is neutral**.
- **The rule:** every counting workout due that day must be done. **Done** means every prescribed row
  is checked; extra rows are allowed, never required. **Counting** is a per-workout switch, on by
  default. **Practice** keeps the streak only when nothing counting is due. **A swap:** someone
  else's workout replaces a due counting workout the athlete picks.
- ⚠️ _Amendment 6 (point 8) keeps "a reason is required" for an excused day until `MOT-1` amends
  it. A move is not itself an excusal record: the day it left has nothing due, which is neutral
  (maintainer, 2026-12-01). How move facts feed a verdict is `MOT-1`'s decision._
- **Excused days:** their own table; a reason is required; no cap; neutral; an adult excuses their
  own day and a parent a child's. **The reason can be health information about a child**, so the
  **recommended** default is that anyone else (a coach, a club, a public profile) sees **that** a day was excused,
  never **why** (`docs/plan.md`, MOT-1.5). MOT-1 owes its inventory row, its place in the delete
  order, its place in the export, and a rule that it is never logged. Consider a fixed reason
  category with optional free text.
- **The first day:** no streak exists until the first counting day is done.
- **Open question 3:** the recommendation becomes **the due set**, not counts: with swaps and the
  switch, "which workout was missed" is what the verdict must answer.
- **A new proof owed:** with per-row logging, un-checking a row (V1-9b's hide) changes whether a
  workout is done. A written verdict stays frozen (`DO NOTHING`); MOT-1 must show that a hide on a
  settled day leaves its verdict byte-identical, as for an amend.

**One product question for the maintainer:** a day with **nothing due** — does it extend the streak, or
is it transparent? MOT-1's constraint 1 only requires that it not **break** the run
(`docs/plan.md:1742-1745`). Recommendation: **transparent** — neither breaks nor increments, so the
number counts training days rather than calendar days. Cheap to decide late, but it must be decided
before the first verdict row is written.
⚠️ _Decided otherwise: Amendment 7, point 4 (D24)._

## What this ADR does not authorize

⚠️ **Amendment 2 authorizes the `workouts` row's additive half and the week template** for FAM-1,
and keeps the destructive arc and the rotation tables unauthorized. The table below is the
original; read it with Amendment 2 §9. The SCHED-1 row's chunk 1d (a seeded assignment on the legacy
block) is superseded by Amendment 2 §1.

The first draft's Consequences read as a licence for five tables and a `DROP COLUMN`. It is not one.
**Shape decided ≠ migration authorized**, and each table below gets its authorizing row or stays
unbuilt — the `SEC-5c` idiom `docs/roadmap.md:92` already uses ("built on first need").

| Table                                                | Authorized by                | Status                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `program_assignments` (+ nullable `active_from/_to`) | **SCHED-1** — authorized now | Closes SCHED-1 requirements 1 and 2, and replaces the withdrawn active-block marker. Needs a stated idempotency arbiter — see below.                                                                                                                                                                                                                      |
| weekday rows                                         | **SCHED-1** — authorized now | `beta-1.md:242` scopes SCHED-1 as _"which days a program runs; a fixed-weekday first cut is fine"_. Nothing smaller is that.                                                                                                                                                                                                                              |
| day verdicts                                         | **MOT-1** — ships WITH it    | One table on an existing shape. **Not** deferred behind a derived-only era — see the pushback below.                                                                                                                                                                                                                                                      |
| rotation anchor + slots                              | **Nothing yet**              | Its only consumer is a household editing a rotation, which needs block creation, which decision 4 leaves blocked. Three gates deep. The shape is recorded; the tables are not authorized.                                                                                                                                                                 |
| `workouts` + the `prescriptions` contract arc        | **Nothing yet**              | No backlog row needs it, and it carries the only destructive step and the only weakened guard. **`DAY_ROLES` has ten members and `PROGRAM_SEED` uses two**, so a household can add up to **eight more days today** with zero schema change — at the cost of fixed labels. That is the interim; `workouts` waits for a household that needs a _named_ day. |

⚠️ **Amended by Amendment 2 §2 and §5:** `workouts` and `program_blocks` gain a household-scoped
`client_id`, because they have no natural key. The "config data, no `client_id`" reasoning below
still holds for the assignment and weekday tables, which do.

**All three new tables take the `program_blocks` / `day_readiness` shape**, not the `quantity_slots`
one the first draft copied: bigint identity PK, UUIDv7 `public_id`, a **partial**-UNIQUE natural key
`WHERE deleted_at IS NULL`, and **no `client_id`** ("config data", the phrase every comparable docblock
uses). `quantity_slots`' pair-as-PK has a table-specific reason — drizzle emits a `uniqueIndex` target
_after_ the FK referencing it (`docs/lessons.md` → Database, migration 0011) — and a natural PK on a
household-editable row also forecloses soft delete, which is what the partial UNIQUE is for.

⚠️ **`program_assignments` needs its arbiter named, or `db:seed` duplicates it on every merge.**
`migrate.yml:56-57` runs `db:migrate` then `db:seed` unconditionally on every push to `main`, justified
on the grounds that the seed "is idempotent" (`:11-12`). Since closing and reopening an assignment
requires two rows for one `(block_id, profile_id)`, that pair cannot be the key. `(profile_id,
block_id, active_from)` partial on `deleted_at IS NULL` works, with care because NULLs are distinct in
a unique index — default `active_from`, or coalesce it in the index expression. Add a second partial
UNIQUE `(profile_id, block_id) WHERE active_to IS NULL AND deleted_at IS NULL` — "at most one open
assignment" — which is the cheap non-overlap guard without reaching for `EXCLUDE USING gist`, a
construct this repo has never used and whose PGlite support is unverified.

**If the `workouts` arc is ever authorized, it is six PRs, not three**, and the first two of them must
land before a second authored day is possible at all. The binding reason: during the expand window
`prescriptions.day_role` is still `NOT NULL` with its exact-set CHECK, so an authored slug has no legal
value — and `uq_prescriptions_block_day_role_idx` still rejects two authored workouts that both borrow
`'strength_a'` at `idx = 0`, even though `(workout_id, idx)` is distinct. The arc: (1) expand —
`workouts`, nullable `workout_id`, guarded backfill, new partial UNIQUE, covering index, FK `NOT VALID`;
(2) `VALIDATE`, plus `DROP NOT NULL` on `day_role` (which trips Squawk's `ban-drop-not-null` and needs
`-- squawk-ignore` on the line **directly** above — any intervening comment, `--> statement-breakpoint`
included, silently voids it) and the CHECK replacement; (3) reader/writer switch, deployed and
**observed applied**; (4) `CHECK (workout_id IS NOT NULL) NOT VALID`; (5) `VALIDATE` → `SET NOT NULL`;
(6) contract — `DROP COLUMN day_role` and drop the old index.

**Its blockers, stated honestly.** ⚠️ Three readers of the dropped column are not optional:
`programDayRows` **inner-joins** `prescriptions.day_role` (`program-day.ts:57`), and `migrate.yml`
races the Vercel deploy, so a contract landing before the new bundle blanks every Today card; `db:seed`
arbitrates prescriptions on `(blockId, dayRole, idx)` (`seed.ts:309`) and a conflict target naming a
dropped index **fails the job and re-fails every later push**, taking `db:seed` with it
(`docs/runbooks.md:78-79, 95-112`); and `verify.ts:3416`. The `0013` precedent supplies the gate each
step owes — _"CHUNK 2 MERGES ONLY AFTER THIS IS OBSERVED APPLIED — the run being green is not enough"_,
with the check written out at `docs/runbooks.md:64-76`.

**And ADR 0005's finding D4, discharged more honestly than the first draft managed.** D4 said the empty
rollback runbook stubs _"[become] one for the scheduling ADR, and is recorded there."_ Recording it:
`docs/runbooks.md:196-199` ("Cut a Neon RESTORE branch before a destructive/backfill migration") is a
`TODO` stub, and AGENTS.md requires that branch before any **destructive _or backfill_** step — so it
gates the arc's **expand** PR, not merely its contract, and no PR in that arc escapes it. In the other
direction the first draft over-claimed: `runbooks.md:206-208` is a stub, but the generic wedge procedure
already exists as prose at `:95-112` and is explicitly generalized at `:78` (_"applies to ANY pending
migration"_), so promoting that prose into the stub is a cheap docs PR rather than new work. **Neither
blocks the two tables this ADR does authorize**, which carry no destructive step and no backfill over
existing rows.

## Backlog impact, and what each row can start on

| Row / doc                   | Impact, and what it can start on now                                                                                                                                                                                                                                                                                                                                                                                                                                     | What it must not do                                                                                                                                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **SCHED-1**                 | **This is it** for its three 2026-09-21 requirements, which survive intact. Start on the assignment row + weekday rows + the pure resolver. ⚠️ **It does not close the row**: `routine_config`'s schedule — the third of the three converging problems `docs/plan.md:1041-1053` justifies the row on — is deliberately deferred below.                                                                                                                                   | Materialize occurrences · add an `is_active` marker to `program_blocks` · change `sessions.day_role`'s type · land the rotation slot column before `workouts` exists, or it migrates twice · ship a weekday-row **editor** before the verdict table (see MOT-1). |
| **MOT-1**                   | Start now, **with the verdict table**. Dueness is derivable the moment the assignment + weekday rows exist, and the verdict is one table on an existing shape.                                                                                                                                                                                                                                                                                                           | Assume a rest day exists in the live program — `resolveDayRole` is TOTAL (invariant 3e), so the YDP has none; the rest-day case is the archived block's and a future household's.                                                                                |
| **V1-22 A4**                | ⚠️ _Superseded by Amendment 2 §1: a template block needs no one-block→N read; A4-4's legacy assignment is superseded too._ **Split.** "Create a block" waits on the one-block→N read. "Create a day" has an interim that needs no schema: eight unused `DAY_ROLES` codes.                                                                                                                                                                                                | Ship the active-block marker its spec promised — withdrawn, and the spec is corrected in this PR.                                                                                                                                                                |
| **CAT-2**                   | Everything. **Nothing in this ADR gates it**; its own row gates it on _"the human approve/deny pass over the proposed movement library"_ (`docs/plan.md:125`), and the roadmap's claim otherwise is corrected in this PR.                                                                                                                                                                                                                                                | Wait for this.                                                                                                                                                                                                                                                   |
| **CAT-1**                   | Unaffected — it narrows the routine editor's **offer** list only, and `routine_config` is untouched here.                                                                                                                                                                                                                                                                                                                                                                | —                                                                                                                                                                                                                                                                |
| **YDP-1**                   | Nothing. Still deferred by the maintainer; now blocked specifically on decision 5's verdicts.                                                                                                                                                                                                                                                                                                                                                                            | Be revived as a side effect of decision 2.                                                                                                                                                                                                                       |
| **ONB-2**                   | Its A/B stopgap stays correct and cheap — under decision 3 those become two authored workouts with those slugs, so nothing re-seeds.                                                                                                                                                                                                                                                                                                                                     | —                                                                                                                                                                                                                                                                |
| **ADR 0005**                | Continued, not superseded. Its decisions 1, 6 and 7 are consumed; D4's rollback gap is discharged above.                                                                                                                                                                                                                                                                                                                                                                 | —                                                                                                                                                                                                                                                                |
| **ADR 0002**                | Untouched, and cited as the precedent **for** materializing a plan — with the measured note that its table ships empty.                                                                                                                                                                                                                                                                                                                                                  | —                                                                                                                                                                                                                                                                |
| **`docs/tech-debt.md:335`** | The hardcoded-schedule row is what decision 1 pays off. **Corrected in this PR**: its text still named `DAY_ROLE_BY_WEEKDAY`, deleted in #151. Promoting the resolver also retires its clause _"nothing in the DB or engine may depend on it."_                                                                                                                                                                                                                          | —                                                                                                                                                                                                                                                                |
| **`docs/tech-debt.md:457`** | The `routine_config` JSONB promotion trigger does **not** fire here; restated below so the next reader does not assume it did.                                                                                                                                                                                                                                                                                                                                           | —                                                                                                                                                                                                                                                                |
| **`docs/architecture.md`**  | §2d described `resolveDayRole` as the deleted weekday map, in prose and in its diagram. **Corrected in this PR**; §2d is the view each PR under this ADR must keep current.                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                |
| **`docs/roadmap.md`**       | **Updated in this PR** — Product & Spec's next item, and Authoring & Scheduling's _"waits on the scheduling ADR"_. ⚠️ **It also owes three new seam rows** (§Seams): the **dueness resolver** (Authoring owns, Insight consumes), the **verdict table** (defined by Authoring, written by a Logging action, read by Insight — three pillars), and **`sessions.day_role` → CSV `session_type`**, whose domain decision 3 opens while the contract's owner is **Insight**. | —                                                                                                                                                                                                                                                                |

## What this does not settle

- **Whether `routine_config` gets a schedule, and so whether it becomes `routine_items`.**
  `docs/tech-debt.md:468-473` names the trigger as _"the **first time V1-10 needs to query INTO the
  routine** — generate rows from a program schedule, JOIN routine to sessions/day, or filter by
  conditional/day."_ Decision 1 schedules **blocks**, so it does **not** fire — but it fires the moment
  anyone acts on SCHED-1's "mobility only on practice days" (`docs/plan.md:1048-1049`), and
  `routineItemSchema`'s `conditional` marker is the down-payment waiting for it
  (`packages/shared/src/routine.ts:43`). Left out because it is a JSONB→table expand→backfill→contract
  with its own trigger, and folding it in would make one ADR own two migrations on unrelated tables.
- **Session-indexed rotation** (YDP-1).
- ⚠️ _Amendment 2 §1 and §7 settle these for template blocks; FAM-1 step 15c plans the rendering._
  **Multi-program rendering on Today**, and the export resolution decision 4 names. Both need a plan and
  a UX panel.
- **Time zones beyond the V1-6c window.** Dueness resolves on the athlete's local day; the ±1-day
  assumption is inherited unchanged, not widened — and decision 5 records what it costs.

## Consequences

- `program_assignments` becomes the join between a block and an athlete, and the home for the weekday
  set and the date range. Two tables are authorized now; three more have recorded shapes and no
  authorization.
- **No destructive migration is authorized by this ADR.** The one destructive arc it describes is
  unauthorized and gated; the first draft's "one destructive arc, and only one" also undercounted, since
  a block-owned `workouts` makes `prescriptions.block_id` and `idx_prescriptions_block` a second,
  drift-capable path to the block and they would have to go too.
- **The resolver moves to `packages/shared`, and the pure date primitives move with it.** The precedent
  is `packages/shared/src/aggregation.ts:7` — _"WHY IT LIVES IN `shared`, not `apps/web`: the same fold
  is computed in three places"_ — and **not** `packages/db/src/queries/*`, which is where the first draft
  pointed; `programDayRows` and `weeklyAdherenceRows` live there because they are drizzle SQL builders.
  Because no file under `packages/` can import `apps/web/lib/date.ts` (context fact 2), `isoDayDiff`,
  `addDays` and `localWeekday` move to `packages/shared` with their call sites updated — a cross-cutting
  move that belongs in SCHED-1's estimate. `getActiveLocalDay` is cookie-derived and app-only, so it
  **stays** in `apps/web` and today is **passed in**, the `buildDefaultRoutine` idiom ("the CALLER owns
  the ordered key list"). `packages/engine` was considered and rejected: it is reserved by ADR 0002 for
  performance-gated progression with golden vectors, dueness is a calendar lookup the DAL needs at read
  time, and the package ships at v2.
- ⚠️ **`docs/features/programming.md`'s `owns:` frontmatter must grow in the same PR as that move.** It
  owns `apps/web/lib/programming/`; a guide claiming a file that no longer exists fails
  `pnpm guides:check`, which is how a rename silently drops coverage.
- New `packages/shared` constants, each the single source for a zod boundary, a DB CHECK and the app:
  `WEEKDAYS`, `SLUG_PATTERN`/`slugSchema`, the verdict-status enum, and `WRITABLE_DAY_RADIUS` promoted
  out of `server-only` if the writer lands in `packages/db`.
- `docs/features/programming.md` is updated in the same PRs as the code: invariant 3 (one block by
  design) becomes conditional on assignments, 3b gains the anchor's data location, 3c resolves by
  naming, and invariant 4 gains a fifth soft-delete level if `workouts` ever lands.
- ⚠️ **Five stale `DAY_ROLE_BY_WEEKDAY` references survive elsewhere** and are not charged to this PR:
  `packages/db/src/schema.ts:494`, `apps/web/app/p/[profileId]/strength-form.tsx:591`,
  `apps/web/e2e/a11y.spec.ts:579`, `docs/plan.md:1048` and `docs/plan.md:1661` — the last being one of
  the three places this ADR says the calendar-index rationale is recorded. Listed so the next sweep is
  complete rather than partial.

## Proofs owed, so a plan does not have to re-derive them

⚠️ _[Amendment 7](#amendment-7-2026-12-23-rotation-by-scheduled-days-capture-and-settle-and-two-more-branches-of-due) changes three rows below: the `resolveDayRole` equivalence row no longer applies, because that
function is deleted and point 1 is not calendar-indexed; the verdict boundary is `settlesOn` (point 3), not
`WRITABLE_DAY_RADIUS`; and a repair adds a revision beside the old verdict row, so its key is not
`(profile, date)` alone._

Named here because AGENTS.md requires a `db:verify` section per DB chunk and the first draft named one.

| What                            | Proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `program_assignments`           | both FKs + covering indexes; the natural-key UNIQUE arbitrates (the harness already seeds twice → one row); the "at most one open assignment" partial UNIQUE rejects a second                                                                                                                                                                                                                                                                                                                                           |
| weekday rows                    | `CHECK (weekday BETWEEN 0 AND 6)` rejects `7` and `-1`; `assertCheckCoversConst` pins it to `WEEKDAYS`; **and the stored origin matches `localWeekday`'s `0 = Sunday`** — the proof that stops the one-day shift                                                                                                                                                                                                                                                                                                        |
| resolver equivalence            | the moved resolver vs the live `resolveDayRole` over a date span **including dates before the anchor** and a **three-slot** case (`%` vs `floorMod`)                                                                                                                                                                                                                                                                                                                                                                    |
| verdict row                     | natural-key UNIQUE partial on `deleted_at`; status CHECK pinned to its shared const; a second settle of the same `(profile, date)` is a **no-op**; a verdict for a day inside the boundary is **refused**, with the boundary derived from `WRITABLE_DAY_RADIUS`                                                                                                                                                                                                                                                         |
| verdict snapshot                | a schedule edit between day-close and settle does not change an already-settled day; an **amend** on a settled day leaves its verdict byte-identical                                                                                                                                                                                                                                                                                                                                                                    |
| `workouts` (if ever authorized) | columns (the `V1_10_COLUMNS` pattern, `verify.ts:3395-3412`); `session_type` CHECK pinned to `SESSION_TYPES`; slug pattern rejects space / uppercase / comma / newline / empty; `uq_workouts_block_slug` duplicate rejected and a soft-deleted row **frees** the slot; FK + covering index; **two authored workouts at `idx = 0` accepted** — the key change                                                                                                                                                            |
| the `workouts` backfill         | the migration-0002 replay idiom (`verify.ts:549-556`): `db:verify` runs migrations on an **empty** DB, so the backfill is a no-op there and its statements must be written guarded/idempotent to be replayed after fixtures. One `workouts` row per distinct `(block_id, day_role)`, slug byte-identical to the old `day_role`. ⚠️ And the ten-row role→type mapping the migration must inline needs its own `assertCheckCoversConst`-style pin, or decision 3 creates a **fourth** copy of `DAY_ROLE_TO_SESSION_TYPE`. |

⚠️ **One proof is not obtainable.** The concurrent double-settle cannot be proven on PGlite — it has a
single connection, and `verify.ts:3108` records the trap (_"a query on `db` inside `tx` waits
forever"_). A sequential double call demonstrates idempotency, not the race. Said out loud so a plan
does not assume otherwise.

## Open questions

1. ✅ _Answered (decision 5's ⚠️ note): neutral; ⚠️ changed by Amendment 7, point 4 (D24)._ **Does a nothing-due day extend the streak, or is it transparent?** Recommendation: transparent. The
   maintainer's call, before the first verdict row is written.
2. ✅ _Moot for FAM-1 (Amendment 2 §1)._ **Is the one-block→N read change's export resolution "one designated assignment" or "a discriminated
   match key"?** Decision 4 names the collision; the choice belongs to whoever owns the CSV seam
   (**Insight**), not to Authoring.
3. _Recommendation changed to the due set (decision 5's ⚠️ note); MOT-1 decides._ **Does the verdict's snapshot store counts, or the due set?** Counts are two columns and answer "why
   did Tuesday not count"; the due set answers more and costs a child table. Recommendation: counts,
   and they must be derived only from facts an amend cannot change (decision 5).

## Review-response log (adversarial panel, round 1 on the withdrawn first draft)

Five lenses — correctness, scope, architecture, reuse, DB-safety — run in parallel against the first
draft, before any implementation. **Fourteen blocking findings; every one accepted, four of them
reshaping a decision rather than its wording.** Every claim was re-verified against the tree before
being acted on.

| #   | Lens                                       | Critique                                                                                                                                                                                                                              | Verdict                                      | Resolution                                                                                                                                                                                                                                                                                                             |
| --- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | Scope                                      | Consequences authorized **five tables with no per-table trigger**, while the draft's own table scoped SCHED-1 and MOT-1 to two. A Consequences list in an ADR is read as a licence.                                                   | **accepted**                                 | New section "What this ADR does not authorize" — one row per table with its authorizing backlog row, the `SEC-5c` "built on first need" idiom. Three of five are now unauthorized.                                                                                                                                     |
| A2  | Scope                                      | Decision 3 buys the only destructive arc and the only weakened guard for a feature whose value is near zero today (11 of 13 live prescriptions render `''`).                                                                          | **accepted**                                 | The arc is **unauthorized**. And a smaller path the draft missed entirely: `DAY_ROLES` has ten members, `PROGRAM_SEED` uses two, so **eight unused day codes** give A4-small today with no DDL.                                                                                                                        |
| A3  | Scope · Correctness · Architecture (all 3) | **"MOT-1 is blocked on decision 1, not decision 5" is a trap** — it contradicted the draft twice, and the derived-only window does not exist because V1-22, SCHED-1 and MOT-1 are the same milestone bullet.                          | **accepted**                                 | The dividend claim is **deleted**. Verdicts ship **with** MOT-1; rotation and `workouts` are the deferrals. The sequencing is inverted from the draft.                                                                                                                                                                 |
| A4  | DB-safety                                  | The expand window makes decision 4's "create a workout" **unexecutable**: `day_role` is still NOT NULL with an exact-set CHECK, and the old slot key rejects two authored days borrowing `strength_a` at `idx = 0`.                   | **accepted**                                 | The arc is spelled out as **six PRs**, with the first two named as the gate, plus the Squawk `ban-drop-not-null` ignore-placement trap.                                                                                                                                                                                |
| A5  | DB-safety · Correctness · Architecture     | **Settle-on-next-mutation does not freeze the verdict at day close** — whatever the coach edits in the meantime is what gets frozen, which is the defect the row exists to prevent. "A cache of a derivation" understates it.         | **accepted**                                 | Decision 5 now **snapshots what it judged** (the `prescribed_snapshot` idiom), and adds a second trigger: **settle-before-edit** in the authoring mutations. Open question 2 closed, not deferred.                                                                                                                     |
| A6  | Correctness                                | The settle boundary gives exactly one day of slack and `getActiveLocalDay()` is **per-device** (cookie-derived, household tz deferred), so two devices consume it and a verdict reopens.                                              | **accepted**                                 | Boundary is now `-(WRITABLE_DAY_RADIUS + 1)`, with the single-server-notion-of-today requirement stated, and the same caveat applied to dueness in decision 1.                                                                                                                                                         |
| A7  | Correctness · Architecture                 | **"Nothing can be logged into a settled day" is false**: the V1-24 amend path deliberately has no day bound, and `/api/sync` and `db:correct` write arbitrary past days.                                                              | **accepted**                                 | Narrowed to "no new **occurrence**", with the sufficiency invariant stated — and it is why the verdict keys on occurrence existence, not day-role identity.                                                                                                                                                            |
| A8  | Architecture · Reuse · DB-safety (all 3)   | **"The `movementSlug()` charset" does not exist** — `movementSlug` strips no punctuation, so the replacement CHECK would admit a comma and make the whole month's export **throw**.                                                   | **accepted**                                 | A new `packages/shared` `SLUG_PATTERN`/`slugSchema` as the single source for the zod boundary and the CHECK, plus ADR 0005's `hasCommaOrLineBreak` carried forward, plus the rejection cases.                                                                                                                          |
| A9  | Architecture · DB-safety · Correctness     | **`workouts`' natural key and owning parent were unstated**, and the two readings diverge materially — household-scoped collides with the archived block on `strength_a`.                                                             | **accepted**                                 | Block-owned, `(block_id, slug)`, with the consequence for the frozen text stated rather than hidden.                                                                                                                                                                                                                   |
| A10 | Architecture                               | The one-block→N read change **silently blanks `prescribed`** in already-exported months via `prescribedFor`'s duplicate→`null` rule, and the draft priced it as a Today-card change while asserting "the CSV contract does not move". | **accepted**                                 | Decision 4 now names the export, the byte effect, the two candidate resolutions, and that the seam's owner is **Insight**. Promoted to open question 2.                                                                                                                                                                |
| A11 | Architecture                               | **The rotation anchor on the assignment desynchronizes co-training siblings** — one program gets N phases, and the cited justification is about enrollment, not phase.                                                                | **accepted**                                 | The anchor and slot list move to **`program_blocks`**; only the weekday set and date range stay on the assignment.                                                                                                                                                                                                     |
| A12 | Reuse · Architecture                       | **Every date helper lives in `apps/web`**, so a `packages/shared` resolver can import none of them, and the cited precedent (`programDayRows`) lives in `packages/db`.                                                                | **accepted**                                 | Context fact 2 added; the precedent re-cited to `aggregation.ts:7`; the primitive move named as a cost; the formula rewritten as `floorMod(isoDayDiff(…), slotCount)`; `engine` rejected with a reason.                                                                                                                |
| A13 | Reuse · Correctness · DB-safety            | **`weekday 0–6` pinned no origin**, against a repo holding both `0=Sun` (`localWeekday`) and Monday-first ISO — a silent one-day shift with no error.                                                                                 | **accepted**                                 | Origin stated, a `packages/shared` `WEEKDAYS` const required, the CHECK pinned, and a proof owed that the stored origin matches `localWeekday`.                                                                                                                                                                        |
| A14 | Reuse                                      | **`WRITABLE_DAY_RADIUS` is `server-only`**, so a `packages/db` writer cannot import it and the "never a re-typed `2`" guarantee is unreachable as written.                                                                            | **accepted**                                 | Decision 5 names the two ways out (promote the constant, or compute app-side and pass it in) and says that leaving it unsaid is how the `2` lands.                                                                                                                                                                     |
| A15 | DB-safety                                  | **`program_assignments` had no idempotency arbiter and no overlap guard**, while `db:seed` runs on every push to `main`.                                                                                                              | **accepted**                                 | The natural key, the NULL-`active_from` care, and the "at most one open assignment" partial UNIQUE are all named; `EXCLUDE USING gist` rejected as unprecedented here.                                                                                                                                                 |
| A16 | DB-safety · Reuse · Correctness            | The verdict row copied a **mutability** idiom and cited `day_readiness`, which **has no writer anywhere** and whose CHECK is only negatively proven; `DO NOTHING` + partial UNIQUE also makes a wrong verdict uncorrectable.          | **accepted**                                 | Both corrections recorded; the status CHECK is pinned with `assertCheckCoversConst`; `DO NOTHING` is kept **deliberately** with a guarded correction named as the repair path. `SKIP_REASONS` relabelled as proposed-by-0005, not existing.                                                                            |
| A17 | Correctness · DB-safety                    | The upsert omitted the **partial index's predicate** — a recorded `docs/lessons.md` trap.                                                                                                                                             | **accepted**                                 | `targetWhere: isNull(t.deletedAt)` written into the decision.                                                                                                                                                                                                                                                          |
| A18 | Architecture                               | Settle-on-write had **no error policy, no revalidation target, and fanned out across six writers**; MOT-1's streak renders on `/p` and nothing revalidates `/p`.                                                                      | **accepted**                                 | All four constraints named in decision 5, with the `resolveDeclaredDay` one-seam precedent and the measured "13 calls, none to `/p`".                                                                                                                                                                                  |
| A19 | Reuse · DB-safety                          | The three new tables adopted the **`quantity_slots` reference-table key idiom** instead of the household-authored one, and renamed an ordinal (`position`) that is already `idx`.                                                     | **accepted**                                 | One paragraph fixes all three tables to the `program_blocks`/`day_readiness` shape, with `quantity_slots`' table-specific reason cited, and the ordinal is `idx`.                                                                                                                                                      |
| A20 | Reuse                                      | The verdict's **status vocabulary was homeless**, beside four existing status lists in `packages/shared/src/enums.ts`.                                                                                                                | **accepted**                                 | Named as a `packages/shared` enum, built from or explicitly distinguished from `ENTRY_STATUS`, with ADR 0005's fourth-`skipped` warning cited.                                                                                                                                                                         |
| A21 | DB-safety                                  | The contract step races the **reader and the seed**, not just "writers" — and a seed whose `ON CONFLICT` names a dropped index **fails every later push**. No step had an observed-applied gate.                                      | **accepted**                                 | All three readers named, with the `0013` observed-applied gate and the runbook's re-fail consequence.                                                                                                                                                                                                                  |
| A22 | DB-safety                                  | `db:verify` runs migrations on an **empty** DB, so the backfill is a no-op there; and the role→type mapping the migration must inline would be a **fourth** copy.                                                                     | **accepted**                                 | Both in "Proofs owed", with the migration-0002 replay idiom as the pattern and a pin required on the inlined mapping.                                                                                                                                                                                                  |
| A23 | DB-safety · Scope                          | D4's discharge was wrong in both directions: the restore stub gates the **expand** PR (AGENTS.md says destructive _or backfill_), and `runbooks.md:206` is not as empty as claimed.                                                   | **accepted**                                 | Rewritten honestly, including that neither stub blocks the two tables actually authorized.                                                                                                                                                                                                                             |
| A24 | Scope                                      | The **changelog fragment claimed a panel that had not run** while the log was a placeholder.                                                                                                                                          | **accepted**                                 | The fragment now states the round count, and this log is filled.                                                                                                                                                                                                                                                       |
| A25 | Scope                                      | **Two tables covered the same six rows**, and three paragraphs announced they would not restate and then restated.                                                                                                                    | **accepted**                                 | Merged into one table keeping the "what it must not do" column; the Context block trimmed to the measured facts.                                                                                                                                                                                                       |
| A26 | Scope                                      | Open question 3 (block or workout) **decided the parent FK of the one table SCHED-1 is told to build now** while sitting in the open list.                                                                                            | **accepted**                                 | Promoted into decision 1 as a settled rejection and dropped from the open list.                                                                                                                                                                                                                                        |
| —   | Correctness · Reuse · Architecture (all 3) | **Every `docs/plan.md` citation was ~4 lines stale** — the branch's own edit to the SCHED-1 row shifted them — plus the `quantity_slots` quote was cited 600 lines off, and three claims described files this PR had already fixed.   | **accepted**                                 | Every cite re-measured against this worktree. The "already fixed" claims are reframed as corrected-in-this-PR.                                                                                                                                                                                                         |
| —   | Correctness · Reuse                        | `floorMod` vs `%` only agree here by luck of `slotCount = 2` and an even anchor.                                                                                                                                                      | **accepted**                                 | The equivalence proof must span pre-anchor dates and a three-slot case.                                                                                                                                                                                                                                                |
| —   | Architecture · Correctness                 | Decision 3's "the logged past is already safe" ignores the **nullable** `day_role` and the sessionless entry.                                                                                                                         | **accepted**                                 | Qualified, and it is the reason decision 5 keys on occurrence existence.                                                                                                                                                                                                                                               |
| —   | Scope                                      | Decision 1's **recurrence editor and its UX panel** were an invisible part of the bill.                                                                                                                                               | **accepted**                                 | Named in decision 1 as "the honest bill", with the `tech-debt.md:338` cost argument it answers.                                                                                                                                                                                                                        |
| —   | Architecture                               | `docs/roadmap.md` owes three new **seam** rows, none named.                                                                                                                                                                           | **accepted as a record, not a roadmap edit** | Listed in the backlog table. The seams table is edited by the PR that creates each seam, not by the ADR that predicts it — editing it now would claim seams that do not exist.                                                                                                                                         |
| —   | Scope                                      | Open question 4 (resolver package) is "a cheap move later", so it is a plan line, not ADR content.                                                                                                                                    | **accepted**                                 | Decided in Consequences against the corrected precedent, and dropped from the open list.                                                                                                                                                                                                                               |
| —   | Scope                                      | The `docs/plan.md` CAT-2 row gained a paragraph to explain a **non-interaction**; the roadmap correction was sufficient.                                                                                                              | **rejected**                                 | Kept, trimmed. The roadmap line was wrong for weeks and a reader starting from the backlog row would re-derive the question; one sentence there is cheaper than the second re-derivation. The ADR's own CAT-1/CAT-2 "unaffected" rows survive for the same reason — a row absent from the table reads as unconsidered. |
| —   | Scope                                      | Fold the whole document shorter; it is 394 lines.                                                                                                                                                                                     | **rejected in part**                         | Duplication cut (A25). But this draft is **longer**, not shorter, because the panel found fourteen blocking defects whose avoidance is exactly what an ADR is for, and because the "does not authorize" section is the one that stops the next plan over-reaching. ADR 0005 ran to 395 lines for the same reason.      |
| —   | Correctness                                | Five further stale `DAY_ROLE_BY_WEEKDAY` references exist; the draft flagged two.                                                                                                                                                     | **accepted, not fixed here**                 | All five listed in Consequences. They are in app code and tests, so a docs-only PR cannot fix them without reaching outside its concern — but a partial list is how a sweep stays partial.                                                                                                                             |

**No blocking concern survives in the text.** The single largest change is that this document no longer
authorizes what it decides: three of five tables, and the whole `DROP COLUMN` arc, now need a backlog
row and a plan of their own. The second largest is that decision 5 freezes what it judged instead of
trusting a derivation it had already argued was not reproducible.
