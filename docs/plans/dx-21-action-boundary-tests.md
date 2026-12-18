# DX-21 — every Server Action is proved to refuse a bad body and to answer a replay the same way

> Backlog: [plan.md](../plan.md) row [DX-21](../plan.md#dx-21). Branch: `docs/dx-action-boundary-tests` (this plan);
> the two implementation PRs take their own branches. Builds on [WP-1](./wp-1-shard-actions.md)'s boundary matrix.

## Goal

AGENTS.md → "Backend / API PR rules" makes four boundary tests MANDATORY for every mutating action,
"verified by TESTS, not review": unauthenticated → reject, wrong owner → forbid, bad body →
zod-reject, and replay → one effect and the same result. WP-1's matrix (`apps/web/test/action-matrix.ts`)
already runs the first two (plus the rate limit) over **every** registered action automatically, and
a type error or an on-disk cross-check stops an action from escaping it. **The other two are not in
the matrix.** On main today all 25 actions do have a hand-written bad-body test, and two of the seven
whose body carries a `clientId` have a hand-written replay test (inventory below). The gap is not
today's actions: **nothing forces the next action to have either test.** The rule holds because each
author so far remembered, which is the property "verified by tests, not review" was written to remove.

This plan makes the two missing cases matrix rows, with the same "forgetting is a type error"
property the others have. It then makes it harder for a pull request to remove the proof: the
matrix's machinery and its pins become verifier paths, and a small checker, run from main's copy,
confirms that every Server Action module is still wired into the matrix.

## Where this sits

Ops improvements, row 9 (a deterministic check that every Server Action has its boundary tests).
Pillar: CI and guards. No product milestone; standalone in the Beta 1 release. What comes next: PR 1
(the two rows and every action's bindings), then PR 2 (the integrity checker), which needed
#1119's main's-copy verifier runner on main because both edit `ci.yml` and `.github/scripts/`;
#1119 merged on 2026-12-18 (UTC), so PR 2 waits only on PR 1.
_Roadmap alignment (2026-12-17): checked against the private roadmap; nothing to add here. The owning
public row is new (DX-21); WP-1 built the matrix this extends and is done._

## What is on main (the inventory)

Discovery is already deterministic: `test/source-scan.ts` finds every `'use server'` module under
`apps/web` (six today) and every `export async function` in it; the pinned module list
(`app/pages-need-a-session.test.ts`), the registry-beside-the-module check and the
"test beside it runs the matrices" check (`app/p/[profileId]/actions.test.ts`) make a seventh module
red until it has a registry and a test that calls `describeActionMatrices`. No action is excluded
(`excludedActionNames` pinned `[]`, in `mutating-actions.test.ts:91` and `actions.test.ts:886`).

| Boundary case                                       | On main                                                    | After DX-21                                                  |
| --------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------ |
| Unauthenticated → refused                           | matrix row, every action                                   | unchanged                                                    |
| Rate-limited → refused                              | matrix row, every action                                   | unchanged                                                    |
| Wrong household / scope miss                        | matrix rows by scope (`profile`, `household`, `principal`) | unchanged                                                    |
| Bad body → zod refusal                              | hand-written, 25 of 25 actions                             | **matrix row, every action**                                 |
| Replay → same answer, same `clientId` to the writer | hand-written, 2 of the 7 actions whose body carries one    | **matrix row, every action whose body carries a `clientId`** |

The 25 actions, by module (all under `apps/web/app/`):

| Module                               | Actions                                                                                      | Body carries a top-level `clientId` |
| ------------------------------------ | -------------------------------------------------------------------------------------------- | ----------------------------------- |
| `p/[profileId]/actions.ts`           | logBodyweight, logLifeActivities, editBodyweight, editPractice, editRoutine                  | logBodyweight, logLifeActivities    |
| `p/profile-actions.ts`               | renameAthlete, archiveAthlete, restoreAthlete, addAthlete                                    | addAthlete                          |
| `setup-actions.ts`                   | setupHousehold                                                                               | setupHousehold                      |
| `programs/actions.ts`                | createProgram, renameProgram, saveWorkout, saveWeek, copyWorkout, newItem, putOn, takeOff    | createProgram, copyWorkout          |
| `p/[profileId]/clear-day-actions.ts` | clearDay, restoreClear                                                                       | none                                |
| `p/[profileId]/row-actions.ts`       | logRow, untick, retick, amend, reorderPrograms (all `household` scope, `TRANSPORT_REFUSALS`) | logRow                              |

The two hand-written replay tests are logLifeActivities's and setupHousehold's. The other five
(logBodyweight, addAthlete, createProgram, copyWorkout, logRow) rely on the writer's `db:verify`
block alone. The hand-written tests stay: they assert more than a matrix row does (the field-level
refusal copy).

## Acceptance

- Every action in every registry has a bad-body row. It sends the action's valid body with exactly
  one key changed, asserts the action's exact refusal, and asserts that nothing past zod ran: no
  ownership lookup, no pinned writer (`WRITER_FNS`) or other mocked export of its module, no `redirect`, `revalidatePath` or
  `refresh`. Omitting the binding's `invalid` is a type error, pinned by `@ts-expect-error` in
  `test/action-matrix.test.ts`.
- Every action whose valid body carries a top-level `clientId` has a replay row: two calls with one
  body built once; on the second call the session, the limiter and the ownership lookup run again;
  the two answers are equal (or the second equals the binding's declared replay answer); at least
  one pinned writer ran on each call; and every pinned writer that ran received the body's
  `clientId` unchanged both times. Which actions those are is a
  pinned, sorted list in `apps/web/test/action-pins.ts`, so an action that stops carrying a
  `clientId` is an edit a person reads.
- The two rows' bodies are exported assertion functions. The matrix's self-test
  (`test/action-matrix.contract.test.ts`) calls each one on a fixture action and expects it to
  throw: one that skips zod, one that reaches a writer before zod, one that mints its own
  `clientId`, and one whose second answer differs from its first.
- Every binding's `fn` is the module's own export (identity, not name), so a stub cannot stand in.
- The pins a PR could otherwise loosen (excluded, principal-scoped, household-scoped, replayed) live
  in `apps/web/test/action-pins.ts`, which PR 2 makes a verifier path together with the matrix's
  machinery. What that buys, and the gate it is not yet: "The integrity half".
- A checker run from main's copy fails a PR in which a `'use server'` module has no registry beside
  it, or a test beside it that never calls `describeActionMatrices` with that registry at top level,
  or exports anything its registry does not name, or a registry entry marked `excluded`.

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

`BindingBase` gains a required field, typed per envelope through `ShapeBinding` so a form action's
`invalid` is a `FormData` mutation and its answer an `ActionState`, and a contract action's an
object mutation and a `ContractResult`:

```ts
/**
 * The one key to break in the valid body, and the action's whole answer to it. Required: a
 * missing one is a type error (pinned in `test/action-matrix.test.ts`).
 */
// a form action: the FormData entry to set, or `undefined` to delete it
readonly invalid: { readonly key: string; readonly value: string | undefined; readonly answer: ActionState };
// a contract action: the object key to set, or `undefined` to delete it
readonly invalid: { readonly key: string; readonly value: unknown; readonly answer: ContractResult };
```

The form arm's `value` is `string | undefined` (what a `FormData` entry can hold), so a contract
action's `invalid` bound to a form entry, or the reverse, fails on `value` as well as on `answer`.

The row builds the invalid body from the valid one: it calls `validBody[name]()` once and replaces
(or, for `value: undefined`, deletes) exactly the one `key`. A binding never builds a bad body from
scratch, so the only difference the action can see is the one the schema reads.

With the session as the module's principal and the limiter allowing, the row calls the action and
asserts, mechanically, side effects first so a probe fails on the check that names the cause:

1. the scope's ownership lookup was **not called**. The lookup is per scope: `profile` actions read
   `getProfileByPublicId`; a `household` action's lookup is its writer (which is why each
   household `scopeMiss` mocks the writer), so check 2 covers it; a `principal` action has none;
2. **no** pinned writer ran, and no other mocked export of a pinned writer's module ran. Writers
   are pinned as **functions**, not modules (`WRITER_FNS` in `action-pins.ts`, below): a module
   that holds a writer also holds reads (`@/lib/dal/profiles` exports `getProfileByPublicId`,
   `lib/dal/profiles.ts:186`, beside `updateProfileRoutine`), so "every export is a writer" would
   be false. This check is wider than the pin on purpose: every export of a pinned writer's module
   that is a mock function must not have run, so a bad body that reaches a read is red as well. It
   is not the union of the bindings' own `writers` lists (`ALL_WRITERS`,
   `test/action-matrix.ts:377`), which a PR can thin by binding decoys;
3. `redirect`, `revalidatePath` and `refresh` were not called;
4. the answer is `toEqual(invalid.answer)`: the exact envelope, not `ok: false`.

So the refusal is proved to come before the action's first database read, not inferred from its
wording. Several zod refusals share copy with the not-found answer by design; checks 2 to 4 tell
them apart, and a body refused by the ownership lookup instead of zod is red on check 1 (profile)
or 2 (household).

The answers are not one shape. A form action's is its `ActionState` refusal copy; a contract
action's is `{ ok: false, reason: 'invalid' }` (`INVALID` in `programs/actions.ts`), except where the
module answers otherwise (`bad_value` for a row write, setup's own refusal). The binding states the
exact one; the row does not guess.

One body per action, not a list: the row proves that zod runs before anything else. What each schema
rejects is the schema's own unit test (`packages/shared`), not the boundary matrix's.

The row's body is an exported function, `assertRefusesInvalidBody(binding, ctx)`, which
`describeMatrixRows` wraps in an `it`. The contract test calls it directly on fixtures and expects
it to throw, which is the only way a test can watch a row go red without a failing test in the
suite.

### Row (e): replay

The row runs for an action whose valid body carries a top-level `clientId` (a `FormData` with a
`clientId` entry, or an object with an own `clientId` key). Today that is the seven in the
inventory. The derived set is compared with `REPLAYED_ACTIONS`, a sorted literal list in
`apps/web/test/action-pins.ts`; an action may be listed there as not replayed only with a one-line
reason beside it, so an opt-out is an edit a person reads, never a silent skip.

The body is built **once** (`validBody[name]()`) and the same value is sent twice: a body thunk that
mints a fresh id per call would otherwise make every replay a first call.

A writer's replay answer is not always its first answer. Real writers mark a replay in fields of
their own: `existed: true` (`SetupAnswer`, `lib/dal/setup/setup.ts:52`; `NewItemResult`,
`packages/db/src/writers/program/new-item.ts:36`), `outcome: 'replay'`
(`packages/db/src/writers/checkin.ts:79`), or `created: false` on each element of
`logCheckinEntries`' array (`lib/dal/entries.ts:322-356`). So a binding's writer declares
`replayAnswer`, and the mock answers the success value on call 1 and `replayAnswer` on call 2.
`writers` changes from a tuple of bare functions to a non-empty tuple of entries,
`{ fn: W } | { fn: W; replayAnswer: Awaited<ReturnType<W>> }`. The rule does not key on field
names, which drift: a conditional type makes `replayAnswer` required for **every writer whose
answer is not `void`**, which is what the `@ts-expect-error` pin in `action-matrix.test.ts`
exercises. A writer that only non-replayed actions use still declares one; it costs a line, and
keeps the rule one type with no field names in it. When a writer's replay answer equals its first,
`replayAnswer` says so by repeating it. Every loop over `writers` and `ALL_WRITERS` reads `.fn`. An
action that answers a replay before reaching its writer by design (setup, which finds the household
already set up) declares `replay: 'before-writer'` and its expected second answer.

On call 2 the row asserts:

1. the session check (`sessionUserOrNull`) and the limiter (`checkMutationLimit`) ran again, each
   exactly once, and, for a `profile` action, `getProfileByPublicId` too: a replay is a new request,
   re-authenticated and re-authorized, never answered from memory of the first. A `household`
   action is re-authorized by its writer, which check 3 requires to run; a `principal` action
   (setup) has no lookup;
2. the answer equals call 1's, or the binding's declared second answer;
3. every pinned writer (`WRITER_FNS`) that ran on either call received the body's `clientId`
   unchanged: the search looks for a `clientId` **key** holding the body's value in the writer's
   arguments, not for the value anywhere, so an id passed through under another name, or a
   re-minted one, is red. **At least one pinned writer of the module must have run on each call**,
   unless the binding declares `replay: 'before-writer'` (then call 2 must run none). Writers that
   did not run are not asserted (an action may choose between alternative writers), but "none ran"
   is red, so decoy bindings cannot turn the check into a no-op. The check ranges over the pinned
   functions only: the profile lookup and the revalidate helpers (`refreshPrograms`,
   `refreshAssignment`, `lib/dal/program/revalidate.ts:16,25`) run on the success path with no
   `clientId`, so they are neither asked to carry one nor able to meet the floor.

An action whose success is a `redirect` (addAthlete) reuses the household row's throw handling: the
redirect's target is the answer compared across the two calls.

"Same answer" holds within the caller's scope. "One effect" is the database's half, the writer's
`UNIQUE` + `ON CONFLICT` behaviour, proved per writer in `db:verify` or in `lib/dal/*.test.ts`, not
here. PR 1 lists, for each of the seven, the block that proves its writer's replay, including a
replay from **another household** with the same `clientId` (it must not answer with the first
household's row); a writer without one is a finding in that PR.

The row's body is an exported function, `assertReplayAnswersAlike(binding, ctx)`, called by the
contract test on fixtures the same way as row (d)'s.

### The pins and the binding's identity (PR 1)

Five things a PR could loosen today without touching the matrix's machinery, each in a file every
feature PR edits: mark an action `excluded`, move it to a looser scope, bind a stub `fn` with the
right name, list a decoy writer, or shorten `REPLAYED_ACTIONS`. PR 1 closes them:

- **`apps/web/test/action-pins.ts`** (new) holds the sorted literal lists:
  `EXCLUDED_ACTIONS` (`[]`), `PRINCIPAL_ACTIONS`, `HOUSEHOLD_ACTIONS`, `ROW_WRITE_LIMIT_ACTIONS` and
  `REPLAYED_ACTIONS`, plus the two per-module maps below (`WRITER_FNS`, `ACTION_IMPORTS`). Adding
  a household, principal or `clientId` action, a writer or an import then edits this file, which PR 2 puts behind the maintainer's approval: the "Needs a decision" item.
- **Identity, not name.** `describeActionMatrices` takes the module's namespace
  (`import * as actions from './actions'`) and asserts `bindings[n].fn === module[n]` for every name; today it checks
  only `fn.name === n`, which a stub named to match passes.
- **`WRITER_FNS`**, in the same file: per action module, the sorted `[specifier, exportName]`
  pairs of the functions that write. A read or a revalidate helper that sits in the same module is
  not pinned. The specifier is **the module the test mocks**, which is not always one the action
  imports: setup imports only `@/lib/dal/setup/setup` (`app/setup-actions.ts:16`), its test keeps
  that file real and mocks `@mat-plan/db` (`setup-actions.test.ts:75`), and the write happens
  there, so setup's pin is `['@mat-plan/db', 'setupHousehold']`. `describeActionMatrices` imports
  each specifier as a namespace, reads the named export and asserts it is `vi.isMockFunction`
  (red, not a "not a spy" crash, when a test leaves it real), so rows (d) and (e) do not depend on
  what the bindings list. A `vi.mock` factory's namespace holds only the factory's keys, so row
  (d)'s check 2 sees only those. That leaves no hole: an export the action calls but the factory
  omits throws vitest's "No export is defined on the mock" error rather than running unseen, and a
  pinned writer the factory omits is red on `vi.isMockFunction`. `replay: 'before-writer'` means the pinned writers did not run on call 2;
  setup's DAL function still runs and answers the replay from `setupAnswerWithoutClerk`
  (`lib/dal/setup/setup.ts:148-158`), which is the behaviour the row pins.
- **`ACTION_IMPORTS`**, in the same file: per action module, every `@/`, relative and
  `@mat-plan/db` specifier it imports (type-only imports aside), each tagged `writes` (it holds a
  pinned writer, or is the real file that reaches one, as setup's DAL file does), `boundary` (the
  session and limiter entry, `@/app/p/mutation-entry`) or `helper` (no writes: `@/lib/constants`,
  `@/lib/active-timezone`, `@/lib/dal/program/revalidate`, `./action-state` and the like). It
  closes the wrapper path: an action that reaches a writer through a new `@/lib/x.ts` changes
  this pin, which a person reads.
- **The comparisons move with the lists.** A guarded list is worth nothing if the line that compares
  against it sits in a file every PR edits. So `describeActionMatrices` itself (in
  `action-matrix.ts`, a PR 2 verifier path) asserts, for the registry it is given: no `excluded`
  entry; each entry's scope and limit policy equal to the pins **both ways** (a name in
  `HOUSEHOLD_ACTIONS` must be a `household` entry, and a `household` entry must be in
  `HOUSEHOLD_ACTIONS`; likewise for `PRINCIPAL_ACTIONS` and `ROW_WRITE_LIMIT_ACTIONS`), so an
  action that moves out of a scope is red as well as one that moves in; the derived replayed set
  equal to `REPLAYED_ACTIONS` for that module; and every function named in the module's
  `WRITER_FNS` entry present in its specifier's namespace.
  The literal pins in `mutating-actions.test.ts:91,116,143,199` and `actions.test.ts:886` are
  deleted, not re-pointed; the per-module tests only call the matrix.

### The integrity half (PR 2, after PR 1; #1119 is on main)

1. **`.github/verifier-paths` gains the matrix machinery and what can switch it off**:
   `apps/web/test/action-matrix.ts`, `apps/web/test/action-registry.ts`,
   `apps/web/test/source-scan.ts`, `apps/web/test/action-boundaries.ts`,
   `apps/web/test/action-pins.ts`, `apps/web/app/p/[profileId]/mutating-actions.ts`,
   `apps/web/vitest.config.*`, `apps/web/test/server-only-stub.ts` and
   `packages/shared/src/test-support/comments.ts`. Their churn is low (five commits across the
   machinery in the last month, though more files import it), so the approval costs little. The
   per-module `*.test.ts` and `*.registry.ts` files are **not** listed: every feature PR that adds an
   action edits them. The bracketed path (`[profileId]`) is a literal in that file; PR 2 adds a case
   for it to `run-base-verifiers.test.sh` and the board's `test_board.py`, so a glob reading of `[`
   cannot silently drop it.
2. **`.github/scripts/check-action-tests.mjs`** (plain Node, no dependencies, runner-Node APIs only,
   spawns only `git`, so `run-base-verifiers.sh` can run main's copy against the PR's tree as data).
   It accepts a base as `argv[2]`, because `run-base-verifiers.sh` always passes one, and ignores
   it: it checks the whole tree, not a diff, and never calls `defaultBase()` (which exits 2 on an
   empty base under `GITHUB_ACTIONS`), so the `quality` step needs no `env:`. It lists files with
   `git ls-files -z --full-name --literal-pathspecs` through `execFileSync` (no shell). It has its
   **own tokenizer**, which emits typed tokens (comment, string, template, regex, code); it cannot reuse
   `stripComments` (that loads `typescript`, and main's copy must not load the PR's dependencies).
   The directive and import specifiers are matched as **whole string tokens**; code patterns
   (`describeActionMatrices({`, `vi.mock(`) are matched in code tokens only, so text inside a
   comment, string or template never counts. A `/` is a regex literal when the previous significant
   token cannot end an expression (an operator, `(`, `,`, `=`, `:`, `[`, `!`, `&`, `|`, `?`, `{`,
   `}`, `;`, a keyword such as `return`, or the start of the file), and division otherwise; a
   template's `${ … }` is tokenized as code, nested to any depth. A file the tokenizer cannot finish
   (an unterminated string, template, regex or comment, or an unbalanced `${`) is red, not skipped.
   The self-test carries `use-server-exports.test.ts:87` verbatim
   (`const RAW_DIRECTIVE = /^\s*['"]use server['"]/;`), the line a quote-only tokenizer loses its
   place on. It **fails closed**:
   - a directive is a string token whose value is exactly `use server`, standing as its own
     statement: the previous significant token is the start of the file, `{`, `;` or another
     directive, and the next is `;`, `}` or a line break. It need not be alone on its line, so
     `async () => { 'use server'; … }` counts. Any tracked file, anywhere in the repo, whose
     first statement is one is a module; a module outside the registered set is red, and so is a
     directive anywhere else (later in the prologue, or inside a function body, inline actions
     included), not skipped. A floor guards the vacuous pass: every `*.registry.ts` beside a source file
     must have found its module, so a tokenizer that finds no directives is red, not green;
   - a module's `<name>.registry.ts` and `<name>.test.ts` exist beside it, and none of the three is
     a symlink, read from the index (`git ls-files -s -z`, mode `120000`), not `lstat`: the runner
     checks out with `core.symlinks=false`, where a symlink is a regular file. Any `120000` entry
     under `apps/web/` is red too: a symlinked directory is one index entry and would hide what
     sits under it from the scan;
   - the module exports nothing but `export async function <name>`, `export type` and
     `export interface`; any other form (`export default`, `export const`, a re-export) is red,
     because the matrix's scan would miss it. PR 1 removes `default` from the forms
     `use-server-exports.test.ts` allows today;
   - every exported function's name is a key in the registry, and no registry entry has an
     `excluded` key;
   - the test has, at top level (column 0, outside any block), one `describeActionMatrices({` call
     naming `testFile: import.meta.url`, `registry: ACTION_REGISTRY` and the module namespace,
     imports `ACTION_REGISTRY` from `./<name>.registry`, and has no `vi.mock`, `vi.doMock` or
     `vi.importMock` whose target is the module, its registry or anything under `apps/web/test/`.
     A specifier is resolved before it is compared: relative to the test's directory, the `@/`
     alias to `apps/web/` (as `vitest.config.ts` sets it), with or without an extension or
     `/index`. Only one form of mock is read, and anything else fails closed: `vi` imported
     from `vitest` under that name (no `import { vi as v }`, no `const v = vi`), used only as
     `vi.<name>(` (no `vi['mock']`, no `vi` passed as a value), and a `vi.mock` or `vi.doMock`
     whose first argument is one plain string token. vitest 5.1.2 also takes a module promise
     (`vi.mock(import('./actions'), …)`, `vitest/dist/index.d.ts:646,667`); that form is red rather
     than resolved, since no test here uses it;
   - the module's `@/`, relative and `@mat-plan/db` imports (type-only aside) equal its
     `ACTION_IMPORTS` entry, both ways; a `helper`'s import closure, followed through `@/` and
     relative specifiers, reaches neither `@/lib/dal/db` nor `@mat-plan/db` (it cannot hold the
     database); and every specifier in the module's `WRITER_FNS` entry is the target of a top-level
     `vi.mock` in the module's test, since that is the layer the pin names.
     It prints each failure as `JSON.stringify(path)` and a reason, never a raw path (a file name
     cannot inject a `::error::` annotation), and exits 1. It does not prove the rows run at
     runtime; the vitest JSON-reporter proof that they did is filed as a tech-debt row.
3. **Where it runs:** CI's `quality` job, beside "Hold the bar" (before setup, plain `node`, no
   event `if:`, no `env:` and no `${{ }}` in the step), so the PR that adds it is checked by its own
   copy; and in `run-base-verifiers.sh`'s checker list, so every later PR is checked by main's.
   Its self-test, `check-action-tests.test.sh`, joins `guards:test`.

**What this is not yet.** A verifier path "waits for the maintainer" only once `verifiers.yml` is a
required check and its `verifier-change` environment has a required reviewer. Neither is set today
(the check is not required, the environment names no reviewer). Until they are, today's control is
the board's: a PR touching a verifier path carries `verifier-change`, and the shipit check holds it
for the maintainer. Neither PR here claims more than that.

## File-by-file changes

**PR 1 — the rows and the pins** (`test/` and the six module tests; no CI change):

| Path                                                            | Change     | What & why                                                                                                                                                                                                                                           |
| --------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/test/action-matrix.ts`                                | EDIT       | `invalid` and the writers' `replayAnswer` on the binding; rows (d) and (e) as exported assertion functions; `fn` identity against the module namespace.                                                                                              |
| `apps/web/test/action-pins.ts`                                  | NEW        | The sorted pin lists: excluded, principal, household, row-write limit, replayed; the writer functions and the imports per module.                                                                                                                    |
| `apps/web/test/action-matrix.contract.test.ts`                  | EDIT       | Four fixtures that must make the rows throw: no zod, a writer before zod, a re-minted `clientId`, a differing second answer; one that must pass: a read in a pinned writer's module that runs with no `clientId`. The derived replay set vs the pin. |
| `apps/web/test/action-matrix.test.ts`                           | EDIT       | `@ts-expect-error` pins: a binding without `invalid`, a form `invalid` on a contract action and the reverse, a writer with a non-`void` answer and no `replayAnswer`.                                                                                |
| six `*.test.ts` beside the action modules                       | EDIT       | An `invalid` per action (25), `replayAnswer` where owed, the module namespace passed in. Hand-written bad-body and replay tests stay.                                                                                                                |
| `app/p/[profileId]/mutating-actions.test.ts`, `actions.test.ts` | EDIT       | Their pins import from `action-pins.ts` instead of repeating the literals.                                                                                                                                                                           |
| `app/p/[profileId]/use-server-exports.test.ts`                  | EDIT       | Drops `export default async function` from the allowed forms (the matrix cannot see it).                                                                                                                                                             |
| `docs/features/write-path.md`                                   | EDIT       | Invariant 1 names rows (d) and (e) and the pins file. Corrects "a new module adds three files and edits none": the pinned lists are hand-edited.                                                                                                     |
| `docs/plan.md`, changelog fragment                              | EDIT / NEW | DX-21's row ✅ for PR 1.                                                                                                                                                                                                                             |

**PR 2 — the integrity checker** (after PR 1; #1119 is on main; carries `verifier-change`):

| Path                                         | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/scripts/check-action-tests.mjs`     | NEW    | The checker above.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `.github/scripts/check-action-tests.test.sh` | NEW    | Fixture trees in a scratch repo, one per refusal: no registry, no matrix call, the call in a comment, in a string (`'/*'` too), inside a block, another registry, `vi.mock` of the matrix, an unregistered export, `export default`, `export const`, a late directive, an inline one (on its own line and on one line with its function), the `RAW_DIRECTIVE` regex line, an unterminated token, `vi.mock(import(…))`, an aliased `vi`, `vi['mock']`, an import missing from `ACTION_IMPORTS`, a `helper` that reaches `@mat-plan/db`, a pinned writer with no `vi.mock`, an `excluded` key, a module outside `apps/web`, a symlinked test, a path with `[`, a newline and `::error::`; and the clean case. |
| `.github/scripts/run-base-verifiers.sh`      | EDIT   | One line in the `checkers` list.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `.github/scripts/run-base-verifiers.test.sh` | EDIT   | The new checker in its `CHECKERS` list; a verifier-path case with `[profileId]`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `.github/workflows/ci.yml`                   | EDIT   | One `quality` step after "Hold the bar". No new permission, secret, action, `env:` or expression.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `.github/verifier-paths`                     | EDIT   | The nine paths above.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `.github/SECURITY.md`                        | EDIT   | The verifier list grows from four checkers to five.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `package.json`                               | EDIT   | `guards:test` runs the new self-test.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `AGENTS.md`                                  | EDIT   | "Local hooks vs CI merge-gates" and "CI checks" name the new step.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

The board's `test_board.py` gains the bracket-path case in the board's own repository, outside both PRs.

## Test plan

PR 1: `pnpm --filter web test -- action-matrix actions profile-actions setup-actions row-actions
clear-day-actions` locally (one package, filtered); CI's `quality` runs all of it. The contract
test proves each row throws on its fixture. Before pushing, the probe-by-deletion rule, in a
scratch copy: replace one module's `schema.safeParse(x)` with `{ success: true, data: x }` and watch
row (d) fail **by name** on check 1 (a profile action's lookup ran) or check 2 (a household
action's writer ran), not on a type error or an unrelated crash; and, in the action, pass
`randomUUID()` in place of `parsed.data.clientId` and watch row (e) fail on check 3.

PR 2: `bash .github/scripts/check-action-tests.test.sh`; then
`node .github/scripts/check-action-tests.mjs origin/main` on main's tree prints nothing and exits 0;
then `bash .github/scripts/run-base-verifiers.test.sh`.

## Risks / rollback

- **A bad body that never reaches zod** (refused by the ownership lookup first) would make row (d)
  prove the wrong thing. Checks 2 to 4 make that red mechanically: the lookup must not have run.
- **Row (e) trusts the mocks' replay answers.** A writer whose real replay answer differs from its
  `replayAnswer` passes here and fails in its `db:verify` or `lib/dal/*.test.ts` block, which PR 1
  lists per writer. The row proves the action's half only, and says so.
- **The checker's parse is a tokenizer plus anchored matches, not a TypeScript parser.** It is
  deliberately narrower than the language: what it does not recognise is red, so a new export form
  or directive placement costs an edit to the checker (a maintainer-approved verifier change), never
  a silent pass.
- **The pins file puts some feature PRs behind the maintainer.** Adding a household, principal or
  `clientId` action edits `action-pins.ts`. That is a few PRs a month at today's rate, and is the
  "Needs a decision" item.
- Rollback: revert either PR; neither touches runtime code.

## Out-of-scope / deferred

- A foreign id inside a household-addressed body (invariant 13's per-module row) stays per module;
  PR 1 lists which modules have it and files a row for any that do not.
- Proving a schema rejects every bad shape (that is `packages/shared`'s own tests).
- Proving at runtime that the matrix rows ran (the vitest JSON reporter): filed as a tech-debt row.
  Hold-the-bar already fails an unexplained skip.
- A mutating Route Handler: none exists today; the checker reads only `'use server'` modules. Filed.

## Open questions

- None that block PR 1. **Needs a decision** (maintainer): PR 2's verifier paths, `action-pins.ts`
  above all, make adding a household, principal or `clientId` action an edit the maintainer approves.
  The alternative is to leave `action-pins.ts` off the list and accept that a PR can loosen a pin and
  grade itself. Asked in the PR's "Needs a decision".

## Review-response log (adversarial panel)

> Panel cost: round 1, correctness ~183k tokens / 44 tool uses, security ~139k / 26.
> Models: high-stakes no · correctness-reviewer: Opus · security-reviewer: Opus (the workflow step
> and verifier paths).

### Round 1 (2026-12-17) — verdicts, and the revision

Every finding below was checked against the code by the author. All hold. The plan text was
revised for every one on 2026-12-17/18, one section per commit; the fix-only re-reads follow below. C = correctness-reviewer, S = security-reviewer.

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

### Round 2 (2026-12-18) — fix-only re-reads (effort medium)

Correctness: C1, C2, C4, C5, C6, C8 resolved; C3, C7 partly. Security: S2, S3, S4, S6, S7 resolved;
S1, S5 partly. New findings, each checked against the code by the author; all **hold** and are fixed
in the plan text:

| #           | Sev      | Finding                                                                                                      | Fix                                                                                                            |
| ----------- | -------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| S-N1        | BLOCKING | `ALL_WRITERS` is the bindings' union (`action-matrix.ts:377`): decoys thin row (d) and make row (e) a no-op. | `WRITER_MODULES` pin; row (e) red when no writer ran (unless `before-writer`); checker matches it to imports.  |
| S1          | SHOULD   | The comparisons against the pins stay in unguarded test files.                                               | `describeActionMatrices` (a verifier path) does every comparison; the test-file pins are deleted.              |
| C-N1        | SHOULD   | "The ownership lookup" has no target for household and principal actions.                                    | Defined per scope in rows (d) and (e).                                                                         |
| C-N2 / S-N2 | SHOULD   | Blanking strings erases the directive and import specifiers: a vacuous pass.                                 | Typed tokens; specifiers as whole string tokens; a floor from the registries.                                  |
| S-N3        | SHOULD   | `vi.mock` specifier forms (`@/`, relative, extension) not resolved.                                          | Resolve before compare; any target under `apps/web/test/` refused.                                             |
| S-N4        | SHOULD   | `lstat` is blind under the runner's `core.symlinks=false`.                                                   | Mode `120000` from `git ls-files -s -z`.                                                                       |
| NITs        | NIT      | Probe names the wrong check; form `value` type; `writers` entry shape; argv base vs no `env:`.               | Side effects asserted first and the probe renamed; `string \| undefined`; entry type named; accept and ignore. |

To file as tech-debt rows (outside the diff or deferred): `editRoutineAction` checks `profileId` with
`typeof`, not zod (C, `app/p/[profileId]/actions.ts:460-465`); the `quality` checkout lacks
`persist-credentials: false` (S); a mutating Route Handler escapes the checker (S; none exists today);
the vitest JSON-reporter runtime proof (S2's stronger option).

### Round 3 (2026-12-18) — fix-only re-reads of round 2 (effort medium), and the raised cap

Correctness: S-N1's decoy gap and the `WRITER_MODULES` text partly resolved; the rest of round 2
resolved. Security: S1, S-N4 resolved; S-N1, S-N2, S-N3 partly. This was the third round with a
P0 open, the cap for a plan PR; the maintainer raised it once (2026-12-17) for these fixes and one
fix-only re-check. Each finding was checked against the code by the author; all **hold** and are
fixed in the plan text, one commit each:

| #    | Sev      | Finding                                                                                                                                                                          | Fix                                                                                                                                                                                      |
| ---- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R3-1 | BLOCKING | "Every export of a pinned module is a writer" sweeps in `getProfileByPublicId` and the revalidate helpers: row (e) is red on correct code, and the lookup alone meets the floor. | `WRITER_FNS` pins `[specifier, exportName]` pairs; rows (d) and (e) range over those; row (d) still asserts no mocked export of their modules ran; a passing fixture with a pinned read. |
| R3-2 | BLOCKING | Setup's writer is in `@mat-plan/db`, behind a DAL file its test keeps real; a writer behind a new wrapper module escapes the import rule.                                        | The pin names the layer the test mocks, asserted `vi.isMockFunction` and a `vi.mock` target; `ACTION_IMPORTS` tags every import, and a `helper` may not reach the database.              |
| R3-3 | SHOULD   | `vi.mock`'s promise form, an aliased `vi` and `vi['mock']` get past the refusal.                                                                                                 | Only `vi` imported by name, called as `vi.<name>(`, with one plain string first argument; any other form is red.                                                                         |
| R3-4 | SHOULD   | No regex token (`use-server-exports.test.ts:87` desyncs a quote tokenizer); a one-line inline directive is missed.                                                               | Regex and nested template tokens; an unfinished file is red; a directive is a `use server` string standing as a statement, wherever it sits.                                             |
| R3-5 | SHOULD   | `replayAnswer` is keyed on `created`/`status`, which no writer returns (they use `existed`, `outcome`, an element's `created`).                                                  | `replayAnswer` required for every writer whose answer is not `void`.                                                                                                                     |
| NITs | NIT      | Pins compared one way only; the factory-keys gap; a symlinked directory hides files.                                                                                             | Both ways; the gap written beside `vi.isMockFunction`; any `120000` entry under `apps/web/` is red; self-test fixtures for each new refusal.                                             |
