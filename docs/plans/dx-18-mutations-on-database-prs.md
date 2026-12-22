# DX-18: the mutation proof runs on database pull requests and on main, in 8 shards on a pull request

> **Status: reviewed and re-checked (2026-12-22), then built in the same PR.** A CI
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
   `resolve-pr-base.sh`, `mutation-shards.sh`, `heavy-slot.mjs` and `pid-lock.mjs` in
   `.github/scripts/`;
5. the root `package.json` (its `packageManager` picks the pnpm every shard runs) and
   `packages/shared/package.json` (its `exports` decide which file each shared import loads).

Item 2 is read from `--list-paths` at run time, never written down as a list.

**The rule is today's trigger test minus an explicit main-only list** (D2), so a new entry in
`MUTATION_TRIGGERS` runs on pull requests by default. The exception is `.github/`: there, "every other
non-inert file" is main-only, so a new gate file is deferred unless it is listed. A self-test closes
that gap. It derives the **transitive** closure of the `.github/scripts/` files the proof runs: from
the `run:` lines (comments stripped) of `mutations-marker`, `mutations-plan`, `mutations` and
`mutations-total`, and of `e2e`'s base, scopes and race steps; through references in shell scripts and
relative imports in `.mjs` files (comments stripped there too), with `mutations.mjs` as a seed because
the workflow reaches it through a pnpm script. It asserts set **equality** with item 4,
and each entry has a case showing that a pull request changing only that file runs the proof.

**D2. What would now be caught only on main.** An import walk from `verify.ts`, the concurrency runner
and `mutations.mjs` reaches 97 of the 103 non-test files in `packages/shared/src`, the two lock
scripts of item 4, and nothing else outside `packages/db`. So the main-only list is:

- `packages/shared/**` except the patch targets and its `package.json`: the zod shapes, constants and
  catalog the writers import;
- every other `package.json` outside `packages/db`, and `tsconfig*.json` files outside it;
- every other non-inert `.github/` file.

Such a pull request still runs `db:verify` in `quality`, so a change that breaks a database rule is
red before the merge **wherever the assertion can still fail**. What moves to main is the check of
exactly that: a proof that stopped being able to fail, or a patch that turns red on a different
assertion. That includes the proofs of household scope, ownership, admission and erasure (by file
name, 163 of the 762 patches). A full proof on main takes about 90 minutes, longer if it queues, and
`migrate.yml` and the deploy do not wait for it.

**D3. Main keeps today's trigger list.** `mutationTriggered()` serves both paths now. The pull
request's `run_mutations` takes the narrower test; `mutationSelection()` keeps the broad one, so the
push that merges a deferred pull request runs every patch, coalesced pushes included, unless the marker
is forged (SECURITY.md).
`run_upgrade` also keeps the broad list. No flag is added. The catalog-exemption cases and test C7 move
to the `push` path, where the broad rule still decides; new cases cover the narrow one.

**D4. `mutations-total` shows "skipped" on a deferred pull request** _(settled 2026-12-22, replacing a
draft in which it ran and passed)_. A skipped job still posts its check, and GitHub counts it as
satisfied. A green tick there keeps its one meaning: every patch ran. The job's `if:` in `ci.yml` does
not change. A self-test shows that a failed or missing `mutations-plan`, or a missing flag, never ends
as skipped. For that, the plan's `run_mutations` output stays empty until its last step, the shard
count, has succeeded: GitHub publishes a failed job's outputs, so a plan that failed after its scopes
said `false` would otherwise skip the total. On a pull request whose proof is skipped but would run on
main, `changed-scopes.mjs` writes the notice to the run summary, only in `mutations-plan` (the one job
that passes `MUTATION_BASE_SHA`); a summary that cannot be written changes no flag.

**D5. Shards.** "Shard count" takes its maximum from the event: 8 on `pull_request`, 4 otherwise. A
narrowed run keeps one shard per 40 patches under that maximum. `--verify-reports` reads the count
from the reports, so nothing else names it. The arithmetic moves to a small script (an item 4 file)
with table cases: a pull request gives 8; main with every patch gives 4; 1, 40, 41 and 200 selected
patches give 1, 1, 2 and 4.

**D6. A red proof on main** _(settled 2026-12-22)_. It is fixed before any other pull request that
touches the database layer merges, and the author of the merged pull request that caused it acts
first. AGENTS.md says so. `mutations-red-on-main` still opens one issue or comments on the open one.
The rule is about the fix, not the issue: the fix can merge while the issue waits for the next full
run. A fix whose own proof is left to main names the patches and shows them passing with
`db:mutations --only <n>`.

New: a run on `main` that ran **every** patch and passed, nightly or push, closes the open issue with a
comment linking the run. A narrowed green push never closes it, because it did not run everything.

- **Condition:** event `push` or `schedule`, `needs.mutations-total.result == 'success'` and
  `needs.mutations-total.outputs.full == 'yes'`. `full` is only a step output today, so the job gains
  an `outputs:` entry. Red wins over close.
- **Not on an old commit:** the red comment names its commit ("failed on `<sha>`"). The close happens
  only if **every** such commit, in the Actions bot's own body or comments (all pages), is this run's
  commit or an ancestor of it (GitHub's compare endpoint, `ahead` or `identical`; an error leaves it
  open). Only text that starts with the workflow's own opening words is read. A re-run of an old run, or a nightly overtaken by a red
  push, leaves the issue open. No readable commit also leaves it open.
- **One lookup:** the job calls `.github/scripts/open-or-comment-issue.sh`, which already matches the
  title and the bot as author, and which gains a close mode with cases in its self-test. The author's
  login differs by call (`app/github-actions` from `gh issue list`, `github-actions[bot]` from REST).
  The job takes `signin-drift.yml`'s pinned sparse checkout (without its `ref:`: this job runs only on
  `main`), with `persist-credentials: false`, and
  `contents: read` beside `issues: write`. It is renamed `mutations-main-issue`.

Issue #744, open since 2026-11-20 while the last five nightly runs are green, is left for the new
step to close, which shows that it works.

## Files

- `ci.yml` (mutation jobs only); `changed-scopes.mjs` (header included) and its self-test; the new
  shard-count script; `open-or-comment-issue.sh` and its self-test.
- `.github/SECURITY.md`, "a forged full-proof marker": its bound says that a change to
  `packages/shared` or `.github` was proved on its own pull request. For a deferred one, main's run is
  the only proof, and a forged marker plus coalesced pushes can skip it. The maintainer accepts that
  wording with this PR.
- `packages/db/scripts/mutations/README.md`; AGENTS.md (the mutation-proof passages only);
  `docs/architecture.md` (the CI diagram and the "push to main" node); `.claude/skills/ship-pr/SKILL.md`
  ("the mutation shards included"); `docs/tech-debt.md`'s mermaid-check line; the DX-18 row in
  `docs/plan.md`; a changelog fragment.

`.github/verifier-paths` and `quality`'s steps belong to #1149; whichever merges second takes main in.

## Unverified

- Eight shards may queue when several database pull requests are open; the 2026-11-19 cut to four was
  for queueing on main. The runner limit was not checked.
- This PR's own run is decided by the base's `changed-scopes.mjs` but uses the PR's `ci.yml`, so it
  should show 8 shards and not the deferral. The deferral is first seen on the next pull request.

- `changed-scopes.test.sh` took 1m56s on a loaded machine before this change. The catalog cases now also
  list the patches, so its time is measured again.

## Review-response log

**Round 1, 2026-12-22, on 91b949564.** `correctness-reviewer` P0 0 · P1 2 · P2 6;
`security-reviewer` P0 0 · P1 3 · P2 5. Every P1 holds.

| Finding                                                                                       | Verdict                                                                   | Where                                |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------ |
| C-P1-1 "an unplaced path runs it" is false for `.github/`; the self-test looks one level deep | holds                                                                     | D1                                   |
| C-P1-2 the new pass, shard and close branches have no test                                    | holds                                                                     | the pass branch is gone (D4); D5, D6 |
| S-P1-1 a deferred pull request would show green with no proof run                             | holds                                                                     | D4                                   |
| S-P1-2 SECURITY.md's marker residual becomes false                                            | holds                                                                     | Files                                |
| S-P1-3 D2 understates which proofs are deferred, and that migrations do not wait              | holds                                                                     | D2                                   |
| C-P2-1, S-P2-3 `full` is not a job output; the close condition is unstated                    | applied                                                                   | D6                                   |
| C-P2-2, S-P2-2 a green run on an old commit could close a newer red issue                     | applied                                                                   | D6                                   |
| C-P2-3, S-P2-1 the bot lookup exists already, and its login has two forms                     | applied                                                                   | D6                                   |
| C-P2-4 the job's `if:` and the sixth flag                                                     | moot: no flag, `if:` unchanged                                            | D4                                   |
| C-P2-5, S-P2-4 the root manifest picks the shards' pnpm                                       | applied                                                                   | D1 item 5                            |
| C-P2-6 a fix for a red main can itself be deferred                                            | applied                                                                   | D6                                   |
| S-P2-5 say that `.github/` defers by default                                                  | applied                                                                   | D1                                   |
| S, also found: hold deferred pull requests too while main is red                              | not adopted: the ruling names pull requests that touch the database layer | D6                                   |

**Re-check of the fixes, 2026-12-22, on 3747e0e33.** `correctness-reviewer` P0 0 · P1 1 · P2 2;
`security-reviewer` P0 0 · P1 0 · P2 4. All five first-round P1s are closed.

| Finding                                                                                   | Verdict                     | Where     |
| ----------------------------------------------------------------------------------------- | --------------------------- | --------- |
| C2-P1-1, S2-P2-4 a plan that fails after its scopes said `false` still skips the total    | holds                       | D4        |
| C2-P2-1, S2-P2-4 nothing tells the summary that main would run the proof                  | applied, without a new flag | D4        |
| C2-P2-2 the derived list must strip comments inside the scripts, and seed `mutations.mjs` | applied                     | D1        |
| S2-P2-1 "any marker included" contradicts the accepted residual                           | applied                     | D3, Files |
| S2-P2-2 comment order is not commit order                                                 | applied: every red commit   | D6        |
| S2-P2-3 the commit parse and the paging were unspecified                                  | applied                     | D6        |

**The build's diff, 2026-12-22, on bdc117025.** `correctness-reviewer` P0 0 · P1 0 · P2 3;
`security-reviewer` P0 0 · P1 0 · P2 3. Both lenses closed C2-P1-1, and both confirmed that the
`gitleaks` job, dropped by accident in the build commit, is back and identical to `main`'s.

| Finding                                                                        | Verdict | Where                                    |
| ------------------------------------------------------------------------------ | ------- | ---------------------------------------- |
| D-C-P2-1 no test held `run_upgrade` for catalog data on a pull request         | applied | the self-test                            |
| D-C-P2-2 nothing ties the red issue's wording to the text the close step reads | filed   | tech debt                                |
| D-C-P2-3 three passages were untrue for catalog data or a pull request         | applied | changed-scopes.mjs, the mutations README |
| D-S-P2-1 the reworded residual overstated the proof before a merge             | applied | SECURITY.md                              |
| D-S-P2-2 a nightly's close can race a push's red report                        | filed   | tech debt                                |
| D-S-P2-3 the derived list does not see a local composite action                | filed   | tech debt                                |
