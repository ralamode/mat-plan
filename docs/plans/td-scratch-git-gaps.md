# TD — the scratch-git helper's coverage check and end check close their known gaps

> Backlog: the Tech-Debt (Beta 1) sheet row _"The scratch-git helper's coverage check and end check
> have gaps: /usr/bin/git and ${G:-git} spellings, a discarded or unreachable check call, a deleted
> final cwd, mutations.test.sh unsetting CI, no relative-path case, an unguarded source line"_. Beta
> 1's tech-debt rows live in the maintainer's sheet, so the sheet is this item's tracker. Branch:
> `chore/td-scratch-git-gaps`. The P2 leftovers of #965's diff review (correctness lens, round 1).
> Builds on [td-selftest-git-env.md](./td-selftest-git-env.md), which stays as merged.

## Goal

#965 gave every guard self-test that starts git one helper, `.github/scripts/scratch-git.sh`. The helper
removes the inherited `GIT_*` variables and ends with a check that the real repository is unchanged.
`scratch-git.test.sh` proves it and fails a `guards:test` entry that skips it. #965's review found six
gaps, each held at P2 because no caller hits one today:

| #   | Gap                                                                                                                                                 | Where it bites                                                                                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The coverage check reads only a bare `git` token: `/usr/bin/git`, `"$SHIM/git"` and `"${G:-git}"` are not seen                                      | a future test that runs git by path or through a variable skips the helper and passes coverage                                                           |
| 2   | Any line naming `scratch_git_unchanged` counts as the call: `scratch_git_unchanged \|\| true`, or a call after the script's final `exit`, passes    | the check runs and its result is thrown away, or never runs                                                                                              |
| 3   | A `source` line split with `\` onto two lines is not recognised                                                                                     | a correct test is refused (false failure, not a hole)                                                                                                    |
| 4   | The end check runs `git --git-dir=…` from the current folder: a test that ends in a folder it deleted reads "unreadable" and reports a false change | probed 2026-12-09: git 2.54 exits 128 "Unable to read current working directory"; `git -C / --git-dir=…` reads fine                                      |
| 5   | The CI branch ("no repository under CI fails") reads `CI` at check time; `mutations.test.sh:19` unsets `CI` after sourcing                          | under CI, that test's check would print "no repository" and pass if resolution failed                                                                    |
| 6   | No case plants a relative `GIT_DIR` / `GIT_INDEX_FILE` and changes folder before the check                                                          | the capture-as-absolute code has no proof; a mutant that keeps the relative path survives                                                                |
| 7   | A failing `source` line does not stop the test (`set -u` without `-e`)                                                                              | a moved or renamed helper gives "command not found" for the check, counted as one failure, while the scratch git commands run with the inherited `GIT_*` |

## Acceptance

1. **Coverage, wider spellings (gap 1).** A non-comment line is a git line when it holds a bare `git`
   word (today's rule), **or** a word whose last path segment is `git` (`/usr/bin/git`,
   `"$SHIM/git"`), **or** a `${NAME:-git}`, `${NAME-git}`, `${NAME:=git}` or `${NAME=git}` expansion.
   A planted test using each of `/usr/bin/git`, `"$SHIM/git"`, `${G:-git}` and `${G-git}`, without the
   helper, is refused. The real tree still passes: the lines this newly reads as git
   (`hooks.test.sh:256`, `changed-scopes.test.sh:238`, `scratch-git.test.sh:61`) are in files that
   source the helper before them.
2. **Coverage, a call that counts (gap 2).** The call is a line that starts in column 0 with
   `scratch_git_unchanged || <name>=$((` (its result goes into a counter), and `<name>` appears as a
   word on a later non-comment line (the counter is read). It must come after the last git line **and
   before the first top-level `exit`** (a line starting `exit` in column 0). Planted
   `scratch_git_unchanged || true`, a bare `scratch_git_unchanged`, an indented counted call inside a
   function, a counter nobody reads, and a counted call after a column-0 `exit` are each refused.
   **Plant bodies are built so the scanned self-test itself never holds a column-0 `exit`** (the
   after-`exit` plant is written with `printf`, not a heredoc), since the real-tree case scans
   `scratch-git.test.sh` too.
3. **Coverage, the source line (gaps 3 and 7).** Lines ending in `\` are joined before matching, so a
   two-line `source \` is recognised. The source line must end in `|| exit 1`. A planted source line
   without it is refused; all sixteen real source lines, and the plants, gain it. The five existing
   plants move to the counted form (`|| fails=$((fails + 1))`, read on a later line) and a guarded
   source line, so each still fails for the one reason it names.
4. **`source` returns 0 (made load-bearing by 3).** The helper ends with an explicit `:` and a comment
   that callers rely on it. The test's `child()` runs `source "$0" || exit 97`, and every child case
   asserts the exit is not 97, so a helper whose `source` fails cannot pass a case.
5. **End check from any folder (gap 4).** Every git call in the fingerprint goes through one function,
   `git -C / --git-dir=<absolute> …` (six calls today, the inherited-index read included). A case that
   sources the helper, makes a folder, `cd`s into it, deletes it and then calls the check passes (exit
   0, ✓); the same case with a planted `GIT_INDEX_FILE` passes too.
6. **CI captured at source time (gap 5).** The helper records `CI` when it is sourced and the check
   reads the recorded value. A case that sources under `CI=true` with no repository, then
   `unset CI`, then calls the check, fails. (Evidence of the gap: `mutations.test.sh:19` unsets `CI`;
   `check-bundle-size.test.sh:105` and `:223-224` set it to empty and to `1`.)
7. **Relative paths (gap 6).** A case plants `GIT_DIR` and `GIT_INDEX_FILE` as paths relative to the
   sourcing folder (an inherited repository and its alternate index), `cd`s elsewhere, changes the
   inherited index, and the check reports the inherited git directory changed. The same case with no
   change passes.
8. `pnpm guards:test` passes. Each new case kills the helper or coverage mutant it names (Test plan).

## File-by-file changes

- **`.github/scripts/scratch-git.sh`**:
  - `_scratch_git_print` starts git only through `_scratch_git_g() { git -C / --git-dir="$gd" "$@"; }`
    (six calls); the resolution of `SCRATCH_GIT_WATCH` and this checkout already uses `-C`.
  - `_scratch_git_ci="${CI:-}"` at source time; `scratch_git_unchanged` tests it instead of `CI`.
  - Ends with `:` and a comment: callers' `|| exit 1` relies on `source` returning 0.
  - Header: the usage lines show `|| exit 1` on the `source` line, and the coverage sentence names the
    three spellings and the counted-call rule. It still says that a git started by a script the test
    runs is not seen.
- **`.github/scripts/scratch-git.test.sh`**:
  - The coverage function's git test: the three patterns in criterion 1; the source test joins
    backslash continuations and requires `|| exit 1`; the call test is criterion 2's form, before the
    first column-0 `exit`.
  - New cases: the planted coverage offenders of criteria 1–3, the deleted-folder cases (5), the
    CI-unset case (6), and the relative-path case (7). `child()` guards its
    `source` (4). The five existing plants are updated per criterion 3.
  - Its own `source` line gains `|| exit 1`.
- **The sixteen sourcing self-tests** (`hooks.test.sh`, `hold-the-bar/check.test.sh`,
  `mutations.test.sh` and thirteen in `.github/scripts/`): `|| exit 1` appended to the `source` line.
  No other change.
- **Changelog fragment** for the branch.

No `package.json`, workflow, permission or secret change; `docs/lessons.md`'s #531 entry already
points at the helper and needs no edit.

## Test plan

- `bash .github/scripts/scratch-git.test.sh`, plus these mutants, each killed by the case named (run
  from a `git archive` copy, so the working tree is never patched):

  | Mutant                                                | Killed by                                                                                                                                       |
  | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
  | path-ending-`/git` pattern only accepts a leading `/` | coverage: `"$SHIM/git"` planted                                                                                                                 |
  | path-ending-`/git` pattern removed                    | coverage: `/usr/bin/git` planted                                                                                                                |
  | `${NAME:-git}` pattern requires the colon             | coverage: `${G-git}` planted                                                                                                                    |
  | `${NAME:-git}` pattern removed                        | coverage: `"${G:-git}"` planted                                                                                                                 |
  | call accepted without `\|\| <name>=$((`               | coverage: `\|\| true` and bare call planted                                                                                                     |
  | call accepted when indented                           | coverage: counted call inside a function planted                                                                                                |
  | counter not required to be read later                 | coverage: unread counter planted                                                                                                                |
  | column-0 `exit` ignored                               | coverage: call after `exit` planted                                                                                                             |
  | `\|\| exit 1` not required                            | coverage: unguarded source planted                                                                                                              |
  | continuation not joined                               | coverage: two-line `source \` passes                                                                                                            |
  | `-C /` dropped from `_scratch_git_g`                  | end check: deleted final folder                                                                                                                 |
  | `-C /` dropped from the inherited-index read only     | end check: deleted final folder with an inherited index                                                                                         |
  | `CI` read at check time                               | end check: CI unset after sourcing                                                                                                              |
  | relative `GIT_INDEX_FILE` kept relative               | end check: relative paths                                                                                                                       |
  | helper's last top-level command returns 1             | the self-test's own guarded `source` line (it exits before any case runs; `child()`'s `\|\| exit 97` is a second guard no mutant reaches alone) |

- `pnpm guards:test` once locally, under the heavy-run lock; CI's `quality` runs it again.

## Risks / rollback

- **A false refusal from the wider git pattern:** a future line that names a folder called `git`
  (`mkdir "$tmp/git"`) makes coverage demand the helper. That costs one `source` line and one call,
  and the refusal message names the line, so the author can see why.
- **A column-0 `exit` inside an unindented `if` block** counts as top-level. No guard self-test has
  one before its call today (checked: the two column-0 `exit`s, `check-bundle-size.test.sh:279` and
  `code-health.test.sh:273`, follow the call). If one appears, the refusal names the line.
- **Known limits of a text check:** a column-0 call inside an unindented `if false` block, or a
  counter that is read but does not reach the exit status, still pass. The check stops the mistakes
  that are easy to make (a discarded result, an indented or unreachable call), not deliberate ones.
- A test that exports its own `GIT_INDEX_FILE` after sourcing leaks it into this checkout's index read
  (with or without `-C /`). No caller does; the header says so.
- Rollback: revert the PR.

## Out-of-scope / declined

- **Watching more refs** (`for-each-ref refs/heads refs/tags refs/stash`, the row's optional item):
  declined. `refs/heads` and the stash are shared by every worktree of this repository. On this
  machine several sessions commit in their own worktrees while a suite runs, so the check would report
  a change no self-test made. `HEAD` and this checkout's branch are already watched.
- A git started by a script the test runs (a shim, `probe.sh`): still not seen by a text check, and
  the helper's header keeps saying so. The isolation (no `GIT_*` reaches the child) is what protects
  the repository there.

## Open questions

- None.

## Review-response log (adversarial panel)

> Lenses (AGENTS.md → Review by risk, "CI, hooks and guards"): `correctness-reviewer` (Opus). No
> workflow permission, secret or action changes, so no security lens; no external read for this kind.
> Roadmap alignment (2026-12-09): advances no roadmap item; a tech-debt row from #965's review, owned
> by the ci-savings lane; checked against the private roadmap, nothing to add here.

> Plan round 1 (2026-12-09): correctness, Opus, about 88k tokens · 4 min. `BLOCKING 1 · SHOULD 4 · NIT 3`.

- **BLOCKING 1: the after-`exit` plant, written as a heredoc, puts a column-0 `exit` in
  `scratch-git.test.sh` itself, so the real-tree case refuses the file.** Accepted: that plant is
  built with `printf`; criterion 2 says plant bodies never hold a column-0 `exit`.
- **SHOULD 1: the five existing plants fail under the new rules for the wrong reason.** Accepted:
  criterion 3 moves them to the counted form and a guarded source line.
- **SHOULD 2: six git calls, not five; dropping `-C /` from the inherited-index read alone survives.**
  Accepted: one `_scratch_git_g` function for every call, a deleted-folder case with an inherited
  index, and its mutant row.
- **SHOULD 3: `|| exit 1` makes `source`'s status load-bearing, and nothing tests it.** Accepted:
  criterion 4 (a final `:`, `child()` exits 97 on a failed source, each case asserts not 97).
- **SHOULD 4: an indented call in a function that never runs, or an unread counter, still passes.**
  Accepted: the call starts in column 0 and its counter is read on a later line, each with a plant
  and a mutant; `if false` at column 0 is recorded under Risks as a known limit.
- **NIT 1: the list of newly read lines.** Accepted: `hooks.test.sh:596` already matched;
  `scratch-git.test.sh:60` added.
- **NIT 2: `check-bundle-size.test.sh` also changes `CI`.** Accepted: named in criterion 6.
- **NIT 3: plant `"$SHIM/git"` and `${G-git}`; widen to `:?[-=]`.** Accepted.
- **Also found: an inherited index file that does not exist reads as an empty index** (from #965).
  Accepted as criterion 8: the fingerprint records the file's presence, with a case and a mutant.

> Plan round 2 (re-check of the fixes only, effort medium): correctness, Opus, about 13k tokens · 1 min.
> `BLOCKING 0 · SHOULD 1 · NIT 0`. Round-1 findings: all eight closed.

- **SHOULD 1: criterion 8's case cannot fail on its mutant.** An index file that is missing at the start
  and then gains entries already changes the fingerprint; only a file created with no entries is
  missed, and that change is harmless. The lens withdrew its round-1 "also found" item. Accepted:
  criterion 8, its case, its mutant row and the `present`/`absent` field are dropped.

### Diff review (round 1, head `77d716d54`): correctness, Opus. `P0 0 · P1 0 · P2 3`; author's verdicts `P0 0 · P1 1 · P2 2`

- **P2-1, raised to P1: the backslash join merged a comment ending in `\` or a line ending in `\\` into
  the next line**, so a git line or a column-0 `exit` after one went unseen. That was a regression this
  diff added to the coverage check. Fixed: only a non-comment line ending in one unescaped backslash
  continues, with a plant for each shape. Re-checked on the fix diff.
- **P2-2: the "source fails" mutant is killed by the self-test's own guarded `source` line, not by a
  child case.** Held at P2; the Test plan row says so now (criterion 4's `child()` guard stays as a
  second line of defence).
- **P2-3: a counter read only in a comment counts as read.** Held at P2; filed to the Tech-Debt
  (Beta 1) sheet.
- **Nits:** the changelog's gap count and "a shim" wording, and the line cite in criterion 1, fixed.
