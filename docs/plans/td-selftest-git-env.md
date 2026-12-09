# TD — guard self-tests that build scratch git repositories cannot write to this one

> Backlog: the Tech-Debt (Beta 1) sheet row _"Ten guard self-tests run git init/add/commit with
> inherited GIT\_\* variables and global config, so run from a hook they could write to the real
> repository"_. Beta 1's tech-debt rows live in the maintainer's sheet, so the sheet is this item's
> tracker. Branch: `chore/td-selftest-git-env`. Found by the security lens on #958, outside its diff.

## Goal

Git exports `GIT_DIR` (and its kin) to a hook, and a child `git` obeys those over the directory it is
started in. A self-test that runs `git init`, `add` or `commit` in a temporary folder therefore acts on
**this** repository when something runs it from a hook: that is how #531 wrote `core.bare = true` into
the shared `.git/config` and committed a scratch tree onto a real branch (docs/lessons.md, "A test that
ran `git init` in a temp directory re-initialised THIS repository"). The lesson's rule: remove every
inherited `GIT_*`, ignore global and system config, and check afterwards that this repository is
unchanged.

Two self-tests follow it (`scan-refs.test.sh`, and `check-no-symlinks.test.sh` once #958 merges), each
with its own inline copy. **Fifteen** others in `guards:test` build scratch repositories and do not (the
sheet row counted ten; a recount by `init`/`clone` finds fifteen):

`.claude/hooks/hooks.test.sh`, `.claude/skills/hold-the-bar/check.test.sh`, and in `.github/scripts/`:
`check-skills`, `check-status-touched`, `resolve-pr-base`, `review-prefetch`, `check-feature-guides`,
`default-base`, `probe`, `check-conflict-markers`, `test-changed`, `changed-scopes`,
`check-bundle-size`, `code-health`; and `packages/db/scripts/mutations.test.sh`.

The hazard is latent: no hook runs `guards:test` today (pre-push runs `typecheck` and `test:changed`,
which runs no `.test.sh`). It becomes live the day one does, and the failure is silent when the test
is run by hand, which is why #531 was pushed.

## Acceptance

1. Every self-test in `guards:test` with a non-comment line containing the token `git` sources one
   shared helper **before** that first line, and calls the helper's end-of-run check **after** the last
   one and before it reports. The one exception is `scan-refs.test.sh` (ref-scan's file, which already
   does both inline), named with that reason in the coverage check. The rule follows the lesson's
   wording: a test that _starts_ git, not only one that writes (16 files today, the same set).
2. The helper, before anything else, captures any inherited `GIT_DIR` and `GIT_INDEX_FILE`, then
   removes every `GIT_*` variable and isolates config: `GIT_CONFIG_GLOBAL=/dev/null`,
   `GIT_CONFIG_NOSYSTEM=1`, and `core.excludesFile` / `core.attributesFile` set to `/dev/null` through
   `GIT_CONFIG_COUNT`/`KEY`/`VALUE` (the global-config override does not stop git's default
   `$XDG_CONFIG_HOME/git/ignore` and `attributes`).
3. It watches **this checkout** (resolved once, at source time, from its own location) and, when one
   was inherited, **the inherited git directory and index**. For each it records `HEAD` (SHA),
   `symbolic-ref -q HEAD`, `config --local --get-regexp '^(core|user)\.'`, and the index's staged
   entries hashed (`ls-files -s | cksum`, or the inherited index file's own entries). It reads them
   back at the end through the recorded absolute paths (`--git-dir` / `--work-tree`), never by
   re-resolving, and treats a read error as "changed". A read error is a git directory that no longer
   reads (`rev-parse --git-dir` or `ls-files` fails); a detached HEAD (CI's pull-request checkout), an
   unborn HEAD and a config with no match are recorded values, not errors.
   With no repository at source time (a `git archive` copy) it prints `no repository to watch`, not a
   ✓, and fails under `CI=true`, where a checkout always exists. On a change it prints the before and
   after values, and says "or you staged or committed during the run".
4. A new self-test, `scratch-git.test.sh`, proves the helper and the coverage. It sources the helper
   itself (the coverage check reads it like any other entry):
   - **isolation:** under a planted `GIT_DIR` that is a throwaway repository's _linked-worktree_ git
     directory (`.git/worktrees/<name>`: `init` there writes `core.bare = true` into the shared config,
     probed 2026-12-09; a `GIT_DIR` ending in `/.git` does not), plus `GIT_INDEX_FILE` and
     `GIT_WORK_TREE`, a sourced helper and then `git init && git add && git commit` in a scratch folder
     leave the throwaway's `core.bare`, `HEAD` and index unchanged;
   - **global config:** with `HOME` and `XDG_CONFIG_HOME` pointed at a temp directory whose
     `.gitconfig` holds `init.defaultBranch = planted` and `core.hooksPath` at a `post-commit` hook
     that touches a marker, the scratch repository's `HEAD` is not `refs/heads/planted` and the marker
     does not exist. (`GIT_CONFIG_NOSYSTEM` cannot be tested without root: planting a system config
     needs `GIT_CONFIG_SYSTEM`, which the unset removes. Stated, not claimed.)
   - **the end check fails** on each planted change to the watched repository: `core.bare`, `HEAD`, a
     branch switch at the same SHA, a `user.email` write, a staged file; on an inherited index that
     changes; and on a repository whose recorded git directory is gone. It passes when nothing
     changes, on a branch and on a detached HEAD.
   - **coverage** fails on a planted `guards:test` entry that runs `git init` without the helper, one
     that sources it after its first `git` line, one that calls the check before its last `git` line,
     one that calls `g init` through a wrapper, and one that sources it but never calls the check;
     it passes on the real `package.json`.
5. `pnpm guards:test` passes, and each converted self-test, run with `GIT_DIR` set to a throwaway
   repository's linked-worktree git directory, passes **and** its own end check finds that repository
   unchanged (the lesson's "check before pushing", now automatic through criterion 3).

## File-by-file changes

- **`.github/scripts/scratch-git.sh`** (new, sourced, not executed). Placement: beside the scripts
  whose self-tests use it; `.github/scripts/` has no `lib/` and one helper does not earn one.
  - Every global and function is prefixed `_scratch_git_` (the public check is
    `scratch_git_unchanged`); the loop variable is unset after the loop. Callers name their own
    `repo`, `v`, `bare_before` (`hooks.test.sh:25`, `test-changed.test.sh:19`), so the helper reads
    none of theirs and they read none of its. Safe under `set -u`.
  - Criteria 2 and 3 above. `SCRATCH_GIT_WATCH` (read as `${SCRATCH_GIT_WATCH:-}`) replaces the
    checkout as the watched repository; only the helper's self-test sets it.
  - Sets no `trap`: every caller already owns its `EXIT` trap. Each caller counts a failure in its
    own counter (`scratch_git_unchanged || fails=$((fails + 1))`).
  - Identity is not configured. The callers set it in the scratch repository's own config
    (`config user.email`, eight files) or with `-c user.*`; CI has no global identity, so a caller
    that relied on one would already fail there.
- **The fifteen self-tests above:** one `source` line after `set -uo pipefail` and before the first
  `git`, and one `scratch_git_unchanged || …` line before the final report. No other change. Where a
  test's counter has another name (`fail`, `failures`), the line uses it.
- **`package.json`**: `scratch-git.test.sh` joins `guards:test`.
- **`check-no-symlinks.test.sh`** (#958): if #958 merges first, this PR converts its inline copy to the
  helper when it merges `main` in; if this PR merges first, #958 merges `main` in and converts it. Either
  way the coverage check names it.
- **`docs/lessons.md`**: the #531 entry's rule names the helper as the way a shell self-test meets it
  (beside `approvals.test.ts` for TypeScript), and its "check before pushing" names a linked-worktree
  git directory, the case that flips `core.bare`.
- **Changelog fragment** for the branch.

## Test plan

- `bash .github/scripts/scratch-git.test.sh`, and the helper mutants it must fail, each by a named
  case: no `GIT_*` unset (isolation); no global-config override (global config); `scratch_git_unchanged`
  always 0 (end check); index not compared (staged file); symbolic ref not compared (branch switch);
  local config not compared (`user.email`); inherited directory not watched (inherited index); a
  read error treated as unchanged (git directory gone); a detached HEAD read as an error (detached, no
  change).
- `pnpm guards:test` locally (one run, under the heavy-run lock).
- Criterion 5: the fifteen plus `scratch-git.test.sh` with `GIT_DIR` set to a throwaway
  linked-worktree git directory, one loop, its output in the PR. `scan-refs.test.sh` keeps its inline
  copy, which watches only this checkout, so the loop checks the throwaway itself for it.

## Risks / rollback

- A self-test that silently relied on the developer's global config (an identity, a default branch,
  signing) now fails locally. That is intended: CI has none of those, so it would already fail there.
- `hooks.test.sh` builds commands with `GIT_*` in them as strings for the guard to judge; the helper
  unsets the test's own environment, not those strings, so its cases are unchanged.
- A false "changed": the same session stages, or another session pulls on the main checkout, while
  the suite runs. The check prints before and after, and names that cause.
- `review-prefetch.sh:89` unsets `GIT_CONFIG_NOSYSTEM` and `GIT_CONFIG_GLOBAL` for the rest of that
  script under test, so its config is not isolated after that line; it is still safe, since no
  `GIT_*` remains. `heavy-slot.mjs:95` reads `rev-parse --abbrev-ref HEAD` with its inherited
  environment, read-only, for a label. Neither is changed here.
- Rollback: revert the PR; the self-tests return to their current form.

## Out-of-scope / deferred

- Running `guards:test` from a hook. This PR removes the hazard that would make that unsafe; whether to
  do it is a separate question.
- `scan-refs.test.sh` keeps its inline copy (ref-scan's file); a later ref-scan PR may switch to the
  helper and drop the exception.
- TypeScript tests that start `git` (the `approvals.test.ts` pattern) are not shell; not touched.

## Open questions

- None.

## Review-response log (adversarial panel)

> Lenses (AGENTS.md → Review by risk, "CI, hooks and guards"): `correctness-reviewer` (Opus). No
> workflow permission, secret or action changes, so no security lens; no external read for this kind.

> Plan round 1 (2026-12-09): correctness, Opus, about 75k tokens · 7 min. `BLOCKING 1 · SHOULD 5 · NIT 2`.

- **BLOCKING 1: the "no global-config override" mutant survives every planted case.** Accepted:
  criterion 4's global-config case plants `HOME`/`XDG_CONFIG_HOME` with a default branch and a hook;
  `GIT_CONFIG_NOSYSTEM` is stated as untestable without root.
- **SHOULD 2: the fingerprint misses a same-SHA branch switch and local config writes; "every caller
  passes `-c user.*`" is false.** Accepted: symbolic ref and `--local` `core.*`/`user.*` join the
  fingerprint, with planted cases; the sentence is corrected (eight callers use repository config).
- **SHOULD 3: helper names would collide with callers' `repo`, `v`.** Accepted: `_scratch_git_` prefix.
- **SHOULD 4: the check passes when the watched repository cannot be read.** Accepted: resolve once,
  read back through recorded paths, a read error is "changed", no repository prints its own line and
  fails under `CI=true`.
- **SHOULD 5: the check watches this checkout, not the inherited `GIT_DIR`/`GIT_INDEX_FILE`.**
  Accepted: both are captured before the unset and watched; criterion 5 is now automatic.
- **SHOULD 6: the coverage rule is ambiguous, unordered, narrower than the lesson.** Accepted: any
  non-comment line with the token `git`; source before the first, call after the last; planted
  wrapper and ordering cases; the self-test sources the helper itself.
- **NIT 1: a `GIT_DIR` ending in `/.git` cannot reproduce #531's `core.bare` flip.** Accepted and
  probed (2026-12-09, a temp folder): `init` under `.git/worktrees/<name>` set the shared `core.bare`
  to `true`; under `.git` it stayed `false`. The planted `GIT_DIR` is the linked-worktree one.
- **NIT 2: a false "changed" when the session stages during the run.** Accepted: before/after printed,
  cause named.
- **Also found: `GIT_CONFIG_GLOBAL=/dev/null` leaves `~/.config/git/ignore` and `attributes` read.**
  Accepted: `core.excludesFile`/`core.attributesFile` to `/dev/null` through `GIT_CONFIG_COUNT`.
- **Also found: `review-prefetch.sh:89` and `heavy-slot.mjs:95`.** Recorded under Risks; unchanged.

> Plan round 2 (re-check of the fixes only, effort medium): correctness, Opus, about 25k tokens · 3 min.
> `BLOCKING 0 · SHOULD 1 · NIT 3`. Round-1 findings: all six closed.

- **SHOULD 1: "a read error is changed", read literally, fails every test on CI's detached HEAD.**
  Accepted: a read error is a git directory that no longer reads; a detached or unborn HEAD and an
  empty config match are values. A no-change case on a detached HEAD proves it.
- **NIT 1: the unreadable case cannot tell a re-resolving mutant from the helper.** Accepted: the
  mutant is now "a read error treated as unchanged", the case removes the recorded git directory, and
  the `ls-files` parenthetical is gone.
- **NIT 2: "the sixteen" is ambiguous; scan-refs watches only this checkout.** Accepted: named.
- **NIT 3: capture `GIT_DIR`/`GIT_INDEX_FILE` as absolute paths; clear `CI` in the no-repository
  case.** Accepted: both are resolved against the cwd at source time, and every case runs under
  `env -i`, so `CI` is set only where a case plants it.

### Implementation notes (deviations from the plan, for the diff review)

- **A repository that cannot be read at the start fails the end check.** The mutant "a detached HEAD
  read as an error" survived the plan's cases: the start and end reads were both "unreadable", so they
  compared equal and every change went unseen. Now a start that could not be read fails with its own
  line, and the detached no-change case kills the mutant. All eleven mutants in the Test plan fail
  the self-test (table in the PR).
- **The source-line pattern** allows spaces (`source "$(cd "$(dirname "$0")" && pwd)/scratch-git.sh"`);
  the first draft's `\S*` missed every real caller, which the real-tree case caught.
