# TD — A Change or Undo from an out-of-date phone is not saved over a newer number

> Backlog: tech debt, "An Undo or Change can overwrite a number another phone saved that this page has
> not fetched yet". Branch: `fix/td-stale-change`, stacked on `fix/td-cancel-holds-still` and #1275.

## Goal

Two phones have the same workout open. One changes a set from 30 to 35. The other, still showing 30,
changes it to 32 or taps Undo, and today the 35 is replaced without anyone being told. After this PR
that save is refused, the row shows 35, and the person decides, as weigh-ins and practice minutes
already work _(maintainer, 2026-12-29)_.

**Where this sits.** Standalone. Roadmap alignment (2026-12-30): advances no milestone and gates
nothing. The API contract (ADR 0010) gets a dated Delta.

## What the code does today

- `amendRow` (`packages/db/src/writers/day/amend-row.ts`) locks the entry, checks it, and writes the
  numbers it was sent. It reads the stored row under that lock (step 7) but never compares it with
  what the phone was showing.
- `rowAmendSchema` carries the profile, the entry and the new numbers. Nothing says what was on screen.
- `rowResultSchema` already has the answer: `applied: false` is "the row as stored, not this write's
  effect", and its docblock names "a losing write". Only a replayed ✓ uses it so far.
- The other two amends compare `seenValue` with the stored value, tell a replay (stored equals sent)
  from a stale write, and show `AMEND_ERROR_COPY.staleWrite` with the latest number in the field.

## Acceptance

1. A Change whose `seenValues` differ from the stored row, and whose numbers differ from it too, writes
   nothing: no number, no origin, no `amended`, no `updated_at`. It answers
   `{ ok: true, applied: false }` with the stored row.
2. A Change whose numbers already are the stored row is accepted whatever `seenValues` says, so a retry whose
   first answer was lost still answers as it does today, unless another phone has replaced them since.
3. Undo is the same write and gets the same rule.
4. The row then shows the stored numbers, nothing typed is kept, and it says so, once on screen and once
   to a screen reader. Undo is no longer offered, nothing is sent again when focus leaves the row, and
   the workout can still collapse. Typing again clears the message and works as any Change.
5. A person's own correction is not refused because their first save's answer was lost.
6. A page loaded before the deploy sends no `seenValues` and saves as today. A page loaded after it still
   saves if the server is rolled back (an unknown key is dropped by the schema).

## Contract

`rowAmendSchema` gains one optional key; the result does not change.

```ts
/** The numbers the row showed when this was sent. A guard only: never stored, never logged. Absent
 *  from a page loaded before this shipped, whose Change is then written as it always was. */
seenValues: rowValuesSchema.optional(),
```

- **All of the row's numbers, not the changed one.** A Change sends every number, so a load changed
  here would also put back the reps another phone just changed.
- **Values, not a revision.** No read hands the page a revision, and `rowValues` is what it shows. A
  number changed away and back is the number the person saw, so accepting it is right.
- **`applied: false`, not a new refusal word.** ADR 0010 §5 already spells a losing write this way, and
  the screen needs the stored numbers, which a refusal does not carry. The page is also refreshed,
  since the action refreshes on `ok`.
- **The name** follows `seenValue` and `seenName`, the other guards of this kind. A bare `seen` would
  read as ADR 0010 §5's "what it showed" block.
- **ADR 0010** gets a dated Delta. Additive, so no `/api/vN`. It says:
  - `seenValues` is optional for good: requiring it later would break old clients.
  - It is for an online Change. §5 decides an outbox's writes by the client's timestamp, and there the
    loser may be the earlier tap; here it is the later one. So a write on the sync route does not carry
    `seenValues`, and one rule at a time decides a write.
  - An `applied: false` to a Change that carried it means the person's number was dropped: a client says
    so and shows `values`. It never resends without the person, except as in "A lost answer" below.
  - §5's "Not chosen: `expected_version`" stands for the sync route.
  - The comparison is of numbers as stored (`numeric(8,3)`), so a retry of a finer number reads as stale.
- **The whole row is compared** (invariant 37), so a client sends back exactly what it read. One that
  dropped a slot it does not know would have every Change refused: nothing saved, and nothing lost.

## File-by-file changes

| Path                                                                                                                                                  | Change     | What & why                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/src/program/pieces.ts`                                                                                                               | EDIT       | `sameRowValues`, moved from the day page's `sameValues` (`row-values.ts`), so writer, fake and screen compare one way.                                                                                                                                                     |
| `packages/shared/src/program/day-shapes.ts`                                                                                                           | EDIT       | `seenValues` on `rowAmendSchema`; the docblocks of the amend and of `applied`.                                                                                                                                                                                             |
| `packages/shared/src/program/{shapes,value-origins,row-values}.test.ts`, `src/test-support/contract-schemas.ts`                                       | EDIT / NEW | `seenValues` accepted, optional, refused when malformed; its origins dropped (invariant 34); `sameValues`' test moves here.                                                                                                                                                |
| `packages/shared/src/program/fixtures/results.ts`                                                                                                     | EDIT       | `ROW_RESULTS.staleChange`, the answer the fake and the writer both give.                                                                                                                                                                                                   |
| `apps/web/test/case-table/cases/change-stale.ts` + `index.ts`                                                                                         | NEW / EDIT | The table below as one case, on the fake and the real writer, so the two cannot drift.                                                                                                                                                                                     |
| `packages/db/src/writers/day/amend-row.ts`                                                                                                            | EDIT       | After step 7: `if (input.seenValues && !sameRowValues(input.seenValues, logged) && !sameRowValues(values, logged))` return the stored row with `applied: false`, before any write. It reads the row under the lock step 2 took, so two Changes in flight cannot both pass. |
| `packages/db/scripts/verify/day.ts`                                                                                                                   | EDIT       | The proofs below, in `verifyAmend`.                                                                                                                                                                                                                                        |
| `packages/db/scripts/mutations/1220`–`1224`                                                                                                           | NEW        | The guard removed; the replay exception removed; the comparison not reading the reps; the guard after the `amended` mark; the entry read without its lock (a race patch).                                                                                                  |
| `packages/db/scripts/concurrency/`                                                                                                                    | NEW        | Two Changes with the same `seenValues`, in flight together: one lands, the other answers `applied: false` with the winner's numbers. PGlite cannot show a lock wait.                                                                                                       |
| `apps/web/app/design/program/fakes.ts` + test                                                                                                         | EDIT       | The fake follows the writer, checked against each row of the table below.                                                                                                                                                                                                  |
| `apps/web/components/day/use-row.ts`                                                                                                                  | EDIT       | `amend(values)` sends `seenValues: target.values`, and the resend in "A lost answer". Its landed branch already takes `result.values`.                                                                                                                                     |
| `apps/web/components/day/use-change.ts`                                                                                                               | EDIT       | `commit` and `undo`: on `applied: false`, drop the draft and Undo's baseline, and set a new line kind, `stale`. Never `r.showError`: a row error blocks Collapse, survives retyping and brings Try again.                                                                  |
| `apps/web/components/day/row-values.ts`                                                                                                               | EDIT       | `sameValues` goes; its callers import the shared one.                                                                                                                                                                                                                      |
| `apps/web/components/day/change.test.tsx`, `app/p/[profileId]/row-actions.test.ts`                                                                    | EDIT       | The screen's cases; `seenValues` reaches the writer; a malformed one is refused.                                                                                                                                                                                           |
| `apps/web/components/day/day-copy.ts`                                                                                                                 | EDIT       | The visible line, `change.stale`.                                                                                                                                                                                                                                          |
| `apps/web/test/case-table/{coverage,real-runner.test}.ts`, `packages/shared/src/program/fixtures/lanes.ts`, `packages/db/scripts/mutations/README.md` | EDIT       | `amendRowAction` has its own case now; patches 1220–1229 registered to the lane; a row for each patch.                                                                                                                                                                     |
| `docs/features/{day-page,day-writers,program-contract}.md`, `docs/decisions/0010-api-transports.md`, `docs/tech-debt.md`, a changelog fragment        | EDIT / NEW | The rule, the ADR's Delta, and "no two devices race an edit" corrected in the set-edit row. The debt row itself is on the private tracker, closed at merge.                                                                                                                |

**What `amendRow` answers**, after every check it makes today (`not_found`, `closed_day`,
`not_scheduled`, `program_changed`, `bad_value` still win):

| `seenValues`  | Numbers sent | Stored row | Answer                                            |
| ------------- | ------------ | ---------- | ------------------------------------------------- |
| absent        | any          | any        | written, as today                                 |
| equals stored | any          | —          | written, as today                                 |
| differs       | equal stored | —          | written, as today (a retry; same numbers)         |
| differs       | differ       | —          | nothing written; `applied: false`, the stored row |

## What the person sees

The set shows 35 lb × 8 with its ✓ filled, and one line under it. No button: to change it anyway, type the
number again.

- **The line's words are the maintainer's choice** _(2026-12-30)_: **"Not saved. Another
  device changed this to 35 lb × 8."** The weigh-in's sentence ("That was changed on another device — the
  latest is showing now.") does not say the number was not saved, nor which number won.
- **A screen reader hears words the app already has:** "Bench press set 1 was changed elsewhere to 35
  pounds, 8 reps. Yours isn’t saved." (`announce.changedElsewhere`), once, from `commit` or `undo`. The
  "changed on another phone" sentence stays quiet for it, as for any save of this phone's own.
- **It goes** at the first key typed in the row, and when the stored numbers change again, so a line naming
  35 never sits beside 40.
- **What was typed is dropped,** as on a weigh-in. Kept, it would be sent the next time focus left the
  row, now carrying the newer number, and would overwrite it with no decision made.
- **Focus** stays where the save put it: the ✓ for Try again, the ✓ and Undo; wherever the person went for
  a blur.
- **A ✓ within 700 ms of the answer does nothing,** as after any Change, so it cannot un-tick the other
  phone's set.

**A lost answer.** Someone types 32; it saves, but the answer is lost, so the row says "Couldn't save". They
correct it to 35 and tap Try again. The page still shows 30, the store holds their own 32, and the rule
above would refuse them. So the row remembers the numbers of a save that got no answer (`retry`). If a
refusal comes back with exactly those numbers, it is sent once more with them as `seenValues`. That holds
only while the row still shows what it showed when that save was sent.

**Stated limits.**

- When the page has already fetched the newer number, nothing changes from today: the typed number stays,
  the line says "Not saved yet. Was 35 lb.", and leaving the row saves it (12c-iii). The refresh can come
  from this phone's own ✓ on another set while the person types.
- If another phone happened to save exactly the numbers this one sent and got no answer for, before this
  row has shown anything newer, the resend takes them for its own. The person typed that number, saw it and
  is replacing it, so nothing they have not seen is lost.

## Test plan

- **Writer** (`db:verify`, PGlite): each row of the table, on `weight_reps` with the load changed, then
  with only the reps changed; after a losing Change every column of the entry, set and quantities is as it
  was, `amended`, origins and each `updated_at` included; a retry of the same numbers has no `applied`
  key, sets `amended` and moves `updated_at` (its values alone could not fail); the refusals above still
  win over a stale `seenValues`.
- **Patches:** 1220 to 1223 each turn a named proof red.
- **Screen** (Vitest): a losing Change and a losing Undo: the number, the message, one announcement, no
  Undo, no second send on blur, the workout can collapse; retyping after it shows "Not saved yet. Was
  35 lb.", no Try again, and the next save lands; the line goes when the stored number moves again; a ✓
  inside 700 ms does nothing; a lost answer then a correction lands with one resend, and a real other
  phone's number after a lost answer is refused; a save whose `seenValues` match is unchanged; the
  `seenValues` sent is the row's shown numbers after an earlier Change this visit.
- **Action:** `seenValues` passes through; malformed answers `bad_value`; `applied: false` reaches the page.
- e2e: none added. The existing Change step covers a normal save.

## Risks / rollback

- **A false refusal would block a person's own correction.** `seenValues` comes from the same stored numbers
  the read returned, through the same `storedValues` conversion, so an unchanged row always compares
  equal. A Change over a Change uses the first one's answer (`entry.values` reads the override).
- **Deploy order:** none. No migration; both mixed pairings work (acceptance 6).
- **Rollback:** revert the PR.

## Out-of-scope / deferred

- The ✓ and the un-tick: a ✓ on a logged set already answers `slot_taken`.
- A number replaced on screen while it is being typed, by another phone's first ✓ (its own row).
- The client-timestamp comparison of ADR 0010 §5, which arrives with the outbox.

## Open questions

None. The line's words and the shared-shape edits were both answered on 2026-12-30.

## Review-response log (adversarial panel)

**Panel cost:** one round, three lenses, 2026-12-30. No finding was BLOCKING.
**Models:** high-stakes contract, write path · correctness: fable, architecture: fable, ux: opus · external:
owed on the diff · second pass: on the fixes.

| #      | Lens            | Finding                                                                          | Severity    | Verdict                                              |
| ------ | --------------- | -------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------- |
| C1     | correctness     | A correction after a lost answer is refused, and the typo is shown               | SHOULD      | Holds. "A lost answer" added, with tests             |
| C2, U3 | correctness, ux | A row error blocks Collapse, survives retyping, brings Try again                 | SHOULD / P1 | Holds. A `stale` line instead                        |
| C3     | correctness     | The retry row's proof and patch 1221 cannot fail on values alone                 | SHOULD      | Holds. Columns asserted, patch 1223 added            |
| C4     | correctness     | Two Changes in flight have no proof                                              | SHOULD      | Holds. A two-connection case added                   |
| A1     | architecture    | The Delta does not say how this sits with §5's timestamp; "online half" is wrong | SHOULD      | Holds. Reworded; the Delta's points listed           |
| A2     | architecture    | Name it `seenValues`                                                             | SHOULD      | Holds                                                |
| A3     | architecture    | The case table and named results are missing                                     | SHOULD      | Holds. Both added                                    |
| U1     | ux              | The sentence does not say the number was not saved, or which won                 | P1          | Holds. New words proposed to the maintainer          |
| U2     | ux              | A screen reader is not told the number                                           | P1          | Holds. Existing words used                           |
| C5, U5 | correctness, ux | A ✓ within 700 ms of a refusal is swallowed                                      | NIT / P2    | Kept on purpose, stated and tested                   |
| C6, U4 | correctness, ux | A number fetched mid-typing can still be overwritten                             | NIT / P2    | Today's rule (12c-iii). Listed as a limit            |
| C7     | correctness     | A retry finer than three decimals reads as stale                                 | NIT         | Stated in the Delta; no screen sends one             |
| A4     | architecture    | Origins test, the moved test, the action's comment                               | NIT         | Added                                                |
| A5     | architecture    | Invariant 37 owes a sentence                                                     | NIT         | Added                                                |
| A6     | architecture    | The debt row is not in the tree                                                  | NIT         | It is on the private tracker; said in the file table |
| U6     | ux              | "Another device" can be false after a lost answer                                | P2          | Closed by C1's resend                                |

### The diff's review, 2026-12-30

Read at `8af4ca44b`: correctness and architecture (fable), and one external read. P0 0. One P1, from the
external read, held at P2.

| #      | Lens                      | Finding                                                                                            | Severity | Verdict                                                      |
| ------ | ------------------------- | -------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------ |
| X1     | external                  | After a lost answer, another phone's equal number is taken for this phone's own                    | P1       | Held at P2: the second stated limit above. C8 narrows it     |
| X2     | external                  | After the resend, the refreshed page's number reads as another phone's, so the message and Undo go | P2       | Holds. Fixed, with a test                                    |
| C8     | correctness               | The remembered numbers outlive the page moving on, so a much later match is resent over            | P2       | Holds. Fixed, with a test                                    |
| C9, A9 | correctness, architecture | The plan said the comparison covers the tracking type's fields; it covers the whole row            | P2       | Holds. Corrected here, in the Delta and the schema           |
| C10    | correctness               | No test refreshes the page after a refusal; no slot case; two proofs' refusals                     | none     | The first two added. The refusals come first by construction |
| A7     | architecture              | Nobody owns what an online Change does once an outbox exists                                       | P2       | Holds. `API-1` in the Delta                                  |
| A8     | architecture              | The ADR's replay table changes without being named                                                 | P2       | Holds. Named in the Delta                                    |
| A10    | architecture              | The action's comment, the race file's header, this plan's file table                               | P2       | Holds. Corrected                                             |
| A11    | architecture              | `seenValues` was also a local's name in `use-change.ts`                                            | P2       | Holds. Renamed `lastValues`                                  |
| A12    | architecture              | No diagram of Change                                                                               | P2       | Holds. Added to architecture.md §2i                          |

The fixes were re-checked by correctness (fable) at `d87275a43`: each closes its finding. Two new P2s:

| #   | Finding                                                                                                     | Severity | Verdict                   |
| --- | ----------------------------------------------------------------------------------------------------------- | -------- | ------------------------- |
| C11 | Nothing tests what is remembered when the second try's answer is lost too                                   | P2       | Holds. Test added         |
| C12 | After that, the row says "Still 27.5 lb" though the first refusal said otherwise; the next save corrects it | P2       | Holds. Filed as tech debt |

An independent read of the changed test lines followed, on this branch joined with main:

| #   | Finding                                                                               | Severity | Verdict                                    |
| --- | ------------------------------------------------------------------------------------- | -------- | ------------------------------------------ |
| X3  | The moved comparison test no longer compares a number with an empty row, with no reps | P2       | Holds. Assertion restored, both ways round |
