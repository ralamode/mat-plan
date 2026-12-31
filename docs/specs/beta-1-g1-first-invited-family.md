---
# The lanes that run at the same time after chunk 0, read by `pnpm guides:check`
# (.claude/skills/write-spec/SKILL.md → Lanes). Each list holds only what its lane owns alone.
# Not a lane, owned by the contract owner and its integration steps: `packages/shared/src/program/`,
# `packages/shared/src/movements.ts`, `packages/shared/src/quantity-slots.ts`,
# `packages/shared/src/bodyweight.ts`, `packages/shared/src/setup-shapes.ts`, `packages/shared/src/soft-notes.ts`,
# `packages/shared/src/values.ts`,
# `packages/db/src/schema.ts`, `packages/db/src/writers/`,
# `packages/db/src/queries/`, `packages/db/src/erasure/`, `packages/db/scripts/`, `apps/web/lib/dal/`,
# `apps/web/lib/constants.ts` (integration-only after Gate A, § Delta 6),
# `apps/web/e2e/steps.ts`, `apps/web/e2e/contexts.ts`, `apps/web/e2e/movement-picker.a11y.spec.ts`,
# `apps/web/e2e/sheet-csp.spec.ts`, `apps/web/scripts/screenshot-ephemeral.ts` (§ Delta 7),
# `apps/web/app/design/program/`, `apps/web/components/movements/` (both lanes L and P need the picker),
# `docs/privacy/` (each PR that stores something new updates it, AGENTS.md),
# the four `apps/web/app/programs/actions*` files (`actions.ts`, `actions.contract.ts`,
# `actions.registry.ts`, `actions.test.ts`: `program-writers.md`'s), and the setup action's module,
# `apps/web/app/setup-actions.ts`, with its registry and test beside it.
lane-l-logging-ui:
  - apps/web/components/day/
  - apps/web/app/p/[profileId]/bodyweight-amend.tsx
  - apps/web/app/p/[profileId]/bodyweight-form.tsx
  - apps/web/app/p/[profileId]/bodyweight-receipt.tsx
  - apps/web/app/p/[profileId]/bodyweight-section.tsx
  - apps/web/app/p/[profileId]/bodyweight-section.test.tsx
  - apps/web/app/p/[profileId]/bodyweight-far-note.tsx # this and the next two: § Delta 11
  - apps/web/app/p/[profileId]/bodyweight-change.ts
  - apps/web/app/p/[profileId]/bodyweight-change.test.ts
  - apps/web/app/p/[profileId]/day-nav.tsx
  - apps/web/app/p/[profileId]/day-nav.test.ts
  - apps/web/app/p/[profileId]/day-nav-live.tsx # these three arrived with #855 (§ Delta 3)
  - apps/web/app/p/[profileId]/day-nav-live.test.tsx
  - apps/web/app/p/[profileId]/day-arrow.ts
  - apps/web/e2e/day-page.spec.ts # the lanes' own e2e files, named so they have one owner (§ Delta 3)
  - apps/web/e2e/day-navigation.spec.ts # L14 extended it (#887); on lane L's list from 2026-12-03
  - apps/web/e2e/bodyweight-receipt.spec.ts # seat 2's weigh-in e2e extends it (§ Delta 7)
  - apps/web/e2e/log-bodyweight.spec.ts # § Delta 11
  - docs/features/day-page.md
lane-p-programs-ui:
  - apps/web/components/program-builder/
  - apps/web/app/programs/[programId]/
  - apps/web/app/programs/how-to/
  - apps/web/app/programs/layout.tsx
  - apps/web/app/programs/loading.tsx
  - apps/web/app/programs/not-found.tsx
  - apps/web/app/programs/page.tsx
  - apps/web/e2e/program-builder.spec.ts
  - apps/web/e2e/program-builder.a11y.spec.ts
  - docs/features/program-builder.md
lane-o-onboarding-and-ops:
  - apps/web/app/sign-in/
  - apps/web/components/onboarding/
  - apps/web/app/settings/
  - apps/web/e2e/onboarding.a11y.spec.ts
  - apps/web/e2e/onboarding.spec.ts
---

# Beta 1, gate 1 — the first invited family

> **Status: signed off by the maintainer, 2026-11-30; two Deltas the same day (§ Delta 2, then § Delta 1), a third that changes only the lanes' file lists (§ Delta 3), a fourth on 2026-12-01 for admission (§ Delta 4), and a fifth the same day for chunk 1's merged letters and five launch answers (§ Delta 5); a sixth on 2026-12-09 for the contract freeze (§ Delta 6); a seventh on 2026-12-10 for what the freeze left owed (§ Delta 7); an eighth on 2026-12-11 for the thin slice's share of the live ✓ (§ Delta 8); a ninth on 2026-12-16 for what Beta 1 builds after the invite (§ Delta 9); a tenth the same day for who mat-plan is for: athletes 13 or older, accounts for adults only (§ Delta 10); an eleventh on 2026-12-24 for G1b's weight rules (§ Delta 11).** Panelled by eight lenses, with a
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

## Delta 2026-12-30 (12) — an invited adult joins a group

**Source.** [`JOIN-1`'s plan](../plans/beta1-join.md) (J2, J4, J6), whose PR 2 builds the write § Delta 4
reserved. "§ Delta 12" is this block; each changed body line is marked ⚠️ _Changed 2026-12-30, see § Delta 12._

_Roadmap alignment (2026-12-30): advances `JOIN-1`. A second membership for one login stays `ID-1`'s
(keep-open item 3): the join refuses it._

- **K13's reserved row is built,** by a write of its own, `joinHousehold`, never by setup. It answers in
  setup's result, with `joined: true`. RG48 stands: setup still answers `not_linked` to an adult who
  holds only a join admission.
- **A replay is found by both ids:** the invite's own and the `clientId`. A used row that has an invite's
  id was a join, so setup's replay skips it, and neither write answers for the other.
- **One new public word, `in_another_group`:** the caller's login belongs to a group other than the
  invite's, a deleted one included. Every other invite that can't be used answers `not_linked`, whatever
  the reason. Setup never sends the new word.
- **What a join-only adult may be shown (changes § Delta 4):** the group's name and the sender's address,
  to the invite's own verified address only, and no athlete, count or other member. No screen shows them yet.
- **An unused join admission is purged 7 days after it expires,** not 30. A create's 30 days are unchanged.

**Unchanged:** the admission is the gate, one household per person, and every other row of K13's table.

## Delta 2026-12-24 (11) — G1b's weight rules: what an untouched weight stores, the far-weight mark, and Remove with its Undo

**Source.** § Delta 7 left these rules to "G1b's Delta" (its decisions 1 and 3), and the plans for
[chunk 7](../plans/beta1-g1b-chunk-7-migrations.md) (D1), [chunk 8](../plans/beta1-g1b-chunk-8-catalog.md)
and [chunk 9](../plans/beta1-g1b-chunk-9-weights-screens.md) (R0 to R5, R10, R18) name what each screen
and column needs from them. It states rules and shapes; the writer PRs name the code. Each changed
body line is marked ⚠️ _Changed 2026-12-24, see § Delta 11._

_Roadmap alignment (2026-12-24): advances `BETA1-G1` (G1b). It gates chunk 9's fixtures and weight
writers, and adds two columns to chunk 7's migration (b). `ID-1`'s keep-open items are untouched: no
new row names an athlete or a login, and every lookup is scoped to the household._

**Words used below.** A **column** is one weight field of an item on a day, named by its slot (K2).
A **weight** is a mass above 0. A **held** set is one un-ticked, not cleared (§ Delta 8, decision 2).
**Stated** means the basis is not NULL. An **each column** states `each_hand` or `each_side`. Every
weight saved before this release states nothing.

1. **Which columns an item has.** Three kinds:

   | Column         | When                                                                                   | Slot                                                  | Basis          | Removable |
   | -------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------- | -------------- | --------- |
   | **Built in**   | The load class is a loaded one: required, or optional where bodyweight is allowed (K3) | K2's `builtInWeightSlot`                              | The movement's | No        |
   | **Prescribed** | The program puts a weight on any other class                                           | The one the program saved it in                       | Its kind's     | No        |
   | **Added**      | ⋯ More weight, that day                                                                | `builtInWeightSlot` if nothing holds it, else `added` | Its kind's     | Yes       |
   - **A kind's basis:** a vest, a backpack, and ankle, wrist or ankle + wrist weights are `total`;
     `held` and no label state none. Never more than two columns, and never two of one kind (L8).
   - **A NULL load class is a read rule** _(maintainer, 2026-12-23)_: `weight_reps` reads as
     `loaded_strength`, `weight_distance` as `loaded_carry`, `weight_time` as `loaded_time`, any other
     type as calisthenics. No row is rewritten. A `check` item has no weight slot, so no ⋯ More weight.
   - **An added column is not stored until a set holds a weight in it.** The day's added columns are
     read from its live and held sets. One with no weight lives in the page, a reload drops it, and
     its Remove and Undo are the page's. **Prototype: differs** (it keeps the empty column).
   - **A cleared set's weight still holds its slot, kind and unit,** so Restore day can't bring back a
     second kind into one column: a new kind takes the other slot, and with both held ⋯ More weight
     offers those two kinds.

2. **The write says what the page showed.** The ✓ and Change gain an optional `weightColumns`: up to
   two of `{ slot, unit, kind, basis, shown? }`, beside `values`. A typed number stays in
   `values.quantities`, and an untouched field stays absent from it (ADR 0010 §5).
   - **`basis` is the number's own:** the column's for a number the person typed; for one left
     untouched, or put back by an Undo, what that number already states, NULL included. **The server
     stamps what is sent, never the movement's at arrival** (chunk 7, D1).
   - **`shown` is the number the field showed before the person acted.** On an untouched ✓ it is the
     muted number, and **that number is stored, whatever its source holds by now** (ADR 0010 §5's
     first rule, brought forward for weights). The server works out decision 3 itself: the same number
     takes that source's origin, any other is `typed`. With no `shown` the field was empty, and the ✓ stores the column's empty
     outcome in decision 3: bodyweight, no weight, or a refusal.
   - **Checked, else `bad_value`:** a known slot, a kind with decision 1's basis (a built-in column's may
     be any basis, or none), and every weight sent in a listed column and its unit.
   - **`item_changed`, a new row word, when the page is out of date,** so it reloads: the item's built-in
     or prescribed columns aren't the ones listed, or not in the item's unit (C13; on Change the row's,
     C28), or an added column's kind or unit isn't what that day's sets hold in its slot.
   - **`basis`, `kind` and `isBodyweight` never go inside `values`,** which is also the write's input:
     answers and the day read carry them beside it, as `origins` is, and the write schemas strip them.
     A 0 is the only way to type bodyweight or no weight.
   - **Without `weightColumns`** the write is from a page opened before the release. It is answered as
     today, `bad_value` included, never with a new word, and states no basis and no kind.
3. **What an untouched weight shows and stores** (L2, one function for the page, the writer and the
   fake). The first source that qualifies:

   | #   | Source                                                                | Stored as                              |
   | --- | --------------------------------------------------------------------- | -------------------------------------- |
   | 1   | The nearest earlier logged set of this item today, if it isn't marked | `copied`, with its set number          |
   | 2   | The target                                                            | `prescribed`                           |
   | 3   | Built in and required: last time's weight                             | `last`                                 |
   | 4   | Built in and optional: bodyweight                                     | `is_bodyweight`, no mass and no origin |
   | 5   | Prescribed or added: no weight                                        | nothing                                |
   - **A source must match the column:** its unit, and never a different stated basis. Nothing is
     converted. The basis follows the number.
   - 🔴 **A number that states no basis never fills an each column.** An old total under "lb each"
     would be lifted as double, and no wording beside a filled number prevents that: the lift comes
     before the ✓ (UX review, this Delta). It is skipped as a target, as last time's and as a copy. On
     a `total` column it fills, still stating none, with no mark: the error there is towards less.
   - **Source 1 looks at one set.** If it is marked, or doesn't match, or holds nothing here, or holds
     what sources 2 to 5 would give (value, unit and basis, or bodyweight), the rest of the list
     answers. A copied bodyweight has no origin to store.
   - **Last time's weight** is this athlete's, for the same movement and slot, on a program row: the
     latest earlier day with an unmarked weight, and on it the highest set number (then the row logged
     last). **That one weight decides.** If it doesn't match, source 3 gives nothing and older days are
     not searched.
   - **None qualifies** on a required column: the ✓ is refused `weight_required`, a new row word. **So
     is an optional column whose target was skipped,** never a silent bodyweight. A typed 0 on a
     required column gets the same word; elsewhere it is bodyweight, or no weight.
   - **A hidden weight, whether un-ticked, cleared or removed, is never a source or a reference.**
   - **Held sets** keep § Delta 7, decision 2, and L5: a held weight goes back with its own basis and
     kind, and keeps its origin and mark. Held bodyweight, or no weight, goes back as 0. One in
     another unit, stating another basis, or stating none on an each column is left out, and the field
     is as a new set's.

4. **What the person sees where an old number was skipped.** The field is empty. Under the item's
   heading, and as the field's description, shown only when a field was empty for this reason and then
   kept until the page is left:
   - "Last time’s 50 lb may be both hands together. Type what one hand holds."
   - or, and it wins, "The program’s 50 lb may be both hands together. Type what one hand holds."
   - Everywhere else on the item that number says so: Previous "50 lb both hands? × 8", "Last time
     50 lb, both hands?", the prescription "@ 50 lb (both hands?)", and a logged cell. It is added when
     drawing, never inside the frozen `prescribedText`.
   - On an empty ✓: "Enter what one hand holds, then ✓.", with the focus in the field.
   - An each-side column says "both sides together", "one side" and "both sides?".
   - **The cost:** one typed number per athlete and exercise, once, on a required column. An optional
     one asks each session until its target is saved again (decision 9). A true 50 in each hand is typed
     once too.
5. **Change touches only the columns it lists.** A listed column's number replaces what the set holds;
   0 clears it, to bodyweight or no weight (`weight_required` on a required one); no number is
   `bad_value`. A Change always lists the built-in and prescribed columns, with their current numbers; an added column it does not list stays as it is.
   - The same number with the same basis keeps its stamp, origin and mark. Anything else is `typed`.
   - **`shown` is what the set held when the page read it.** If the set now holds neither that nor the number sent
     (bodyweight and no weight count as the 0 sent), the answer is `item_changed` and nothing is written: an Undo, or a late edit, never
     overwrites another device's correction.
   - **A weight typed into a logged set's added column is a Change,** and so is its Undo, which sends
     back the number and the basis the set held. It reads `typed`. **Prototype: differs** (it puts the
     origin back).
6. **The far-weight note and its mark** (L9). One predicate, `isFarWeight`, serves the page, the
   writers and the check on prescribed weights.
   - **The reference** is the target. With no target, or one that states another basis, it is the last
     unmarked weight in that column on this day or before it, never the set being written, and never
     one that states another basis: the latest day, then the highest set number. **On an each column a
     target that states no basis gives way to such a weight when one states the column's basis,** as the
     field does: else an old total of 50 would pass 50 typed for each hand over last time's 25. A prescribed or added
     column matches by kind, whatever the slot. The reference may be in another unit; `isFarWeight`
     converts to compare.
   - **When either side states no basis, either of L9's two predicates fires the note.** This replaces
     chunk 7's proposed "NULL is not compared" (D1), under which the note would be silent on every
     weight logged before this ships.
   - **It is no backstop for decision 3.** 50 typed under "lb each" against an old total of 50 is not
     above its reference, so it asks nothing.
   - **A marked weight is never the reference and never fills.** The known cost _(the desk, under the
     maintainer's delegation, 2026-12-23)_: with no target, a real jump past the note (10 to 20 in each
     hand) asks on every set and every session, and an untouched ✓ on the next set shows and stores the
     older number. A target ends it.
   - **The server judges at the write,** every number stored as `typed`, and sets or clears the mark
     with the number. It never refuses for a far weight.
7. **Remove the weight** (L10): `removeWeight { clientId, profile, day, workout, prescription, slot,
weights }`, where `weights` lists the `{ set, value, unit }` the page shows in that column.
   - It takes those weights off the item's live and held sets. **If the column holds anything else by
     now, it answers `item_changed` and writes nothing.** A built-in or prescribed column, or an empty
     list, is `bad_value`. A cleared set is not touched, and the other column keeps its slot.
   - **The snapshot is the rows themselves,** soft-deleted, each with its number, unit, kind, basis,
     origin and mark. Two nullable columns join `entry_set_quantities` in chunk 7's migration (b):
     `removed_by_client_id` (uuid), Remove's id, replaced only by a later
     Remove; and `undo_open` (TRUE or NULL, as
     `no_copy` is).
   - It answers `{ ok: true, sets }`, and sets `entries.amended` on each entry it changes, so a late
     retry of that set's ✓ answers `applied: false` with the row as it is.
   - **How long it is kept:** as every hidden log row is, until the athlete or the group is erased
     (ADR 0008). It is in the full copy a person can ask for, and not in the export. `PRIV-3`'s purge of
     hidden rows must also name a removed weight under a live set.
8. **Undo, and changing a kind.**
   - `restoreWeight { clientId, profile, day, workout, prescription, removedBy }` brings Remove's rows
     back as they were, marks included, and sets `undo_open` to NULL. It answers `{ ok: true, sets }`.
   - **The next write that stores something on the item withdraws Undo, by setting `undo_open` to
     NULL:** a ✓, a Change, an un-tick, a re-tick, a kind change, another Remove, Clear day or Restore day,
     from any device (which rows it reads: decision 10). A replay, or a refused write, does not. Undo then answers `item_changed`: "Can’t put it
     back: this exercise changed since. It was 10 lb on sets 1–3."
   - `changeWeightKind { clientId, profile, day, workout, prescription, slot, from, to }` rewrites the
     kind, and the basis that goes with it, on that column's live, held and cleared weights that day.
     It answers `{ ok: true, kind }` and sets `amended` as Remove does. A built-in or prescribed column,
     or a kind the other column holds, is `bad_value`; a column that holds neither `from` nor `to` is
     `item_changed`.
   - All three check the open day, the workout and the item as Change does, with its words.
   - **One lock per athlete and day** (an `ADVISORY_LOCK` namespace), taken once the athlete is
     resolved in scope and before any set is read (Change reads its entry's day, locks, then reads
     again), by every write to that day's sets: a ✓ that adds a set can't slip past a Remove. Clear day and Restore day take it too. Each pair has a `db:concurrency` case.
9. **A prescribed weight states its basis and kind** (chunk 7, D1; R10). The workout's save carries both
   beside each mass, under decision 2's rule: `basis` is the number's own, so an untouched number keeps
   what it states, NULL included, and a typed one, the same number included, states the column's.
   - On an each column the builder shows an unstated number as "50 lb: both hands together, or each
     hand? Type what one hand holds."
   - The check on prescribed weights reads the stored basis in place of today's `null`, and a "keep it"
     answer names the basis it was given for. Both are optional keys, added when the columns exist.
10. **Replays.** Three rows join § Replay contract. The ✓ and Change keep theirs: a retried ✓ is never
    refilled, and a retried Change finds its own number.
    - **Remove:** its `removed_by_client_id`, looked for first. Still removed: the same answer, though
      Undo may be withdrawn. Restored since: `{ ok: true, applied: false, sets }`, `sets` being what the first call
      removed. Either way nothing is written, so a retry never takes a newer weight.
      This lookup, and the write that withdraws Undo (decision 8), read every weight under the item's
      entries that day, those of a hidden set or entry included: a ✓ on an un-ticked or cleared set
      stores a new set in its place, and the old one is hidden with the removed weight still under it
      _(chunk 7's plan, D8; the desk, 2026-12-24)_. **Stated limit:** a copy delivered after its Undo, a second Remove and that one's Undo finds no id, and removes again.
      A row that a later Remove took carries that Remove's id, so a retry of the first leaves it out,
      and `sets` can then be shorter than the first answer was.
    - **Restore:** rows under `removedBy` that are live again answer the same success; neither live nor
      open is `item_changed`. It reads the same rows as Remove's lookup, those of a hidden set or entry
      included, and a weight counts as live again when its own `deleted_at` is NULL, whatever hides its
      set: Remove, Undo, un-tick, ✓, then the first Undo once more is still the same success.
    - **Kind:** state. A column already at `to` answers the same.
11. **What the day read carries for each weight column** (R1, R3, R4), for the page and the fake: slot,
    unit, kind, basis; built in, prescribed or added; required or optional; the target with its own
    basis; last time's `{ value, unit, basis }`, given even where it may not fill; and the latest earlier
    reference with its day (today's come from the sets on the page, with their marks). Also, this athlete's only:
    - the slot, kind and unit that the day's cleared sets hold, so a new kind takes the free slot;
    - for ⋯ More weight, the kind last added to that movement, and each kind's latest earlier unmarked
      weight;
    - whether the movement is the household's own, for the refused 0's way back (rename it, then add a
      new item);
    - a bare amount for an extra of `weight_time` (a time) and `weight_distance` (a distance), and each
      picker option's load class and basis.
12. **An extra's weight** (K9's `weight?`): one optional `{ value, unit, basis }` in the item's built-in
    column, carried on the write, its answer, the day read and the export.
    - Without sets and an amount, or on an item with no built-in column, it is `bad_value`. A 0 is no
      weight. It is `typed` or absent: nothing fills it.
    - It gets no far-weight note, so no mark, and it is **never a source or a reference**, for L9 or for
      the check on prescribed weights. Nobody was asked about it, and a mistyped one would hide a real
      far weight. The cost: an exercise logged only as an extra gives its first program set no note.
13. **Two carried corrections.** A set un-ticked **before** Clear day stays held after it: Clear day
    hides only what was ticked (this completes § Delta 8, decision 2). And lane L's list gains
    `bodyweight-far-note.tsx`, `bodyweight-change.ts`, its test and `e2e/log-bodyweight.spec.ts`.
14. **Chunk 9 is about 18 screen PRs and 3 e2e PRs,** not 6 to 10: the plan's seventeen build PRs, and
    one for a split it allows. The contract owner's writer PRs come on top. The added ones are the maintainer's 2026-12-23 answers (the check on prescribed weights, the
    weighted extra) and the panel's splits.

**Vectors chunk 9 adds to the case table,** beside RG14 and RG27–RG31. Each takes its RG id in the PR
that registers it.

| Steps                                                                                                 | Expected                                                                 |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| An each-hand column; last time's 50 states nothing; no target; ✓ untouched                            | An empty field, then `weight_required`. Never 50                         |
| The same with a target of 50 that states nothing; last time's, the latest, is 25 each                 | `last` 25, with no line under the heading. Typing 50 fires the note      |
| An optional each-hand column; a target of 50 that states nothing; ✓ untouched                         | `weight_required`, never bodyweight. A typed 0 is bodyweight             |
| A `total` column; a target or last weight that states nothing; ✓ untouched                            | It fills, basis NULL                                                     |
| Last weights: 100 stating nothing, then 100 `total`; the library corrects to `each_hand`; ✓ untouched | `weight_required`: the latest decides                                    |
| Last time's weight in lb; the item now logs in kg; older kg weights exist; ✓ untouched, no target     | `weight_required`. Nothing is converted, and older days are not searched |
| The library corrects a basis between the page and a typed ✓                                           | The basis shown is stored                                                |
| Set 2 shows 50 `as set 1`; another device changes set 1 to 90; ✓ set 2                                | 50, `typed`                                                              |
| 200 kept past the note yesterday, 50 the day before; today, no target, ✓ untouched                    | `last` 50, and 50 is the reference                                       |
| A set stored as bodyweight on a column with a target; un-tick; ✓ unchanged                            | Bodyweight                                                               |
| A prescribed vest with no target, on push-ups; ✓ untouched                                            | No weight, and the set is logged                                         |
| Ankle weights of 2.5 on Monday; a vest of 20 on Wednesday, same slot                                  | No note: kinds differ                                                    |
| Remove a vest worn in sets 1 (marked) and 2 (un-ticked); Undo                                         | Both come back, set 1 marked, set 2 still un-ticked                      |
| Remove; its answer is lost; another device adds a new vest weight; Remove is retried                  | The first answer. The new weight stays                                   |
| Remove on one phone; an un-tick and a re-tick on another; Undo on the first                           | `item_changed`, and nothing is written                                   |
| Remove on a live set and an un-ticked one; ✓ the un-ticked one; Undo                                  | `item_changed`, and nothing is written                                   |
| Remove; Undo; un-tick; ✓; the first Remove is retried                                                 | `{ ok: true, applied: false, sets }`, and nothing is written             |
| Remove; Undo; un-tick; ✓; the first Undo is retried                                                   | the same success, and nothing is written                                 |
| A late 10 on a logged set; another device makes it 15; Undo of the 10                                 | `item_changed`. 15 stays                                                 |
| Sets with a vest; Clear day; add a backpack and ✓; Restore day                                        | Two columns, each with its own kind                                      |
| ✓ set 1 with a vest; Remove; the first ✓ is retried                                                   | `{ ok: true, applied: false }` with no weight                            |
| An extra with 500 lb today; tomorrow a program row of that movement, ✓ untouched, no other history    | `weight_required`: the extra is no source                                |

**Checked against [ADR 0010](../decisions/0010-api-transports.md).** One line conflicts: its Delta
2026-12-10 says nothing but the amend sets `entries.amended`. That ADR's § Delta 2026-12-24 (weight writes) amends it. The rest agrees:

- **§1:** the three new actions are logging writes. **§2:** every new key is optional or an answer's,
  and an old page never meets a new word (decision 2).
- **§5, "a confirmation keeps the value it showed":** adopted for weights now, compared by number
  instead of by a source revision; the revision stays the outbox's. A far weight is marked, never
  refused.
- **§5 and §6, replays:** each answer rests on a stored fact. Restore and the kind change carry a
  `clientId` nothing reads yet, as `removeExtra` does.

**Cross-lane impact.**

- **Chunk 7, migration (b)** gains `removed_by_client_id uuid NULL`, with a partial index, and
  `undo_open boolean NULL`, with its TRUE-or-NULL check. The id is minted on the device, so it also says
  when Remove was sent; nothing reads that. Its plan's D1 follows decision 6 on NULL.
- **Privacy documents** (their own lane's), with the first writer of each: the inventory lines for both
  columns, `basis` and `kind`; Remove as one more way a number is hidden and kept, and one more
  id a device mints, in the notice and the retention section; "last time", the kind and total-or-each among what a logged set keeps; the two new
  setters of `entries.amended`; an extra's weight; `no_copy` in the export, which stays out of it.
- **`isFarWeight` moves** to a module with no zod, beside `FAR_WEIGHT`, so the page can import it
  without the server's check. After #1198, which has that file open and **changes in no shape here**.
- **Every day writer** takes the lock and withdraws Undo: un-tick, re-tick, Clear day and Restore day too.
- **The export** labels a weight by its kind, and carries `kind` and `basis` from the first PR that
  stores one (chunk 7, D1).
- **Chunk 9:** R0 to R5, R10 and R18 are answered here.

**Unchanged:** L4, L6 and L7, L8's wording, L11's three writes, `FAR_WEIGHT`, the origins (K4), the
two-mass cap, and everything in G1a.

## Delta 2026-12-16 (10) — athletes are 13 or older, and a tick replaces the signed form

**Source.** The maintainer's decision of 2026-12-16 on who mat-plan is for. It answers § Delta 9's
items 2 and 5. Each changed body line is marked ⚠️ _Changed 2026-12-16, see § Delta 10._

_Roadmap alignment (2026-12-16): the tick is a statement an adult makes, not an age rule. Nothing is
allowed or refused by age, so `ID-1` item 5 holds. No birthday or age is stored, so O3 holds._

1. **mat-plan is a training log for anyone 13 or older.** Only adults (18 or older) hold accounts.
   An adult adds athletes, all 13 or older, and a known under-13 is never added. This holds from
   the first invite, for the invited family and the maintainer's own household alike.
2. **`kind` keeps its values, `kid` and `adult`,** and now means 13–17 or 18 or older. On screen the
   choice reads "13–17" or "18 or older". L17's weigh-in wording holds, now for a 13–17's profile.
3. **D18 becomes a tick.** At setup, and when another adult joins, each adult ticks "I'm 18 or
   older, and everyone I add will be 13 or older". Its version and time are stored per adult, in a
   shape decided by the plan of the PR that stores them. No signed form exists, so nothing is held in
   Google Drive, and § Delta 5's launch answer 3 is superseded. The tick's criteria (its wording
   version, its storage, setup and join) are written before the PRs that build it.
4. **Households created before the tick ships get no tick.** Today that is only the maintainer's
   own. The gap is recorded, not filled. _(maintainer, 2026-12-17)_ A second gap sits beside it: an
   adult attached to a household by the `household-claim` correction before the in-app join ships
   ticks nothing. They are not asked to tick at their first sign-in, and the claim is not refused.
   That gap closes when the join screen ships, because joiners tick there.
   _Amended 2026-12-18 (13+ PR 3, `a13m`; [plan](../plans/beta1-audience-13-plus-statement.md) D1
   and D5, decided 2026-12-17):_ it closes for every by-hand bind but one. Once the join screen
   ships, a second adult, a re-added member and an adult with a new Google account come in by a join
   admission and tick there. A restored household's owner is still bound by hand and has none on
   record, for good: the restore copies no membership, and no statement is copied from an old
   account. The notice names that case. The statement is stored as two nullable columns on
   `household_members` (migration `0037`); setup writes them since 13+ PR 5 (2026-12-23).
   _Amended 2026-12-23 (13+ PR 5, `a13t`; [plan](../plans/beta1-a13t-setup-tick.md) P1–P3), K13's setup
   contract:_ setup's input has a third required key, `audienceStatement`, the version id the adult
   ticked (`'v1'`), never its text. A missing or unlisted version is `invalid` at the edge. K13's
   outcome table gains one row: **a listed version that is not the current one answers
   `statement_outdated`**, and nothing is written. It is checked after the replay and member answers,
   so a retry across a wording change still gets its first answer, and before the admission, so the
   answer says nothing about it. It is a public word, never one of `SETUP_REFUSALS`; the screen
   answers it with a full load. Checked against
   [ADR 0010](../decisions/0010-api-transports.md): only the web client calls setup, and it deploys
   with the server, so no `/api/vN` is owed. **Cross-lane:** every fake and test body that sets up a
   household sends the new key (lane O's setup fake; RG10 and RG48 in the case table).
5. **Who confirms a deletion or a restore** _(maintainer, 2026-12-17)_. Any admin may ask for the
   household's deletion, and confirms their own request. An adult's deletion of their own profile
   is confirmed by that adult. A restore goes only to the admin who asked, by email to an address
   kept from the request until the restore point is deleted (the 7-day pause plus 7 days, about 14
   days), then deleted. That address is one new retained value: the notice and data inventory PR
   will list it, with its own line in the notice, and settle where it is held and who deletes it. Confirming happens signed in to
   the app (`DEL-1`). Until `DEL-1` ships, it is an email from the person's own sign-in address,
   confirmed by a reply from that same address. An under-13 athlete the operator learns of is erased
   through the existing erasure path, and the admin is told.
6. **On screen only,** a household is a "Group" and its owner an "Admin". The code, the tables and
   the `'owner'` role keep their names. Gate 2 is 3 to 5 groups.
7. **The privacy notice ships with the first invite** and is amended after a legal read. Nothing
   here claims the statement is legally sufficient.

- **The body:** D18; O4's new stores; O5's withdrawal runbook; § Where this sits (gate 2); § Out of
  scope's consent record; § Launch and rollback.
- **Unchanged:** every chunk and size; O3; L17 and its test; the family program's reads.

## Delta 2026-12-16 (9) — what Beta 1 builds after the invite, from `MANUAL-1`

**Source.** The maintainer's answers, 2026-12-16, to questions on which of
[`MANUAL-1`](./manual-1-what-is-still-done-by-hand.md)'s by-hand processes Beta 1 turns into the
app. Each answer was the one proposed. **Nothing in gate 1 changes:** no G1a criterion, chunk, shape
or size moves, and chunk 2w's admit correction (2w2) is built as approved. All the new work lands
after "Invite family 1"; the [milestone](../milestones/beta-1.md) holds its order and chart, and
which of it "Widen to 3–5" waits for. Each changed body line is marked
⚠️ _Changed 2026-12-16, see § Delta 9._

_Roadmap alignment (2026-12-16): advances `MANUAL-1` (rows A1, A3 to A5, B1, B2, D1, D2, E1),
`DEL-1` and `PURGE-1`. Joining relies on one household per person only inside the resolver (`ID-1`
item 3); a pending deletion is keyed on the household's or the profile's own id (items 3 and 4); no
age logic (item 5). Checked against the private roadmap: nothing to add here._

1. **The first family is admitted by the CLI.** 2w2 is built as approved (§ Delta 4, D7). After the
   invite and before the widening, an **operator Admit screen** replaces the CLI, in three PRs: the
   admit core re-hosted as a runtime module with the CLI as its wrapper; an operator gate (an
   allowlist of user ids plus step-up); the screen. Its privacy conditions: no household id in the
   operator's input, with a boundary test; "has an account" and "holds a join admission" collapse
   into one refusal; an inventory line for the allowlist; and a scrub test that a Clerk error
   carrying the address never reaches Sentry or the logs. `--recover`, `--fresh` and `--remove` stay
   on the CLI. Its plan adds the operator kind to ADR 0010 § 1.
2. **Deleting a household or an athlete is asked for in the app** (`DEL-1`), after the invite and
   before the widening, in seven PRs: the request, a 7-day pending state and Cancel. During the
   pause the household works normally, with a banner, and export keeps working. Only the adult who
   asked can cancel in the app; anyone else writes to the operator, who settles it; how a request
   is confirmed is § Delta 10 item 5. **The day-7 erase stays the
   operator's guarded `PRIV-3` run** in Beta 1; automating it is the Pilot's.
3. **The household can be renamed in Household settings** after the invite, and the name is shown
   there, in two PRs.
4. **The second adult joins in the app,** in the first free slot after the invite: G2's last slice
   moves earlier. It brings joining, revoking a pending invite and step-up on invite, with their
   privacy rules: join admissions in the household's erasure graph with a proof, deleted with their
   invitations by a deletion request, which also blocks new invites; their own purge rule; the
   notice's "never asks you to type an email address" changed; and the invitee told who holds
   their address and why. Joiners stay owners (D17), and removing a member stays a correction, one
   still to be written (`MANUAL-1` A4). Until the join ships, a co-parent is bound by
   `household-claim` (D17).
5. **Consent is superseded** by the 13+ direction, recorded in § Delta 10.
6. **`PURGE-1` leaves the invite's path.** Its PR 2, the waitlist half, is dropped; the entries from
   before the waitlist closed are cleared once by hand. PR 1, the scheduler, is built after the
   invite. Unused admissions follow option A: a reminder, and a person deletes.
7. **No ADR 0010 amendment now.** Each line lands with the PR that needs it.
8. **A stopgap retires with its replacement** (the CLI admit, `household-claim`, the operator-run
   erase, calendar reminders): `MANUAL-1` names each pair, and Beta 1's exit criteria check it.

- **The body:** D17; § Out of scope; § Delta 4's join admission and setup's reserved `joined`
  result (joiners are owners, not members).
- **Unchanged:** every G1 criterion, chunk and size; § Delta 4's admit correction.

## Delta 2026-12-11 (8) — the thin slice carries the live ✓'s origins and copy

**Source.** Chunk 2's plan ([beta1-g1-chunk-2-thin-slice.md](../plans/beta1-g1-chunk-2-thin-slice.md),
its panel's architecture lens). The chunk table already gives the thin slice "origin (L3), copy
forward (L4) and untick across a reload (L5)" (row 2), and the milestone's slice 1 gives it
"origins recomputed; the un-ticked read". § Delta 7 decision 3 and row 2w still named the live
writer's half 2w's. This block settles it for the thin slice; each changed body line is marked
⚠️ _Changed 2026-12-11, see § Delta 8._

_Roadmap alignment (2026-12-11): advances Beta 1's first gate. No shape, refusal word, check order
or constant changes; only which chunk builds the live half. `ID-1`'s keep-open items are untouched._

1. **The live ✓ and Change derive origins in chunk 2, not 2w.** `fillRowWithOrigins` with the held
   row and `rowCopy`, and `rowOrigins` on Change (owed line P80), and the day read's `logged.origins`
   and `unticked` (P78) are chunk 2's three PRs. Row 2w keeps "origins recomputed (L3)" for the
   writers it builds (the extras); `entries.amended` and the `applied: false` replay (P79, RG37)
   stay 2w's.
2. **A held row is an un-tick's, never a cleared day's.** The read lists `unticked`, and the ✓
   keeps a held origin, only for a hidden entry with no `hide_reason`. A day cleared with "Clear
   day" (`hide_reason = 'clear_day'`) comes back through its own Restore; its rows open empty after a
   reload, and a ✓ over one revives it with origins worked out as for a new ✓. L5 covers an
   un-tick, as it says.

## Delta 2026-12-10 (7) — what the freeze left owed: "amended since" as a stored fact, and L5's held unit

**Source.** Two rulings the freeze (§ Delta 6) was sequenced to carry, which reached `main` only
after it: chunk 0 PR 13 (#962) merged after PR 11 (#960), so its review's findings that were owed
to "PR 11's Delta" land here instead, with an ownership line and the freeze's commit from the same review, and the
answers to the chunk 3a plan's questions that the spec owes (the desk, 2026-12-10). "§ Delta 7"
is this block; each changed body line is marked ⚠️ _Changed 2026-12-10, see § Delta 7._

_Roadmap alignment (2026-12-10): advances Beta 1's first gate after Gate A. It adds no shape, no
refusal word and no constant. Decision 1 names a column that migration (a) adds (decision 10);
the privacy inventory gains its line with that migration, as every column's does.
`ID-1`'s keep-open items are untouched._

**Decisions**, each already taken; this block is where the spec says them.

1. **"Amended since" is a stored fact: a flag, `entries.amended`, TRUE or NULL**
   (`CHECK (amended)`, as `no_copy` is; maintainer, through the board, 2026-12-09, made a flag
   2026-12-10; refines § Delta 6 decision 15). The row amend (`amendRow`) sets it TRUE on every
   amend it accepts, one that changes no value included (the writer writes every accepted amend,
   and the fake marks each), and nothing else sets it: it stays NULL on bodyweight and practice
   entries, and G1b's L10 ("Remove the weight" rewrites logged values) answers its own replays in
   G1b's Delta (§ Delta 11: Remove and a kind change set it too). The revive clears it (sets it to NULL) in its own write, never in the un-hide that
   a re-tick shares with it, so an un-tick and a re-tick never touch it. A replay of a ✓ under the
   entry's **current** `clientId`, after the checks that run before the replay lookup today (the
   athlete's open day, `closed_day` past it; the held entry's own workout, prescription and set,
   else `not_found`), answers `own_hidden` while the entry is hidden; while it is live,
   `{ ok: true, applied: false }` with the stored row in `values` when `amended` is TRUE,
   and the identical first answer otherwise. The first ✓ writes an entry's `clientId` and only a
   revive replaces it, so "amended since this ✓" means since the first ✓ or the latest reviving
   ✓. **No time is stored:** nothing reads one, and ADR 0010 §5's last-writer-wins needs its own
   client-timestamp column. Until the column exists, the preview's day fake keeps a per-entry
   flag, set by its amend and cleared by its revive (chunk 0 PR 13, P79). An amend A → B → A sets
   it, as does an amend to the same value: "amended" is the act, not a value comparison. Traced
   cases: ✓ → amend → replay answers `applied: false`; ✓ → un-tick → re-tick → replay, the
   identical answer; ✓ → amend → un-tick → re-tick → replay, `applied: false`; ✓ → amend →
   un-tick → revive → replay of the reviving ✓, the identical answer. (Timestamps were weighed and
   left: a revive's time against an amend's has a clock-ordering gap, and no reader needs the
   instant; a flag carries the same answer with less data about a minor.) RG20 holds the first
   answer when the copy source changes; RG37
   holds `applied: false` when the retried row itself is amended.
2. **L5 excepts a held quantity whose unit the item no longer has** (#962, accepted
   "Prototype: differs", maintainer through the board 2026-12-09). The prescription's unit can
   change after an un-tick. A ✓ over that un-ticked row then leaves the held quantity out, since
   the writer refuses a unit other than the item's (`bad_value`), and takes what a new ✓ would:
   the prescription's, in the item's unit, origin `prescribed`, or `bad_value` where it has none. Every other held number keeps
   L5's rule. Lane L's field does not show the held number as if it will be stored. § Delta 11, decision 3, adds a held
   weight whose basis no longer fits, and what a weight takes instead.
3. **In G1a, a ✓ has two fill sources and one kept origin.** `rowWriteSchema`'s docblock said
   "the prescription's" only. A number the ✓ leaves out is filled in L2's order (§ Delta 1): reps
   from the nearest earlier logged set, origin `copied`, unless they equal what the field would
   show anyway (then the base) or that set is marked never-copy (then the rest of the list); else
   the prescription's, `prescribed`; for a number left out, `bad_value` where no source has one.
   G1a copies no quantity (L4). On a row carrying `unticked`, the client sends the held numbers:
   one sent unchanged keeps its held origin (L5), a changed one is `typed`; one left out is filled
   as above, never from the held row. The derivation is the shared origin helper's
   (`fillRowWithOrigins`), which the preview's fake calls now and chunk 2's writer will call. `copied`
   joined the helper in #1009 (`rowCopy`, the equal case included); the live writer's half is
   chunk 2's (owed line P80) ⚠️ _Changed 2026-12-11, see § Delta 8._ **G1b's weights** follow the rest of L2's
   list (a copied weight, the target, last time's, bodyweight, or none), which G1b's Delta states
   for the writer. The docblock now says so.
4. **The shared e2e and tooling helpers that import lane names are the contract owner's** (#962
   review): `e2e/steps.ts` and `e2e/contexts.ts` (the shared step and context helpers), the two
   shared specs that read the picker's words (`movement-picker.a11y.spec.ts`,
   `sheet-csp.spec.ts`) and `scripts/screenshot-ephemeral.ts`. A lane's new step lives in its own
   spec or a step module on its own list. A lane that renames an export one of them imports keeps
   the old name as an alias in its PR, so `quality` stays green; the contract owner's follow-up
   moves the importer and drops the alias. The milestone's shared-files table and this file's
   frontmatter comment name them.
5. **The freeze is at `3deb7854`, #962's merge.** The freeze table's checks 1 (the cold dry run)
   and 3 (lane L's inventory) closed with #962, which merged after #960; Gate A passed there
   ([program-contract.md → The freeze](../features/program-contract.md)). Migration (a)'s PR
   (#974) opened before it and merged `main` in after it, so it contains the frozen commit.
6. **L13's 8% note has no server action** (desk, 2026-12-10, under the maintainer's delegation;
   the chunk 3a plan's question). It is a soft note, which never becomes a late refusal (§ Delta 2;
   ADR 0010's § Delta 2026-11-30, §5's rule 2), so the screen shows it against the existing
   weigh-in write and no writer re-checks it. Chunk 2w's "the 8% note's action (L13)" is retired.
   Showing it on a Change of today's weigh-in, if wanted, is an integration request to the contract
   owner, not a shape.
7. **Two stale lines in the body are corrected.** L6's #845 merged on 2026-11-30 (`b3f7bb4c`), so
   L6 is no longer a stated gap and § Before lanes start's item 8 is met; L14 shipped in #887
   (2026-12-03) and leaves chunk 3a's list.
8. **Lane L's list gains `apps/web/e2e/bodyweight-receipt.spec.ts`:** seat 2's weigh-in e2e
   extends it rather than adding a file.
9. **L7's first sentence is tested with chunk 9** (the desk, 2026-12-10, the chunk 3a panel's
   question): ⋯ More stays hidden in G1a, where it has no action yet (its actions are G1b's and
   G2's), as the prototype shows it only where it has one. The rest of L7 is G1a's.

10. **`amended` lands in migration (a)** (#974; the desk, 2026-12-10, `contract-shapes-8`,
    Fable-approved under the maintainer's delegation, Codex concurring; the flag's shape the
    maintainer's, 2026-12-10): a nullable boolean with `CHECK (amended)`, no default, no backfill,
    in the same file and PR. A column on `entries` carries the chunk 1 plan's
    deploy-order window (a build served before the apply fails every logging insert with `42703`),
    which (a)'s header and its manual promotion already cover. This PR merges first; #974 then
    removes the owed line this PR adds. RG37's own capability joins its `requires` no later than the PR that flips
    `stored-value-origins` (the 2w owed line).
11. **The starter's athlete** (the desk, 2026-12-10, `contract-shapes-9`, Fable-approved under the
    maintainer's delegation). "Put them on it" stays in G1a. Lane O declares an optional,
    serialisable `athletePublicId?` on its own starter screen at O-8. The contract owner extends the
    arrival note (`lib/arrival.ts`) with an optional athlete as crossing 2's **fixture step, before
    lane P builds**, keeping `takeArrival`'s string return; that PR names the accessor
    lane P reads the athlete through, and its order against `takeArrival`'s take-once. Lane P treats the id as untrusted: it
    matches it against the page's own candidates, else shows today's sheet; expiry and a reload fall
    back the same way. "Open your copy" notes the arrival too. No athlete id goes in a URL. The
    milestone's crossing 2 gains these steps. _Done 2026-12-11 (#1027):_ `noteArrival`'s options
    carry `athletePublicId?`, and lane P reads it with `takeArrivalAthlete`, a take of its own:
    neither take clears the other half, so the two may run in either order, and a new note
    replaces both.

**Cross-lane impact** (the freeze's rule for a change after the frozen commit). No shape, word,
fixture, named result or fake answer changes. Lane L: decision 2 (its ✓ over an un-ticked row
with a changed unit; owed line), decisions 6–9 (its list and chunk 3a's). Lanes L, P and O:
decision 4 (a rename of an export a shared helper imports keeps an alias). Lanes O and P:
decision 11. Chunk 2w: decisions 1, 3 and 6. The migration queue: decision 10.

**What changed, and where:**

- **Replay contract:** the ✓ row names `entries.amended` and RG37 (decision 1).
- **The body:** L5 (decision 2); L6, § Delta 1's L6 line and § Before lanes start's item 8
  (decision 7); L7 (decision 9).
- **Chunks:** 2w's writers lose L13's action (decision 6); 3a's list loses L14 (decision 7).
- **The frontmatter:** lane L's list (decision 8); the comment naming the contract owner's files
  (decision 4).
- **Outside this file:** ADR 0010's § Delta 2026-12-10 and its §5 ✓ row (decision 1);
  `rowWriteSchema`'s and `rowResultSchema`'s docblocks (decisions 1 and 3); the milestone's
  shared-files table (decision 4), its lane L rows (decision 8), slice 4's row (decisions 6 and 7) and crossing 2 (decision 11); the freeze table's rows 1, 3, 4 and 6 (decisions 1 and 5); `owed.test.ts` loses the line this
  Delta discharges, gains one and amends one. The schedule chart's edits (the freeze bars, chunk 0's count,
  the started lanes, the bars after Gate A) are the chart's own upkeep, not this Delta's.
- **Unchanged:** every shape, refusal word and constant, and the migration letters: the column
  joins letter (a) (decision 10).

## Delta 2026-12-09 (6) — the contract freeze: chunk 0's rulings, and Gate A without a board file

**Source.** Chunk 0's PR 11, the freeze ([chunk 0 plan § PR 11](../plans/beta1-g1-chunk-0-contract.md#pr-11--0e-i-and-0f--ownership-the-docs-fixes-and-the-freeze-docs-only)),
which carries the rulings its refresh plans owed to this spec, each answered by the maintainer
through the board between 2026-12-03 and 2026-12-07, and the freeze's own checks. "§ Delta 6" is
this block. Its changes are edited in place, and each changed body line is marked ⚠️ _Changed
2026-12-09, see § Delta 6._

_Roadmap alignment (2026-12-09): advances Beta 1's first gate to Gate A. It adds no shape and stores
nothing: every item below states what chunk 0 built or what the maintainer ruled. ADR 0010 was
re-read against the frozen shapes (§ ADR 0010's lines, below). `ID-1`'s keep-open items are untouched._

**Decisions**, each already taken; this block is where the spec says them.

1. **The board is not a repo file** (chunk 0 plan § Refresh · PR 10, P65). Gate A's "the board file
   in place" becomes: the order book, the questions and the dry run's working lists are kept on the
   project's board, outside the repo; **what code reads is in the repo**: the per-lane number blocks
   in `packages/shared/src/program/fixtures/lanes.ts` (a block per lane seat and per contract track, not lanes L, P and O alone), the
   regression register (`apps/web/test/case-table/register.ts`) and the pending-screen marker. The
   freeze itself is recorded in [program-contract.md](../features/program-contract.md).
2. **A pending screen marks itself** (P68). The guard refuses an import of any file carrying a
   `// pending-screen:` line above its first import, from a file outside the preview route that is
   not itself marked; there is no list of pending screens.
   A screen drops its marker in the PR that passes its Gate B.
3. **The register names every live RG id; an action case exists only once its capabilities are
   real** (P69). § Chunks' "registered as a case, pending and with no steps" becomes "registered in
   `register.ts`: an action entry against the writer capabilities it needs, its case landing with
   the writer PR that flips the last of them; a component or correction entry against its owner's
   test, with no capability".
4. **A move is answered in eight steps** (chunk 0 plan P23, as #913 built it):
   (1) a transport's `not_found` or `retry`; (2) `invalid` for the input's shape; (3) `not_found` for
   an athlete or workout the caller's household does not hold (ownership only); (4) the replay
   lookup by `clientId`; (5) `invalid` past the horizon, today + `MOVE_AHEAD_DAYS`, **after** the
   replay lookup so a retry from a device a day behind still gets its receipt; (6) `not_found` when
   no occurrence exists on `firstDueDay`; (7) a move to the day the occurrence is already on: a
   success that writes nothing; (8) P2's words in P2's order. `PROGRAM_REFUSALS`' docblock
   (`packages/shared/src/program/actions.ts`) is the one copy; P2 points at it.
5. **A move to a day outside the athlete's assignment answers `not_scheduled`**, checked where P2's
   order has it, and Move back follows the same rule (maintainer, 2026-12-05; P56).
6. **For Change days' effective day, a live or an un-ticked set counts as "logged today"**, as a
   move's `started` counts it (maintainer, 2026-12-05; P57). Counted live only, a ✓ then an un-tick
   would move `from` back to today after a weekday was added from tomorrow.
7. **Change days' replay, four bounds** (maintainer, 2026-12-03 and 2026-12-04; pinned beside RG22):
   (a) the replay lookup reads soft-deleted weekday rows for both stamps, so a replay of an add
   dropped the same day never re-adds it; (b) **a change recognised by a surviving stamp never
   writes again.** Where its `from` cannot be rebuilt (every row it touched was soft-deleted), it
   answers the replay's own effective day as `from`; (c) `added` and `dropped` hold what the
   surviving stamps show, so a replay after the 48-hour purge may answer a smaller success; (d) one
   `already_on_day` refuses the whole Change days, and no weekday row is written.
   `changeDaysResultSchema.from` stays required. No column is added to migration (b).
8. **An unchanged Change days from a device a day behind is a no-op** (#941's accepted difference 4;
   P57): a save of the set in effect on its `from` writes nothing and answers success, even when
   another device dropped a weekday from a later day. It never undoes that change.
9. **#941's other accepted differences** (maintainer, 2026-12-07), which the lanes build to:
   "Moved to …" entries follow the day's home order; a retried move home answers its original
   receipt; Change days answers `not_found` for an archived athlete, a hidden program, or an athlete
   not on it; a moved occurrence is listed once. And #938's: a workout moved onto a day shows that
   day's slot label when it has a slot on that weekday, and none otherwise.
10. **Move day reads one per-athlete list** (maintainer, 2026-12-04; #923): `occurrencesSchema`, a
    list of `occurrenceSchema` entries, as `occurrences` on `DayPlan` (the days Move day opens from)
    and on each `ProgramView` athlete. **What it lists** (`movableOccurrences`, `dueness.ts`): every
    occurrence on a day up to today + `MOVE_AHEAD_DAYS` that sits on or after today −
    `MISSED_MOVE_WINDOW_DAYS`, **or was first due on or after it** (one pulled earlier than home and
    missed can sit before that day); a past day's started one is left out. Each entry carries its
    program and workout names, its first due day, the day it sits on, `started` when a set of it is
    logged there, and on a moved one its `fromDay`, `reason` and `canMoveBack`. It is the read for
    P3's missed-workout sheet and for Move day on the program page. **Both toasts decide Move back
    the same way:** a move home's from `canMoveBack` on the re-read entry with the request's
    workout and first due day whose `fromDay` and day are the receipt's; a plain move's from the
    receipt's `fromDay`.
11. **A move's wire key cannot tell two assignments apart** (#941's re-check). `(workout,
firstDueDay)` names a moved occurrence of an ended assignment and a new assignment's occurrence
    of the same day the same way. The read lists only the one a request names, so a day's `moved`
    entry can still carry the ended one's key; the resolver alone could list both, which
    `occurrencesSchema` refuses. A stated limit at G1: an athlete taken off a program and put back
    on it the same week, with a move standing across the gap.
12. **The copy** (maintainer, 2026-12-04; chunk 0 plan § Refresh · PR 9): chunk 0 keys only this
    spec's quotes and L17's lines; each screen PR moves its own prototype strings into its lane's
    copy module; `apps/web/lib/constants.ts` is integration-only after Gate A. **`isChildProfile`
    waits** for the first string that differs by profile kind: G1a's weigh-in lines are the same for
    every profile, and L17 holds through `CHILD_WEIGH_IN_EXCLUDED_WORDS` and its `kid`-fixture test.
    P4's old-day line is "{workout} moved to {day}", the reason only when given, its `{day}`
    `formatDayShort`'s; a weigh-in's last-time day is `lastTimeWhen`'s ("Tue", "Nov 3"). L15's unit
    is "s".
13. **"Not linked yet" names O1's outcome only.** The screen keeps "Nothing is linked to this
    account." (no "yet": the wrong-account case never resolves by waiting), and its last line points
    at the privacy notice's address, never at replying to the invitation.
14. **Setup answers `not_found` for a `clientId` another household's setup used**, from an adult who
    is not a member and holds a valid create admission: nothing written, the admission still unused
    (chunk 0 plan § Amendment 2026-12-03; ADR 0010 §6). The screen never resends that `clientId`.
15. **A replayed ✓ whose row was amended since answers `{ ok: true, applied: false }` with the
    current row in `values`**, the frozen `rowResultSchema`'s key (chunk 0 plan P11). The replay
    table's `current` and RG37's said otherwise; a stripping schema would drop `current`.
16. **Chunk 0 merged as sixteen PRs**, PR 11 included: twelve numbered PRs, with PR 6 cut in two
    (#902, #903), PR 7 (#931, #938), PR 8 (#941, #946) and PR 9 (#915, #917), and PR 12 (#923) the
    movable-occurrences read.

**ADR 0010's lines** (the freeze's item 5; the ADR's own Delta records them): `not_linked` is a word
about the caller, answered on the web only (§1), whose native counterpart is `GET /api/v1/me`'s
membership state (§3); the ADR's setup table becomes a pointer to K13; a generated contract
document publishes `reason` as an open string, so a client meeting a new word treats it as a
generic failure (§2); and the contract accepts any UUID version, while clients mint v7 (§6).

**What changed, and where:**

- **Lanes, Gate A:** its fourth line, and the old-items table's rows 5 and 7 (decision 1); the
  pending guard's last line (decision 2).
- **Chunks:** 0e's "the board file" and its register line (decisions 1 and 3); chunk 0's PR count
  (decision 16).
- **Replay contract:** the ✓ row (decision 15); the `changeDays` row and the stated limits
  (decisions 7 and 8).
- **Changed shapes, K13:** the outcome table's `not_found` row (decision 14).
- **The register:** RG22 gains bounds (a)–(d) (decision 7); RG37's answer (decision 15).
- **The body:** P1's refusal word and K12's `not_scheduled` (decision 5); P2's order, its
  outside-the-assignment rule (decisions 4 and 5) and its toast (decision 10); the move-home rule's
  `cleared_at`; O's "not linked yet" lines (decision 13); the superseded "Lanes start" list and the
  copy-deck row; the Change days rule's "logged today" (decision 6); P4's line, L15's unit and its
  test vector (decision 12); L17's "How it is keyed" and § Delta 2's item 5 (decision 12); O1's copy (decision
  13).
- **The frontmatter:** `apps/web/lib/constants.ts` joins the files no lane owns (decision 12).
- **Unchanged:** every shape, refusal word and constant, and the migration letters.

## Delta 2026-12-01 (5) — chunk 1's merged letters, and five launch answers

**Source.** Chunk 1's reviewed migration plan
([#880](https://github.com/ralamode/mat-plan/pull/880),
[beta1-g1-chunk-1-migrations.md](../plans/beta1-g1-chunk-1-migrations.md)),
and the maintainer's answers of 2026-12-01. "§ Delta 5" is this block. Its changes are edited
in place, and each changed body row is marked ⚠️ _Changed 2026-12-01, see § Delta 5._

_Roadmap alignment (2026-12-01): advances Beta 1's first gate; the merged migration letters shorten chunk 1, and the five launch answers settle G1's remaining launch details. `INVITE-1` and G2's in-app invites stay as settled in § Delta 4. Checked against the private roadmap; nothing to add here._

**Decisions** (2026-12-01):

1. **The new weekday key and the old key's removal are one PR, (h)–(i).** Nothing reads
   or targets the old key, and (g) has validated the CHECK requiring `effective_from` before
   this migration runs. The new key is created first, then the old one is dropped, in the same
   transaction. Once a weekday has been added back, a closed row and an open row can share that
   weekday. The old key then cannot be re-created. Recovery is fix-forward.
2. **The extension and the EXCLUDE are one PR, (l)–(m), if the EXCLUDE is adopted.**
   `CREATE EXTENSION btree_gist` runs before the EXCLUDE in the same migration. An EXCLUDE
   has no `NOT VALID` step, so splitting the two buys nothing. The probe and the fallback
   in K7 still hold.
3. **Chunk 1 is 10 PRs; 11 if the EXCLUDE is adopted.** One migration remains unapplied
   at most. The NOT VALID constraints and their VALIDATE steps remain separate migrations
   in separate PRs.
4. **Deploy order and windows** (maintainer, 2026-12-01). AGENTS.md requires an additive migration
   to apply before the app that needs it deploys, but a merge both starts `migrate.yml` and starts
   a Vercel production build, and nothing orders the two. The new build's inserts name every
   column, so if it is served first they fail with `42703`. **So (a), (b) and (e) deploy behind a
   manual promotion gate:** the maintainer turns off automatic production promotion before the
   merge and promotes the build only once the apply is confirmed (three manual promotions in
   all), and they still merge outside logging hours. (f), (h)–(i), (j) and (l)–(m) merge outside
   logging hours, with
   `lock_timeout = '2s'`, because they take `ACCESS EXCLUSIVE` on tables the day page reads
   or logging writes.
   **After (f), an old deployment is an accepted exception** (maintainer, 2026-12-01): a request
   that still reaches an older build's `putOn` is refused with `23514`, reported, and recovered by
   a reload. It is a refused write, never a wrong row.
5. **The household-delete runbook's admissions row moves from (d) to (c).** (d) still
   adds `admissions` to `HOUSEHOLD_GRAPH`, but edits no household-delete runbook.
   (c) already edits that runbook's step table, and adds the admissions row there.
6. **K7's range CHECK raises `23514`, not `22000`.** `22000` is what the `daterange()`
   constructor raises for a reversed range. The CHECK refuses that range before the
   constructor is reached.
7. **ADR 0010 §5's last-write-wins rule on a client timestamp does not apply to
   `workout_moves` or `admissions`.** A move is an append-only fact keyed by its
   `change_id`, and an admission is a server-side record written by the maintainer's
   command.
8. **(f) runs in one transaction, in this order:** lock the table, add the NOT VALID CHECK, re-run
   the backfill, then assert that no NULL remains. Adding the CHECK first closes the gap in which
   an insert could land a NULL after the backfill.

**Launch answers** (maintainer, 2026-12-01):

1. **Feedback and consent withdrawal go to the same address:** the one in the privacy
   notice's "Asking for anything" section. Neither goes to the public repo's issues
   or to a reply to the invitation.
2. **Waitlist retention.** An entry is removed when its invitation is sent. Entries
   still waiting are removed every 30 days.
3. **One signed consent form per household, not per child.** The form must still
   come back before any child is added, and is held off-app as D18 states. ⚠️ _Superseded
   2026-12-16, see § Delta 10:_ no signed form exists; each adult ticks a 13+ statement instead.
4. **Setup prefills the household name as "Home".** The person can change it before
   submitting setup (O1).
5. **The withdrawn-movement runbook states the gap plainly:** a movement cannot yet
   be withdrawn from the catalog in-app. A backlog row covers that work after
   the invite.

**What changed, and where:**

- **§ Delta 1 → ADR 0010:** §5's last-write-wins rule does not apply to the two new tables.
- **Changed shapes, K7:** the range CHECK's error code, the merged weekday-key migration,
  and the merged extension and EXCLUDE migration.
- **Chunks:** chunk 1's letter list, PR count, (f)'s order, deploy windows, erasure runbook
  ownership, and the table of migration letters named elsewhere; G1a's size in § Chunks, in order
  (about 43 to 55), with chunk 1's cell in its table and § Delta 1's sizing line; Gate B's Change
  days line, which now names (h)–(i); K7's row, where the old key now drops in (h)–(i).
- **The body:** D18's consent form, O1's household-name prefill, and O5's feedback,
  consent withdrawal, waitlist retention and withdrawn-movement checklist items.
- **Unchanged:** the remaining product scope, regression register, and the separate
  NOT VALID and VALIDATE migrations.

## Delta 2026-12-01 (4) — one-step admission, and joining a household reserved

**Source.** The maintainer, 2026-12-01: signing in to a new account should create a household, and
the contract should account for a later stage where an email is invited to a household and joins
it. "§ Delta 4" is this block. Its changes are edited in place, in § Delta 1 and in the body, and
each changed body row is marked ⚠️ _Changed 2026-12-01, see § Delta 4_.

_Roadmap alignment (2026-12-01): keeps `INVITE-1` and G2's in-app invites open (joining is reserved,
not built), and keeps `ID-1`'s keep-open item 3 (a second membership stays `ID-1`'s). It advances
nothing else. Checked against the private roadmap; nothing to add here._

**Decisions** (maintainer, 2026-12-01):

1. **Signing in to a new account creates a household.** For an admitted email, the first sign-in
   leads straight to setup, and setup ends with the household made.
2. **A later stage invites an email to a household, and that person joins it.** G1 doesn't build
   it, and nothing G1 builds may rule it out.

**Contract-owner decisions, listed for the maintainer's sight:**

- **The admission stays the gate.** Decision 1 holds for an **admitted** email only. It is not open
  sign-up: production runs Clerk's `Waitlist` mode, the server can't read Clerk's access mode, and
  so the server checks an admission before it makes anything (K13). An email with no admission
  creates nothing and lands on the "not linked yet" outcome (O1). ⚠️ _Changed 2026-12-09, see § Delta 6._
- **Setup stays a screen.** The household is made when setup is submitted, after the privacy notice
  and the household name, not silently at sign-in (O1).
- **One step for the maintainer.** The guarded admit correction also creates the Clerk invitation
  for that email, through Clerk's Backend API. The maintainer runs one command, and no separate
  dashboard invite is needed.
  - **Order on `--apply`:** the invitation first, then the admission row. If Clerk refuses, nothing
    is written (RG49).
  - **What Clerk answers decides what is written,** by K13's five-row outcome table (RG49, RG50).
    Only a created invitation, or a matching pending one that is confirmed usable, lets the
    admission write. There is no blanket `ignoreExisting: true`.
  - **A repeated admit is bounded** (K13): a standing create admission is returned unchanged, a
    consumed or expired one is never silently re-authorized, and two runs can't leave two live
    create admissions for one email. No email history is kept to do it.
  - **Nothing from Clerk is printed or logged raw:** no error text, invitation URL, email or
    response body.
  - **A dry run sends nothing to Clerk.**
  - **What it sends to Clerk:** the email, and nothing else. Clerk already holds that email for
    any dashboard invite, so no new category leaves, and no new processor is added. The
    admit-correction PR updates the invitee line in `docs/privacy/data-inventory.md` to say the
    correction is what sends it.
  - **It stays inside assumption A3:** the Backend API only, with no dashboard-set claim. A5 is its
    own assumption.
- **Joining a household is reserved, by state, with no new column.**
  - **A create admission** is unused with `household_id` NULL. G1 builds it.
  - **A join admission** is issued with `household_id` already set: join that household as a
    member. `INVITE-1` and G2's in-app invites own it; G1 doesn't build it.
  - **At G1:** the admit correction never sets `household_id` at issue. `setupHousehold` uses only
    a create admission, and answers a join admission with the same "not linked yet" outcome, writing
    nothing (RG48). The screen resolver and the writer apply one shared eligibility predicate, so a
    join admission never reaches setup. Migration (d) adds no CHECK that forbids a `household_id`
    on an unused row.
  - **Setup's outcome table gains a reserved `joined` row,** and the result schema carries
    `joined` as an optional field no G1 writer sets, so the row arrives later without a break.
  - **Reads don't foreclose it:** a reader that decides which screen a signed-in adult lands on
    treats a state it doesn't recognise as "not linked yet".
- **`ID-1`, keep-open item 3.** A join for a login with no membership inserts one membership, so
  `uq_household_members_clerk_user` keeps its meaning and its definition. A join for a login that
  already holds a membership is a second membership, which that index refuses today. Lifting that is
  `ID-1`'s, not an invite's. So the two don't conflict, and "one household per person" stays a G1
  rule, not the model.

**Who carries it** (named here; chunk 0's plan is not edited by this Delta):

- **Chunk 0's PR 3 (0a-iii, setup's shapes)** reserves `joined` in the result schema.
- **Chunk 0's PR 10** extends the regression register through RG50: 40 live entries. This adds no PR
  to chunk 0's eleven.
- **RG48** is activated with setup's real implementation.
- **RG49 and RG50 are correction-layer cases.** They are activated with the admit correction, and
  their steps run against its own seam, with Clerk faked, not on the server-action case table.
- **The admit correction (chunk 2w, the contract owner)** gains the Clerk invitation step.
- **Lane O's copy for the "not linked yet" outcome (O1)** is also true of an adult who holds only a join admission. ⚠️ _Changed 2026-12-09, see § Delta 6._

**Prerequisites of the admit correction's plan.** It is not approved without an answer to each:

- where the Clerk call lives, since a correction is a `packages/db` script and has called no third
  party before. The security and privacy lenses read it;
- invitation retention, revocation and cleanup: what the purge mode does to a pending invitation,
  and what removes an invitation whose admission was never written, so Clerk doesn't hold an email
  longer than the admission did;
- the SDK methods and error codes behind each row of K13's Clerk outcome table (A5).

**What changed, and where:**

- **§ Delta 1 → What blocks the freeze:** one row added (`joined`).
- **§ Replay contract:** the `setupHousehold` row.
- **Changed shapes, K13:** the gate, the two kinds, the reserved `joined` row, the correction's
  Clerk step with its outcome table, and what a repeated admit does.
- **Changed criteria:** O1 and O4.
- **The register:** RG48, RG49 and RG50 are new, and it now runs to RG50.
- **Chunks:** chunk 1's (d) line, which also names the one-live-create-admission key.
- **The body:** the status line; D17; K13's row; O1; chunk 2w's row; Assumptions (A5).
- **Unchanged:** every size. The invitation step rides in the admit correction's PR.

## Delta 2026-11-30 (3) — the lanes' file lists, after the slicing

**Source.** The vertical slicing
([beta-1.md → Lanes for Beta 1](../milestones/beta-1.md#lanes-for-beta-1-vertical-slicing)) ran
`docs/parallel-work.md`'s gate 1 against `main` at `64c7b73c`. It keeps lanes L, P and O as this
spec has them. It found lane L's list three files short, and the lanes' e2e files in no list.
"§ Delta 3" is this block. _Proposed in the slicing's PR and not yet signed off; the maintainer's
merge of that PR is its sign-off. It was read with the slicing by one architecture lens and one
external reviewer, not by a panel._

_Added 2026-12-01:_ `lane-o-onboarding-and-ops` gains `apps/web/e2e/onboarding.spec.ts` and
`apps/web/e2e/onboarding.a11y.spec.ts`, lane O's e2e over the live setup screen (its plan's O-7, found by an
overflow review of that plan). The seam that gives its signed-in session an admission stays the
contract owner's.

_Added 2026-12-03:_ `lane-l-logging-ui` gains `apps/web/e2e/day-navigation.spec.ts`, which L14
extended (#887), so lane L's second seat may change it (board, 2026-12-01). The contract owner's
comment names `setup-shapes.ts`, `soft-notes.ts` and `values.ts`, the files chunk 0 PR 3 adds to
its list.

**What changed: six paths in the frontmatter, and nothing else.** #855 merged after this spec was
written, and it split the day nav. `day-nav.tsx`, which is lane L's, now imports `day-nav-live.tsx`
and `day-arrow.ts`, and `day-nav-live.test.tsx` covers them. L14's Today control is a change to the
day nav, and the day nav's focus and announcements (L16) now live in those files. So
`lane-l-logging-ui` gains the three. No guide owns them.

The other three are e2e files. `day-page.md` owns `apps/web/e2e/day-page.spec.ts` and
`program-builder.md` owns the two `program-builder*` specs, so each already owed a lane's guide while
sitting in no lane's list. Lane L's list gains the first and lane P's the other two, so the lane
that proves a live screen owns the file it proves it in. The contract owner's real-only cases go in
spec files of their own. Each lane still reaches its one guide alone, and `pnpm guides:check` stays
green.

**Unchanged.** Every criterion, shape, chunk and size; lanes P and O; and § Lanes' table, which
already says "the bodyweight and day-nav files".

**Recorded in the slicing, not here,** because none of it changes this spec: the order of G1a's
slices and the rule that closes one, lane L's two seats, every builder's file list, the handoffs
where a feature crosses two lanes, and which of today's threads takes each seat. One gap the
slicing found in § Lanes' table is left for the cold dry run: lane L calls `moveWorkout` for Move
back, and its Reads column names no move shape.

## Delta 2026-11-30 (2) — the alignment pass

**Source.** A read of the merged contract against the roadmap's later rows: `MOT-1`, `ID-1`, `API-1`
and v1.5's outbox, the v2 engine, `DASH-1`, `TIMER-1`, `IMPORT-1` and `MCP-1`. The maintainer accepted
its recommendations and made six product decisions with them. No chunk is built yet, so nothing
here moves code.

**How to read the two Deltas.** "§ Delta 1" is the external-review block below, and "§ Delta 2" is
this one. Because nothing is built, this Delta's changes are **edited in place**, in § Delta 1 and in
the body, so a builder reads one current rule. Each changed body row is marked ⚠️ _Changed
2026-11-30, see § Delta 2_. § Delta 1's review log is history, and is left as written.

_Roadmap alignment (2026-11-30): this Delta is the check itself, against `MOT-1`, `ID-1`'s keep-open
items, `API-1` (ADR 0010), `DASH-1`, `TIMER-1`, `IMPORT-1` and `MCP-1`. It frees G2 (`MOT-1`) from
waiting on G1b, and gates nothing new. Checked against the private roadmap; nothing to add here._

**Decisions** (maintainer, 2026-11-30):

1. **Server-side Undo leaves G1.**
   - The way back from a move is Move day again. The move toast's **Move back** is a plain
     `moveWorkout` to the move's `from_day`, and a move home when that day is the first due day.
   - The way back from Change days is Change days again.
   - Put on and Take off keep their same-day inverses, which already ship.
2. **A move's reason is optional.** The column stays nullable and the input is optional.
   `reason_required` and the old-day reason prompt are no longer requirements. A reason is only a
   label until `MOT-1` reads it.
3. **The starter's line is "Drafted with AI help; every rep checked by a person."** It is true once
   the maintainer confirms The Daily Five, which stays a separate gate (§ What blocks the freeze).
   The starter's first run also says "No set ever goes to failure" (O2).
4. **G1b does not gate G2.** G2 may start once G1a has passed with the invited family.
5. **Weigh-in wording on a child's profile:** no cut wording, no goal and no rate of descent. It is
   tested on the existing `kind` (`kid`), and no age is asked (L17). ⚠️ _Changed 2026-12-09, see § Delta 6._
6. **Moves reach as far as the day page does.** `MOVE_AHEAD_DAYS` equals the day page's six-day
   look-ahead (`LOOK_AHEAD_DAYS`), and is derived from that one constant, never typed twice. This
   replaces the signed-off "moves reach 13 days ahead": a workout moved 7 to 13 days ahead would
   land on a day nobody can open yet.

**Contract-owner decisions, listed for the maintainer's sight:**

- **What stays on moves:** the occurrence key, the chain and supersede, a move home that marks its
  rows and never deletes them, the logged-destination freeze, the cap, `workoutDueOn` and the lock
  domain.
- **The marker is renamed,** because "undone" would mislead with no Undo: `cleared_at` and
  `cleared_by_client_id`, and the replay answer `moved_home`.
- **Weekday rows keep `opened_by_change_id` and `closed_by_change_id`,** for a `changeDays` replay. A
  weekday added back is still a new row (K7). Copy-on-restore and "never re-stamped" go, because only
  Undo's inverses needed them. The 48-hour purge stays, for cleared moves and soft-deleted weekday
  rows.
- **A `change_id` is an idempotency key and nothing else.** Nothing reads its embedded time or its
  order, so there is no "latest change" and no expiry. It is validated as any new `clientId` is.
- **The settle rule becomes one invariant.** Its mechanism is `MOT-1`'s.
- **Origins:** one a reader doesn't recognise reads as `unknown`, and `typed` means supplied by the
  client.
- **Two more ADR 0010 rules for 0b:** a soft note never becomes a late refusal, and work shown as
  due is not dropped by a later schedule edit.
- **`basis` beside `kind`** on each quantity row is decided before chunk 7's migration (b).
- **The read shapes omit `movedBy` and `clientId`,** proved in 0a.
- **Refusal words:** `undo_expired`, `changed_elsewhere` and `logged_after` go with Undo, because no
  other G1 action answered them. `reason_required` goes with decision 2. `limit_reached` stays, for
  the cap.
- **RG ids are retired, never renumbered.**
- **The zone:** Undo's expiry was the one rule that named the zone cookie, and it is gone. D19
  stands: a route reads the cookie and passes the zone down as an argument.

**A missed workout keeps its Move back** (contract owner, applying decision 1). A missed workout's
move starts on a past day, which the prototype's Undo could put it back on. So **a move home may land
on a past first due day** while that day is inside `MISSED_MOVE_WINDOW_DAYS` of today (the window
that let it move) and its destination is unlogged (`started`). It restores that day; it changes
nothing else there. Past the window it answers `out_of_window`, and any other move to a past day
is still `past_day` (RG44). A move home is refused `not_scheduled` when W is no longer regularly due
at home, so W is never left due on no day (RG45).

**After two more reviews** (contract owner, 2026-11-30): an external narrow review of this Delta at
`9327c338`, and the panel on chunk 0's plan. Each call below is edited in place.

- **A move home and the cap.** A move home consumes no cap and is never `limit_reached`. Home's
  eligibility is its regular schedule, ignoring W's own displacement. Cleared rows count for
  nothing (§ Workout occurrences).
- **`not_scheduled` is a program refusal too** (K12). No new word.
- **A write that changes nothing stores nothing,** so its retry after an intervening change is a new
  request. That bound now names all three such writes (§ Replay contract, RG46).
- **Extras get a third write, `restoreExtra`,** their own result and their own refusal table (K9,
  L11).
- **Setup and the starter answer by state:** `{ ok: true, existed: true }`, never a refusal. These
  are G1 rules, not the model (`ID-1`): `already_member` leaves `SETUP_REFUSALS` (K11–K13).
- **Lane P's list is enumerated,** leaving the four `app/programs/actions*` files to the contract
  owner, and the setup action's module is named outside lane O's lists (the frontmatter, § Lanes).
- **Chunk 0 is 11 PRs,** 12 if its largest splits, and four items left it (§ Chunks).
- **0b's two ADR texts** say more: the snapshot against the final verdict, the reason rule kept for
  actual excusals, the no-op replay bound, and where the new actions sit in ADR 0010 §1.

**What changed, and where:**

- **§ Delta 1, the contract-owner list:** the Undo items and two refusal words are out, and
  `moved_home` is in.
- **§ Delta 1 → What blocks the freeze:** two rows added (`basis`; G1a and G2's start). Five
  reworded: the ADR 0010 rules, G1b's release, `MOT-1`'s questions, the outbox, and The Daily Five.
- **§ Delta 1 → ADR 0010:** the two rules. Schedule writes no longer list Undo.
- **§ Delta 1 → Workout occurrences (K14):** the key and the fold read `cleared_at`. The move home,
  Move back, the freeze (which now answers `started` only), the locks and Settling are reworded.
- **§ Undo is replaced by § The way back.**
- **§ Replay contract:** the `moveWorkout` and `changeDays` rows. The `undoChange` row and two
  stated limits are removed.
- **Changed shapes:** K4 (`typed`), K5 (an unknown origin; no `movedBy` or `clientId`), K6 (the
  reason; the marker's names), K7 (no Undo of a same-day drop), K12 (the words), and the load basis.
- **Changed criteria:** L9 (it names L10's Undo), **L17 (new)**, P2, P3, P4 and O2.
- **The register:**
  - **retired, keeping their ids:** RG04, RG05, RG21, RG24, RG25, RG35, RG36, RG39, RG41 and RG42;
  - **rewritten to their meaning without Undo:** RG03, RG09, RG19, RG23, RG38, RG40 and RG43;
  - **new:** RG44 (a move home to a past first due day) and RG45 (a move home that would leave W due
    on no day).
- **Chunks:** 0a, 0b and 0c. The Letters table loses its two PR-count rows, and Sizing is rewritten.
- **The body:**
  - the status line;
  - Where this sits (how the spec differs from the prototype; G1b and G2);
  - D11, D12 and D16;
  - the rows K4, K5, K6, K7 and K12 (their markers; K7's and K12's text);
  - P2, P3, P4, O2 and O5;
  - Chunks, in order: the size line, and the rows for chunks 0, 1, 2w and 4a;
  - Out of scope;
  - every "see § Delta" marker, which now names its Delta.
- **After the two later reviews:** the frontmatter; § ADR 0010; the fold, the cap and
  `workoutDueOn`; Settling; § The way back; § Replay contract and its stated limits; Changed shapes
  K6, K7, K9, K11, K12 and K13; P4; the register (RG03, RG22, RG38 and RG44 extended; RG46 and RG47
  new); § Chunks; the body's D11, K6, K9, K11, K12, L11, P2, P4, O2, O5, § Lanes and every size
  figure.
- **Unchanged:** L10's Undo of a removed weight, which is not a schedule change. L11's Undo of a
  removed extra now restores through `restoreExtra`.

**Size.** ⚠️ _Changed 2026-12-01, see § Delta 5._ One figure, in § Chunks, in order: **G1a is about
43 to 55 PRs**, G1b stays about 15 to 21, and **G1 is about 58 to 76.** G1a was 42 to 58 after § Delta 1, and 39 to 54 once Undo left.

| Chunk | 0   | 1     | 2   | 2w   | 3a  | 4a  | 5a  | 6   | G1a   |
| ----- | --- | ----- | --- | ---- | --- | --- | --- | --- | ----- |
| PRs   | 11  | 10–11 | 2–3 | 7–11 | 5–7 | 3–5 | 4–6 | 1   | 43–55 |

- Taking Undo out gave back 2–3 PRs in 2w (the action, its inverses and its refusals) and 1 in 4a
  (the Undo sheet's states).
- Chunk 0's plan sized chunk 0 at 11 PRs, where this spec had 6–8 (its § The PRs). If its largest PR
  splits, chunk 0 is 12 and G1a's top is 58.
- L17's test rides in chunk 3a and its G1b strings in chunk 9, and neither moves a range.
- Beta 0 built about three for each one planned, so expect more.

## Delta 2026-11-30 — the external adversarial review

**Source.** An external adversarial review of #846 at `bc1da615`, findings A–V, reconciled against `main`.
Then this Delta's own reviews: three lenses on this branch, the Roadmap Thread's four-lens review on
#852, and an external re-review of #852 at `397aa8a4`. The maintainer answered the product questions.
Everything else is a contract-owner decision, and most follow the
[accepted prototype](../prototypes/beta-1/index.html) where this spec was looser than it.

**§ Delta 2 edited this block in place,** so it reads as one current rule: server-side Undo is gone
from it, and a move's marker is named `cleared`. § Delta 2 lists every edit.

**Criteria and shapes not named here are unchanged.** Each changed one is marked in place: ⚠️
_Changed 2026-11-30, see § Delta 1_ (this block), or _see § Delta 2_.

**Decisions** (maintainer, 2026-11-30):

- **G2 streaks count from the day G2 ships.** No past day is reconstructed, so G1 keeps no versions of
  a program's week layout (`HIST-1` stays deferred). An occurrence that crosses that day: § Workout
  occurrences → Across G2's first day.
- **A weight is marked never-copy when the far-weight note fires on it and the value is kept,**
  however it was saved. The mark is stored, and typing a new number into that field clears it (L9).
  _Amended the same day, on the external re-review._ It replaces a rule that re-judged a logged weight
  against its reference at each later ✓, which a later change of reference could flip either way.

**Additive decisions the contract owner made, listed for the maintainer's sight:**

- the columns and constants below, among them `used_client_id` on the new `admissions` table;
- adding a weekday back opens a new row and never revives a closed one (K7), so no change erases
  another change's stamp;
- the refusal word `moved_home`, which answers a replay (§ Replay contract);
- what a repeated request answers, and the stored fact each answer rests on (§ Replay contract);
- `LATE_GRACE_MS = 700` (the prototype's value).

### What blocks the freeze, and what doesn't

| Item                                                                                                                                                                                                                                                                                                               | It blocks                                                                                                                                                                     | Where it is settled         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| The occurrence key, the fold, `workoutDueOn`, the lock domain and the logged-destination rule (§ Workout occurrences)                                                                                                                                                                                              | The contract freeze (0f)                                                                                                                                                      | 0b                          |
| Both days and the occurrence key kept on every move (§ Across G2's first day)                                                                                                                                                                                                                                      | The contract freeze                                                                                                                                                           | 0b                          |
| The replay contract (§ Replay contract)                                                                                                                                                                                                                                                                            | The contract freeze                                                                                                                                                           | 0b, checked in 0f           |
| The confirmed-value rule for a later out-of-order transport, the two arrival rules, and their ADR 0010 Delta (§ ADR 0010)                                                                                                                                                                                          | The contract freeze, as rules and an example only                                                                                                                             | 0b                          |
| The never-copy mark in the day shape (K5) and its column in migration (a)                                                                                                                                                                                                                                          | The contract freeze (the field). Its writer is G1b                                                                                                                            | 0a; chunk 1 (a)             |
| `joined` reserved in setup's result, and no CHECK in (d) that forbids a preset `household_id` (K13; § Delta 4)                                                                                                                                                                                                     | The contract freeze (the field). Joining itself is `INVITE-1`'s and G2's                                                                                                      | Chunk 0's PR 3; chunk 1 (d) |
| Gate A, Gate B and the pending-screen guard (§ Lanes)                                                                                                                                                                                                                                                              | Lanes starting                                                                                                                                                                | 0e                          |
| L2, L8, L9's writer, L12/L13, L17's G1b strings, K10, C2, C4, RG12–RG18 and RG27–RG33                                                                                                                                                                                                                              | G1b's release. Not the freeze, not the invite, and not G2                                                                                                                     | Chunks 7–9                  |
| How an occurrence that crosses G2's first day counts toward a streak; when a day's due set is snapshotted, and how a verdict stays open to a move (§ Workout occurrences → Settling); whether a move with no reason excuses its day (ADR 0007 requires a reason for an excused day); whether moves join the export | G2 (`MOT-1`)                                                                                                                                                                  | `MOT-1`'s plan              |
| The server rules for a confirmed value, a soft note and work shown as due; a `clientId` on un-tick, re-tick and Change; the ids a revive replaced                                                                                                                                                                  | The outbox (`API-1`, v1.5)                                                                                                                                                    | ADR 0010 §5                 |
| Whether `basis` is stamped on each quantity row beside `kind`, on `entry_set_quantities` and `prescription_quantities` (K2, K3; § Delta 2)                                                                                                                                                                         | Chunk 7's migration (b). Not the freeze, and not the invite                                                                                                                   | Settled: § Delta 11         |
| G1a has passed with the invited family                                                                                                                                                                                                                                                                             | G2's start. **G1b does not gate G2** (§ Delta 2)                                                                                                                              | Chunk 6; the maintainer     |
| The Daily Five's definition is confirmed                                                                                                                                                                                                                                                                           | Chunk 2w's `copyStarter` PR (the starter constant), the starter's line (O2), and the invite (O5). Not Gate A. **A separate maintainer gate:** no review gate stands in for it | The maintainer              |

### ADR 0010 (#847)

- **Logging writes stay online at G1.** The outbox is v1.5 (§1), so the server filling an untouched
  value at arrival (K4, L2) is G1's rule.
- **Where the new actions sit in §1's table** (0b's ADR 0010 Delta records it): `addExtra`,
  `removeExtra` and `restoreExtra` are logging writes. `removeExtra` and `restoreExtra` are
  recognised by state at G1, and are owed §5's reshape with un-tick and re-tick. `moveWorkout`,
  `changeDays` and `copyStarter` are planning writes, online only.
- **A confirmation keeps its meaning under a later out-of-order transport** (§5). An outbox can
  deliver a ✓ after the set or target it copied from has changed, and last-writer-wins on the
  destination row doesn't cover that.
  - **The write carries what it showed:** for each untouched field, the value displayed and a revision
    of its source. The revision is the source set's `updated_at` for a copy or for last time, or the
    target's version. A typed field sends its value, as today.
  - **The server stores the confirmed value, never the source's newer one.** It derives the origin
    itself. If the source it would fill from still has that revision and that value, the value is
    stored with its derived origin. Otherwise it is stored as `typed`.
  - **No origin is taken from the client** (K4). A wrong revision only costs the write its derived
    origin.
  - **The contract example** (RG34): a tap confirms a copy of 10; the source set is amended to 15
    before delivery; the stored value is 10, `typed`.
  - **What chunk 0 does:** 0b's PR adds this rule to ADR 0010 §5 as a dated Delta, with the example,
    and the two rules below it.
    0a checks that no G1 shape forecloses it: an untouched field stays absent from `values` (K4), so
    a `confirmed` block can sit beside `values`, and the day shape (K5) can carry a revision beside
    each logged value and each target as an optional field. Both additions are additive (§2).
  - **What G1 does not build:** no outbox, no offline path, no new field. Online, the same race needs
    two devices inside one page view. G1 keeps the fill at arrival there, and the answer's `values`
    show what was stored.
- **Two more rules for that transport** (§ Delta 2). 0b's ADR 0010 Delta records them beside the
  confirmed value. Each is a rule only: nothing is built at G1, and no G1 shape forecloses either.
  - **A soft note never becomes a late refusal.** L9's far-weight note and L13's weigh-in note ask
    the person before a value is kept. Under an outbox the device raises the note, from the
    reference it showed, before it queues the write, and a queued write that arrives is stored. The
    server still works out the never-copy mark itself (L9), against the reference at arrival. Where
    that differs from what the device showed, only the mark differs.
  - **Work shown as due is not dropped by a later schedule edit.** A ✓ queued for a day the device
    showed the workout due on is not refused `not_scheduled` because a Change days, a Take off or
    a move reached the server first. How it is stored (as shown, or as an extra) is `API-1`'s
    decision. Online, G1 keeps the check at arrival (P1).
- **Schedule writes are planning writes, online only** (§1): moves, Change days, Put on and Take off.
- ⚠️ _Changed 2026-12-01, see § Delta 5._ **§5's last-write-wins rule on a client timestamp does not apply to `workout_moves` or `admissions`:** a move is an append-only fact keyed by its `change_id`, and an admission is a server-side record written by the maintainer's command.
- **Replays** (§5, §6): § Replay contract. It is checked in chunk 0, not assumed.
- **New refusal words are additive** (§2).

### Workout occurrences (K14)

**A workout occurrence** is `(profile, assignment, workout, first_due_day)`.

- **The key:** unique on `(profile, assignment, workout, first_due_day) WHERE superseded_at IS NULL AND
cleared_at IS NULL`.
  This replaces K6's `from_day` key, and every `ON CONFLICT` repeats the predicate. A `db:verify`
  invariant checks that `workout_moves.profile` equals its assignment's profile.
- **One active destination: the fold.** The rows of one occurrence are a chain. At most one is active
  (`superseded_at IS NULL AND cleared_at IS NULL`). Every other row names the change that superseded
  it, or carries a move home's marker.
  - **A first move** inserts one active row. Its `from_day` is the first due day.
  - **A second move** to a day that isn't home supersedes the active row (`superseded_at`,
    `superseded_by_change_id`) and inserts a new active one, whose `from_day` is the old destination.
    Each row keeps its own reason, and the source day shows the active row's.
  - **A move home** (to the first due day) marks the occurrence's rows **that have no `cleared_at`
    yet**, superseded rows included:
    `cleared_at`, and the move home's `clientId` as `cleared_by_client_id`. It clears each one's
    reason and `moved_by`, as the prototype deletes its move. It never overwrites a row's existing
    `cleared_at`, so an earlier move home is still recognised by its own id (RG43). A late replay of a
    move in that chain finds the marker and answers `moved_home` (RG40), until the rows purge after
    48 h (§ The way back). The occurrence is due at home again. Home may be a past first due day only for a
    move home, and only inside `MISSED_MOVE_WINDOW_DAYS` of today; that restores the day the
    occurrence was missed on and changes nothing else there (RG44). Any other move to a past day is
    `past_day`.
    - **Past the window it answers `out_of_window`,** counted from `first_due_day` as P3 and K6
      count it, and that is checked before `past_day`.
    - **A move home never leaves W due on no day.** Home must still be regularly due for W, or the
      move home answers `not_scheduled` and writes nothing. That holds for a future home and a past
      one (RG45), and Move back is then not offered.
    - **Home's eligibility is its regular schedule, ignoring W's own displacement:** the assignment
      covers the day, W is live, the athlete's weekday period covers the day, and the week layout
      has W on that weekday. It is not the full `workoutDueOn`, which is false at home until the
      chain is cleared.
    - **A move home consumes no cap.** Home is a regular occurrence, not a moved destination, so a
      move home is never `limit_reached`, whatever else was moved onto home (RG44).
    - **`already_on_day` for a move home** means a different occurrence of W is on the target.
    - **A ✓ on a restored past home** faces the normal writable-day rule (`WRITABLE_DAY_RADIUS`),
      as on any past day.
  - **A cleared row counts for nothing.** It takes no occurrence away from its source day, no day
    reads "Moved to …" from it, and the cap doesn't count it.
  - **A move to the day the occurrence is already on** writes nothing and answers success. That is
    the fallback after a move home's own id (§ Replay contract, RG43). `already_on_day` is for a day that holds the workout as
    another occurrence.
  - **Move back** is one of these two, never a third kind of write (§ The way back): a move home
    when the move's `from_day` is the first due day, and otherwise one more move, which supersedes.
  - **A logged set on the destination, live or un-ticked, freezes the chain:** a further move or a move home answers
    `started` (RG19, RG38).
  - **Two concurrent moves of one occurrence** are serialized by the profile lock; the later one
    supersedes the earlier (RG02, on a real Postgres).
- **The cap:** `MAX_MOVED_ONTO_DAY` counts active moved destinations per athlete, across programs,
  as they stand after the write. "A third is refused" means a third **moved** workout onto that day.
  A move home adds none, and a plain Move back onto a full day is refused like any move (RG03).
- **Due is decided per workout, at read time,** so no move is ever cancelled eagerly.
  - `assignmentDueOn` stays weekday-only.
  - **`workoutDueOn(profile, W, D)`** is true when the assignment is on D (its period covers D), and
    W is live in the program, and either:
    - the athlete's weekday period covers D, the program's week has W on D's weekday, and no active move
      has taken this occurrence away from D (a cleared row takes nothing away); **or**
    - an active move of W lands on D.
  - **Both branches carry the live-parent conjuncts.** The move branch reads only the move, the
    assignment's period and whether W is live. It reads neither the week layout nor the athlete's
    weekdays.
  - **A source day keeps "Moved to …" for as long as its move stands.** Only a move home removes a
    move, and it needs an unlogged destination. No other write does.
  - A workout removed from the program, or an assignment taken off, stops an **unlogged** moved
    occurrence being due. Nothing is rewritten.
  - **If W becomes regularly due on D while a move already lands it there:**
    - Change days refuses that one change (`already_on_day`);
    - a program edit (`saveWeek`) is not refused, and D lists W once.
  - **Who calls it:** the resolver, the ✓, un-tick and amend checks, and `isScheduledOn`, which gains
    the profile. A re-tick is checked as a ✓ is: it puts a logged set back on that day.
- **A later edit never invalidates a logged destination.** Once a set is logged on a move's
  destination:
  - **the move stands:** it can't be superseded or moved home (`started`);
  - **the day stays due:** a program edit (`saveWeek`) or Change days can't turn it `not_scheduled`,
    because the move branch reads neither. Take off ends the period on today or later
    (`takeOffSchema`), so a logged destination stays inside it;
  - **its sets stay readable:** the resolver lists a logged workout whatever happened to its plan
    since (`day-writers.md`, C21 and C24);
  - **its sets stay amendable as on any due day:** un-tick and Change are accepted inside the
    writable window. A workout removed from the program afterwards answers as it does today on a
    regularly due day (`not_scheduled` or `program_changed`, in `amendRow`'s order).

  RG19 and RG38 are its cases. `db:verify` proves that no move was superseded or cleared while its
  destination held a logged set, live or hidden.

- **Locks: one lock domain, the athlete's profile row.**
  - **A schedule write** (Put on, Take off, Change days, Move day) takes it exclusively with
    `lockAthletes` (`FOR NO KEY UPDATE` today, which a `FOR SHARE` waits on), then the assignment, in
    that order.
  - **A logging write** (✓, un-tick, re-tick, Change) takes it `FOR SHARE` first, then calls
    `workoutDueOn`, then takes its entry locks as today. Two ✓s don't wait on each other.
  - **So a ✓ and a schedule write for one athlete never interleave.** A ✓ can't land on a destination
    a move is taking away, and a move's `started` check sees every ✓ that committed before it.
  - **A program edit is outside the domain** (it belongs to no one athlete). That is safe because of
    the logged-destination rule: a set that landed stays valid.
  - A real-Postgres case runs a ✓ against a move home of its move, in both orders.

- **Settling a verdict, for G2.** ⚠️ _Changed 2026-11-30, see § Delta 2._ Chunk 0b's ADR 0007
  amendment records **one invariant, and no mechanism:** no verdict is final while any schedule write
  the window still allows could change that day's due set. That runs both ways: a move away from the
  day, and a move home onto it.
  - **Left to `MOT-1`, with the streak policy:** when a day's due set is snapshotted, and whether
    the outcome is settled later or settled and then replaced, keeping a trace.
  - **Why no number is fixed here:** settling every day late would leave its due set open to a
    program edit for that whole time, because a program's week layout is undated, and ADR 0007
    decision 5 settles a closed day before an edit to stop exactly that.
  - **What 0b's amendment must also say:** it distinguishes the snapshot of a day's due set, taken
    at close or before an edit as decision 5 has it, from the final verdict, and it supersedes
    decision 5's frozen-verdict rule only as far as this invariant needs. It keeps decision 5's rule
    that an excused day requires a reason, for actual excusals, until `MOT-1` amends it.
  - G1 stores no verdict, so no G1 code depends on the choice.
- **Across G2's first day.** An occurrence first due before G2 ships can be moved onto G2's first day,
  or a later one, and completed there.
  - **What is kept:** the move row keeps `first_due_day`, `from_day` and `to_day`, and the occurrence
    keeps its key. Nothing is rewritten when G2 ships.
  - **The completion counts as activity on its destination day,** the declared local date of its
    session.
  - **No verdict is made up for a day before G2's first day.** The source day gets none, so it is
    neither a miss nor an excuse, and the athlete is not penalized for it.
  - **How that completion counts toward a schedule-based streak is `MOT-1`'s decision,** made with the
    streak policy. G1 only keeps the facts it needs.
  - RG26 is the boundary case.

### The way back (server-side Undo left G1)

⚠️ _Changed 2026-11-30, see § Delta 2._ This section replaces § Undo. G1 has no `undoChange` action,
no Undo table and no inverse of a schedule change. The day page's own Undos (L10's removed weight,
L11's extra) are not schedule changes. L10's is unchanged, and L11's restores through `restoreExtra`
(K9).

- **From a move: Move day again.** The move toast offers **Move back**. It is a plain `moveWorkout`
  to that move's `from_day`, with a `clientId` of its own.
  - When `from_day` is the first due day, it is a move home, and the chain is cleared (§ Workout
    occurrences → the fold).
  - Otherwise it is one more move, which supersedes. Its row carries a reason only if one is sent;
    the earlier rows keep theirs.
  - It faces every rule a move faces, in P2's order. A plain Move back onto a full day answers
    `limit_reached` (RG03). A move home is never `limit_reached`, and answers `not_scheduled` when W
    is no longer regularly due at home, when the toast offers no Move back (RG45).
  - **A missed workout's Move back** is a move home to its past first due day, accepted inside
    `MISSED_MOVE_WINDOW_DAYS` of today while the destination is unlogged, as the prototype's Undo put
    it back (RG44). Past the window, or once the move is a second one whose `from_day` is a past day
    that isn't home, the toast offers none, and the workout can still move to today or later.
- **From Change days: Change days again.** The second change is an ordinary one, with its own
  `clientId` and its own effective day. Its sheet, and the diff it names, use the weekdays effective
  on that proposed effective day: tomorrow's when today is logged, never today's historical list. A
  pending row that starts tomorrow is soft-deleted by a drop, never closed at today (K7).
- **Put on and Take off** keep their existing inverses, which already ship: Take off undoes a same-day
  Put on with nothing logged, and Put on undoes today's Take off. They add no new state.
- **Change days applies from today,** unless a set of that program is already logged today for that
  athlete, live or un-ticked, as a move's `started` counts it, when it applies from tomorrow. ⚠️ _Changed 2026-12-09, see § Delta 6._ That is the prototype's "today already logged (starts
  tomorrow)", and it fixes #846's K7.

**Change ids.** Each schedule write carries a client UUIDv7 `change_id`, its `clientId`, stamped on
the rows it writes:

- on weekday rows: `opened_by_change_id`, `closed_by_change_id`;
- on moves: `change_id` and `superseded_by_change_id`, and a move home's `clientId` as
  `cleared_by_client_id`.

What a stamp is, and is not:

- **An idempotency key, and nothing else.** No rule reads a `change_id`'s embedded time, and none
  compares two ids for order. There is no "latest change" and no expiry, so a device's clock can't
  change an answer.
- **Validated as any new `clientId` is,** by the shared `uuidSchema`, which checks its shape and
  neither its version nor its time. It gets no check of its own.
- **A plain UUID column with no foreign key.**
- **Never erased by a later change.** A weekday added back is a new row (K7), so the change that
  opened or closed a row stays on it, and a replay finds it (§ Replay contract).

**The purge.** The next schedule write for that athlete hard-deletes cleared moves and soft-deleted
weekday rows older than 48 hours. With no foreign key on a stamp, that delete can't abort a write.
The columns arrive with (b) and (c).

### Replay contract (chunk 0b; a freeze blocker)

ADR 0010 §5 and §6 ask that a replay has one effect and the first call's answer. **That holds when
nothing has changed since. Where something has, each row below states the actual answer;** 0b's ADR 0010
Delta records these as the G1 contract, and nothing here calls convergence an identical result. **Each
row names the stored fact its answer rests on.** 0b's PR carries this table with a case for each row. A
row that can't be answered from a fact that is stored changes the contract by a Delta before 0f, not
after. Each case runs on the real runner once its writer exists (Gate B).

| Action                          | Recognised by                                                                                                                                                                                                                                                                                                                                   | A replay answers                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Case                 |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| ✓ (`logRow`)                    | The entry's `client_id` (UNIQUE), read before any program check, as today                                                                                                                                                                                                                                                                       | Unchanged since: the stored row as first written. Amended since: `{ ok: true, applied: false }` with the current row in `values` ⚠️ _Changed 2026-12-09, see § Delta 6._ (ADR 0010 §5's shape). "Amended since" is `entries.amended` TRUE: set by the amend, and by Remove and a kind change (§ Delta 11), cleared by the revive (§ Delta 7, decision 1) ⚠️ _Changed 2026-12-10, see § Delta 7._ **Nothing is refilled** from a set or target that changed since | RG20, RG37           |
| Un-tick, re-tick                | State, as today (`hide.ts`): an entry already hidden answers its token; one already live answers its row                                                                                                                                                                                                                                        | The same result                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Today's              |
| Change (amend)                  | State: a field equal to what is stored is not a change                                                                                                                                                                                                                                                                                          | The stored row. The field keeps the origin and mark the first call gave it                                                                                                                                                                                                                                                                                                                                                                                       | Today's              |
| `addExtra`                      | Its entry's `client_id` (UNIQUE)                                                                                                                                                                                                                                                                                                                | The stored entry                                                                                                                                                                                                                                                                                                                                                                                                                                                 | L11's                |
| `removeExtra`                   | State, as un-tick                                                                                                                                                                                                                                                                                                                               | The same result                                                                                                                                                                                                                                                                                                                                                                                                                                                  | L11's                |
| `restoreExtra`                  | State, as re-tick: an extra that is live again answers as it is                                                                                                                                                                                                                                                                                 | The same result                                                                                                                                                                                                                                                                                                                                                                                                                                                  | L11's                |
| `removeWeight` (§ Delta 11)     | `removed_by_client_id` on that item's rows (decision 10), looked for before anything else                                                                                                                                                                                                                                                       | Still removed: the same answer. Restored since: `{ ok: true, applied: false, sets }`. Nothing is written                                                                                                                                                                                                                                                                                                                                                         | § Delta 11's vectors |
| `restoreWeight` (§ Delta 11)    | Rows under `removedBy` that are live again                                                                                                                                                                                                                                                                                                      | The same success. Neither live nor open to Undo: `item_changed`                                                                                                                                                                                                                                                                                                                                                                                                  | § Delta 11's vectors |
| `changeWeightKind` (§ Delta 11) | State: the column already holds `to`                                                                                                                                                                                                                                                                                                            | The same result                                                                                                                                                                                                                                                                                                                                                                                                                                                  | § Delta 11's vectors |
| Put on, Take off                | State, as today (`assignDraftSchema`, `takeOffSchema`; contract invariants 19 and 21)                                                                                                                                                                                                                                                           | The same result                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Today's              |
| `moveWorkout`                   | Its `change_id` on a move row of that athlete and program, live, superseded or cleared. A move home: **first** its own `clientId` in `cleared_by_client_id` on that occurrence's rows (the identical success, whatever has happened since, so a replay never clears a newer move: RG43); only then, the occurrence already on the day asked for | Live or superseded: the same success, and no second row. **Cleared by a move home since: `{ ok: false, reason: 'moved_home' }`, and nothing is written**                                                                                                                                                                                                                                                                                                         | RG22, RG23, RG40     |
| `changeDays`                    | Its `change_id` on a weekday row of that assignment, as `opened_by_change_id` or `closed_by_change_id`, soft-deleted rows included. A later change never erases it (K7). ⚠️ _Changed 2026-12-09, see § Delta 6._                                                                                                                                | No second write. A change recognised by a surviving stamp answers what those stamps show: the same success while every stamp survives; after the 48-hour purge a smaller `added`/`dropped`, and the replay's own effective day as `from` where none can be rebuilt (§ Delta 6 decision 7, bounds (b) and (c))                                                                                                                                                    | RG22                 |
| `copyStarter`                   | The program's `client_id` (unique per household, as a new program's). With another `clientId`, the household's live `starter_slug`                                                                                                                                                                                                              | The first result. Another `clientId` answers `{ ok: true, existed: true }` with the copy the household has, as today's `existed` answers do. It is not a refusal and not a new word                                                                                                                                                                                                                                                                              | O2's                 |
| `setupHousehold`                | `admissions.used_client_id`, written with `used_at`, on a **consumed** admission (`used_at` set) whose household is among the caller's memberships. A preset `household_id` on an unused admission is not replay evidence (§ Delta 4)                                                                                                           | The identical first result (`existed: false`), and one household. A member calling again with another `clientId` answers `{ ok: true, existed: true }` (K13's table). ⚠️ § Delta 4: only a create admission is ever used at G1, so a join admission carries no `used_client_id`, and a call that finds only one answers "not linked yet" (RG48)                                                                                                                  | RG10, RG48           |
| A future out-of-order ✓         | Not built at G1                                                                                                                                                                                                                                                                                                                                 | § ADR 0010: the confirmed value, never the source's newer one                                                                                                                                                                                                                                                                                                                                                                                                    | RG34                 |

- **Every lookup is scoped to the caller's household** (§5): a move's by its athlete and program, a
  setup's by the caller's memberships. `db:verify` proves each.
- **Stated limits:**
  - **A replay arriving after its rows were purged** (48 h: a cleared move, or a soft-deleted weekday
    row) is a new write **when no stamp of it survives.** A Change days recognised by a surviving
    stamp answers what the surviving stamps show (§ Delta 6, decision 7). ⚠️ _Changed 2026-12-09, see § Delta 6._ A client replays only a request that got no answer, within minutes, so this
    is a stated bound, not an expected path.
  - **A schedule write that changes nothing stores nothing,** so it leaves no stamp for a replay to
    find. Logging writes are unaffected: their replays are state-based, as the table says. There are
    three:
    - a move home that found the occurrence already home;
    - a plain move to the occurrence's current destination;
    - an unchanged Change days, including one from a device a day behind, which is a no-op even when
      another device dropped a weekday from a later day (§ Delta 6, decision 8). ⚠️ _Changed 2026-12-09, see § Delta 6._

    A retry of one after an intervening change is therefore a new request: the move can supersede
    or clear the newer move, and the Change days can apply its old selection again. A client retries
    within minutes, so this is a stated bound, like the purge. 0b's ADR 0010 Delta records it, and
    RG46 holds a case for each with an intervening write.

  - **A `clientId` a revive replaced is not remembered** (plan D35). Unchanged at G1; ADR 0010 §5
    owns it, with the outbox.

### Changed shapes

- **K4 (origins):**
  - A ✓ is the **completion affirmation** for its set. The origin says only how each number was
    derived: `typed`, or `copied`, `prescribed` or `last` (filled by the server).
  - **`typed` means supplied by the client:** at G1, a person typed it. A later writer whose value
    comes from somewhere else (a timer, a transcript, an import) owes an origin of its own, added
    as a new member. It doesn't borrow `typed` (§ Delta 2). RG34's confirmed value is supplied by
    the client too, which is why it is stored `typed`.
  - **`origin_set` is for display only:** L4 reads one hop to set n. No chains, and no engine or
    export reader.
  - **Where the CHECK binds:** every new `entry_set_quantities` row, and `entry_sets` reps when
    `reps` is not NULL. A plain ✓ and bodyweight store no origin.
  - **Writers that set origins:** `logRow`, the re-tick restore, the amend (a changed field becomes
    `typed`), the revive, the logged-set weight field, and extras.
  - **The never-copy mark:** `entry_set_quantities.no_copy`, a nullable boolean; NULL means the value
    may be copied. The server sets it and clears it (L9). The schema strips the key from a write, as
    it strips an origin. The column arrives in migration (a); no G1a writer sets it.
- **K5 (the day shape):**
  - A logged weight carries `noCopy` when its row is marked, so the muted copy (L4) never shows a
    marked value. A reader tolerates its absence.
  - **An origin a reader doesn't recognise reads as `unknown`,** as a NULL does (§ Delta 2). The
    fixture carries one, beside its unknown slot and its unknown field, so a new member later is
    additive (ADR 0010 §2).
  - **The read shapes carry no `movedBy` and no `clientId`** (§ Delta 2). A move reaches the day as
    its days and its reason. 0a's consumer proof asserts both keys are absent, because an API
    version can add a field and never remove one.
- **K6 (the move):** `reason` is nullable, and its input is optional on every move (§ Delta 2). It is
  a label on the old day until `MOT-1` reads it. The marker columns are `cleared_at` and
  `cleared_by_client_id` (§ Workout occurrences). The shape in K6's row, with `movedBy` and
  `clientId`, is the table row: it is neither an input nor a read DTO. The `moved_by` column exists and
  nothing writes it _(maintainer, 2026-12-28)_, and the read DTO omits both (K5). `MOVE_AHEAD_DAYS` is the day page's look-ahead
  (`LOOK_AHEAD_DAYS`, six), derived from that one constant and never typed twice (§ Delta 2).
- ⚠️ _Changed 2026-12-01, see § Delta 5._ **K7 (weekday dates):** `effective_from` is materialized,
  and a CHECK requires `effective_to >= effective_from` (a reversed range raises `23514`.
  `22000` is what the `daterange()` constructor raises, which the CHECK prevents from being reached).
  - **Adding a weekday back opens a new row from its effective day.** It never revives a closed or
    soft-deleted one, so the change that closed that row keeps its stamp, and a replay can still
    find it. The in-place "revives that row" is superseded.
  - ⚠️ _Changed 2026-12-01, see § Delta 5._ **The new key, on local columns only:** `CREATE UNIQUE INDEX uq_program_assignment_weekdays_period
ON program_assignment_weekdays (assignment_id, weekday, effective_from) WHERE deleted_at IS NULL`,
    built in (h)–(i) after (g)'s VALIDATE. The old key is dropped in the same migration, after the
    new one is built and once nothing reads or targets the old one. The in-place K7 key with
    `coalesce(…, assignment start)` is superseded. After the first add-back leaves a closed and an
    open row for one weekday, the old key cannot be re-created. Recovery is fix-forward.
  - **A row dropped before it has started is soft-deleted, never closed.** That is any weekday row
    whose `effective_from` is on or after the dropping change's effective day, because its
    `effective_to` can't precede its `effective_from`. It covers a weekday added today and dropped
    today, and one added to start tomorrow (today was logged) and dropped the same day. So a second
    same-day change never closes a row before its start, and the range CHECK can't throw. Adding
    the weekday back opens a new row, which the predicate allows (RG09).
  - **Non-overlap:** an EXCLUDE (`btree_gist`), **only if the probe passes, which chunk 1's plan runs,** in `db:verify`'s
    PGlite (which needs `@electric-sql/pglite/contrib/btree_gist` loaded), in `e2e:local` and in the
    CI service. Otherwise G1 uses the unique key plus a `db:verify` overlap invariant and a
    real-Postgres concurrent case.
  - **If EXCLUDE is adopted:**
    - ⚠️ _Changed 2026-12-01, see § Delta 5._ `CREATE EXTENSION btree_gist` and the EXCLUDE
      share one migration, (l)–(m), in that order (an EXCLUDE has no `NOT VALID` step, so splitting
      them buys nothing; the table is small, and its plan states the row count);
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

- **K9 (extras; § Delta 2):**
  - **Three writes:** `addExtra`, `removeExtra`, and `restoreExtra`
    `{ profileId, day, entryPublicId, clientId }`. L11's Undo after Remove restores through
    `restoreExtra`, which is recognised by state, as a re-tick is. `programRowOf` is not widened: an
    extra is not a program row, and gets its own lookup.
  - **Their own result:** the entry's id, `sets`, `amount`, `unit`, and `hiddenAt` when it is
    hidden. An extra has no `RowValues`.
  - **What they refuse,** in row words. `ROW_REFUSALS` gained one, `limit_reached`, for the last row
    _(maintainer, 2026-12-29: an athlete can have at most 70 extras in a day)_:

    | Case                                                                                       | Answer          |
    | ------------------------------------------------------------------------------------------ | --------------- |
    | `addExtra` for a day that is not today                                                     | `closed_day`    |
    | `removeExtra` or `restoreExtra` outside the writable window                                | `closed_day`    |
    | Any of the three for an archived athlete                                                   | `closed_day`    |
    | An unknown item, another household's, or an entry that isn't this athlete's extra that day | `not_found`     |
    | A `check` item sent with an amount                                                         | `bad_value`     |
    | A distance sent with no unit, or a unit with any other type _(2026-12-29)_                 | `bad_value`     |
    | `addExtra` for an athlete on no program that day                                           | `not_scheduled` |
    | `addExtra` or `restoreExtra` when the day has 70 extras (`MAX_DAY_EXTRAS`)                 | `limit_reached` |

    The not-on-a-program page offers no "Add an extra", as the prototype has it.

- **K11 (the starter; § Delta 2):** a second `copyStarter`, with another `clientId`, answers
  `{ ok: true, existed: true }` with the household's copy. The screen still says "You already have
  a copy" (O2). One live starter copy per household is a G1 rule, not the model.
- **K12:**
  - `not_scheduled` joins `PROGRAM_REFUSALS` too. It is already a row word, a move home answers it
    (RG45), and so does any move to a day outside the athlete's assignment (§ Delta 6, decision 5), and RG45 parses that result. No new word; ⚠️ _Changed 2026-12-09, see § Delta 6._
  - `already_member` leaves `SETUP_REFUSALS`: a member who calls setup again gets a success (K13);
  - adds `moved_home` to `PROGRAM_REFUSALS`: `{ ok: false, reason: 'moved_home' }` answers a
    replay of a move whose occurrence was moved home since;
  - `reason_required` and `undo_expired` leave the in-place list, and `undoChange` leaves the program
    writes (§ Delta 2);
  - **one predicate, one code:** a ✓ on a day the workout isn't due answers the existing
    `not_scheduled`, and P1's `program_changed` is superseded;
  - `SETUP_REFUSALS` are internal only (O1).
- **K13:** adds `used_client_id` (a UUID, nullable, set with `used_at`): the `clientId` of the setup
  that used the admission (§ Replay contract). **Setup's outcomes:**

  | Request                                                                                | Answer                                                                                                                                                                              |
  | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | The first setup that commits                                                           | `{ ok: true, existed: false }`, one household made                                                                                                                                  |
  | A retry with the same `clientId`                                                       | The identical first result (`existed: false`), found by `used_client_id`; nothing is made                                                                                           |
  | A member calling again with another `clientId`                                         | `{ ok: true, existed: true }`; nothing is made                                                                                                                                      |
  | Two concurrent submits                                                                 | One household. Each answers by the rows above once the first has committed, so the same `clientId` gets the identical result and another gets `existed: true`                       |
  | The caller holds only a join admission (§ Delta 4)                                     | "Not linked yet" (`not_linked`), and nothing is written (RG48)                                                                                                                      |
  | A `clientId` another household's setup used, from a non-member with a create admission | `not_found`; nothing written, the admission still unused (ADR 0010 §6). The screen never resends that `clientId` ⚠️ _Changed 2026-12-09, see § Delta 6._                            |
  | A join admission is used, by `joinHousehold` (⚠️ _Changed 2026-12-30, see § Delta 12_) | `{ ok: true, existed: false, joined: true }`: one membership, as a member (⚠️ _Changed 2026-12-16, see § Delta 9:_ as an owner), in the admission's household. No household is made |

  The same-id check runs first, so a retry never turns into `existed: true`. That, and "one household per person", are G1
  rules and not the model: `ID-1` keeps a second membership open (keep-open item 3), which is why a
  replay looks for an admission whose household is **among** the caller's memberships.

  ⚠️ _Changed 2026-12-01, see § Delta 4:_
  - **The admission is the gate, and this is not open sign-up.** For an admitted email, signing in
    to a new account leads straight to setup, which makes the household. With no admission, nothing
    is made. Production runs Clerk's `Waitlist` mode and the server can't read that mode, so the
    server's own check is what holds.
  - **Two kinds of admission, told apart by state.** No column is added.
    - **Create:** unused, with `household_id` NULL. Setup uses it, and then records the household it
      made.
    - **Join:** issued with `household_id` already set. It means "join that household as a member"
      (⚠️ _Changed 2026-12-16, see § Delta 9:_ as an owner), and belongs to `INVITE-1` and G2's
      in-app invites.
    - Once either is used it holds a household, so the two then read alike. Nothing at G1 needs
      to tell them apart afterwards. A membership's role is not that record, because a role can
      change. If in-app invites need the original outcome for a replay, their plan says how it is
      kept.
  - **At G1:** the admit correction never sets `household_id` at issue. Setup's lookup takes only
    an unused, unexpired admission with `household_id` NULL. A join admission answers "not linked
    yet", its row is untouched, and Sentry's tag is the existing `no_admission`: no new word.
  - **One eligibility predicate, shared.** The resolver that picks a signed-in adult's screen and
    the transactional writer call the same predicate, so they can't disagree. An adult who holds
    only a join admission lands on "not linked yet" at their first sign-in, and nothing about the
    target household reaches them: no name, no id and no membership information (RG48;
    ⚠️ _Changed 2026-12-30, see § Delta 12:_ the join screen will show the group's name and the sender). Finding an
    admission never sets a household scope. Only a membership does.
  - **`joined` is reserved** (⚠️ _Changed 2026-12-30, see § Delta 12:_ the join sets it)**.** `setupResultSchema`'s success carries `joined` as an optional boolean
    that no G1 writer sets. A client that doesn't know it ignores it (ADR 0010 §2).
  - **The membership index keeps its meaning.** A join for a login with no membership inserts one
    row, which `uq_household_members_clerk_user` allows. A second membership for one login is
    `ID-1`'s to open (keep-open item 3), not an invite's.
  - **The admit correction creates the Clerk invitation too.** On `--apply` it asks Clerk's Backend
    API for an invitation for that email first, and writes the admission only once Clerk's answer
    allows it. A dry run calls nothing. It sends Clerk the email and nothing else.
  - **What Clerk answers, and what the correction does** (RG49, RG50). The SDK methods and error
    codes are the correction's plan's (A5). There is no blanket `ignoreExisting: true`, which would
    send a second invitation:

    | Clerk's outcome                                                                                        | The correction                                                                                                           |
    | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
    | The invitation is created                                                                              | Proceeds: the admission is written                                                                                       |
    | A matching pending invitation exists, and is confirmed usable                                          | Proceeds, and sends no second invitation                                                                                 |
    | An account already exists for that email (the invitation was accepted, or the person signed up before) | Writes nothing by default. An explicit, guarded recovery path, asked for by flag, writes the admission and sends nothing |
    | The invitation was revoked or has expired                                                              | Never treated as usable. Nothing is written until a new invitation is created (the first row)                            |
    | An unrecognised refusal, a timeout or a permission failure                                             | Fails closed: no admission is written                                                                                    |

  - **What a repeated admit does.** The email is compared lower-cased, as it is stored.
    - A valid, unused create admission for that email is returned unchanged. A retry never extends
      its expiry or resets it.
    - A join admission is never overwritten or converted.
    - A consumed or expired admission is never silently re-authorized. A fresh admission for that
      email needs an explicit maintainer flag, which replaces a standing expired row in one
      transaction.
    - **How a consumed one is seen without keeping its email:** use clears the email, so the table
      can't show it. Clerk's "an account already exists" is what shows it, and that row already
      needs the flag. So a removed member is not re-admitted by a plain retry.
    - **Its bound:** an expired admission is seen only until its purge (30 days after it expires).
      After that a run is a new admission. No permanent email history is kept to close that.
    - **Two runs at once can't leave two live create admissions for one email.** The invariant is
      at most one unused admission with `household_id` NULL per email. (d)'s plan settles how. The
      proposal is a partial unique key on `email` where `used_at IS NULL AND household_id IS NULL`,
      which leaves join admissions out of it.
  - **Nothing from Clerk is printed or logged raw.** The correction reports the outcome by its row
    above. It never prints or logs Clerk's error text, an invitation URL, an email address or a
    response body: a duplicate-invitation error can carry the email itself.

- **K8:** adds `LATE_GRACE_MS = 700` beside `SURE_GRACE_MS`.
- **Load basis (K3):** set once, like a type. Changing it needs the same dated exception as C3.
  It is also stamped on each quantity row, beside `kind`, as the basis the person was shown.
  ⚠️ _Changed 2026-12-24, see § Delta 11._
- **Dates:** declared local dates are authoritative: `sessions.activity_date`, a move's days, and
  effective days. G2 never recomputes them from a newly stored zone.
- **Export:** moves stay out of the G1 export. Whether they join it is decided under `MOT-1`, before
  streaks ship, and the export promises no streak history.

### Changed criteria

- **L2 (precedence, as the prototype has it):** ⚠️ _Changed 2026-12-24, see § Delta 11._ The writer's rule is
  its decision 3.
  1. the nearest logged earlier set's value, with two exceptions:
     - a value equal to what the field would show anyway gives way to that base (target 50, set 1
       logged 50: set 2 is `prescribed`);
     - a set marked never-copy (L9) is not a copy source. The field falls to the rest of this list,
       and doesn't look further back for another set;
  2. the target (`prescribed`);
  3. on a **required** built-in column only, last time's weight (`last`);
  4. on an **optional** built-in column (K3's bodyweight-allowed), bodyweight;
  5. on an added column, no weight.

  The same equality rule applies to reps.

- **L3:** golden vectors in the case table, and **a mutation that misclassifies** (every value `typed`)
  must turn the table red. The vectors:

  | Input                           | Origin                                                       |
  | ------------------------------- | ------------------------------------------------------------ |
  | Typed value equal to the target | `typed`                                                      |
  | Untouched target                | `prescribed`                                                 |
  | Untouched copy                  | `copied`                                                     |
  | Untouched last time             | `last`                                                       |
  | Unchanged re-tick               | the original origin                                          |
  | A copy, then amended            | `typed`                                                      |
  | Pre-G1 row                      | `unknown` (read from NULL)                                   |
  | The client sends an origin      | ignored; the schema strips the key and the server recomputes |
  | A replayed ✓ (RG20)             | the stored origin; nothing is refilled                       |

  The far-weight vectors are L9's: RG14 and RG27–RG31.

- **L4:** the muted copy, and its "as set n", show only when the copy differs from what the field
  would show anyway (L2's equality rule).
- **L6:** adds a **post-save grace:** a ✓ less than `LATE_GRACE_MS` after a logged set's field
  finishes saving confirms it and doesn't untick. It is tested once inside the grace and once beyond
  it, with fake timers and a save the test holds open. The in-place "No timer" is superseded. #845
  (merged 2026-11-30) ⚠️ _Changed 2026-12-10, see § Delta 7._ covers only the in-flight half.
- **L8 (G1b):** two columns never share a kind. A kind the other column holds, including either half
  of ankle + wrist, isn't offered. The builder and the day use the same rule.
- **L9 (G1b):** ⚠️ _Changed 2026-12-24, see § Delta 11._ The reference skips a marked weight,
  and a weight that states no basis is compared (its decision 6).
  - Two predicates, compared in the reference's unit:
    - a total column: `v > FAR_WEIGHT.times × ref` **and** `v − ref > FAR_WEIGHT[unit]`;
    - an each-hand or each-side column: `v ≥ FAR_WEIGHT.eachTimes × ref`.
  - **The never-copy mark** (maintainer, 2026-11-30):
    - **Set** when the far-weight note fires on a value and the value is kept: by "Save N lb", by a ✓
      after the grace, or by the logged-set field's Save. The in-place "(not by Save)" is superseded.
    - **Who sets it:** the server, when it stores a value the note fired on. It evaluates the two
      predicates itself, against the reference as it stands at that write, and never takes the mark
      from the client.
    - **Stored** on the quantity row (K4's `no_copy`).
    - **Never judged again.** A later change to the target, or to the last weight logged in that
      column, neither sets nor clears it (RG28, RG29).
    - **It survives** a reload (RG14), an unchanged re-tick (RG31) and L10's Undo, which restores
      the value.
    - **Cleared** only when a new number is typed into that field. The new number is judged afresh:
      kept past the note, it is marked again (RG30). Retyping the same number is not a change.
    - **Read by L2:** a marked earlier set is not a copy source, and the field falls back through
      L2's list (RG27).
  - With no reference (no target, and no weight logged in that column before), the note can't fire
    and nothing is marked.
- **L12 / L13 (G1b):**
  - Before noon, Before bed belongs to yesterday; from noon, to today.
  - Overnight shows only when last night's Before bed exists and today's Weight was logged before
    noon.
  - **Practice and Overnight across two units** (the prototype's `weighLines`): when the two ends are
    in different units, the line reads "Practice: —" or "Overnight: —", with one explanation that it
    isn't worked out across two units, naming both. Nothing is converted and nothing is subtracted
    (RG33).
  - **L13's reference in Detailed is the prototype's `nearWeigh`, exactly:**
    1. Weigh-ins are ordered by the day their slot belongs to, then by slot: Weight, Before practice,
       After practice, Before bed. Never by clock time.
    2. The candidates are the athlete's weigh-ins on that day or the two days before it, leaving out
       the row being edited and anything in its own day and slot.
    3. The reference is the nearest candidate **before** this one in that order.
    4. With none before it, the next candidate **after** it on the same day.
    5. With none at all, the last weigh-in in the same slot on an earlier day, which is Simple's
       reference.

    For the 8% check the reference is converted to the unit typed.

  - **The golden case** (RG32): editing today's Weight with yesterday's Before bed and today's Before
    practice both logged. The reference is yesterday's Before bed, even when today's Before practice
    is closer on the clock.

- **L17 (new in § Delta 2): weigh-in wording on a child's profile.** On a profile whose `kind` is
  `kid` (`PROFILE_KIND.kid`, shown as "Child"), no weigh-in string **shall** carry cut wording, a
  goal or a rate of descent.
  - **Weigh-ins only.** L9's far-weight note is about a training weight, and is outside this rule.
  - **G1a's two strings:** the note on the morning Weight (L13), and Simple's change since the last
    weigh-in (L12).
  - **G1b's strings:** the named weigh-ins' change lines, and the Practice and Overnight lines.
  - Each stays a plain difference.
  - **How it is keyed:** G1a's lines are one wording for every profile, held to the word list for a
    `kid` fixture; a selector on `kind` (`isChildProfile`) waits for the first line that differs by
    kind. No age is asked (O3), and nothing new is stored. ⚠️ _Changed 2026-12-09, see § Delta 6._
  - **The test:** it renders each of those lines for a `kid` fixture, with a loss in each. It fails
    on any word from one exported list (cut, lose, lost, drop, shed, goal, target, "to go", pace,
    "per day" and "per week", as placeholders the copy deck settles), and on any figure that is a
    rate or an amount left to lose.
  - **Where it lands:** the wording in 0d's copy deck, the test with chunk 3a for G1a's two
    strings, and G1b's strings join that test in chunk 9.
- **P1:** a ✓ on a day the workout isn't due answers `not_scheduled` (K12).
- **P2:** edited in place (§ Delta 2). There is no Undo: a move's toast offers Move back, a missed
  workout's included while its first due day is inside the window, and Change days' way back is
  Change days again (§ The way back).
- **P3:** a second move of the same occurrence **supersedes** the first (§ Workout occurrences). The
  in-place "a move twice from the same day (unique)" bullet is deleted. A reason is optional on
  every move, and `reason_required` is gone (§ Delta 2). `out_of_window` is checked before
  `past_day`.
- **P4:** the new day lists the moved workout, and a ✓ there is accepted (`workoutDueOn`) inside the
  writable window, as on any due day. The old day shows a reason only when one was given (§ Delta
  2).
- **P7:** follows K10's table.
- **C2:** the proof reads meaning: roles, units, values and basis read the same after the retype.
- **C4:** the test runs on an existing database (seed, change the source, re-seed).
- **O1:**
  - **One public outcome** ("not linked yet") for no, used, expired or another email's admission. The
    internal code goes to Sentry as a tag, with no email and no id.
  - **A retry of a committed setup** returns the identical result by its `clientId`, which the
    admission keeps (`used_client_id`; ADR 0010 §6).
  - **⚠️ § Delta 4:** an admitted email's first sign-in leads straight to setup. The same one
    public outcome covers a join admission, and the copy for the "not linked yet" outcome is written so that it is
    also true of an adult who holds only a join admission (RG48).
- **O4:** also lists the external stores as a **checklist** item: Clerk holds an invitee's email
  (⚠️ § Delta 4: the admit correction is what sends it, and its PR updates that inventory line);
  Google Drive holds the form (⚠️ _changed 2026-12-16, § Delta 10:_ no form exists, so nothing is in Drive). The never-copy mark is inventoried with value origins, and
  `used_client_id` with admissions.
- **O2:** edited in place (§ Delta 2): the starter's two lines.
- **O5:** each launch item links its evidence.

### The test of the contract

- **Each case asserts three things:**
  1. the result or refusal code;
  2. the persisted state, read back through the day DTO or a `db:verify` invariant;
  3. the user-visible outcome, at its own layer.

  Fake/real parity proves consistency; the golden outcomes prove correctness.

- **The regression register**, `RG01`–`RG50`, with ten ids retired by § Delta 2 and keeping their numbers (renamed so the ids don't collide with `day-writers.md`'s
  resolver rules R1–R7), joins the case table. Each case is listed below with its expected
  assertions:

  | Id   | Gate | Steps                                                                                                                                                                                                                                                                                                                                                                                                                                        | Expected                                                                                                                                                                                                                                                                                                                                                                                                                                      |
  | ---- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | RG01 | G1a  | Move W onto a day outside the athlete's weekdays; ✓ it                                                                                                                                                                                                                                                                                                                                                                                       | Accepted; the day lists W; the set is stored                                                                                                                                                                                                                                                                                                                                                                                                  |
  | RG02 | G1a  | Move one occurrence twice. Then again as two requests at once                                                                                                                                                                                                                                                                                                                                                                                | One active row and one superseded; the cap counts one. At once: the later commit is the active row                                                                                                                                                                                                                                                                                                                                            |
  | RG03 | G1a  | Move one occurrence to T1, then to T2. Move back from T2. Separately, with T1 since filled by two other moved workouts, Move back from T2                                                                                                                                                                                                                                                                                                    | A third row is active on T1, with `from_day` T2 and no reason of its own. The first two rows are superseded and keep their reasons. With T1 full: `limit_reached`, nothing is written, and the occurrence stays on T2                                                                                                                                                                                                                         |
  | RG04 | —    | Retired (Delta 2): Undo left G1                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG05 | —    | Retired (Delta 2): Undo left G1                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG06 | G1a  | A field save completes, then ✓ inside `LATE_GRACE_MS`                                                                                                                                                                                                                                                                                                                                                                                        | Still logged, with the saved value                                                                                                                                                                                                                                                                                                                                                                                                            |
  | RG07 | G1a  | Untick a copied set, reload, ✓ unchanged                                                                                                                                                                                                                                                                                                                                                                                                     | Restored with origin `copied`                                                                                                                                                                                                                                                                                                                                                                                                                 |
  | RG08 | G1a  | Type the prescribed value                                                                                                                                                                                                                                                                                                                                                                                                                    | Origin `typed`, not `prescribed`                                                                                                                                                                                                                                                                                                                                                                                                              |
  | RG09 | G1a  | Drop a weekday and add it back the same day. Separately, add a weekday, drop it the same day, then add it again. Separately, with a set logged today: add a weekday, which starts tomorrow, then drop it the same day                                                                                                                                                                                                                        | One open row for that weekday, a new one. No overlap, and history intact. The row dropped on the day it was added is soft-deleted and keeps its stamps. With today logged: the row that starts tomorrow is soft-deleted, never closed before its start. The range CHECK doesn't fire, and today's list is unchanged                                                                                                                           |
  | RG10 | G1a  | Retry setup after a committed setup whose response was lost                                                                                                                                                                                                                                                                                                                                                                                  | The identical result (`existed: false`); one household; the same member with another `clientId` gets `existed: true`; the admission holds that `clientId`                                                                                                                                                                                                                                                                                     |
  | RG11 | G1a  | ✓ a plain Check item                                                                                                                                                                                                                                                                                                                                                                                                                         | No origin stored                                                                                                                                                                                                                                                                                                                                                                                                                              |
  | RG12 | G1b  | An optional weight, no target, last time 20 lb, left blank                                                                                                                                                                                                                                                                                                                                                                                   | Bodyweight, not `last` 20                                                                                                                                                                                                                                                                                                                                                                                                                     |
  | RG13 | G1b  | Each-hand target 10, typed 20                                                                                                                                                                                                                                                                                                                                                                                                                | The far note fires                                                                                                                                                                                                                                                                                                                                                                                                                            |
  | RG14 | G1b  | Far weight saved past the note; reload; tick the next set untouched                                                                                                                                                                                                                                                                                                                                                                          | Not copied: the mark is read from the row                                                                                                                                                                                                                                                                                                                                                                                                     |
  | RG15 | G1b  | Before bed logged at 00:30                                                                                                                                                                                                                                                                                                                                                                                                                   | Recorded against yesterday                                                                                                                                                                                                                                                                                                                                                                                                                    |
  | RG16 | G1b  | Weight logged at 19:00                                                                                                                                                                                                                                                                                                                                                                                                                       | No Overnight line                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG17 | G1b  | Retype a movement with logged rows                                                                                                                                                                                                                                                                                                                                                                                                           | Roles, units, values and basis read the same                                                                                                                                                                                                                                                                                                                                                                                                  |
  | RG18 | G1b  | Add a second weight with the other column's kind                                                                                                                                                                                                                                                                                                                                                                                             | That kind isn't offered                                                                                                                                                                                                                                                                                                                                                                                                                       |
  | RG19 | G1a  | Move W from Monday onto Wednesday, a day it isn't otherwise due; log a set there; on Thursday take W off Monday in the week, and Change days to drop Wednesday                                                                                                                                                                                                                                                                               | Wednesday still lists W with its set; Change and un-tick there are accepted; a further move answers `started`                                                                                                                                                                                                                                                                                                                                 |
  | RG20 | G1a  | ✓ set 2 untouched, copying set 1's reps; amend set 1; replay set 2's ✓ with its `clientId`                                                                                                                                                                                                                                                                                                                                                   | The stored row comes back: the copied value, `copied`. Nothing is refilled from the amended set                                                                                                                                                                                                                                                                                                                                               |
  | RG21 | —    | Retired (Delta 2): Undo left G1                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG22 | G1a  | Move a workout, and separately Change days. Replay each request with its `change_id`. Then move the workout again and replay the first move, now superseded. Then drop a weekday, add it back, and replay the drop. Do the same where the dropped row began that day, so it was soft-deleted                                                                                                                                                 | The same success each time, with no second row and no second write. The superseded move's replay leaves the active destination unchanged. The drop's replay leaves the re-added weekday open. Change days' four bounds (§ Delta 6, decision 7) are its stated limits                                                                                                                                                                          |
  | RG23 | G1a  | Move one occurrence twice, then move it home. Replay the move home, then replay the second move                                                                                                                                                                                                                                                                                                                                              | Every row of the occurrence is cleared, and home lists W as due. The move home's replay answers the same success. The second move's replay answers `moved_home` and writes nothing                                                                                                                                                                                                                                                            |
  | RG24 | —    | Retired (Delta 2): Undo left G1                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG25 | —    | Retired (Delta 2): Undo left G1                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG26 | G1a  | An occurrence first due the day before G2's first day is moved onto that first day and logged there                                                                                                                                                                                                                                                                                                                                          | The move row holds both days and the occurrence key; the session's `activity_date` is the destination. **For `MOT-1`:** the destination is a day with activity; the source day has no verdict of any kind                                                                                                                                                                                                                                     |
  | RG27 | G1b  | No target; last time 50; set 1 typed 200 and kept past the note; set 2 untouched                                                                                                                                                                                                                                                                                                                                                             | Set 1 is `typed` and marked; set 2 is `last` 50, never `copied` 200                                                                                                                                                                                                                                                                                                                                                                           |
  | RG28 | G1b  | Target 50; set 1 typed 200 and kept past the note; the target is then edited to 200; set 2 untouched                                                                                                                                                                                                                                                                                                                                         | Set 1 stays marked; set 2 is `prescribed` 200, from the target, never `copied`                                                                                                                                                                                                                                                                                                                                                                |
  | RG29 | G1b  | Target 100; set 1 typed 150, no note; the target is then edited to 50; set 2 untouched                                                                                                                                                                                                                                                                                                                                                       | Set 1 stays unmarked; set 2 is `copied` 150                                                                                                                                                                                                                                                                                                                                                                                                   |
  | RG30 | G1b  | A marked set's field is retyped to a number that isn't far; the next set is ticked untouched. Then it is retyped far, and kept                                                                                                                                                                                                                                                                                                               | First: `typed`, the mark cleared, and the next set copies it. Then: `typed`, marked again                                                                                                                                                                                                                                                                                                                                                     |
  | RG31 | G1b  | Untick a marked set; ✓ it unchanged                                                                                                                                                                                                                                                                                                                                                                                                          | Restored `typed`, still marked                                                                                                                                                                                                                                                                                                                                                                                                                |
  | RG32 | G1b  | Detailed. Yesterday's Before bed and today's Before practice are logged; today's Weight is edited                                                                                                                                                                                                                                                                                                                                            | The 8% check measures from yesterday's Before bed                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG33 | G1b  | Before practice logged in lb, After practice in kg                                                                                                                                                                                                                                                                                                                                                                                           | "Practice: —" with the two-units explanation; no difference is shown                                                                                                                                                                                                                                                                                                                                                                          |
  | RG34 | v1.5 | A tap confirms a copy of 10; the source set is amended to 15 before the write is delivered                                                                                                                                                                                                                                                                                                                                                   | The stored value is 10, `typed`. Never 15. A contract example at G1: the rule is in ADR 0010's Delta, and no G1 code runs it                                                                                                                                                                                                                                                                                                                  |
  | RG35 | —    | Retired (Delta 2): Undo left G1                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG36 | —    | Retired (Delta 2): Undo left G1                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG37 | G1a  | ✓ a set; amend it; the first ✓ is retried                                                                                                                                                                                                                                                                                                                                                                                                    | `{ ok: true, applied: false }` with the amended row in `values`; no refill ⚠️ _Changed 2026-12-09, see § Delta 6._                                                                                                                                                                                                                                                                                                                            |
  | RG38 | G1a  | Move W off a day still ahead, and ✓ a set on its destination. Send Move back, then a move to another day. Un-tick the set, and send both again                                                                                                                                                                                                                                                                                               | `started` all four times. No row is superseded and none is cleared, with the set live or hidden                                                                                                                                                                                                                                                                                                                                               |
  | RG39 | —    | Retired (Delta 2): Undo left G1                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG40 | G1a  | Device A moves W; its response is lost; device B moves W home; A retries the move                                                                                                                                                                                                                                                                                                                                                            | `moved_home`; W stays home; no move is recreated                                                                                                                                                                                                                                                                                                                                                                                              |
  | RG41 | —    | Retired (Delta 2): Undo left G1                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG42 | —    | Retired (Delta 2): Undo left G1                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | RG43 | G1a  | W moves home (H). Later W is moved again (Z), and H is retried. Then W moves home again (H2), and H is retried once more                                                                                                                                                                                                                                                                                                                     | H's identical success both times. After the first retry Z is untouched and still active. H2 marks only Z's row, so H's marker stays on its own row                                                                                                                                                                                                                                                                                            |
  | RG44 | G1a  | Monday's W is missed. On Wednesday it is moved to today, and Move back is sent. Separately, the same with two other workouts already moved onto Monday. Separately, a move of W to Tuesday (not home). Then a ✓ on the restored Monday                                                                                                                                                                                                       | The move home lands: W is due on Monday again, unlogged, and nothing else on Monday changed. With two others moved onto Monday it still lands, consuming no cap, and the other two are unchanged. Past the window, the move home answers `out_of_window`. The Tuesday move answers `past_day`. The ✓ answers `closed_day`, because Monday is outside the writable window                                                                      |
  | RG45 | G1a  | Move W from Friday, a day still ahead, to Saturday. A program edit then takes W off Friday. Move back. Separately: Monday's W is missed and moved to today, Wednesday. A program edit takes W off Monday. Move back                                                                                                                                                                                                                          | `not_scheduled` both times, and nothing is written. W stays on its destination. Read again, that move's toast offers no Move back                                                                                                                                                                                                                                                                                                             |
  | RG46 | G1a  | Three writes that change nothing, each with its response lost, then an intervening change, then the retry. (a) A move of W to the day it is already on, then W is moved elsewhere. (b) An unchanged Change days, then a Change days that changes the days. (c) A move home that finds W home, then a new move of W                                                                                                                           | Each retry is a new request, as the stated bound says. (a) W moves back to that day, and the newer move is superseded. (b) The old selection is applied again, from its own effective day. (c) The newer move is cleared. Each retry writes its own stamp, so a second retry of it is recognised                                                                                                                                              |
  | RG47 | G1a  | Refusal precedence, one vector for each pair of conditions that can hold at once: `started` with `out_of_window`; `out_of_window` with `past_day`; `started` with `limit_reached`; `already_on_day` with `limit_reached`; and, for a move home, `not_scheduled` with `already_on_day`                                                                                                                                                        | The earlier word in P2's order each time, on both runners                                                                                                                                                                                                                                                                                                                                                                                     |
  | RG48 | G1a  | An adult's verified email has one unused, unexpired admission whose `household_id` is already set (a join admission, seeded directly). They sign in for the first time, and then `setupHousehold` is called directly                                                                                                                                                                                                                         | The sign-in lands on "not linked yet", never on setup, and the page carries nothing about the target household: no name, no id and no membership information. The action answers "not linked yet" (`not_linked`). No household and no membership are made, and the admission is untouched: still unused, with the household it was seeded with. Sentry's tag is `no_admission`                                                                |
  | RG49 | G1a  | The admit correction with `--apply`, and Clerk refuses with something unrecognised, times out, or fails on permission. A correction-layer case: the correction's own seam, with Clerk faked                                                                                                                                                                                                                                                  | Each fails closed: no admission row is written, and no raw Clerk error, URL, email or response body is printed or logged. A dry run of the same input calls Clerk nothing and writes nothing                                                                                                                                                                                                                                                  |
  | RG50 | G1a  | The admit correction with `--apply`, one vector for each. (a) A matching pending invitation is confirmed usable. (b) The same run again. (c) The invitation was revoked, or has expired. (d) An account already exists for that email, without the recovery flag and then with it. (e) An expired admission still stands, without the fresh-admission flag and then with it. (f) Two runs at once. A correction-layer case, with Clerk faked | (a) The admission is written, with `household_id` NULL, and no second invitation is sent. (b) No second admission: the standing one is returned unchanged, its expiry not extended. (c) Nothing is written. (d) Nothing is written without the flag, and with it the admission is written and nothing is sent. (e) Nothing is written without the flag, and with it the expired row is replaced. (f) One live create admission for that email |

  Concurrency cases (RG02's second half, a ✓ against a move home of its move, and P3's cap under two
  requests) run on a real Postgres, never PGlite or the fake.

- **If the PGlite spike fails,** the real runner uses embedded Postgres in CI, as `pnpm e2e:local`
  does (about 2 more PRs in chunk 0).

### Lanes: two gates

- **Gate A, a lane starts building UI against fixtures:**
  - chunk 0 merged, with its shapes, named fixtures and consumer proofs;
  - the cold dry run done;
  - the id, athlete and mutation ranges assigned, as the blocks of `lanes.ts`;
  - the board kept outside the repo; the register and the pending-screen marker in it. ⚠️ _Changed 2026-12-09, see § Delta 6._

  **It needs no applied migration and no thin slice,** so lanes build alongside chunks 1, 2 and 2w.
  The thin slice still proves the contract on one real path (`parallel-work.md` → Once lanes run, 5).
  What it finds is a contract change, with a cross-lane impact note.

- **Gate B, per shape, before its screen merges for real:**
  - its migration is applied;
  - the thin slice is green;
  - the producer-side golden proof and fake/real parity pass;
  - its § Replay contract case passes;
  - for L6, #845 has merged;
  - for Change days, migration (h)–(i) has dropped the old key (⚠️ _Changed 2026-12-01, see § Delta 5._).

  Until then, the screen merges only against its pending fixture.

- **Where each line of § Before lanes start went.** That list is superseded by this table:

  | Old item                                                             | Gate A                                                                                                                            | Gate B, per shape                                                                                                                             |
  | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
  | 1. Chunk 0 merged; migrations applied; a contract test on both sides | Chunk 0 merged. Each G1a K-shape has its named fixture, parsed in a test, and the **consumer** side: the lane renders the fixture | That shape's migration, of (a)–(e), is applied by `migrate.yml`; Change days needs (h)–(i) too. The **producer** side deep-equals the fixture |
  | 2. The cold first-PR dry run                                         | Whole                                                                                                                             | —                                                                                                                                             |
  | 3. The thin slice green on both runners                              | **Not in Gate A**                                                                                                                 | Whole                                                                                                                                         |
  | 4. `parallel-work.md` gates 1–6                                      | Gates 1, 2, 4, 5 and 6. Gate 2 is met by fixtures and consumer proofs                                                             | Gate 3, "observed landed": that shape's migration and writer are seen on `origin/main`                                                        |
  | 5. Per-lane ranges                                                   | Whole: `lanes.ts`, every block, not lanes L, P and O alone. ⚠️ _Changed 2026-12-09, see § Delta 6._                               | —                                                                                                                                             |
  | 6. The migration queue is written down                               | Whole: it is § Chunks → chunk 1. A lane builds against a pending fixture field                                                    | That shape's entry in the queue is applied                                                                                                    |
  | 7. The question queue and the order book                             | Whole, on the project's board, outside the repo. ⚠️ _Changed 2026-12-09, see § Delta 6._                                          | —                                                                                                                                             |
  | 8. #845 merged, or L6 moved to G1b                                   | **Not in Gate A**                                                                                                                 | For L6 only                                                                                                                                   |

- **A pending screen is unreachable from the app until its Gate B.**
  - **Where it is mounted:** only on the fixture preview route (`/design/program`, through
    `preview-registry.ts`). That route reads no data, its actions are in-memory fakes that write
    nothing, and nothing links to it. It is served in a production build, to a signed-in session, and
    shows synthetic people only.
  - **Where it is not:** no route under `app/p/`, `app/programs/`, `app/settings/` or `app/sign-in/`
    imports a pending screen or its action.
  - **Shown by a test, not by convention:** chunk 0e adds a guard, shaped like the import-pins test,
    that fails when a file outside the preview route, and not itself marked, imports a screen that
    marks itself pending (a `// pending-screen:` line above its first import). A screen drops its marker in the PR that passes its Gate B. ⚠️ _Changed 2026-12-09, see § Delta 6._ No env flag is added.

- **No writer moves into a lane in G1a;** chunk 2w stays the contract owner's. A future move is its
  own Delta, with a frontmatter change.
- **The board's review triggers** (not gates): fewer than three lanes active while work is available; a
  blocking contract request older than one working day; a lane waiting more than 20% of its time; more
  than two PRs blocked on shared ownership. Every change to a frozen contract gets a cross-lane impact
  note. The cold dry run repeats at each slice boundary.

### Chunks

- **Chunk 0 becomes 0a–0f: 11 PRs, 12 if its largest splits,** (⚠️ _Changed 2026-12-09, see § Delta 6._ It merged as sixteen.) as chunk 0's plan sizes it (its
  § The PRs). Every item of the in-place chunk 0 row has one home here, except the four that left
  chunk 0, listed last:
  - **0a** vocabulary: the shapes K4, K5, K9 and K11–K13 with their results (the extras' three
    writes; setup's and the starter's `existed`), the constants with their values (K8's soft-note
    constants, K12), the refusal words, the check that no G1 shape forecloses ADR 0010's confirmed
    value, K5's fixture with an unknown origin, and the proof that the read shapes omit `movedBy`
    and `clientId`;
  - **0b** temporal contracts. **0b-i** is the docs: the ADR 0007 amendment (dated weekdays, moves
    as facts, the settle invariant with its snapshot and its reason rule, G2's first day), ADR
    0010's dated Delta (§5's three rules, the no-op replay bound, and §1's placement of the new
    actions), and the personal name removed from `docs/programs/daily-five-default.md`. **0b-ii** is
    the shapes: K6, K7, K14 and the fold, `workoutDueOn`, the lock domain, the way back, the replay
    contract, and `MOVE_AHEAD_DAYS` derived from the day page's look-ahead;
  - **0c** verification: the PGlite spike with its fallback, both runners, the case-table
    groundwork and its first case, and RG34 as a contract example;
  - **0d** fixtures and copy: each G1a K-shape's named fixture with its consumer proof, and the copy
    deck;
  - **0e** ownership and the board: the guide moves (the four `app/programs/actions*` files go to
    `program-writers.md`), the six docs fixes, the per-lane ranges (`lanes.ts`), the pending-screen
    guard, and every live RG id registered in `register.ts`: an action entry against the writer capabilities
    it needs, its case landing with the writer PR that flips the last of them, and a component or
    correction entry against its owner's test (the ten retired ids are not registered) ⚠️ _Changed 2026-12-09, see § Delta 6._;
  - **0f** the freeze: the cold dry run, every replay row answered from a stored fact, and ADR 0010
    re-read against the frozen shapes;
  - **left chunk 0** (§ Delta 2, from its plan's panel):
    - the `btree_gist` probe, to chunk 1's plan, which records its result beside the migration it
      decides;
    - the starter constant and O2's tests on it, to chunk 2w's `copyStarter` PR, which The Daily
      Five's confirmation gates. It no longer gates Gate A;
    - each RG case's steps, to the chunk 2w writer that takes the case off pending;
    - K8's `FAR_WEIGHT`, to G1b, with L9.
- ⚠️ _Changed 2026-12-01, see § Delta 5._ **Chunk 1, one migration unapplied at a time**
  (10 PRs; 11 if the EXCLUDE is adopted). One migration per PR, with (h)–(i) and (l)–(m)
  each combined into one migration:
  - (a) the origin columns and `no_copy`, nullable, with the origin's member CHECK;
  - (b) the weekday dates and change-id stamps, nullable, with the range CHECK, and the backfill: one
    `UPDATE` with its row count stated in the plan, **not filtered on `deleted_at`**. A Neon restore
    branch is cut first and held 7 days; the inverse is `SET NULL`;
  - ⚠️ _Changed 2026-12-01, see § Delta 5._ (c) `workout_moves`, a new table, with K14's
    columns. The household-delete runbook's step table also gains the admissions row here,
    moved from (d);
  - ⚠️ _Changed 2026-12-01, see § Delta 5._ (d) `admissions`, with `used_client_id`, and with
    **no CHECK that forbids a `household_id` on an unused row** (§ Delta 4: a preset household
    is a join admission, reserved for in-app invites). Its plan also settles what keeps one live
    create admission per email (K13). It adds `admissions` to `HOUSEHOLD_GRAPH` but edits no
    household-delete runbook;
  - (e) `starter_slug`;
  - ⚠️ _Changed 2026-12-01, see § Delta 5._ (f) **once the dated writer is live:** in one
    transaction, lock the table, add `CHECK (effective_from IS NOT NULL) NOT VALID`, re-run the
    backfill, then assert no NULL remains;
  - (g) its VALIDATE;
  - ⚠️ _Changed 2026-12-01, see § Delta 5._ (h)–(i), one PR: the new weekday unique key,
    `uq_program_assignment_weekdays_period` (K7), then dropping the old weekday unique key,
    once nothing reads or targets it. (g)'s VALIDATE must be applied first. After the first
    add-back leaves a closed and an open row for one weekday, recovery is fix-forward;
  - (j) the origin CHECK, NOT VALID, with its cutoff after the writers are observed live;
  - (k) its VALIDATE;
  - ⚠️ _Changed 2026-12-01, see § Delta 5._ (l)–(m), one PR if adopted:
    `CREATE EXTENSION btree_gist`, then the EXCLUDE. Both run in the same migration,
    because an EXCLUDE has no `NOT VALID` step.

  The PRs for (g) and (k) carry a read-only production count of zero violating rows before merge.
  ⚠️ _Changed 2026-12-01, see § Delta 5._ **Deploy order and windows** (merge outside logging
  hours): (a), (b) and (e) behind a manual Vercel promotion gate, promoted only once the apply is
  confirmed, because the new build's inserts name every column and would fail with `42703` if it
  were served first; (f), (h)–(i), (j) and (l)–(m) with `lock_timeout = '2s'`, because they take
  `ACCESS EXCLUSIVE` on tables the day page reads or logging writes. After (f), an old
  deployment's write is refused, an accepted exception.

- **Proofs owed,** each a `db:verify` invariant plus a mutation that turns it red:
  - K14's key, each conjunct;
  - the cap counting only active rows;
  - no move is superseded or cleared while its destination holds a logged set, live or hidden;
  - the range CHECK;
  - the NOT NULL;
  - the new unique key;
  - non-overlap (adjacent days accepted, the same day refused, soft-deleted rows exempt);
  - the profile-consistency invariant;
  - the never-copy mark: a marked value is `typed`. Its mutations are a writer that drops the mark, a
    fill that copies a marked value, and a re-tick that loses it;
  - each replay lookup is scoped to the caller's household.
- **Erasure:**
  - `workout_moves` comes before `workouts` and `program_assignments` in both graphs, with the
    `assignmentRows` AND predicate;
  - `moved_by`'s SET NULL joins `NON_ABORTING_EDGES` with a new guard reason;
  - the runbook's step tables, and its "remove one program, workout or typed item" path, take
    `workout_moves` in the same PRs.
- **Letters elsewhere.** The list above wins. Where the signed-off text names a migration:

  | In place                                                     | Reads now                                                                        |
  | ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
  | K4's "Migration 1a"                                          | (a)                                                                              |
  | K4's "a later PR adds `CHECK …` NOT VALID", and its VALIDATE | (j), (k)                                                                         |
  | K7's new unique key "created under a new name first"         | ⚠️ _Changed 2026-12-01, see § Delta 5._ (h)–(i)                                  |
  | K7's "(1h)", dropping the old key                            | ⚠️ _Changed 2026-12-01, see § Delta 5._ (h)–(i)                                  |
  | K11's "migration 1e"                                         | (e)                                                                              |
  | Chunk 1's row: (b) "with the new unique key"                 | ⚠️ _Changed 2026-12-01, see § Delta 5._ (b) for the columns; (h)–(i) for the key |
  | Chunk 1's row: (f), (g), the origin CHECK and its VALIDATE   | (j), (k)                                                                         |
  | Chunk 1's row: (h), dropping the old key                     | ⚠️ _Changed 2026-12-01, see § Delta 5._ (h)–(i)                                  |
  | Chunk 5a's "O1 needs migration 1d"                           | (d), under Gate B                                                                |
  | § Before lanes start, item 1: "migrations 1a to 1e"          | (a)–(e), each under Gate B for its own shape                                     |
  | Chunks 3a and 4a, and "Can run in parallel … after chunk 2"  | Lanes start at Gate A; each screen merges at its Gate B                          |

- **Sizing.** The one current figure is in § Chunks, in order, whose table carries these ranges:
  **G1a is about 43 to 55 PRs** (⚠️ _Changed 2026-12-01, see § Delta 5_).
  - This Delta took chunk 0 from 4–6 to 6–8, chunk 1 to 11–13, and chunk 2w from 6–9 to 9–14 (the fold,
    `workoutDueOn` in each caller, and Undo by change id). That made 42 to 58.
  - § Delta 2 took Undo out: 2w gives back 2–3 (9–14 becomes 7–11), and 4a gives back 1 (4–6
    becomes 3–5). That made 39 to 54.
  - Chunk 0's plan then sized chunk 0 at 11, where 6–8 stood: 44 to 57. If its largest PR splits,
    chunk 0 is 12 and the top is 58.
  - Beta 0 built about three for each one planned, so expect more.
  - The external re-review adds nothing that is its own PR: text in 0b, one column in (a), one in
    (d), and one guard test in 0e.
  - **G1b's ranges are unchanged, but its criteria change:** L2, L8, L9, L12/L13, L17's G1b strings,
    K10, C2, C4, RG12–RG18 and RG27–RG33.

### Delta review log

**RT** is the Roadmap Thread's four-lens review of #852. **ER** is the external re-review of #852 at
`397aa8a4`, one commit before `b220c201` answered RT, so each ER row first says what `b220c201` had
already resolved.

| Finding                                                                                                                              | Disposition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A, C, D, E, F (prototype fidelity)                                                                                                   | Accepted: L2, L9, L12/L13, L8, Undo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| B (post-save grace)                                                                                                                  | Accepted: L6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| G, H (origin classification, golden outcomes)                                                                                        | Accepted: L3; three assertions per case                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| I (weekday index), K (admission oracle)                                                                                              | Accepted: K7; O1                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| J (Undo persistence)                                                                                                                 | Accepted, then simplified on the Roadmap Thread's review: change-id stamps, no table                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| L, M (lane serialization)                                                                                                            | Accepted: Gate A without migrations; Gate B per shape                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| N (occurrence identity)                                                                                                              | Accepted: K14                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| O, R                                                                                                                                 | Decided by the maintainer: streaks count from G2's ship day; a far weight is never copied                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| P, Q, S, T, U, V                                                                                                                     | Accepted: K4, the load basis, dates, export                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| The first lens panel's blockers (cancelling a move rewrote a past day; settling; the old key)                                        | Superseded by read-time dueness (no eager cancel), the settle rule, and (h) and (i)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Roadmap Thread P0: the purge against `change_id` FKs                                                                                 | Accepted, fix (a): no table, change-id stamps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| RT P1 1–2 (Undo's day; move twice then Undo; idempotency)                                                                            | Accepted: `undo_expired` defined from stored facts; supersede pointers; Undo's `clientId`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| RT P1 3 (P3 against K14)                                                                                                             | Accepted: P3 changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| RT P1 4–5 (the move branch's conjuncts; cancel rewriting the past)                                                                   | Accepted: read-time `workoutDueOn` with conjuncts; no eager cancel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| RT P1 6 (far copy with no target)                                                                                                    | Accepted: judged excluding the candidate; vector added                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| RT P1 7 (the register not in the tree)                                                                                               | Accepted: RG01–RG18 committed with assertions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| RT P1 8 (ADR 0010)                                                                                                                   | Accepted: § ADR 0010                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| RT P1 9 (the lock doesn't serialize a ✓)                                                                                             | Accepted: ✓, un-tick and amend take the profile `FOR SHARE`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| RT P1 10–12 (EXCLUDE; deploy windows; proofs)                                                                                        | Accepted: EXCLUDE only if the probe passes; windows (a), (b), (e); proofs listed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| RT P1 13–14 (an undone move hidden; O4)                                                                                              | Accepted: no Undo table, so no trail. ⚠️ Revised by the narrow re-review's P1-1: an undone move is now marked undone for 48 h, with its reason and `moved_by` cleared, then hard-deleted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| RT P1 15 (Put on and Take off already undo)                                                                                          | Accepted: existing inverses                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| RT P1 16 (Gate A)                                                                                                                    | Accepted: Gate A without migrations or the thin slice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| RT P1 17 (sizing)                                                                                                                    | Accepted: G1a about 42–58                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| RT P2s                                                                                                                               | Accepted: L4 marked; one code (`not_scheduled`); 2w stays; `LATE_GRACE_MS` in K8; a move home deletes (⚠️ revised in the final verification: it marks the chain undone); arithmetic; stale letters; G1b wording; decision rights listed; one `UPDATE` without a `deleted_at` filter; the profile invariant; O1's sink; the third delete path; the restore branch's 7 days; the export owned by `MOT-1`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| RT: ask the maintainer whether Change days and Take off may refuse while a move is active                                            | Not needed. Read-time dueness removes eager cancellation. Only Change days' one collision refuses (`already_on_day`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| RT: keep one grace test                                                                                                              | Partly: one inside and one beyond the grace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| RT: a personal-name PR now                                                                                                           | Not done: the maintainer placed it in chunk 0d                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| RT outside the diff: #846 K7 dropping today after a log                                                                              | Accepted: Change days applies from tomorrow when today is logged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Not reopened, as the review asked                                                                                                    | The G1a/G1b split; the fake runner; an audit table; streaks; the progression engine                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ER, carried P0: the purge against the `change_id` keys                                                                               | Already resolved at `b220c201`: there is no Undo table, so nothing is purged (§ Undo). Finished here: the latest change, the inverse and a repeat are each answered from the stamps (§ Undo, § Replay contract), and K7 stops a later change erasing a stamp (⚠️ revised later: undone markers live 48 h, then are hard-deleted; § Undo)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ER, carried P1: Gate A is still circular                                                                                             | Partly resolved at `b220c201` (no migration, no thin slice). Finished: the old list's items 1–8 are mapped line by line, and a pending screen is mounted only on the preview route, held by a guard test (§ Lanes)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ER, carried P1: one lock domain for schedule edits and logging                                                                       | Partly resolved at `b220c201` (`FOR SHARE` on ✓, un-tick and amend). Finished: one domain named, with its modes, its order, re-tick, and why a program edit is outside it (§ Workout occurrences → Locks)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ER, carried P1: live parents for a moved-in workout                                                                                  | Already resolved at `b220c201`: `workoutDueOn` needs the assignment on D and W live on both branches. Now also said of the move branch in so many words                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ER, carried P1: the repeat-move and Undo fold                                                                                        | Partly resolved at `b220c201` (supersede pointers). Finished: the chain, a move home deleting the whole chain (⚠️ revised in the final verification: it marks the chain undone), Undo's restore and `limit_reached` (§ Workout occurrences → the fold, § Undo). RG03 corrected: an undone move's reason is gone. RG23, RG24, RG25                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ER, carried P1: a later edit invalidating a logged destination                                                                       | Added: the move stands, the day stays due, and its sets stay readable and amendable as on any due day (§ Workout occurrences). RG19, and a `db:verify` invariant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ER, carried P1: a replay contract, checked in chunk 0                                                                                | Partly resolved at `b220c201` (stated for Undo and setup, with no stored fact named). Finished: § Replay contract names the fact each answer rests on and its limits; it is a 0b deliverable and a 0f freeze condition. `used_client_id` on `admissions`. RG20–RG23                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ER P1: the far-weight rule re-reads the past                                                                                         | Changed, on the maintainer's amended decision: a stored mark (`no_copy`), set when the note fires and the value is kept, cleared only by a new typed number (L9, L2, K4, K5). "Judged against its own reference" is removed. RG14, RG27–RG31; migration (a); proofs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ER P1: L13's Detailed reference against the prototype's `nearWeigh`                                                                  | Changed: the prototype's order, exclusions and fallback, step by step (L12/L13); RG32. `weighLines`' two-unit line is kept; RG33                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ER P1: an occurrence that crosses G2's first day                                                                                     | Added: both days and the occurrence key are kept; the completion is activity on its destination day; no verdict before G2's first day; the streak policy is `MOT-1`'s (§ Workout occurrences → Across G2's first day). RG26                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ER P1: ADR 0010 §5 and server-filled values                                                                                          | Added: the write carries what it showed and a revision of its source; the server stores the confirmed value, as `typed` when the source has moved (§ ADR 0010). RG34. A rule and an ADR Delta in 0b; nothing is built at G1                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ER sign-off 1: a disposition for each finding, checked                                                                               | This log. Each ER row was checked against the text before it was written                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ER sign-off 2: freeze blockers apart from G1b and G2 prerequisites; the register with steps                                          | § What blocks the freeze, and what doesn't. RG19–RG34 carry steps and expected outcomes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ER sign-off 3: keep the narrower scope                                                                                               | Kept: no Undo table, and the EXCLUDE only if its probe passes. The storage added is one flag (the maintainer's decision) and one column on the new `admissions` table (⚠️ revised later: undone and supersede columns were added since; § Workout occurrences, § Undo)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ER sign-off 4: chunk 0, the migration letters and the two gates agree                                                                | Each item of chunk 0 has one home in 0a–0f; one letter for each migration, (a)–(k) and (l)–(m); a table of every letter the signed-off text names; Gate B names (i). The Daily Five's confirmation stays a separate maintainer gate                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ER: the row "RT P1 6" above                                                                                                          | Superseded: judging an earlier set against its own reference, and that vector, give way to the stored mark                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Narrow re-review P1-1: the replay contract contradicted its own guarantee                                                            | Accepted: an undone change keeps a marker on its rows for 48 h, so a late replay answers `undone` and recreates nothing; a repeated Undo after a later change returns its identical answer; a ✓ replayed after an amend answers `applied: false` with the current row; no row calls convergence identical; 0b's ADR 0010 Delta records these; RG35–RG37                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Narrow re-review P1-2: inverse-still-fits was incomplete; un-ticked sets                                                             | Accepted: Undo re-runs eligibility, the same-day rule, `past_day`, the cap and weekday overlap atomically under the profile lock; an un-ticked set counts as logged; RG38, RG39                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Narrow re-review P1-3: the new weekday key wasn't defined                                                                            | Accepted: `uq_program_assignment_weekdays_period (assignment_id, weekday, effective_from) WHERE deleted_at IS NULL`, built in (h); the coalesce key superseded; the same-day soft-delete and reopen rules stated                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Narrow re-review H: state-based Undo and device-clock order were conditional                                                         | Resolved by the two items above: Undo is recognised by its own id on X's rows, and the full inverse is validated, so clock order can't reach an inverse that no longer fits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Final verification, P1-1's remainder: a move home deleted the chain; a reopened weekday row could be re-stamped                      | Preserved, not excepted: a move home marks the chain undone (RG40); every inverse soft-deletes and opens a copy, so a stamped row is never re-stamped (RG41); "latest" ignores undone stamps. No new table                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Final check at `ab9e21b3`: a move home could overwrite an Undo marker, and its replay could undo a newer move; copied opening stamps | Preserved, not excepted: a move home marks only rows not yet undone and recognises its own replay by its id first (RG42, RG43); current rows win over historical ones (RG41 extended). No schema change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| § Delta 2 (2026-11-30): the alignment pass against the roadmap's later rows                                                          | Accepted by the maintainer: server-side Undo leaves G1; a move's reason is optional; the starter's line; G1b doesn't gate G2; weigh-in wording on a child's profile (L17). Contract owner: the marker renamed `cleared`; ten RG ids retired and seven rewritten; the settle invariant; origin tolerance; two more ADR 0010 rules; `basis` decided before 7(b). The rows above are left as written: where they say Undo or `undone`, § Delta 2 now governs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Delta 2's panel (correctness, architecture), on the working tree                                                                     | All accepted. P2 offers Move back for a missed workout inside the window (RG44), and D11 and P2's `past_day` line carry the move-home exception. Whether a move with no reason excuses its day goes to `MOT-1` (ADR 0007 decision 5 requires a reason). The settle invariant runs both ways. A row dropped before its start is soft-deleted (RG09, with today logged). `out_of_window` is checked before `past_day`. L17 covers weigh-ins only, names both G1a strings, and its test lands in chunk 3a. A move home never leaves W due on no day (`not_scheduled`, RG45). P3's same-day-unique bullet is deleted. `moved_home` is a `PROGRAM_REFUSALS` member. K6's shape is labelled the table row. RG34's value is `typed` because the client supplied it. A superseded move's replay answers the same success, and a move home that found the occurrence home stores nothing                                                                                                                                                                                                                                                                      |
| ChatGPT narrow review at `9327c338` + the chunk 0 plan panel                                                                         | **Review P1-1,** accepted: a move home consumes no cap; home's eligibility is its regular schedule, ignoring W's own displacement; `already_on_day` means a different occurrence; cleared rows count for nothing; a ✓ on a restored past home faces the writable window (P4); RG44 extended. **P1-2,** accepted: `not_scheduled` joins `PROGRAM_REFUSALS`, with no new word. **P1-3,** accepted as the bound: all three writes that change nothing are named, for 0b's ADR 0010 Delta, with RG46. **P2s,** accepted: RG22, RG03 and RG38 extended; the invariant names superseding and clearing; RG47 names the precedence vectors; the second Change days sheet uses the weekdays effective on its effective day; 0b's ADR 0007 amendment separates the snapshot from the final verdict and keeps the reason rule. **Plan panel,** accepted: `restoreExtra`, the extras' result and refusals; setup and the starter answer `existed: true` (G1 rules, not the model); lane P's list enumerated and the setup module named; chunk 0 at 11 PRs with four items moved out; G1a about 44 to 57. **Maintainer:** moves reach as far as the day page does |
| § Delta 4 (2026-12-01): the maintainer's two decisions on admission                                                                  | Accepted. Signing in to a new account creates a household, for an admitted email: the admission stays the gate, and setup stays a screen. The admit correction creates the Clerk invitation first and writes the admission second (RG49, RG50). Joining is reserved by state, with no new column: a preset `household_id` is a join admission, which G1 answers "not linked yet" (RG48); `joined` is reserved in setup's result; (d) adds no CHECK against it. No conflict with `ID-1` keep-open item 3: a second membership stays `ID-1`'s. Not panelled                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| External review of § Delta 4 at `2416558b` (no P0, four P1, four P2)                                                                 | All accepted. **P1-1:** O1 names a create admission; the screen resolver and the writer share one eligibility predicate; RG48 covers the first sign-in and shows nothing of the target household. **P1-2:** K13's five-row Clerk outcome table; no blanket `ignoreExisting`; A5 and RG50 extended. **P1-3:** a repeated admit is bounded, with one live create admission per email, its mechanism left to (d)'s plan, and no email history. **P1-4:** chunk 0's PR 10 carries the register through RG50 (40 live); RG49 and RG50 are correction-layer cases. **P2s:** a role is not the record of create or join; invitation retention and cleanup are prerequisites of the correction's plan; nothing from Clerk is logged raw; a replay needs a consumed admission, and RG48 joins the replay row's cases                                                                                                                                                                                                                                                                                                                                          |

## Where this sits

- **The accepted prototype:** [`docs/prototypes/beta-1/`](../prototypes/beta-1/index.html), round 5.1,
  accepted 2026-11-30. Every criterion here is checked against it; where the two differ, this spec
  says so and wins (the same-day move, "not linked yet", a typed 0). From § Delta 2 it also differs on three
  more: the Undo toast becomes Move back, and a second move from a past day has none. A move reaches six days ahead, as far as the day page opens, not 13. Change days has no
  Undo. The starter's line is new.
- **Milestone:** [Beta 1](../milestones/beta-1.md). ⚠️ Its own note records the re-plan, but its feature
  table and exit criteria still treat the invite as Beta 0's exit. Beta 0 ended with the maintainer's own household on the fresh start
  (2026-11-26). The first outside family is now **Beta 1 gate 1 (G1)**; 3 to 5 groups are gate 2
  (G2; ⚠️ _Changed 2026-12-16, see § Delta 10:_ "groups", where it said "families"). Chunk 0
  rewrites the milestone's stale lines.
- **G1 is two releases** (maintainer, 2026-11-30):
  - **G1a — the invite.** Only what the invited family uses. They start on The Daily Five, which
    is all bodyweight.
  - **G1b — straight after.** The weight work, which came from the maintainer's own household's week
    of use. It is the same decisions, built second.
  - **G1b does not gate G2** (maintainer, 2026-11-30, § Delta 2). G2 may start once G1a has passed
    with the invited family. G1b is built alongside it.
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

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Gate                          | Settled                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------ |
| D1  | **The movement's load class decides its weight columns.** Loaded strength, often loaded, loaded carry and loaded for time have one built in; on "often loaded" a blank weight is bodyweight. Calisthenics, static hold, conditioning and mobility/skill get one only from ⋯ More. A plain ✓ item gets none                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | G1b                           | 2026-11-30               |
| D2  | **At most two weight columns.** The kind (held, backpack, vest, ankle, wrist, or ankle + wrist as one total) is a **label** a person can change. A vest is never combined                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | G1b                           | 2026-11-30               |
| D3  | **⋯ More is quiet:** an icon-only, muted control. A visible "Add weight" exists only inside it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | G1b                           | 2026-11-30               |
| D4  | **No weight × height type**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | —                             | 2026-11-30               |
| D5  | **Weight × distance and weight × time** types, and a **one-time retype** of the catalog movements that need them, keeping every logged value. Afterwards a type is set once again                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | G1b                           | 2026-11-30               |
| D6  | **Later sets copy the last logged set's weight and reps**, muted, under a line saying so. ✓ on an untouched prescribed weight records it as prescribed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | G1a (reps); G1b (weights)     | 2026-11-30               |
| D7  | **Every logged value keeps where it came from:** typed, copied from set n, as prescribed, as last time. A later engine must tell a typed number from a copied one                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | G1a                           | 2026-11-30               |
| D8  | **Once every set of an item is ticked, ⋯ More offers only the note** (the note is G2). A weight goes in by unticking a set, whose numbers stay in its fields. **"Add weight" asks which weight it is**: one answer, "No label" first, last time's kind chosen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | G1a (the rule); G1b (weights) | 2026-11-30               |
| D9  | **"Add an extra"** logs one item from the picker to today, outside the program                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | G1a                           | 2026-11-27               |
| D10 | **Weigh-ins:** one Weight by default, with its change since the last weigh-in in the same slot, and a soft note above an 8% change. **Detailed** (a household setting) adds Before practice, After practice and Before bed, and the Practice and Overnight differences                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | G1a (Simple); G1b (Detailed)  | 2026-11-27 to 11-30      |
| D11 | **Moving a missed workout:** any workout due in the last 7 days with no set logged (`MISSED_MOVE_WINDOW_DAYS = 7`, counted from the day it was first due) moves to today or a later day, as far ahead as the day page opens (`MOVE_AHEAD_DAYS`, six days; § Delta 2). ⚠️ _Changed 2026-11-30, see § Delta 2:_ only a move home may put it back on its past first due day, while that day is inside the window. **A reason is optional on every move:** Rest, Competition, Travel, Family or Other, with no health category. Whether a move with no reason excuses its day is `MOT-1`'s question (§ What blocks the freeze). **It is refused onto a day that already has the same workout.** At most 2 moved onto one day. Stored as a fact (from, to, reason, who, when). The old day reads "Moved to <day>", with " · <reason>" when one was given. G2's streak excusal is derived from the fact by one removable clause, and these are the same reasons | G1a                           | 2026-11-27, 11-28, 11-30 |
| D12 | **Per-athlete days:** Put on with chosen days; "Move day" is the primary control; Change days is one tap deeper; ⚠️ _Changed 2026-11-30, see § Delta 2:_ **there is no Undo.** A move's way back is Move back, and Change days' way back is Change days again. "Move" means one day; program to program is "Switch"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | G1a                           | 2026-11-27               |
| D13 | **A future start** with a 7-day preview                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | G1b                           | 2026-11-27               |
| D14 | **The picker shows "N picked · View"**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | G1a                           | 2026-11-30               |
| D15 | **"+ New item" asks** what is counted, then, unless it's "Just ✓", whether weight is usually, sometimes or rarely added, then Total or In each hand. The answers set the type and load class, once                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | G1b                           | 2026-11-30               |
| D16 | **The G1 starter is The Daily Five**, an editable copy. ⚠️ _Changed 2026-11-30, see § Delta 2:_ the app says **"Drafted with AI help; every rep checked by a person."**, which is true once the maintainer confirms the definition (O5), and **"No set ever goes to failure."** Its review stays internal. It carries no weights. A second tap makes no second copy. There is no default program                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | G1a                           | 2026-11-29, 11-30        |
| D17 | **Admission is email-bound, single-use and expiring,** and ends in-app where the household is created. The first family's second adult is bound by the existing `household-claim` correction, as an owner; in-app invites are G2. ⚠️ _Changed 2026-12-01, see § Delta 4:_ the admit correction also creates the Clerk invitation, and an admission issued with a household already set is reserved for those invites. ⚠️ _Changed 2026-12-16, see § Delta 9:_ the in-app join moves to the first free slot after the invite; until it ships, `household-claim` binds a co-parent, and joiners stay owners                                                                                                                                                                                                                                                                                                                                                 | G1a                           | 2026-11-26, 11-30        |
| D18 | ⚠️ _Changed 2026-12-01, see § Delta 5._ ⚠️ _Changed 2026-12-16, see § Delta 10:_ **the signed consent form is replaced by a tick.** At setup, and when another adult joins, each adult ticks "I'm 18 or older, and everyone I add will be 13 or older"; its version and time are stored per adult. No signed form exists. No birthday or age is asked: each athlete is "13–17" or "18 or older". Withdrawal is a deletion request, verified as § Delta 10 states                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | G1a                           | 2026-11-26, 12-16        |
| D19 | **The day comes from today's zone cookie** (`getActiveTimeZone`). A stored zone (athlete, with a household default) is G2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | G1a                           | 2026-11-26               |
| D20 | **The maintainer has no access path into a family's household.** Launch-week help, and entering a program a family asks for, happen over the parent's shared screen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | G1a                           | 2026-11-30               |
| D21 | **Nothing in G1 calls a model.** The LLM never authors a load (AGENTS.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | all                           | —                        |

## What Beta 0 taught, and the rule here

From Beta 0's own record: FAM-1 planned 23 PRs on 2026-11-14 and built 72, and the program contract
changed 36 times after the freeze.

| Lesson                                                                                                                                                   | Rule                                                                                                                                                                                                                                                                                              | Enforced by                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| States nobody drew drove contract changes                                                                                                                | **Six named risky cases** (§ Test), each a case-table entry                                                                                                                                                                                                                                       | The case table                                                                                         |
| The fake and the real writers disagreed (un-tick with refused input: "not found" in the fake, "bad value" in the real action), and only review caught it | **One case table at the server-action layer.** The real runner covers every action. The fake runner covers the actions the preview route uses. The fake imports the same zod schemas and the same refusal lists (K12)                                                                             | A test job; the maintainer doesn't merge on red (no check is required, AGENTS.md)                      |
| The count tripled                                                                                                                                        | **Ranges, until a chunk is planned.** Planned, discovered and unplanned are reported separately                                                                                                                                                                                                   | The status pointer, at each release                                                                    |
| Green alone failed in late plans                                                                                                                         | Each plan lists its importers, proofs and mutation patches before the panel reads it                                                                                                                                                                                                              | The plan template                                                                                      |
| Copy changed after screens existed                                                                                                                       | **One keyed copy deck,** read by the build (⚠️ _Changed 2026-12-09, see § Delta 6: three copy modules, one per lane, decision 12_). It holds no prototype-only strings (the About, grid and budget text)                                                                                          | A test that fails on a user-facing string with no key, in the files the lanes own                      |
| Privacy findings arrived after plans were done                                                                                                           | Each PR that stores something new updates the data inventory **in the same PR**, and names its erasure-graph position and whether it is exported                                                                                                                                                  | `db:verify` (graph completeness); the privacy lens                                                     |
| Lanes shared test data and ids                                                                                                                           | Per-lane id ranges and a test-athlete budget                                                                                                                                                                                                                                                      | The fixtures' id-file test                                                                             |
| Lanes wrote the same helper twice (two contract changes came from three lanes' first PRs)                                                                | **A cold first-PR dry run per lane** before the contract freezes: each lane lists the helpers, writers and shapes its first PR would add                                                                                                                                                          | The contract owner compares the lists; anything on two lists moves into the contract before the freeze |
| Merge churn came from a few shared files (about 233 of 378 commits on `main` touched one of six files)                                                   | **One file per entry** where nothing parses the file (changelog fragments already do this); no lane edits a generated list or an index table                                                                                                                                                      | `parallel-work.md` gate 6 (shared append-only files are sharded); `guides:check` for owned files       |
| The maintainer's queue set the pace (26 questions in one night; 19 open at the last handoff)                                                             | **Decision rights and one dated queue:** each question is stamped when asked and answered, recommendation first, five at most at a time. The contract owner decides an additive change (a new helper, fixture or preview state) the same day; a new field or a new list value is the maintainer's | The queue file (chunk 0); the median wait is reported at each release                                  |
| Lane load was lopsided (one lane went from 9 of 46 PRs to 20 of 72)                                                                                      | **A second builder named per chunk**, and load rebalanced at each slice                                                                                                                                                                                                                           | The order book at each slice (a report, not a check)                                                   |
| Late states came from data nobody imagined                                                                                                               | **Fixtures at launch scale with a named worst case per shape** (the longest name, the most items, a missing value, an archived athlete)                                                                                                                                                           | Chunk 0's fixtures; the six named cases                                                                |

## Before lanes start (the parallel-work gate)

⚠️ _Changed 2026-11-30, see § Delta 1._ It splits into Gate A and Gate B.

Lanes start only when every line below is true. Each is one of `docs/parallel-work.md`'s gates, or a
Beta 0 rule above, checked against `origin/main`, not a working tree.

⚠️ _Changed 2026-12-09, see § Delta 6: this list is superseded whole by § Lanes: two gates (Gate A
and Gate B). Its number ranges are `lanes.ts`' (lane O's mutations are 750–754), and its board
file is kept outside the repo (decision 1)._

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
8. **Open PR #845 (the per-row write queue) has merged**, or L6 is moved to G1b in a Delta. ✅ Merged
   2026-11-30 (`b3f7bb4c`). ⚠️ _Changed 2026-12-10, see § Delta 7._

After this spec merges, a change to a criterion is a dated **Delta** block at the top, never an
in-place edit (`write-spec`).

## The data contract (chunk 0)

Each shape lives in `packages/shared` with its zod schema, inferred type and a **named fixture**
parsed in a test. Each extends what exists, named here.

| #   | Shape                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Extends                                                                                                                                                                                     | G1                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K1  | `TRACKING_TYPES` + `weight_distance`, `weight_time`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `movements.ts`; the CHECK `movements_tracking_type_check`                                                                                                                                   | **G1b.** The const and the CHECK swap ship **in one PR** (`db:verify`'s `assertCheckCoversConst` checks both ways). `weight_time` keeps its time in `primary`, as `time_sets` does, and its weight in `load`. `weight_distance` keeps distance in `distance` and its weight in `primary`. **So the retype moves no stored value**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| K2  | ⚠️ _Changed 2026-12-24, see § Delta 11._ **Weight storage: a slot is a role, the kind is a label.** `primary` holds the type's own measure. **Where the built-in weight goes is one field per type in `TRACKING_TYPE_FIELDS`** (`builtInWeightSlot`), so no reader restates the rule: `primary` for `weight_reps`, `weight_distance`, `distance` and `reps` (their primary is free or already mass), **`load`** (new, mass) for `weight_time`, `time_sets`, `duration` and `count`, none for `check`. **`added`** (new, mass) holds the second weight, or a ⋯ More weight. A nullable **`kind`** column (text + CHECK: `held`, `pack`, `vest`, `ankle`, `wrist`, `ankle_wrist`) goes on `entry_set_quantities` and `prescription_quantities`. At most two mass values per set: built-in plus `added`. This cap is enforced by the app, not the database (the unique index is per slot); a db:verify assertion proves no set holds more than two | `quantity-slots.ts`; `TRACKING_TYPE_FIELDS`; `fillRowValues`; `itemUnit`; `entryUnitFor`; `prescribedText`; `csv/load.ts`                                                                   | **G1b.** New slot rows arrive through the seed (`seed.ts` DO NOTHING on code + dimension), with the composite-FK pairs first (lessons → composite FK). `fillRowValues` takes K5's column list, not the type. Each mass value carries its own unit. `entries.unit` keeps meaning what it means today for each existing type, and for the new types it is the unit of the non-weight measure (the distance's or the time's), so a `weight_distance` row logged before the retype reads the same as one logged after. The existing `vest`, `ankle` and `wrist` slots are left as they are and read as `added` with that kind; an expand → contract to retire them is G2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| K3  | ⚠️ _Changed 2026-11-30, see § Delta 1._ **Load class** (`LOAD_CLASSES`: `loaded_strength`, `often_loaded`, `loaded_carry`, `loaded_time`, `calisthenics`, `static_hold`, `conditioning`, `mobility_skill`) and **load basis** (`total`, `each_hand`, `each_side`). **Bodyweight-allowed is derived** (`often_loaded`, or `movements.is_bodyweight` on a loaded class), never stored. Not "family": `catalog/families.ts` already names the browse tree                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `movements` columns `load_class`, `load_basis` (text + CHECK, nullable; NULL reads as "not set": a weight-typed movement as its type's loaded class, any other as calisthenics, § Delta 11) | **G1b.** Catalog movements get theirs from a **reviewed slug map**, so the 626 approval hashes stay unchanged, delivered by the seed. Household movements are set once by "+ New item", in the writer `findOrCreateTypedMovement`, beside `trackingType`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| K4  | ⚠️ _Changed 2026-11-30, see § Delta 1 and § Delta 2._ **Value origin** (`VALUE_ORIGINS`: `typed`, `copied`, `prescribed`, `last`, plus `origin_set`). It is not "value source": `entries_value_source_check` means movement vs metric. **`unknown` is how a NULL reads in a DTO, never a stored value**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `entry_set_quantities`, `entry_sets` (for reps)                                                                                                                                             | **G1a.** Migration 1a adds **nullable columns only** (an insert from code deployed before the G1 writers must still succeed). After the G1 writers are deployed, a later PR adds `CHECK (value_origin IS NOT NULL OR created_at < '<cutoff>') NOT VALID`, and a further PR runs its VALIDATE. Pre-G1 rows stay NULL, and updates to them (`updateEntrySetRows`, a revive's soft-delete) still pass. **No origin can be claimed by the client:** an untouched field sends no value, and the server fills it (⚠️ _changed 2026-12-24, see § Delta 11:_ a weight carries the number shown) (`fillRowValues`: the copy, the target or last time) and records the origin; a typed field sends its value and is `typed`. `origin_set` is a smallint. Migration 1a's columns carry their member CHECK (`value_origin IN (…)`, which a NULL passes)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| K5  | ⚠️ _Changed 2026-11-30, see § Delta 1 and § Delta 2; changed 2026-12-24, see § Delta 11 decision 11._ `DayItem` columns and `DayRow` values                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `day-shapes.ts:dayPlanSchema`; `rowWriteSchema`                                                                                                                                             | **G1a:** each logged value carries its origin, and **today's and yesterday's unticked sets carry their values and origins**, so an untick survives a reload. **G1b:** each item lists its weight columns (slot, kind, unit, target, basis, built-in, prescribed or added). A fixture carries an unknown slot and an unknown field, and every reader tolerates both                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| K6  | ⚠️ _Changed 2026-11-30, see § Delta 1 and § Delta 2._ **Workout move** `{ id, profile, assignment, workout, firstDueDay, fromDay, toDay, reason?, movedBy, clientId }`. This is the table row, neither an input nor a read DTO: the `moved_by` column exists and nothing writes it _(maintainer, 2026-12-28)_, and the read DTO omits it and `clientId`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | new table `workout_moves`, household-scoped                                                                                                                                                 | **G1a.** `MOVE_REASONS = rest, competition, travel, family, other`; MOT-1's excused-day reason uses this list. `MISSED_MOVE_WINDOW_DAYS = 7`, `MOVE_AHEAD_DAYS` (the day page's `LOOK_AHEAD_DAYS`, six, derived from that constant and never typed twice; § Delta 2), `MAX_MOVED_ONTO_DAY = 2`. **One live move per (profile, assignment, workout, from_day), unique.** A moved workout that is missed again may move again; its new row's `from_day` is where it last sat, and the window counts from `first_due_day`. The cap is checked under a lock on the athlete's **profile** row (it counts per athlete per day, across programs). **The resolver, `isScheduledOn`, the un-tick writer and the amend writer read `workout_moves`:** a move adds its workout to the target day and removes it from the old day, so a ✓ on the new day is accepted and one on the old day is refused (`not_scheduled`). `moved_by` is an FK to `household_members.id`, `ON DELETE SET NULL`; the column exists and nothing writes it _(maintainer, 2026-12-28)_. Erasure: in `HOUSEHOLD_GRAPH` and `ATHLETE_GRAPH`, with the `AND` predicate `program_assignments` uses. Exported: no (a schedule fact, not a logged value), stated in the notice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| K7  | ⚠️ _Changed 2026-11-30, see § Deltas 1, 2 and 5._ **Per-athlete days, dated**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `assignDraftSchema` (+ weekdays, one or more); `program_assignment_weekdays` (+ `effective_from`)                                                                                           | **G1a.** The resolver (`resolveDayPlan`) **and** the ✓ check `isOnProgramThatDay` move to `assignmentDueOn` together (`scheduled.ts` says they must); `isScheduledOn`, which reads the program's own week, keeps doing so and gains K6's moves. **Weekday rows are dated:** `effective_from` (nullable: NULL means from the assignment's `active_from`, so existing rows and the deployed `putOn`, which writes all seven, need no backfill) and `effective_to` (inclusive, NULL while open). Adding a day writes a row from today. Dropping one sets `effective_to` to yesterday, or soft-deletes it if it began today; adding it back the same day revives that row. The new partial unique key (assignment, weekday, coalesce(effective_from, assignment start)) is created under a new name first, and the old key is dropped with it in (h)–(i). So a past day's list never changes. "Move day" writes a K6 row with `reason` empty, not a weekday change. There is no Undo of either (§ Delta 2). This is an ADR 0007 amendment, in chunk 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| K8  | ⚠️ _Changed 2026-11-30, see § Delta 1._ **Weigh-in slots** `BODYWEIGHT_CONTEXTS + pre-practice, post-practice, bedtime` (V1-32's spelling, which the CSV `context` column already writes), plus `WEIGH_INS_MODES = simple, detailed` and named thresholds `BODYWEIGHT_SOFT_CHANGE = 0.08`, `FAR_WEIGHT = { times: 2, lb: 20, kg: 9, eachTimes: 2 }` (placeholders, as the prototype has them) and `SURE_GRACE_MS = 1000`, beside `BODYWEIGHT_BOUNDS`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `bodyweight.ts`; `bodyweightSlot`; `households`                                                                                                                                             | **G1a:** the 8% note on the existing morning weigh-in. **G1b:** the three slots; a CHECK on `entries.context` for bodyweight rows only (NOT VALID, then VALIDATE in a later PR); a NULL context reads as `morning`; `households.weigh_ins_mode`. Marks V1-32 delivered                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| K9  | **Extra** `{ clientId, profile, day: today, movement, sets?, amount?, unit? }` (`unit` is a distance's, 2026-12-29; `weight?` in G1b, § Delta 11)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `entries`, outside any prescription                                                                                                                                                         | **G1a.** `amount` is the movement's own measure (reps, seconds or distance, by its type). Today only; removable while the day is open, and restored by `restoreExtra` (⚠️ _Changed 2026-11-30, see § Delta 2:_ a third write, the extras' own result and their refusals); exported                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| K10 | ⚠️ _Changed 2026-11-30, see § Delta 1._ **New item**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `newItemSchema`, `findOrCreateTypedMovement`                                                                                                                                                | **G1b.** `{ name, counts: reps \| time \| distance \| check, weight?: usually \| sometimes \| rarely, basis?: total \| each_hand }`. `weight` is required unless `check`. One exported table maps the answers to a type and a load class                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| K11 | ⚠️ _Changed 2026-11-30, see § Delta 1._ **The starter**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `seedProgramFixtures`' `World` path (`writers/program/seed-fixtures.ts`), not `copyWorkout`, which needs a live workout                                                                     | **G1a.** The Daily Five as one exported `World`-shaped constant, committed in chunk 2w's `copyStarter` PR (§ Delta 2) **after the maintainer confirms its definition** (`docs/programs/daily-five-default.md` says it is model-drafted and unconfirmed). "Make an editable copy" writes it through that path. Once per household: `program_blocks.starter_slug` (nullable, unique per household while live, migration 1e); a second tap answers "You already have a copy"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| K12 | ⚠️ _Changed 2026-11-30, see § Delta 1 and § Delta 2; changed 2026-12-24, see § Delta 11: three weight writes, and the row words `weight_required` and `item_changed`._ **Refusals**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `PROGRAM_REFUSALS`, `ROW_REFUSALS`                                                                                                                                                          | **G1a.** Row writes (✓, un-tick, re-tick, Change, `addExtra`, `removeExtra`, `restoreExtra`) join `ROW_REFUSALS`; program writes (`putOn`, `moveWorkout`, `changeDays`, `copyStarter`) join `PROGRAM_REFUSALS`, which already holds `limit_reached` (the cap); `setupHousehold` gets `SETUP_REFUSALS` (`no_admission`, `admission_used`, `admission_expired`; § Delta 2 took `already_member` out, for a state-based success). New reasons: `already_on_day`, `past_day`, `started`, `out_of_window`, `moved_home`, and `not_scheduled`, which is already a row word. Each action gets a `clientId` and a column: anyone, or owner only (at G1 every cell is "anyone"). No refusal sends a value or an id to Sentry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| K13 | ⚠️ _Changed 2026-11-30, see § Delta 1; changed 2026-12-01, see § Delta 4; changed 2026-12-23, see § Delta 10 item 4._ **Admission** `admissions { email (lower-cased), expires_at, used_at, household_id? }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | new table; the setup DAL                                                                                                                                                                    | **G1a.** **The admission is the gate: signing in to a new account creates a household for an admitted email only, and this is not open sign-up** (§ Delta 4). Issued by a guarded correction (dry run by default, the email from the environment); ⚠️ no forms (D18, § Delta 10). On `--apply` the same correction first creates the Clerk invitation for that email through the Backend API, and writes the admission only once Clerk has answered (§ Delta 4); no token: the match is the adult's verified primary email, read from Clerk's Backend API. On use its email is cleared and it records its household, so it is erased with it (`HOUSEHOLD_GRAPH`). An unused one is deleted 30 days after it expires by the correction's `--purge` mode, which the maintainer runs weekly (a runbook line), and a db:verify proof tests the purge query. Its own inventory line. **This reverses, for invitees only and until use, the schema's "no email column, deliberately"** (`schema.ts`, `households`). The waitlist's email stays `INVITE-1`'s question. The server checks it, because the Clerk access mode can't be read and production runs `Waitlist`. Setup needs a signed-in adult with **no membership** and an **unused, unexpired admission for their verified primary email, with no `household_id`** (a create admission; one issued with a household already set is a join admission, reserved and answered "not linked yet" at G1, § Delta 4). The household, the membership (owner) and `used_at` are written in **one transaction**, and `uq_household_members_clerk_user` keeps it single. With no admission the adult sees "not linked yet". That is where the second adult lands before `household-claim` binds them. An `ALLOWED_UNSCOPED` entry with its reason. The household name: required, at most 60 characters, no control characters, never in a header or filename |

## Acceptance criteria

A test can fail each one; the ones marked **checklist** are launch gates instead. **L** logging,
**P** programs, **C** catalog, **O** onboarding and ops. G1b criteria are marked.

### Logging

- **L1** ⚠️ _Changed 2026-12-24, see § Delta 11._ _(G1b)_ The day **shall** draw an item's weight columns from its movement's load class.
  A loaded class gets one built-in column, any other class none until ⋯ More adds one, and an item
  **shall** never have more than two.
- **L2** ⚠️ _Changed 2026-11-30, see § Delta 1; changed 2026-12-24, see § Delta 11._ _(G1b)_ **When** a weight field is untouched and ✓ is pressed, the system **shall** take
  the first of these that applies:
  1. the weight of the set before it, stored `copied`;
  2. the target, stored `prescribed`;
  3. on a built-in column with no target, last time's weight, stored `last`;
  4. on an often-loaded column, bodyweight (`is_bodyweight = true` and no mass value);
  5. on a ⋯ More column, no weight.

  **If** none applies on a built-in column, **then** it **shall** refuse with "Enter the weight,
  then ✓". A typed 0 means none on an optional or added column, and it **shall** be refused on a
  required one. Under a copy, the copy line **shall** say "0 = bodyweight" or "0 = no weight".

- **L3** ⚠️ _Changed 2026-11-30, see § Delta 1._ Every value a G1 writer stores **shall** carry an origin that the server recomputed
  (K4). A db:mutations patch that drops the origin in one writer **shall** turn `db:verify` red.
- **L4** ⚠️ _Changed 2026-11-30, see § Delta 1._ **While** an earlier set is logged, an unlogged set **shall** show its reps (and, in G1b,
  its weight) muted. ✓ **shall** store them `copied` from that set. A typed value **shall** be
  `typed`. The logged cell **shall** read "as set n" only while set n still holds that number, and
  "copied" otherwise. The announcement **shall** say "copied from set n" only when nothing was typed.
- **L5** **When** a set is unticked, its fields **shall** hold its numbers, including after a page
  reload (today and yesterday). **When** ✓ is pressed with nothing changed, the stored set **shall**
  equal the one before, values and origins, with ids and `client_id` excepted. A held quantity in a
  unit the item no longer has is the one exception: the ✓ leaves it out and takes what a new ✓
  would, the prescription's, origin `prescribed` (§ Delta 7, decision 2). ⚠️ _Changed 2026-12-10, see § Delta 7;
  changed 2026-12-24, see § Delta 11:_ a held weight whose basis no longer fits is left out too.
- **L6** ⚠️ _Changed 2026-11-30, see § Delta 1._ **If** ✓ is pressed while that set's own field holds an unsaved or in-flight change,
  **then** the system **shall** commit the change and keep the set logged. **It rests on #845**, a
  per-row client write queue, merged 2026-11-30 (`b3f7bb4c`), so a press while a write is pending is
  kept and sent when the save lands. ⚠️ _Changed 2026-12-10, see § Delta 7._ The component test holds the field's save open, presses ✓,
  then releases it, with no timer; the post-save grace is tested with fake timers (§ Delta 1).
- **L7** **When** every set of an item is ticked, its ⋯ More **shall** offer only the hint to untick
  a set (and the note, at G2). **When** "+ Add set" adds a set, the item **shall** stop looking done
  until that set is ticked, and an unticked added set **shall** offer "Remove set n". The workout's
  progress count follows contract invariant 13: an added set counts once it is logged. The first
  sentence (⋯ More's hint) ships and is tested with chunk 9: ⋯ More stays hidden in G1a; the
  rest of L7 is G1a's (§ Delta 7, decision 9). ⚠️ _Changed 2026-12-10, see § Delta 7._
- **L8** ⚠️ _Changed 2026-11-30, see § Delta 1._ _(G1b)_ "Add weight" **shall** ask which weight it is: one answer, "No label" first, last
  time's kind chosen. A second weight **shall** ask too, may combine ankle + wrist, and **shall**
  never combine a vest.
- **L9** ⚠️ _Changed 2026-11-30, see § Delta 1; changed 2026-12-24, see § Delta 11._ _(G1b)_ **If** a typed weight is more than `FAR_WEIGHT.times` its reference and more than
  `FAR_WEIGHT[unit]` above it (an each-hand column: `FAR_WEIGHT.eachTimes`), **then** ✓ **shall**
  store nothing and show the note. The reference is the target, or else the last weight logged in
  that column. A ✓ within `SURE_GRACE_MS` of the note **shall** be ignored. "Save N lb" or a ✓ after
  the grace **shall** store the number. A number stored past the note by a ✓ (not by Save)
  **shall** not be copied to later sets. A logged set's weight field gets the same note.
- **L10** ⚠️ _Changed 2026-12-24, see § Delta 11._ _(G1b)_ "Remove the weight" on a column added that day **shall** remove the column and
  the weights today's sets stored in it. Undo **shall** restore both from a server snapshot, and
  **shall** be withdrawn at the next write on that item.
- **L11** ⚠️ _Changed 2026-11-30, see § Delta 2._ "Add an extra" **shall** store one entry for today only. It **shall** be removable
  while the day is open, Undo after Remove **shall** restore it through `restoreExtra`, and it
  **shall** appear in the export. Each of the three writes **shall** answer the extras' own result
  and refuse as K9's table says (§ Changed shapes).
- **L12** ⚠️ _Changed 2026-11-30, see § Delta 1._ The weigh-in **shall** show one Weight and its change since the last weigh-in in the same
  slot. _(G1b)_ **While** the household is Detailed, "+ Add another weigh-in" **shall** offer Before
  practice, After practice or Before bed. In either mode every logged weigh-in **shall** show, and
  Practice and Overnight **shall** show whenever both ends exist.
- **L13** ⚠️ _Changed 2026-11-30, see § Delta 1._ **If** a weigh-in differs from its reference by more than `BODYWEIGHT_SOFT_CHANGE`,
  **then** the first ✓ **shall** store nothing and show the note. A ✓ within `SURE_GRACE_MS`
  **shall** be ignored, and a later ✓ **shall** store it. The reference is the last weigh-in in the
  same slot, or in Detailed, the nearest from the last two days.
- **L14** **While** a day other than today is shown, a "Today" control **shall** sit on its own row,
  and the day arrows **shall** keep their positions.
- **L15** Previous **shall** never show a bare number beside a weight column. A row with no stored
  weight under a column reads "— × 20 s". ⚠️ _Changed 2026-12-09, see § Delta 6._
- **L16** **After each action, focus shall land where the [accepted prototype](../prototypes/beta-1/index.html) puts it**, and the live
  region **shall** say what it says:
  - a refusal focuses its own field;
  - a soft note takes focus and the region stays quiet;
  - after Remove, Undo takes focus;
  - after an untick, focus stays on ✓ and the untick is said.

  Every control **shall** be at least 44 px, and the day page and every sheet **shall** fit 320 px
  with 200% text. Playwright, at the widths AGENTS.md names, plus 320.

### Programs

- **P1** ⚠️ _Changed 2026-11-30, see § Delta 1._ Put on **shall** require at least one weekday. **When** a day is not among an athlete's
  weekdays on that day, that athlete's day **shall** not list the workout, and a ✓ on it **shall**
  be refused (`not_scheduled`, K12). ⚠️ _Changed 2026-12-09, see § Delta 6._ **After** Change days, every past day's list **shall** be
  unchanged.
- **P2** ⚠️ _Changed 2026-11-30, see § Delta 1 and § Delta 2._ "Move day" **shall** move one athlete's one unstarted workout to today or a later day, up to
  `MOVE_AHEAD_DAYS` ahead, which is as far as the day page opens, across a week's end. **Refused:**
  - a started workout (`started`);
  - a past target (`past_day`), except a move home to a past first due day that is still inside
    `MISSED_MOVE_WINDOW_DAYS`;
  - a move home to a first due day past that window (`out_of_window`, checked before `past_day`);
  - a move home to a day W is no longer regularly due on, or any move to a day outside the
    athlete's assignment (`not_scheduled`); ⚠️ _Changed 2026-12-09, see § Delta 6._
  - a day already holding that workout (`already_on_day`); for a move home, that means a different
    occurrence of W on the target.

  A move's refusals are checked in this order, so the fake and real runners agree: `started`,
  `out_of_window`, `past_day`, `not_scheduled`, `already_on_day`, then `limit_reached` (P3). They are
  the last of eight steps, after ownership, the replay lookup and the horizon (§ Delta 6, decision 4;
  `PROGRAM_REFUSALS`' docblock is the one copy). A move to a day outside the athlete's assignment
  answers `not_scheduled`, and Move back follows the same rule. ⚠️ _Changed 2026-12-09, see § Delta 6._

  Change days **shall** name what it adds and drops. **There shall be no Undo of a move or of
  Change days.** The toast **shall** offer Move back after a move whose `from_day` is today or
  later, and after a missed workout's move whose `from_day` is its first due day and still inside
  `MISSED_MOVE_WINDOW_DAYS`. Move back **shall** send a plain `moveWorkout` to that day. Both toasts **shall** decide
  it the same way: a move home's from the re-read entry's `canMoveBack`, a plain move's from the
  receipt's `fromDay` (§ Delta 6, decision 10). ⚠️ _Changed 2026-12-09, see § Delta 6._ Otherwise
  the toast **shall** offer none, and it **shall** offer none when that day is home and W is no
  longer regularly due there. Change days' way back **shall** be Change days again, opened on the
  weekdays effective on its proposed effective day.

- **P3** ⚠️ _Changed 2026-11-30, see § Delta 1 and § Delta 2._ **When** a workout due within `MISSED_MOVE_WINDOW_DAYS` has no logged set and is moved,
  the system **shall** store one K6 fact. **Refused:**
  - a workout first due more than `MISSED_MOVE_WINDOW_DAYS` ago (`out_of_window`, counted from
    `first_due_day` and checked before `past_day`);
  - a move onto a day holding the same workout (`already_on_day`);
  - a move onto a day already at `MAX_MOVED_ONTO_DAY` (`limit_reached`), including under two
    concurrent requests (a real-only case). A move home is never refused by the cap.

  A reason **shall** be optional on every move, and a move with none **shall** be stored.

- **P4** ⚠️ _Changed 2026-11-30, see § Delta 1 and § Delta 2._ The old day **shall** read "{workout} moved to {day}", with the reason only when one was given. ⚠️ _Changed 2026-12-09, see § Delta 6._ The new
  day **shall** list the workout, and ✓ on it **shall** be accepted as on any due day, inside the
  writable window (`WRITABLE_DAY_RADIUS`). A past home restored by a move home **shall** list the
  workout again, and a ✓ there **shall** face the same window.
- **P5** _(G1b)_ Put on **shall** accept a start up to a named limit ahead (placeholder 56 days), and
  **shall** preview the next 7 days for that athlete.
- **P6** _(G1b)_ An item's type in the builder **shall** come from its movement. ⋯ More on a
  calisthenics or hold item **shall** add a prescribed weight (target and kind optional), the day
  **shall** show that column, and the frozen prescription text **shall** include it
  (`prescribedText`).
- **P7** ⚠️ _Changed 2026-11-30, see § Delta 1._ _(G1b)_ "+ New item" **shall** refuse a missing name, a missing count, or a missing weight
  answer unless the count is "Just ✓", and **shall** refuse a name already in the household or the
  library. The movement's type and load class **shall** follow K10's table and **shall** never
  change after that.
- **P8** **While** a picker sheet holds picks, its footer **shall** show "N picked · View". View
  **shall** list them with Remove and Put back. Cancel or ✕ inside "+ New item" **shall** return to
  the list with the picks kept.

### Catalog (all G1b)

- **C1** Every catalog movement **shall** have a load class, and a basis where it is loaded, from
  the reviewed map. A test **shall** fail on a slug with none.
- **C2** ⚠️ _Changed 2026-11-30, see § Delta 1._ The retype **shall** change only the listed movements. The catalog source and approval
  lines are edited, and the database rows change by a guarded correction (`household_id IS NULL`,
  slug in the list, `modality IS NOT NULL`, current type as expected, `EXPECT_*` count gates). Every value logged against
  them **shall** read the same after (K1 moves no value). A second run **shall** be refused.
- **C3** After C2, the append-only check **shall** fail any type change. Its one exception is a
  dated list of exactly those slugs. CAT-3 A3's plan point 5 ("a real type change is a new
  movement") is amended in that PR.
- **C4** ⚠️ _Changed 2026-11-30, see § Delta 1._ A corrected catalog field **shall** reach every database (CAT-3 A3). A test on a seeded
  database **shall** fail when it doesn't.
- **C5** A household **shall** be able to rename its own movement, as MOV-1's plan has it.

### Onboarding and ops

- **O1** ⚠️ _Changed 2026-11-30, see § Delta 1; changed 2026-12-01, see § Delta 4._ ⚠️ _Changed 2026-12-01, see § Delta 5._ An adult with an unused, unexpired **create** admission (`household_id IS NULL`) for their verified email and no household
  **shall** land on setup at their first sign-in: the privacy notice, the household name, then the
  first athlete. The household name **shall** be prefilled as "Home", and the person **shall** be
  able to change it. **Signing in to a new account creates a household only this way.** It is not
  open sign-up: without an admission, nothing **shall** be created.
  Creating it **shall** make them an owner and use the admission, in one transaction. The screen
  resolver and that transaction **shall** apply one shared eligibility predicate.
  **Refused, each a named test:**
  - no admission;
  - a used admission;
  - an expired admission;
  - an admission for another email;
  - a removed member (no admission);
  - a join admission, which is one issued with a household already set and is not built at G1
    (RG48). Nothing **shall** be written;
  - ~~a double submit~~ (⚠️ § Delta 2: no longer a refusal. A double submit makes one household and
    answers by K13's outcome table).

  An adult with no admission **shall** land on the "not linked yet" outcome: the screen says "Nothing
  is linked to this account.", and its last line points at the privacy notice's address. ⚠️ _Changed 2026-12-09, see § Delta 6._ That copy **shall** also be true of an
  adult who holds only a join admission: it **shall** not say that nobody has invited them, and
  it **shall** show nothing about the household that admission names (RG48; ⚠️ _Changed 2026-12-30, see § Delta 12_).

- **O2** ⚠️ _Changed 2026-11-30, see § Delta 2._ "Try the starter" **shall** show The Daily Five
  read-only with two copy-deck strings: "Drafted with AI help; every rep checked by a person." and
  "No set ever goes to failure." The first is true only once the maintainer has confirmed the
  definition (O5), and the starter **shall** not ship before that. A test on the starter constant
  **shall** fail on any set with no fixed target, such as an open "max" set. "Make an editable copy"
  **shall** create one household program, and a second tap **shall** say "You already have a copy"; the action answers
  `{ ok: true, existed: true }`, not a refusal.
- **O3** No zod schema in `packages/shared` and no component or form in `apps/web` **shall** name
  `birthdate`, `age` or `dob` (a test greps for them). The column itself, and the erasure and
  ownership code that lists every column, are excepted.
- **O4** ⚠️ _Changed 2026-11-30, see § Delta 1._ Every column of a table in `HOUSEHOLD_GRAPH` **shall** appear in
  `docs/privacy/data-inventory.md` §1a, or in the test's named list of non-personal columns, each
  with its reason (a test). Each G1 PR that adds one adds its line, and the
  notice line where one is owed. New in G1a:
  - the household name;
  - admissions (an invitee's email, until it is used or 30 days after it expires);
  - each athlete's own training days, a child's weekly schedule (`schema.ts` says this owes a privacy re-read);
  - move facts and reasons; the `moved_by` column exists and nothing writes it _(maintainer, 2026-12-28)_, so the
    notice's "we don't record who did what" stays true;
  - value origins;
  - extras;
  - ~~the signed form, held in Google Drive, which becomes a processor in §7;~~ ⚠️ _Changed
    2026-12-16, see § Delta 10:_ no signed form exists; each adult's 13+ tick, its version and time;
  - Clerk holding an invitee's email before sign-up.

  New in G1b: the three weigh-in times (the notice names them), added weight and its kind, and the
  household mode.

- **O5** ⚠️ _Changed 2026-11-30, see § Delta 1 and § Delta 2._ ⚠️ _Changed 2026-12-01, see § Delta 5._ _(checklist, before the invite)_
  - OPS-3's single-household restore, rehearsed;
  - the feedback link: the address in the privacy notice's "Asking for anything" section,
    **never the public repo's issues or a reply to the invitation**;
  - a tester guide;
  - runbooks for a wrong entry, account recovery and **consent withdrawal** (what is erased, using
    the erasure runbooks; the household's signed consent form is deleted with the household),
    each walked once. Consent withdrawal goes to the same address as feedback, in the privacy
    notice's "Asking for anything" section, never the public repo's issues or a reply to the
    invitation. ⚠️ _Changed 2026-12-16, see § Delta 10:_ there is no consent form to delete;
    withdrawal is a deletion request, verified as § Delta 10 item 5 states;
  - a one-page incident procedure;
  - the waitlist's retention, stated: an entry is removed when its invitation is sent, and
    otherwise every 30 days;
  - a withdrawn-movement runbook that states the gap plainly: a movement cannot yet be
    withdrawn from the catalog in-app. A backlog row covers that work after the invite;
  - The Daily Five's definition is confirmed (K11 requires it before chunk 2w's `copyStarter` PR commits it; the LLM
    may draft a definition a human confirms). The starter's first line (O2) is true only from
    then.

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
   - **a pre-retype row (G1b):** it reads "— × 20 s" (L15), and its values are unchanged; ⚠️ _Changed 2026-12-09, see § Delta 6._
   - **a household with no program:** the not-on-a-program page offers "Try the starter".

   Layout cases (two weight columns at 320 px) belong to Playwright.

4. **Real-only, stated:** locks, another household, the database clock, and races. The cap under
   two concurrent requests runs against a real Postgres in the e2e job.

## Chunks, in order

⚠️ _Changed 2026-11-30, see § Delta 1 and § Delta 2._ Ranges, not counts, summed from the table below. **G1a: about 43 to 55 PRs. G1b: about 15 to 21. G1: about 58 to 76** (⚠️ _Changed 2026-12-24, see § Delta 11:_ chunk 9 is about 21 PRs, so G1b is about 30 to 32 and G1 about 73 to 87; ⚠️ _Changed 2026-12-01, see § Delta 5:_ chunk 1 is 10 PRs, or 11 with the EXCLUDE), with the contract owner's G1b writers counted inside chunks 8 and 9
(no longer, for chunk 9: § Delta 11). Beta 0 built about three for each
one planned, so expect more. One migration unapplied on `main` at a time; a NOT VALID and its
VALIDATE go in separate PRs (AGENTS.md).

| #   | Chunk                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | PRs             | Why it is here                                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | ⚠️ _Changed 2026-11-30, see § Delta 1 and § Delta 2 (four items left it)._ **The contract:** K4–K7, K9, K11–K13 as shapes and fixtures; the copy deck; the case-table groundwork and its first case; the ADR 0007 amendment (dated weekdays, moves as facts); moving `lib/dal/day/`, the row actions and `lib/dal/program/` into `day-writers.md` and `program-writers.md`, so the contract owner's writer PRs don't edit a lane's guide; the six docs fixes in § Out of scope; the constants with their values (K8, K12); The Daily Five as a `World` constant, after the maintainer confirms its definition; the case-table spike (the real runner on PGlite, as `db:verify` uses, with a test seam on the DAL's client, which `lib/dal/recording-db.ts` says no test has today) | 11              | Every lane reads it. Beta 0's contract changed 36 times after its freeze                                                                                               |
| 1   | ⚠️ _Changed 2026-11-30, see § Deltas 1 and 5._ **G1a migrations, one at a time:** (a) value origin columns, nullable only; (b) weekday `effective_from` and `effective_to`, with the new unique key; (c) `workout_moves`; (d) `admissions`; (e) `program_blocks.starter_slug`; then, after the G1 writers deploy, (f) the dated origin CHECK NOT VALID and (g) its VALIDATE; (h) dropping the old weekday unique key (contract)                                                                                                                                                                                                                                                                                                                                                    | 10–11           | Expand, then contract. (a) precedes the thin slice; (b) P1; (c) P3; (d) O1; (e) O2; (f) only once every writer sets an origin; (h) only once nothing reads the old key |
| 2   | **The thin slice:** a reps item end to end, from fixture to fake to real action to the day page, with origin (L3), copy forward (L4) and untick across a reload (L5). Both runners green                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 2–3             | The contract is proved on one real path before anything widens it                                                                                                      |
| 2w  | ⚠️ _Changed 2026-11-30, see § Delta 2._ **G1a writers and actions, the contract owner:** weekdays in the resolver and the ✓ check (P1); `moveWorkout` and `changeDays`, with no Undo (P2, P3); `addExtra`, `removeExtra`, `restoreExtra` (L11); origins recomputed (L3) for these writers (the ✓'s and Change's are chunk 2's ⚠️ _Changed 2026-12-11, see § Delta 8._); `setupHousehold` and the admission correction with its purge and, from § Delta 4, its Clerk invitation step (O1, K13); `copyStarter`, with the starter constant and O2's tests (O2). ⚠️ _Changed 2026-12-10, see § Delta 7._ Each writer writes its RG case's steps when it takes the case off pending                                                                                                     | 7–11            | The serial path: each lane's screen waits for its writer. The order within it follows the lanes' order book                                                            |
| 3a  | **Logging G1a, lane L (screens):** L4–L7, L11, L12 (Simple), L13, L15, L16, L17 for G1a's two weigh-in strings, and P4's two lines on the day page (L14 shipped in #887) ⚠️ _Changed 2026-12-10, see § Delta 7._                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 5–7             | ⚠️ _Changed 2026-11-30, see § Delta 1._ After chunk 2                                                                                                                  |
| 4a  | ⚠️ _Changed 2026-11-30, see § Delta 2._ **Programs G1a, lane P (screens):** Put on with days (P1), the Move day and Change days sheets, and the move toast's Move back (P2), the missed-workout sheet (P3), the picker's View (P8)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 3–5             | ⚠️ _Changed 2026-11-30, see § Delta 1._ After 2w's writers for each sheet                                                                                              |
| 5a  | ⚠️ _Changed 2026-11-30, see § Delta 1._ **Onboarding and ops, lane O (screens and docs):** the setup and not-linked-yet screens (O1), the starter screen (O2), O3's and O4's tests, O5's runbooks, tester guide and incident page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 4–6             | O5's restore drill is the maintainer's and can start now. O1 needs migration 1d                                                                                        |
| 6   | **The invite week:** the maintainer's household runs the G1a build for a week; the real-only cases; the launch checklist. **The invite**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 1               | The G1a gate                                                                                                                                                           |
| 7   | **G1b migrations:** (a) types CHECK swap with K1's const; (b) `load`/`added` slot seeds + `kind` columns; (c) load class and basis columns; (d) the weigh-in context CHECK NOT VALID + the household mode; (e) its VALIDATE                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 5               | Order: (a) before the retype; (b) before any weight column; (c) before "+ New item" writes a class                                                                     |
| 8   | **Catalog G1b:** CAT-3 A3 (C4); the reviewed load-class map (C1); then the retype (C2, C3); MOV-1 (C5)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 4–6             | A3 first, or nothing corrected reaches production                                                                                                                      |
| 9   | **Weights G1b, lanes L and P:** L1, L2, L8, L9, L10, L12 (Detailed), L17 for G1b's weigh-in strings; P5, P6, P7                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 21 (§ Delta 11) | After chunks 7 and 8                                                                                                                                                   |

⚠️ _Changed 2026-11-30, see § Delta 1._ **Can run in parallel:** lanes L, P and O after chunk 2. The OPS-3 drill from today.

## Lanes

| Lane                  | Owns (frontmatter)                                                                                                                                                                                        | Reads               | Exit                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------- |
| L, logging UI         | `components/day/`, the bodyweight and day-nav files, `day-page.md`                                                                                                                                        | K4, K5, K8, K9, K12 | L criteria green on the case table and in e2e |
| P, programs UI        | `components/program-builder/`, the pages under `app/programs/` (not its four `actions*` files, which are the contract owner's and `program-writers.md`'s), `program-builder.md`                           | K6, K7, K10–K12     | P criteria green                              |
| O, onboarding and ops | `app/sign-in/`, `components/onboarding/` (setup, and the first run's read-only starter screen), `app/settings/`. The setup action is outside these: `apps/web/app/setup-actions.ts`, the contract owner's | K11–K13             | O criteria green; O5 checked                  |

Writers, queries, schema, shared shapes, the DAL, the picker and `docs/privacy/` stay with the
contract owner (see the frontmatter comment). A lane that needs a writer change asks for it. Until it
lands, the lane builds against a fixture marked _pending_ (`docs/parallel-work.md` → Once lanes
run). Chunk 0 sets per-lane id ranges and a test-athlete budget.

## Assumptions

| Assumption                                                                                                                                                                                                                                                                                | How to check                                                   | If false                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1 No logged row in production uses the `vest`, `ankle` or `wrist` slots                                                                                                                                                                                                                  | A read-only count in chunk 7's plan                            | If any do, chunk 7b's plan maps them before any reader treats them as `added`, so one set never shows two `added` values                                                                                                                   |
| A2 Most of the 626 library movements' load classes follow from modality, pattern, type and `is_bodyweight`, leaving a short list to review                                                                                                                                                | A script in chunk 8 counts the ambiguous ones                  | Chunk 8 grows                                                                                                                                                                                                                              |
| A3 The DAL can read a user's verified primary email from Clerk's Backend API                                                                                                                                                                                                              | Chunk 5a's plan, against the pinned SDK                        | No fallback through a dashboard-set claim (the repo can't read it); setup waits until it can                                                                                                                                               |
| A4 One family for two weeks gives enough signal for G2                                                                                                                                                                                                                                    | The maintainer, after the two weeks                            | —                                                                                                                                                                                                                                          |
| A5 (§ Delta 4) Clerk's Backend API can create an invitation for an email from the admit correction, and lets it tell apart the five outcomes of K13's table: created; a matching pending invitation that is usable; an account that already exists; revoked or expired; and anything else | The admit correction's plan (chunk 2w), against the pinned SDK | Whatever it can't tell apart fails closed, as the table's last row. If it can't create one at all, the maintainer invites from the dashboard, as today, and the correction writes only the admission: two steps, and the gate is unchanged |

## Out of scope

- **G2:**
  - streaks and excused days;
  - the history feed;
  - in-app invites, roles and confirm-it's-you; ⚠️ _Changed 2026-12-16, see § Delta 9:_ joining,
    revoking an invite and step-up on invite come first after the invite, and joiners stay owners
    (D17);
  - rotation;
  - program copy and archive;
  - the item note and the "Last time" peek;
  - a stored zone (the athlete's, with a household default, per `active-timezone.ts`);
  - an in-app consent record; ⚠️ _Changed 2026-12-16, see § Delta 10:_ none is collected. Each
    adult's 13+ tick is stored from the invite (D18);
  - the audit table;
  - retiring the `vest`, `ankle` and `wrist` slots.
- ⚠️ _Added 2026-12-16, see § Delta 9:_ **after the invite:** the operator Admit screen and
  deletion asked for in the app (`DEL-1`), both before the widening; the household rename; and
  `PURGE-1`'s scheduler.
- **After Beta 1:** program import (`IMPORT-1`), the MCP connector (`MCP-1`), offline, the
  progression engine.
- **Left G1 in § Delta 2, with no row yet:** a server-side Undo of a move or of Change days. The way
  back is another move or another change (§ The way back).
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
| An uninvited or removed account creates a household              | K13: a server-checked admission, in one transaction; O1's five refusals                                              |
| Per-athlete days change "due" for the maintainer's household     | K7: the resolver and the ✓ move together; weekday changes apply from today; P1's past-day check                      |
| The retype misreads logged values                                | K1: `weight_time` keeps time in `primary`, so no value moves; the guarded correction; an inverse correction is ready |
| Two parents move one workout twice, or past the cap              | K14's occurrence key and the profile lock (§ Delta 1); P3's concurrent case                                          |
| A family's data reaches a public place                           | The feedback link is an email, never the repo's issues; no refusal sends values to Sentry                            |
| The LLM rule                                                     | Nothing calls a model; the starter has no loads; the maintainer confirms its definition (O5)                         |

## Launch and rollback

- **Who sees it first:** the maintainer's household runs G1a for a week (chunk 6). Then one invited
  family, after their signed form is back and an admission is issued for their email. ⚠️ _Changed
  2026-12-16, see § Delta 10:_ no form; the family's adult ticks the 13+ statement at setup.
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
  export, and their signed form, which stays with the maintainer until they withdraw. ⚠️ _Changed
  2026-12-16, see § Delta 10:_ no signed form exists.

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
| `movedBy` unspecified, the first who-did-what record                                                                                                                                                                                                                                                                                | privacy P1, architecture                      | K6: FK to `household_members.id`, SET NULL; nothing writes it _(maintainer, 2026-12-28)_                                                                                                                                                                                                                                                                                                            |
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
