# TD — CI rejects a tracked symbolic link

> Backlog: the Tech-Debt (Beta 1) sheet row _"No CI check rejects a tracked symlink, which could route a
> code path into an INERT folder"_. Beta 1's tech-debt rows live in the maintainer's sheet, not in
> `docs/plan.md` or `docs/tech-debt.md`, so the sheet is this item's tracker. Branch:
> `chore/td-tracked-symlink-guard`. Found by the security lens on #951, outside its diff.

## Goal

CI decides which slow jobs a pull request may skip from the paths its diff touches
(`.github/scripts/changed-scopes.mjs`): a diff made only of `INERT` paths (`docs/`, root markdown,
`.claude/`, the `.github/` templates) skips `next build`, the e2e smoke and the mutation proof. A tracked
symbolic link at `packages/db/src/x.ts` pointing at `docs/x.ts` makes `docs/x.ts` code, yet a diff that
edits only `docs/x.ts` reads as inert, and the PR skips the proofs of the code it changed. Nothing like
this exists today (`git ls-files -s` lists no mode-`120000` entry), and `main` still runs every proof
after merge.

This PR closes the one route that needs no code to reference the inert path: the tree may hold no
symbolic links. It is **not** the whole premise. Code that imports or reads an inert path (a relative
import, a tsconfig `paths` alias, a file a skippable step reads) is another route, guarded by review
only; it is filed as its own sheet row, not built here.

## Acceptance

- The sheet row's trigger: _"a quality step where `git ls-files -s | awk '$1==120000'` must print
  nothing"_. Here the step is `quality`'s existing `Format check`, which runs on every event.
- `pnpm format:check` (so `pnpm verify`, and CI's `Format check`) fails when the index holds a
  mode-`120000` entry anywhere in the repository, whatever directory it runs from, and names each path
  once.
- A git error is a failure (exit 2), never a pass.
- The guard has a self-test in `guards:test`.

## File-by-file changes

| Path                                                      | Change | What & why                                                                                                                                                                                       |
| --------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.github/scripts/check-no-symlinks.mjs`                   | NEW    | `git ls-files --stage -z --full-name -- ':/'`; an entry whose mode is `120000` fails. Exit 0 clean, 1 with the paths, 2 when git cannot run. Same exit contract as `check-conflict-markers.mjs`. |
| `.github/scripts/check-no-symlinks.test.sh`               | NEW    | Throwaway repos, one per case (below). Offline.                                                                                                                                                  |
| `package.json`                                            | EDIT   | `format:check` runs the guard between the conflict-marker guard and Prettier; `guards:test` gains the self-test.                                                                                 |
| `.github/scripts/changed-scopes.mjs`                      | EDIT   | `INERT`'s docblock states both conditions the list relies on: no tracked links (this guard) and nothing a skippable step imports or reads an inert path (review only). A comment, no logic.      |
| `docs/changelog/<date>-chore-td-tracked-symlink-guard.md` | NEW    | The fragment.                                                                                                                                                                                    |

The script reads the index, not `HEAD`: in CI they are the same checkout, and locally the index is what
the next commit holds. The index records mode `120000` whatever `core.symlinks` is, so a link checked out
as a plain file is still caught. `-z` reads a path with a newline, tab or quote whole; `':/'` with
`--full-name` lists the whole repository from any directory.

## Test plan

`check-no-symlinks.test.sh`, each case a fresh repo under `mktemp -d` that also tracks a regular `a.txt`,
which sorts before every link (so a guard that splits on newline instead of NUL fails):

| Case                                                     | Expect                    |
| -------------------------------------------------------- | ------------------------- |
| a regular and an executable file                         | exit 0                    |
| an untracked link in the working tree                    | exit 0 (not in the index) |
| a committed link into `docs/`                            | exit 1, names the link    |
| a staged, uncommitted link                               | exit 1                    |
| a link whose path holds a newline                        | exit 1, names it whole    |
| two links, one with a space, one with a tab              | exit 1, names both        |
| a link in the index, a regular file at that path on disk | exit 1 (reads the index)  |
| run from a subdirectory, the link elsewhere              | exit 1                    |
| outside any repository (`GIT_CEILING_DIRECTORIES`)       | exit 2, never 0           |

Probe: a copy of the guard with the NUL split changed to a newline split must fail the self-test (run
on the draft: 6 ✗). Locally: the self-test, and `pnpm format:check` on this tree. CI: `Format check`
and `guards:test` on this PR.

## Risks / rollback

- **A future need for a link** (a shared config, say). Then this guard gets an allowlist _and_
  `changed-scopes.mjs` learns to resolve it, in one PR.
- **Not a security boundary.** A PR runs its own copy of every script in `quality`; this keeps honest
  changes honest, like the guards beside it.
- **`mutations-plan` does not wait for `quality`**, so a PR that adds a link and edits only inert paths
  may still skip its mutation shards. `quality` is required, so it cannot merge; `main` runs every proof.
- **Rollback:** revert the PR; nothing depends on it.

## Out-of-scope / deferred

- The import/read route above: a new sheet row.
- Gitlinks (mode `160000`): no workflow checkout sets `submodules:`, so one cannot route a code path in
  CI.
- A pre-commit hook: `format:check` and CI catch it before merge.

## Open questions

None.

## Review-response log (adversarial panel)

> Panel cost: security: 78k tokens · 144 s, correctness: 62k · 98 s, scope: 55k · 70 s.
> Models: high-stakes no · security, correctness, scope: Opus.

- **Scope P1 — a separate CI step, `verify` entry and three AGENTS.md edits for a zero-incident case;
  `format:check` already runs a tree guard on every event.** Accepted: the guard runs inside
  `format:check`; no new step, script name or AGENTS.md edit. The early-step reason was borrowed from the
  snapshot chain, whose break surfaces in a later PR; a link fails the PR that adds it. This also moots
  correctness P2-4, P2-5 (debug-ci-failure's table already maps `Format check` to `pnpm format:check`)
  and P2-6.
- **Security P1 — the plan called links the premise of `INERT`; an import, a `paths` alias or a read
  by path is an equal route.** Accepted: Goal reworded, the docblock names both conditions, and the
  import/read route is a new sheet row.
- **Correctness P1 — the self-test might not fail a newline-split guard.** Accepted, and already true
  of the draft: every fixture tracks `a.txt` first; the probe gives 6 ✗. Added a newline-path case and an
  index-versus-disk case.
- **Correctness P2-1 / security P2 — run from a subdirectory, `ls-files` checks only that subtree.**
  Accepted: `--full-name -- ':/'`, and a subdirectory case.
- **Correctness P2-2 — a conflicted link lists up to three times.** Accepted: paths are de-duplicated.
- **Correctness P2-3 / security P2 — the outside-a-repo case needs `GIT_CEILING_DIRECTORIES`.**
  Accepted (as the sibling test does).
- **Correctness, outside the diff — AGENTS.md says `verify` is everything `quality` does except
  `status:check`, but `Feature guides` and `Catalog records` are not in it.** Not this PR's (it no
  longer edits AGENTS.md): a sheet row.
- **Scope P2 — trim the test table to five cases.** Rejected: each case kills a distinct broken guard
  (always-1, reads `HEAD`, reads disk, splits on newline, drops `-z`, checks only the current folder),
  and the whole suite runs in under a second.
- **Scope P2 — nothing in the repo anchors the item.** Accepted: the header says the sheet is the
  tracker.
