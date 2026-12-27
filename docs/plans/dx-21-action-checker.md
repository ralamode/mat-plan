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
and one test, and lists the matrix's own files as verifier paths, which wait for the maintainer's
approval in the `verifiers` workflow (section 5).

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
   `export async function <name>` at the start of a line or a declared type; its exported names equal its
   registry's keys; every value import equals its pinned list.
6. Every module's test calls `describeActionMatrices` as a top-level statement, with its own
   registry and module, and mocks none of the matrix's files.
7. The pinned modules equal the modules the tests scan, both ways.
8. The files that hold this proof are verifier paths (held by `verifiers`, which is not yet a required check).
9. Each rule has a self-test case that makes it red.

## Design

### 1. The pinned lists: `apps/web/test/server-actions.json` (new)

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
- **Under `apps/web/test/`, not `.github/`:** `changed-scopes.mjs` runs the whole mutation proof and the
  upgrade job for any `.github/` change, and for neither here.
- **`ACTION_IMPORTS` lives here** (PR 1 left it out). `imports` pins every value specifier, packages
  included. Every specifier under `@/lib/dal/` or `@mat-plan/db` goes in `data`, which also pins the
  imported **names**, so a new writer taken from an already-imported module is an edit too. Type-only
  imports are left out. There are no `writes`/`helper` tags: nothing could check them.
- An unknown key, a repeated key or a data-layer specifier outside `data` is red.
- Today: 6 modules and 15 mentions; the script adds itself (16). The wiring test does not name the directive.

### 2. The script: `.github/scripts/check-server-actions.mjs` (new)

Plain Node, no dependencies, spawns only `git`. It checks the whole tree and ignores the base that
`run-base-verifiers.sh` passes as `argv[2]`. It lists files with `git ls-files -z` from the top of the
work tree and reads those ending in `.[cm]?[jt]sx?` (any case). No other file can hold an action unless
an import attribute or a bundler rule loads it as script, and both are refused below or in section 4:
probed with Turbopack (`next build`'s default, 16.5.1), `.md` and `.mdx` do not build and a file with no
extension builds but registers nothing; webpack's loader rule lists only `.tsx .ts .js .cjs .mjs .jsx`.
A file it cannot read, a list that does not parse, zero modules, a symlink and a submodule (git modes
120000 and 160000, from `git ls-files -s`) are each red.

Over every source file:

- **Escapes.** Decode JavaScript string escapes (`\x..`, `\u....`, `\u{..}`, octal, a line
  continuation, and a backslash before an ordinary character) and count `use server` again. A count
  that differs from the raw one is red, with no list to excuse it. This is a real route: Next 16.5.1's
  compiler registers both `'use\x20server'` and `'u\se server'` as actions.
- **`data:` scripts.** In the decoded text, `data:` and a script MIME type
  (``data:[^\s,'"`]*script``, any case) is red wherever it stands, with no list to excuse it. The rule asks
  for no quote before it, because Turbopack trims what comes between (`'\ndata:'`, `'\tdata:'` and U+0085
  all build). Turbopack compiles
  `import { a } from 'data:text/javascript,%22use%20server%22…'` and registers the action, and the percent
  or base64 encoding hides the directive from every other rule. Today's tree has no match.
- **Bundler back doors.** In the decoded text, `turbopackLoader`, `private-next-rsc-` and
  `__next_internal_action_entry_do_not_use__` (the compiler's own output marker, which registers an action
  with no directive) are red, with no list. The tree has none.
- **Twins.** Two tracked source files whose paths differ only in extension are red (`.d.ts` aside).
  Turbopack loads `x.tsx` before `x.ts`; vitest and TypeScript load `x.ts`. So a `mutation-entry.tsx` would
  replace the tested entry check in production only. The tree has none.
- **Discovery.** A file whose raw text contains `use server` must be a key of `modules` or an entry of
  `mentions`. A listed path that no longer contains it is red, so the list cannot go stale.
- **Directive position.** `(^|[\n\r\u2028\u2029{;]|\*/)\s*(['"])use server\2` finds the text wherever a
  directive can stand: a directive opens a file or a function body, or follows another directive. A
  module has exactly one, at byte 0. A mention file has none.

Over each registered module's raw text:

- **Exports.** Every `export` word is (a) `export async function <name>` at the start of a line,
  followed by `(` or `<`, (b) `export type <Name>` or `export interface <Name>`, or (c) prose: not
  followed by anything that can legally follow the keyword (`{ = @ /`, a star export
  (`\*\s*(as\s+\S+\s+)?from\b`, so that a docblock line that wraps after the word is prose), `default`,
  `const`, `let`, `var`, `function`, `class`, `async`, `type`, `interface`, `enum`, `abstract`,
  `declare`, `namespace`, `module`, `import`). Anything else is red. (a) is strict about the line
  because the matrix's name scan is: an export after a same-line comment (`/** … */ export async
function x(`) is a live action that scan cannot see. `export async function` followed by a backtick is
  prose, as two docblocks have it. The compiler does register `export const a = async () => …` and
  `export { a as b }` as actions, and the matrix's name scan sees neither.
- **Imports.** The value imports, read from `^import … from '…';`, equal the module's pins both ways.
  Every raw `from` followed by a whole string literal
  (`\bfrom(?=\s*(?:'(?:[^'\\\n]|\\[\s\S])*'|"(?:[^"\\\n]|\\[\s\S])*"))`, so a line continuation or the other
  quote inside it still counts, and the lookahead keeps a match that starts in a comment from swallowing the
  next import) must belong to one of those statements. Red outright:
  `import(`, `import '…'`, a comment between `import` or `from` and its specifier, a call to `require`,
  and a star or default import of a `data` specifier. Type-only means a statement that opens `import
type {`, `import type *` or `import type <Name> from`, or an inline `type <Name>` where `<Name>` is
  not `as`: `import type from '…'` and `{ type as x }` are values. Comparing text is enough here because
  the pin is an allow-list: a second spelling of the same file is a new entry, so it is red.

Each failure prints `JSON.stringify(path)`, a line number and a reason, never raw PR text, and the
script exits 1. A list that does not parse prints a fixed reason, because Node's parse error quotes the
input. The script and its messages avoid the words that `run-base-verifiers.test.sh` bans in a checker,
and only the `.test.sh` spells out an escaped directive, and it builds the back-door words from parts,
so it passes its own rules.

### 3. The test: `apps/web/test/action-wiring.test.ts` (new)

The on-disk cross-checks at the end of `app/p/[profileId]/actions.test.ts` ("the registry matches every
Server Action module on disk") move here: that file is edited by feature PRs, so it cannot be a verifier
path. Two of them do not move, because the syntax-tree call rule below replaces them: the per-module text
check for the matrix call, and its control, which asserts that its own file makes the call.

Each rule is a function of (path, text), so the fixtures run through the same code as the real tree. "Each
module" means each key of `modules`.

- **One list.** The keys of `modules` equal `serverActionModules()`, both ways. An action module outside
  `apps/web`, or in a file type that scan skips, is therefore red even when it is listed.
- **The names.** Each module's exported function names, read from the syntax tree, equal its registry's
  keys. The matrix then never rests on two text scans agreeing.
- **The call.** Each module's test has exactly one **top-level statement** calling
  `describeActionMatrices`, imported under that name from `@/test/action-matrix`, with
  `testFile: import.meta.url`, `registry: ACTION_REGISTRY` (imported from the sibling registry) and
  `module:` naming the namespace import of the module. A call inside a comment, a string, an `if` or a
  `describe.skip` is not one.
- **The mocks.** No call to a property named `mock`, `doMock` or `importMock` in those tests resolves to
  the module, its registry, `@/app/p/mutation-entry` or a file section 4 lists under `apps/web/`. A
  first argument that is not a plain string is red. No file outside `*.test.ts(x)` makes such a call at
  all (none does today, only docblocks mention it), so a mock cannot come in through an imported helper.
- **Helpers stay clear of the database.** For each specifier in a module's `imports`, the runtime
  closure from `test/import-graph.ts` (resolved files; `import()`, `require` and `export … from`
  included) reaches neither `apps/web/lib/dal/db.ts` nor `packages/db/src/index.ts`, and no first-party
  file in it has a runtime import of `pg`, `pg/*` or `drizzle-orm/node-postgres`, whose `drizzle(<url>)`
  opens a pool by itself. A blind spot is red; a Node built-in is skipped. There is no exception:
  `@/app/p/mutation-entry` reaches neither file. The two files are enough: `@mat-plan/db` exports only its
  index, and the pool is built only behind them. The test also asserts that `@/lib/dal/setup/setup` does
  reach them, so a broken walk cannot pass. A package resolves to its type declarations, so this says
  nothing about a package's own runtime code.

It reads files with `readFileSync` and joins `REQUIRED_SCANNERS` in `test-changed.mjs`, so pre-push
always runs it.

### 4. Verifier paths

`.github/verifier-paths` gains, under `apps/web/`: `test/server-actions.json`,
`test/action-wiring.test.ts`, `test/action-matrix.ts`, `test/action-matrix.test.ts`,
`test/action-matrix.contract.test.ts`, `test/action-pins.ts`, `test/action-registry.ts`,
`test/action-boundaries.ts`, `test/source-scan.ts`, `test/import-graph.ts`, `test/server-only-stub.ts`,
`vitest.config.*`, `tsconfig.json`, `next.config.*`, `app/p/[profileId]/mutating-actions.ts` and
`app/p/[profileId]/mutating-actions.test.ts`; also `packages/shared/src/test-support/comments.ts`.
`tsconfig.json` and `next.config.*` are there because Next follows them and vitest does not: a `paths`
entry can send `@/app/p/mutation-entry` to another file in production while the tests load the real one.
`test/program-imports.test.ts` fails such an edit today, but a PR can change both.
_Added by the build's review: `.babelrc*` and `babel.config.*`, which do the same and are also red in the
script, as a file or a folder; `apps/web/vercel.*`, which can set the build command; and the `tsconfig.json` of
`packages/shared` and `packages/db`, which the helper walk resolves with._
_Narrowed 2026-12-22 ([dx-narrow-verifier-list.md](./dx-narrow-verifier-list.md)): the configs in the two
lists above and `mutating-actions.ts` left the list; the checker and its tests stay. `action-wiring.test.ts` names
the four literal paths that left, so no test may mock them._
`verifier-paths.mjs` escapes `[` and `]`, so `[profileId]` is literal; a self-test case pins that. The
per-module tests and registries stay off the list, since every feature PR edits them.

**Cost, measured:** of the 519 commits merged to `main` from 2026-11-18 to 2026-12-18, 10 would have edited
`server-actions.json` (8 an import pin, 2 a mention), one of them in the last two weeks. The existing files
newly listed that changed in that month: `mutating-actions.test.ts` 5 times, `next.config.ts` 4,
`action-matrix.test.ts` once, `tsconfig.json` never.

### 5. Where it runs, and what protects it today

- CI's `quality` job, beside "Hold the bar": plain Node, before setup, on pull requests and pushes.
- `run-base-verifiers.sh`'s checker list (main's copy, the PR's tree). ⚠️ **The `verifiers` workflow is
  paused** (disabled 2026-12-18; GitHub blocks `pull_request_target` on public repositories by default).
  Until it is back, the only run is the PR's own copy in `quality`, and a verifier change is held by its
  `verifier-change` label and the maintainer's merge, both applied by hand. This PR claims no more than
  that. _Update, 2026-12-18 (the build): the workflow is enabled again and is not yet a required check,
  so a verifier change is held by its waiting run as well as the label and the maintainer's merge._
- `pnpm server-actions:check`, inside `verify`. The self-test joins `guards:test`.

## File-by-file changes (the build)

| Path                                                                                                                 | Change | What and why                                                                                            |
| -------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------- |
| `apps/web/test/server-actions.json`                                                                                  | NEW    | The pinned modules, imports and mentions.                                                               |
| `.github/scripts/check-server-actions.mjs`                                                                           | NEW    | The raw-text rules of section 2, about 150 lines.                                                       |
| `.github/scripts/check-server-actions.test.sh`                                                                       | NEW    | One scratch repository per rule, each made red, plus a green tree.                                      |
| `apps/web/test/action-wiring.test.ts`                                                                                | NEW    | Section 3.                                                                                              |
| `apps/web/app/p/[profileId]/actions.test.ts`                                                                         | EDIT   | Loses the cross-check block: most moves, two checks are replaced.                                       |
| `.github/verifier-paths`, `run-base-verifiers.sh`, its self-test                                                     | EDIT   | Section 4; a fifth checker; the bracket case.                                                           |
| `.github/workflows/ci.yml`, `package.json`, `test-changed.mjs`, its self-test                                        | EDIT   | The `quality` step; the script and `guards:test`; the required scanner, which the self-test also names. |
| `run-base-verifiers.test.sh` (`CHECKERS`)                                                                            | EDIT   | The proof that a checker starts only `git` covers the new script.                                       |
| `.claude/skills/add-server-action/SKILL.md`; docblocks in `action-registry.ts`, `action-matrix.ts`, `action-pins.ts` | EDIT   | They name the moved block, and the skill says a new module edits no shared table.                       |
| `mutating-actions.ts` (docblock), `docs/features/write-path.md`, `AGENTS.md`                                         | EDIT   | What a new module adds; where the gate runs.                                                            |
| `docs/plan.md`, a changelog fragment                                                                                 | EDIT   | DX-21 done.                                                                                             |

## Test plan

- `bash .github/scripts/check-server-actions.test.sh`, one red case each:
  - **List and files:** an unreadable file; a list that does not parse, has an unknown or repeated key,
    has a data-layer specifier outside `data`, or has zero modules; a symlink; a submodule.
  - **Discovery and directive:** an inline action in a `.tsx`; an unlisted `.mjs`; a directive after a
    comment, after `'use strict'` and after `{`; a module with two, or with one not at byte 0; a mention
    file that gains one; a stale mention.
  - **Disguises:** each escape form; a `data:` import, percent-encoded, base64, and after a space, an
    escaped newline, an escaped tab and U+0085;
    each back-door word; a `.ts` and `.tsx` twin.
  - **Exports:** an export after a same-line comment; `export const`; `export { a as b }`; `export default`;
    `export async function*`; `export * from` on one line and on two.
  - **Imports:** `import()`; `require(`; `import '…'`; `export … from`; a double-quoted import; a specifier
    with a line continuation, and one holding the other quote; an import after a comment whose own `from` ends in
    a backslash; a comment
    before a specifier; a star and a default import of a `data` specifier; a relative path to a pinned file;
    an unpinned specifier and an unpinned name; a pinned specifier and a pinned name no longer imported;
    `import type from`; `{ type as x }`.
  - **Green:** a `.tsx` full of closing tags; a regex holding the directive text; a docblock quoting
    `export async function`; a docblock that wraps after "export"; prose containing `from" `.
- The wiring test's own fixtures, each red:
  - **List and names:** a listed module the scan does not find, and the reverse; an export after a same-line
    comment that its registry lacks.
  - **The call:** commented out; inside `if (false)`; inside `describe.skip`; aliased; made twice; imported
    from another path; a wrong `testFile`, `registry` or `module`.
  - **The mocks:** the module, its registry, the mutation entry and a matrix file; `doMock` and
    `importMock`; a first argument that is not a string; a mock call in a file that is not a test.
  - **The closure:** a helper that reaches each database file, one that imports `pg`, one that imports
    `pg/lib/client`, one that imports `drizzle-orm/node-postgres`, one with a blind spot.
- One probe per rule on the real tree, in a scratch copy, before the build's PR opens.

**Already run, as a prototype against #1130's tree (d6ddc18f):** 857 source files in about 0.15 s; 6
modules, 15 mentions; no mention in directive position; no escaped spelling; every static import parsed;
the only `export` alarms were six lines of docblock prose, which rule (c) above accepts (round 1 found
one of them still red as first written; the star form above fixes it). The round 1 fixes were then run as
rules on the same tree: no finding, with 25 actions and 48 `from` clauses read, and again with round 2's
wider `data:` and `from` rules. Round 2 ran the wiring rules there too: six modules and six registries agree,
all 25 names match, each test has one top-level call, and none of 46 mock calls is forbidden. Not run: the pin
comparison, which needs the list this build writes. Only `'` and `"` count as
quotes in the import rules, because a backtick cannot delimit a static import and docblocks use it in prose. **Also run there:** the closure
of all eleven distinct `imports` specifiers, with `runtimeClosure`. None reaches either database file or
a first-party import of `pg`, none has a blind spot, and the control (`@/lib/dal/setup/setup`) reaches
both.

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

None. One was carried from #1127 and is settled: `apps/web/test/action-pins.ts` and
`apps/web/test/server-actions.json` are verifier paths, so a PR that edits either waits for approval
_(maintainer, decided 2026-12-18)_. Otherwise a PR could loosen a pin and grade itself. The cost is measured
in section 4. The entries come with the build; until then a change to `action-pins.ts` does not wait for
approval.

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

Models: high-stakes no · correctness-reviewer: claude-opus-5-5, security-reviewer: claude-opus-5-5 ·
external: not run (a plan owes none) · second pass: the same lenses, on the fixes only.

| Finding                                                            | Verdict                                 | Answer                                                                                                  |
| ------------------------------------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| C1, S1 (P0) an export after a same-line comment escapes everything | Holds, P0; reproduced                   | Exports must start the line, and the wiring test compares the syntax tree's names with the registry.    |
| C2 (P1) the script is red on today's tree                          | Holds, P1                               | `*` is red only as a star export.                                                                       |
| C3 (P1), S5 (P2) nothing ties `modules` to the scanned modules     | Holds, P1                               | "One list" in section 3.                                                                                |
| C4 (P1) the cross-check block cannot move unchanged                | Holds, P1                               | Two of its checks are replaced, the rest move.                                                          |
| C5 (P1) rules with no red case                                     | Holds, P1                               | The test plan lists one per rule; wiring rules are functions of (path, text).                           |
| S2 (P1) a `.tsx` twin wins in production only                      | Holds, P1; reproduced                   | The "Twins" rule.                                                                                       |
| S3 (P1) three more static routes                                   | Holds, P1; the leading space reproduced | The `data:` rule allows spaces; "Bundler back doors".                                                   |
| S4 (P1) `tsconfig.json` and `next.config.*` can redirect an import | Holds, P1; reproduced                   | Both are verifier paths.                                                                                |
| C6, C7, C8, C9, C11 (P2)                                           | Hold, P2                                | Folded in. For C9 the list moves to `apps/web/test/`.                                                   |
| C10, S11 (P2) proof files missing from section 4                   | Hold, P2                                | Both test files added; "a file of the matrix" is section 4's list.                                      |
| S6, S8, S9, S10, S12 (P2)                                          | Hold, P2                                | Folded in.                                                                                              |
| S7 (P2) a module's test may mock the entry check                   | Holds, P2                               | Only `@/app/p/mutation-entry` joins the rule: three tests mock `@/lib/active-timezone` for good reason. |

### Round 2 (fixes only, 1655ba5e..e0cc57d8)

Models: the same two lenses, claude-opus-5-5. Correctness P0 0 · P1 0 · P2 2; security P0 0 · P1 1 · P2 2. Every
other round 1 finding is closed.

| Finding                                                     | Verdict                                                             | Answer                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------- |
| R2-S1 (P1) three `data:` spellings still register an action | Holds, P1; the rule's gap reproduced, the builds are the reviewer's | The rule no longer asks for a quote before `data:`.     |
| R2-S2, R2-C1 (P2) an import spelled past the `from` rule    | Holds, P2; reproduced                                               | The rule matches a whole string literal.                |
| R2-S3 (P2) a pool opened without importing `pg`             | Holds, P2                                                           | `pg/*` and `drizzle-orm/node-postgres` are refused too. |
| R2-C2 (P2) three tests mock the time zone, not two          | Holds, P2                                                           | Corrected in round 1's table.                           |

### Round 3 (round 2's fixes only, e0cc57d8..7334030f)

Models: security-reviewer, claude-opus-5-5. P0 0 · P1 0 · P2 2. R2-S1, R2-S2 and R2-S3 are closed.

| Finding                                                               | Verdict               | Answer                              |
| --------------------------------------------------------------------- | --------------------- | ----------------------------------- |
| R3-S1 (P2) a comment can make the `from` rule swallow the next import | Holds, P2; reproduced | The literal moves into a lookahead. |
| R3-S2 (P2) `pg/*` has no red case                                     | Holds, P2             | One added.                          |
