# The bundle-size check compares each pull request with main, built in the same CI run

`PERF-1` (b). Nothing on the screen changes. The 8 KiB tolerance is unchanged.

- **Before:** each PR's client JavaScript was compared with `.github/bundle-baseline.json`, a file of
  numbers committed by hand. It lagged `main`, so unrelated PRs failed and re-pasted it; on
  2026-12-10 five pastes went stale while `main` moved under them.
- **Now:** CI's `quality` job builds the PR's base (the `main` it is merged onto) in a worktree under
  `$RUNNER_TEMP` and compares each route with that. A route that grows by more than 8 KiB fails; a
  shrink passes; a new route is a warning. The baseline file is gone.
- **Fails closed:** on a PR, a base that was not built, not at the PR's base commit, or the PR's own
  folder is "could not measure", never a pass. When `main` itself does not build, the
  `ci-skip-bundle-base` label (then a push) lets a PR through with its bundle "not compared".
- **Push to `main`:** the step reports every route's size and does not gate.
- **No longer caught**, and written in the check's header: growth that no single PR shows (many
  small PRs, or two PRs that land together) and the size of a new route.
- **Cost:** one more install and build per PR whose Build runs (about 50 s).

Plan: [perf-1-bundle-guard-vs-main.md](../plans/perf-1-bundle-guard-vs-main.md).
