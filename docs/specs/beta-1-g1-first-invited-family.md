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

> **Status: signed off by the maintainer, 2026-11-30; one Delta the same day (§ Delta).** Panelled by eight lenses, with a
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

## Delta 2026-11-30 — the external adversarial review

**Source.** An external adversarial review of #846 at `bc1da615`, findings A–V, reconciled against `main`.
Then this Delta's own reviews: three lenses on this branch, and the Roadmap Thread's four-lens review on
#852. The maintainer answered the two product questions. Everything else is a contract-owner decision,
and most follow the [accepted prototype](../prototypes/beta-1/index.html) where this spec was looser than
it.

**Criteria and shapes not named here are unchanged.** Each changed one is marked in place: ⚠️
_Changed 2026-11-30, see § Delta_.

**Decisions** (maintainer, 2026-11-30):

- **G2 streaks count from the day G2 ships.** No past day is reconstructed, so G1 keeps no versions of
  a program's week layout (`HIST-1` stays deferred).
- **A weight the far-weight note fired on is never copied to later sets,** however it was saved.

**Additive decisions the contract owner made, listed for the maintainer's sight:** the columns and
constants below; the refusal words `changed_elsewhere` and `logged_after`; `LATE_GRACE_MS = 700` (the
prototype's value); Undo's 24-hour bound.

### ADR 0010 (#847)

- **Logging writes stay online at G1.** The outbox is v1.5 (§1), so the server filling an untouched
  value at arrival (K4, L2) is G1's rule.
- **Recorded for v1.5:** a ✓ from an outbox carries the values it showed and the origins it claims. The
  server keeps a claimed derived origin only if its own recomputation at the client's timestamp agrees;
  otherwise it stores the value as `typed`.
- **Schedule writes are planning writes, online only** (§1): moves, Change days, Undo and Put on.
- **Every new action is idempotent** by its `clientId`, and a replay returns the identical result
  (§6). This includes Undo and `setupHousehold`.
- **New refusal words are additive** (§2).

### Workout occurrences (K14)

**A workout occurrence** is `(profile, assignment, workout, first_due_day)`.

- **The key:** unique on `(profile, assignment, workout, first_due_day) WHERE superseded_at IS NULL`.
  This replaces K6's `from_day` key, and every `ON CONFLICT` repeats the predicate. A `db:verify`
  invariant checks that `workout_moves.profile` equals its assignment's profile.
- **One active destination.**
  - A second move of the same occurrence supersedes the first, setting `superseded_at` and
    `superseded_by_change_id`. Each move keeps its reason, and the source day shows the latest one.
  - Two concurrent moves of one occurrence are serialized by the profile lock; the later one
    supersedes the earlier (R05).
  - A move back to the occurrence's first due day deletes the active move, as the prototype does.
- **The cap:** `MAX_MOVED_ONTO_DAY` counts active destinations per athlete, across programs. "A third
  is refused" means a third **moved** workout onto that day.
- **Due is decided per workout, at read time,** so no move is ever cancelled eagerly.
  - `assignmentDueOn` stays weekday-only.
  - **`workoutDueOn(profile, W, D)`** is true when the assignment is on D, and W is live in the
    program, and either:
    - the athlete's weekday period covers D, the program's week has W on D's weekday, and no move has
      taken this occurrence away from D; **or**
    - an active move of W lands on D.
  - **The source day keeps "Moved to …" forever**, so a past day never changes.
  - A workout removed from the program, or an assignment taken off, simply stops a moved occurrence
    being due. Nothing is rewritten.
  - **If W becomes regularly due on D while a move already lands it there:**
    - Change days refuses that one change (`already_on_day`);
    - a program edit (`saveWeek`) is not refused, and D lists W once.
  - **Who calls it:** the resolver, the ✓, un-tick and amend checks, and `isScheduledOn`, which gains
    the profile.
- **Locks:**
  - a schedule write takes the profile row `FOR UPDATE`, then the assignment;
  - ✓, un-tick and amend take the profile row `FOR SHARE` before calling `workoutDueOn`.

  So a ✓ can't land on a destination an Undo is removing.

- **Settling a verdict, for G2** (chunk 0b's ADR 0007 amendment): a day settles only once it is older
  than `MISSED_MOVE_WINDOW_DAYS + WRITABLE_DAY_RADIUS + 1` days, so a move made inside the window can
  still excuse it.

### Undo (replaces the first draft's `schedule_changes` table)

**There is no Undo table.** Each schedule write carries a client UUIDv7 `change_id`, its `clientId`,
stamped on the rows it writes:

- on weekday rows: `opened_by_change_id`, `closed_by_change_id`;
- on moves: `change_id`, `superseded_by_change_id`.

So there is nothing to purge, no foreign key to break, and no who-did-what trail.

- **The latest change** for an athlete and program is the greatest `change_id` among those rows.
  UUIDv7 is time-ordered.
- **Undo(X) is refused** in three cases:
  - **`changed_elsewhere`:** X is not the latest.
  - **`undo_expired`:** X's embedded time is not today in the actor's zone cookie, or is more than 24 h
    old. Both are stored or derived facts.
  - **`logged_after`:** for a move, the moved workout has a logged set on its destination day (the
    prototype's rule); for Change days, a set was logged on or after its effective day under that
    assignment.
- **What Undo writes:** its inverse onto those rows.
  - Undoing a move **hard-deletes** that move and clears the supersede it made, so the previous
    destination comes back, and its cap is re-checked under the profile lock.
  - Undo carries its own `clientId`; a replay returns the identical result.
- **Put on and Take off** keep their existing inverses, which already ship: Take off undoes a same-day
  Put on with nothing logged, and Put on undoes today's Take off. They add no new state.
- **Change days applies from today,** unless a set of that program is already logged today for that
  athlete, when it applies from tomorrow. That is the prototype's "today already logged (starts
  tomorrow)", and it fixes #846's K7.

### Changed shapes

- **K4 (origins):**
  - A ✓ is the **completion affirmation** for its set. The origin says only how each number was
    derived: `typed`, or `copied`, `prescribed` or `last` (filled by the server).
  - **`origin_set` is for display only:** L4 reads one hop to set n. No chains, and no engine or
    export reader.
  - **Where the CHECK binds:** every new `entry_set_quantities` row, and `entry_sets` reps when
    `reps` is not NULL. A plain ✓ and bodyweight store no origin.
  - **Writers that set origins:** `logRow`, the re-tick restore, the amend (a changed field becomes
    `typed`), the revive, the logged-set weight field, and extras.
- **K7 (weekday dates):** `effective_from` is materialized, and a CHECK requires `effective_to >=
effective_from` (a reversed range raises `22000`).
  - **Non-overlap:** an EXCLUDE (`btree_gist`), **only if chunk 0c's probe passes** in `db:verify`'s
    PGlite (which needs `@electric-sql/pglite/contrib/btree_gist` loaded), in `e2e:local` and in the
    CI service. Otherwise G1 uses the unique key plus a `db:verify` overlap invariant and a
    real-Postgres concurrent case.
  - **If EXCLUDE is adopted:**
    - `CREATE EXTENSION` gets its own migration, and the EXCLUDE another (no `NOT VALID` exists; the
      table is small, and its plan states the row count);
    - writers map `23P01`;
    - a `db:verify` proof reads `pg_get_constraintdef`, because `schema.ts` and the drift guard can't
      hold it.
- **K10:** the mapping is frozen:

  | Counts   | Weight added | Type              | Load class        | Bodyweight allowed    |
  | -------- | ------------ | ----------------- | ----------------- | --------------------- |
  | reps     | usually      | `weight_reps`     | `loaded_strength` | no                    |
  | reps     | sometimes    | `weight_reps`     | `often_loaded`    | yes                   |
  | reps     | rarely       | `reps`            | `calisthenics`    | —                     |
  | time     | usually      | `weight_time`     | `loaded_time`     | no                    |
  | time     | sometimes    | `weight_time`     | `loaded_time`     | yes (`is_bodyweight`) |
  | time     | rarely       | `time_sets`       | `static_hold`     | —                     |
  | distance | usually      | `weight_distance` | `loaded_carry`    | no                    |
  | distance | sometimes    | `weight_distance` | `loaded_carry`    | yes (`is_bodyweight`) |
  | distance | rarely       | `distance`        | `conditioning`    | —                     |
  | check    | —            | `check`           | `mobility_skill`  | —                     |

- **K12:**
  - adds `changed_elsewhere` and `logged_after` (program writes);
  - **one predicate, one code:** a ✓ on a day the workout isn't due answers the existing
    `not_scheduled`, and P1's `program_changed` is superseded;
  - `SETUP_REFUSALS` are internal only (O1).
- **K8:** adds `LATE_GRACE_MS = 700` beside `SURE_GRACE_MS`.
- **Load basis (K3):** set once, like a type. Changing it needs the same dated exception as C3.
- **Dates:** declared local dates are authoritative: `sessions.activity_date`, a move's days, and
  effective days. G2 never recomputes them from a newly stored zone.
- **Export:** moves stay out of the G1 export. Whether they join it is decided under `MOT-1`, before
  streaks ship, and the export promises no streak history.

### Changed criteria

- **L2 (precedence, as the prototype has it):**
  1. the nearest logged earlier set's value, unless it equals what the field would show anyway, in
     which case that base wins (target 50, set 1 logged 50: set 2 is `prescribed`);
  2. the target (`prescribed`);
  3. on a **required** built-in column only, last time's weight (`last`);
  4. on an **optional** built-in column (K3's bodyweight-allowed), bodyweight;
  5. on an added column, no weight.

  The same equality rule applies to reps.

- **L3:** golden vectors in the case table, and **a mutation that misclassifies** (every value `typed`)
  must turn the table red. The vectors:

  | Input                                                        | Origin                                                       |
  | ------------------------------------------------------------ | ------------------------------------------------------------ |
  | Typed value equal to the target                              | `typed`                                                      |
  | Untouched target                                             | `prescribed`                                                 |
  | Untouched copy                                               | `copied`                                                     |
  | Untouched last time                                          | `last`                                                       |
  | Unchanged re-tick                                            | the original origin                                          |
  | A copy, then amended                                         | `typed`                                                      |
  | Pre-G1 row                                                   | `unknown` (read from NULL)                                   |
  | The client sends an origin                                   | ignored; the schema strips the key and the server recomputes |
  | Last time 50; set 1 typed 200 past the note; set 2 untouched | set 2 is `last` 50, never `copied` 200                       |

- **L4:** the muted copy, and its "as set n", show only when the copy differs from what the field
  would show anyway (L2's equality rule).
- **L6:** adds a **post-save grace:** a ✓ less than `LATE_GRACE_MS` after a logged set's field
  finishes saving confirms it and doesn't untick. It is tested once inside the grace and once beyond
  it, with fake timers and a save the test holds open. The in-place "No timer" is superseded. #845
  (open) covers only the in-flight half.
- **L8 (G1b):** two columns never share a kind. A kind the other column holds, including either half
  of ankle + wrist, isn't offered. The builder and the day use the same rule.
- **L9 (G1b):**
  - Two predicates, compared in the reference's unit:
    - a total column: `v > FAR_WEIGHT.times × ref` **and** `v − ref > FAR_WEIGHT[unit]`;
    - an each-hand or each-side column: `v ≥ FAR_WEIGHT.eachTimes × ref`.
  - **A far weight is never copied forward** (maintainer).
  - An earlier set is judged against **its own reference, excluding itself**: the target, else the last
    weight logged in that column on an earlier day. This is judged when the later set is ticked. A far
    earlier set is skipped, and the field falls back through L2.
  - The in-place "(not by Save)" is superseded.
- **L12 / L13 (G1b):**
  - Before noon, Before bed belongs to yesterday; from noon, to today.
  - Overnight shows only when last night's Before bed exists and today's Weight was logged before
    noon.
  - Detailed's reference is the nearest weigh-in by time within the last two days, with the same slot
    winning a tie, else the last in the same slot, in one unit.
- **P1:** a ✓ on a day the workout isn't due answers `not_scheduled` (K12).
- **P2:** Undo per the § Undo rules; its way out is Change days, Take off, or reload.
- **P3:** a second move of the same occurrence **supersedes** the first (§ Workout occurrences). The
  in-place "a move twice from the same day (unique)" is superseded.
- **P4:** the new day lists the moved workout, and a ✓ there is accepted (`workoutDueOn`).
- **P7:** follows K10's table.
- **C2:** the proof reads meaning: roles, units, values and basis read the same after the retype.
- **C4:** the test runs on an existing database (seed, change the source, re-seed).
- **O1:**
  - **One public outcome** ("not linked yet") for no, used, expired or another email's admission. The
    internal code goes to Sentry as a tag, with no email and no id.
  - **A retry of a committed setup** returns the identical result by its `clientId` (ADR 0010 §6).
- **O4:** also lists the external stores as a **checklist** item: Clerk holds an invitee's email;
  Google Drive holds the form.
- **O5:** each launch item links its evidence.

### The test of the contract

- **Each case asserts three things:**
  1. the result or refusal code;
  2. the persisted state, read back through the day DTO or a `db:verify` invariant;
  3. the user-visible outcome, at its own layer.

  Fake/real parity proves consistency; the golden outcomes prove correctness.

- **The regression register**, `RG01`–`RG18` (renamed so the ids don't collide with `day-writers.md`'s
  resolver rules R1–R7), joins the case table. Each case is listed below with its expected
  assertions:

  | Id   | Gate | Steps                                                                     | Expected                                                                            |
  | ---- | ---- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
  | RG01 | G1a  | Move W onto a day outside the athlete's weekdays; ✓ it                    | Accepted; the day lists W; the set is stored                                        |
  | RG02 | G1a  | Move one occurrence twice                                                 | One active row and one superseded; the cap counts one                               |
  | RG03 | G1a  | Undo the second move                                                      | The first destination is active again; both reasons are kept; the cap is re-checked |
  | RG04 | G1a  | Change days, then log a set on its effective day, then Undo               | `logged_after`                                                                      |
  | RG05 | G1a  | Two devices: a change on one, then Undo of an earlier change on the other | `changed_elsewhere`                                                                 |
  | RG06 | G1a  | A field save completes, then ✓ inside `LATE_GRACE_MS`                     | Still logged, with the saved value                                                  |
  | RG07 | G1a  | Untick a copied set, reload, ✓ unchanged                                  | Restored with origin `copied`                                                       |
  | RG08 | G1a  | Type the prescribed value                                                 | Origin `typed`, not `prescribed`                                                    |
  | RG09 | G1a  | Drop a weekday and add it back the same day                               | One live row; no overlap; history intact                                            |
  | RG10 | G1a  | Retry setup after a committed setup whose response was lost               | The identical result; one household                                                 |
  | RG11 | G1a  | ✓ a plain Check item                                                      | No origin stored                                                                    |
  | RG12 | G1b  | An optional weight, no target, last time 20 lb, left blank                | Bodyweight, not `last` 20                                                           |
  | RG13 | G1b  | Each-hand target 10, typed 20                                             | The far note fires                                                                  |
  | RG14 | G1b  | Far weight saved past the note; reload; tick the next set untouched       | Not copied                                                                          |
  | RG15 | G1b  | Before bed logged at 00:30                                                | Recorded against yesterday                                                          |
  | RG16 | G1b  | Weight logged at 19:00                                                    | No Overnight line                                                                   |
  | RG17 | G1b  | Retype a movement with logged rows                                        | Roles, units, values and basis read the same                                        |
  | RG18 | G1b  | Add a second weight with the other column's kind                          | That kind isn't offered                                                             |

  Concurrency cases (RG05, and P3's cap under two requests) run on a real Postgres, never PGlite or
  the fake.

- **If the PGlite spike fails,** the real runner uses embedded Postgres in CI, as `pnpm e2e:local`
  does (about 2 more PRs in chunk 0).

### Lanes: two gates

- **Gate A, a lane starts building UI against fixtures:**
  - chunk 0 merged, with its shapes, named fixtures and consumer proofs;
  - the cold dry run done;
  - the id, athlete and mutation ranges assigned;
  - the board file in place.

  **It needs no applied migration and no thin slice,** so lanes build alongside chunks 1, 2 and 2w.

- **Gate B, per shape, before its screen merges for real:**
  - its migration is applied;
  - the thin slice is green;
  - the producer-side golden proof and fake/real parity pass;
  - for L6, #845 has merged;
  - for Change days, migration (h) has dropped the old key.

  Until then, the screen merges only against its pending fixture.

- **No writer moves into a lane in G1a;** chunk 2w stays the contract owner's. A future move is its
  own Delta, with a frontmatter change.
- **The board's review triggers** (not gates): fewer than three lanes active while work is available; a
  blocking contract request older than one working day; a lane waiting more than 20% of its time; more
  than two PRs blocked on shared ownership. Every change to a frozen contract gets a cross-lane impact
  note. The cold dry run repeats at each slice boundary.

### Chunks

- **Chunk 0 becomes 0a–0f, 6–8 PRs:**
  - **0a** vocabulary;
  - **0b** temporal contracts (the ADR 0007 amendment, K14, Undo, weekday periods);
  - **0c** verification (the PGlite spike with its fallback, the `btree_gist` probe, both runners);
  - **0d** fixtures and copy (the confirmed starter; the personal name removed from
    `docs/programs/daily-five-default.md`);
  - **0e** ownership and the board;
  - **0f** the freeze.
- **Chunk 1, one migration unapplied at a time** (11; 13 if the EXCLUDE is adopted):
  - (a) the origin columns, nullable, with their member CHECK;
  - (b) the weekday dates and change-id stamps, nullable, with the range CHECK, and the backfill: one
    `UPDATE` with its row count stated in the plan, **not filtered on `deleted_at`**. A Neon restore
    branch is cut first and held 7 days; the inverse is `SET NULL`;
  - (c) `workout_moves`, a new table, with K14's columns;
  - (d) `admissions`;
  - (e) `starter_slug`;
  - (f) **once the dated writer is live:** re-run the backfill, then `CHECK (effective_from IS NOT
NULL) NOT VALID`;
  - (g) its VALIDATE;
  - (h) the new unique key, then dropping the old one (two steps, in this order);
  - (i) the origin CHECK, NOT VALID, with its cutoff after the writers are observed live;
  - (j) its VALIDATE;
  - (k)–(l), if adopted: `CREATE EXTENSION btree_gist`, then the EXCLUDE.

  The PRs for (g) and (j) carry a read-only production count of zero violating rows before merge.
  **Deploy windows** (an existing table gaining a column: merge outside logging hours): (a), (b),
  (e).

- **Proofs owed,** each a `db:verify` invariant plus a mutation that turns it red:
  - K14's key, each conjunct;
  - the cap counting only active rows;
  - the range CHECK;
  - the NOT NULL;
  - the new unique key;
  - non-overlap (adjacent days accepted, the same day refused, soft-deleted rows exempt);
  - the profile-consistency invariant.
- **Erasure:**
  - `workout_moves` comes before `workouts` and `program_assignments` in both graphs, with the
    `assignmentRows` AND predicate;
  - `moved_by`'s SET NULL joins `NON_ABORTING_EDGES` with a new guard reason;
  - the runbook's step tables, and its "remove one program, workout or typed item" path, take
    `workout_moves` in the same PRs.
- **Stale letters elsewhere:**
  - K7's "(1h)" and chunk 1's row follow this list;
  - K11's starter column is (e);
  - chunk 5a's O1 needs (d);
  - Before-lanes item 1 reads "1a to 1e".
- **Sizing,** summed from the ranges: chunk 0 is 6–8, chunk 1 is 11–13, and chunk 2w grows by 3–5
  (moves, Undo by change id, `workoutDueOn` across four callers). **G1a is about 43 to 59 PRs.** Beta 0
  built about three for each one planned, so expect more. **G1b's ranges are unchanged, but its
  criteria change:** L2, L8, L9, L12/L13, K10, C2, C4 and RG12–RG18.

### Delta review log

| Finding                                                                                       | Disposition                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A, C, D, E, F (prototype fidelity)                                                            | Accepted: L2, L9, L12/L13, L8, Undo                                                                                                                                                                                                                                                                                                  |
| B (post-save grace)                                                                           | Accepted: L6                                                                                                                                                                                                                                                                                                                         |
| G, H (origin classification, golden outcomes)                                                 | Accepted: L3; three assertions per case                                                                                                                                                                                                                                                                                              |
| I (weekday index), K (admission oracle)                                                       | Accepted: K7; O1                                                                                                                                                                                                                                                                                                                     |
| J (Undo persistence)                                                                          | Accepted, then simplified on the Roadmap Thread's review: change-id stamps, no table                                                                                                                                                                                                                                                 |
| L, M (lane serialization)                                                                     | Accepted: Gate A without migrations; Gate B per shape                                                                                                                                                                                                                                                                                |
| N (occurrence identity)                                                                       | Accepted: K14                                                                                                                                                                                                                                                                                                                        |
| O, R                                                                                          | Decided by the maintainer: streaks count from G2's ship day; a far weight is never copied                                                                                                                                                                                                                                            |
| P, Q, S, T, U, V                                                                              | Accepted: K4, the load basis, dates, export                                                                                                                                                                                                                                                                                          |
| The first lens panel's blockers (cancelling a move rewrote a past day; settling; the old key) | Superseded by read-time dueness (no eager cancel), the settle rule, and (h)                                                                                                                                                                                                                                                          |
| Roadmap Thread P0: the purge against `change_id` FKs                                          | Accepted, fix (a): no table, change-id stamps                                                                                                                                                                                                                                                                                        |
| RT P1 1–2 (Undo's day; move twice then Undo; idempotency)                                     | Accepted: `undo_expired` defined from stored facts; supersede pointers; Undo's `clientId`                                                                                                                                                                                                                                            |
| RT P1 3 (P3 against K14)                                                                      | Accepted: P3 changed                                                                                                                                                                                                                                                                                                                 |
| RT P1 4–5 (the move branch's conjuncts; cancel rewriting the past)                            | Accepted: read-time `workoutDueOn` with conjuncts; no eager cancel                                                                                                                                                                                                                                                                   |
| RT P1 6 (far copy with no target)                                                             | Accepted: judged excluding the candidate; vector added                                                                                                                                                                                                                                                                               |
| RT P1 7 (the register not in the tree)                                                        | Accepted: RG01–RG18 committed with assertions                                                                                                                                                                                                                                                                                        |
| RT P1 8 (ADR 0010)                                                                            | Accepted: § ADR 0010                                                                                                                                                                                                                                                                                                                 |
| RT P1 9 (the lock doesn't serialize a ✓)                                                      | Accepted: ✓, un-tick and amend take the profile `FOR SHARE`                                                                                                                                                                                                                                                                          |
| RT P1 10–12 (EXCLUDE; deploy windows; proofs)                                                 | Accepted: EXCLUDE only if the probe passes; windows (a), (b), (e); proofs listed                                                                                                                                                                                                                                                     |
| RT P1 13–14 (an undone move hidden; O4)                                                       | Accepted: undone moves hard-deleted; no Undo table, so no trail                                                                                                                                                                                                                                                                      |
| RT P1 15 (Put on and Take off already undo)                                                   | Accepted: existing inverses                                                                                                                                                                                                                                                                                                          |
| RT P1 16 (Gate A)                                                                             | Accepted: Gate A without migrations or the thin slice                                                                                                                                                                                                                                                                                |
| RT P1 17 (sizing)                                                                             | Accepted: G1a about 43–59                                                                                                                                                                                                                                                                                                            |
| RT P2s                                                                                        | Accepted: L4 marked; one code (`not_scheduled`); 2w stays; `LATE_GRACE_MS` in K8; a move home deletes; arithmetic; stale letters; G1b wording; decision rights listed; one `UPDATE` without a `deleted_at` filter; the profile invariant; O1's sink; the third delete path; the restore branch's 7 days; the export owned by `MOT-1` |
| RT: ask the maintainer whether Change days and Take off may refuse while a move is active     | Not needed. Read-time dueness removes eager cancellation. Only Change days' one collision refuses (`already_on_day`)                                                                                                                                                                                                                 |
| RT: keep one grace test                                                                       | Partly: one inside and one beyond the grace                                                                                                                                                                                                                                                                                          |
| RT: a personal-name PR now                                                                    | Not done: the maintainer placed it in chunk 0d                                                                                                                                                                                                                                                                                       |
| RT outside the diff: #846 K7 dropping today after a log                                       | Accepted: Change days applies from tomorrow when today is logged                                                                                                                                                                                                                                                                     |
| Not reopened, as the review asked                                                             | The G1a/G1b split; the fake runner; an audit table; streaks; the progression engine                                                                                                                                                                                                                                                  |

## Where this sits

- **The accepted prototype:** [`docs/prototypes/beta-1/`](../prototypes/beta-1/index.html), round 5.1,
  accepted 2026-11-30. Every criterion here is checked against it; where the two differ, this spec
  says so and wins (the same-day move, "not linked yet", a typed 0).
- **Milestone:** [Beta 1](../milestones/beta-1.md). ⚠️ Its own note records the re-plan, but its feature
  table and exit criteria still treat the invite as Beta 0's exit. Beta 0 ended with the maintainer's own household on the fresh start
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
| The fake and the real writers disagreed (un-tick with refused input: "not found" in the fake, "bad value" in the real action), and only review caught it | **One case table at the server-action layer.** The real runner covers every action. The fake runner covers the actions the preview route uses. The fake imports the same zod schemas and the same refusal lists (K12)                                                                             | A test job; the maintainer doesn't merge on red (no check is required, AGENTS.md)                      |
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

⚠️ _Changed 2026-11-30, see § Delta._ It splits into Gate A and Gate B.

Lanes start only when every line below is true. Each is one of `docs/parallel-work.md`'s gates, or a
Beta 0 rule above, checked against `origin/main`, not a working tree.

1. **Chunk 0 has merged**, and `migrate.yml` has applied migrations 1a to 1e. Every G1a K-shape (K4–K9,
   K11–K13) has a named fixture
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
5. **Per-lane ranges are assigned:** fixture ids and the test-athlete budget in chunk 0's fixtures
   id file; `db:mutations` numbers 700–729 for the contract owner, 730–739 lane L, 740–749 lane P,
   750–759 lane O (the highest in use on `main` is 639).
6. **The migration queue is written down.** Chunks 1 and 7 hold every migration, one unapplied at a
   time. A lane needing a column asks for it and builds against a _pending_ fixture field
   (`parallel-work.md` → Once lanes run).
7. **The question queue and the order book exist**, in
   `docs/milestones/beta-1-g1-board.md`: one table of questions (asked, answered, recommendation
   first, five open at most) and one of chunks with their builder and second builder.
8. **Open PR #845 (the per-row write queue) has merged**, or L6 is moved to G1b in a Delta.

After this spec merges, a change to a criterion is a dated **Delta** block at the top, never an
in-place edit (`write-spec`).

## The data contract (chunk 0)

Each shape lives in `packages/shared` with its zod schema, inferred type and a **named fixture**
parsed in a test. Each extends what exists, named here.

| #   | Shape                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Extends                                                                                                                                                            | G1                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K1  | `TRACKING_TYPES` + `weight_distance`, `weight_time`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `movements.ts`; the CHECK `movements_tracking_type_check`                                                                                                          | **G1b.** The const and the CHECK swap ship **in one PR** (`db:verify`'s `assertCheckCoversConst` checks both ways). `weight_time` keeps its time in `primary`, as `time_sets` does, and its weight in `load`. `weight_distance` keeps distance in `distance` and its weight in `primary`. **So the retype moves no stored value**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| K2  | **Weight storage: a slot is a role, the kind is a label.** `primary` holds the type's own measure. **Where the built-in weight goes is one field per type in `TRACKING_TYPE_FIELDS`** (`builtInWeightSlot`), so no reader restates the rule: `primary` for `weight_reps`, `weight_distance`, `distance` and `reps` (their primary is free or already mass), **`load`** (new, mass) for `weight_time`, `time_sets`, `duration` and `count`, none for `check`. **`added`** (new, mass) holds the second weight, or a ⋯ More weight. A nullable **`kind`** column (text + CHECK: `held`, `pack`, `vest`, `ankle`, `wrist`, `ankle_wrist`) goes on `entry_set_quantities` and `prescription_quantities`. At most two mass values per set: built-in plus `added`. This cap is enforced by the app, not the database (the unique index is per slot); a db:verify assertion proves no set holds more than two | `quantity-slots.ts`; `TRACKING_TYPE_FIELDS`; `fillRowValues`; `itemUnit`; `entryUnitFor`; `prescribedText`; `csv/load.ts`                                          | **G1b.** New slot rows arrive through the seed (`seed.ts` DO NOTHING on code + dimension), with the composite-FK pairs first (lessons → composite FK). `fillRowValues` takes K5's column list, not the type. Each mass value carries its own unit. `entries.unit` keeps meaning what it means today for each existing type, and for the new types it is the unit of the non-weight measure (the distance's or the time's), so a `weight_distance` row logged before the retype reads the same as one logged after. The existing `vest`, `ankle` and `wrist` slots are left as they are and read as `added` with that kind; an expand → contract to retire them is G2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| K3  | ⚠️ _Changed 2026-11-30, see § Delta._ **Load class** (`LOAD_CLASSES`: `loaded_strength`, `often_loaded`, `loaded_carry`, `loaded_time`, `calisthenics`, `static_hold`, `conditioning`, `mobility_skill`) and **load basis** (`total`, `each_hand`, `each_side`). **Bodyweight-allowed is derived** (`often_loaded`, or `movements.is_bodyweight` on a loaded class), never stored. Not "family": `catalog/families.ts` already names the browse tree                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `movements` columns `load_class`, `load_basis` (text + CHECK, nullable; NULL reads as "not set", and the day treats it as calisthenics: a weight only from ⋯ More) | **G1b.** Catalog movements get theirs from a **reviewed slug map**, so the 626 approval hashes stay unchanged, delivered by the seed. Household movements are set once by "+ New item", in the writer `findOrCreateTypedMovement`, beside `trackingType`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| K4  | ⚠️ _Changed 2026-11-30, see § Delta._ **Value origin** (`VALUE_ORIGINS`: `typed`, `copied`, `prescribed`, `last`, plus `origin_set`). It is not "value source": `entries_value_source_check` means movement vs metric. **`unknown` is how a NULL reads in a DTO, never a stored value**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `entry_set_quantities`, `entry_sets` (for reps)                                                                                                                    | **G1a.** Migration 1a adds **nullable columns only** (an insert from code deployed before the G1 writers must still succeed). After the G1 writers are deployed, a later PR adds `CHECK (value_origin IS NOT NULL OR created_at < '<cutoff>') NOT VALID`, and a further PR runs its VALIDATE. Pre-G1 rows stay NULL, and updates to them (`updateEntrySetRows`, a revive's soft-delete) still pass. **No origin can be claimed by the client:** an untouched field sends no value, and the server fills it (`fillRowValues`: the copy, the target or last time) and records the origin; a typed field sends its value and is `typed`. `origin_set` is a smallint. Migration 1a's columns carry their member CHECK (`value_origin IN (…)`, which a NULL passes)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| K5  | `DayItem` columns and `DayRow` values                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `day-shapes.ts:dayPlanSchema`; `rowWriteSchema`                                                                                                                    | **G1a:** each logged value carries its origin, and **today's and yesterday's unticked sets carry their values and origins**, so an untick survives a reload. **G1b:** each item lists its weight columns (slot, kind, unit, target, basis, built-in or added). A fixture carries an unknown slot and an unknown field, and every reader tolerates both                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| K6  | ⚠️ _Changed 2026-11-30, see § Delta._ **Workout move** `{ id, profile, assignment, workout, firstDueDay, fromDay, toDay, reason?, movedBy, clientId }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | new table `workout_moves`, household-scoped                                                                                                                        | **G1a.** `MOVE_REASONS = rest, competition, travel, family, other`; MOT-1's excused-day reason uses this list. `MISSED_MOVE_WINDOW_DAYS = 7`, `MOVE_AHEAD_DAYS = 13`, `MAX_MOVED_ONTO_DAY = 2`. **One live move per (profile, assignment, workout, from_day), unique.** A moved workout that is missed again may move again; its new row's `from_day` is where it last sat, and the window counts from `first_due_day`. The cap is checked under a lock on the athlete's **profile** row (it counts per athlete per day, across programs). **The resolver, `isScheduledOn`, the un-tick writer and the amend writer read `workout_moves`:** a move adds its workout to the target day and removes it from the old day, so a ✓ on the new day is accepted and one on the old day is refused (`not_scheduled`). `moved_by` is an FK to `household_members.id`, `ON DELETE SET NULL`, taken from the session, never the body. Erasure: in `HOUSEHOLD_GRAPH` and `ATHLETE_GRAPH`, with the `AND` predicate `program_assignments` uses. Exported: no (a schedule fact, not a logged value), stated in the notice                                                                                                                                                                                                                                                                                    |
| K7  | ⚠️ _Changed 2026-11-30, see § Delta._ **Per-athlete days, dated**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `assignDraftSchema` (+ weekdays, one or more); `program_assignment_weekdays` (+ `effective_from`)                                                                  | **G1a.** The resolver (`resolveDayPlan`) **and** the ✓ check `isOnProgramThatDay` move to `assignmentDueOn` together (`scheduled.ts` says they must); `isScheduledOn`, which reads the program's own week, keeps doing so and gains K6's moves. **Weekday rows are dated:** `effective_from` (nullable: NULL means from the assignment's `active_from`, so existing rows and the deployed `putOn`, which writes all seven, need no backfill) and `effective_to` (inclusive, NULL while open). Adding a day writes a row from today. Dropping one sets `effective_to` to yesterday, or soft-deletes it if it began today; adding it back the same day revives that row. The new partial unique key (assignment, weekday, coalesce(effective_from, assignment start)) is created under a new name first, and the old key is dropped in a later PR (1h). So a past day's list never changes. "Move day" writes a K6 row with `reason` empty, not a weekday change. Undo reverses the last K6 row or the last weekday change for that athlete and program. This is an ADR 0007 amendment, in chunk 0                                                                                                                                                                                                                                                                                               |
| K8  | ⚠️ _Changed 2026-11-30, see § Delta._ **Weigh-in slots** `BODYWEIGHT_CONTEXTS + pre-practice, post-practice, bedtime` (V1-32's spelling, which the CSV `context` column already writes), plus `WEIGH_INS_MODES = simple, detailed` and named thresholds `BODYWEIGHT_SOFT_CHANGE = 0.08`, `FAR_WEIGHT = { times: 2, lb: 20, kg: 9, eachTimes: 2 }` (placeholders, as the prototype has them) and `SURE_GRACE_MS = 1000`, beside `BODYWEIGHT_BOUNDS`                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `bodyweight.ts`; `bodyweightSlot`; `households`                                                                                                                    | **G1a:** the 8% note on the existing morning weigh-in. **G1b:** the three slots; a CHECK on `entries.context` for bodyweight rows only (NOT VALID, then VALIDATE in a later PR); a NULL context reads as `morning`; `households.weigh_ins_mode`. Marks V1-32 delivered                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| K9  | **Extra** `{ clientId, profile, day: today, movement, sets?, amount? }` (`weight?` in G1b)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `entries`, outside any prescription                                                                                                                                | **G1a.** `amount` is the movement's own measure (reps, seconds or distance, by its type). Today only; removable with Undo while the day is open; exported                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| K10 | ⚠️ _Changed 2026-11-30, see § Delta._ **New item**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `newItemSchema`, `findOrCreateTypedMovement`                                                                                                                       | **G1b.** `{ name, counts: reps \| time \| distance \| check, weight?: usually \| sometimes \| rarely, basis?: total \| each_hand }`. `weight` is required unless `check`. One exported table maps the answers to a type and a load class                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| K11 | ⚠️ _Changed 2026-11-30, see § Delta._ **The starter**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `seedProgramFixtures`' `World` path (`writers/program/seed-fixtures.ts`), not `copyWorkout`, which needs a live workout                                            | **G1a.** The Daily Five as one exported `World`-shaped constant, committed in chunk 0 **after the maintainer confirms its definition** (`docs/programs/daily-five-default.md` says it is model-drafted and unconfirmed). "Make an editable copy" writes it through that path. Once per household: `program_blocks.starter_slug` (nullable, unique per household while live, migration 1e); a second tap answers "You already have a copy"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| K12 | ⚠️ _Changed 2026-11-30, see § Delta._ **Refusals**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `PROGRAM_REFUSALS`, `ROW_REFUSALS`                                                                                                                                 | **G1a.** Row writes (✓, un-tick, re-tick, Change, `addExtra`, `removeExtra`) join `ROW_REFUSALS`; program writes (`putOn`, `moveWorkout`, `changeDays`, `undoChange`, `copyStarter`) join `PROGRAM_REFUSALS`, which already holds `limit_reached` (the cap); `setupHousehold` gets `SETUP_REFUSALS` (`no_admission`, `admission_used`, `admission_expired`, `already_member`). New reasons: `already_on_day`, `past_day`, `started`, `reason_required`, `out_of_window`, `undo_expired`. Each action gets a `clientId` and a column: anyone, or owner only (at G1 every cell is "anyone"). No refusal sends a value or an id to Sentry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| K13 | **Admission** `admissions { email (lower-cased), expires_at, used_at, household_id? }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | new table; the setup DAL                                                                                                                                           | **G1a.** Issued by a guarded correction (dry run by default, the email from the environment), after the signed form is back; no token: the match is the adult's verified primary email, read from Clerk's Backend API. On use its email is cleared and it records its household, so it is erased with it (`HOUSEHOLD_GRAPH`). An unused one is deleted 30 days after it expires by the correction's `--purge` mode, which the maintainer runs weekly (a runbook line), and a db:verify proof tests the purge query. Its own inventory line. **This reverses, for invitees only and until use, the schema's "no email column, deliberately"** (`schema.ts`, `households`). The waitlist's email stays `INVITE-1`'s question. The server checks it, because the Clerk access mode can't be read and production runs `Waitlist`. Setup needs a signed-in adult with **no membership** and an **unused, unexpired admission for their verified primary email**. The household, the membership (owner) and `used_at` are written in **one transaction**, and `uq_household_members_clerk_user` keeps it single. With no admission the adult sees "not linked yet". That is where the second adult lands before `household-claim` binds them. An `ALLOWED_UNSCOPED` entry with its reason. The household name: required, at most 60 characters, no control characters, never in a header or filename |

## Acceptance criteria

A test can fail each one; the ones marked **checklist** are launch gates instead. **L** logging,
**P** programs, **C** catalog, **O** onboarding and ops. G1b criteria are marked.

### Logging

- **L1** _(G1b)_ The day **shall** draw an item's weight columns from its movement's load class.
  A loaded class gets one built-in column, any other class none until ⋯ More adds one, and an item
  **shall** never have more than two.
- **L2** ⚠️ _Changed 2026-11-30, see § Delta._ _(G1b)_ **When** a weight field is untouched and ✓ is pressed, the system **shall** take
  the first of these that applies:
  1. the weight of the set before it, stored `copied`;
  2. the target, stored `prescribed`;
  3. on a built-in column with no target, last time's weight, stored `last`;
  4. on an often-loaded column, bodyweight (`is_bodyweight = true` and no mass value);
  5. on a ⋯ More column, no weight.

  **If** none applies on a built-in column, **then** it **shall** refuse with "Enter the weight,
  then ✓". A typed 0 means none on an optional or added column, and it **shall** be refused on a
  required one. Under a copy, the copy line **shall** say "0 = bodyweight" or "0 = no weight".

- **L3** ⚠️ _Changed 2026-11-30, see § Delta._ Every value a G1 writer stores **shall** carry an origin that the server recomputed
  (K4). A db:mutations patch that drops the origin in one writer **shall** turn `db:verify` red.
- **L4** ⚠️ _Changed 2026-11-30, see § Delta._ **While** an earlier set is logged, an unlogged set **shall** show its reps (and, in G1b,
  its weight) muted. ✓ **shall** store them `copied` from that set. A typed value **shall** be
  `typed`. The logged cell **shall** read "as set n" only while set n still holds that number, and
  "copied" otherwise. The announcement **shall** say "copied from set n" only when nothing was typed.
- **L5** **When** a set is unticked, its fields **shall** hold its numbers, including after a page
  reload (today and yesterday). **When** ✓ is pressed with nothing changed, the stored set **shall**
  equal the one before, values and origins, with ids and `client_id` excepted.
- **L6** ⚠️ _Changed 2026-11-30, see § Delta._ **If** ✓ is pressed while that set's own field holds an unsaved or in-flight change,
  **then** the system **shall** commit the change and keep the set logged. **This depends on open
  PR #845**, a per-row client write queue; today a press while a write is pending is dropped
  (`use-row.ts`). The component test holds the field's save open, presses ✓, then releases it. No
  timer. Until #845 merges, L6 is a stated gap (§ Before lanes start, 8).
- **L7** **When** every set of an item is ticked, its ⋯ More **shall** offer only the hint to untick
  a set (and the note, at G2). **When** "+ Add set" adds a set, the item **shall** stop looking done
  until that set is ticked, and an unticked added set **shall** offer "Remove set n". The workout's
  progress count follows contract invariant 13: an added set counts once it is logged.
- **L8** ⚠️ _Changed 2026-11-30, see § Delta._ _(G1b)_ "Add weight" **shall** ask which weight it is: one answer, "No label" first, last
  time's kind chosen. A second weight **shall** ask too, may combine ankle + wrist, and **shall**
  never combine a vest.
- **L9** ⚠️ _Changed 2026-11-30, see § Delta._ _(G1b)_ **If** a typed weight is more than `FAR_WEIGHT.times` its reference and more than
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
- **L12** ⚠️ _Changed 2026-11-30, see § Delta._ The weigh-in **shall** show one Weight and its change since the last weigh-in in the same
  slot. _(G1b)_ **While** the household is Detailed, "+ Add another weigh-in" **shall** offer Before
  practice, After practice or Before bed. In either mode every logged weigh-in **shall** show, and
  Practice and Overnight **shall** show whenever both ends exist.
- **L13** ⚠️ _Changed 2026-11-30, see § Delta._ **If** a weigh-in differs from its reference by more than `BODYWEIGHT_SOFT_CHANGE`,
  **then** the first ✓ **shall** store nothing and show the note. A ✓ within `SURE_GRACE_MS`
  **shall** be ignored, and a later ✓ **shall** store it. The reference is the last weigh-in in the
  same slot, or in Detailed, the nearest from the last two days.
- **L14** **While** a day other than today is shown, a "Today" control **shall** sit on its own row,
  and the day arrows **shall** keep their positions.
- **L15** Previous **shall** never show a bare number beside a weight column. A row with no stored
  weight under a column reads "— × 20 sec".
- **L16** **After each action, focus shall land where the [accepted prototype](../prototypes/beta-1/index.html) puts it**, and the live
  region **shall** say what it says:
  - a refusal focuses its own field;
  - a soft note takes focus and the region stays quiet;
  - after Remove, Undo takes focus;
  - after an untick, focus stays on ✓ and the untick is said.

  Every control **shall** be at least 44 px, and the day page and every sheet **shall** fit 320 px
  with 200% text. Playwright, at the widths AGENTS.md names, plus 320.

### Programs

- **P1** ⚠️ _Changed 2026-11-30, see § Delta._ Put on **shall** require at least one weekday. **When** a day is not among an athlete's
  weekdays on that day, that athlete's day **shall** not list the workout, and a ✓ on it **shall**
  be refused (`program_changed`). **After** Change days, every past day's list **shall** be
  unchanged.
- **P2** ⚠️ _Changed 2026-11-30, see § Delta._ "Move day" **shall** move one athlete's one unstarted workout to today or a later day, up to
  `MOVE_AHEAD_DAYS`, across a week's end. **Refused:**
  - a started workout (`started`);
  - a past target (`past_day`);
  - a day already holding that workout (`already_on_day`).

  Change days **shall** name what it adds and drops. Undo **shall** reverse only the last change
  for that athlete and program until the day ends (`undo_expired` after). It **shall** be refused,
  naming its way out, when the moved workout has a logged set (Change days or Take off) or the
  change was changed again elsewhere (reload).

- **P3** ⚠️ _Changed 2026-11-30, see § Delta._ **When** a workout due within `MISSED_MOVE_WINDOW_DAYS` has no logged set and is moved,
  the system **shall** store one K6 fact. **Refused:**
  - a move twice from the same day (unique);
  - a workout first due more than `MISSED_MOVE_WINDOW_DAYS` ago (`out_of_window`);
  - a move older than yesterday with no reason (`reason_required`);
  - a move onto a day holding the same workout (`already_on_day`);
  - a move onto a day already at `MAX_MOVED_ONTO_DAY` (`limit_reached`), including under two
    concurrent requests (a real-only case).
- **P4** ⚠️ _Changed 2026-11-30, see § Delta._ The old day **shall** read "Moved to <day> · <reason>" (no reason for yesterday's). The new
  day **shall** list the workout, and ✓ on it **shall** be accepted.
- **P5** _(G1b)_ Put on **shall** accept a start up to a named limit ahead (placeholder 56 days), and
  **shall** preview the next 7 days for that athlete.
- **P6** _(G1b)_ An item's type in the builder **shall** come from its movement. ⋯ More on a
  calisthenics or hold item **shall** add a prescribed weight (target and kind optional), the day
  **shall** show that column, and the frozen prescription text **shall** include it
  (`prescribedText`).
- **P7** ⚠️ _Changed 2026-11-30, see § Delta._ _(G1b)_ "+ New item" **shall** refuse a missing name, a missing count, or a missing weight
  answer unless the count is "Just ✓", and **shall** refuse a name already in the household or the
  library. The movement's type and load class **shall** follow K10's table and **shall** never
  change after that.
- **P8** **While** a picker sheet holds picks, its footer **shall** show "N picked · View". View
  **shall** list them with Remove and Put back. Cancel or ✕ inside "+ New item" **shall** return to
  the list with the picks kept.

### Catalog (all G1b)

- **C1** Every catalog movement **shall** have a load class, and a basis where it is loaded, from
  the reviewed map. A test **shall** fail on a slug with none.
- **C2** ⚠️ _Changed 2026-11-30, see § Delta._ The retype **shall** change only the listed movements. The catalog source and approval
  lines are edited, and the database rows change by a guarded correction (`household_id IS NULL`,
  slug in the list, `modality IS NOT NULL`, current type as expected, `EXPECT_*` count gates). Every value logged against
  them **shall** read the same after (K1 moves no value). A second run **shall** be refused.
- **C3** After C2, the append-only check **shall** fail any type change. Its one exception is a
  dated list of exactly those slugs. CAT-3 A3's plan point 5 ("a real type change is a new
  movement") is amended in that PR.
- **C4** ⚠️ _Changed 2026-11-30, see § Delta._ A corrected catalog field **shall** reach every database (CAT-3 A3). A test on a seeded
  database **shall** fail when it doesn't.
- **C5** A household **shall** be able to rename its own movement, as MOV-1's plan has it.

### Onboarding and ops

- **O1** ⚠️ _Changed 2026-11-30, see § Delta._ An adult with an unused, unexpired admission for their verified email and no household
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
- **O3** No zod schema in `packages/shared` and no component or form in `apps/web` **shall** name
  `birthdate`, `age` or `dob` (a test greps for them). The column itself, and the erasure and
  ownership code that lists every column, are excepted.
- **O4** ⚠️ _Changed 2026-11-30, see § Delta._ Every column of a table in `HOUSEHOLD_GRAPH` **shall** appear in
  `docs/privacy/data-inventory.md` §1a, or in the test's named list of non-personal columns, each
  with its reason (a test). Each G1 PR that adds one adds its line, and the
  notice line where one is owed. New in G1a:
  - the household name;
  - admissions (an invitee's email, until it is used or 30 days after it expires);
  - each athlete's own training days, a child's weekly schedule (`schema.ts` says this owes a privacy re-read);
  - move facts, reasons and `moved_by`, the first record of who did what, so the notice's "we don't
    record who did what" changes;
  - value origins;
  - extras;
  - the signed form, held in Google Drive, which becomes a processor in §7;
  - Clerk holding an invitee's email before sign-up.

  New in G1b: the three weigh-in times (the notice names them), added weight and its kind, and the
  household mode.

- **O5** ⚠️ _Changed 2026-11-30, see § Delta._ _(checklist, before the invite)_
  - OPS-3's single-household restore, rehearsed;
  - the feedback link: an email to the maintainer, **never the public repo's issues**;
  - a tester guide;
  - runbooks for a wrong entry, account recovery and **consent withdrawal** (what is erased, using
    the erasure runbooks; the form is deleted with the household), each walked once;
  - a one-page incident procedure;
  - the waitlist's retention, stated;
  - a withdrawn-movement runbook;
  - The Daily Five's definition is confirmed (K11 requires it before chunk 0 commits it; the LLM
    may draft a definition a human confirms).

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
   - **an archived athlete on each screen:** every write is refused with the existing archived
     refusal, and the page shows its read-only notice;
   - **a moved workout onto a day with a due one:** both are listed and both can be ticked, the
     moved one marked "Moved from <day>"; a third is refused (`limit_reached`);
   - **an untick across a reload:** the fields hold the numbers, and ✓ restores the set (L5);
   - **a Change days followed by reading a past day:** the past day's list is unchanged (P1);
   - **a pre-retype row (G1b):** it reads "— × 20 sec" (L15), and its values are unchanged;
   - **a household with no program:** the not-on-a-program page offers "Try the starter".

   Layout cases (two weight columns at 320 px) belong to Playwright.

4. **Real-only, stated:** locks, another household, the database clock, and races. The cap under
   two concurrent requests runs against a real Postgres in the e2e job.

## Chunks, in order

⚠️ _Changed 2026-11-30, see § Delta._ Ranges, not counts, summed from the table below. **G1a: about 34 to 46 PRs. G1b: about 15 to 21**, with the contract owner's G1b writers counted inside chunks 8 and 9. Beta 0 built about three for each
one planned, so expect more. One migration unapplied on `main` at a time; a NOT VALID and its
VALIDATE go in separate PRs (AGENTS.md).

| #   | Chunk                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | PRs  | Why it is here                                                                                                                                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | ⚠️ _Changed 2026-11-30, see § Delta._ **The contract:** K4–K7, K9, K11–K13 as shapes and fixtures; the copy deck; the case-table groundwork and its first case; the ADR 0007 amendment (dated weekdays, moves as facts); moving `lib/dal/day/`, the row actions and `lib/dal/program/` into `day-writers.md` and `program-writers.md`, so the contract owner's writer PRs don't edit a lane's guide; the six docs fixes in § Out of scope; the constants with their values (K8, K12); The Daily Five as a `World` constant, after the maintainer confirms its definition; the case-table spike (the real runner on PGlite, as `db:verify` uses, with a test seam on the DAL's client, which `lib/dal/recording-db.ts` says no test has today) | 4–6  | Every lane reads it. Beta 0's contract changed 36 times after its freeze                                                                                               |
| 1   | ⚠️ _Changed 2026-11-30, see § Delta._ **G1a migrations, one at a time:** (a) value origin columns, nullable only; (b) weekday `effective_from` and `effective_to`, with the new unique key; (c) `workout_moves`; (d) `admissions`; (e) `program_blocks.starter_slug`; then, after the G1 writers deploy, (f) the dated origin CHECK NOT VALID and (g) its VALIDATE; (h) dropping the old weekday unique key (contract)                                                                                                                                                                                                                                                                                                                        | 8    | Expand, then contract. (a) precedes the thin slice; (b) P1; (c) P3; (d) O1; (e) O2; (f) only once every writer sets an origin; (h) only once nothing reads the old key |
| 2   | **The thin slice:** a reps item end to end, from fixture to fake to real action to the day page, with origin (L3), copy forward (L4) and untick across a reload (L5). Both runners green                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 2–3  | The contract is proved on one real path before anything widens it                                                                                                      |
| 2w  | **G1a writers and actions, the contract owner:** weekdays in the resolver and the ✓ check (P1); `moveWorkout`, `changeDays`, `undoChange` (P2, P3); `addExtra`, `removeExtra` (L11); origins recomputed (L3); `setupHousehold` and the admission correction with its purge (O1, K13); `copyStarter` (O2); the 8% note's action (L13)                                                                                                                                                                                                                                                                                                                                                                                                          | 6–9  | The serial path: each lane's screen waits for its writer. The order within it follows the lanes' order book                                                            |
| 3a  | **Logging G1a, lane L (screens):** L4–L7, L11, L12 (Simple), L13, L14, L15, L16, and P4's two lines on the day page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 5–7  | After chunk 2                                                                                                                                                          |
| 4a  | **Programs G1a, lane P (screens):** Put on with days (P1), the Move day, Change days and Undo sheets (P2), the missed-workout sheet (P3), the picker's View (P8)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 4–6  | After 2w's writers for each sheet                                                                                                                                      |
| 5a  | ⚠️ _Changed 2026-11-30, see § Delta._ **Onboarding and ops, lane O (screens and docs):** the setup and not-linked-yet screens (O1), the starter screen (O2), O3's and O4's tests, O5's runbooks, tester guide and incident page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 4–6  | O5's restore drill is the maintainer's and can start now. O1 needs migration 1d                                                                                        |
| 6   | **The invite week:** the maintainer's household runs the G1a build for a week; the real-only cases; the launch checklist. **The invite**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 1    | The G1a gate                                                                                                                                                           |
| 7   | **G1b migrations:** (a) types CHECK swap with K1's const; (b) `load`/`added` slot seeds + `kind` columns; (c) load class and basis columns; (d) the weigh-in context CHECK NOT VALID + the household mode; (e) its VALIDATE                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 5    | Order: (a) before the retype; (b) before any weight column; (c) before "+ New item" writes a class                                                                     |
| 8   | **Catalog G1b:** CAT-3 A3 (C4); the reviewed load-class map (C1); then the retype (C2, C3); MOV-1 (C5)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 4–6  | A3 first, or nothing corrected reaches production                                                                                                                      |
| 9   | **Weights G1b, lanes L and P:** L1, L2, L8, L9, L10, L12 (Detailed); P5, P6, P7                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 6–10 | After chunks 7 and 8                                                                                                                                                   |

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
  - `docs/specs/crud-1-fix-it-yourself.md` criterion 31: six sessions, but the preview is 7 days
    (a dated Delta in that spec, not an in-place edit);
  - `docs/specs/cat-3-movement-library.md`: 587 movements, but there are 626;
  - `docs/plans/mov-1-rename-movement.md`: still says "unfiled".

## Risks

| Risk                                                             | Mitigation                                                                                                           |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A copied number is stored as typed, and a later engine trusts it | K4: the server recomputes every origin but `typed`; L3's mutation patch                                              |
| An uninvited or removed account creates a household              | K13: a server-checked admission, in one transaction; O1's six refusals                                               |
| Per-athlete days change "due" for the maintainer's household     | K7: the resolver and the ✓ move together; weekday changes apply from today; P1's past-day check                      |
| The retype misreads logged values                                | K1: `weight_time` keeps time in `primary`, so no value moves; the guarded correction; an inverse correction is ready |
| Two parents move one workout twice, or past the cap              | K14's occurrence key and the profile lock (§ Delta); P3's concurrent case                                            |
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

| Finding                                                                                                                                                                                                                                                                                                                             | Lens                                          | Change                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup gated only by a Clerk setting nobody can read; production is `Waitlist`; removed members reach state C                                                                                                                                                                                                                        | security P0                                   | K13: a server-checked admission in one transaction; O1's six refusals; the first draft's A1 (Clerk-only admission) deleted, and today's A1 is a different assumption                                                                                                                                                                                                                                |
| Same workout twice on one day collides with the session key                                                                                                                                                                                                                                                                         | correctness P0                                | D11, P2 and P3 refuse `already_on_day` (maintainer)                                                                                                                                                                                                                                                                                                                                                 |
| The retype would read logged times as weights                                                                                                                                                                                                                                                                                       | db-safety B1, architecture P1, correctness P1 | K1: `weight_time` keeps time in `primary`; no value moves                                                                                                                                                                                                                                                                                                                                           |
| Const before CHECK turns `db:verify` red                                                                                                                                                                                                                                                                                            | db-safety B2                                  | K1: one PR                                                                                                                                                                                                                                                                                                                                                                                          |
| Kind-as-slot breaks matching, amends and the two-mass cap                                                                                                                                                                                                                                                                           | architecture P1                               | K2: slot = role (`primary`, `load`, `added`) + a `kind` label column. A5 deleted                                                                                                                                                                                                                                                                                                                    |
| The second adult would create a second household                                                                                                                                                                                                                                                                                    | security P1                                   | K13: no admission means "not linked yet"; `household-claim` named                                                                                                                                                                                                                                                                                                                                   |
| The maintainer's look "through the app" has no safe path                                                                                                                                                                                                                                                                            | security P1, privacy P1                       | D20: screen share (maintainer)                                                                                                                                                                                                                                                                                                                                                                      |
| Origins taken on the client's word; Undo payloads from the client                                                                                                                                                                                                                                                                   | security P1, correctness P1                   | K4: the server recomputes; L10 restores from a server snapshot                                                                                                                                                                                                                                                                                                                                      |
| `movedBy` unspecified, the first who-did-what record                                                                                                                                                                                                                                                                                | privacy P1, architecture                      | K6: FK to `household_members.id`, SET NULL, from the session; O4's notice change                                                                                                                                                                                                                                                                                                                    |
| The consent form is a new store with no withdrawal path; the feedback link has no destination                                                                                                                                                                                                                                       | privacy P1                                    | O4 (Drive as processor), O5 (withdrawal runbook; email, never issues)                                                                                                                                                                                                                                                                                                                               |
| New stores have no erasure answer                                                                                                                                                                                                                                                                                                   | privacy P1, db-safety                         | K6 names its graph position and predicate; O4's test                                                                                                                                                                                                                                                                                                                                                |
| Weekday changes rewrite the past (ADR 0007 decision 5); the ✓ check must move with the resolver                                                                                                                                                                                                                                     | architecture P1, correctness P1               | K7: `effective_from`; resolver and ✓ together; P1's past-day check                                                                                                                                                                                                                                                                                                                                  |
| L5 across reloads has no shape; "deep-equal" undefined                                                                                                                                                                                                                                                                              | correctness, db-safety                        | K5 carries unticked sets; L5 excepts ids                                                                                                                                                                                                                                                                                                                                                            |
| L2 contradicts the copy rule; bodyweight has no stored form                                                                                                                                                                                                                                                                         | UX P1, correctness P1                         | L2: the prototype's five-step order; bodyweight = `is_bodyweight` with no mass value                                                                                                                                                                                                                                                                                                                |
| P2's "that week" is not the prototype's; started and past refusals missing                                                                                                                                                                                                                                                          | UX P1                                         | P2: up to 13 days ahead; `started`, `past_day`                                                                                                                                                                                                                                                                                                                                                      |
| The soft notes have no double-tap guard; 8% is ">", not "≥"                                                                                                                                                                                                                                                                         | UX P1                                         | L9, L13: `SURE_GRACE_MS`; "more than"; references defined                                                                                                                                                                                                                                                                                                                                           |
| No criterion for focus, announcements, 44 px, 320 px                                                                                                                                                                                                                                                                                | UX P1                                         | L16                                                                                                                                                                                                                                                                                                                                                                                                 |
| D16 misquoted the starter's wording                                                                                                                                                                                                                                                                                                 | UX P1                                         | D16 and O2: "Written by mat-plan, not by AI"; no weights; no second copy                                                                                                                                                                                                                                                                                                                            |
| "Family" collides with `catalog/families.ts`; bodyweight-allowed duplicates `is_bodyweight`                                                                                                                                                                                                                                         | reuse                                         | K3: `LOAD_CLASSES`; bodyweight-allowed derived                                                                                                                                                                                                                                                                                                                                                      |
| The starter's writer was wrong (`copyWorkout` needs a live workout)                                                                                                                                                                                                                                                                 | reuse                                         | K11: `seedProgramFixtures`' path                                                                                                                                                                                                                                                                                                                                                                    |
| Weigh-in spelling not V1-32's; contexts under-planned                                                                                                                                                                                                                                                                               | reuse, db-safety                              | K8: V1-32's spelling; bodyweight-only CHECK NOT VALID → VALIDATE; V1-32 delivered                                                                                                                                                                                                                                                                                                                   |
| Move reasons vs MOT-1's reasons                                                                                                                                                                                                                                                                                                     | reuse                                         | K6: one list                                                                                                                                                                                                                                                                                                                                                                                        |
| "Value source" name taken                                                                                                                                                                                                                                                                                                           | reuse                                         | K4: `VALUE_ORIGINS`                                                                                                                                                                                                                                                                                                                                                                                 |
| Refusals as new lists; thresholds unnamed                                                                                                                                                                                                                                                                                           | reuse                                         | K12 extends `PROGRAM_REFUSALS`/`ROW_REFUSALS`; K8's named thresholds                                                                                                                                                                                                                                                                                                                                |
| Moves need a unique key and a locked cap                                                                                                                                                                                                                                                                                            | correctness, db-safety                        | K6                                                                                                                                                                                                                                                                                                                                                                                                  |
| Second pass: the NOT VALID origin check would refuse every ✓ before the writers deploy                                                                                                                                                                                                                                              | db-safety (second pass), blocking             | K4 and chunk 1: nullable first; a dated CHECK after the writers deploy; VALIDATE separately                                                                                                                                                                                                                                                                                                         |
| Second pass: the built-in weight's slot didn't hold for `duration`, `distance`, `count`; the two-mass cap is app-only; dropping a weekday rewrote the past; the starter screen had no owner                                                                                                                                         | architecture (second pass)                    | K2: `builtInWeightSlot` per type, cap stated and proved; K7: `effective_to` and the new key; lane O owns the starter screen                                                                                                                                                                                                                                                                         |
| Second pass: a moved workout would still be refused on its new day; L6 named a version check that doesn't exist; the cap locked per program; `entries.unit` drift after the retype                                                                                                                                                  | correctness (second pass)                     | K6: the resolver and the three writers read `workout_moves`; lock the profile row. L6: the client's per-row write queue. K2: `entries.unit` per type                                                                                                                                                                                                                                                |
| L3, L6, O3, O4 can't fail; O5 is a checklist                                                                                                                                                                                                                                                                                        | scope, architecture, privacy                  | L3's mutation patch; L6 ordered by version; O3, O4 tests; O5 labelled checklist                                                                                                                                                                                                                                                                                                                     |
| The PR count didn't add up                                                                                                                                                                                                                                                                                                          | scope                                         | Ranges per release, against the chunk table                                                                                                                                                                                                                                                                                                                                                         |
| Inventory "trailing" breaks the same-PR rule                                                                                                                                                                                                                                                                                        | scope                                         | Each storing PR updates it; `docs/privacy/` leaves lane O                                                                                                                                                                                                                                                                                                                                           |
| Lane globs miss their own files; contract-owner PRs would edit lane guides                                                                                                                                                                                                                                                          | architecture P1                               | Frontmatter widened; chunk 0 moves the DAL ownership                                                                                                                                                                                                                                                                                                                                                |
| The grid CI check costs more than it catches                                                                                                                                                                                                                                                                                        | scope P2                                      | Six named cases instead; layout to Playwright                                                                                                                                                                                                                                                                                                                                                       |
| The rollback would discard everyone's later writes                                                                                                                                                                                                                                                                                  | db-safety                                     | An inverse correction; the branch is for reading                                                                                                                                                                                                                                                                                                                                                    |
| A3's plan contradicts the retype                                                                                                                                                                                                                                                                                                    | db-safety                                     | C3 amends it in the same PR                                                                                                                                                                                                                                                                                                                                                                         |
| `prescribedText` would drop a ⋯ More weight                                                                                                                                                                                                                                                                                         | architecture P2                               | P6                                                                                                                                                                                                                                                                                                                                                                                                  |
| Two-field types break one-unit-per-item code                                                                                                                                                                                                                                                                                        | correctness P1                                | K2 names `itemUnit`, `entryUnitFor`, `fillRowValues`                                                                                                                                                                                                                                                                                                                                                |
| The COPPA docs-debt wording overclaims                                                                                                                                                                                                                                                                                              | privacy P2                                    | Facts only                                                                                                                                                                                                                                                                                                                                                                                          |
| The household name is a new user-controlled text                                                                                                                                                                                                                                                                                    | security, privacy                             | K13 limits; O4's line                                                                                                                                                                                                                                                                                                                                                                               |
| Second pass: an unchecked `token_hash`; no issuing path; a dashboard-claim fallback; admissions outside the erasure graph                                                                                                                                                                                                           | security (second pass)                        | K13: no token, issued by a guarded correction, erased with the household or purged; A3: the Backend API only; O4's line                                                                                                                                                                                                                                                                             |
| The setup writer is unscoped by nature                                                                                                                                                                                                                                                                                              | security P2                                   | K13: an `ALLOWED_UNSCOPED` entry with its reason                                                                                                                                                                                                                                                                                                                                                    |
| `clientId` missing from new shapes                                                                                                                                                                                                                                                                                                  | security P2                                   | K12: on every action                                                                                                                                                                                                                                                                                                                                                                                |
| The Daily Five is model-drafted and unconfirmed                                                                                                                                                                                                                                                                                     | (found while writing)                         | O5: the maintainer confirms it                                                                                                                                                                                                                                                                                                                                                                      |
| Fable review (2026-11-30), P1: the prototype isn't in the tree; L6 rests on a queue that is only in draft #845; the PR totals were wrong and the writers had no chunk; Before-lanes item 1 couldn't be true; the six cases had no outcomes; K7 and 1b underspecified; K13's email outlived its use; status disagreed in four places | Fable                                         | The prototype is committed (`docs/prototypes/beta-1/`, private ids stripped); L6 names #845 and Before-lanes item 8; chunk 2w holds the contract owner's writers, and the totals are summed from the table; item 1 reworded; each case has its outcome; K7 dates rows with a nullable `effective_from` and an expand→contract key; K13 clears the email on use, with a tested purge; status aligned |
| Fable review, P2 and handoff questions: O3 and O4 red on day one; P2's "otherwise"; constants without values; which refusal list; moves after a move; the starter once per household; the copy deck's home; the real runner's engine                                                                                                | Fable                                         | O3 and O4 narrowed; P2 names its two refusals; K8 and K12 carry values and lists; K6 `first_due_day`; K11 `starter_slug` (migration 1e); the copy deck is the existing per-feature copy modules; chunk 0 spikes PGlite under the DAL                                                                                                                                                                |

**Rejected or deferred, with reasons:**

| Finding                                                    | Lens            | Why not                                                                                                                                                                                                |
| ---------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Drop the fake runner entirely                              | scope P2        | Kept, narrowed. Beta 0's costliest disagreement was the fake vs the real side. The fake runner covers only the actions the preview uses, and the shared schemas and refusal lists cut most of its cost |
| Retire `vest`, `ankle` and `wrist` now (expand → contract) | architecture P1 | Deferred to G2. Reading them as `added` with a kind is enough for G1; a contract step costs two more PRs and a deploy-ordered migration                                                                |
| Retype as a catalog edit delivered by A3 alone             | reuse SHOULD    | Partly. The catalog edit and approval lines happen, but A3 skips type changes by design (its plan point 5). The DB rows need the guarded correction, so both are in C2                                 |
| P5 future start, P6–P8 and C5 to G2                        | scope P2        | Not G2: the maintainer decided them for G1. Under the split, P5–P7 and C5 are G1b. P8 (View) stays in G1a because the family adds items to their copy                                                  |
| Detailed weigh-ins to G2                                   | scope P1        | Kept in G1 (the maintainer's decision), moved to G1b under the split. Simple stays the default, which is the minimization the lens asked for                                                           |
| Pull a stored household zone into G1                       | —               | Not asked. Recorded so the omission is visible: the cookie is G1's, per the maintainer                                                                                                                 |
