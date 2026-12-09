# The main-checkout guard stops refusing polling loops, scratch repositories and read-only git

_Tech debt: "Lanes coordinate by messages and acknowledgements, and the main-checkout guard blocks
mostly harmless commands" (the Beta 1 tech-debt list), repo side only. Also closes `DX-4` in
[plan.md](../plan.md) ("the main-checkout guard blocks harmless variable-named commands"). Status:
**reviewed** (correctness lens, 2026-12-09; § Review-response log)._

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

After this change, **194 of today's 307 pass** and 113 are still refused. They are real writes or
forms outside the row: `git push` from the main checkout (24), `git branch -D ${w#*:}` and other
names the guard cannot read (10), and `git init` / `add` / `merge` / `apply` in a directory from a
variable this change does not trust: one the command never sets (`$CLAUDE_JOB_DIR`), one assigned
after another command, or one whose name appears again in the text (about 55). The variable rule
gives up about 20 commands the first design allowed, for a rule that never follows control flow
(§ Review-response log, diff round 1).

Each false positive costs a retry, and teaches the escape hatch (`MAT_PLAN_ALLOW_MAIN_CHECKOUT=1`),
which is the opposite of what the guard is for.

## Acceptance

Each is a `hooks.test.sh` case (allow or deny), run by `pnpm guards:test` locally and in CI's
`quality` job.

1. **Assignments after a keyword.** `for i in 1 2; do s=$(gh pr checks 1); [ -n "$s" ] && break; done`
   and `until s=$(gh …); do sleep 5; done` are allowed in the main checkout. `if x; then GIT_DIR=… git
checkout -b y; fi` is refused: today it is ALLOWED (a false negative: `GIT_DIR=…` was read as the
   command name), so this change also closes a hole. The sibling walk in `shell-commands.mjs` has the
   same bug, a false negative in the kill and hook-skip guards (`if true; then HUSKY=0 git commit -m
x; fi`, `while true; do X=1 pkill node; done`, both allowed today): fixed the same way, a case each.
2. **Variables set up front are expanded.** Allowed in the main checkout:
   `B="python3 -I /x/board.py"; $B pr 1 next`; `export W=<linked worktree>; git -C $W checkout -b y`;
   `S=<path outside the repo>; mkdir -p $S && cd $S && git init -q && git add -A`. Still refused:
   `G=git; $G checkout -b y`; `R=<main checkout>; git -C $R checkout -b y`; `"$UNSET" checkout -b y`.
   **A value is known only from the opening run, and only if the name appears nowhere else as a bare
   word.** Refused: `RUN=; $RUN git checkout -b y` (empty: the word drops and git runs); `G=git;
G=echo; …` (twice); `G=echo; for G in git; do …`, `read G`, an `eval` or `sh -c` string that
   reassigns it, a loop that reassigns it after use; anything assigned after the first command
   (`[ "$DRY" = 1 ] && RUN=echo; $RUN git …`, also with the `&&` at the end of a line, inside `if`,
   `{ … }`, a function, a subshell, beside `|` or `&`, behind a `case` pattern). A new process
   (`bash -c '…$W…'`, a heredoc fed to `bash`, `watch`) sees no variables: unexported, they are empty
   there.
3. **A `mktemp -d` directory is outside the checkout.** `T=$(mktemp -d); cd $T && git init -q && git
commit …` and `git -C $T/r init` are allowed. Still refused: `T=$(mktemp -d ./x.XXXX)` used from
   the main checkout (the template puts it inside the checkout: `cd $T && git checkout -b y`), and
   `T=$(mktemp -d); cd $T/../../<main checkout>` resolves exactly (the sentinel sits in `$TMPDIR`, so
   `..` lands where the real directory's `..` would). A string that sets `TMPDIR` itself (`export
TMPDIR=$PWD`, `TMPDIR=.`) makes `mktemp` unknown.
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
8. **Every new rule has a case that fails without it:** each rule is mutated in a scratch copy and
   the self-test must go red (Test plan).

## How it works

All in `.claude/hooks/guard-main-checkout.mjs`; the guard stays one file.

- **Keyword, then assignments.** The segment walk reads leading assignments, then strips keywords
  (`do`, `then`, …). It now reads assignments again after each keyword and after `time` (a reserved
  word: `time X=1 git …` sets X for git), so `do s=$(…)` is an assignment, not a command named
  `s=$`. The same in `shell-commands.mjs`.
- **Shell variables, the opening run.** Before the walk, `openingVars()` reads the string's opening
  run: segments made only of assignments (`export` allowed), separated by `;`, `&&` or newlines,
  stopping at the first other command or at `|`, `&` or `(`. Those always run first, in this shell.
  A name set there gets its value when (a) it is set once there, (b) it appears nowhere else in the
  raw text as a whole identifier except as `$NAME` or `${NAME}` (`bareMentions` counts every
  occurrence and subtracts those two), which covers a second assignment, `read`, `for`, `unset`,
  `export`, `${NAME:=…}`, a nameref, a loop and a string handed to `eval` or `sh -c`, and (c) the value
  is a non-empty literal after expanding earlier ones (`R=$T/repo`) or `$(mktemp -d …)`. Every other
  variable is unknown. No control flow is followed, so there is no depth or branch to get wrong.
  A string read by a new process (`sh -c`, a heredoc fed to a shell, `watch`, `script -c`,
  `env -S`) is walked from its raw words with no variables.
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
  invented. Any other option, a template with a variable, or a string that mentions `TMPDIR` as a
  bare word anywhere: unknown. A path at or below the invented leaf is judged by the leaf's parent (a fresh,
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
- **The header** lists the new entries, the variable rule, and two new known gaps.

## Files

| File                                          | Change                                                                                                      |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `.claude/hooks/guard-main-checkout.mjs`       | the above (~+130 lines)                                                                                     |
| `.claude/hooks/hooks.test.sh`                 | an allow and a deny case per form (acceptance 1–6); three `--force` cases flipped, twice-forced cases added |
| `.claude/hooks/shell-commands.mjs`            | assignments re-read after a keyword (acceptance 1), for the kill and hook-skip guards                       |
| `.claude/skills/review-pr/SKILL.md`           | none: its `git worktree remove --force` (step 6) now passes the guard as written                            |
| `docs/plan.md`                                | `DX-4` marked done by this PR                                                                               |
| `docs/tech-debt.md`                           | none expected; checked for an entry on the guard's false positives                                          |
| `docs/changelog/<date>-<branch>.md`           | the fragment                                                                                                |
| `docs/plans/td-narrow-main-checkout-guard.md` | this plan                                                                                                   |

## Test plan

- `bash .claude/hooks/hooks.test.sh` (inside `pnpm guards:test`): every new case, every old case.
- **Mutation check:** each new rule is broken in a scratch copy of `.claude/hooks/` and the self-test
  must go red; the list of mutations and the case each one fails goes in the PR description.
- **Replay, as evidence (not acceptance):** the 412 recorded commands, re-checked once by hand from a
  script outside the repo (the transcripts are personal data and never enter the tree); the counts
  in § Goal come from it.

## Risks / rollback

- **A variable read wrongly makes a write look safe.** The ordinary dry-run toggle shows how: `[ "$DRY"
= 1 ] && RUN=echo; $RUN git checkout -b y` runs git when `DRY` is unset. Three review rounds found
  three more control-flow shapes that a tracker of conditions missed (a nested body, a `case`
  pattern, a line break after `&&`), so the rule follows no control flow at all: a value comes only
  from the opening run, which always runs first, and only for a name the rest of the text never
  mentions except as `$NAME` or `${NAME}`. What can still set it unseen is a sourced file (already
  a known gap: a script run by name) or a name built at run time (`printf -v "$x"`), which a
  well-meaning command does not do.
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
- `git push` from the main checkout, and merging the duplicate shell walk in `shell-commands.mjs`
  into this one (tech-debt.md → "Two shell-wrapper walks"); only its keyword bug is fixed here.
- Resolving environment variables the string does not set (`$CLAUDE_JOB_DIR`, `$HOME`).

## Open questions

None.

## Review-response log

**Correctness lens (Opus), round 1 on the plan and its working-tree draft, 2026-12-09: BLOCKING 2 ·
SHOULD 2 · NIT 3.** Each finding re-run against the draft before a verdict.

| #   | Finding                                                                                                                                                       | Verdict                 | Change                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B1  | An empty value (`RUN=; $RUN git checkout -b y`) expanded to an empty command word, so the walk saw no git; the shell drops the word and runs git.             | holds (BLOCKING), fixed | An empty value is unknown. Deny cases: `RUN=`, and `RUN=""` with `sudo`.                                                                                           |
| B2  | Text order is not control flow: `[ "$DRY" = 1 ] && RUN=echo; $RUN git …`, `if …; then RUN=echo; fi`, a function body and a pipe side were read as always set. | holds (BLOCKING), fixed | Known only when assigned once in the whole string, unconditionally (How it works). Nine deny cases, the loop that reassigns after use among them. Risks rewritten. |
| S1  | `mktemp` read `$TMPDIR` from the hook's environment; `export TMPDIR=$PWD; T=$(mktemp -d); cd $T && git checkout -b y` passed.                                 | holds (SHOULD), fixed   | A string that assigns `TMPDIR` anywhere makes `mktemp` unknown. Two deny cases.                                                                                    |
| S2  | The same keyword bug in `shell-commands.mjs` is a false NEGATIVE in the kill and hook-skip guards (`then HUSKY=0 git commit`, `do X=1 pkill node`).           | holds (SHOULD), fixed   | Fixed in this PR (a few lines); a case in each guard. Acceptance 1 and Out of scope corrected.                                                                     |
| N1  | `assignedValue` read `token.subs.length`; `find -exec` builds tokens without `subs`, and the throw failed the whole command open.                             | holds (NIT), fixed      | `subs?.length`; a deny case through `find -exec`.                                                                                                                  |
| N2  | Acceptance 1 called a newly closed false negative "still refused"; acceptance 8 (a replay of private data) is not falsifiable by a reviewer.                  | holds (NIT), fixed      | Acceptance 1 says it closes a hole; the replay moved to Test plan as evidence; acceptance 8 is now the mutation check.                                             |
| N3  | KNOWN GAPS lacked a directory created before use (now reachable through a variable); "the shell would split it" is bash-only (zsh does not split).            | holds (NIT), fixed      | Both in the header's KNOWN GAPS; splitting can only refuse more under zsh, never less.                                                                             |

**Re-check of the fixes (same lens), 2026-12-09: BLOCKING 1 · SHOULD 0 · NIT 1.** B1, S1, S2 and
N1 closed. B2 held in part: the depth rose only when an opener was a segment's first word, so a
nested `if` or loop after `do` / `then` / `else` (`for f in x; do if …; fi; RUN=echo; done; $RUN git
checkout -b y`) dropped it to 0 inside the outer body. **Holds (BLOCKING), fixed:** every opener and
closer among a segment's leading keywords counts. The NIT, held and fixed: an `eval` behind `&&` and
a `coproc { … }` body kept their values; a conditional `eval` now walks one level deeper, and
`coproc {` raises the depth through the same scan. Seven cases added (four nested bodies, `eval`,
`coproc`, and an allow case for a top-level assignment after a finished `if`). The header now says
the escape hatch also counts after a keyword.

**Re-check 2 (same lens), 2026-12-09: BLOCKING 0 · SHOULD 1 · NIT 0.** The nested-body residual
closed. New, **holds (SHOULD), fixed:** a later `case` pattern named after a closer (`case $s in
a) :;; done) :;; *) RUN=echo;; esac`) lowered the depth inside the `case`. A word just before `)` is
now never a closer (a real one there is undone by the `)` anyway). Two deny cases.

**Diff review, round 1 (a fresh correctness lens on the PR at eabc210e), 2026-12-09: P0 1 · P1 2 ·
P2 2, plus one finding outside the diff.** Each was run for real in a scratch checkout by the lens and
re-run by the author before a verdict.

| #    | Finding                                                                                                                                                                                                                                  | Verdict           | Change                                                                                                                                                                                              |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0-1 | `&&` (or `\|\|`) at the end of a line: the empty segment before the newline overwrote the operator, so the next line's assignment read as unconditional. The dry-run toggle with a line break switched a real scratch checkout's branch. | holds (P0), fixed | The design changed (above): a value comes only from the opening run, which ends at the first command, so no operator bookkeeping is left. Deny cases for `&&` and `\|\|` + a comment at a line end. |
| P1-1 | Variables were expanded inside a new process (`bash -c '…$W…'`, a heredoc fed to `bash`, `watch`), where an unexported one is empty, so `git -C ""` ran in the main checkout.                                                            | holds (P1), fixed | A new process is walked from its raw words with no variables. Four deny cases.                                                                                                                      |
| P1-2 | A `case` pattern `done\|…` after `;;` read as a closer, so a polling loop's depth reached 0.                                                                                                                                             | holds (P1), fixed | Gone with the depth tracking. Two deny cases.                                                                                                                                                       |
| P2-1 | Two allow cases named no git, so the hook's pre-filter skipped them and they could not fail.                                                                                                                                             | holds (P2), fixed | `; git status` added; the subshell one is now a deny case under the new rule.                                                                                                                       |
| P2-2 | Assignments inside an `eval` or `sh -c` string were not counted.                                                                                                                                                                         | holds (P2), fixed | `bareMentions` reads the raw text, strings included. Two deny cases.                                                                                                                                |
| out  | `time X=… cmd`: `time` is a reserved word, and all three guards read `X=…` as the command (`time HUSKY=0 git commit`, `time X=1 pkill node`, `time GIT_DIR=… git checkout`).                                                             | holds, fixed here | Assignments are read after `time` in both walks; a case in each guard.                                                                                                                              |

The rewrite costs about 20 of the replayed commands the first design allowed (§ Goal).

The author's own mutation pass found two cases that could not fail (a second assignment and a loop
variable, tested with values that were refused either way); both were rewritten so the rule they
name is the only thing between them and an allow.

The rewrite was mutated again (13 mutations, each rule broken in a scratch copy, every one red).
That pass found a redundant check (a name set twice in the opening run already has two mentions;
removed) and a rule with no allow case (a braced `${W}` is a reference, not a mention; case added).
The author's own read of the rewrite added two rules a lens had not raised: an assignment with a
substitution returns the substitution's status, so `X=$(false) && RUN=echo` ends the opening run
after `X`; and `RUN[0]=…` reassigns a scalar, so a name followed by `[` is a mention. A case each.

**Re-check of diff round 1 (same lens, fix diff only), 2026-12-09: P0 0 · P1 1 · P2 1.** Every
round-1 finding closed, each command re-run. New P1, held and fixed: the mention count accepted a
name only between listed delimiters, so `read G<<<git`, `eval G\=git`, a backslash-newline inside
`G=git`, zsh's `${G::=git}` and a nameref (`declare -n N=G`) reassigned a known name unseen (each
switched a real scratch checkout's branch). `bareMentions` now counts every whole-identifier
occurrence and subtracts only `$NAME` and `${NAME}`; a deny case for each form, and the old count
put back in a scratch copy fails exactly those four. New P2, held and fixed: the `sh -c`
reassignment case was refused because a new process sees no variables, not by the count; it is
replaced by a function-body reassignment that only the count catches. The stricter count costs two
replayed commands (194 of 307).
