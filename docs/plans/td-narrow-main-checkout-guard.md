# The main-checkout guard stops refusing polling loops, scratch repositories and read-only git

_Tech debt: "Lanes coordinate by messages and acknowledgements, and the main-checkout guard blocks
mostly harmless commands" (the Beta 1 tech-debt list), repo side only. Also closes `DX-4` in
[plan.md](../plan.md) ("the main-checkout guard blocks harmless variable-named commands"). Status:
**draft**, for the correctness lens (§ Review-response log)._

## Where this sits

- **Owning row:** the tech-debt item above, part (2): narrow `.claude/hooks/guard-main-checkout.mjs`,
  with a self-test case for each form it now allows and each write it still refuses. Part (1), lanes
  reading state from files instead of messaging each other, lives outside this repository and is the
  maintainer's.
- **Gates nothing.** No lane waits on it; every lane benefits from fewer refused commands.
- _Roadmap alignment (2026-12-09): checked against the private roadmap; nothing to add here. No
  `ID-1` keep-open item is touched._ Roadmap: none moved.

## Goal

The guard keeps the shared main checkout on `main`. It is an allowlist, and it refuses anything it
cannot read. Measured over every session transcript in this project (2026-09 to 2026-12-09): **501
refusals of 412 distinct commands.** 105 of those commands are allowed by today's guard already (it
was fixed since). Of the other 307, most are not writes to the main checkout at all:

| Refused as                                   | Commands | Why it is a false positive                                                                                                                                                        |
| -------------------------------------------- | -------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "a command whose name comes from a variable" |       93 | A loop `do s=$(gh pr checks …)`: the assignment after `do` is read as the command name. Or `B="python3 board.py"; $B pr 1`: the variable was set two words earlier, to a literal. |
| `git init`, possibly in the main checkout    |       36 | A scratch repository in a directory from `mktemp -d` or a literal scratch path held in a variable (`cd $S && git init`), or `git init /tmp/x` run from the main checkout.         |
| `git worktree remove --force`                |       25 | The documented cleanup in `review-pr` (step 6, the parent-commit proof), and of probe worktrees with installed or patched files.                                                  |
| `git archive` / `git merge-tree`             |       33 | Read-only: an archive to stdout (the isolated copies lenses patch in), a trial merge (`merge-tree --write-tree` writes objects, never a ref).                                     |
| the same, through `git -C $W` / `cd $S`      |       36 | A worktree or scratch path held in a variable assigned a literal earlier in the same command.                                                                                     |

After this change, **84** of the 412 are still refused. They are real writes or forms outside the
row: `git push` from the main checkout (24), `git branch -D ${w#*:}` and other names the guard cannot
read (10), `git add` / `merge` / `init` in a directory from an unset variable such as
`$CLAUDE_JOB_DIR` (24), `git config` writes, `git clone` into the checkout, `git checkout`.

Each false positive costs a retry, and teaches the escape hatch (`MAT_PLAN_ALLOW_MAIN_CHECKOUT=1`),
which is the opposite of what the guard is for.

## Acceptance

Each is a `hooks.test.sh` case (allow or deny), run by `pnpm guards:test` locally and in CI's
`quality` job.

1. **Assignments after a keyword.** `for i in 1 2; do s=$(gh pr checks 1); [ -n "$s" ] && break; done`
   and `until s=$(gh …); do sleep 5; done` are allowed in the main checkout. `if x; then GIT_DIR=… git
checkout -b y; fi` is still refused (the env after `then` is read).
2. **Variables assigned earlier in the same command are expanded.** Allowed in the main checkout:
   `B="python3 -I /x/board.py"; $B pr 1 next`; `W=<linked worktree>; git -C $W checkout -b y`;
   `S=<path outside the repo>; mkdir -p $S && cd $S && git init -q && git add -A`. Still refused:
   `G=git; $G checkout -b y`; `R=<main checkout>; git -C $R checkout -b y`; `G=git; G=echo; $G
checkout -b y` (two values: unknown); `for G in git echo; do $G checkout -b y; done` (a loop
   variable: unknown); `(G=echo); $G checkout -b y` (a subshell's assignment does not leak out);
   `"$UNSET" checkout -b y`.
3. **A `mktemp -d` directory is outside the checkout.** `T=$(mktemp -d); cd $T && git init -q && git
commit …` and `git -C $T/r init` are allowed. Still refused: `T=$(mktemp -d ./x.XXXX)` used from
   the main checkout (the template puts it inside the checkout: `cd $T && git checkout -b y`), and
   `T=$(mktemp -d); cd $T/../../<main checkout>` resolves exactly (the sentinel sits in `$TMPDIR`, so
   `..` lands where the real directory's `..` would).
4. **`git init <directory>` from the main checkout** is allowed when `<directory>`, or its nearest
   existing ancestor, is outside the main checkout. Refused: `git init` and `git init .` there;
   `git init sub` (inside it); `GIT_DIR=… git init /tmp/x`; `git init --separate-git-dir=… /tmp/x`; an
   abbreviated option (`git init --templ /tmp/t`, which git reads as `--template`); `git -c
core.hooksPath=x init /tmp/x`.
5. **`git archive`** to stdout and **`git merge-tree`** are allowed; `git archive -o f`, `--output`,
   `--remote`, `--exec` are refused. `git count-objects` is allowed (read-only).
6. **`git worktree remove --force <path>`** (one `--force` or `-f`) is allowed; twice (`-f -f`,
   `-ff`, `--force --force`), which also removes a LOCKED worktree, is refused.
7. **No regression:** every existing deny case still denies, except the three `worktree remove
--force` / `-f` / `--forc` cases this change allows on purpose (each becomes an allow case, and a
   twice-forced deny case is added beside them). The kill and hook-skip guards, which import this
   file's `lex()`, keep every case.
8. **The recorded denials, replayed:** the 412 commands, re-checked by the new guard, leave 84
   refused (this table), and none of the 84 is a form named in 1 to 6.

## How it works

All in `.claude/hooks/guard-main-checkout.mjs`; the guard stays one file.

- **Keyword, then assignments.** The segment walk reads leading assignments, then strips keywords
  (`do`, `then`, …). It now reads assignments again after each keyword, so `do s=$(…)` is an
  assignment, not a command named `s=$`.
- **Shell variables.** The walk state gains `vars`, a map from name to value (or `null`, unknown).
  An assignment-only segment (`B=x`, `export B=x`, `local`, `readonly`) sets a variable; an assignment
  before a command is only that command's environment, as in the shell. A value is known when it is
  a literal after expanding known variables (`R=$T/repo`); a substitution, `~`, or an unknown
  variable makes it unknown. A second assignment with a different value, a `for`/`select` loop
  variable, `read` and `unset` make it unknown. The map is replaced, never mutated, so a subshell's
  or a substitution's assignments stay inside it, the way the directory state already does.
- **Expansion.** Before a segment is read, each word's `$NAME` / `${NAME}` is replaced when every
  reference in it is known and no value holds whitespace (unquoted, the shell would split it; the
  quotes are gone by then). The command word may expand to several words (`$B` above), which are
  spliced in and read as a command, wrappers included. `${x%y}`, `$1`, `$@` and the like are never
  expanded.
- **`$(…)` is no longer `$`.** A command substitution left a bare `$` in its word, so `"$(x)bar"` read
  as `$bar`. It now leaves `$(…)`, which still contains `$` (unresolvable everywhere it did before) and
  never matches a variable name. The sibling kill guard treats any word with `$` that is not one
  variable as unreadable, so its cases keep their verdicts (acceptance 7).
- **`mktemp -d`.** `T=$(mktemp -d)` (also `-t prefix`, `-dt`, a template with a `/`) records
  `$TMPDIR/.mktemp-unborn`, or the template's parent, so the parent is exact and only the leaf is
  invented. Any other option, a template with a variable, or a bare template from an unresolvable
  directory: unknown. A path at or below the invented leaf is judged by the leaf's parent (a fresh,
  empty directory is in whatever repository its parent is in), so `mktemp -d ./x.XXXX` from the main
  checkout is still the main checkout, and the branch and clean-tree probes run in a directory that
  exists.
- **`git init`.** A new `initsElsewhere()` allows `git init [options] <directory>` when the directory's
  nearest existing ancestor is not the main checkout, nothing redirects git (`GIT_DIR`,
  `GIT_WORK_TREE`, `--git-dir`, `--work-tree`, `--separate-git-dir`), no `-c` key is off the
  allowlist, and every option is one read whole (`-q`, `--bare`, `-b`, `--initial-branch`,
  `--template`, `--object-format`, `--ref-format`, `--shared`). The invocation record gains `gitEnv`
  for this.
- **`archive`, `merge-tree`, `count-objects`, `worktree remove --force`** are allowlist entries in
  `allowedBySubcommand`, with the refusals in acceptance 5 and 6.
- **The header** lists the new entries, the variable rule, and one new known gap.

## Files

| File                                          | Change                                                                                                      |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `.claude/hooks/guard-main-checkout.mjs`       | the above (~+130 lines)                                                                                     |
| `.claude/hooks/hooks.test.sh`                 | an allow and a deny case per form (acceptance 1–6); three `--force` cases flipped, twice-forced cases added |
| `.claude/skills/review-pr/SKILL.md`           | none: its `git worktree remove --force` (step 6) now passes the guard as written                            |
| `docs/plan.md`                                | `DX-4` marked done by this PR                                                                               |
| `docs/tech-debt.md`                           | none expected; checked for an entry on the guard's false positives                                          |
| `docs/changelog/<date>-<branch>.md`           | the fragment                                                                                                |
| `docs/plans/td-narrow-main-checkout-guard.md` | this plan                                                                                                   |

## Test plan

- `bash .claude/hooks/hooks.test.sh` (inside `pnpm guards:test`): every new case, every old case.
- The replay (acceptance 8) is run once, by hand, from a script outside the repo (the transcripts are
  personal data and never enter the tree); its counts go in the PR description.

## Risks / rollback

- **A variable read wrongly makes a write look safe.** The rule only ever replaces a variable with a
  value the same command gave it, in text order, and treats every other case as unknown, which stays
  refused as before. The known way to fool it: a variable set in one branch of an `if` and used after
  it, when the other branch does not assign it (`if c; then G=echo; fi; $G checkout`, where the shell
  would run `checkout` from an unset `G`). That needs a command written to evade the guard, which is
  outside its stated scope (best-effort against well-meaning agents). Listed in KNOWN GAPS.
- **`worktree remove --force` deletes uncommitted work in that worktree.** It cannot touch the main
  checkout (git refuses to remove the main worktree), and `rm -rf <worktree> && git worktree prune`,
  which the guard already allows and `review-pr` once used instead, does the same. A LOCKED worktree
  still needs two `--force`, which stays refused.
- **Rollback:** revert the PR; the guard returns to today's allowlist. No state, no migration.

## Alternatives considered

- **Allow any command named by a variable when no git or gh can result.** Unknowable without the
  value; refused for that reason.
- **Resolve `$CLAUDE_JOB_DIR`, `$HOME` and other environment variables from the hook's own
  environment.** Removes most of the 24 remaining scratch-directory refusals, but the hook's
  environment is not guaranteed to be the Bash tool's shell environment. Left for a later change if
  the remainder still costs retries.
- **Treat a directory that does not exist yet as part of its nearest existing ancestor everywhere.**
  Closes a small gap (`mkdir x && cd x && git checkout -b y` inside the main checkout), but refuses
  `git worktree add $D … && cd $D && git apply …` in one command, a pattern the transcripts show.
  Applied to `git init`'s target only.

## Out of scope

- Part (1) of the row (messages versus status files), which lives outside this repository.
- `git push` from the main checkout, and the duplicate shell walk in `shell-commands.mjs`
  (tech-debt.md → "Two shell-wrapper walks"); the assignment-after-keyword bug exists there too, but
  it causes no false positive in the kill or hook-skip guard.

## Open questions

None.

## Review-response log

_Correctness lens, pending._
