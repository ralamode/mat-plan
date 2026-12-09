# A report that ranks the files and tests hardest to work in

_Tech debt: "Nothing measures code health, so the maintenance work has no queue"
([tech-debt.md](../tech-debt.md)). Part 1 of 2. Status: **reviewed** (the correctness lens and its re-check, 2026-12-09; § Review-response log)._

## Where this sits

- **Owning row:** the tech-debt entry above, added by this PR. It has three parts: (1) a read-only
  measurement that ranks files and tests, (2) a ratchet in CI that stops a changed file getting worse
  than its recorded baseline, (3) standing capacity for maintenance, which is a board rule and not a
  repo change. This PR is part (1) only.
- **Next:** part (2), its own PR and plan, after this report has run once on `main` and its numbers
  have been read: the baseline file, the `quality` step and an escape label. It changes a workflow,
  so it owes its own plan.
- **Gates nothing.** No lane waits on it, and nothing in Beta 1's chart moves.
- _Roadmap alignment (2026-12-09): checked against the private roadmap; nothing to add here. No `ID-1`
  keep-open item is touched: there is no identity, scope, role or sharing change._ Roadmap: none moved.

## Goal

Give the maintenance work a ranked list of the places in the code that cost the most to read and
change, measured the same way every time, so the next clean-up item is picked from numbers and the
lane is never without one. Today the code keeps growing (the largest product component is 1,789
lines; a third or more of some library folders is comment lines; thousands of backlog ids and
markers sit in product comments; one test mocks nine modules) and nothing counts it.

## Acceptance

- `pnpm health:report` prints a Markdown report: one **queue** (files ranked by how many thresholds
  they cross, then by size), then the top 15 of each measure.
- `pnpm health:report --json` prints every measured file's numbers as stable, sorted JSON: the shape
  part (2)'s baseline will be written in.
- It reads tracked files only (`git ls-files`), writes nothing, needs no install beyond Node 22, adds
  no dependency, and runs in a few seconds on the repo.
- It **fails rather than publishes a partial number** (exit 2, a message naming the cause) when a
  category it measures comes back empty, a tracked file in scope cannot be read, or a tracked
  `.ts`/`.tsx`/`.mjs` file is in no category and not on the named out-of-scope list.
- A self-test, run by `pnpm guards:test` (so by CI's `quality`), proves each measure on fixtures,
  including the traps listed under Test plan.

## The measures

Each is computed per file. One file lands in exactly one **category**, decided by path:

| Category  | Paths                                                                                                                            |
| --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `product` | `apps/web/{app,components,lib}/**`, `apps/web/proxy.ts`, `apps/web/instrumentation.ts`, `packages/*/src/**`, not a test          |
| `test`    | `*.test.ts`, `*.test.tsx`, `apps/web/e2e/**`, `apps/web/test/**` (its helpers, `source-scan.ts` and `import-graph.ts`, included) |
| `tooling` | `packages/*/scripts/**`, `apps/web/scripts/**`, `.github/scripts/**`, `.github/mermaid-check/**`, `.claude/hooks/**`, not a test |

Extensions: `.ts`, `.tsx`, `.mjs`. Rules are checked top to bottom (`test` first), so no file is in
two categories. **Out of scope, by name, in one exported `OUT_OF_SCOPE` list:**
`packages/db/migrations/**` (generated, and forward-only); any file whose first five lines say
`GENERATED — DO NOT EDIT` (`apps/web/lib/privacy/notice-content.ts`); and the config files, listed one
by one (`apps/web/{eslint,postcss}.config.mjs`, `apps/web/{next,vitest,playwright,playwright.drift}.config.ts`,
`apps/web/sentry.{edge,server}.config.ts`, `commitlint.config.mjs`, `packages/db/drizzle.config.ts`).
**Any other tracked file with one of those extensions that matches no category exits 2 and names
the file,** so a new top-level folder is classified on purpose and never dropped without a word.

| Measure             | Applies to | How it is counted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Threshold |
| ------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `lines`             | all        | Non-blank lines.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | > 400     |
| `commentShare`      | all        | Comment lines ÷ non-blank lines (0 for a file with none). A comment line is one whose non-blank text is entirely comment: starts with `//`, or is inside a block (the opening and closing lines included). A block opens only at the **start** of a line, with `/*` or JSX's `{/*`, and closes at the first `*/` (with `}` after it for a JSX one). A line of code with a trailing comment is code, and so is a line with code after the closing `*/` (`/** @type {X} */ const y = …`). A `//` or `/*` inside a string, template literal or regex on a code line does not open a comment, because only a line that starts with the marker counts.                                                                         | > 0.35    |
| `historyMarkers`    | all        | Inside comment lines only: backlog or chunk ids (`[A-Z][A-Z0-9]{1,9}-\d+[a-z]?`, minus a named list of non-ids: `UTF`, `UTC`, `SHA`, `CRC`, `ISO`, `RFC`, `ES`, `CVE`, `GHSA`, `TLS`, `HTTP`), pull-request references (`#\d{2,5}(?!\w)`, so `#808080` is not one), and pictographic markers (`\p{Extended_Pictographic}`, so ⚠️ 🔴 ✅ 📐).                                                                                                                                                                                                                                                                                                                                                                               | > 10      |
| `duplicatedLines`   | all        | Lines covered by a window of 6 consecutive normalized lines of **one** file that also occurs elsewhere in scope (in this file or another; a window never spans two files). Normalized: trimmed, blank and comment lines dropped, `import` lines dropped; each kept line remembers its original line number, so the marked set is of real lines. A window counts only if its six lines hold at least 120 characters together, the joins not counted, so runs of `}` and `);` never match. The JSON also lists, per file, the sorted partner paths it shares a window with, so a queue row names where the copy is.                                                                                                         | > 30      |
| `mocks`             | `test`     | `vi.mock(` calls.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | > 5       |
| `readsSourceAsText` | `test`     | 1 when the test either imports a source-reading helper (a named list: `source-scan`, `import-graph`) or, **file-level**, has some code line matching the scanner pattern `test-changed.mjs` already defines (`SCANNER_PATTERN`, exported and imported, so there is one definition of "a scanner") **and** some code line, not an `import` or `export … from` line, holding a string literal ending `.ts`, `.tsx` or `.mjs` (the two need not be the same line: `readFileSync(join(dir, f))` over a list of names counts); else 0. A path named only in a comment does not count. A signal, not a verdict: some such tests are the right tool (the import-pins guard). The report lists them; it does not call them wrong. | = 1       |

**Why these, and why heuristics.** They are the six the owning row names. Each is a line-based
approximation, stated as one in the report's header, and that is acceptable for two reasons: the report
ranks, it does not gate; and part (2)'s ratchet compares a file with **its own** earlier number from
the **same** script, so a consistent miscount cancels out. That holds for every measure but
`duplicatedLines`, whose count for a file moves when **another** file gains or loses a copy of its
code; part (2) must ratchet duplication by pair of files (the partner list), or leave it out of the
ratchet, and its plan says which. What matters is that the count is deterministic and documented,
not that it matches a parser.

**The queue.** A file's score is the number of thresholds it crosses; the queue lists every file with
a score of 1 or more, sorted by score, then `lines`, then path. Each row says which thresholds, so an
item can be written from the row alone. Thresholds are one exported `THRESHOLDS` object, so part (2)
and the self-test read the same numbers.

## File-by-file changes

| Path                                                       | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/scripts/code-health.mjs`                          | NEW    | The report. Exports `measureFile(path, text)`, `duplication(files)`, `THRESHOLDS`, `categoryOf(path)` for the self-test; `main()` runs only when it is the entry point, compared by real path as `changed-scopes.mjs` does (so a symlinked path still runs it). Flags: `--json`, `--top <n>` (default 15; anything but a positive integer exits 2), `--root <dir>` (default: the repo root from `git rev-parse --show-toplevel`; the self-test points it at a fixture repo). |
| `.github/scripts/code-health.test.sh`                      | NEW    | The self-test: a throwaway `git init` repo with fixture files, `expect` cases in the shape of `check-skills.test.sh`, and the golden JSON written inline as a heredoc (no fixture folder).                                                                                                                                                                                                                                                                                   |
| `.github/scripts/test-changed.mjs`                         | EDIT   | `export` on `SCANNER_PATTERN`, nothing else. Importing the module is safe: its `main()` runs only as the entry point.                                                                                                                                                                                                                                                                                                                                                        |
| `package.json`                                             | EDIT   | `"health:report": "node .github/scripts/code-health.mjs"`; append `bash .github/scripts/code-health.test.sh` to `guards:test`.                                                                                                                                                                                                                                                                                                                                               |
| `docs/tech-debt.md`                                        | EDIT   | The owning entry: the three parts, this plan's link, and how to pick an item from the queue (the top row no lane in flight owns, parallel-work.md gate 1; the PR names the measure it moves). Not `runbooks.md`, which holds production procedures.                                                                                                                                                                                                                          |
| `docs/changelog/2026-12-09-feat-td-code-health-measure.md` | NEW    | The fragment.                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

**Shape of `code-health.mjs`** (about 250 lines):

1. `listFiles(root)`: `git -C <root> ls-files -z`, filter by extension, drop `OUT_OF_SCOPE`, then
   `categoryOf`; an unclassified file is collected and fails the run (step 5). `execFileSync` with an
   argument array (no shell).
2. `measureFile(path, text)`: one pass over the lines with a small state machine (`inBlock`), giving
   `lines`, `commentLines`, the comment text (for `historyMarkers`), and the normalized code lines
   (for duplication). Tests also get `mocks` and `readsSourceAsText`.
3. `duplication(measured)`: a `Map` from the SHA-1 of each 6-line window (joined with `\n`) to the
   list of `(file, startLine)`; every window seen twice or more marks its six lines in each file; a
   file's count is the size of its marked-line set, so overlapping windows never count a line twice.
4. `report(measured)`: the queue and the per-measure tables in Markdown, or the JSON
   `{ version: 1, thresholds, files: { <path>: { category, lines, commentShare, …, duplicatePartners } } }`,
   keys sorted recursively in code-unit order (plain `sort()`, never `localeCompare`), partner lists
   sorted and de-duplicated, `commentShare` rounded to three places.
5. **Fail, don't publish:** exit 2 if `git ls-files` fails, if any category has no file, if any
   tracked file is unclassified (all of them named), or if a listed file cannot be read (a tracked file deleted in the working tree is read from disk, so the
   message says to commit or restore it).

## Test plan

`bash .github/scripts/code-health.test.sh` (and so `pnpm guards:test`, locally and in `quality`).
**Every fixture repo holds at least one file in each category**, so the empty-category exit never
masks the case under test. Fixture cases, each its own `expect`:

- **comment share:** a file with 4 code lines and 4 comment lines (a `//`, a three-line `/* */`)
  reports `0.5`; a code line with a trailing `// note` is code; a line `const u = 'http://x'` is
  code; a string holding `/*` does not open a block (the next line is still code); a one-line
  `/* x */` followed by a code line leaves that line code (the block closed); `/** @type {X} */ const
y = 1` is code; a JSX `{/* note */}` line is a comment, and a three-line JSX `{/*` … `*/}` is three
  comment lines.
- **history markers:** `// FAM-1 and #912 ⚠️` counts 3; `// UTF-8, SHA-256, UTC-7, CRC-32` counts 0;
  `// #808080` counts 0; an id in a string on a code line counts 0.
- **duplication:** the same 6-line block in two files marks 6 lines in each and lists each as the
  other's partner; a 5-line repeat marks none; a 7-line repeat marks 7, not 12 (a set, not a sum);
  a repeated window of 119 characters marks none and one of 120 marks it; the last 3 kept lines of
  one file plus the first 3 of another, repeated in a third file, mark nothing (no window spans two
  files); a block repeated twice inside one file is counted.
- **tests:** three `vi.mock(` calls report `mocks: 3`; a test with `readFileSync(join(dir,
'page.tsx'))` reports `readsSourceAsText: 1`; one whose `readFileSync` call and `'x.ts'` literal sit on different lines reports 1; one whose only `.ts` literal is an import specifier reports 0; one that reads a `.css` file and names `x.ts` only in
  a comment reports 0; one that imports `source-scan` reports 1.
- **scope:** a file under `packages/db/migrations/`, a `GENERATED — DO NOT EDIT` file and
  `apps/web/next.config.ts` are absent from the JSON; `apps/web/app/p/page.tsx` is `product`,
  `apps/web/app/p/page.test.tsx` and `apps/web/test/source-scan.ts` are `test`.
- **fail, don't publish:** a fixture repo with no test file exits 2 naming the empty category; a
  tracked file removed from disk exits 2 naming it; a stray tracked `apps/web/foo.ts` exits 2 naming
  it; `--top 0` and `--top x` exit 2.
- **stable output:** the fixture repo's `--json` is compared with a **golden expected JSON**, written
  inline in the test as a heredoc, byte for byte, so an unsorted key, a locale-dependent sort or an unrounded
  share fails rather than repeating itself.
- **queue order:** a file crossing two thresholds ranks above a larger file crossing one.

Then one real run on the repo, its queue's top ten pasted into the PR description, with the
wall-clock time. Before the PR opens, a probe over the repo confirms no tracked file is unclassified
(the run itself fails otherwise).

## Risks / rollback

- **A heuristic misleads the queue** (a long data file ranks first). The queue row names the
  thresholds crossed, so a reader sees why at once; a file that should never rank can be added to
  the out-of-scope list in a later PR, with its reason. Not a gate, so nothing blocks on a bad rank.
- **The report rewards cosmetic edits** (deleting comments to fall under 0.35). The tech-debt entry
  says a clean-up PR names the measure it moves and is reviewed like any other change; removing a
  comment that carries a reason is still a review finding.
- **Duplication cost.** About 700 files and 6-line windows: well under a second; the full run's time
  goes in the PR.
- **Rollback:** delete the script, its test and the two `package.json` lines; nothing else reads them
  until part (2).

## Alternatives considered

- **A duplication tool (`jscpd`) and a real parser (TypeScript's scanner for comments).** More
  precise, but a new dev dependency (an audit entry, a minimum release age, a privacy look) for a
  ranking that needs consistency, not precision. Rejected for part (1); part (2) can revisit it if
  the numbers prove too noisy to ratchet.
- **Publish the report from `metrics.yml` on every merge.** Cheap and gives history for free, but it
  is a workflow change in a PR that otherwise has none. Deferred to part (2), which changes CI
  anyway.
- **One combined weighted score.** Weights would be invented; "thresholds crossed" is explainable in
  one line.

## Out-of-scope / deferred

- The ratchet, its baseline file and its escape label: part (2). Its baseline is written from a clean checkout: the
  report reads files from disk, so an uncommitted edit would be counted.
- Any clean-up the queue suggests: each its own PR, picked from the queue.
- Standing capacity for the maintenance lane: a board rule, not repo content.

## Open questions

None for the maintainer. The thresholds are a first guess and will be re-read against the first real
run before part (2) records any baseline.

## Review-response log

**Engineering panel, round 1 (2026-12-09).** The table in AGENTS.md → "Review by risk" names one lens
for a change under `.github/scripts/**`: `correctness-reviewer` (Opus). Its verdict:
BLOCKING 1 · SHOULD 4 · NIT 3. All eight accepted.

| #   | Severity | Finding                                                                                                                                                                                                                                | Response                                                                                                                                                                                                     |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | BLOCKING | Files outside the category table were dropped without a word: `apps/web/proxy.ts`, `instrumentation.ts`, the 14 helpers under `apps/web/test/`, `packages/evals/scripts/`, `.github/mermaid-check/`, so a partial count was published. | Accepted. Categories widened to those paths; config files are named one by one in `OUT_OF_SCOPE`; any other unclassified file exits 2 and is named. Acceptance, step 5 and the scope and fail cases updated. |
| 2   | SHOULD   | A multi-line JSX `{/*` comment was counted as code (145 openers, 641 lines, mostly in components).                                                                                                                                     | Accepted. `{/*` at the start of a line opens a block; the three-line JSX case pins it.                                                                                                                       |
| 3   | SHOULD   | `duplicatedLines` moves when another file changes, so "a consistent miscount cancels out" is false for it, and a row named no partner.                                                                                                 | Accepted. The sentence is corrected; the JSON lists partner paths per file; part (2) must ratchet duplication by pair or leave it out, and its plan says which.                                              |
| 4   | SHOULD   | `readsSourceAsText` had false hits (paths in comments), missed tests that read through `source-scan`/`import-graph`, and redefined `test-changed.mjs`'s `SCANNER_PATTERN`.                                                             | Accepted. `SCANNER_PATTERN` is exported and imported; only string literals on code lines count; importing a named source-reading helper counts. Two cases pin it.                                            |
| 5   | SHOULD   | Some self-test cases could not fail on what they named (two identical runs), and the closing one-line block, 7-line set, 120-character edge and cross-file window had no case.                                                         | Accepted. A golden JSON replaces the two-run comparison; the four cases are added; every fixture repo holds one file per category.                                                                           |
| 6   | NIT      | `UTC-7`, `CRC-32` and `#808080` counted as history.                                                                                                                                                                                    | Accepted. `UTC` and `CRC` on the non-id list; `#\d{2,5}(?!\w)`; cases added.                                                                                                                                 |
| 7   | NIT      | `/** @type {X} */ const y = …` counted as a comment line.                                                                                                                                                                              | Accepted. Code after the closing `*/` makes it a code line; case added.                                                                                                                                      |
| 8   | NIT      | JSON and entry-point wording: code-unit sort, recursive keys, 0 share for an empty file, `--top` validation, and the real-path entry check.                                                                                            | Accepted, all five, in the shape and flags.                                                                                                                                                                  |

Checked and sound, per the lens: multi-line import bodies do not move any file across the
duplication threshold; no tracked file uses CRLF; no file ends inside a block; the `GENERATED` header
sits on line 2 of the notice; `.test.sh` in `guards:test` needs no change to `test-changed.mjs` or
`changed-scopes.mjs`; the fragment's name matches the branch.

**Re-check (2026-12-09), the same lens, the revised passages only:** BLOCKING 0 · SHOULD 1 · NIT 1.
Findings 1 to 5 closed; a probe under the revised rules finds 0 unclassified tracked files (product
397, test 279, tooling 61; the `GENERATED` check drops exactly the notice).

| #   | Severity | Finding                                                                                                                                | Response                                                                                                                                                                                                                                            |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | SHOULD   | `readsSourceAsText` could be read as same-line or file-level (20 vs 34 tests on the real tree), and the one fixture passed under both. | Accepted: file-level, import specifiers excluded; two cases pin it (call and literal on different lines → 1; literal only in an import → 0). A wording fix with its cases; the author checks it against the fixtures rather than a third lens pass. |
| R2  | NIT      | The golden JSON was "a heredoc" in one place and "a file beside the test" in another.                                                  | Accepted: a heredoc in the test; both passages agree.                                                                                                                                                                                               |

**Diff review, round 1 (2026-12-09, head `1812705c`).** The correctness lens (Opus): P0 0 · P1 1 ·
P2 5. The external read (Codex): P0 0 · P1 2 · P2 8. Both overlap on four findings. All accepted;
where the fix departs from this plan, the departure is named.

| Finding                                                                                                                                                          | Response                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 (both): the self-test passed when a check threw part-way, because it counted only `✗` lines.                                                                  | Fixed: the exit status is checked, and the checks print `checks: N`, which the test pins.                                                                                                                                                   |
| P1 (Codex): a generated file in no category was refused as unclassified; P2 (lens): the generated rule was not exported.                                         | Fixed: the header is read before the category. **Departs from the plan:** the rule needs the file's text, so it is exported beside `OUT_OF_SCOPE` as `GENERATED_MARK` and `isGenerated()`, not inside the list; part (2) imports all three. |
| P1 (Codex), P2 (lens): `--root` at a subfolder refused every file as unclassified; outside a repo with no `--root`, a stack trace.                               | Fixed: the root is resolved with `rev-parse --show-toplevel`; a subfolder is refused, naming the top; every git failure exits 2 with its message. **Narrows the plan:** `--root` must be a work tree's top.                                 |
| P2 (both): an import path on a line not starting with `import` (a multi-line import's last line, `import()`, `vi.mock()`) counted as a source path.              | Fixed: those lines and specifiers are excluded; one case.                                                                                                                                                                                   |
| P2 (Codex): `{/* FAM-1 */ }` counted as code.                                                                                                                    | Fixed: whitespace before the closing `}` is allowed; one case.                                                                                                                                                                              |
| P2 (Codex): `vi.mock(` inside a string or a trailing comment counted as a call.                                                                                  | Fixed: strings and trailing comments are dropped before the count; one case.                                                                                                                                                                |
| P2 (Codex): the share was rounded before the threshold, hiding 141 of 402 (0.3507).                                                                              | Fixed: unrounded in memory, rounded only in the JSON and the Markdown; one case at 141/402.                                                                                                                                                 |
| P2 (Codex): an importer whose own path no longer exists threw on import, here and in `changed-scopes.mjs`, which this imports.                                   | Fixed in both, as `test-changed.mjs` already does it (a failed real-path lookup means "imported"); one case. **Adds a file to the plan:** `changed-scopes.mjs`'s entry check (its 88 self-test cases pass).                                 |
| P2 (both): the golden had exact shares and no names whose order tells a code-unit sort from a locale sort.                                                       | Fixed: `B.ts` beside `a.ts` (not `A.ts`, which a case-insensitive file system merges into `a.ts`) with a one-third share.                                                                                                                   |
| P2 (Codex): a refusal could pass with a partial report on stdout.                                                                                                | Fixed: every refusal case requires empty stdout.                                                                                                                                                                                            |
| P2 (lens): the plan's `.tsx` scope cases were missing; nothing showed an import does not run the report.                                                         | Fixed: the plan's category cases, and the pure checks' output must hold no report.                                                                                                                                                          |
| NIT (lens): seven of the eleven non-ids were untested; the golden's comment overstated what it caught; part (2) should write its baseline from a clean checkout. | The first two fixed. The third is recorded for part (2) under Out-of-scope.                                                                                                                                                                 |

Each fix was checked by breaking it: fifteen deliberate breaks of the script each turn the self-test
red.
