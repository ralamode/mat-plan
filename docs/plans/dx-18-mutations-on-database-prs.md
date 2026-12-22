# DX-18: the mutation proof runs on database pull requests and on main, in 8 shards on a pull request

> **Status: DRAFT, not reviewed by its lenses. No implementation code exists yet.** One PR. A CI
> change on a verifier path: the maintainer approves the run and the head, and merges.

## Where this sits

- **Pillar:** Platform (CI). **Track:** DX-18, a follow-up to
  [dx-18-affected-mutations-on-main.md](./dx-18-affected-mutations-on-main.md), whose main-side
  selection does not change.
- _(maintainer, 2026-12-22)_: the proof runs in full on `main` and on pull requests that touch the
  database layer; other pull requests don't wait for it; 8 shards on a pull request, 4 on `main`.
  This changes the 2026-11-19 decision of 4 shards everywhere.

## Measured

A full proof took 89 minutes of patch time on 2026-11-19 (460 patches, mean 11.6s) and 309 on
2026-12-22 (755 patches, mean 24.5s), from the timestamps in the shard logs. The `--report` files hold
no times. Of the 220 minutes added:

- **182 are the 306 patches added since**, at a mean of 35.6s, three times the November mean.
- **40 are the 449 patches in both runs**, whose mean went from 11.7s to 16.9s.

The likely cause, inferred from the order of the calls at the end of `verify.ts` and not probed: the
script stops at the first failure, so a patch pays for every proof before the one it breaks, and the
newest proofs run last. By the file that holds the expected assertion: `verify/setup.ts` 58s,
`verify/admit.ts` 57s, `verify/erasure.ts` 45s, `verify/program.ts` 10s, `verify.ts` 7s (182 patches
could not be placed by the text match). That patch kind owes a tech-debt row.

With today's round-robin and those times, the slowest shard is 81 minutes of patch time at 4 shards
and 41 at 8.

242 pull requests merged from 2026-12-03 to 2026-12-22. Today's triggers ran the proof on 102:

| What changed (today's patch targets)                | PRs | Under this plan         |
| --------------------------------------------------- | --- | ----------------------- |
| `packages/db/**`                                    | 49  | runs                    |
| Lockfile, `pnpm-workspace.yaml` or `.npmrc`         | 8   | runs                    |
| The proof's own CI files (7 of the 10 are `ci.yml`) | 10  | runs                    |
| A patch target outside `packages/db`                | 3   | runs                    |
| Nothing above                                       | 32  | **proved on main only** |

## Decisions (proposed)

**D1. The database layer, exactly.** A pull request runs the proof when a changed file is:

1. anything under `packages/db/`;
2. a file some patch edits (`mutations.mjs --list-paths`). Outside `packages/db` today:
   `apps/web/lib/dal/entries.ts`, and `id.ts`, `programming.ts`, `seed-ids.ts` and
   `program/program-shapes.ts` in `packages/shared/src/`;
3. `pnpm-lock.yaml`, `pnpm-workspace.yaml` or `.npmrc`: they choose the Drizzle and PGlite versions,
   and which package a change reaches cannot be placed from the path;
4. what runs the proof: `.github/workflows/ci.yml`, and `changed-scopes.mjs`, `scopes-step.sh`,
   `resolve-pr-base.sh`, `heavy-slot.mjs` and `pid-lock.mjs` in `.github/scripts/`.

**An unplaced path runs it:** the pull-request rule is today's trigger test minus an explicit
main-only list, never a new allowlist of triggers. A self-test derives item 4 from `ci.yml`'s
mutation jobs and `mutations.mjs`'s imports, so a new gate file cannot be missed silently.

**D2. What would now be caught only on main.** An import walk from `verify.ts`, the concurrency runner
and `mutations.mjs` reaches 97 of the 103 non-test files in `packages/shared/src`, the two lock
scripts of item 4, and nothing else outside `packages/db`. So the main-only list is:

- `packages/shared/**` except the four patch targets: the zod shapes, constants and catalog the
  writers import;
- `package.json` files outside `packages/db`, and `tsconfig*.json` files outside it;
- every other non-inert `.github/` file.

Such a pull request still runs `db:verify` in `quality`, so a change that breaks a database rule is
still red before the merge. What moves to main is narrower: a proof that stopped being able to fail,
a patch that turns red on a different assertion, or a patch that stopped applying.

**D3. Main keeps today's trigger list, and a new flag carries it.** `mutationTriggered()` serves both
paths now. The pull request's `run_mutations` takes the narrower test; `mutationSelection()` keeps the
broad one, so the push that merges a deferred pull request runs every patch. `run_upgrade` also keeps
the broad list. `scopesFor` prints a sixth flag, `run_mutations_total`: today's answer to "does this
change reach the proof at all". Test C7 ("the two paths agree") and the catalog-exemption cases read
that flag from now on, so they keep guarding the broad rule; new cases cover the narrow one.

**D4. `mutations-total` keeps reporting wherever it reports today.** A skipped job is not a report, so
the job's `if:` reads `run_mutations_total != 'false'` (the polarity rule: a missing output runs the
job). A pull request is **deferred** when, and only when, the event is `pull_request`, the plan
succeeded, `run_mutations` is the literal `false` and the shards were skipped. There the job passes
with a notice that no patch ran and main will run them, and its race-report and `--verify-reports`
steps are skipped, because `e2e` skips the race mutations on the same flag and uploads no report.
Every other combination behaves as today.

**D5. Shards.** "Shard count" takes its maximum from the event: 8 on `pull_request`, 4 otherwise. A
narrowed run keeps one shard per 40 patches under that maximum. `--verify-reports` reads the count
from the reports, so nothing else names it.

**D6. A red proof on main** _(settled 2026-12-22)_. It is fixed before any other pull request that
touches the database layer merges, and the author of the merged pull request that caused it acts
first. AGENTS.md says so. `mutations-red-on-main` still opens one issue or comments on the open one.
New: a run on `main` that ran **every** patch and passed, nightly or push, closes the open issue with a
comment linking the run. A narrowed green push never closes it, because it did not run everything.
The signal is `mutations-total`'s existing `full` output, set only where the strict check passed on
`main`. It is the same job, renamed `mutations-main-issue`, so the title, the lookup and the
`issues: write` permission stay in one place; the lookup also requires the issue's author to be the
Actions bot, so an issue a stranger opens under that title is neither commented on nor closed.
Issue #744, open since 2026-11-20 while the last five nightly runs are green, is left for the new
step to close, which shows that it works.

## Files

`ci.yml` (mutation jobs only), `changed-scopes.mjs` and its self-test, `scopes-step.sh` (the new flag
in its run-everything fallback), `packages/db/scripts/mutations/README.md`, AGENTS.md (the mutation-proof
passages only), `docs/architecture.md` (the CI diagram), the DX-18 row in `docs/plan.md`, a
changelog fragment.

`.github/verifier-paths` and `quality`'s steps belong to #1149; whichever merges second takes main in.

## Unverified

- Eight shards may queue when several database pull requests are open; the 2026-11-19 cut to four was
  for queueing on main. The runner limit was not checked.
- This PR's own run is decided by the base's `changed-scopes.mjs` but uses the PR's `ci.yml`, so it
  should show 8 shards and not the deferral. The deferral is first seen on the next pull request.

- The nightly has its own concurrency group. A full green nightly on an older commit can finish after a
  newer push went red, and would close the issue that push commented on. The next red run opens a new
  one. Accepted: it needs a merge during the nightly's 80 minutes.

## Review-response log

Not reviewed yet. Owed: `correctness-reviewer`, and `security-reviewer` because `mutations-total`'s
steps around third-party actions change.
