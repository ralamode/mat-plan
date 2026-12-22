# DX — dependency bumps stop waiting for the maintainer; the commands CI runs are pinned

_Amends [dx-verifier-integrity.md](./dx-verifier-integrity.md) (b) and its Decided 1. Decided by the
maintainer, 2026-12-22. Status: plan, not yet reviewed. The review round and the build start once the
Server Action boundary matrix's PR (#1140) is on `main`, because it adds lines to the same list._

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

| Path                                                                                        | What an unapproved change could do                                                     | What still watches it                                       |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `package.json`, `apps/*/package.json`, `packages/*/package.json`                            | make `pnpm test` run `true`                                                            | the new guard; review                                       |
| `pnpm-workspace.yaml`                                                                       | one line (`scriptShell`) makes every `pnpm run` pass; allow a package's install script | the new guard; review                                       |
| `.github/dependabot.yml`                                                                    | shorten the 7-day cooldown, or stop ignoring a version                                 | review                                                      |
| the rest of `.github/mermaid-check/**`                                                      | swap a dependency of an advisory check, which `gh-post.mjs` also runs locally          | review                                                      |
| #1140's `vitest.config.*`, three `tsconfig.json`, `next.config.*`, Babel and Vercel configs | exclude a test, or loosen a type check                                                 | hold-the-bar's warning where it lists the file; review      |
| #1140's `mutating-actions.ts`                                                               | drop an action from the module list                                                    | `mutating-actions.test.ts`, which stays on the list; review |

`action-wiring.test.ts` takes the files no test may mock from the list's literal paths. The literals
that leave the list are named in that test instead, so its protection does not shrink.

## The guard: `.github/scripts/check-gate-commands.mjs`

It compares the manifests with a pinned copy, `.github/scripts/gate-commands.json`. Both match
`.github/scripts/**`, so changing a pinned command means editing a verifier path, and that waits.
Node built-ins only; `ci.yml`'s `quality` job calls it with `node` on every event, **before** `Setup
pnpm`, so no manifest can affect the check that reads it. It fails when:

1. **A pinned script differs or is missing.** Pinned: every script a workflow, a guard script or a
   Husky hook runs through `pnpm`, and every script those run in turn, in each workspace.
2. **A script runs beside a pinned one without being pinned:** `pre<name>` or `post<name>` of a
   pinned script, or an install-time script (`preinstall`, `install`, `postinstall`, `preprepare`,
   `prepare`, `postprepare`, `pnpm:devPreinstall`). Any other new script is free.
3. **The set of workspaces changes:** a manifest under a workspace folder that the pin does not
   name, a changed `name`, or a `package.yaml` / `package.json5`. `pnpm --filter web` picks by name.
4. **`packageManager` is not `pnpm@` and a plain version.** The version itself may move.
5. **`pnpm-workspace.yaml` has a top-level key other than** `packages`, `catalog`, `allowBuilds` and
   `overrides`, each once and in block form; or its `packages` or `allowBuilds` entries differ from the
   pin. `catalog` and `overrides` entries stay free: those are the bumps.
6. **`pnpm-workspace.yaml` holds a line break other than LF, or a byte-order mark.** The guard reads
   lines without a YAML parser, and YAML also breaks a line at a lone CR.
7. **A `.pnpmfile.*` exists** at the root. pnpm runs it at install.
8. **A file cannot be read or parsed.** Never a pass.

Measured on pnpm 11.13.1, in scratch folders, with a script that exits 7:

| Change                                                     | Result                                     |
| ---------------------------------------------------------- | ------------------------------------------ |
| `scriptShell: /usr/bin/true` in `pnpm-workspace.yaml`      | `pnpm run` exits 0                         |
| the same key after a lone CR inside a comment              | exits 0, and a line-based read misses it   |
| `.pnpmfile.cjs`, `preinstall`, `pnpm:devPreinstall`        | each ran at install                        |
| `pre<name>`                                                | ran before the script                      |
| a `package.yaml` naming its package `web`                  | `pnpm --filter web` ran its script as well |
| `script-shell` in `.npmrc`; a `pnpm` key in `package.json` | no effect: still exits 7, so not guarded   |

`--write` regenerates the pin, for a change that is meant.

## What it does not close

- **A swapped dependency.** `"vitest": "npm:something-else"`, an `overrides` entry or a lockfile edit
  can replace the program a pinned command starts. The maintainer accepted this. The lockfile and
  `eslint.config.mjs` were never on the list.
- **The configs above** are watched by review alone, plus hold-the-bar's warning where it applies.
- **`quality` runs the PR's own copy of the guard.** A PR that edits the guard, its pin or the
  workflow touches a verifier path and waits, within the limits SECURITY.md already states for the
  `verifier-change` environment.
- **A merge of `main` into a PR on a listed path still waits again.** GitHub starts a new `verifiers`
  run for the new head, and each run needs its own approval. Unchanged here.

## Files

| File                                                                              | Change                                                                                                                            |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `.github/verifier-paths`                                                          | the list above                                                                                                                    |
| `.github/scripts/check-gate-commands.mjs`, its `.test.sh`, `gate-commands.json`   | new                                                                                                                               |
| `.github/workflows/ci.yml`                                                        | one step in `quality`, before `Setup pnpm`                                                                                        |
| `package.json`                                                                    | `gates:check`; in `verify:run`; the self-test in `guards:test`                                                                    |
| `run-base-verifiers.test.sh`, `verifier-label.test.sh`, `guard-verifiers.test.sh` | a manifest is their sample verifier path: it becomes a path still listed, and each gains a case that a manifest no longer matches |
| `apps/web/test/action-wiring.test.ts`                                             | names the literals that left the list                                                                                             |
| `dx-verifier-integrity.md`, `dx-21-action-checker.md`, `SECURITY.md`, `AGENTS.md` | the list as it now is; the new gate and its limits                                                                                |

## Acceptance

1. Each of the eight failures has a self-test case that goes red when its rule is deleted, and the
   measured bypasses above are cases.
2. A self-test reads the workflows, guard scripts and hooks for `pnpm` calls and fails if one runs a
   script the pin does not hold, so a new gate cannot be left unpinned.
3. Replayed over the manifest-only commits since 2026-12-01, the guard passes every one that changed
   no script.
4. A version bump, a new dependency, a `catalog` or `overrides` edit and a new unpinned script pass.
5. A PR touching only a manifest gets no `verifier-change` label and no approval wait; one touching
   `gate-commands.json` gets both.

## Review-response log

Lenses owed (AGENTS.md → Review by risk, CI and guards): correctness, security. None has run yet.
