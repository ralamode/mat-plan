---
name: keep-mergeable
description: Keep every mat-plan PR with a `shipit` comment mergeable until it lands: merge main into any that went CONFLICTING or behind, auto-resolve only append-style conflicts, move a pre-DX-2 changelog entry into a fragment, and stop and ask on a real one. Use right after a merge lands, when a shipit'd PR shows conflicts, or when the user says "shipit", "fix the merge conflicts", "keep the PRs mergeable", "update the branches".
---

# Keep shipit'd PRs mergeable

**Posting `shipit` is a promise, not a snapshot.** It says "ready to merge", and it stays true only if
the PR keeps up with `main`. Merges land in batches, and each one re-conflicts the other approved PRs,
usually at a shared insertion point: before DX-2, the top of the `docs/status.md` changelog; since, the
append-only tables and lists that remain. Whoever posted `shipit`
keeps the PR mergeable until it merges, without being asked. The rule for posting `shipit` at all is
in [review-pr](../review-pr/SKILL.md) → "Shipit".

## When to run it

- **Right after any merge to `main`** you make or see. [ship-pr](../ship-pr/SKILL.md) step 8 ends
  by running this sweep.
- When a PR you approved is **CONFLICTING** or **behind `main`**.
- On a timer while a batch of approved PRs is open: `/loop 20m` with this skill.

## 1. Find the PRs

A `shipit` counts only when **the maintainer** posted it (this is a public repo, and the sweep runs
`pnpm install` on the branch it finds) and no later `## shipit withdrawn` cancels it:

```bash
git fetch origin
OWNER=$(gh repo view --json owner --jq .owner.login)
for n in $(gh pr list --state open --json number --jq '.[].number'); do
  last=$(gh pr view "$n" --json comments --jq \
    "[.comments[] | select(.author.login == \"$OWNER\") | .body | split(\"\\n\")[0] | sub(\"^[[:space:]]+\"; \"\") | sub(\"[[:space:]]+$\"; \"\")
      | select(startswith(\"## shipit\"))] | last // \"\"")
  [ "$last" = "## shipit" ] || continue
  info=$(gh pr view "$n" --json headRefName,mergeable,isCrossRepository,baseRefName \
    --jq '"\(.headRefName) \(.mergeable) \(.isCrossRepository) \(.baseRefName)"')
  read -r b m fork base <<<"$info"
  # A fork's branch isn't on origin (a same-named origin branch would be the WRONG one), and a
  # stacked PR's base isn't main: both are out of scope for this sweep.
  if [ "$fork" = true ] || [ "$base" != main ]; then echo "#$n skip (fork or base $base)"; continue; fi
  git rev-parse -q --verify "origin/$b" >/dev/null || { echo "#$n $b missing on origin"; continue; }
  behind=no; git merge-base --is-ancestor origin/main "origin/$b" || behind=yes
  echo "#$n $b mergeable=$m behind_main=$behind"
done
```

Act when **`mergeable` is `CONFLICTING`**, or when **`behind_main` is `yes`** and
[review-pr → "Merging a PR that is behind `main`"](../review-pr/SKILL.md#merging-a-pr-that-is-behind-main)
says it needs an update (a shared file, a migration, a high-stakes area, or a change to the bar). A PR
behind only by unrelated commits is left alone. Behind-ness is checked with
git, not GitHub: branch protection is off on this repo (verified 2026-09-30), so GitHub never reports
`BEHIND` and shows a behind PR as `clean`. `UNKNOWN` means GitHub is still computing: wait and re-read,
never guess.

## 2. Merge `main` in, from a detached worktree

The PR branch is usually checked out in its author's worktree. **Don't touch that worktree**, and
never check the branch out a second time:

```bash
b='<branch>'                        # set once, from the finder's output; always quote "$b" below
git worktree add --detach .claude/worktrees/km-<n> "origin/$b"
cd .claude/worktrees/km-<n>
git merge --no-edit origin/main     # a clean merge commits itself; a conflicted one stops here
```

**A merge, not a rebase**, so the push is a fast-forward. A rebase would need a force-push, and a
force-push leaves the author's local branch diverged. The squash merge discards the merge commit, so
`main` stays linear either way (AGENTS.md → "Git & branch workflow"). The author's next push from
their own worktree needs a `git pull --no-rebase` first ([ship-pr](../ship-pr/SKILL.md) step 1).

## 3. Resolve, or stop

Auto-resolve **only** these shapes:

| Conflict                                                                                                                                                                                                                                                                                          | Resolution                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A **pre-DX-2 branch** whose changelog entry is in a frozen history: `docs/status.md` → Changelog or `.claude/skills/README.md` → Changelog (a conflict there, or a clean merge that then fails `status:check` in step 4 with "adds to a changelog that DX-2 froze", **whatever the branch type**) | **Move only its changelog entry lines** into `docs/changelog/<date>-<headRefName with / → ->.md`, where `<date>` is **the entry's own date** ([format](../../../docs/changelog/README.md); fix links for the extra `../`), and keep its backlog-row and pointer edits in status.md. Afterwards `git diff origin/main HEAD -- docs/status.md` shows only rows or pointer |
| Two entries appended to an append-only list (a `docs/plan.md` section) where each side only **added** bullets **with different ids**                                                                                                                                                              | Keep both, **`main`'s first** (merge order). The same id on both sides (two PRs each adding `DX-3`) is real                                                                                                                                                                                                                                                             |
| A table where each side **only added** rows                                                                                                                                                                                                                                                       | Keep all rows; ignore column padding (prettier re-pads). A row **both** sides edited, or the same id added on both sides, is real                                                                                                                                                                                                                                       |

**Anything else is a real conflict: stop and ask**, and name the files and hunks. That includes
**`package.json`**: when two scripts land on one line, one side often adds an aggregate (`verify`,
`guards:test`) that should now also run the other side's addition. On 09-30, the correct #179/#177
resolution wired #177's self-test into #179's `guards:test`, which "keep both" would have silently
missed. Code, tests, a migration, a rule stated two ways, a row both sides edited: guessing there is
how work disappears.

Then finish the merge **before** checking anything, because until the merge commit exists `HEAD` is
still the old tip, and every diff-based check shows `main`'s work as this PR's:

```bash
grep -nE '^(<<<<<<<|=======$|>>>>>>>)' <resolved files>   # must print nothing
id_counts() { grep -oE '^(\s*- \*\*|\| *\**)[A-Z][A-Z0-9]*-[0-9]+[a-z]?' | sed -E 's/^[-| *]+//' | sort | uniq -c | sed -E 's/^ *//'; }
comm -13 <(git show origin/main:docs/plan.md | id_counts) <(id_counts < docs/plan.md) | awk '$1>1'  # ids whose count the MERGE raised above 1: must print nothing
pnpm exec prettier --write <resolved files>
git add <resolved files>
git rev-parse -q --verify MERGE_HEAD >/dev/null && git commit --no-edit
```

## 4. Prove it, then push fast-forward only

Which of these to run locally, and which to leave to CI, is one list: [AGENTS.md](../../../AGENTS.md)
→ "Local hooks vs CI merge-gates". A merge of `main` touching only fragments and docs needs no local
test run; the push re-runs CI.

```bash
pnpm install --frozen-lockfile                # AFTER the merge: main may have changed the lockfile
pnpm verify && pnpm guides:check
STATUS_BRANCH="$b" pnpm status:check          # detached worktree: the guard needs the branch name
node .github/scripts/hold-the-bar.mjs        # a stacked PR compares with its base branch
git diff origin/main HEAD --stat              # only this PR's files; nothing of main's reverted
git fetch origin "$b" && git merge-base --is-ancestor "origin/$b" HEAD \
  && git push origin "HEAD:$b"                # never --force
```

If the ancestor check fails, or the push is rejected ("fetch first"), someone pushed meanwhile:
remove the worktree and start again from step 2.

## 5. Close the loop

- Wait for CI on the new head: `gh pr checks <n> --watch` (after the runs register).
- Comment one line: `Merged main (#<m> landed); <what conflicted> resolved by keeping both. CI green.`
- Still green and MERGEABLE, so the `shipit` stands. If a check went red, the `shipit` no longer
  holds: comment `## shipit withdrawn` with the reason, then fix it or hand it back.
- **Stopped to ask?** First `git -C .claude/worktrees/km-<n> merge --abort`: a worktree with unresolved
  conflicts is dirty, so the plain remove below refuses, and `--force` is denied from the main checkout.
- `git worktree remove .claude/worktrees/km-<n>`, run from the main checkout. No `--force`: the
  worktree is clean after the push, and the main-checkout guard denies a forced remove.

## Done when

- [ ] Every PR with a standing `shipit` is MERGEABLE and contains `main`.
- [ ] Only append-style conflicts were resolved; any real conflict was left for a person, with a comment.
- [ ] Each push was fast-forward only, after the gates passed, and CI is green on the new head.
- [ ] Each touched PR has its one-line comment, and the temporary worktrees are removed.

## Red flags

- A force-push to a PR branch, or checking out a branch another worktree holds. (hypothesis)
- "Resolved" by taking one side of a real conflict. (#181)
- A `shipit` left standing on a PR that is CONFLICTING, behind `main`, or red. (#181)
- A merge that shows files from `main` in `git diff origin/main HEAD --stat`, meaning something of
  main's was reverted. (lessons: "--stat")
