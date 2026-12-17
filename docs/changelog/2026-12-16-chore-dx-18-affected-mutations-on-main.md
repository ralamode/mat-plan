# A merge to main runs only the mutation patches it can affect; every patch runs nightly

- Every push to `main` ran all 712 mutation patches in four shards of 42–70 minutes, about four
  runner-hours a run. Now a push diffs from the last commit whose proof ran every patch and passed:
  a change to a trigger (the pull request's own list: `packages/db`, `packages/shared`, the
  dependencies, configs, `.github`) runs every patch, a change to a patch's target elsewhere runs that
  patch, and anything else runs none. Of the last 150 merges, 97 would have run none.
- That base commit is a marker in the Actions cache, saved by `mutations-total` after a strict full
  pass on `main` and read by a new `mutations-marker` job with no permission, no checkout and no
  secret. A missing, malformed or non-ancestor marker, or one more than 36 hours older than `HEAD`,
  runs every patch. `.github/SECURITY.md` lists the residual.
- `ci.yml` gains a nightly schedule (08:17 UTC) in its own concurrency group: every patch runs on
  `main`'s tip, unless that commit has already passed them all, and a red run opens the existing
  "mutation gate red on main" issue. `quality` and `migrate-upgrade` skip on it.
- `mutations-total` now runs on every main run, so a red race patch still turns it red when no shard
  ran. `mutations.mjs` gains `--only` lists, `--list-targets` and `--verify-reports … --selected`.
- Pull requests are unchanged. Plan: [dx-18-affected-mutations-on-main.md](../plans/dx-18-affected-mutations-on-main.md).
