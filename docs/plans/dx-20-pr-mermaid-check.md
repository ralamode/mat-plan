# DX-20 — a CI check that every Mermaid diagram in a PR description parses

> Backlog: [plan.md](../plan.md) row DX-20. Branch: `chore/dx-20-pr-mermaid-check`.

## Where this sits

- **Developer tooling**, no milestone. The board asked for it on 2026-12-05, after #916's sequence
  diagram did not render because a message held a `;`. Until now a script outside the repo
  (Mermaid's own parser under jsdom) has been run by hand after every PR post. This PR moves that
  check into the repo and runs it on every pull request.
- Roadmap alignment (2026-12-05): checked against the private roadmap; nothing to add here. No
  `docs/plan.md` or `docs/roadmap.md` row owns PR-description checks
  (`git grep -in "mermaid\|pr description\|pr body" -- docs/plan.md docs/roadmap.md` finds only the
  roadmap's own diagram). `docs/roadmap.md`: no item moves.

## Goal

A pull request whose description holds a Mermaid block that does not parse (the failure GitHub
shows as its render box) gets a red check, naming the block and the parser's message. It is a syntax
check: a block that parses but fails in GitHub's layout step is not caught (none seen so far). Today the only signal is a pink "Unable to render rich
display" box that someone has to open the PR and notice. [lessons.md](../lessons.md) → the Mermaid
entry (`docs/lessons.md:198-228`) lists four ways this has broken, every one found by eye after posting.

## Acceptance

- plan.md DX-20: _"Every Mermaid block in a pull request's description is parsed by the Mermaid
  version GitHub renders with, on every PR event that can change it; a block that does not parse
  fails a check that names the block and the parser's message."_
- Done when:
  - opening a PR, pushing to it, or **editing its description** runs the check;
  - a description with a `;` in a sequence message, a backtick in a label, a `\"` in a label or a
    `gantt` keyword in a task name fails, and the log names the block and its line in the description;
  - a description with no Mermaid, or only valid Mermaid, passes;
  - the job reads the description from the event payload: no secret, no API call, `contents: read`;
  - the self-test runs on every PR in the same workflow, and each case asserts the exact summary line
    and exit code, so a crash (exit 3) can never pass as a failing diagram (exit 1).

## Decisions (the handoff's questions)

| Question                        | Answer                                                                                                                                                                                                            | Why                                                                                                                                                                                                                                                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where do the dependencies live? | **Their own package, `.github/mermaid-check/`**, with its own `pnpm-workspace.yaml` (so it is its own root) and `pnpm-lock.yaml`. Not a root devDependency.                                                       | Mermaid's tree is ~150 packages and ~220 MB. As a root devDependency every full install would carry it: `quality`, `e2e`, each mutation shard, `metrics.yml`, Vercel's build, every worktree, and `migrate.yml`, the Production job that holds the database credential (`migrate.yml:80, 91`). Only this job needs it. |
| Which Mermaid?                  | **Exactly 12.3.0**, the version GitHub renders with (Probes).                                                                                                                                                     | A check on a different version accepts or rejects differently. The board's script ran 11.17.2.                                                                                                                                                                                                                         |
| Which event and job?            | **A new workflow**, `.github/workflows/pr-mermaid.yml`, on `pull_request` types `opened, edited, reopened, synchronize`.                                                                                          | `ci.yml` listens to the default types, which exclude `edited`. Adding it there would re-run all of CI on every description edit, and its `cancel-in-progress` group would cancel a running `quality` (`ci.yml:19-21`).                                                                                                 |
| Required or advisory?           | **Advisory.** Not in the "Protect Main" ruleset.                                                                                                                                                                  | Only `quality` and `gitleaks` are required (AGENTS.md → CI checks). The review-pr shipit bar ("CI green") covers it, as it does `e2e`. Requiring it is a ruleset setting, the maintainer's; the job name `pr-mermaid` is chosen to stay stable if it ever is.                                                          |
| Body from the payload?          | **Yes**, from `$GITHUB_EVENT_PATH`.                                                                                                                                                                               | No API call and no `${{ github.event.pull_request.body }}` in a `run:` line (that is script injection).                                                                                                                                                                                                                |
| Supply chain                    | See "Supply chain".                                                                                                                                                                                               | SECURITY.md → Supply chain.                                                                                                                                                                                                                                                                                            |
| Action pins                     | The three actions `ci.yml` uses, same SHAs and comments (`ci.yml:38, 287, 290`), duplicated on purpose (the ruling at `metrics.yml:59-64`). `actions:check --resolve` runs on this PR because a workflow changed. | SEC-2.                                                                                                                                                                                                                                                                                                                 |

## Probes (2026-12-05)

- **GitHub's Mermaid is 12.3.0.** GitHub's viewer (`viewscreen.githubusercontent.com/markdown/mermaid`)
  loads one bundle, `mermaidMarkdown-<hash>.js`, whose render call passes its version:
  `renderer.draw(e,t,"12.3.0",C)`. Re-probe: `curl` the viewer page, `curl` the bundle it names,
  `grep -o 'draw(e,t,"[0-9.]*"'`. The steps go in the lessons entry.
- **Under 12.3.0 + jsdom 31.0.1:** all four lessons traps fail, with GitHub's messages, and the 24
  diagrams in `docs/architecture.md`, `docs/roadmap.md` and `docs/milestones/beta-1.md` pass, in
  under a second.
- **Mermaid needs a DOM to parse:** without one, every flowchart and gantt fails with
  `DOMPurify.addHook is not a function`.
- **An `%%{init}%%` directive does not carry over to the next block.** The first probe read the
  config after a parse and saw it changed; what matters is what the next parse sees, and
  `mermaid.parse()` resets the config before applying a block's directives (12.3.0,
  `processAndSetConfigs`). So the script initialises once (Mid-build checks; round 3, C2).
- **A hostile label** (`<img src=… onerror=…><script>…</script>`) parses without running a script
  under the jsdom options below.
- **markdown-it (`commonmark` preset)** finds a fence inside a block quote and inside a list item,
  ignores one inside an HTML comment, and treats a `mermaid` fence inside a longer outer fence as
  content. The board's regex missed the first two and wrongly counted the last two. A fence inside
  `<details>` with no blank line before it is swallowed by the HTML block, as CommonMark says.
- **`minimumReleaseAge: 10080` (7 days) in the package's own `pnpm-workspace.yaml` works:** with it,
  pnpm 11.13.1 locked `dompurify` 3.5.0 and `@iconify/utils` 3.1.7, not the 3.5.1 (2026-12-02) and
  3.1.8 (2026-12-05) that Mermaid's caret ranges would otherwise take. No package in the tree has a
  build script (`pendingBuilds: []`).
- _Unverified:_ whether GitHub renders an info string of `Mermaid` (capital M). The script matches
  `mermaid` exactly, as the lessons traps were all seen with lower case.

## File-by-file changes

| Path                                                    | Change | What & why                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.github/mermaid-check/package.json`                    | NEW    | `private`, `type: module`; exact pins `mermaid 12.3.0`, `jsdom 31.0.1`, `markdown-it 15.0.3`; scripts `check` and `test`.                                                                                                                                                                                                            |
| `.github/mermaid-check/pnpm-workspace.yaml`             | NEW    | Makes the folder its own pnpm root (`packages: []`) and sets `minimumReleaseAge: 10080`, with the reason.                                                                                                                                                                                                                            |
| `.github/mermaid-check/pnpm-lock.yaml`                  | NEW    | Generated. Prettier already ignores every `pnpm-lock.yaml`.                                                                                                                                                                                                                                                                          |
| `.github/mermaid-check/check-mermaid.mjs`               | NEW    | The checker (shape below).                                                                                                                                                                                                                                                                                                           |
| `.github/mermaid-check/check-mermaid.test.sh`           | NEW    | Self-test (below).                                                                                                                                                                                                                                                                                                                   |
| `.github/workflows/pr-mermaid.yml`                      | NEW    | The workflow (below).                                                                                                                                                                                                                                                                                                                |
| `.github/dependabot.yml`                                | EDIT   | A second `npm` entry for `/.github/mermaid-check`, the same cooldowns, ignoring every Mermaid version: it follows GitHub's renderer, not npm. The comment says this also mutes Mermaid security PRs, names the stand-in (the lessons re-probe runs `pnpm audit` there) and the condition that moves the pin, then points at lessons. |
| `AGENTS.md`                                             | EDIT   | "CI checks": one clause, the PR Mermaid check runs on description edits and is not required. "Diagrams in the PR description": one clause pointing at the check.                                                                                                                                                                     |
| `.claude/skills/ship-pr/SKILL.md`                       | EDIT   | The restated backtick trap (`:161-162`) becomes a pointer: the check runs on the PR, traps are in lessons → Mermaid.                                                                                                                                                                                                                 |
| `docs/lessons.md`                                       | EDIT   | The Mermaid entry's "the check that caught both" line points at the check; the re-probe and how to run the check on a file.                                                                                                                                                                                                          |
| `docs/tech-debt.md`                                     | EDIT   | One row: Mermaid in tracked markdown (`docs/**`) is not checked (alternative D), and the root workspace has no `minimumReleaseAge`.                                                                                                                                                                                                  |
| `docs/plan.md`                                          | EDIT   | The DX-20 row, linking this plan.                                                                                                                                                                                                                                                                                                    |
| `docs/changelog/<date>-chore-dx-20-pr-mermaid-check.md` | NEW    | Fragment.                                                                                                                                                                                                                                                                                                                            |

Size: code and tests ~250 lines (script ~110, self-test ~100, workflow ~45), the lockfile its own
generated file, docs ~40, this plan.

### The workflow

```yaml
# PR Mermaid (DX-20, docs/plans/dx-20-pr-mermaid-check.md): parses every Mermaid block in the PR
# description with the Mermaid version GitHub renders with. Advisory, not a required check.
# Its own workflow because it must run on `edited`, which ci.yml does not listen to (and should
# not: an edit would re-run, and cancel, all of CI).
# The description is untrusted (any fork). It is read from the event payload file, never through
# ${{ }} in a run line. Never switch this to pull_request_target: install and the script would run
# a fork's code with a write token.
name: PR Mermaid
on:
  pull_request:
    types: [opened, edited, reopened, synchronize]
permissions:
  contents: read
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true
jobs:
  pr-mermaid:
    name: pr-mermaid
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - name: Checkout
        uses: actions/checkout@<ci.yml's SHA> # v7.0.1
        with: { persist-credentials: false }
      # These setup steps repeat ci.yml's on purpose: metrics.yml:59-64.
      - name: Setup pnpm
        uses: pnpm/action-setup@<ci.yml's SHA> # v6.1.1
      - name: Setup Node
        uses: actions/setup-node@<ci.yml's SHA> # v7.1.0
        with:
          node-version: 22
          cache: pnpm
          cache-dependency-path: .github/mermaid-check/pnpm-lock.yaml
      - name: Install (frozen lockfile)
        run: pnpm --dir .github/mermaid-check install --frozen-lockfile
      - name: Self-test
        run: pnpm --dir .github/mermaid-check test
      - name: Mermaid in the PR description
        run: pnpm --dir .github/mermaid-check check --event "$GITHUB_EVENT_PATH"
```

- **No job-level `if:`** that skips title-only edits: a skipped run is the newest result for the head
  commit and would hide an earlier failure. Every `edited` event costs one small job (~30 s).
- `synchronize` is needed although a push cannot change the body: checks attach to the head commit.
- `cache-dependency-path` keys the pnpm cache on this package's lockfile, so this job never saves a
  partial store under the key `ci.yml`'s jobs restore.
- **Verified on #922's first CI run:** `pnpm --dir .github/mermaid-check install --frozen-lockfile`
  used the folder's own root: `Packages: +151`, the package's tree only, not the workspace's.

### The script's shape

- **Sources** (`node:util` `parseArgs`): `--event <path>` (CI) or `--file <path>` (repeatable; local,
  any markdown, e.g. `gh pr view <n> --json body -q .body > f`). No `gh` mode: the board's own script
  keeps covering comments until the board decides.
- `--event` requires `pull_request` to be an object with a `body` key (which may be `null`, meaning
  empty); anything else exits 2. If `GITHUB_RUN_ATTEMPT` is greater than 1 it exits 2 with "a re-run
  replays the description as it was when the event fired; edit the description or push to re-check", so a
  re-run of an old green run cannot hide a newer red one.
- **Fences** come from `markdown-it` (`commonmark` preset): every `fence` token whose info string's
  first word is `mermaid`, with its document line from `token.map`.
- **Parsing:** jsdom set up once, `new JSDOM('<!doctype html><html><body></body></html>',
{ pretendToBeVisual: true })` and no other options (no `runScripts`, no `resources`, no `url`); its
  globals installed before Mermaid is imported. `mermaid.initialize({ startOnLoad: false,
securityLevel: 'strict' })` once, outside any per-block `try`. Parse only; nothing renders.
- **Output:** every string from the description passes through one `clean()` that strips C0/C1
  control characters (keeps `\n` and `\t`) and every Bidi_Control character. In CI
  (`GITHUB_ACTIONS=true`) the whole run, from before the first import, is printed between
  `::stop-commands::<crypto.randomUUID()>` and `::<token>::`, so nothing in a description, a parser
  message or third-party output can act as a workflow command, `##[...]` forms included (round 3,
  S1). After the window, one `::error::<f> of <n> Mermaid block(s) do not parse; the log above names
each one` with no description text in it, and the summary line `<n> mermaid block(s), <f> failing`.
- **Exit codes:** 0 all parse (or none); 1 at least one fails; 2 usage or payload error; 3 the
  checker itself crashed (a rejected `main()`, an uncaught exception or an unhandled rejection), so a
  broken install never reads as a broken diagram. `process.exitCode`, never `process.exit()`.
- **Paths:** through `pnpm --dir .github/mermaid-check check --file <path>`, a relative path is read
  from the caller's directory (`INIT_CWD`), not the package's (round 3, C1).

## Supply chain

- **New:** Mermaid 12.3.0 and its tree (~150 packages, ~220 MB), plus `markdown-it` 15.0.3
  (2026-10-16). jsdom is already in the repo (`apps/web/package.json:63`), here pinned to the same
  version. Every package is **installed only by this one job** and by a developer who runs it; no
  other job, deploy or worktree install sees it, the root lockfile does not change, and nothing
  under `apps/` or `packages/` imports it.
- **Minimum age:** `minimumReleaseAge: 10080` in the package's own config applies to every
  resolution there, the first add included (Probes). The root workspace has no such setting; adding
  it there is a separate change (tech-debt row).
- **Build scripts:** none in the tree; pnpm 11 blocks any that appears unless listed, and this
  package lists none. A Mermaid-tree package must never get an `allowBuilds` entry.
- **Dependabot:** jsdom and markdown-it get version PRs with the 7-day cooldown. Mermaid is ignored,
  which also mutes its security PRs; the stand-in is `pnpm audit` in this folder as part of the
  re-probe. The dev tree is not audit-gated anywhere (SECURITY.md).
- **Untrusted input:** a fork's description. The job has `contents: read`, no secrets (a fork's
  `pull_request` run gets none), `persist-credentials: false`, a 5-minute timeout, and parses without
  rendering. GitHub caps a description at 65,536 characters. A fork can rewrite the workflow or the
  script on its own PR; that only makes an advisory check lie, the residual `ci.yml:296-299`
  already accepts.

## Test plan

`check-mermaid.test.sh` (bash, no network), fixtures inline. **Every case asserts the exit code and
the exact summary line**, so an import failure (exit 3, no summary) fails every case.

1. no Mermaid → exit 0, `0 mermaid block(s), 0 failing`;
2. valid flowchart, sequence, ER and gantt → exit 0, `4 …, 0 failing`;
3. the four lessons traps, one block each → exit 1, `4 …, 4 failing`, and each block's document line
   is named. This is the case that fails if the parser accepts everything;
4. a broken block inside a 4-backtick outer fence and inside an HTML comment → exit 0, `0 …`;
5. a block in a block quote, one in a list item, CRLF line endings → found and parsed;
6. a label full of HTML (`<img onerror>`, `<script>`) parses. That no script runs rests on the JSDOM
   options, not on this case (see Mid-build checks);
7. injection: a failing block whose first line and parser message carry `::warning::x`,
   `a ##[error]x`, `%0A::notice::x`, a terminal escape and a bidi override, run with
   `GITHUB_ACTIONS=true` → no stdout line outside the stop-commands window starts with `::` (after
   trimming) other than the script's own, none contains `##[`, and no escape or bidi character
   reaches stdout;
8. `--event`: `"body": null` → exit 0; `{}` → exit 2; a missing file → exit 2;
   `GITHUB_RUN_ATTEMPT=2` → exit 2.

Local: `pnpm --dir .github/mermaid-check install --frozen-lockfile`, then
`pnpm --dir .github/mermaid-check test` and `… check --file docs/architecture.md`.
CI: the workflow's Self-test step on every PR, then the check on this PR's own description (which
carries a diagram).

## Risks / rollback

- **GitHub moves off 12.3.0.** A check that rejects what GitHub renders teaches people to ignore it;
  one that accepts what GitHub rejects misses. Mitigation: the exact pin, the re-probe in lessons,
  and a bump being a PR that re-runs it. An automated drift check is out of scope.
- **jsdom is not a browser.** Parse does not lay out or render; the probes cover the four diagram
  types this repo uses.
- **A second lockfile.** One more `directory` for Dependabot and one more install path, the price of
  keeping ~150 packages out of every other job.
- Rollback: delete the workflow. Nothing else depends on it.

## Alternatives considered

- **A. A step in `ci.yml`'s `quality`.** Rejected: `edited` on all of CI (Decisions).
- **B. Mermaid as a root devDependency** (the first draft). Rejected by four lenses: every install
  in the repo, Vercel's and the Production migrator's included, pays for one advisory job, and its
  self-test cannot run in `guards:test`, which runs before install (`ci.yml:321-328`).
- **C. `npm install mermaid@x jsdom@y` in the job.** Rejected: transitive versions float, no lockfile,
  no minimum age.
- **D. Lint Mermaid in `docs/**/*.md` too.** Worth doing (`docs/architecture.md` carried two broken
  diagrams on main until 2026-12-01). The script's `--file` mode makes it a second step in this
  workflow, triggered on `docs/**` paths. A tech-debt row, not this PR.
- **E. Check comments, via `issue_comment`.** Rejected for CI: such a run attaches to the default
  branch, never to the PR's head. Comments stay with the board's script for now.
- **F. A hand-written CommonMark fence scanner** (the first draft). Rejected after the markdown-it
  probe: block quotes, list items and HTML comments are the cases a scanner gets wrong.
- **G. Read the live body through the API** to defeat a stale re-run. Rejected for a token and a
  network call; refusing a re-run attempt does the same job offline.

## Out-of-scope / deferred

- Mermaid in tracked markdown (alternative D): tech-debt row.
- `minimumReleaseAge` for the root workspace: named in the same row.
- Making the check required (a ruleset change, the maintainer's).
- The board's `tools/check-pr-mermaid.mjs` (outside the repo) still runs Mermaid 11.17.2. The desk
  is told, with the 12.3.0 finding.

## Open questions

None.

## Review-response log (adversarial panel)

> Panel cost: correctness 101k · 4m52s, scope 79k · 2m11s, architecture 98k · 3m00s, reuse 106k ·
> 3m01s, security 114k · 4m59s.
> Models: high-stakes no · every lens: opus (frontmatter).

### Engineering panel (round 1, on the first draft)

| #   | Lens                                       | Critique (short)                                                                                                   | Verdict             | Resolution                                                                                                                |
| --- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | all five                                   | Self-test in `guards:test`, which runs before install (`ci.yml:321-328`): red `quality` on every PR                | **accepted**        | Self-test runs in the new workflow after its own install.                                                                 |
| 2   | Correctness, Reuse, Security               | Copied-script "can fail" case passes on an import crash (bare specifiers do not resolve from a temp dir)           | **accepted**        | Case dropped (scope: case 3 already fails an accept-all parser); exit 3 for a crash; every case asserts the summary line. |
| 3   | Scope, Correctness, Security, Architecture | Root devDependency: ~220 MB in every install, Vercel and the Production migrator included                          | **accepted**        | Own package under `.github/mermaid-check/` (was alternative B). Drops the jsdom catalog move and the `--filter` probe.    |
| 4   | Security                                   | Adding Mermaid bypasses the 7-day age; two caret ranges reach this week's releases                                 | **accepted**        | `minimumReleaseAge: 10080` in the package's config; probed (dompurify 3.5.0, iconify 3.1.7).                              |
| 5   | Security, Reuse                            | Only `::error::` escaped; body text and parser messages can inject workflow commands (`TrimStart`, `##[` anywhere) | **accepted**        | Untrusted output inside a random `stop-commands` window; the one annotation carries no body text; test case 7.            |
| 6   | Scope, Architecture, Security              | `--pr` mode: untested network path, consumer out of scope, strangers' comments printed raw                         | **accepted**        | Dropped. `--file` covers local use; control characters stripped from all output anyway.                                   |
| 7   | Correctness                                | Re-running an old green run masks a newer red                                                                      | **accepted**        | Exit 2 on `GITHUB_RUN_ATTEMPT > 1` (alternative G rejected).                                                              |
| 8   | Correctness                                | Payload without `pull_request` passes as 0 blocks                                                                  | **accepted**        | Exit 2; test case 8.                                                                                                      |
| 9   | Correctness, Security                      | Scanner disagrees with GitHub (block quotes, lists, HTML comments)                                                 | **accepted**        | markdown-it, probed; cases 4-5.                                                                                           |
| 10  | Security                                   | `%%{init}%%` bleeds into the next block                                                                            | **accepted**        | Superseded in round 3 (C2): `parse()` already resets.                                                                     |
| 11  | Security                                   | jsdom and Mermaid options unspecified for hostile HTML                                                             | **accepted**        | Options pinned in the plan; case 6.                                                                                       |
| 12  | Security                                   | Ignoring Mermaid in Dependabot mutes security PRs                                                                  | **accepted**        | Said in the entry; `pnpm audit` in the re-probe as the stand-in.                                                          |
| 13  | Security                                   | Production-job exposure unstated                                                                                   | **accepted**        | Moot under the own package; Supply chain says so.                                                                         |
| 14  | Architecture                               | Workflow lacks header, step names, ci.yml's concurrency form, a stable job name                                    | **accepted**        | All four; job name `pr-mermaid`.                                                                                          |
| 15  | Architecture                               | Script name matches the board's copy and won't fit docs linting                                                    | **accepted**        | `check-mermaid.mjs`.                                                                                                      |
| 16  | Architecture, Scope                        | Tech-debt row and roadmap line missing; contradictions (cooldown, B wording)                                       | **accepted**        | Table rows added; contradictions gone with the rewrite.                                                                   |
| 17  | Reuse                                      | Workflow should call through pnpm, not `node`                                                                      | **accepted**        | `pnpm --dir … check` / `test`.                                                                                            |
| 18  | Reuse                                      | Re-probe procedure in two homes                                                                                    | **accepted**        | Lessons holds it; Dependabot's comment points there.                                                                      |
| 19  | Reuse                                      | ship-pr restates a trap                                                                                            | **accepted**        | Pointer to lessons and the check. The same restatement in `db-migration/SKILL.md:173` is pre-existing and left.           |
| 20  | Reuse                                      | Board copy diverges (11.17.2, regex); retirement undated                                                           | **partly accepted** | The desk is told with the 12.3.0 finding; editing board files is the desk's call, not this PR's.                          |
| 21  | Correctness                                | Install-cost measurement skewed by a cold cache; Vercel uncounted                                                  | **moot**            | No root install change.                                                                                                   |
| 22  | Scope                                      | Defer tilde, indent and unclosed-fence cases                                                                       | **accepted**        | markdown-it owns them; no hand-written cases.                                                                             |
| 23  | Reuse                                      | Extract a shared log-escaping helper (third copy)                                                                  | **rejected**        | No escaping is written: the stop-commands window replaces it, and the one annotation has fixed text.                      |
| 24  | Correctness                                | `--fail-if-no-match` on the filtered install                                                                       | **moot**            | No `--filter`.                                                                                                            |
| —   | NITs                                       | `ci.yml:37` → `:38`; `verify_deps` env does nothing here; timeout 5 min                                            | **accepted**        | Fixed / dropped / set.                                                                                                    |

### Codex general read (round 2, on the build at 64509264; `reviews/codex-922-64509264.md`)

| #   | Sev | Critique (short)                                                                                                                                | Verdict                | Resolution                                                                                                                                                                        |
| --- | --- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X1  | P1  | A re-run's self-test inherits `GITHUB_RUN_ATTEMPT=2` and fails its own `--event` cases; a re-run also shares the group that cancels a newer run | **accepted**           | The self-test exports attempt 1 and unsets `GITHUB_ACTIONS`; the concurrency key carries `run_attempt`. Shown: the suite passes under `GITHUB_RUN_ATTEMPT=2 GITHUB_ACTIONS=true`. |
| X2  | P1  | The info string is compared raw; CommonMark decodes character references (`&#109;ermaid`)                                                       | **accepted**           | `md.utils.unescapeAll` before the first word; fixture added.                                                                                                                      |
| X3  | P1  | `process.exit()` can truncate stdout to a pipe                                                                                                  | **accepted, narrowed** | Node writes to pipes synchronously on Linux, so CI was not affected; on macOS it could be. `process.exitCode` on every path; the process still exits on its own (checked).        |
| X4  | P2  | `"body": 42` exits 3, not 2; an `initialize()` failure would read as a bad diagram                                                              | **accepted**           | Body must be a string or null (exit 2, fixture); `initialize` moved out of the per-block `try`.                                                                                   |
| X5  | P2  | The injection test passes with no resume marker, an optional annotation, ignored stderr, and an escape the parser may not echo                  | **accepted**           | Exactly one ordered stop/resume pair, then the annotation; stderr must be empty; the escape and bidi controls sit in the reported first line beside a sentinel that must survive. |
| X6  | P2  | `clean()` leaves U+061C, U+200E, U+200F                                                                                                         | **accepted**           | Every Bidi_Control character stripped; a directional mark is in the fixture.                                                                                                      |
| X7  | P2  | The docs promise a render verdict; the check only parses                                                                                        | **accepted**           | The workflow header, the script header, the Goal and the PR's title and text say "parse".                                                                                         |

Each new assertion was shown to fail with its guard removed (resume marker, `unescapeAll`, the body
type check, the directional marks: 1 failing check each); the suite is 29 checks.

### Mid-build checks (2026-12-05)

- **"A hostile label runs no script" cannot be asserted from outside jsdom.** A script in jsdom
  would run in the window's context, which has no Node `process` or `require`, so no marker the test
  could observe would ever be set. Case 6 claims only that such a label parses; the no-script
  property rests on the JSDOM options in `check-mermaid.mjs`, which a reviewer reads. The security
  lens's egress probe (round 3) found no request for any of nine kinds of hostile label.
- **The fixtures for block quotes and list items first used a label wrapped wholly in backticks**,
  which is valid Mermaid (a markdown string). The trap is backticks around part of a label; the
  fixtures now use the real traps.
- **The new Dependabot entry groups jsdom and markdown-it minors and patches into one PR**
  (`mermaid-check`, `open-pull-requests-limit: 2`), so this package costs at most one extra PR a week.
- **Each guard was shown to matter.** With each guard removed in place and the self-test re-run, it
  went red, and the original was restored byte for byte before the next: parsing (10 failing checks),
  the window never opened (2), a usage error leaving it open (1), the closing marker (1), the re-run
  refusal (1), `clean()` (3), the payload check (1), the body type check (1), every fence treated as
  Mermaid (2), decoding the info string (1), stripping directional marks (1), reading a relative path
  from the caller (1). A late uncaught exception exits 3 with the window closed (probed).

### Fresh review (round 3, on b07a02e9: correctness and security lenses, Opus)

| #   | Lens        | Critique (short)                                                                                                    | Verdict      | Resolution                                                                                                                                  |
| --- | ----------- | ------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Correctness | `pnpm --dir … check --file <relative>` reads against the package directory, so the lessons command fails            | **accepted** | A relative path resolves against `INIT_CWD` when pnpm runs the `check` script; case 9.                                                      |
| C2  | Correctness | The per-block re-init does nothing (`parse()` resets first); its comment and the log's case 6 are wrong             | **accepted** | Initialised once; comment, Probes bullet and log row 10 corrected.                                                                          |
| C3  | Correctness | The CRLF `replace` is dead (markdown-it normalises line endings)                                                    | **accepted** | Removed; the CRLF case now tests markdown-it end to end.                                                                                    |
| C4  | Correctness | The trap-3 `sed` never matches; its comment misstates it                                                            | **accepted** | Replaced by an assertion that the fixture holds `\"`.                                                                                       |
| C5  | Correctness | Log and PR body drift: no Mid-build section, wrong case numbers, annotation text, `clean()` count                   | **accepted** | Section added (it had been lost to a table re-pad), case numbers and text corrected, PR body updated.                                       |
| C6  | Correctness | An uncaught exception or unhandled rejection exits 1, not 3                                                         | **accepted** | Process handlers set exit 3 and close the window; a late result cannot overwrite it. Probed.                                                |
| C7  | Correctness | Re-run message says only "edit the description"                                                                     | **accepted** | "edit the description or push".                                                                                                             |
| C8  | Correctness | `.github/mermaid-check/**` is not `INERT` in `changed-scopes.mjs`, so a Dependabot bump there runs every scoped job | **deferred** | Cost only; changing the scope guard is its own change. Added to the tech-debt row.                                                          |
| S1  | Security    | Third-party output during parsing, usage and crash output sit outside the window                                    | **accepted** | The window opens before the first import and closes after the last output; case 10 checks a windowed usage error.                           |
| S2  | Security    | The Dependabot entry gives majors 7 days and groups them; transitive age under Dependabot unverified                | **accepted** | Root's cooldowns (majors 14 days) and a minor/patch-only group. Checking the first Dependabot PR's transitive ages is in the tech-debt row. |

### Re-review of the fix commit (dde33dc8, correctness lens, Opus, medium)

Seven of the eight round-3 fixes confirmed (relative paths checked with real pnpm 11.13.1, the
Dependabot group shape valid). Two new P2s, both accepted and fixed:

| #   | Critique (short)                                                                               | Verdict      | Resolution                                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | After a crash, `crash()` closed the window and `main()` went on to print its report outside it | **accepted** | After a crash the window is reopened if needed and never closed; the report is skipped; in CI the crash text goes to stdout, the markers' stream. |
| R2  | The crash handlers had no test                                                                 | **accepted** | Case 11, corrected in the next round: as first written it could not fail on R1 (see below).                                                       |

### Re-review of the crash-path commit (840643f7, correctness lens, Opus, medium)

The R1 fix holds: a mid-run crash prints its text inside the window, skips the report and exits 3,
where the R1 code printed the report outside the window and exited 1. Two findings:

| #   | Critique (short)                                                                                                                                                                                           | Verdict      | Resolution                                                                                                                                                                                                                                                                    |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Case 11 cannot fail on R1: every timer fires after `main()` finishes, so it only tested a crash after the run, and its two failures against the old code came from the crash text's stream, not the window | **accepted** | Case 11a crashes mid-run deterministically: a copy of the script throws from a timer while `main()` waits just before its report. With the R1 bug restored it fails (exit 1, the report outside the window). 11b keeps the after-the-run case and checks only the crash text. |
| Q2  | `crash()` can loop on a closed pipe: the EPIPE from writing the crash text raises another `uncaughtException` (likely older than this commit)                                                              | **accepted** | `crash()` runs once; a second error only keeps exit 3.                                                                                                                                                                                                                        |
