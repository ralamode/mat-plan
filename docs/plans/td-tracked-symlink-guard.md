# TD — CI rejects a tracked symbolic link

> Backlog: the Tech-Debt (Beta 1) sheet row _"No CI check rejects a tracked symlink, which could route a
> code path into an INERT folder"_. Beta 1's tech-debt rows live in the maintainer's sheet, not in
> `docs/plan.md` or `docs/tech-debt.md`, so the sheet is this item's tracker. Branch:
> `chore/td-tracked-symlink-guard`. Found by the security lens on #951, outside its diff.

## Goal

CI decides which slow jobs a pull request may skip from the paths its diff touches
(`.github/scripts/changed-scopes.mjs`): a diff made only of `INERT` paths (`docs/`, root markdown,
`.claude/`, some `.github/` files, among others) skips `next build` and the e2e smoke, and the mutation proof unless one of its own triggers matches (a `package.json` at any depth, say). A tracked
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
  nothing"_. Here the step is `quality`'s existing `Format check`, which has no `if:` and runs on every event once the job reaches it (an earlier failing step already fails `quality`).
- `pnpm format:check` (so `pnpm verify`, and CI's `Format check`) fails when the index holds a
  mode-`120000` entry anywhere in the repository, whatever directory it runs from, and names each path
  once.
- A git error, or a listing with no tracked file at all, is a failure (exit 2), never a pass.
- The guard has a self-test in `guards:test`.

## File-by-file changes

| Path                                                      | Change | What & why                                                                                                                                                                                                                                                        |
| --------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/scripts/check-no-symlinks.mjs`                   | NEW    | `git ls-files --stage -z` from the work tree's top (`rev-parse --show-toplevel`), no pathspec; an entry whose mode is `120000` fails. Exit 0 clean, 1 with the paths, 2 when git cannot run or lists nothing. Same exit contract as `check-conflict-markers.mjs`. |
| `.github/scripts/check-no-symlinks.test.sh`               | NEW    | Throwaway repos, one per case (below). Offline.                                                                                                                                                                                                                   |
| `package.json`                                            | EDIT   | `format:check` runs the guard between the conflict-marker guard and Prettier; `guards:test` gains the self-test.                                                                                                                                                  |
| `.github/scripts/changed-scopes.mjs`                      | EDIT   | `INERT`'s docblock states both conditions the list relies on: no tracked links (this guard) and nothing a skippable step imports or reads an inert path (review only). A comment, no logic.                                                                       |
| `docs/changelog/<date>-chore-td-tracked-symlink-guard.md` | NEW    | The fragment.                                                                                                                                                                                                                                                     |

The script reads the index, not `HEAD`: in CI they are the same checkout, and locally the index is what
the next commit holds. The index records mode `120000` whatever `core.symlinks` is, so a link checked out
as a plain file is still caught. `-z` reads a path with a newline, tab or quote whole. Run from the work
tree's top with no pathspec, it lists the whole repository from any directory, and a `GIT_*_PATHSPECS`
variable cannot narrow it; an empty listing (a `GIT_INDEX_FILE` that does not exist, say) exits 2,
since a repository always tracks files.

## Test plan

`check-no-symlinks.test.sh`, each case a fresh repo under `mktemp -d` that also tracks a regular `a.txt`,
which sorts before every link (so a guard that splits on newline instead of NUL fails). It removes every
inherited `GIT_*` variable and ignores global and system config first, and checks at the end that this
repository's `HEAD` and `core.bare` are unchanged (docs/lessons.md: a hook exports `GIT_DIR`).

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
| a link-versus-link merge conflict (stages 1–3)           | exit 1, names it once     |
| `GIT_LITERAL_PATHSPECS=1` set                            | exit 1 (still finds it)   |
| `GIT_INDEX_FILE` names a missing file                    | exit 2                    |
| a repository that tracks nothing                         | exit 2                    |
| outside any repository (`GIT_CEILING_DIRECTORIES`)       | exit 2, never 0           |

Probe: broken copies of the guard, outside the tree, each fail at least one case: a newline split, no
`-z`, reading `HEAD`, a current-folder-only listing, no de-duplication, stage-0 entries only, and no
empty-listing check. Locally: the self-test, and `pnpm format:check` on this tree. CI: `Format check`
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

### PR review round 1 (#958, head `cf365641`)

- **Security P2 — `GIT_LITERAL_PATHSPECS=1` made `':/'` match nothing, and a missing `GIT_INDEX_FILE`
  listed nothing: both printed "OK".** Accepted: the listing runs from the work tree's top with no
  pathspec, and an empty listing exits 2; two cases added. (This replaces the panel's `':/'` fix above.)
- **Security P2 — the self-test ran `git` with inherited `GIT_*` variables and global config.**
  Accepted: copied `scan-refs.test.sh`'s hygiene and its end-of-run check. The same gap in ten sibling
  self-tests is outside this diff: a sheet row.
- **Security P2 — the changelog heading said a pull request _cannot_ add a link; a PR runs its own copy
  of the guard.** Accepted: "a pull request that adds a symbolic link fails its checks"; the PR title too.
- **Correctness P2 — nothing tested conflicted stages; removing the de-duplication, or reading stage 0
  only, passed.** Accepted: a link-versus-link merge case (both broken copies now fail it).
- **Correctness P2 — the probe count was stale; two comments described `INERT` as narrower than it
  is.** Accepted.
- **Codex P2 ×2 — `GIT_LITERAL_PATHSPECS` and a missing index.** The same as the security lens's first
  finding; fixed there.
- **Codex P2 — the self-test's fixture steps (`ln`, `chmod`, `rm`) could fail silently and leave a pass
  case passing.** Accepted: a `must` helper stops the suite on a failed fixture step, and the pass cases
  assert their fixture (a `100755` entry, a link on disk).
- **Codex P2 — the plan and changelog said an inert diff skips the mutation proof; that proof has its own
  triggers (`docs/package.json` still runs it).** Accepted: both say "usually".
- **Codex P2 — the failure message said "or import it"; an import of an inert path is the other route.**
  Accepted: "commit the file itself, in a folder whose checks run on it".
- **Codex P2 — `Format check` runs only if the steps before it pass; run the guard right after checkout
  instead.** Rejected: any earlier failure already fails `quality`, which is required, and the guard runs
  as soon as that failure is fixed; the plan panel chose `format:check` to avoid a new step. The plan's
  "every event" line now says "once the job reaches it".
- **Codex P2 — two link names differing only by an invalid UTF-8 byte decode alike and are listed
  once.** Rejected: detection is unaffected (exit 1 either way); only the message would show one name
  for two links.
