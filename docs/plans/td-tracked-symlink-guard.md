# TD — CI rejects a tracked symbolic link

> Backlog: the Tech-Debt (Beta 1) sheet row _"No CI check rejects a tracked symlink, which could route a
> code path into an INERT folder"_ (no `plan.md` row: a tech-debt item). Branch:
> `chore/td-tracked-symlink-guard`. Found by the security lens on #951, outside its diff.

## Goal

CI decides which slow jobs a pull request may skip from the paths its diff touches
(`.github/scripts/changed-scopes.mjs`): a diff made only of `INERT` paths (`docs/`, root markdown,
`.claude/`, the `.github/` templates) skips `next build`, the e2e smoke and the mutation proof. A tracked
symbolic link breaks that reasoning. A link at `packages/db/src/x.ts` pointing at `docs/x.ts` makes
`docs/x.ts` code, yet a diff that edits only `docs/x.ts` reads as inert, and the PR skips the proofs of
the code it changed. Nothing like this exists today (`git ls-files -s` lists no mode-`120000` entry), and
`main` still runs every proof after merge, so the risk is a PR merged with its proofs skipped, not a
proof skipped on `main`. The fix is to make the premise true by construction: the tree holds no symbolic
links, and `quality` fails a change that adds one.

## Acceptance

- The sheet row's trigger, verbatim: _"a quality step where `git ls-files -s | awk '$1==120000'` must
  print nothing"_.
- `quality` fails, on every event (PR and push to `main`), when the checked-out index holds a mode-`120000`
  entry, and names each such path.
- A git error is a failure (exit 2), never a pass.
- The guard has a self-test in `guards:test`, and runs in `pnpm verify`.

## File-by-file changes

| Path                                                      | Change | What & why                                                                                                                                                                                                                |
| --------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/scripts/check-no-symlinks.mjs`                   | NEW    | `git ls-files -s -z`; split on NUL; an entry whose mode is `120000` is a failure. Exit 0 clean, 1 with the paths listed, 2 when git cannot run. Modelled on `check-conflict-markers.mjs` (same exit contract, same size). |
| `.github/scripts/check-no-symlinks.test.sh`               | NEW    | Throwaway repos, one per case (below). Offline.                                                                                                                                                                           |
| `.github/workflows/ci.yml`                                | EDIT   | One `quality` step, `Tracked symlinks`, right after `Migration snapshot chain`: plain `node`, before `Setup pnpm`, no `if:` (every event). It fails in seconds and before any guard that could hide it.                   |
| `package.json`                                            | EDIT   | `symlinks:check` script; added to `verify:run` after `snapshots:check`; the self-test added to `guards:test`.                                                                                                             |
| `AGENTS.md`                                               | EDIT   | "Local hooks vs CI merge-gates", the one list of where each gate runs: `symlinks:check` in the `verify` chain and the CI list, and in the sentence naming the gates whose CI form is a direct `node` call.                |
| `.github/scripts/changed-scopes.mjs`                      | EDIT   | One line in `INERT`'s docblock: the list is sound only because the tree holds no symlinks, which `check-no-symlinks.mjs` enforces. A comment, no logic.                                                                   |
| `docs/changelog/<date>-chore-td-tracked-symlink-guard.md` | NEW    | The fragment.                                                                                                                                                                                                             |

### The script's shape

```js
const run = spawnSync('git', ['ls-files', '-s', '-z'], { encoding: 'utf8', maxBuffer: 64 << 20 });
if (run.status !== 0 || run.error) → stderr, exit 2
// each record: "<mode> <object> <stage>\t<path>"
const links = run.stdout.split('\0').filter(Boolean)
  .filter((r) => r.startsWith('120000 '))
  .map((r) => r.slice(r.indexOf('\t') + 1));
links.length ? (list them, with the reason and the fix: "commit the file, not a link"), exit 1 : exit 0
```

The index, not `HEAD`: in CI they are the same checkout, and locally the index is what the next commit
holds. `-z` so a path with a newline or a quote is read whole and printed as git stores it.

## Test plan

`check-no-symlinks.test.sh`, each case a fresh `git init` under `mktemp -d`:

| Case                                       | Expect                    |
| ------------------------------------------ | ------------------------- |
| a regular and an executable file           | exit 0                    |
| an untracked symlink in the working tree   | exit 0 (not in the index) |
| a committed symlink                        | exit 1, names the path    |
| a staged, uncommitted symlink              | exit 1                    |
| a symlink whose path has a space and a tab | exit 1, names it whole    |
| two symlinks                               | exit 1, names both        |
| outside any repository                     | exit 2, never 0           |

Locally: `bash .github/scripts/check-no-symlinks.test.sh` and `node .github/scripts/check-no-symlinks.mjs`
on this tree (passes: none tracked). CI: the step and `guards:test` on this PR.

## Risks / rollback

- **A future need for a link** (a shared config, say). Then this guard gets an allowlist _and_
  `changed-scopes.mjs` learns to resolve it, in one PR. Until then, a copy or an import is the answer.
- **Not a security boundary.** A PR runs its own copy of every script in `quality` (the comment above
  "Local gates in CI" says so); this keeps honest changes honest, like the guards beside it. `main` runs
  every proof regardless.
- **Rollback:** revert the PR; nothing depends on it.

## Out-of-scope / deferred

- Gitlinks (mode `160000`, submodules). `actions/checkout` fetches no submodule content here, so one
  cannot route a code path into an inert folder in CI; a different question, not this row's.
- A pre-commit hook. `verify` and CI catch it before merge, and AGENTS.md keeps whole-tree checks out of
  pre-commit.
- The sheet's other ci-savings row (the pr-mermaid contrast check) stays on the sheet.

## Open questions

None.

## Review-response log (adversarial panel)

_(filled in after the panel)_
