# DX-21 — every Server Action is proved to refuse a bad body and to answer a replay the same way

> Backlog: [plan.md](../plan.md) row [DX-21](../plan.md#dx-21). Branch: `docs/dx-action-boundary-tests` (this plan);
> the two implementation PRs take their own branches. Builds on [WP-1](./wp-1-shard-actions.md)'s boundary matrix.

## Goal

AGENTS.md → "Backend / API PR rules" makes four boundary tests MANDATORY for every mutating action,
"verified by TESTS, not review": unauthenticated → reject, wrong owner → forbid, bad body →
zod-reject, and replay → one effect and the same result. WP-1's matrix (`apps/web/test/action-matrix.ts`)
already runs the first two (plus the rate limit) over **every** registered action automatically, and
a type error or an on-disk cross-check stops an action from escaping it. **The other two are not in
the matrix.** They are written by hand in each module's test, and on main today 13 of 21 actions have
no bad-body test and 15 have no replay test (inventory below). So the rule holds for half its cases
because a person remembered.

This plan makes the two missing cases matrix rows, with the same "forgetting is a type error"
property the others have. It then makes it harder for a pull request to remove the proof: the
matrix's own machinery becomes a verifier path, and a small checker, run from main's copy, confirms
that every Server Action module is still wired into the matrix.

## Where this sits

Ops improvements, row 9 (a deterministic check that every Server Action has its boundary tests).
Pillar: CI and guards. No product milestone; standalone in the Beta 1 release. What comes next: PR 1
(the two rows and every action's bindings), then PR 2 (the integrity checker), which waits for
#1119's main's-copy verifier runner to be on main because both edit `ci.yml` and `.github/scripts/`.
_Roadmap alignment (2026-12-17): checked against the private roadmap; nothing to add here. The owning
public row is new (DX-21); WP-1 built the matrix this extends and is done._

## What is on main (the inventory)

Discovery is already deterministic: `test/source-scan.ts` finds every `'use server'` module under
`apps/web` (six today) and every `export async function` in it; the pinned module list
(`app/pages-need-a-session.test.ts`), the registry-beside-the-module check and the
"test beside it runs the matrices" check (`app/p/[profileId]/actions.test.ts`) make a seventh module
red until it has a registry and a test that calls `describeActionMatrices`. No action is excluded
(`excludedActionNames` pinned `[]`).

| Boundary case                                       | On main                                                     | After DX-21                                                  |
| --------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------ |
| Unauthenticated → refused                           | matrix row, every action                                    | unchanged                                                    |
| Rate-limited → refused                              | matrix row, every action                                    | unchanged                                                    |
| Wrong household / scope miss                        | matrix rows by scope (`profile`, `household`, `principal`)  | unchanged                                                    |
| Bad body → zod refusal                              | hand-written; 8 of 21 actions                               | **matrix row, every action**                                 |
| Replay → same answer, same `clientId` to the writer | hand-written; 6 of 21 (some of those assert something else) | **matrix row, every action whose body carries a `clientId`** |

Per action (from the fact sheet at the plan's head; "none" = not found by name):

| Module · action                                          | Bad-body test      | Replay test                               | Body carries `clientId` |
| -------------------------------------------------------- | ------------------ | ----------------------------------------- | ----------------------- |
| `p/[profileId]/actions.ts` · logBodyweight               | yes                | none                                      | yes                     |
| · logLifeActivities                                      | yes                | yes                                       | yes                     |
| · editBodyweight                                         | yes                | yes                                       | no                      |
| · editPractice                                           | yes                | yes                                       | no                      |
| · editRoutine                                            | yes                | none                                      | no                      |
| `p/profile-actions.ts` · renameAthlete                   | yes                | none                                      | no                      |
| · archiveAthlete                                         | none               | none                                      | no                      |
| · restoreAthlete                                         | none               | yes (writer called twice)                 | no                      |
| · addAthlete                                             | yes                | none (a spent-id refusal is not a replay) | yes                     |
| `setup-actions.ts` · setupHousehold                      | none               | yes                                       | yes                     |
| `programs/actions.ts` · createProgram, copyWorkout       | none               | none (`db:verify` named as the proof)     | yes                     |
| · putOn                                                  | yes (one field)    | none                                      | no                      |
| · renameProgram, saveWorkout, saveWeek, newItem, takeOff | none               | none                                      | no                      |
| `p/[profileId]/clear-day-actions.ts` · clearDay          | none               | none                                      | yes                     |
| · restoreClear                                           | none               | wording only                              | no                      |
| `p/[profileId]/row-actions.ts` · logRow                  | typed refusal only | none                                      | yes                     |
| · untick, retick, amend, reorderPrograms                 | none               | none                                      | no                      |

Step 1 of PR 1 re-derives this table from the bindings (the matrix prints it), so a miscount here
fails loudly rather than silently.

## Acceptance

- Every action in every registry has a bad-body row that sends a body zod rejects and asserts the
  action's exact refusal and that none of its writers ran. Omitting the body is a type error.
- Every action whose valid body carries a `clientId` has a replay row: two calls with the same body
  return equal results, and each writer received the same `clientId` both times (no app-level
  dedupe, no re-minted id). Which actions those are is a pinned, sorted list, so an action that stops
  carrying a `clientId` is an edit a person reads.
- The matrix's self-test (`test/action-matrix.contract.test.ts`) shows each new row going red on a
  fixture action that skips zod, one that mints its own `clientId`, and one whose answer differs
  between two identical calls.
- A PR that edits the matrix's machinery waits for the maintainer's approval (`.github/verifier-paths`).
- A checker run from main's copy fails a PR in which a `'use server'` module has no registry beside
  it, or a test beside it that never calls `describeActionMatrices` with that registry, or exports an
  action its registry does not name.

## The design, and why not a name-matching script

The Ops row's first sketch was a standalone script that maps each action to tests by import and
looks for an unauthenticated, wrong-owner and bad-body test. Rejected as the primary proof: a script
can only see that a test _mentions_ an action, not that it asserts the right thing, and the matrix
already proves three of the cases far more strongly (it calls the action, and the type system makes
an action without a binding unbuildable). Text matching would be a weaker second copy of the cases
we already have, and still blind to whether a "bad body" test sends a bad body. So the proof goes in
the matrix, and the script does the one thing the matrix cannot: it runs from main's copy, so the PR
under review cannot edit it.

### Row (d): bad body

`BindingBase` gains a required field:

```ts
/** A body zod rejects, and the action's whole answer to it. Required: a missing one is a type error. */
readonly invalid: { readonly body: () => FormData | object; readonly answer: Result };
```

The row: session as the module's principal, limiter allows, ownership lookup answers as for the valid
body; call the action with `invalid.body()`; expect `toEqual(invalid.answer)`; expect every writer in
`binding.writers` not to have been called. Two guards against a row that proves nothing:

- **The invalid body must differ from the valid one only where zod reads it.** Bindings build it as
  `validBody` with one field broken (a wrong type, an empty required string, a missing key), never
  from scratch, so the refusal can only come from the schema. A body that is refused for a different
  reason (a foreign profile id) answers `notFound`, not the invalid answer, and the row is red.
- **The answer is the exact envelope**, not `ok: false`. A form action's invalid answer is its
  `ActionState` refusal copy; a contract action's is `{ ok: false, reason: 'invalid' }` (`INVALID`
  in `programs/actions.ts`). An action that reaches its writer and fails there answers differently.

One body per action, not a list: the row proves that zod runs before the writer. What each schema
rejects is the schema's own unit test (`packages/shared`), not the boundary matrix's.

### Row (e): replay

No new binding field. The row runs for an action when its valid body carries a `clientId` (a
`FormData` with a `clientId` entry, or an object with an own `clientId` key). Each writer mock answers
its success value on both calls, as the real writer does on a replay (`ON CONFLICT` returns the first
answer: AGENTS.md → Idempotency). It asserts:

1. both results are `toEqual`;
2. each writer was called exactly twice, and the `clientId` it received is the body's on both calls
   (found by deep-searching the writer's arguments for the body's value, so the row does not depend
   on each writer's parameter shape);
3. the second call took the same path as the first: every mocked DAL function was called as many
   times on the second call as on the first, so no app-level "already done?" branch answered it.

"One effect" is the database's half: the writer's `UNIQUE` + `ON CONFLICT` behaviour. That is proved
in `db:verify` per writer, not here. PR 1 lists, for each action the row covers, the `db:verify` block
that proves its writer's replay, and any writer without one becomes a finding in that PR.

`REPLAYED_ACTIONS`, a sorted literal list in `test/action-matrix.contract.test.ts`, pins which
actions the row covers, compared with the derived set. An action that drops its `clientId` makes the
list wrong, so the change is visible.

### The integrity half (PR 2, after #1119)

1. **`.github/verifier-paths` gains the matrix machinery**: `apps/web/test/action-matrix.ts`,
   `apps/web/test/action-registry.ts`, `apps/web/test/source-scan.ts`,
   `apps/web/test/action-boundaries.ts`, `apps/web/app/p/[profileId]/mutating-actions.ts`. Their
   churn is low (seven commits across the five in the last month), so the maintainer's approval
   costs little, and a PR can no longer thin a row and grade itself green. The per-module
   `*.test.ts` and `*.registry.ts` files are **not** listed: every feature PR that adds an action
   edits them, and listing them would put every such PR behind the maintainer.
2. **`.github/scripts/check-action-tests.mjs`** (plain Node, no dependencies, spawns only `git`, so
   `run-base-verifiers.sh` can run main's copy against the PR's tree as data). For every file under
   `apps/web` (from `git ls-files`) whose first statement is `'use server'`:
   - its `<name>.registry.ts` and `<name>.test.ts` exist beside it;
   - the test's comment-stripped source contains one `describeActionMatrices({` call whose options
     include `testFile: import.meta.url` and `registry: ACTION_REGISTRY`, and imports
     `ACTION_REGISTRY` from `./<name>.registry`;
   - every `export async function <name>` in the module appears as a key in the registry file.
     It exits 1 naming each module and what is missing. It does not try to prove the rows run (no
     `describe.skip` detection beyond what hold-the-bar already fails). That stays the matrix's job.
     The vitest cross-checks stay; the script is their main's-copy twin for the three facts a PR could
     otherwise quietly delete.
3. **Where it runs:** CI's `quality` job, beside "Hold the bar" (before setup, plain `node`), and in
   `run-base-verifiers.sh`'s checker list. Its self-test, `check-action-tests.test.sh`, joins
   `guards:test`.

## File-by-file changes

**PR 1 — the rows** (`test/` and the six module tests; no CI change):

| Path                                           | Change     | What & why                                                                                                                                                             |
| ---------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/test/action-matrix.ts`               | EDIT       | `invalid` on `BindingBase`; rows (d) and (e) in `describeMatrixRows`; the derived replay set exported for the pin.                                                     |
| `apps/web/test/action-matrix.contract.test.ts` | EDIT       | Three red fixtures (no zod, re-minted `clientId`, differing answers) and the `REPLAYED_ACTIONS` pin.                                                                   |
| six `*.test.ts` beside the action modules      | EDIT       | An `invalid` binding per action (21). Hand-written bad-body and replay tests the rows now cover are kept: they assert more than the row (the field-level copy).        |
| `docs/features/write-path.md`                  | EDIT       | Invariant 1 names rows (d) and (e). Corrects "a new module adds three files and edits none": the pinned module list and the principal/rate-limit pins are hand-edited. |
| `docs/plan.md`, changelog fragment             | EDIT / NEW | DX-21's row ✅ for PR 1.                                                                                                                                               |

**PR 2 — the integrity checker** (after #1119 is on main; carries `verifier-change`):

| Path                                         | Change | What & why                                                                                                                                                                             |
| -------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/scripts/check-action-tests.mjs`     | NEW    | The checker above.                                                                                                                                                                     |
| `.github/scripts/check-action-tests.test.sh` | NEW    | Fixture trees in a scratch repo: a module with no registry, a test with no matrix call, a call in a comment, a call with another registry, an unregistered export, and the clean case. |
| `.github/scripts/run-base-verifiers.sh`      | EDIT   | One line in the checker list.                                                                                                                                                          |
| `.github/workflows/ci.yml`                   | EDIT   | One `quality` step after "Hold the bar". No new permission, secret or action.                                                                                                          |
| `.github/verifier-paths`                     | EDIT   | The five machinery files.                                                                                                                                                              |
| `package.json`                               | EDIT   | `guards:test` runs the new self-test.                                                                                                                                                  |
| `AGENTS.md`                                  | EDIT   | "Local hooks vs CI merge-gates" and "CI checks" name the new step.                                                                                                                     |

## Test plan

PR 1: `pnpm --filter web test -- action-matrix actions profile-actions setup-actions row-actions
clear-day-actions` locally (one package, filtered); CI's `quality` runs all of it. The contract
test proves each row goes red. Before pushing, delete one module's zod `safeParse` line in a scratch
copy and watch row (d) fail by name (the probe-by-deletion rule).

PR 2: `bash .github/scripts/check-action-tests.test.sh`; then `node .github/scripts/check-action-tests.mjs`
on main's tree prints nothing and exits 0.

## Risks / rollback

- **A bad body that never reaches zod** (refused by the ownership lookup first) would make row (d)
  prove the wrong thing. Mitigation: the row's mocks answer ownership as for the valid body, and the
  answer is asserted exactly, so a not-found answer is red.
- **Row (e) assumes a writer answers the same on a replay.** That is the writer's contract; a writer
  whose replay answer differs (`applied: false` after an amend, P79) is a writer-level case the
  `db:verify` block proves. The row mocks the plain replay only, and says so.
- **The checker's text parse is regex-based.** It reads comment-stripped source with the same
  regexes `test/source-scan.ts` uses (copied, not imported: main's copy must not load PR files, and
  `source-scan.ts` is TypeScript). A drift between the two is caught because both run on every PR and
  must agree on the six modules.
- Rollback: revert either PR; neither touches runtime code.

## Out-of-scope / deferred

- A foreign id inside a household-addressed body (invariant 13's per-module row) stays per module;
  the fact sheet could not confirm every module has it, so PR 1 lists which do and files a row for
  any that do not.
- Proving a schema rejects every bad shape (that is `packages/shared`'s own tests).
- Detecting a matrix call that never runs (`describe.skip`, an early return): hold-the-bar already
  fails an unexplained skip.

## Open questions

- None that block PR 1. PR 2's verifier-path additions put every edit to the matrix machinery behind
  the maintainer's approval; the maintainer may prefer a narrower list. Asked in the PR's
  "Needs a decision".

## Review-response log (adversarial panel)

> Panel cost: round 1, correctness ~183k tokens / 44 tool uses, security ~139k / 26.
> Models: high-stakes no · correctness-reviewer: Opus · security-reviewer: Opus (the workflow step
> and verifier paths).

### Round 1 (2026-12-17) — verdicts; the plan text is NOT yet revised

Every finding below was checked against the code by the author. All hold; the revision is owed
(next session). C = correctness-reviewer, S = security-reviewer.

| #    | Sev      | Finding                                                                                                                                                                                                               | Verdict and fix owed                                                                                                                                                                                                                                                                     |
| ---- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1   | BLOCKING | Inventory wrong: 25 actions, not 21; every one already has a hand-written bad-body test; 7 bodies carry `clientId` (not clearDay); line 70's "fails loudly" cannot work.                                              | **Holds** (verified: 6 modules, 25 exports; programs `actions.test.ts:216-283`). Rebuild the table; restate the Goal as "nothing forces the next action to have them"; hand replay tests exist for 2 of the 7 (logLifeActivities, setup); drop line 70.                                  |
| C2   | BLOCKING | Row (d)'s "refused for another reason" guard is circular; mocks never answer notFound; several zod refusals equal notFound by design.                                                                                 | **Holds.** Make it mechanical: assert the ownership lookup, `redirect`, `revalidatePath`, `refresh` and every module writer (`ALL_WRITERS`) were not called; the row builds the invalid body from the valid one with exactly one key changed.                                            |
| C3   | BLOCKING | No seam lets the self-test watch a row go red; the delete-`safeParse` probe fails for the wrong reason.                                                                                                               | **Holds.** Rows (d)/(e) bodies become exported assertion functions; the contract test `rejects.toThrow` per fixture. Probe swaps `safeParse(x)` for `{ success: true, data: x }`.                                                                                                        |
| C4   | SHOULD   | Row (e) check 3 cannot be built and proves nothing; setup answers a replay before the writer by design.                                                                                                               | **Holds.** Drop check 3. Row (e) = the body's `clientId` reaches whichever writer ran, unchanged; a binding may declare a replay answered before the writer (setup).                                                                                                                     |
| C5   | SHOULD   | Real writers answer `replay`/`created: false` on a replay; addAthlete redirects; alternative writers; body thunk mints ids; value-only search; no opt-out.                                                            | **Holds.** Optional `replayAnswer` per writer (required where a discriminant exists); build the body once; reuse the household row's throw handling; assert only writers that ran; search key `clientId` + value; opt-out in the pinned list.                                            |
| C6   | SHOULD   | An `excluded` registry entry escapes every row; its pins are in non-verifier test files.                                                                                                                              | **Holds** (same as S1). Main's checker fails on any `excluded` key.                                                                                                                                                                                                                      |
| C7   | SHOULD   | Checker cannot reuse `stripComments` (uses `typescript`); "must agree" compares nothing; `CHECKERS=` in `run-base-verifiers.test.sh` missing; must accept argv base.                                                  | **Holds.** Own tokenizer (blanks comments and strings), anchored matches; add to `CHECKERS` and the file table; fixture with `/*` in a string; delete "must agree".                                                                                                                      |
| C8   | SHOULD   | "Omission is a type error" unpinned; `invalid.body` looser than `ValidBodies`; `action-matrix.test.ts` missing from the table.                                                                                        | **Holds.** Type `invalid` through `ShapeBinding`/per envelope; `@ts-expect-error` pins in `action-matrix.test.ts`; add it to the table.                                                                                                                                                  |
| S1   | BLOCKING | PR can still exclude an action, change its scope, bind a stub `fn`, name a decoy writer, or edit `REPLAYED_ACTIONS` (all in non-verifier files).                                                                      | **Holds.** `action-matrix.ts` asserts `bindings[n].fn` is the module's export; row (d) uses `ALL_WRITERS`; move the excluded/principal/household/replayed pins into a new `apps/web/test/action-pins.ts` that PR 2 makes a verifier path.                                                |
| S2   | BLOCKING | Matrix call can be switched off: vitest config, `vi.mock` of the matrix or module, an explained skip, the call inside a string.                                                                                       | **Holds.** Verifier paths add `apps/web/vitest.config.*`, `test/server-only-stub.ts`, `packages/shared/src/test-support/comments.ts`; checker requires a top-level call, blanks strings, rejects `vi.mock`/`vi.doMock` of those specifiers. JSON-reporter runtime proof: filed as a row. |
| S3   | BLOCKING | Copied regexes miss other export forms (`export default async function` is allowed today), a non-first directive, inline `'use server'`, files outside `apps/web`.                                                    | **Holds.** Checker fails closed: any export other than `export async function`/`type`/`interface`; directive anywhere in the prologue; any tracked file with a `'use server'` line that is not a registered module. PR 1 drops `default` from `use-server-exports.test.ts`.              |
| S4   | SHOULD   | PR 2 table misses `run-base-verifiers.test.sh` and `.github/SECURITY.md` ("four checkers").                                                                                                                           | **Holds.** Add both.                                                                                                                                                                                                                                                                     |
| S5   | SHOULD   | Hostile file names: no `-z`, pathspec brackets, symlinks, `::error::` in printed paths, argv base.                                                                                                                    | **Holds.** `ls-files -z --full-name`; `execFileSync` with `--literal-pathspecs`; `lstat` fails a symlink; paths printed via `JSON.stringify`; fixtures for each.                                                                                                                         |
| S6   | SHOULD   | Row (e) must require auth, limiter and ownership to run again on the replay; "first answer" holds only within the caller's scope.                                                                                     | **Holds.** Name `sessionUserOrNull`, `checkMutationLimit`, the ownership lookup as called on call 2; reword; PR 1 lists a cross-scope `db:verify` replay per writer, a missing one is a finding.                                                                                         |
| S7   | SHOULD   | "Waits for the maintainer" cites an unwired gate (check not required, environment has no reviewer); brackets in a verifier path unpinned.                                                                             | **Holds.** State the preconditions; name the board's shipit HOLD as today's control; bracket-path cases in `run-base-verifiers.test.sh` and `test_board.py`.                                                                                                                             |
| NITs | NIT      | Commit count (5, wider importers); invalid answers vary (`bad_value`, setup's, `LIMIT_REACHED`); cite `lib/dal/*.test.ts` beside `db:verify`; ci.yml step: no event `if:`, no `env:`/`${{ }}`, runner-Node APIs only. | Fold in the revision.                                                                                                                                                                                                                                                                    |

To file as tech-debt rows (outside the diff or deferred): `editRoutineAction` checks `profileId` with
`typeof`, not zod (C, `app/p/[profileId]/actions.ts:460-465`); the `quality` checkout lacks
`persist-credentials: false` (S); a mutating Route Handler escapes the checker (S; none exists today);
the vitest JSON-reporter runtime proof (S2's stronger option).
