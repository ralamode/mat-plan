# DX — dependency bumps stop waiting for the maintainer; the commands CI runs are pinned

_Amends [dx-verifier-integrity.md](./dx-verifier-integrity.md) (b) and its Decided 1. Decided by the
maintainer, 2026-12-22. Status: built in the same pull request. Written against the list as #1140 (the Server Action
boundary matrix) left it on `main` at 7ab7ceed0._

## Goal

A pull request that touches a path in `.github/verifier-paths` waits for the maintainer. The list
holds every `package.json` and `pnpm-workspace.yaml`, so a routine dependency bump waits too. Between
2026-12-01 and 2026-12-22, 55 of the 257 commits on `main` touched the list; 16 of those touched only
manifests, and 15 of the 16 changed no script.

This PR takes the manifests and some configs off the list, and adds one small guard, itself on the
list, for the parts of a manifest that can switch a check off.

Roadmap alignment (2026-12-22): advances no `docs/plan.md` row; ops work (`tech-debt` label).

## The list

**Kept.** What an unapproved change to each could switch off:

| Path                                                                                                  | What it could switch off                                                           |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `.github/workflows/**`                                                                                | any CI job, and the approval gate itself                                           |
| `.github/scripts/**`                                                                                  | every guard, its self-test, and what CI skips; the new guard and its pin live here |
| `.github/verifier-paths`                                                                              | this list                                                                          |
| `.claude/hooks/**`, `.claude/settings.json`                                                           | the refusal of an agent's merge, and its registration                              |
| `.husky/**`                                                                                           | the pre-push personal-data scan and hold-the-bar                                   |
| `.squawk.toml`, `.gitleaks.toml`, `.github/audit-exceptions.json`                                     | that scanner's own rules or allowlist                                              |
| `**/.gitattributes`                                                                                   | what git shows a diff-based check                                                  |
| `.github/mermaid-check/check-mermaid.*`                                                               | the diagram check                                                                  |
| #1140's checker and its tests (the `apps/web/test/` lines, `mutating-actions.test.ts`, `comments.ts`) | the Server Action boundary matrix                                                  |

**Dropped:**

| Path                                                                                        | What an unapproved change could do                                                                                                                                | What still watches it                                                                                           |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `package.json`, `apps/*/package.json`, `packages/*/package.json`                            | make `pnpm test` run `true`                                                                                                                                       | the new guard; review                                                                                           |
| `pnpm-workspace.yaml`                                                                       | one line (`scriptShell`) makes every `pnpm run` pass; allow a package's install script                                                                            | the new guard; review                                                                                           |
| `.github/mermaid-check/`'s `package.json` and `pnpm-workspace.yaml`                         | make the diagram check pass; end its 7-day release-age wait; add an install script, which would run on a developer's machine too (`gh-post.mjs` uses this folder) | the new guard, which pins its scripts and its whole workspace file; review                                      |
| `.github/mermaid-check/pnpm-lock.yaml`                                                      | swap one of the diagram check's packages, in CI and on that machine                                                                                               | review                                                                                                          |
| `.github/dependabot.yml`                                                                    | shorten the 7-day cooldown on updates, stop ignoring a version, or stop updates altogether                                                                        | review                                                                                                          |
| #1140's `vitest.config.*`, three `tsconfig.json`, `next.config.*`, Babel and Vercel configs | exclude a test, loosen a type check, or build other code than the tests load                                                                                      | hold-the-bar's warning where it lists the file; the Server Action check, which refuses any Babel config; review |
| #1140's `mutating-actions.ts`                                                               | drop an action from the module list                                                                                                                               | `mutating-actions.test.ts`, which stays on the list; review                                                     |

`action-wiring.test.ts` takes the files no test may mock from the list's literal paths. The four
literals that leave the list are named in that test instead, so its protection does not shrink.

## The guard: `.github/scripts/check-gate-commands.mjs`

It compares the manifests with a pinned copy, `.github/scripts/gate-commands.json`. Both match
`.github/scripts/**`, so changing a pinned command means editing a verifier path, and that waits.
Node built-ins only; it starts only `git`. `ci.yml`'s `quality` job calls it with `node` on every
event, **directly after the checkout**: a later step can run a pull request's code (Squawk's `npx` obeys
a committed `.npmrc`), and that code could rewrite the check before it ran.

There are two pnpm roots: the repository's, and `.github/mermaid-check`, which CI installs by itself.
Manifest paths, manifest keys and workspace-file lines are allowlists: what the guard does not know is
red. Script names (rule 2) and config files (rule 7) are refused by name. It fails when:

1. **A pinned script differs or is missing.** Pinned: every script a workflow, a guard script or a
   Husky hook runs through `pnpm`, and every script those run in turn, in each workspace.
2. **A script would run beside, before or instead of a pinned command:** `pre<name>` or `post<name>`
   of a pinned script; an install-time script (`preinstall`, `install`, `postinstall`, `preprepare`,
   `prepare`, `postprepare`, `pnpm:devPreinstall`); a script named like a program `pnpm` starts
   (`commitlint`, `lint-staged`, `exec`, `audit`); `vercel-build` or `now-build`, which replace
   `build` on deploy. Any other new script is free.
3. **A manifest is new, missing, or has a key the pin does not hold.** The dependency blocks,
   `version`, `description`, `main`, `types` and `exports` are free. Every other key (`name`,
   `engines`, `lint-staged`, …) must equal the pin, and an unknown one (`devEngines`, `prettier`) is
   refused.
4. **`packageManager` is not the pinned major of pnpm, at or above the pinned version.** pnpm 10
   obeys settings that pnpm 11 ignores.
5. **A line of the root `pnpm-workspace.yaml` is not one of the known forms.** Four top-level blocks
   (`packages`, `catalog`, `allowBuilds`, `overrides`), each once; under them one plain or quoted
   entry a line, no name twice. A quoted, tagged or merged key, a flow map, a block scalar and an
   indented file are each refused. `packages` and `allowBuilds` must equal the pin; `catalog` and
   `overrides` entries are free, since those are the bumps. The diagram check's workspace file is
   pinned whole.
6. **A workspace file holds a carriage return, a tab or a byte-order mark.** YAML also breaks a line
   at a lone CR.
7. **A file pnpm or npm would obey appears anywhere:** `.npmrc`, `.pnp.*`, `.pnpmfile.*`, `binding.gyp`,
   `package.yaml`, `package.json5`, `pnpm-workspace.yml`, a workspace file the pin does not name, or any
   committed path inside a `node_modules`. Every part of a path is tested, since a folder named `.pnp.cjs` works as
   the file does, after Unicode NFKC folding.
8. **A file cannot be read or parsed, or is a symlink.** Never a pass. A missing or broken pin, or a
   failing `git`, exits 2.

Measured in scratch folders, with a script that exits 7, on pnpm 11.13.1 unless the row says otherwise:

| Change                                                                        | Result                                        |
| ----------------------------------------------------------------------------- | --------------------------------------------- |
| `scriptShell: /usr/bin/true` in `pnpm-workspace.yaml`                         | `pnpm run` exits 0                            |
| the same key quoted, through a `<<` merge, or in a file indented by one space | exits 0 each time                             |
| the same key after a lone CR inside a comment                                 | exits 0, and a line-based read misses it      |
| `script-shell` in `.npmrc`                                                    | no effect on pnpm 11; exits 0 on pnpm 10.20.0 |
| `devEngines.packageManager` naming pnpm 10.20.0                               | overrides `packageManager`                    |
| `.pnpmfile.cjs`, `preinstall`, `pnpm:devPreinstall`                           | each ran at install                           |
| `pre<name>`                                                                   | ran before the script                         |
| a committed `.pnp.cjs` that exits 0                                           | `pnpm run` exits 0                            |
| a committed `node_modules/.bin/node` that exits 0                             | `pnpm run` exits 0                            |
| `script-shell` in `.npmrc`, then `npx` (npm, as Squawk's step runs it)        | the named program ran                         |
| a `package.yaml` naming its package `web`                                     | `pnpm --filter web` ran its script as well    |

**What it costs.** A change that is meant runs `--write`, which refreshes the values of what the pin
already names, and commits the pin; that pull request waits. A newly pinned script is added to the pin
by hand first. The long `a && b` chains are pinned one command a line, so two pull requests that each
add a guard's self-test rarely conflict there; they can still conflict in `package.json`, as today.

## What it does not close

- **A swapped dependency.** `"vitest": "npm:something-else"`, an `overrides` entry or a lockfile edit
  can replace the program a pinned command starts. The maintainer accepted this. The root lockfile
  and `eslint.config.mjs` were never on the list.
- **`dependabot.yml` and the configs above** are watched by review alone, plus the partial checks the
  table names. What each can do: a `vitest.config.*` can make the whole suite exit 0; `paths` in a
  `tsconfig.json` can send an import `tsx` runs in `packages/db` to another file; `vercel.json` can
  replace the build command. Hold-the-bar warns on only some of them.
- **`exports`, `main` and `types` are free**, since ordinary package work edits them. A conditional
  `exports` can give the app another file than the tests load, as a `tsconfig.json` can.
- **Other jobs run `pnpm` without the guard:** `e2e`, `migrate-upgrade`, the mutation shards,
  `pr-mermaid.yml`, `metrics.yml` and `signin-drift.yml`. A red `quality` stops the merge, not those runs.
- **`quality` runs the PR's own copy of the guard.** A PR that edits the guard, its pin or the
  workflow touches a verifier path and waits, within the limits SECURITY.md already states for the
  `verifier-change` environment.
- **The migration workflows do not run it.** `migrate.yml` and `migrate-preview.yml` call `pnpm`
  scripts after a merge; the guard has run on the pull request and runs again in `main`'s own CI, but
  those two workflows do not wait for either. A tech-debt row.
- **A merge of `main` into a PR on a listed path still waits again.** GitHub starts a new `verifiers`
  run for the new head, and each run needs its own approval. Unchanged here.

## Files

| File                                                                              | Change                                                                                                              |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `.github/verifier-paths`                                                          | the list above, and its header                                                                                      |
| `.github/scripts/check-gate-commands.mjs`, its `.test.sh`, `gate-commands.json`   | new                                                                                                                 |
| `.github/workflows/ci.yml`                                                        | one step in `quality`, directly after the checkout                                                                  |
| `package.json`                                                                    | `gates:check`; in `verify:run`; the self-test in `guards:test`                                                      |
| `run-base-verifiers.test.sh`, `verifier-label.test.sh`, `guard-verifiers.test.sh` | their sample paths that left the list become paths still on it; each gains a case that a manifest no longer matches |
| `apps/web/test/action-wiring.test.ts`                                             | names the four literals that left the list                                                                          |
| `dx-verifier-integrity.md`, `dx-21-action-checker.md`, `SECURITY.md`, `AGENTS.md` | the list as it now is; the new gate and its limits                                                                  |
| `docs/changelog/`                                                                 | the fragment                                                                                                        |

## Acceptance

1. Each of the eight rules has self-test cases that go red when the rule is deleted from a copy of the
   guard, and each measured bypass above is a case or is refused with its file. **Result:** 24
   deletions, one check at a time; every one turned at least one case red.
2. A self-test reads the workflows, guard scripts, hooks and pinned scripts for `pnpm` calls, in a
   command line or an argument list. Each must be a pinned script, a named program or a listed piece of
   text; a call it finds and cannot read is red. Eleven planted callers prove it. Two sets of scripts
   started through a variable are named by hand. It does not find a new call through a variable, one
   split from `pnpm` by a line break, `npm run` or `node --run`; none is in use.
3. Replayed over every commit on `main` since 2026-12-01 that touched a manifest, each against a pin
   written from its parent. Of those that changed only manifests, lockfiles and docs, the guard passes
   every one that changed neither a pinned script nor `allowBuilds`. **Result:** 8 of 9 pass; the ninth,
   a23c3079a, changed `allowBuilds` and fails, as it must. Of the 20 that also changed other files, 12
   fail: 9 on `guards:test`, whose pull requests touch a verifier path anyway, 2 on a new key or
   `allowBuilds`, and 1 on the then-new diagram-check folder.
4. A version bump, a new dependency, a `catalog` or `overrides` edit and a new unpinned script pass.
5. The path matcher, the label script and the local hook each answer "not a verifier path" for a
   manifest and "verifier path" for `gate-commands.json` or another path still listed (self-tests).
   After the merge, the next dependency pull request shows a `verifiers` run that does not wait.

## Review-response log

### Round 1 (this plan): correctness P0 0 · P1 5, security P0 0 · P1 2

Checked by the author on pnpm 11.13.1 and 10.20.0 before each verdict.

| Id                                                                                                                               | Verdict | What changed                                     |
| -------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------ |
| C1, S1 (P1): an older pnpm or `devEngines` switches off every pinned command                                                     | holds   | rules 3, 4 and 7                                 |
| C2 (P1): a line reader misses quoted, tagged, merged and indented keys                                                           | holds   | rule 5 is a line grammar, not a list of keys     |
| C3, S2 (P1): `.github/mermaid-check` is a second pnpm root, and its row was wrong                                                | holds   | pinned as a second root; the row is split in two |
| C4 (P1): the scan for unpinned callers was under-specified                                                                       | holds   | acceptance 2; ten planted callers                |
| C5 (P1): acceptance 3 contradicted rule 5                                                                                        | holds   | acceptance 3 reworded; a23c3079a must fail       |
| C6 (P2): sample paths that leave the list                                                                                        | holds   | the three self-tests                             |
| C7, S3, S4, S5, S8 (P2): names that shadow a program, other manifest keys, `binding.gyp`, the refused YAML forms, deploy scripts | hold    | rules 2, 3, 5 and 7                              |
| C8, C9, C10 (P2): the cost, the Files table, testable wording                                                                    | hold    | the sections above                               |
| S6 (P2): the Squawk step runs `npx` before the guard                                                                             | holds   | first kept in place, wrongly: see D-S3 below     |
| S7 (P2): the migration workflows do not run the guard                                                                            | holds   | "What it does not close"; a tech-debt row        |

### Round 2 (the diff at 7148c10f1): correctness P0 0 · P1 0 · P2 6, security P0 0 · P1 3 · P2 4

The author reproduced the three P1s on pnpm 11.13.1 and npm before each verdict.

| Id                                                                                                   | Verdict    | What changed                                                                |
| ---------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------- |
| D-S1 (P1): a committed `.pnp.cjs` makes every pinned command exit 0                                  | holds      | rule 7 refuses `.pnp.*`                                                     |
| D-S2 (P1): a committed file under `node_modules` replaces a command's program                        | holds      | rule 7 refuses any path inside one                                          |
| D-S3 (P1): Squawk's `npx` can run the pull request's code before the guard                           | holds      | the step runs directly after the checkout, and the self-test holds it there |
| D-S4, D-S7 (P2): the dropped configs' effect, and the jobs without the guard, were understated       | hold       | "What it does not close"                                                    |
| D-S5 (P2): `exports`, `main` and `types` are free                                                    | not pinned | ordinary package work edits them; stated in "What it does not close"        |
| D-S6 (P2): a look-alike letter passes on a Mac                                                       | holds      | names are folded first                                                      |
| D-C1 (P2): the scan misses a `case` arm and four rarer forms                                         | holds      | the arm is found, with a planted case; the claim is narrowed for the rest   |
| D-C2, D-C3 (P2): a case that could not fail, and rules with no case                                  | hold       | the case also changes a pinned script; five cases added                     |
| D-C4, D-C5, D-C6 (P2): the `--write` advice, a list without this check, "every rule is an allowlist" | hold       | the guard's header and message, AGENTS.md, rule text                        |

### Round 3 (the fixes only, at 8927bdc3c): security P0 0 · P1 1 · P2 1

D-S2, D-S3 and D-S6 are closed. The author reproduced the P1 on pnpm 11.13.1 before the verdict.

| Id                                                                                                                                             | Verdict | What changed                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| D-S1 (P1), partly closed: a folder named `.pnp.cjs` holding an `index.js` still passes                                                         | holds   | rule 7 tests every part of a path; three cases                                                                    |
| E-S1 (P2): the self-test's step check misses a dash on its own line, and settings on the job or the workflow that would skip or empty the step | holds   | the dash is found, with a case; the rest is a tech-debt row, since such an edit is to a workflow and waits anyway |
