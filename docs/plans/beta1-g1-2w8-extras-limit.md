# BETA1-G1 2w8 follow-up — an athlete can have at most 70 extras in a day

> Milestone: [beta-1.md](../milestones/beta-1.md). Spec: [G1](../specs/beta-1-g1-first-invited-family.md)
> § Changed shapes, K9. Writer: [chunk 2w](./beta1-g1-chunk-2w-writers.md) § 2w8.
> Status: reviewed, round 1 reconciled (log at the end).

## Where this sits

- **Pillar:** Beta 1, the first invited group. Follows the two extras PRs (#1300, #1308); gates nothing.
  A distance extra's unit picker comes next and shares only the add sheet with this.
- _Roadmap alignment (2026-12-29): advances `BETA1-G1` 2w8; gates nothing. Checked against the private
  roadmap's index and the public rows; nothing to add here, and no roadmap item moves._

## Goal

Nothing limits how many extras a day takes. By the security review's arithmetic on #1300, a script
could add about 3,277 of them in under half an hour, and that athlete's day would then fail to load,
with Remove and Clear this day on the page that no longer opens. **An athlete can have at most 70
extras in a day, and the refusal has its own message** _(maintainer, 2026-12-29)_.

## Acceptance

1. With 70 extras listed on a day, Add stores nothing and answers `limit_reached`; with 69 it stores one.
2. Two phones adding different extras at 69 store one between them, never two.
3. A retry of the Add that stored the 70th answers that extra, not a refusal.
4. A removed extra does not count. Undo of a Remove on a day holding 70 answers `limit_reached`, changes
   nothing, and can be tapped again.
5. Restore all brings back everything that is not an extra, and as many extras as fit, oldest first.
   The rest stay hidden under the same clear, so its banner and Restore all stay, and the page says how
   many and why.
6. The person reads that the day is full, never that what they typed is wrong. On a page that already
   lists 70, that line is under "+ Add an extra" before anything is picked or typed.
7. A refusal for the limit re-reads the day, so the line and the list agree.
8. The preview's fake answers 1, 3 and 4 as the writer does.

## Decisions

1. **`limit_reached` joins `ROW_REFUSALS`.** It is the program writes' word for the same thing (C35);
   `bad_value` would blame the number typed. Additive under [ADR 0010](../decisions/0010-api-for-native-clients.md)
   §2. Among the row writes only Add and Undo answer it. The `Record`s and `switch`es over the word stop
   compiling; two `if` chains do not, so they are named here: `useExtras`' Undo (`limit_reached` keeps
   the Undo and its `clientId`) and `extraNotDone` (no Reload). K9's "`ROW_REFUSALS` gains none" is
   amended in place, dated.
2. **`MAX_DAY_EXTRAS = 70`** in `packages/shared/src/program/limits.ts`, beside the other caps.
3. **Only listed (live) extras count.** The day read loads no removed one. So every write that makes an
   extra live holds the cap, or remove-and-restore passes it: **Add, Undo and Restore all**, the only
   three (the re-tick and the ✓'s revive are pinned to program rows).
4. **The count is read under an exclusive lock on the athlete.** `openProfile` takes the profile row
   `FOR SHARE`, which two Adds hold together, so both could count 69. A sibling, `openProfileExclusive`,
   takes it `FOR NO KEY UPDATE` as the first lock (never an upgrade from `SHARE`, which could deadlock);
   Add and Undo open with it. `openProfile` and its 2w4 pins are untouched, and Remove, the ✓, the
   un-tick, the re-tick and Change keep it.
   - `restoreClear` takes no profile lock today. It gains, in this order: `lock_timeout`; the profile
     by `isLiveProfile`, `FOR NO KEY UPDATE`, no row → `notFound` as today; then the clear's ids and the
     count, by that row's id.
   - Order stays profile → movement → entries, so no cycle is added.
   - Cost: an Add, an Undo or a Restore all waits for any row write in flight for the same athlete, and
     the reverse, each wait bounded by `lock_timeout` and holding a pooled connection meanwhile.
     `lockAthletes` already costs this. An insert's foreign-key check (`KEY SHARE`) does not conflict.
5. **Restore all restores what fits.** Only extras are capped, so a weigh-in, a practice and program sets
   always come back. An extra left out is never passed to `restoreHidden`, so it keeps `clear_day` and
   its token (only a `slot_taken` item loses them), and the banner offers it again. `RestoreClearResult`
   and the action's `ok` arm gain `pastLimit`, the number left out; `keptHidden` keeps its one meaning.
   This also covers a clear that itself holds more than 70. Rejected: refusing the whole restore, which
   holds a weigh-in behind a limit that is not its own.
6. **Add's order:** the cap is checked last, after `not_scheduled` and before the insert; the program
   caps are judged before the name, but here the later checks are cheaper to act on than a full day. The
   replay (step 3) is before it, so a retry is never refused. Undo checks it after "already live" and
   "cleared with its day".
7. **On a full day the button stays, with the full-day line under it** while 70 are listed. Hiding the
   button would unmount an open sheet when another phone adds the 70th. A tap checks midnight first,
   then a listed 70: it says the line and re-reads the day, so a page another phone has made stale
   corrects itself. A refused write's own line, which names the item, stays until the next tap on Add.
   `writeExtra` calls `refresh()` on `limit_reached` as on a success.

### Words

| Where                                     | Copy                                                                                                                                                                                                                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Under "+ Add an extra", with 70 listed    | "No room for another extra: a day holds at most 70. Remove one first."                                                                                                                                                                                                                |
| In the sheet                              | "Not added: a day holds at most 70 extras. Close this and remove one first."                                                                                                                                                                                                          |
| An Add refused after its sheet was closed | "{item} wasn’t added: a day holds at most 70 extras. Remove one, then add it again."                                                                                                                                                                                                  |
| Undo, while Add is offered                | "{item} isn’t back: a day holds at most 70 extras. To have it back, remove another, then add it again."                                                                                                                                                                               |
| Undo, otherwise                           | "{item} isn’t back: a day holds at most 70 extras."                                                                                                                                                                                                                                   |
| Restore all, some past the limit          | "Restored 12 entries. There was no room for 5 extras: a day holds at most 70. Remove some under Extras, then restore again." With none restored it opens "Nothing was restored." The existing sentences about replaced entries and an earlier clear follow the first when they apply. |

The number is `MAX_DAY_EXTRAS`, never typed. None offers Reload: the page has already re-read. The words
go to the maintainer; the recommended ones are built.

**The privacy notice.** Two sentences become incomplete: why a restore cannot bring an entry back, and
when Undo puts an extra back. The words are the maintainer's and the edit is the notice owner's, so both
are drafted for them, with the inventory's matching lines. **This PR does not merge before they do.**

## Files

| File                                                                                                         | Change                                                                |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `packages/shared/src/program/limits.ts`, `day-shapes.ts`, `writes.ts`; `clear-day-shapes.ts`                 | the cap, the word, `pastLimit`, the docblocks that said none is added |
| `packages/db/src/writers/ownership.ts`                                                                       | `lockProfileExclusive`: the lock and its timeout, in one place        |
| `packages/db/src/writers/day/row-steps.ts`                                                                   | `openProfileExclusive`                                                |
| `packages/db/src/queries/day/extras.ts`                                                                      | `roomForExtras`                                                       |
| `packages/db/src/writers/day/extras.ts`                                                                      | the cap in Add and Undo                                               |
| `packages/db/src/writers/hide.ts`                                                                            | the lock and the cap in `restoreClear`                                |
| `apps/web/lib/dal/entries.ts`, `clear-day-actions.ts`, `clear-day-banner.tsx`; `row-actions.ts`              | carry and say `pastLimit`; refresh on `limit_reached`                 |
| `components/day/day-copy.ts`, `use-row.ts`, `use-extras.ts`, `extras-section.tsx`; `lib/constants.ts`        | the words and where they show                                         |
| `apps/web/app/design/program/fakes.ts`                                                                       | the cap in Add and Undo                                               |
| Guides: `day-writers.md`, `delete-and-restore.md`, `day-page.md`, `program-contract.md`; the spec's K9 table | this change's sentences only                                          |

No migration, no new stored data, no new reader.

## Proofs

- **`db:verify`** (`verify/extras.ts`): 69 → stored, 70 → refused and nothing stored; a retry of the
  70th answers it; a removed one frees a place; another athlete's and another day's extras don't count;
  Undo at 70 refused and still possible after a Remove. Restore all with 69 listed and a clear holding a
  program row and 2 extras: the row and the older extra come back, the other keeps its mark and token,
  and a second Restore all brings it back once there is room. Each call site's lock (Add, Undo, Restore
  all; not Remove) is pinned from source, as 2w4's are.
- **`db:concurrency`:** at 69, each write against another of its own kind (two Adds, two Undos, two
  Restore alls of different clears): 70 live after each. Against itself on purpose: a write under the
  shared lock still waits for one holding the exclusive lock, so a mixed pair could not fail. The existing double-send now meets at the profile lock, so the later send answers from
  step 3 and never reaches the insert's skip. **Two athletes'** Adds with one `clientId` share no lock
  and still do, so mutation 1079 is proved by that case instead: the loser answers `not_found`.
- **Mutations** 1122 (Add has no cap), 1123 (Undo has none), 1124 (Restore all has none), 1125 (the
  count includes removed extras); on the race runner, 1126, 1127 and 1128 (Add, Undo and Restore all
  under the shared lock).
- **Unit:** the fake's cap; the sheet; the full-day line and its tap; Undo kept with its `clientId`;
  no Reload on a full day; the banner's words; `pastLimit` through the DAL and action; the refresh.

## Not doing

- **A cap on program rows or on hidden extras.** Hidden ones don't load with the day.
- **A `.max` on `DayPlan.extras`.** A read that refuses a full day is the failure this prevents.

## Review-response log

_Round 1 (2026-12-29): correctness and privacy (Fable), security and ux (Opus). No BLOCKING. Every SHOULD
was checked against the code._

| Finding                                                                                                                                    | Verdict                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Correctness 1: two `if` chains take the new word silently, so Undo dies and Reload is offered                                              | holds; decision 1 names both, with a test each                                  |
| Correctness 2, security 1: Undo's and Restore all's locks have no proof, and a `lock` argument breaks 2w4's pins                           | holds; `openProfileExclusive`, a pin per call site, three race cases, 1126–1128 |
| Correctness 3: "refused whole" could pass for a partial restore; no mutation on the count                                                  | holds; the design is now partial on purpose, proved with a mixed clear; 1125    |
| Correctness 4, ux 1: a page that is behind refuses, or says 70 above fewer                                                                 | holds; decision 7 re-reads the day on both paths                                |
| Security 2: `restoreClear`'s lock steps were unstated (timeout, a missing athlete)                                                         | holds; decision 4                                                               |
| Privacy 1: two notice sentences and the inventory become incomplete                                                                        | holds; § Words, the notice paragraph                                            |
| Privacy 2: a whole refusal holds a weigh-in behind the extras' limit, and a clear over 70 is stuck                                         | holds; decision 5 is reversed                                                   |
| Ux 2: Undo's refusal gives no way back                                                                                                     | holds; its words, by day                                                        |
| Ux 3, 4: Restore all's words read as false; "Not added" where nothing was tried                                                            | holds; § Words                                                                  |
| NITs: the line shown while full, the tap's order, the cost of the lock, the count's scope, why the cap is last, ADR 0010, the pinned lists | folded into the sections above                                                  |
| Security NIT: a list of `restoreHidden`'s callers                                                                                          | folded: pinned in `no-bare-unhide.test.ts`                                      |
| Security, outside the diff: a day's clears are uncapped, and the page loads one row for each                                               | filed as tech debt, not fixed here                                              |
| Ux, outside the diff: Undo is not described by its failure line                                                                            | filed as tech debt, not fixed here                                              |

_Re-check (2026-12-29): each lens read the fixes to its own findings._

| Finding                                                                                                                                    | Verdict                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| Security 1, still open: an Undo or a Restore all raced against an Add passes under the shared lock                                         | holds; each now races its own kind                  |
| Ux 3, still open: neither Restore all line covers replaced entries beside extras past the limit, and "12. 5" reads as 12.5                 | holds; one composed line                            |
| Ux NITs: Undo's longer line by whether Add is offered; focus goes to the outcome when nothing came back, and stays on the button otherwise | folded                                              |
| Privacy NIT: "already has 70 extras" is loose for a partial restore                                                                        | folded into the notice words sent to the maintainer |

**Diff review (2026-12-29, at `dd0b30b87`): correctness, privacy, security, and the external read.** 0 P0.

- **Correctness P1, holds:** nothing proved `lock_timeout` on the three exclusive writes, and the one
  assertion passed with the call deleted. The three now lock through one function,
  `lockProfileExclusive`, so the timeout has one call site; each write's own timeout is read at run
  time, the lock is pinned as each transaction's first statement, and mutation 1129 deletes the call.
- **External P1, held at P2:** a newest clear that keeps extras past the limit keeps an older clear out
  of reach. It needs a day past 70 extras across two clears, and the message says the way on. Filed.
- **External P1, held at P2:** Restore all does not read "archived" under its lock. `main` has the same
  gap and the entries stay in the household. Filed.
- **External P1:** the notice. Already a condition of the merge (§ Words).

**Re-check of the fixes (at `41f01b197`): correctness.** The P1 is closed; 0 P0, 0 P1, 2 P2, both fixed:
`lockProfileExclusive` is published by the package, so the import pins now refuse it in `apps/web`; and
the guides and the table above name where the lock lives. Mutation 1124 is re-cut to keep its count and
ignore the answer, so it reaches the proof it is for.
