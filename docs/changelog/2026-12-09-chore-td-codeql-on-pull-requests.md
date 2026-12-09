# CodeQL scans every pull request into main, as an advisory check

CI and docs only; the app does not change.

- **2026-12-09** — **CodeQL now runs on every pull request into `main`** as well as on `main`, weekly
  and on demand, so a new static-analysis finding shows on the PR as a results check with
  annotations, while it is cheap to fix ([plan](../plans/td-codeql-on-pull-requests.md)). It is
  advisory: not a required check, and not a safety gate. Dependabot's PRs are skipped, so a bumped
  action never runs with the upload token before a human reads it. A run on `main` is no longer
  cancelled by the next merge. The job drops `actions: read`, which a public repo does not need, and
  keeps the token out of the checkout's git config.
- **Review rule:** the `review-pr` skill grades a red CodeQL result by the alert it reports, at that
  alert's severity, instead of as an automatic P0; a skipped, missing or fork-refused run is unknown,
  not green. AGENTS.md, the README, `ship-pr` and the tech-debt note say what is now true.
