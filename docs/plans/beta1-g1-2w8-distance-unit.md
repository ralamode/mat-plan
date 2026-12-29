# BETA1-G1 2w8 follow-up — an extra measured by distance records the distance, in the unit you pick

> Milestone: [beta-1.md](../milestones/beta-1.md). Spec: [G1](../specs/beta-1-g1-first-invited-family.md)
> § Changed shapes, K9. Writer: [chunk 2w](./beta1-g1-chunk-2w-writers.md) § 2w8.
> Status: reviewed, round 1 reconciled (log at the end).

## Where this sits

- **Pillar:** Beta 1, the first invited group. Follows the extras PRs (#1300, #1308, #1350); gates nothing.
- _Roadmap alignment (2026-12-29): advances `BETA1-G1` 2w8; gates nothing. Checked against the private
  roadmap's index and the public rows; nothing to add here, and no roadmap item moves._

## Goal

An extra like "Run for distance" logs only a plain ✓: none of the library's 25 distance items names a
unit, so there is nothing to store a number in, and the sheet says "A distance can’t be typed here yet."
**A unit picker goes beside the number** _(maintainer, 2026-12-29)_.

## Acceptance

1. For a distance item the sheet shows Sets, then Distance with Unit beside it. 2 and Miles is stored as
   one set of 2 mi, and the card reads "2 mi". 3 sets of 40 yards read "3 × 40 yd".
2. No unit is chosen for the person. A distance with no unit picked is not sent: Unit alone is marked,
   says what to do and takes focus. Picking a unit clears that message.
3. With Sets and Distance empty the extra is a plain ✓, whatever Unit shows, and no unit is sent.
4. A distance over its unit's ceiling (`quantityCeiling`), or with more than 3 decimals, is refused in the
   sheet with the reason, and by the writer with nothing stored. 150 is refused in miles and stored in
   metres.
5. `addExtraSchema` refuses a unit that is not a length, and a unit with no amount. The writer answers
   `bad_value` for a distance with no unit, even when its item has one, and for a unit on any other type.
6. A retry with the same `clientId` answers the stored extra. Changing the unit of a typed distance is a
   new attempt with a new `clientId`; changing a unit that is not sent is not.
7. A page left open across the deploy still logs its plain ✓. The other way round, the old server refuses
   the distance and stores nothing.
8. A count is stored as a count, whatever unit its item has.
9. The preview's fake answers 1, 4, 5, 6 and 8 as the writer does.
10. At 360px and 390px Distance and Unit share a row, nothing scrolls sideways, and every control is at
    least 44px tall. At 200% text they may stack.

## Decisions

1. **`addExtraSchema` gains `unit?`, one of `LENGTH_UNITS`** (in, cm, ft, m, yd, mi), a const beside
   `MASS_UNITS` with the same parity test, so the type is exact with no cast. `unit` is the amount's own
   unit, the name the read and the answer already use; G1b's `weight` carries its own inside it. The
   schema refuses a unit with no amount.
2. **A distance's unit is always the one sent, never the item's own.** The notice's "the unit you pick" is
   then true by construction. Rejected: fall back to the item's unit, which stores a unit nobody picked.
   Checked against [ADR 0010](../decisions/0010-api-transports.md) §2: an optional input is additive, and
   the one call that is now refused (a distance with no unit, on an item that has one) can't exist: no
   library distance item has a unit, a group's new item never gets one, and no `/api/v1` client is built.
3. **Nothing is preselected or remembered**, so a number is never stored in a unit the person did not
   look at. Rejected for now: remember the last unit; the notice's sentence would need another look.
4. **One rule, in `day-shapes.ts`:** `extraAmountFits(type, { sets, amount, unit })`, whose first check is
   that a unit is there exactly when the type takes one, and `extraUnit(type, sent)`, which names the unit
   stored. The sheet, the writer and the fake call them. "Takes a unit" is read from the type's slot
   (`TRACKING_TYPE_FIELDS`), and both switches are exhaustive, so G1b's `weight_distance` and
   `weight_time` stop the build until they are answered. The fixtures' second copy of the rule goes.
5. **A count is always `count`.** Today a count item's own unit is taken unchecked, so one in `lb` would
   store a weight under "How many", and under a notice that says "no weight". No such item exists. With
   this no extra reads its item's unit. Closes the tech-debt row about the notice's "no weight" (the Beta 1
   tracker, filed 2026-12-28).
6. **Sets may be left empty for a distance, and means one set.** One run has no sets to count. The hint
   says so, and the sheet sends `sets: 1`, so the contract doesn't change. Rejected: prefill 1, which
   makes a plain ✓ need a field cleared.
7. **A native `<select>`**, in the editor's order, as the workout editor's unit field is, with a disabled
   "Choose…" first. Rejected: six buttons, two rows at 360px and six tab stops.
8. **Layout:** Sets on its own row; Distance and Unit in a two-column grid that stacks only below 16rem,
   the editor's rule. At 360px each column is (328 − 12) / 2 = 158px.
9. **The sheet checks in this order:** the number's form, then that a unit is picked, then the shared
   rule. So a good number with no unit marks Unit, not Distance.
10. **Kilometres are not offered.** `UNIT_CODES` has no `km`; adding one is a seed change with its own
    review. Metres stop at 10,000, so a half marathon has no metric spelling until then. Filed.

### Words

| Where                     | Copy                                                                   |
| ------------------------- | ---------------------------------------------------------------------- |
| The fields                | "Sets (optional)", "Distance (optional)", "Unit"                       |
| Unit, nothing picked      | "Choose…"                                                              |
| Under the fields          | "Leave Distance empty to log a plain ✓. Leave Sets empty for one set." |
| Sets typed, no distance   | "Distance: type a number, or clear Sets for a plain ✓."                |
| A distance typed, no unit | "Unit: choose one, like Miles or Metres."                              |
| Not a number              | "Distance: a number like 22.5." (unchanged)                            |
| Too many decimals         | "Distance: at most 3 decimal places, like 3.107."                      |
| Over the unit's ceiling   | "Distance: at most 100 mi. Check the number and the unit."             |

The numbers come from the constants. "This logs a plain ✓. A distance can’t be typed here yet." goes.

**The privacy notice** says it in this PR: "A distance is stored with the unit you pick", with the
inventory's lines on what an extra stores (`data-inventory.md` § 1a). The words here and in the notice
wait on the maintainer, so this PR does not merge before they are approved.

## Files

| File                                                                                  | Change                                                                 |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `packages/shared/src/units.ts`, `program/writes.ts`, `program/day-shapes.ts`          | `LENGTH_UNITS`; `unit?`; the rule, its table and the docblocks         |
| `packages/shared/src/program/fixtures/build.ts`, `test-support/contract-schemas.ts`   | the seed's items carry no unit and none is dropped; a distance example |
| `packages/db/src/queries/day/extras.ts`, `writers/day/extras.ts`                      | the sent unit; the item's unit is no longer read                       |
| `packages/db/scripts/verify/extras.ts`, `scripts/mutations/`                          | the proofs below                                                       |
| `apps/web/components/day/extra-values.ts`, `add-extra-sheet.tsx`, `day-copy.ts`       | the field, reading it, the words                                       |
| `apps/web/app/design/program/fakes.ts`                                                | as the writer (#1331 edits this file too, in another function)         |
| Guides: `day-page.md`, `program-contract.md`, `day-writers.md`, `strength-logging.md` | this change's sentences only                                           |
| `docs/privacy/notice.md`, `notice-content.ts`, `data-inventory.md`                    | the distance passage only                                              |
| The G1 spec's K9: the shape row and the refusal table                                 | dated                                                                  |

No migration, no new reader. **New stored data:** a distance and its unit on an extra, in columns that
exist (`entries.unit`, `entry_set_quantities`), erased and exported as an extra's other numbers are.

## Proofs

- `units.test.ts`, `extras.test.ts`, `extra-values.test.ts`: the parity, the rule for every type with and
  without a unit, and each message.
- `extras.test.tsx`: focus on Unit, its message cleared by a pick, the unit in what is sent, both halves
  of 6, and "Change item" forgetting the unit.
- `row-actions.test.ts`: a unit with no amount, `lb` and `km` are `bad_value` with the DAL not called; `mi`
  reaches it.
- `fakes.test.ts`: metres sent for an item prescribed in yards answers metres; no unit refuses.
- `db:verify`: with the item's own unit `m`, `mi` sent is stored as `mi` on the entry and in the `distance`
  slot; no unit is refused with no row; 150 in `mi` and `m`; a unit on reps; a count item in `lb` stores
  `count`; a plain ✓ of a distance.
- New mutation patches: the item's unit used when none is sent; any type accepts a unit; a count takes its
  item's unit. 1072 and 1076 are re-cut for the changed lines around them, each `.expect` unchanged.
- `e2e/extras.spec.ts`: a distance added and read back after a reload. `day-page.spec.ts`'s sized walk
  opens a distance item: one row, 44px, no clipped text.

## Review-response log

Round 1, on the draft: ux-reviewer (Opus) 1 BLOCKING · 7 SHOULD · 3 NIT; architecture-reviewer (Opus)
1 · 6 · 3; correctness-reviewer (Fable) 0 · 8 · 7.

| Finding                                                                              | Response                                                                                               |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| UX B1: Unit wraps under Sets on every phone                                          | **Taken:** decision 8, acceptance 10.                                                                  |
| UX S1, S2: one run shouldn't need Sets; "all three" contradicts "(optional)"         | **Taken:** decision 6 and the words.                                                                   |
| UX S3, correctness N7: "a number like 22.5" explains nothing past a ceiling          | **Taken:** three messages. The 10 km limit is in the kilometres row.                                   |
| UX S4, S5: a missing unit marks Distance; the message stays after a pick             | **Taken:** decision 9, acceptance 2.                                                                   |
| UX S6: "1 × 2 mi" beside the app's own "400 m"                                       | **Taken:** acceptance 1.                                                                               |
| UX S7, correctness S5: the wrong e2e spec, and no proof of the layout                | **Taken:** both specs named.                                                                           |
| Architecture B1, correctness S3: the fixtures hold a second copy of the rule         | **Taken:** it goes. The preview's Vest weight extra is then a `count`, and its pin changes on purpose. |
| Architecture S1, S2, correctness N6: pin the signature; key it by slot               | **Taken:** decision 4.                                                                                 |
| Architecture S3: a literal const, not a derived enum                                 | **Taken:** decision 1.                                                                                 |
| Architecture S4, S5, correctness S7: files and spec rows missing                     | **Taken.** The inventory and the notice change in this PR.                                             |
| Architecture S6: say why decision 2 isn't breaking                                   | **Taken:** decision 2.                                                                                 |
| Correctness S1: a mass-only check still lets a count store miles                     | **Taken further than drafted:** decision 5, a count is always `count`.                                 |
| Correctness S2, S6: no proof fails on a fallback; two patches stop applying          | **Taken:** Proofs.                                                                                     |
| Correctness S4, S8: boundary tests; which layer refuses what; both deploy directions | **Taken:** acceptance 5 and 7, Proofs.                                                                 |
| Correctness N4, N5: the attempt's key uses what is sent; a new pick forgets the unit | **Taken:** acceptance 6, Proofs.                                                                       |
| UX N1: likely units first                                                            | **Not taken:** the editor's order, so the two unit fields agree.                                       |
| UX N2: Android's Done key may submit before Unit                                     | Nothing owed: it lands on Unit with its message.                                                       |
| The dead ADR link; 25 items, not 26; `distanceIn` left over                          | **Fixed.**                                                                                             |
