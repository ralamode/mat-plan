# The main-checkout guard stops refusing polling loops, scratch repositories and read-only git

Hooks and docs only; the app does not change.

- **2026-12-09** — **The guard that keeps the shared main checkout on `main` refuses far fewer
  harmless commands** ([plan](../plans/td-narrow-main-checkout-guard.md)). Replayed against the 307
  commands from this project's sessions that it still refused, 196 now pass, and none of those
  writes to the main checkout. A loop that polls with `s=$(gh …)` is no longer read as a command
  named by a variable (`DX-4`). A variable set in the command's opening run of plain assignments,
  and mentioned nowhere else but where it is used, is expanded there, so a scratch path, a worktree
  path or a tool held in a variable is read as what it is; any other variable stays unknown and
  refused, and a command handed to a new shell sees none. `git init <directory outside the
checkout>`, scratch directories from `mktemp -d`, `git archive` to stdout, `git merge-tree`,
  `git count-objects` and a single `git worktree remove --force` (the documented cleanup in
  `review-pr`) are allowed.
- **Holes closed:** an assignment after `then`, `do` or `time` was read as the command name, so
  `if …; then GIT_DIR=… git checkout -b x; fi` and `time GIT_DIR=… git checkout` passed the
  main-checkout guard, and `then HUSKY=0 git commit`, `time HUSKY=0 git commit` and
  `do X=1 pkill node` passed the hook-skip and kill guards. All three now read the command.
