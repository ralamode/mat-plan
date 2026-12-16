# DX — hold-the-bar becomes a CI check that reads the diff

> Backlog: the maintainer's ops list, row 1 (no `docs/plan.md` row; tagged `tech-debt`). Branch:
> `chore/dx-hold-the-bar-script`. Lens: `correctness-reviewer` (AGENTS.md → Review by risk, "CI,
> hooks and guards"; no workflow permission, secret or third-party action changes, so no security lens).

## Goal

`hold-the-bar` is a skill: an agent runs `.claude/skills/hold-the-bar/check.sh` by hand before a PR
(`ship-pr` step 2) and reads its output. Nothing makes it run, and its output is advisory, because
it flags **every** new suppression, justified or not, so it could never gate. This PR makes the same
check a deterministic gate: a Node script that reads the diff, **fails** on the ways to lower the bar
that an author can always fix in the diff (say why, or remove the cause), and **warns, with the
reason**, where only a person can judge (a deleted test, a changed config). It runs in CI's
`quality` job on every PR and in the pre-push hook; the skill, `ship-pr`, `keep-mergeable` and
`review-prefetch.sh` call it. One implementation replaces the bash one.

## Acceptance

- From the ops list, verbatim: _"Fails, or warns with a reason, on new @ts-ignore, eslint-disable,
  squawk-ignore and gitleaks:allow lines; a .skip or .only added to a test; a deleted test file or a
  drop in test count; and an edit to the bar itself (AGENTS.md, the DoD, CI workflows, lint, ts and
  test configs). Each new suppression must carry a reason on the line, or it fails."_ Runs on the PR
  (`quality` job) and pre-push.
- A PR adding an unexplained suppression, a `.only`, an unexplained `.skip`, or an unexplained empty
  `catch` gets a red `quality` with the file and line in an annotation; adding the reason turns it green.
- A deleted test file, a net drop in test cases, fewer `expect()` in a surviving test file, a new
  "not implemented", or an edit to a bar file prints a warning with its reason (and a `::warning::`
  annotation) and does **not** fail.
- Replayed over the last 300 merged PRs on `main` (2026-11-20 → 2026-12-16), it fails at most the 3
  listed under "Evidence", each fixable by one comment line.
- `check.sh` and `check.test.sh` are gone; nothing cites them (`skills:check` proves the skill paths).

## What fails, what warns

| Condition (added lines only, code and config files)                                                                                                                                                                                                                           | Result   | Passes when                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ts-ignore` / `@ts-nocheck` / `@ts-expect-error`, `eslint-disable*`, `istanbul`/`c8`/`v8 ignore`, `squawk-ignore`, `gitleaks:allow`                                                                                                                                          | **fail** | a reason (two or more words) after the directive on its line (`eslint-disable`: after ESLint's own `--`), **or** a plain comment on the line directly above; a run of directives, of any kind, shares one reason above. A directive is the first token of a comment (`//`, `/*`, `{/*`, `--`, `# `); named in prose it is a mention |
| `.only`, `fit(`, `fdescribe(` in a test file                                                                                                                                                                                                                                  | **fail** | never                                                                                                                                                                                                                                                                                                                               |
| `.skip`, `.fixme`, `.skipIf`, `.runIf`, `xit(`, `xdescribe(`, `xtest(` in a test file                                                                                                                                                                                         | **fail** | a comment on the line or directly above, or, when the call's first argument is not a string, a two-word string in it (Playwright's `test.skip(cond, 'why')`, wrapped over lines too); a test's own title is not a reason                                                                                                            |
| an empty `catch {}` / `catch (e) {}` / `.catch(() => {})`, `undefined` or `null`                                                                                                                                                                                              | **fail** | a comment on the line or directly above, or inside the block (`catch { /* why */ }` is not empty, so never matched)                                                                                                                                                                                                                 |
| a deleted test file; a net drop in test cases (`it(`/`test(` lines) across the diff; fewer `expect()` in a modified test file                                                                                                                                                 | warn     | —                                                                                                                                                                                                                                                                                                                                   |
| "not implemented" added                                                                                                                                                                                                                                                       | warn     | —                                                                                                                                                                                                                                                                                                                                   |
| an edit to AGENTS.md, the DoD, `.squawk.toml`, `.gitleaks.toml`, any `.gitattributes`, `.github/workflows/*`, `.github/scripts/*`, the audit allowlist, `.husky/*`, any `tsconfig*.json`, `eslint.config.*`, `vitest*.config.*`, `playwright*.config.*`, commitlint, Prettier | warn     | — (as today: tightening needs no comment; loosening needs a PR line). AGENTS.md's word count prints beside it, as today.                                                                                                                                                                                                            |

**Not matched, by design:** a directive that is not the first token of its comment (prose: "each
`@ts-expect-error` below asserts…", migration 0021's "preceded by a `squawk-ignore`"); a mention inside a string or on a comment line (the regression register's
`'describe.skip'` test data, prose such as "cannot pass as a fit (…)"); markdown; `pnpm-lock.yaml`;
the script and its self-test (they name every pattern); `it.todo` (a todo runs nothing and passes
nothing: `owed.test.ts` uses it as the register of tests the contract still owes, 60+ added lines in
the replay, and the ops row names `.skip` and `.only`, not `.todo`).

**Why "on the line or directly above", not "on the line" only (a deviation from the row's wording):**
Squawk reads the rest of a `-- squawk-ignore` line as rule names, and AGENTS.md requires the
directive _directly_ above its statement with the reasoning above that; migration 0011 chains three
ignore/statement pairs under one comment. The bash skill already told authors to write the reason
on the line above. A same-line-only rule would fail every existing convention.

**A moved or re-indented line counts as added** (the heading says so): an old unexplained directive
that a PR moves gets its reason then. **Known misses**, left to the reviewer: a call or `catch` split
across lines, a pattern inside a template literal that spans lines, and two words of nothing.

**Why a reason is "two or more words":** a rule name (`react-hooks/exhaustive-deps`) or a bare
marker is one token; the five directives added in the replay window all carried a phrase. The script
cannot judge a reason's quality; the PR reviewer still does.

## Evidence (prototype replay, uncommitted)

`holdTheBar({ base: <sha>^, head: <sha>, committed: true })` over `git log --first-parent -300 origin/main`:

- First draft: 17 of 300 failed: 13 on `it.todo` (the owed register) and string test data, 1 on prose
  ("as a fit (…)"), 8 deliberate `.catch(() => {})` in teardown. Fixed by the "Not matched" rules and by
  accepting a reason comment on a catch.
- Final: **3 of 300 fail**, 4 lines, each a `.catch(() => {})` or `.catch(() => undefined)` with no
  comment: #1098 (`concurrency-local.ts:49`, `runner.ts:127`, teardown), #1057 and #1019 (the same
  `getAnimations().map((a) => a.finished.catch(() => undefined))` in two e2e specs). One comment each.
- 0 suppression failures: 5 directives were added in the window, all with a reason.
- Warnings: bar edits in 54 PRs, thinned expects in 6, deleted test files in 2, a net case drop in 3.

## File-by-file changes

| Path                                                                                     | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/scripts/hold-the-bar.mjs`                                                       | NEW    | The check. Plain node + git, no dependencies (runs before `Setup pnpm`). `node hold-the-bar.mjs [base] [--committed]`: base via `default-base.mjs` (CI passes `BASE_SHA`); compares `merge-base(base, HEAD)` with the work tree, or with `HEAD` under `--committed`. Parses `git diff -U0 -M`, reads the head's file for the line above. Exit 1 on any fail, 0 otherwise. Under `GITHUB_ACTIONS`, each finding also prints `::error`/`::warning file=…,line=…::`, with `%`, CR, LF (and `:`/`,` in properties) escaped. Exports `holdTheBar()` for the replay. |
| `.github/scripts/hold-the-bar.test.sh`                                                   | NEW    | Self-test in a scratch repo (sources `scratch-git.sh`, checks `scratch_git_unchanged`): every fail case and its reasoned twin; squawk's reason-above and the 0011 chain; `.only` fails even with a reason; Playwright `test.skip(cond, 'why')` passes; string and comment mentions pass; each warning prints and exits 0; `--committed` ignores an uncommitted edit; markdown ignored; the annotation lines escape a `%` and a newline in a path.                                                                                                              |
| `.claude/skills/hold-the-bar/check.sh`, `check.test.sh`                                  | DELETE | Replaced (one implementation). The skill dir keeps `SKILL.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `.github/workflows/ci.yml`                                                               | EDIT   | `quality`: one step, `Hold the bar`, after "Catalog records", before `Setup pnpm`; `if: github.event_name == 'pull_request'`; `env: BASE_SHA`; `run: node .github/scripts/hold-the-bar.mjs "$BASE_SHA" --committed` (reads HEAD, the merge commit). No permissions, secrets or actions change.                                                                                                                                                                                                                                                                 |
| `.husky/pre-push`                                                                        | EDIT   | After the term scan: `node .github/scripts/hold-the-bar.mjs --committed \|\| exit 1` (commits only, so an uncommitted scratch edit cannot block a push). It checks the checked-out branch, not the refs being pushed; the hook comment and AGENTS.md say so (CI checks the PR itself).                                                                                                                                                                                                                                                                         |
| `package.json`                                                                           | EDIT   | `guards:test`: `.claude/skills/hold-the-bar/check.test.sh` → `.github/scripts/hold-the-bar.test.sh`, same position.                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `.github/scripts/review-prefetch.sh` + `.test.sh`                                        | EDIT   | Call the node script (`node "$REPO/.github/scripts/hold-the-bar.mjs" "origin/$BASE" --committed` in the head); the test seeds `hold-the-bar.mjs` + `default-base.mjs` instead of `check.sh`. The `✓ hold-the-bar` and "bar itself changed" strings it asserts are kept.                                                                                                                                                                                                                                                                                        |
| `.claude/skills/hold-the-bar/SKILL.md`                                                   | EDIT   | "Run it" → the script; the table becomes fail/warn as above; says CI runs it on every PR.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `.claude/skills/ship-pr/SKILL.md`, `keep-mergeable/SKILL.md`, `.claude/skills/README.md` | EDIT   | The command and the script path (README's table row and "Scripts beat prose" line; its frozen changelog is left as history).                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `AGENTS.md`                                                                              | EDIT   | "Local hooks vs CI merge-gates": pre-push names the check; the CI checks list adds `hold-the-bar`; `verify`'s "Not covered by it" adds it to the base-diff checks run on their own.                                                                                                                                                                                                                                                                                                                                                                            |
| `.github/scripts/default-base.mjs`                                                       | EDIT   | Its comments name `check.sh` as a caller: now the new script (comment only; the CLI form stays, tested).                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `.github/scripts/default-base.test.sh`                                                   | EDIT   | Its "hold-the-bar uses it" case greps `check.sh`: now asserts `hold-the-bar.mjs` imports `defaultBase`.                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `.github/scripts/check-status-touched.test.sh`                                           | EDIT   | Header comment: "Mirrors … check.test.sh" → the new self-test.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `docs/changelog/<date>-chore-dx-hold-the-bar-script.md`                                  | NEW    | Fragment. `docs/roadmap.md`: no item moves (the ops list is not on it).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## Test plan

- `bash .github/scripts/hold-the-bar.test.sh` (runs in `guards:test`, so in CI's `quality`).
- `bash .github/scripts/review-prefetch.test.sh` and `bash .github/scripts/default-base.test.sh`.
- The replay above, re-run on the final script; its numbers go in the PR description.
- On the PR itself: `quality` runs the new step against this PR's diff (which edits bar files, so it
  must print warnings and pass). A throwaway commit adding `// @ts-ignore` on a branch off this one
  is NOT pushed; the self-test covers it.
- `pnpm skills:check` (the skill's cited paths exist), `pnpm guards:test`.

## Risks / rollback

- **A false fail blocks every PR** (`quality` is required). Mitigation: the replay (3/300, each a
  real unexplained catch); every fail is fixable in the diff with a comment, so no PR is stuck.
  Rollback: revert the one ci.yml step.
- **A PR runs its own copy of the script**, so a PR can weaken it. As AGENTS.md says of every local
  gate in CI: an integrity check for honest authors, not a security boundary. The edit itself warns
  (`.github/scripts/*` is a bar file).
- **Base:** CI's `BASE_SHA` is the merge ref's first parent, HEAD the merge commit, so the diff is
  exactly the PR's (as the feature-guide guard). Push to `main` skips the step (no base).
- **Untracked files are not seen locally** (as today). CI sees everything; `--committed` sees commits.
- **Annotation injection:** a path or line goes into a workflow command; `%`, CR, LF are escaped
  (and `:`, `,` in properties), and the human-readable line shows CR and LF escaped, so a crafted
  filename cannot start a second command on either line. Tested with `a\n::warning title=pwn::…`.
- **A check that cannot run** (an unreadable file, a bad base) prints why and exits 2, never 0.
  Paths are read from the repository's top (git's paths), a `+++` path's trailing TAB is stripped,
  and CRLF lines are read as LF.

## Out-of-scope / deferred

- Judging a reason's quality, or a loosened threshold value (a timeout, a budget): the reviewer's.
- A skip label: no fail needs one, since each is fixed by a comment.
- `it.todo` and "not implemented" as fails.

## Open questions

None.

## Review-response log (adversarial panel)

> Panel cost: correctness-reviewer: 97k tokens · 4.5 min
> Models: high-stakes no · correctness-reviewer: Opus

**Round 1 — correctness-reviewer, P0 0 · P1 4 · P2 4.** Verdicts checked against the prototype and
the tree before any fix:

| #   | Finding                                                                                                                                       | Verdict                     | What changed                                                                                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A test's own title passed as a skip's reason (`it.skip('renders the list', …)`)                                                               | **holds P1**                | A string counts only when the call's first argument is not a string; the call is read across wrapped lines. Self-test: both title forms and `skipIf(cond)('title')` fail; a wrapped Playwright skip passes.           |
| 2   | A directive named in prose failed (`action-matrix.test.ts:32`, migration 0021:68), so rewrapping either would fail `quality`                  | **holds P1**                | A directive is the first token of a comment. Self-test: prose, JSDoc and SQL-comment mentions pass.                                                                                                                   |
| 3   | A path with a space kept git's trailing TAB, the read returned nothing and a `TypeError` followed; reads were cwd-relative                    | **holds P1**                | TAB stripped; `chdir` to the top; `lines[j] ?? ''`; `git show`'s stderr dropped; a top-level catch exits 2 with the reason. Self-test: a space path, reported and read, and a run from a subdirectory.                |
| 4   | `default-base.test.sh` greps the deleted `check.sh`, so `guards:test` would go red                                                            | **holds P1**                | Added to the file list, with `check-status-touched.test.sh` and the README lines.                                                                                                                                     |
| 5   | Multi-line forms fail wrongly (wrapped `test.skip`, a SQL statement over two lines, a JSX comment, a mixed directive run, a template literal) | held at P2, mostly taken    | Taken at plan stage (cheap): wrapped skips, multi-line SQL statements, `{/* … */}` comments, mixed directive runs. Left: a pattern inside a multi-line template literal (a Known miss; no case in the 300-PR replay). |
| 6   | A crafted file name injected a command through the human-readable line                                                                        | held at P2, taken           | CR and LF escaped in that line too; self-test case.                                                                                                                                                                   |
| 7   | CRLF lines skipped the directive check                                                                                                        | held at P2, taken           | `\r` stripped; self-test case.                                                                                                                                                                                        |
| 8   | Pre-push checks HEAD, not the pushed refs                                                                                                     | held at P2, taken as a note | Said in the hook comment and AGENTS.md; CI checks the PR itself.                                                                                                                                                      |

Also taken: the header's `.todo`/`xtest` list; `.gitattributes` is a bar file; the failure heading
says a moved line counts; CI and `review-prefetch.sh` pass `--committed`. Noted, not changed: "two
words" is gameable (the skill now says the reviewer still reads the diff). The P1 fixes are
re-checked by the same lens on the implementation diff, in one round (AGENTS.md → "Review by risk":
the plan, then the diff once). The replay after the fixes is unchanged: 3 of 300.

> Models: high-stakes no · correctness-reviewer: Opus

Roadmap alignment (2026-12-16): checked against the private roadmap; nothing to add here. The work
is the ops list's row 1; no `docs/plan.md` row owns it.
