# DX-21 PR 2 — a CI check that no Server Action escapes the boundary matrix

> Backlog: [plan.md](../plan.md), DX-21 (the row arrives with PR 1, #1130). This plan's branch:
> `docs/dx-21-action-checker-plan`; the build takes its own. **The build waits for #1130 to merge:**
> the check reads the files that PR adds. Replaces the parked plan in #1127, whose four review
> rounds are the history behind the choices here.

## Goal

PR 1 makes the shared matrix run all four boundary tests over every registered Server Action. A pull
request can still get an action past the matrix without touching it: write the action where no scan
looks, export it in a form the scan does not read, drop the matrix call from the module's own test,
or reach a writer through an import nobody pinned. This PR closes those routes with one small script
and one test, and puts the matrix's own files behind the maintainer's approval.

## Where this sits

Ops improvements, row 9 (pillar: CI and guards). Second and last PR of DX-21, split by the
maintainer on 2026-12-18. Tech-debt row 635 closes when it lands. No product milestone.
_Roadmap alignment (2026-12-17, carried from #1127): checked against the private roadmap; nothing to add here._

## The rule that replaces the tokenizer

The parked plan read code with a hand-written tokenizer, and rounds 2 to 4 each found one more thing
it misread (JSX closing tags, Markdown, character classes). This design sorts every check by which
mistake is safe:

- **Forbidding something** (an unregistered directive, a new export form, a new import): matching
  too much is the safe mistake. These run on **raw text** in a plain Node script. A comment that
  trips one is a false alarm, fixed by rewording it; no comment or string can hide a real hit.
- **Requiring something** (the matrix call is really there): matching too much is the unsafe
  mistake, because a commented-out call would pass. These run in **one vitest file on the
  TypeScript compiler's own syntax tree**, which the repo already uses (`test/import-graph.ts`).

## Acceptance

1. On `main` after #1130, the script exits 0.
2. A tracked source file containing `use server` is a registered module or a listed mention;
   anything else is red. This covers an inline action in a `.tsx` component.
3. A listed mention file that gains a real directive is red, though its path is listed.
4. A directive spelled with an escape (`'use\x20server'`), or carried in a `data:` script import, is
   red in any file.
5. In a registered module: exactly one directive, first in the file; every export is an
   `export async function <name>` or a declared type; every value import equals its pinned list.
6. Every module's test calls `describeActionMatrices` as a top-level statement, with its own
   registry and module, and mocks none of the matrix's files.
7. The files that hold this proof are verifier paths.
8. Each rule has a self-test case that makes it red.

## Design

### 1. The pinned lists: `.github/server-actions.json` (new)

```json
{
  "modules": {
    "apps/web/app/setup-actions.ts": {
      "imports": [
        "@/app/p/mutation-entry",
        "@mat-plan/shared",
        "@mat-plan/shared/program/writes",
        "@sentry/nextjs",
        "next/cache"
      ],
      "data": { "@/lib/dal/setup/setup": ["setupHouseholdForCaller"] }
    }
  },
  "mentions": ["apps/web/app/p/[profileId]/action-state.ts"]
}
```

- **JSON, not `action-pins.ts`:** the script runs from main's copy against the PR's tree, so it must
  read the list as data and never execute the PR's code. It reads the **PR's** list, because main's
  would be red on every PR that legitimately adds a module. The file is a verifier path, so changing
  it is what waits for approval.
- **`ACTION_IMPORTS` lives here** (PR 1 left it out). `imports` pins every value specifier, packages
  included. `data` also pins the imported **names** for a specifier under `@/lib/dal/` or
  `@mat-plan/db`, so a new writer taken from an already-imported module is an edit too. Type-only
  imports are left out. There are no `writes`/`helper` tags: nothing could check them.
- Today: 6 modules and 15 mentions.

### 2. The script: `.github/scripts/check-server-actions.mjs` (new)

Plain Node, no dependencies, spawns only `git`. It checks the whole tree and ignores the base that
`run-base-verifiers.sh` passes as `argv[2]`. It lists files with `git ls-files -z` from the top of the
work tree and reads those ending in `.[cm]?[jt]sx?` (any case). No other file can hold an action:
probed with Turbopack (`next build`'s default, 16.5.1), `.md` and `.mdx` do not build and a file with no
extension builds but registers nothing; webpack's loader rule lists only `.tsx .ts .js .cjs .mjs .jsx`.
A file it cannot read, a list that does not parse, and zero modules are each red.

Over every source file:

- **Escapes.** Decode JavaScript string escapes (`\x..`, `\u....`, `\u{..}`, octal, a line
  continuation, and a backslash before an ordinary character) and count `use server` again. A count
  that differs from the raw one is red, with no list to excuse it. This is a real route: Next 16.5.1's
  compiler registers both `'use\x20server'` and `'u\se server'` as actions.
- **`data:` scripts.** In the decoded text, a quote followed by `data:` and a script MIME type
  (`['"`]data:[^,'"`]*script`, any case) is red, with no list to excuse it. Turbopack compiles
  `import { a } from 'data:text/javascript,%22use%20server%22…'` and registers the action, and the percent
  or base64 encoding hides the directive from every other rule. Today's tree has no match.
- **Discovery.** A file whose raw text contains `use server` must be a key of `modules` or an entry of
  `mentions`. A listed path that no longer contains it is red, so the list cannot go stale.
- **Directive position.** `(^|[\n\r\u2028\u2029{;]|\*/)\s*(['"])use server\2` finds the text wherever a
  directive can stand: a directive opens a file or a function body, or follows another directive. A
  module has exactly one, at byte 0. A mention file has none.

Over each registered module's raw text:

- **Exports.** Every `export` word is (a) `export async function <name>` followed by `(` or `<`,
  (b) `export type <Name>` or `export interface <Name>`, or (c) prose: not followed by anything that
  can legally follow the keyword (`{ * = @ /`, `default`, `const`, `let`, `var`, `function`, `class`,
  `async`, `type`, `interface`, `enum`, `abstract`, `declare`, `namespace`, `module`, `import`).
  Anything else is red. `export async function` followed by a backtick is prose, as two docblocks have
  it. The compiler does register `export const a = async () => …` and `export { a as b }` as actions,
  and the matrix's name scan sees neither.
- **Imports.** The value imports, read from `^import … from '…';`, equal the module's pins both ways.
  Every raw `from '…'` must belong to one of those statements. Red outright: `import(`, `import '…'`, a
  comment between `import` or `from` and its specifier, a call to `require`, and a star or default
  import of a `data` specifier. Comparing text is enough here because the pin is an allow-list: a
  second spelling of the same file is a new entry, so it is red.

Each failure prints `JSON.stringify(path)`, a line number and a reason, never raw PR text, and the
script exits 1.

### 3. The test: `apps/web/test/action-wiring.test.ts` (new)

The on-disk cross-checks at the end of `app/p/[profileId]/actions.test.ts` move here unchanged
("the registry matches every Server Action module on disk"): that file is edited by feature PRs, so it
cannot be a verifier path. Then, on the syntax tree:

- **The call.** Each module's test has exactly one **top-level statement** calling
  `describeActionMatrices`, imported under that name from `@/test/action-matrix`, with
  `testFile: import.meta.url`, `registry: ACTION_REGISTRY` (imported from the sibling registry) and
  `module:` naming the namespace import of the module. A call inside a comment, a string, an `if` or a
  `describe.skip` is not one.
- **The mocks.** No call to a property named `mock`, `doMock` or `importMock` in those tests resolves to
  the module, its registry or a file of the matrix. A first argument that is not a plain string is
  red. No file outside `*.test.ts(x)` makes such a call at all (none does today, only docblocks
  mention it), so a mock cannot come in through an imported helper.
- **Helpers stay clear of the database.** For each specifier in a module's `imports`, the runtime
  closure from `test/import-graph.ts` (resolved files; `import()`, `require` and `export … from`
  included) does not reach `apps/web/lib/dal/db.ts` or `packages/db/src/index.ts`, and has no blind
  spot. There is no exception: `@/app/p/mutation-entry` reaches neither file. Those two files are
  enough: `@mat-plan/db` exports only its index, and the pool is built only behind them. The test also
  asserts that `@/lib/dal/setup/setup` does reach them, so a broken walk cannot pass.

It reads files with `readFileSync` and joins `REQUIRED_SCANNERS` in `test-changed.mjs`, so pre-push
always runs it.

### 4. Verifier paths

`.github/verifier-paths` gains `.github/server-actions.json` and, under `apps/web/`:
`test/action-wiring.test.ts`, `test/action-matrix.ts`, `test/action-matrix.contract.test.ts`,
`test/action-pins.ts`, `test/action-registry.ts`, `test/action-boundaries.ts`, `test/source-scan.ts`,
`test/import-graph.ts`, `test/server-only-stub.ts`, `vitest.config.*` and
`app/p/[profileId]/mutating-actions.ts`; also `packages/shared/src/test-support/comments.ts`.
`verifier-paths.mjs` escapes `[` and `]`, so `[profileId]` is literal; a self-test case pins that. The
per-module tests and registries stay off the list, since every feature PR edits them.

**Cost, measured:** of the 519 commits merged to `main` from 2026-11-18 to 2026-12-18, 10 would have edited
`server-actions.json` (8 an import pin, 2 a mention). One of the 10 falls in the last two weeks.

### 5. Where it runs, and what protects it today

- CI's `quality` job, beside "Hold the bar": plain Node, before setup, on every event.
- `run-base-verifiers.sh`'s checker list (main's copy, the PR's tree). ⚠️ **The `verifiers` workflow is
  paused** (disabled 2026-12-18; GitHub blocks `pull_request_target` on public repositories by default).
  Until it is back, the only run is the PR's own copy in `quality`, and a verifier change is held by its
  `verifier-change` label and the maintainer's merge. This PR claims no more than that.
- `pnpm server-actions:check`, inside `verify`. The self-test joins `guards:test`.

## File-by-file changes (the build)

| Path                                                                         | Change | What and why                                                            |
| ---------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------- |
| `.github/server-actions.json`                                                | NEW    | The pinned modules, imports and mentions.                               |
| `.github/scripts/check-server-actions.mjs`                                   | NEW    | The raw-text rules of section 2, about 150 lines.                       |
| `.github/scripts/check-server-actions.test.sh`                               | NEW    | One scratch repository per rule, each made red, plus a green tree.      |
| `apps/web/test/action-wiring.test.ts`                                        | NEW    | Section 3.                                                              |
| `apps/web/app/p/[profileId]/actions.test.ts`                                 | EDIT   | Loses the cross-check block that moves, and only that.                  |
| `.github/verifier-paths`, `run-base-verifiers.sh`, its self-test             | EDIT   | Section 4; a fifth checker; the bracket case.                           |
| `.github/workflows/ci.yml`, `package.json`, `test-changed.mjs`               | EDIT   | The `quality` step; the script and `guards:test`; the required scanner. |
| `mutating-actions.ts` (docblock), `docs/features/write-path.md`, `AGENTS.md` | EDIT   | What a new module adds; where the gate runs.                            |
| `docs/plan.md`, a changelog fragment                                         | EDIT   | DX-21 done.                                                             |

## Test plan

- `bash .github/scripts/check-server-actions.test.sh`. Red cases: an inline action in a `.tsx`; a
  directive after a comment, after `'use strict'` and after `{`; a mention file that gains a directive;
  each escape form; a `data:` script import, percent-encoded and base64; a stale mention; `export const`, `export { a as b }`, `export default`,
  `export async function*`; `import()`, `require(`, `export … from`, a relative path to a pinned file, a
  star import of a `data` specifier, an unpinned name. Green cases: a `.tsx` full of closing tags, a
  regex holding the directive text, a docblock quoting `export async function`.
- The wiring test's own fixtures: the call commented out, inside `if (false)`, inside `describe.skip`,
  aliased, and a mocked matrix file.
- One probe per rule on the real tree, in a scratch copy, before the build's PR opens.

**Already run, as a prototype against #1130's tree (d6ddc18f):** 857 source files in about 0.15 s; 6
modules, 15 mentions; no mention in directive position; no escaped spelling; every static import
parsed; the only `export` alarms were six lines of docblock prose, which rule (c) above now accepts.
**Also run there:** the closure of all ten distinct `imports` specifiers outside the data layer, with
`runtimeClosure`. None reaches either database file, none has a blind spot, and the control
(`@/lib/dal/setup/setup`) reaches both.

## Alternatives

- **No mention list, only the directive-position rule.** It gives the same answer on today's tree. The
  list stays because the split ruling asks for it and because it fails closed if the position rule
  turns out to miss a form.
- **Everything in vitest, no script.** Simpler, but a script is the only half that main's copy can run
  on a PR's tree without executing the PR's code.
- **A tokenizer.** Rejected by the split ruling, after three rounds of misreads.

## Risks / rollback

- **A false alarm from prose.** A docblock in an action module that says `export const` is red. The
  message names the line; the fix is to reword it.
- **Changing the list's shape later.** Main's script would read the PR's new shape and go red, so such a
  change takes two PRs. The script's header says so.
- **A specifier built at run time.** `import('data:text/java' + 'script,…')` matches no text rule outside a
  registered module. The check stops omissions and shortcuts; a deliberate disguise is left to review.
- **What it does not prove:** that the matrix's rows ran (a filed tech-debt row; hold-the-bar already
  fails an unexplained skip), or anything about actions shipped inside a dependency.
- Rollback: revert the PR; no runtime code changes.

## Out of scope

Mutating Route Handlers (none exists today), and what each schema rejects (`packages/shared`'s tests).

## Open questions

- **Needs a decision (maintainer), carried from #1127:** may `apps/web/test/action-pins.ts` and
  `.github/server-actions.json` be verifier paths, so a PR that adds an action waits for approval?
  Recommended: yes; otherwise a PR can loosen a pin and grade itself. The cost is measured in section 4.
  **Pending.** Sections 1 and 4 are written to the recommendation; on a no, both files leave section 4's
  list and the plan says that a pin edit is then caught only by review.

## Review-response log

### Carried from #1127, round 4 (tech-debt row 635)

| Finding                                                 | Answer here                                                                                                          |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| R4-1 (P0) JSX closing tags break the tokenizer          | Accepted: no tokenizer. `.tsx` files are read as raw text, so an inline action is still seen.                        |
| R4-2, R4-3 (P1) setup's replay seam, the writer helper  | Fixed in PR 1 (#1130).                                                                                               |
| R4-4 (P1) every tracked file was tokenized              | Accepted: source extensions only, and nothing is tokenized.                                                          |
| R4-5 (P1) `import()`, `require`, `export … from`, paths | Accepted: all red in a module; helpers are followed on the resolved graph.                                           |
| C N10 a `/` in a regex class                            | Moot: no tokenizer.                                                                                                  |
| C N11 no tag for a lookup; `writes` unchecked           | Accepted: the tags are gone; names are pinned for the data layer instead.                                            |
| S NIT-1 `./action-state` is type-only                   | Accepted: type-only imports are not pinned.                                                                          |
| S NIT-2 setup's mock spreads the real `@mat-plan/db`    | Accepted, no rule needed. Run: with that mock removed and the real `setupHousehold` left in, the matrix still fails. |
| S NIT-3 `vi.fn<T>(`, `import * as V`, the escaped form  | Accepted: the mock rule keys on the method name, not on `vi`; the escaped form is red, confirmed as a route.         |
| S NIT-4 a pinned name in no registry                    | PR 1's merged checks cover the action lists; the rest is #1130's filed row on `REPLAYED_ACTIONS` and `WRITER_FNS`.   |

### Round 1 (this plan)

Not run yet.
