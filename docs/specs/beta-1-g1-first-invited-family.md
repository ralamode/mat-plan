---
# The lanes that run at the same time after chunk 0, read by `pnpm guides:check`
# (.claude/skills/write-spec/SKILL.md → Lanes). Each list holds only what its lane owns alone.
# Not a lane, owned by the contract owner and its integration steps: `packages/shared/src/program/`,
# `packages/shared/src/movements.ts`, `packages/shared/src/quantity-slots.ts`,
# `packages/shared/src/bodyweight.ts`, `packages/db/src/schema.ts`, `packages/db/src/writers/`,
# `packages/db/src/queries/`, `packages/db/src/erasure/`, `packages/db/scripts/`, `apps/web/lib/dal/`,
# `apps/web/app/design/program/`, `apps/web/components/movements/` (both lanes L and P need the picker),
# `docs/privacy/` (each PR that stores something new updates it, AGENTS.md).
lane-l-logging-ui:
  - apps/web/components/day/
  - apps/web/app/p/[profileId]/bodyweight-amend.tsx
  - apps/web/app/p/[profileId]/bodyweight-form.tsx
  - apps/web/app/p/[profileId]/bodyweight-receipt.tsx
  - apps/web/app/p/[profileId]/bodyweight-section.tsx
  - apps/web/app/p/[profileId]/bodyweight-section.test.tsx
  - apps/web/app/p/[profileId]/day-nav.tsx
  - apps/web/app/p/[profileId]/day-nav.test.ts
  - docs/features/day-page.md
lane-p-programs-ui:
  - apps/web/components/program-builder/
  - apps/web/app/programs/
  - docs/features/program-builder.md
lane-o-onboarding-and-ops:
  - apps/web/app/sign-in/
  - apps/web/components/onboarding/
  - apps/web/app/settings/
---

# Beta 1, gate 1 — the first invited family

> **Status: signed off by the maintainer, 2026-11-30.** Panelled by eight lenses, with a
> second pass by the four whose findings reshaped it. The maintainer answered the three questions the
> panel raised, and every finding is reconciled (§ Review-response log). This is the
> engineering spec for the first household outside the maintainer's own. It executes a product scope
> the maintainer settled in November 2026, and a clickable prototype the maintainer accepted on
> 2026-11-30 after five review rounds. Procedure: [`write-spec`](../../.claude/skills/write-spec/SKILL.md).
> Written against `main` at `ff753088`.
>
> _Roadmap alignment (2026-11-30): advances Beta 1's first gate. Checked against `ID-1`'s keep-open
> items: no profile is tied to a login, no age rule is added, and no athlete is pinned to a household
> (the setup screen binds a login, as AUTH-1 does). `IMPORT-1` and `MCP-1` come after Beta 1.
> Streaks (`MOT-1`) are gate 2, and read this spec's move facts._

## Where this sits

- **Milestone:** [Beta 1](../milestones/beta-1.md). ⚠️ That doc predates a re-plan and calls "one
  invited family" Beta 0. Beta 0 ended with the maintainer's own household on the fresh start
  (2026-11-26). The first outside family is now **Beta 1 gate 1 (G1)**; 3 to 5 families are gate 2
  (G2). Chunk 0 rewrites the milestone's stale lines.
- **G1 is two releases** (maintainer, 2026-11-30):
  - **G1a — the invite.** Only what the invited family uses. They start on The Daily Five, which
    is all bodyweight.
  - **G1b — straight after.** The weight work, which came from the maintainer's own household's week
    of use. It is the same decisions, built second.
- **Next:** G2's prototype rounds, streaks first. They can run while G1 is built.

## The goal

**G1a.** An invited parent signs in with Google and sets up their household. They add their
children, copy The Daily Five, choose each child's days, and log every day on a phone. When a day
goes wrong they fix it themselves: they move a missed workout, untick a set or correct a number. The
record says what was done and where each number came from. The maintainer can restore one household
alone. They answer the family's questions over a shared screen, never by entering the family's
household.

**G1b.** A movement's type decides its weight columns. Carries and timed loads get their own types.
A second labelled weight, the reviewed type map for the whole library, and Detailed weigh-ins
arrive.

## Decisions already made

Each is the maintainer's, dated, and not reopened here.

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Gate                          | Settled                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------ |
| D1  | **The movement's load class decides its weight columns.** Loaded strength, often loaded, loaded carry and loaded for time have one built in; on "often loaded" a blank weight is bodyweight. Calisthenics, static hold, conditioning and mobility/skill get one only from ⋯ More. A plain ✓ item gets none                                                                                                                                                                                                                                                                                                                          | G1b                           | 2026-11-30               |
| D2  | **At most two weight columns.** The kind (held, backpack, vest, ankle, wrist, or ankle + wrist as one total) is a **label** a person can change. A vest is never combined                                                                                                                                                                                                                                                                                                                                                                                                                                                           | G1b                           | 2026-11-30               |
| D3  | **⋯ More is quiet:** an icon-only, muted control. A visible "Add weight" exists only inside it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | G1b                           | 2026-11-30               |
| D4  | **No weight × height type**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | —                             | 2026-11-30               |
| D5  | **Weight × distance and weight × time** types, and a **one-time retype** of the catalog movements that need them, keeping every logged value. Afterwards a type is set once again                                                                                                                                                                                                                                                                                                                                                                                                                                                   | G1b                           | 2026-11-30               |
| D6  | **Later sets copy the last logged set's weight and reps**, muted, under a line saying so. ✓ on an untouched prescribed weight records it as prescribed                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | G1a (reps); G1b (weights)     | 2026-11-30               |
| D7  | **Every logged value keeps where it came from:** typed, copied from set n, as prescribed, as last time. A later engine must tell a typed number from a copied one                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | G1a                           | 2026-11-30               |
| D8  | **Once every set of an item is ticked, ⋯ More offers only the note** (the note is G2). A weight goes in by unticking a set, whose numbers stay in its fields. **"Add weight" asks which weight it is**: one answer, "No label" first, last time's kind chosen                                                                                                                                                                                                                                                                                                                                                                       | G1a (the rule); G1b (weights) | 2026-11-30               |
| D9  | **"Add an extra"** logs one item from the picker to today, outside the program                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | G1a                           | 2026-11-27               |
| D10 | **Weigh-ins:** one Weight by default, with its change since the last weigh-in in the same slot, and a soft note above an 8% change. **Detailed** (a household setting) adds Before practice, After practice and Before bed, and the Practice and Overnight differences                                                                                                                                                                                                                                                                                                                                                              | G1a (Simple); G1b (Detailed)  | 2026-11-27 to 11-30      |
| D11 | **Moving a missed workout:** any workout due in the last 7 days with no set logged (`MISSED_MOVE_WINDOW_DAYS = 7`, counted from the day it was first due) moves to today or a later day up to 13 days ahead. Yesterday's needs no reason; older needs one of Rest, Competition, Travel, Family or Other, with no health category. **It is refused onto a day that already has the same workout.** At most 2 moved onto one day. Stored as a fact (from, to, reason, who, when). The old day reads "Moved to <day> · <reason>". G2's streak excusal is derived from the fact by one removable clause, and these are the same reasons | G1a                           | 2026-11-27, 11-28, 11-30 |
| D12 | **Per-athlete days:** Put on with chosen days; "Move day" is the primary control; Change days is one tap deeper; Undo undoes the last change per athlete and program, until the day ends. "Move" means one day; program to program is "Switch"                                                                                                                                                                                                                                                                                                                                                                                      | G1a                           | 2026-11-27               |
| D13 | **A future start** with a 7-day preview                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | G1b                           | 2026-11-27               |
| D14 | **The picker shows "N picked · View"**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | G1a                           | 2026-11-30               |
| D15 | **"+ New item" asks** what is counted, then, unless it's "Just ✓", whether weight is usually, sometimes or rarely added, then Total or In each hand. The answers set the type and load class, once                                                                                                                                                                                                                                                                                                                                                                                                                                  | G1b                           | 2026-11-30               |
| D16 | **The G1 starter is The Daily Five**, an editable copy. The app says **"Written by mat-plan, not by AI"**; its review stays internal. It carries no weights. A second tap makes no second copy. There is no default program                                                                                                                                                                                                                                                                                                                                                                                                         | G1a                           | 2026-11-29, 11-30        |
| D17 | **Admission is email-bound, single-use and expiring,** and ends in-app where the household is created. The first family's second adult is bound by the existing `household-claim` correction, as an owner; in-app invites are G2                                                                                                                                                                                                                                                                                                                                                                                                    | G1a                           | 2026-11-26, 11-30        |
| D18 | **A signed consent form comes back before any child is added.** It is held off-app in Google Drive. No child's age is asked. Withdrawal at G1 is by runbook                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | G1a                           | 2026-11-26               |
| D19 | **The day comes from today's zone cookie** (`getActiveTimeZone`). A stored zone (athlete, with a household default) is G2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | G1a                           | 2026-11-26               |
| D20 | **The maintainer has no access path into a family's household.** Launch-week help, and entering a program a family asks for, happen over the parent's shared screen                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | G1a                           | 2026-11-30               |
| D21 | **Nothing in G1 calls a model.** The LLM never authors a load (AGENTS.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | all                           | —                        |

## What Beta 0 taught, and the rule here

From Beta 0's own record: FAM-1 planned 23 PRs on 2026-11-14 and built 72, and the program contract
changed 36 times after the freeze.

| Lesson                                                                                                                                                   | Rule                                                                                                                                                                                                                                                                                              | Enforced by                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| States nobody drew drove contract changes                                                                                                                | **Six named risky cases** (§ Test), each a case-table entry                                                                                                                                                                                                                                       | The case table                                                                                         |
| The fake and the real writers disagreed (un-tick with refused input: "not found" in the fake, "bad value" in the real action), and only review caught it | **One case table at the server-action layer.** The real runner covers every action. The fake runner covers the actions the preview route uses. The fake imports the same zod schemas and the same refusal lists (K12)                                                                             | A test job; red stops merges                                                                           |
| The count tripled                                                                                                                                        | **Ranges, until a chunk is planned.** Planned, discovered and unplanned are reported separately                                                                                                                                                                                                   | The status pointer, at each release                                                                    |
| Green alone failed in late plans                                                                                                                         | Each plan lists its importers, proofs and mutation patches before the panel reads it                                                                                                                                                                                                              | The plan template                                                                                      |
| Copy changed after screens existed                                                                                                                       | **One keyed copy deck,** read by the build. It holds no prototype-only strings (the About, grid and budget text)                                                                                                                                                                                  | A test that fails on a user-facing string with no key, in the files the lanes own                      |
| Privacy findings arrived after plans were done                                                                                                           | Each PR that stores something new updates the data inventory **in the same PR**, and names its erasure-graph position and whether it is exported                                                                                                                                                  | `db:verify` (graph completeness); the privacy lens                                                     |
| Lanes shared test data and ids                                                                                                                           | Per-lane id ranges and a test-athlete budget                                                                                                                                                                                                                                                      | The fixtures' id-file test                                                                             |
| Lanes wrote the same helper twice (two contract changes came from three lanes' first PRs)                                                                | **A cold first-PR dry run per lane** before the contract freezes: each lane lists the helpers, writers and shapes its first PR would add                                                                                                                                                          | The contract owner compares the lists; anything on two lists moves into the contract before the freeze |
| Merge churn came from a few shared files (about 233 of 378 commits on `main` touched one of six files)                                                   | **One file per entry** where nothing parses the file (changelog fragments already do this); no lane edits a generated list or an index table                                                                                                                                                      | `parallel-work.md` gate 6 (shared append-only files are sharded); `guides:check` for owned files       |
| The maintainer's queue set the pace (26 questions in one night; 19 open at the last handoff)                                                             | **Decision rights and one dated queue:** each question is stamped when asked and answered, recommendation first, five at most at a time. The contract owner decides an additive change (a new helper, fixture or preview state) the same day; a new field or a new list value is the maintainer's | The queue file (chunk 0); the median wait is reported at each release                                  |
| Lane load was lopsided (one lane went from 9 of 46 PRs to 20 of 72)                                                                                      | **A second builder named per chunk**, and load rebalanced at each slice                                                                                                                                                                                                                           | The order book at each slice (a report, not a check)                                                   |
| Late states came from data nobody imagined                                                                                                               | **Fixtures at launch scale with a named worst case per shape** (the longest name, the most items, a missing value, an archived athlete)                                                                                                                                                           | Chunk 0's fixtures; the six named cases                                                                |

## Before lanes start (the parallel-work gate)

Lanes start only when every line below is true. Each is one of `docs/parallel-work.md`'s gates, or a
Beta 0 rule above, checked against `origin/main`, not a working tree.

1. **Chunk 0 has merged** and `migrate.yml` applied its migration. Every K-shape has a named fixture
   parsed in a test, and **a contract test on both sides of each shape**: the consuming lane renders
   the fixture, and the producing side seeds the state the fixture describes, runs its real code and
   deep-equals the fixture.
2. **The cold first-PR dry run** is done for lanes L, P and O, and every helper on two lists is in
   the contract.
3. **The thin slice (chunk 2) is green on both runners.**
4. **`parallel-work.md` gates 1–6 pass:**
   - the lanes' paths are disjoint (`guides:check` reads this spec's frontmatter);
   - the contract is sufficient;
   - blocking work is observed landed;
   - the closed questions are written here;
   - the human decisions are made;
   - shared files are sharded.
5. **Per-lane ranges are assigned:** fixture ids, the test-athlete budget and `db:mutations`
   numbers.
6. **The migration queue is written down.** Chunks 1 and 7 hold every migration, one unapplied at a
   time. A lane needing a column asks for it and builds against a _pending_ fixture field
   (`parallel-work.md` → Once lanes run).
7. **The question queue and the order book exist.**

After this spec merges, a change to a criterion is a dated **Delta** block at the top, never an
in-place edit (`write-spec`).

## The data contract (chunk 0)

Each shape lives in `packages/shared` with its zod schema, inferred type and a **named fixture**
parsed in a test. Each extends what exists, named here.

| #   | Shape                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Extends                                                                                                                                                            | G1                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| K1  | `TRACKING_TYPES` + `weight_distance`, `weight_time`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `movements.ts`; the CHECK `movements_tracking_type_check`                                                                                                          | **G1b.** The const and the CHECK swap ship **in one PR** (`db:verify`'s `assertCheckCoversConst` checks both ways). `weight_time` keeps its time in `primary`, as `time_sets` does, and its weight in `load`. `weight_distance` keeps distance in `distance` and its weight in `primary`. **So the retype moves no stored value**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| K2  | **Weight storage: a slot is a role, the kind is a label.** `primary` holds the type's own measure. **Where the built-in weight goes is one field per type in `TRACKING_TYPE_FIELDS`** (`builtInWeightSlot`), so no reader restates the rule: `primary` for `weight_reps`, `weight_distance`, `distance` and `reps` (their primary is free or already mass), **`load`** (new, mass) for `weight_time`, `time_sets`, `duration` and `count`, none for `check`. **`added`** (new, mass) holds the second weight, or a ⋯ More weight. A nullable **`kind`** column (text + CHECK: `held`, `pack`, `vest`, `ankle`, `wrist`, `ankle_wrist`) goes on `entry_set_quantities` and `prescription_quantities`. At most two mass values per set: built-in plus `added`. This cap is enforced by the app, not the database (the unique index is per slot); a db:verify assertion proves no set holds more than two | `quantity-slots.ts`; `TRACKING_TYPE_FIELDS`; `fillRowValues`; `itemUnit`; `entryUnitFor`; `prescribedText`; `csv/load.ts`                                          | **G1b.** New slot rows arrive through the seed (`seed.ts` DO NOTHING on code + dimension), with the composite-FK pairs first (lessons → composite FK). `fillRowValues` takes K5's column list, not the type. Each mass value carries its own unit. `entries.unit` keeps meaning what it means today for each existing type, and for the new types it is the unit of the non-weight measure (the distance's or the time's), so a `weight_distance` row logged before the retype reads the same as one logged after. The existing `vest`, `ankle` and `wrist` slots are left as they are and read as `added` with that kind; an expand → contract to retire them is G2                                                                                                                                                                                                                                                                                                                                                                             |
| K3  | **Load class** (`LOAD_CLASSES`: `loaded_strength`, `often_loaded`, `loaded_carry`, `loaded_time`, `calisthenics`, `static_hold`, `conditioning`, `mobility_skill`) and **load basis** (`total`, `each_hand`, `each_side`). **Bodyweight-allowed is derived** (`often_loaded`, or `movements.is_bodyweight` on a loaded class), never stored. Not "family": `catalog/families.ts` already names the browse tree                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `movements` columns `load_class`, `load_basis` (text + CHECK, nullable; NULL reads as "not set", and the day treats it as calisthenics: a weight only from ⋯ More) | **G1b.** Catalog movements get theirs from a **reviewed slug map**, so the 626 approval hashes stay unchanged, delivered by the seed. Household movements are set once by "+ New item", in the writer `findOrCreateTypedMovement`, beside `trackingType`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| K4  | **Value origin** (`VALUE_ORIGINS`: `typed`, `copied`, `prescribed`, `last`, plus `origin_set`). It is not "value source": `entries_value_source_check` means movement vs metric. **`unknown` is how a NULL reads in a DTO, never a stored value**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `entry_set_quantities`, `entry_sets` (for reps)                                                                                                                    | **G1a.** Migration 1a adds **nullable columns only** (an insert from code deployed before the G1 writers must still succeed). After the G1 writers are deployed, a later PR adds `CHECK (value_origin IS NOT NULL OR created_at < '<cutoff>') NOT VALID`, and a further PR runs its VALIDATE. Pre-G1 rows stay NULL, and updates to them (`updateEntrySetRows`, a revive's soft-delete) still pass. **The server recomputes every origin except `typed`** against the stored values: `copied` must equal set n's value now, and `prescribed` must equal the target                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| K5  | `DayItem` columns and `DayRow` values                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `day-shapes.ts:dayPlanSchema`; `rowWriteSchema`                                                                                                                    | **G1a:** each logged value carries its origin, and **today's and yesterday's unticked sets carry their values and origins**, so an untick survives a reload. **G1b:** each item lists its weight columns (slot, kind, unit, target, basis, built-in or added). A fixture carries an unknown slot and an unknown field, and every reader tolerates both                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| K6  | **Workout move** `{ id, profile, assignment, workout, fromDay, toDay, reason?, movedBy, clientId }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | new table `workout_moves`, household-scoped                                                                                                                        | **G1a.** `MOVE_REASONS = rest, competition, travel, family, other`; MOT-1's excused-day reason uses this list. `MISSED_MOVE_WINDOW_DAYS = 7`, `MOVE_AHEAD_DAYS = 13`, `MAX_MOVED_ONTO_DAY = 2`. **One live move per (profile, assignment, workout, from_day), unique.** The cap is checked under a lock on the athlete's **profile** row (it counts per athlete per day, across programs). **The resolver, `isScheduledOn`, the un-tick writer and the amend writer read `workout_moves`:** a move adds its workout to the target day and removes it from the old day, so a ✓ on the new day is accepted and one on the old day is refused (`not_scheduled`). `moved_by` is an FK to `household_members.id`, `ON DELETE SET NULL`, taken from the session, never the body. Erasure: in `HOUSEHOLD_GRAPH` and `ATHLETE_GRAPH`, with the `AND` predicate `program_assignments` uses. Exported: no (a schedule fact, not a logged value), stated in the notice                                                                                      |
| K7  | **Per-athlete days, dated**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `assignDraftSchema` (+ weekdays, one or more); `program_assignment_weekdays` (+ `effective_from`)                                                                  | **G1a.** The resolver (`resolveDayPlan`) **and** the ✓ check (`isOnProgramThatDay`, `isScheduledOn`) move to `assignmentDueOn` together (`scheduled.ts` says they must). **Weekday rows are dated:** `effective_from` and `effective_to` (inclusive, NULL while open). Adding a day writes a row from today; dropping one sets `effective_to` to yesterday, never deletes it; the partial unique key becomes (assignment, weekday, effective_from). So a past day's list never changes. "Move day" writes a K6 row with `reason` empty, not a weekday change. Undo reverses the last K6 row or the last weekday change for that athlete and program. This is an ADR 0007 amendment, in chunk 0                                                                                                                                                                                                                                                                                                                                                   |
| K8  | **Weigh-in slots** `BODYWEIGHT_CONTEXTS + pre-practice, post-practice, bedtime` (V1-32's spelling, which the CSV `context` column already writes), plus `WEIGH_INS_MODES = simple, detailed` and named thresholds `BODYWEIGHT_SOFT_CHANGE = 0.08` and `FAR_WEIGHT` beside `BODYWEIGHT_BOUNDS`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `bodyweight.ts`; `bodyweightSlot`; `households`                                                                                                                    | **G1a:** the 8% note on the existing morning weigh-in. **G1b:** the three slots; a CHECK on `entries.context` for bodyweight rows only (NOT VALID, then VALIDATE in a later PR); a NULL context reads as `morning`; `households.weigh_ins_mode`. Marks V1-32 delivered                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| K9  | **Extra** `{ clientId, profile, day: today, movement, sets?, amount? }` (`weight?` in G1b)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `entries`, outside any prescription                                                                                                                                | **G1a.** Today only; removable with Undo while the day is open; exported                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| K10 | **New item**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `newItemSchema`, `findOrCreateTypedMovement`                                                                                                                       | **G1b.** `{ name, counts: reps \| time \| distance \| check, weight?: usually \| sometimes \| rarely, basis?: total \| each_hand }`. `weight` is required unless `check`. One exported table maps the answers to a type and a load class                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| K11 | **The starter**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `seedProgramFixtures`' `World` path (`writers/program/seed-fixtures.ts`), not `copyWorkout`, which needs a live workout                                            | **G1a.** The Daily Five as one exported `World`-shaped constant; "Make an editable copy" writes it through that path, once per household                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| K12 | **Refusals**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `PROGRAM_REFUSALS`, `ROW_REFUSALS`                                                                                                                                 | **G1a.** New reasons, each added to the existing lists: `already_on_day`, `past_day`, `started`, `reason_required`, `out_of_window`, `undo_expired`, plus the existing `limit_reached` (the cap). Each action gets a `clientId` and a column: anyone, or owner only (at G1 every cell is "anyone"). No refusal sends a value or an id to Sentry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| K13 | **Admission** `admissions { email (lower-cased), expires_at, used_at, household_id? }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | new table; the setup DAL                                                                                                                                           | **G1a.** Issued by a guarded correction (dry run by default, the email from the environment), after the signed form is back; no token: the match is the adult's verified primary email, read from Clerk's Backend API. On use it records its household, is erased with it (`HOUSEHOLD_GRAPH`), and an unused one is deleted 30 days after it expires; its own inventory line. The server checks it, because the Clerk access mode can't be read and production runs `Waitlist`. Setup needs a signed-in adult with **no membership** and an **unused, unexpired admission for their verified primary email**. The household, the membership (owner) and `used_at` are written in **one transaction**, and `uq_household_members_clerk_user` keeps it single. With no admission the adult sees "not linked yet". That is where the second adult lands before `household-claim` binds them. An `ALLOWED_UNSCOPED` entry with its reason. The household name: required, at most 60 characters, no control characters, never in a header or filename |

## Acceptance criteria

A test can fail each one; the ones marked **checklist** are launch gates instead. **L** logging,
**P** programs, **C** catalog, **O** onboarding and ops. G1b criteria are marked.

### Logging

- **L1** _(G1b)_ The day **shall** draw an item's weight columns from its movement's load class.
  A loaded class gets one built-in column, any other class none until ⋯ More adds one, and an item
  **shall** never have more than two.
- **L2** _(G1b)_ **When** a weight field is untouched and ✓ is pressed, the system **shall** take
  the first of these that applies:
  1. the weight of the set before it, stored `copied`;
  2. the target, stored `prescribed`;
  3. on a built-in column with no target, last time's weight, stored `last`;
  4. on an often-loaded column, bodyweight (`is_bodyweight = true` and no mass value);
  5. on a ⋯ More column, no weight.

  **If** none applies on a built-in column, **then** it **shall** refuse with "Enter the weight,
  then ✓". A typed 0 means none on an optional or added column, and it **shall** be refused on a
  required one. Under a copy, the copy line **shall** say "0 = bodyweight" or "0 = no weight".

- **L3** Every value a G1 writer stores **shall** carry an origin that the server recomputed
  (K4). A db:mutations patch that drops the origin in one writer **shall** turn `db:verify` red.
- **L4** **While** an earlier set is logged, an unlogged set **shall** show its reps (and, in G1b,
  its weight) muted. ✓ **shall** store them `copied` from that set. A typed value **shall** be
  `typed`. The logged cell **shall** read "as set n" only while set n still holds that number, and
  "copied" otherwise. The announcement **shall** say "copied from set n" only when nothing was typed.
- **L5** **When** a set is unticked, its fields **shall** hold its numbers, including after a page
  reload (today and yesterday). **When** ✓ is pressed with nothing changed, the stored set **shall**
  equal the one before, values and origins, with ids and `client_id` excepted.
- **L6** **If** ✓ is pressed while that set's own field holds an unsaved or in-flight change,
  **then** the system **shall** commit the change and keep the set logged. A row's writes are
  queued one at a time on the client (`use-row.ts`); the component test holds the field's save
  open, presses ✓, then releases it. No timer.
- **L7** **When** every set of an item is ticked, its ⋯ More **shall** offer only the hint to untick
  a set (and the note, at G2). **When** "+ Add set" adds a set, the item **shall** stop looking done
  until that set is ticked, and an unticked added set **shall** offer "Remove set n". The workout's
  progress count follows contract invariant 13: an added set counts once it is logged.
- **L8** _(G1b)_ "Add weight" **shall** ask which weight it is: one answer, "No label" first, last
  time's kind chosen. A second weight **shall** ask too, may combine ankle + wrist, and **shall**
  never combine a vest.
- **L9** _(G1b)_ **If** a typed weight is more than `FAR_WEIGHT.times` its reference and more than
  `FAR_WEIGHT[unit]` above it (an each-hand column: `FAR_WEIGHT.eachTimes`), **then** ✓ **shall**
  store nothing and show the note. The reference is the target, or else the last weight logged in
  that column. A ✓ within `SURE_GRACE_MS` of the note **shall** be ignored. "Save N lb" or a ✓ after
  the grace **shall** store the number. A number stored past the note by a ✓ (not by Save)
  **shall** not be copied to later sets. A logged set's weight field gets the same note.
- **L10** _(G1b)_ "Remove the weight" on a column added that day **shall** remove the column and
  the weights today's sets stored in it. Undo **shall** restore both from a server snapshot, and
  **shall** be withdrawn at the next write on that item.
- **L11** "Add an extra" **shall** store one entry for today only. It **shall** be removable with
  Undo while the day is open, and **shall** appear in the export.
- **L12** The weigh-in **shall** show one Weight and its change since the last weigh-in in the same
  slot. _(G1b)_ **While** the household is Detailed, "+ Add another weigh-in" **shall** offer Before
  practice, After practice or Before bed. In either mode every logged weigh-in **shall** show, and
  Practice and Overnight **shall** show whenever both ends exist.
- **L13** **If** a weigh-in differs from its reference by more than `BODYWEIGHT_SOFT_CHANGE`,
  **then** the first ✓ **shall** store nothing and show the note. A ✓ within `SURE_GRACE_MS`
  **shall** be ignored, and a later ✓ **shall** store it. The reference is the last weigh-in in the
  same slot, or in Detailed, the nearest from the last two days.
- **L14** **While** a day other than today is shown, a "Today" control **shall** sit on its own row,
  and the day arrows **shall** keep their positions.
- **L15** Previous **shall** never show a bare number beside a weight column. A row with no stored
  weight under a column reads "— × 20 sec".
- **L16** **After each action, focus shall land where the accepted prototype puts it**, and the live
  region **shall** say what it says:
  - a refusal focuses its own field;
  - a soft note takes focus and the region stays quiet;
  - after Remove, Undo takes focus;
  - after an untick, focus stays on ✓ and the untick is said.

  Every control **shall** be at least 44 px, and the day page and every sheet **shall** fit 320 px
  with 200% text. Playwright, at the widths AGENTS.md names, plus 320.

### Programs

- **P1** Put on **shall** require at least one weekday. **When** a day is not among an athlete's
  weekdays on that day, that athlete's day **shall** not list the workout, and a ✓ on it **shall**
  be refused (`program_changed`). **After** Change days, every past day's list **shall** be
  unchanged.
- **P2** "Move day" **shall** move one athlete's one unstarted workout to today or a later day, up to
  `MOVE_AHEAD_DAYS`, across a week's end. **Refused:**
  - a started workout (`started`);
  - a past target (`past_day`);
  - a day already holding that workout (`already_on_day`).

  Change days **shall** name what it adds and drops. Undo **shall** reverse only the last change
  for that athlete and program until the day ends (`undo_expired` after), and **shall** be refused
  with a named way out otherwise.

- **P3** **When** a workout due within `MISSED_MOVE_WINDOW_DAYS` has no logged set and is moved,
  the system **shall** store one K6 fact. **Refused:**
  - a move twice from the same day (unique);
  - a move older than yesterday with no reason (`reason_required`);
  - a move onto a day holding the same workout (`already_on_day`);
  - a move onto a day already at `MAX_MOVED_ONTO_DAY` (`limit_reached`), including under two
    concurrent requests (a real-only case).
- **P4** The old day **shall** read "Moved to <day> · <reason>" (no reason for yesterday's). The new
  day **shall** list the workout, and ✓ on it **shall** be accepted.
- **P5** _(G1b)_ Put on **shall** accept a start up to a named limit ahead (placeholder 56 days), and
  **shall** preview the next 7 days for that athlete.
- **P6** _(G1b)_ An item's type in the builder **shall** come from its movement. ⋯ More on a
  calisthenics or hold item **shall** add a prescribed weight (target and kind optional), the day
  **shall** show that column, and the frozen prescription text **shall** include it
  (`prescribedText`).
- **P7** _(G1b)_ "+ New item" **shall** refuse a missing name, a missing count, or a missing weight
  answer unless the count is "Just ✓", and **shall** refuse a name already in the household or the
  library. The movement's type and load class **shall** follow K10's table and **shall** never
  change after that.
- **P8** **While** a picker sheet holds picks, its footer **shall** show "N picked · View". View
  **shall** list them with Remove and Put back. Cancel or ✕ inside "+ New item" **shall** return to
  the list with the picks kept.

### Catalog (all G1b)

- **C1** Every catalog movement **shall** have a load class, and a basis where it is loaded, from
  the reviewed map. A test **shall** fail on a slug with none.
- **C2** The retype **shall** change only the listed movements. The catalog source and approval
  lines are edited, and the database rows change by a guarded correction (`household_id IS NULL`,
  slug in the list, `modality IS NOT NULL`, current type as expected, `EXPECT_*` count gates). Every value logged against
  them **shall** read the same after (K1 moves no value). A second run **shall** be refused.
- **C3** After C2, the append-only check **shall** fail any type change. Its one exception is a
  dated list of exactly those slugs. CAT-3 A3's plan point 5 ("a real type change is a new
  movement") is amended in that PR.
- **C4** A corrected catalog field **shall** reach every database (CAT-3 A3). A test on a seeded
  database **shall** fail when it doesn't.
- **C5** A household **shall** be able to rename its own movement, as MOV-1's plan has it.

### Onboarding and ops

- **O1** An adult with an unused, unexpired admission for their verified email and no household
  **shall** land on setup: the privacy notice, the household name, then the first athlete.
  Creating it **shall** make them an owner and use the admission, in one transaction.
  **Refused, each a named test:**
  - no admission;
  - a used admission;
  - an expired admission;
  - an admission for another email;
  - a removed member (no admission);
  - a double submit (one household).

  An adult with no admission **shall** see "not linked yet".

- **O2** "Try the starter" **shall** show The Daily Five read-only with the copy-deck string
  "Written by mat-plan, not by AI". "Make an editable copy" **shall** create one household program,
  and a second tap **shall** say "You already have a copy".
- **O3** No writer, DAL function or zod schema outside `schema.ts` **shall** name `birthdate` or an
  age field (a test greps for them).
- **O4** Every column of a table in `HOUSEHOLD_GRAPH` **shall** appear in
  `docs/privacy/data-inventory.md` §1a (a test). Each G1 PR that adds one adds its line, and the
  notice line where one is owed. New in G1a:
  - the household name;
  - admissions (an invitee's email, before they sign up; erased with the household or 30 days after expiry);
  - move facts, reasons and `moved_by`, the first record of who did what, so the notice's "we don't
    record who did what" changes;
  - value origins;
  - extras;
  - the signed form, held in Google Drive, which becomes a processor in §7;
  - Clerk holding an invitee's email before sign-up.

  New in G1b: the three weigh-in times (the notice names them), added weight and its kind, and the
  household mode.

- **O5** _(checklist, before the invite)_
  - OPS-3's single-household restore, rehearsed;
  - the feedback link: an email to the maintainer, **never the public repo's issues**;
  - a tester guide;
  - runbooks for a wrong entry, account recovery and **consent withdrawal** (what is erased, using
    the erasure runbooks; the form is deleted with the household), each walked once;
  - a one-page incident procedure;
  - the waitlist's retention, stated;
  - a withdrawn-movement runbook;
  - the maintainer confirms The Daily Five's definition, which is model-drafted and unconfirmed
    today (`docs/programs/daily-five-default.md`). The LLM may draft a definition a human confirms.

## The test of the contract

1. **One case table, two runners, at the server-action layer.** A case is a fixture, a day and
   steps; each step is a call, its input and the expected answer, refusals included.
   - **The real runner** drives every server action on an in-process migrated database, with the
     session mocked.
   - **The fake runner** drives the preview's fake (`apps/web/app/design/program/fakes.ts`) for the
     actions the preview uses.
   - The first case is Beta 0's un-tick-with-refused-input disagreement.
   - **Groundwork:** the fixture-to-rows code becomes importable by the web tests, reusing
     `seedProgramFixtures`, and the fake takes the day from the test.
2. **A clock the test sets,** reusing `getActiveLocalDay(now)`, so a case can cross midnight.
3. **Six named risky cases:**
   - an archived athlete on each screen;
   - a moved workout onto a day with a due one;
   - an untick across a reload;
   - a Change days followed by reading a past day;
   - a pre-retype row (G1b);
   - a household with no program.

   Layout cases (two weight columns at 320 px) belong to Playwright.

4. **Real-only, stated:** locks, another household, the database clock, and races. The cap under
   two concurrent requests runs against a real Postgres in the e2e job.

## Chunks, in order

Ranges, not counts. **G1a: about 22 to 30 PRs. G1b: about 15 to 22.** Beta 0 built about three for each
one planned, so expect more. One migration unapplied on `main` at a time; a NOT VALID and its
VALIDATE go in separate PRs (AGENTS.md).

| #   | Chunk                                                                                                                                                                                                                                                                                                                                                                                          | PRs  | Why it is here                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------- |
| 0   | **The contract:** K4–K7, K9, K11–K13 as shapes and fixtures; the copy deck; the case-table groundwork and its first case; the ADR 0007 amendment (dated weekdays, moves as facts); moving `lib/dal/day/`, the row actions and `lib/dal/program/` into `day-writers.md` and `program-writers.md`, so the contract owner's writer PRs don't edit a lane's guide; the milestone doc's stale lines | 3–5  | Every lane reads it. Beta 0's contract changed 36 times after its freeze                                    |
| 1   | **G1a migrations, one at a time:** (a) value origin columns, nullable only; (b) weekday `effective_from` and `effective_to`, with the new unique key; (c) `workout_moves`; (d) `admissions`; then, after the G1 writers deploy, (e) the dated origin CHECK NOT VALID and (f) its VALIDATE                                                                                                      | 6    | Expand only. (a) precedes the thin slice; (b) P1; (c) P3; (d) O1; (e) only once every writer sets an origin |
| 2   | **The thin slice:** a reps item end to end, from fixture to fake to real action to the day page, with origin (L3), copy forward (L4) and untick across a reload (L5). Both runners green                                                                                                                                                                                                       | 2–3  | The contract is proved on one real path before anything widens it                                           |
| 3a  | **Logging G1a, lane L:** L6, L7, L11, L12 (Simple), L13, L14, L15, L16                                                                                                                                                                                                                                                                                                                         | 6–8  | After chunk 2                                                                                               |
| 4a  | **Programs G1a, lane P:** P1 (weekdays: resolver and ✓ together), P2, P3, P4, P8                                                                                                                                                                                                                                                                                                               | 6–8  | P1 changes "due"; it lands before P3, which defines "missed" by due. Runs alongside lane L after chunk 2    |
| 5a  | **Onboarding and ops, lane O:** O1 (admission and setup), O2 (starter), O3, O4's test, O5                                                                                                                                                                                                                                                                                                      | 5–7  | O5's restore drill is the maintainer's and can start now. O1 needs migration 1d                             |
| 6   | **The invite week:** the maintainer's household runs the G1a build for a week; the real-only cases; the launch checklist. **The invite**                                                                                                                                                                                                                                                       | 1    | The G1a gate                                                                                                |
| 7   | **G1b migrations:** (a) types CHECK swap with K1's const; (b) `load`/`added` slot seeds + `kind` columns; (c) load class and basis columns; (d) the weigh-in context CHECK NOT VALID + the household mode; (e) its VALIDATE                                                                                                                                                                    | 5    | Order: (a) before the retype; (b) before any weight column; (c) before "+ New item" writes a class          |
| 8   | **Catalog G1b:** CAT-3 A3 (C4); the reviewed load-class map (C1); then the retype (C2, C3); MOV-1 (C5)                                                                                                                                                                                                                                                                                         | 4–6  | A3 first, or nothing corrected reaches production                                                           |
| 9   | **Weights G1b, lanes L and P:** L1, L2, L8, L9, L10, L12 (Detailed); P5, P6, P7                                                                                                                                                                                                                                                                                                                | 6–10 | After chunks 7 and 8                                                                                        |

**Can run in parallel:** lanes L, P and O after chunk 2. The OPS-3 drill from today.

## Lanes

| Lane                  | Owns (frontmatter)                                                                                              | Reads               | Exit                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------- |
| L, logging UI         | `components/day/`, the bodyweight and day-nav files, `day-page.md`                                              | K4, K5, K8, K9, K12 | L criteria green on the case table and in e2e |
| P, programs UI        | `components/program-builder/`, `app/programs/`, `program-builder.md`                                            | K6, K7, K10–K12     | P criteria green                              |
| O, onboarding and ops | `app/sign-in/`, `components/onboarding/` (setup, and the first run's read-only starter screen), `app/settings/` | K11–K13             | O criteria green; O5 checked                  |

Writers, queries, schema, shared shapes, the DAL, the picker and `docs/privacy/` stay with the
contract owner (see the frontmatter comment). A lane that needs a writer change asks for it. Until it
lands, the lane builds against a fixture marked _pending_ (`docs/parallel-work.md` → Once lanes
run). Chunk 0 sets per-lane id ranges and a test-athlete budget.

## Assumptions

| Assumption                                                                                                                                 | How to check                                  | If false                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| A1 No logged row in production uses the `vest`, `ankle` or `wrist` slots                                                                   | A read-only count in chunk 7's plan           | If any do, chunk 7b's plan maps them before any reader treats them as `added`, so one set never shows two `added` values |
| A2 Most of the 626 library movements' load classes follow from modality, pattern, type and `is_bodyweight`, leaving a short list to review | A script in chunk 8 counts the ambiguous ones | Chunk 8 grows                                                                                                            |
| A3 The DAL can read a user's verified primary email from Clerk's Backend API                                                               | Chunk 5a's plan, against the pinned SDK       | No fallback through a dashboard-set claim (the repo can't read it); setup waits until it can                             |
| A4 One family for two weeks gives enough signal for G2                                                                                     | The maintainer, after the two weeks           | —                                                                                                                        |

## Out of scope

- **G2:**
  - streaks and excused days;
  - the history feed;
  - in-app invites, roles and confirm-it's-you;
  - rotation;
  - program copy and archive;
  - the item note and the "Last time" peek;
  - a stored zone (the athlete's, with a household default, per `active-timezone.ts`);
  - an in-app consent record;
  - the audit table;
  - retiring the `vest`, `ankle` and `wrist` slots.
- **After Beta 1:** program import (`IMPORT-1`), the MCP connector (`MCP-1`), offline, the
  progression engine.
- **Docs fixed in chunk 0:**
  - `docs/milestones/beta-1.md`: Beta 0 is called "one invited family", and its feature table is
    stale;
  - `docs/roadmap.md`: OPS-3 is said to gate "Beta 0's exit";
  - `.github/SECURITY.md`: state the facts only (a form is signed before a child is added, where it
    is held, how to withdraw), with no claim that this is legally sufficient;
  - `docs/specs/crud-1-fix-it-yourself.md` criterion 31: six sessions, but the preview is 7 days;
  - `docs/specs/cat-3-movement-library.md`: 587 movements, but there are 626;
  - `docs/plans/mov-1-rename-movement.md`: still says "unfiled".

## Risks

| Risk                                                             | Mitigation                                                                                                           |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A copied number is stored as typed, and a later engine trusts it | K4: the server recomputes every origin but `typed`; L3's mutation patch                                              |
| An uninvited or removed account creates a household              | K13: a server-checked admission, in one transaction; O1's six refusals                                               |
| Per-athlete days change "due" for the maintainer's household     | K7: the resolver and the ✓ move together; weekday changes apply from today; P1's past-day check                      |
| The retype misreads logged values                                | K1: `weight_time` keeps time in `primary`, so no value moves; the guarded correction; an inverse correction is ready |
| Two parents move one workout twice, or past the cap              | K6's unique key and the lock; P3's concurrent case                                                                   |
| A family's data reaches a public place                           | The feedback link is an email, never the repo's issues; no refusal sends values to Sentry                            |
| The LLM rule                                                     | Nothing calls a model; the starter has no loads; the maintainer confirms its definition (O5)                         |

## Launch and rollback

- **Who sees it first:** the maintainer's household runs G1a for a week (chunk 6). Then one invited
  family, after their signed form is back and an admission is issued for their email.
- **What is watched:** Sentry errors, the feedback email, and a weekly screen-share check-in with the
  parent. **Stop** on any cross-household read, any stored origin that is wrong, or any lost logged
  value.
- **Rollback:**
  - an expand migration is undone by omission (code stops reading it);
  - a data step (the retype) is undone by an **inverse correction** guarded on the new values, and
    the restore branch cut before it is for reading and diffing, never for restoring production,
    which would discard every household's later writes;
  - one household is restored alone through OPS-3's path.
- **What can't be rolled back:** the rows the family wrote, which are theirs and stay in their
  export, and their signed form, which stays with the maintainer until they withdraw.

## Context read

- **Guides that own the touched files:**
  - `day-page.md`, `day-writers.md`, `program-contract.md` (invariants 13, 15, 16, 18, 22);
  - `program-builder.md`, `program-writers.md`, `strength-logging.md`;
  - `write-path.md`, `movement-picker.md`, `catalog-data.md`.
- **Decisions and docs:**
  - ADR 0007, ADR 0009;
  - `docs/plans/assign-1-assignments.md` and `sched-1-scheduling-model.md` (both "revise");
  - `mov-1-rename-movement.md`, `cat-3-after-the-fresh-start.md`;
  - `docs/specs/cat-3-movement-library.md`, `crud-1-fix-it-yourself.md`;
  - `docs/programs/daily-five-default.md`;
  - `docs/runbooks.md` (Clerk access mode, `household-claim`, deletion), `docs/privacy/notice.md`,
    `data-inventory.md`;
  - `.github/SECURITY.md`;
  - `docs/lessons.md` (composite FKs, a dark column, rotated `clientId`, weekday-dependent e2e).
- **Code:**
  - `movements.ts:TRACKING_TYPES`, `quantity-slots.ts`;
  - `program/pieces.ts` (`TRACKING_TYPE_FIELDS`, `fillRowValues`, `itemUnit`);
  - `day-shapes.ts`, `program-shapes.ts` (`assignDraftSchema`, `newItemSchema`);
  - `bodyweight.ts`;
  - `schema.ts` (`movements`, `entries`, `entrySets`, `entrySetQuantities`, `sessions`,
    `programAssignments`, `programAssignmentWeekdays`, `households`, `householdMembers`);
  - `queries/day/day-plan.ts`, `scheduled.ts`;
  - `writers/day/log-row.ts`, `writers/program/assign.ts`, `seed-fixtures.ts`,
    `movement-catalog.ts`, `seed.ts`;
  - `scripts/corrections/registry.ts`, `verify/harness.ts`;
  - `catalog/approvals.ts`, `catalog/families.ts`;
  - `lib/dal/session.ts`, `household.ts`, `active-timezone.ts`;
  - `design/program/fakes.ts`, `csv/load.ts`, `prescribed-text.ts`.

## Review-response log (2026-11-30)

Eight lenses: correctness, scope, architecture, reuse, db-safety, security, privacy, and UX
fidelity against the accepted prototype. Each read the first draft.

**The maintainer's answers to the three questions the panel raised:**

1. **G1 splits at the invite** (scope).
2. **A missed workout is refused onto a day that already has it** (correctness P0).
3. **Screen share only; no access path into a family's household** (security, privacy).

**Accepted:**

| Finding                                                                                                                                                                                     | Lens                                          | Change                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup gated only by a Clerk setting nobody can read; production is `Waitlist`; removed members reach state C                                                                                | security P0                                   | K13: a server-checked admission in one transaction; O1's six refusals; A1 deleted                                                                    |
| Same workout twice on one day collides with the session key                                                                                                                                 | correctness P0                                | D11, P2 and P3 refuse `already_on_day` (maintainer)                                                                                                  |
| The retype would read logged times as weights                                                                                                                                               | db-safety B1, architecture P1, correctness P1 | K1: `weight_time` keeps time in `primary`; no value moves                                                                                            |
| Const before CHECK turns `db:verify` red                                                                                                                                                    | db-safety B2                                  | K1: one PR                                                                                                                                           |
| Kind-as-slot breaks matching, amends and the two-mass cap                                                                                                                                   | architecture P1                               | K2: slot = role (`primary`, `load`, `added`) + a `kind` label column. A5 deleted                                                                     |
| The second adult would create a second household                                                                                                                                            | security P1                                   | K13: no admission means "not linked yet"; `household-claim` named                                                                                    |
| The maintainer's look "through the app" has no safe path                                                                                                                                    | security P1, privacy P1                       | D20: screen share (maintainer)                                                                                                                       |
| Origins taken on the client's word; Undo payloads from the client                                                                                                                           | security P1, correctness P1                   | K4: the server recomputes; L10 restores from a server snapshot                                                                                       |
| `movedBy` unspecified, the first who-did-what record                                                                                                                                        | privacy P1, architecture                      | K6: FK to `household_members.id`, SET NULL, from the session; O4's notice change                                                                     |
| The consent form is a new store with no withdrawal path; the feedback link has no destination                                                                                               | privacy P1                                    | O4 (Drive as processor), O5 (withdrawal runbook; email, never issues)                                                                                |
| New stores have no erasure answer                                                                                                                                                           | privacy P1, db-safety                         | K6 names its graph position and predicate; O4's test                                                                                                 |
| Weekday changes rewrite the past (ADR 0007 decision 5); the ✓ check must move with the resolver                                                                                             | architecture P1, correctness P1               | K7: `effective_from`; resolver and ✓ together; P1's past-day check                                                                                   |
| L5 across reloads has no shape; "deep-equal" undefined                                                                                                                                      | correctness, db-safety                        | K5 carries unticked sets; L5 excepts ids                                                                                                             |
| L2 contradicts the copy rule; bodyweight has no stored form                                                                                                                                 | UX P1, correctness P1                         | L2: the prototype's five-step order; bodyweight = `is_bodyweight` with no mass value                                                                 |
| P2's "that week" is not the prototype's; started and past refusals missing                                                                                                                  | UX P1                                         | P2: up to 13 days ahead; `started`, `past_day`                                                                                                       |
| The soft notes have no double-tap guard; 8% is ">", not "≥"                                                                                                                                 | UX P1                                         | L9, L13: `SURE_GRACE_MS`; "more than"; references defined                                                                                            |
| No criterion for focus, announcements, 44 px, 320 px                                                                                                                                        | UX P1                                         | L16                                                                                                                                                  |
| D16 misquoted the starter's wording                                                                                                                                                         | UX P1                                         | D16 and O2: "Written by mat-plan, not by AI"; no weights; no second copy                                                                             |
| "Family" collides with `catalog/families.ts`; bodyweight-allowed duplicates `is_bodyweight`                                                                                                 | reuse                                         | K3: `LOAD_CLASSES`; bodyweight-allowed derived                                                                                                       |
| The starter's writer was wrong (`copyWorkout` needs a live workout)                                                                                                                         | reuse                                         | K11: `seedProgramFixtures`' path                                                                                                                     |
| Weigh-in spelling not V1-32's; contexts under-planned                                                                                                                                       | reuse, db-safety                              | K8: V1-32's spelling; bodyweight-only CHECK NOT VALID → VALIDATE; V1-32 delivered                                                                    |
| Move reasons vs MOT-1's reasons                                                                                                                                                             | reuse                                         | K6: one list                                                                                                                                         |
| "Value source" name taken                                                                                                                                                                   | reuse                                         | K4: `VALUE_ORIGINS`                                                                                                                                  |
| Refusals as new lists; thresholds unnamed                                                                                                                                                   | reuse                                         | K12 extends `PROGRAM_REFUSALS`/`ROW_REFUSALS`; K8's named thresholds                                                                                 |
| Moves need a unique key and a locked cap                                                                                                                                                    | correctness, db-safety                        | K6                                                                                                                                                   |
| Second pass: the NOT VALID origin check would refuse every ✓ before the writers deploy                                                                                                      | db-safety (second pass), blocking             | K4 and chunk 1: nullable first; a dated CHECK after the writers deploy; VALIDATE separately                                                          |
| Second pass: the built-in weight's slot didn't hold for `duration`, `distance`, `count`; the two-mass cap is app-only; dropping a weekday rewrote the past; the starter screen had no owner | architecture (second pass)                    | K2: `builtInWeightSlot` per type, cap stated and proved; K7: `effective_to` and the new key; lane O owns the starter screen                          |
| Second pass: a moved workout would still be refused on its new day; L6 named a version check that doesn't exist; the cap locked per program; `entries.unit` drift after the retype          | correctness (second pass)                     | K6: the resolver and the three writers read `workout_moves`; lock the profile row. L6: the client's per-row write queue. K2: `entries.unit` per type |
| L3, L6, O3, O4 can't fail; O5 is a checklist                                                                                                                                                | scope, architecture, privacy                  | L3's mutation patch; L6 ordered by version; O3, O4 tests; O5 labelled checklist                                                                      |
| The PR count didn't add up                                                                                                                                                                  | scope                                         | Ranges per release, against the chunk table                                                                                                          |
| Inventory "trailing" breaks the same-PR rule                                                                                                                                                | scope                                         | Each storing PR updates it; `docs/privacy/` leaves lane O                                                                                            |
| Lane globs miss their own files; contract-owner PRs would edit lane guides                                                                                                                  | architecture P1                               | Frontmatter widened; chunk 0 moves the DAL ownership                                                                                                 |
| The grid CI check costs more than it catches                                                                                                                                                | scope P2                                      | Six named cases instead; layout to Playwright                                                                                                        |
| The rollback would discard everyone's later writes                                                                                                                                          | db-safety                                     | An inverse correction; the branch is for reading                                                                                                     |
| A3's plan contradicts the retype                                                                                                                                                            | db-safety                                     | C3 amends it in the same PR                                                                                                                          |
| `prescribedText` would drop a ⋯ More weight                                                                                                                                                 | architecture P2                               | P6                                                                                                                                                   |
| Two-field types break one-unit-per-item code                                                                                                                                                | correctness P1                                | K2 names `itemUnit`, `entryUnitFor`, `fillRowValues`                                                                                                 |
| The COPPA docs-debt wording overclaims                                                                                                                                                      | privacy P2                                    | Facts only                                                                                                                                           |
| The household name is a new user-controlled text                                                                                                                                            | security, privacy                             | K13 limits; O4's line                                                                                                                                |
| Second pass: an unchecked `token_hash`; no issuing path; a dashboard-claim fallback; admissions outside the erasure graph                                                                   | security (second pass)                        | K13: no token, issued by a guarded correction, erased with the household or purged; A3: the Backend API only; O4's line                              |
| The setup writer is unscoped by nature                                                                                                                                                      | security P2                                   | K13: an `ALLOWED_UNSCOPED` entry with its reason                                                                                                     |
| `clientId` missing from new shapes                                                                                                                                                          | security P2                                   | K12: on every action                                                                                                                                 |
| The Daily Five is model-drafted and unconfirmed                                                                                                                                             | (found while writing)                         | O5: the maintainer confirms it                                                                                                                       |

**Rejected or deferred, with reasons:**

| Finding                                                    | Lens            | Why not                                                                                                                                                                                                |
| ---------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Drop the fake runner entirely                              | scope P2        | Kept, narrowed. Beta 0's costliest disagreement was the fake vs the real side. The fake runner covers only the actions the preview uses, and the shared schemas and refusal lists cut most of its cost |
| Retire `vest`, `ankle` and `wrist` now (expand → contract) | architecture P1 | Deferred to G2. Reading them as `added` with a kind is enough for G1; a contract step costs two more PRs and a deploy-ordered migration                                                                |
| Retype as a catalog edit delivered by A3 alone             | reuse SHOULD    | Partly. The catalog edit and approval lines happen, but A3 skips type changes by design (its plan point 5). The DB rows need the guarded correction, so both are in C2                                 |
| P5 future start, P6–P8 and C5 to G2                        | scope P2        | Not G2: the maintainer decided them for G1. Under the split, P5–P7 and C5 are G1b. P8 (View) stays in G1a because the family adds items to their copy                                                  |
| Detailed weigh-ins to G2                                   | scope P1        | Kept in G1 (the maintainer's decision), moved to G1b under the split. Simple stays the default, which is the minimization the lens asked for                                                           |
| Pull a stored household zone into G1                       | —               | Not asked. Recorded so the omission is visible: the cookie is G1's, per the maintainer                                                                                                                 |
