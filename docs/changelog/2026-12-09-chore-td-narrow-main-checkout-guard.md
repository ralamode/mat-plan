# The main-checkout guard stops refusing polling loops, scratch repositories and read-only git

Hooks and docs only; the app does not change.

- **2026-12-09** — **The guard that keeps the shared main checkout on `main` refuses far fewer
  harmless commands** ([plan](../plans/td-narrow-main-checkout-guard.md)). Replayed against the 307
  commands from this project's sessions that it still refused, 219 now pass, and none of those
  writes to the main checkout. A loop that polls with `s=$(gh …)` is no longer read as a command
  named by a variable (`DX-4`). A variable the same command assigns once, unconditionally, to a
  literal is expanded where it is used, so a scratch path, a worktree path or a tool held in a
  variable is read as what it is; anything conditional, empty or assigned twice stays unknown and
  refused. `git init <directory outside the checkout>`, scratch directories from `mktemp -d`,
  `git archive` to stdout, `git merge-tree`, `git count-objects` and a single
  `git worktree remove --force` (the documented cleanup in `review-pr`) are allowed.
- **Two holes closed:** an assignment after `then` or `do` was read as the command name, so `if …;
then GIT_DIR=… git checkout -b x; fi` passed the main-checkout guard, and `then HUSKY=0 git commit`
  and `do X=1 pkill node` passed the hook-skip and kill guards. All three now read the command.
