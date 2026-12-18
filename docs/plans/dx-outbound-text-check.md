# DX — text an agent posts to a pull request or issue is checked before it is posted

_Ops improvements list, row 6. Plan only: the build waits for #1129 on `main` (see Order)._

## Goal

A pull request description, a title or a comment on this public repository is public the moment it is
posted, and GitHub keeps every earlier version of an edited one. Two checks exist for that text, and
both run too late or by hand:

- **Listed private terms.** `scan-refs.mjs --push` refuses a push whose commits hold a term on the
  maintainer's private list. Nothing reads a description or a comment until someone runs the full
  `pnpm scan:refs` by hand, after it is public.
- **Mermaid that does not parse.** The `pr-mermaid` check (DX-20) reads the description after it is
  posted, and never reads comments.

After this PR, an agent session posts text through one script, `gh-post.mjs`, which runs both checks on
the exact bytes it then hands to `gh`. The local hook refuses the direct `gh` forms and names the script.

Roadmap alignment (2026-12-18): no `docs/plan.md` or `docs/roadmap.md` row owns this
(`git grep -in "outbound\|pr body\|mermaid" -- docs/plan.md docs/roadmap.md` finds only DX-20, whose
check this reuses). It is ops work from the maintainer's prioritized list (`tech-debt` label). Checked
against the private roadmap; nothing to add here.

## Order

#1129 must be on `main` first. This plan extends its hook (`guard-verifiers.mjs`), its argument reader
and its registration, and cites them at `4fc806e7`. **The build's first step is to re-read those
functions on `main`** and to correct this plan if review changed them. Every file below except the docs
is a verifier path, so the build PR carries `verifier-change` and the maintainer approves and merges it.

## Why a script, and not a hook that reads the text

The first idea was one hook that finds the body in the command and checks it. A count of how sessions
really post rules it out (three weeks of local transcripts, shapes only; about 2,850 `gh pr
create|edit|comment` calls):

| How the text reaches `gh`                                 | Calls | What a hook sees before the command runs       |
| --------------------------------------------------------- | ----- | ---------------------------------------------- |
| `--body-file <path>`, the file written in an earlier call | ~630  | the right bytes                                |
| `--body-file "$var"`, written earlier                     | ~530  | the right bytes, if it can expand the variable |
| `--body-file`, the file **written in the same call**      | ~1540 | no file, or the previous version's bytes       |
| stdin, `"$(cat <<…)"`, another expansion                  | ~45   | nothing, unless it runs the shell itself       |
| a literal `--body "…"`                                    | ~180  | the right bytes                                |

More than half are written and posted in one call. A hook would have to refuse those (an extra turn on
most posts) or guess at them (a check that passes on text it never read). The script runs after the
shell has done its work, so every row gives it the same thing: the final bytes. The hook then has one
question to answer, "does this command post text to this repository?", and never reads the text.

## Acceptance

1. `gh-post.mjs pr comment 5 --body-file f` with a listed term in `f` posts nothing, exits 1, and
   prints the term's line number in the list, its class, and the line of the text it is on. It prints
   neither the term nor the line's text.
2. The same for a term in a `--title`, in `--body`, and in text piped to `--body-file -`.
3. With a Mermaid block that does not parse, or that sets `fill` without a readable `color`, it posts
   nothing and prints the block's line and the parser's message.
4. With clean text, `gh` receives exactly the bytes that were checked: the file is read once, and a
   change to it after that changes nothing.
5. A check that cannot run (an unreadable or world-readable term list, Mermaid's packages missing or
   another version, a crash) posts nothing. A machine with **no** term list posts, and says on stderr
   that no term was checked, as the push scan does.
6. In a session with the hook, the direct forms in "What the hook refuses" are denied for this
   repository, and the message gives the replacement command. The same forms naming another repository,
   and calls that post no text (`gh pr edit --add-label`, `gh pr view`), are untouched.
7. `gh-post.mjs` cannot do anything `guard-verifiers.mjs` refuses: an option or verb off its table is an
   error, so it has no way to merge, approve, or remove a label.

## Design

### 1. `scan-refs.mjs --text`: the term scan, on text from stdin

A third mode beside `--push` and the full scan, so the list, its safety checks and the matching stay in
one place. stdin is JSON, `[{ "where": "title", "text": "…" }, { "where": "body", "text": "…" }]`. It
calls `loadTerms()` and `termsIn()` unchanged.

- Every match counts, in both classes. The per-blob `allow=` option and the author exception are about
  git objects and do not apply, so a household name that is also a common word is refused here exactly
  as it already is in a commit message.
- Each hit prints `[#<list line>] (<class>) · <where> · line <n>`, where `n` is found by running the
  term's own expression on the same normalized text and counting line breaks before the match.
  `where` must be one of the two fixed words; anything else is a usage error. Nothing read from stdin
  is ever printed.
- Exit codes as today: 0 clean, or no list (with its existing line) · 1 found · 2 could not scan.

### 2. `.github/scripts/gh-post.mjs` (NEW, about 170 lines)

`node <main checkout>/.github/scripts/gh-post.mjs <verb> …`, with `gh`'s own argument names:

| Verb                                  | Options allowed (besides `-R/--repo`)                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `pr create`                           | `--title --body --body-file --base --head --draft --label --milestone --assignee --reviewer`, and their short forms |
| `pr edit <n>`, `issue edit <n>`       | `--title --body --body-file --base` (pr) `--add-label --milestone --add-assignee`                                   |
| `pr comment <n>`, `issue comment <n>` | `--body --body-file --edit-last --create-if-none`                                                                   |
| `pr review <n>`                       | `--comment` or `--request-changes` (one is required), `--body --body-file`                                          |
| `issue create`                        | `--title --body --body-file --label --milestone --assignee`                                                         |
| `comment-edit <comment id>`           | `--body --body-file`; runs `gh api -X PATCH repos/<this repo>/issues/comments/<id> -F body=@-`                      |

1. Parse with `node:util`'s `parseArgs`, `strict: true`, one options table per verb. An unknown option,
   a missing number, both or neither of `--body` and `--body-file` where a body is needed: exit 2.
   `--fill`, `--template`, `--editor` and `--web` are unknown on purpose: their text is never seen here.
2. Read the body once into memory: the argument, the file, or stdin for `-`.
3. Run `scan-refs.mjs --text` with the title and body on **stdin** (never in an argument, where `ps`
   would show them). Anything but exit 0 stops, with the scan's own lines.
4. If the body has a fence that could be Mermaid (an opening fence whose info string holds `mermaid`, a
   `&` or a backslash, since the checker decodes those), run `.github/mermaid-check/check-mermaid.mjs
--file` on a copy in a fresh private temporary folder, removed in a `finally`. Exit 0 **and** its
   `0 failing` summary line pass. Before that, compare the installed `mermaid` version with the one
   `package.json` pins; absent or different stops with the one install command.
5. Run `gh` with the remaining arguments and `--body-file -`, the checked bytes on its stdin, from the
   caller's directory, and return its exit code. A title goes as an argument, as `gh` requires.

Both checks always run before the stop, so one refusal names every problem.

Mermaid's packages are installed once, in the main checkout only:
`pnpm --dir .github/mermaid-check install --frozen-lockfile` (its own lockfile, no install scripts,
`node_modules` already ignored). That is why the hook's message names the main checkout's copy.

### 3. The repo's Mermaid checker gains the contrast rule

AGENTS.md requires that a `style` or `classDef` that sets `fill` also sets `color` at 4.5:1 or more.
The only check for it is in a maintainer's script outside the repository. Its `contrastProblems()`
moves into `check-mermaid.mjs` and runs after a block parses. `pr-mermaid` in CI then enforces it too,
and nothing needs the outside script any more. DX-20's checker, not that script, is the one reused:
it is in the repository, has a self-test, pins the packages, and finds fences with a Markdown parser.

### 4. What the hook refuses

A branch in `guard-verifiers.mjs`'s `checkGh()`, after `ghRepoIsOurs()`, using its existing argument
reader. For this repository only:

- `gh pr create`, `gh issue create`, `gh pr|issue comment` (except `--delete-last`): always;
- `gh pr|issue edit` with `-t`, `--title`, `-b`, `--body`, `-F` or `--body-file`;
- `gh pr review` with a body option;
- `gh pr|issue close` with `-c` or `--comment` (comment first, then close);
- `gh pr merge` with `-t`, `--subject`, `-b`, `--body`, `-F` or `--body-file`: the squash text is then the
  pull request's title or its one commit, and both were already checked;
- `gh api` writes to `issues…` or `pulls…` with a `body` or `title` field or `--input`;
- GraphQL: the mutations that create or update a pull request, an issue, a comment or a review thread
  join `GRAPHQL_DENIED`.

The message: _"post this through the checked script: `node <main>/.github/scripts/gh-post.mjs pr comment
5 …` (same options)"_. It is #1129's rule for failures too: once one of these forms is recognized, an
error denies. There is no escape hatch in the command; a person posts from a terminal, where no hook runs.

**Why in that file and not a new hook:** it already resolves which repository a `gh` call targets, reads
`gh`'s options, is registered from the main checkout's copy and checks itself against `origin/main`. A
second file would need those ~110 lines moved to a shared module and one more process on every command.
Its header gains a second section, and the refusal's closing sentence depends on which rule fired.

### 5. What a refusal tells the agent, and what it must not

The agent wrote the text, so a line number lets it find the term; the term itself is not printed, because
a transcript is another copy (runbooks.md). The message adds: _"reword that line; do not quote the term,
or mention the hit, anywhere"_. An agent could learn a term by trying words one at a time. That is
accepted: the push scan already answers the same question, and the scan protects against a slip.

A term that is a false hit (a common word) is a question for the maintainer, who owns the list. Nothing
in the command overrides it.

### 6. Seeing that the list is missing

A machine without the list passes every scan, by design, for contributors. On the maintainer's machine
that would be silent. `session-context.mjs` prints one line at session start when the list is absent:
_"No private term list on this machine: pushes and posts are not checked for listed terms"_.

## File-by-file changes

| Path                                                      | Change | What & why                                                                                                                                           |
| --------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/scripts/scan-refs.mjs`                           | EDIT   | `--text` (§1); header and `parseArgs`; `--text` with any other option is an error                                                                    |
| `.github/scripts/scan-refs.test.sh`                       | EDIT   | cases below                                                                                                                                          |
| `.github/scripts/gh-post.mjs`, `gh-post.test.sh`          | NEW    | §2, with a stub `gh` that records its arguments and stdin                                                                                            |
| `.github/mermaid-check/check-mermaid.mjs`, its `.test.sh` | EDIT   | §3                                                                                                                                                   |
| `.claude/hooks/guard-verifiers.mjs`, its `.test.sh`       | EDIT   | §4                                                                                                                                                   |
| `.claude/hooks/session-context.mjs`, `hooks.test.sh`      | EDIT   | §6; `TERMS_FILE` and the path rule imported from `scan-refs.mjs`, which exports `termsPath`                                                          |
| `apps/web/scripts/publish-screenshots.ts`                 | EDIT   | its one `gh pr comment` (`:285`) goes through `gh-post.mjs`, so `--note` is checked; its API reads and uploads stay                                  |
| `package.json`                                            | EDIT   | `guards:test` gains `gh-post.test.sh`                                                                                                                |
| `AGENTS.md`                                               | EDIT   | "Outbound writes…" names the post check beside the push scan; "Hooks always run" gains one sentence                                                  |
| `.github/SECURITY.md`                                     | EDIT   | the gaps below, beside #1129's residuals                                                                                                             |
| `docs/runbooks.md` → "Scan every ref…"                    | EDIT   | the list also serves posts; any phrase that must not be public goes under `[third-party]`, and comes out when it becomes public; the install command |
| `ship-pr` (`:155`), `review-pr` (`:274`), the PR template | EDIT   | the commands they give                                                                                                                               |
| `docs/lessons.md`, a changelog fragment                   | EDIT   | the Mermaid entry says where the check now runs                                                                                                      |

`review-post.sh`, `open-or-comment-issue.sh` and `ci.yml`'s own `gh` calls run in Actions, where there is
no term list and the hook is off. They do not change.

About 280 lines of code and 300 of tests.

## Test plan

Every case runs with a made-up list (`MAT_PLAN_PII_TERMS`) and a stub `gh` on `PATH`. No case uses a real
term or the network.

- **`--text`:** a hit in each class; a term split across a line break, reported at its first line; a
  three-letter term inside a longer word does not hit; a hit on line 3 says 3; the output holds neither
  the term nor any other word of the input; no list passes with its line; a list with mode 0644, bad JSON
  and an unknown `where` exit 2.
- **`gh-post`:** for each verb, the stub's recorded arguments and stdin equal the input bytes (a trailing
  newline, CRLF, non-ASCII and a 60 KB body included); a hit in a title, a body, a file and stdin leaves
  the stub **uncalled**; both problems are reported in one run; each option off the table, `--approve`,
  `--remove-label` and `pr merge` exit 2 with the stub uncalled; the scan made to crash, Mermaid's
  packages missing, and a version mismatch leave it uncalled; the stub's own exit code comes back; the
  temporary folder is gone after a pass, a failure and SIGINT. _A file replaced after it is read:_ the
  stub Mermaid checker rewrites the source file, and the stub `gh` must still receive the first bytes.
- **The check can fail:** with the call to the scan deleted, and with the call to the checker deleted,
  the suite goes red (both probed once, recorded in the PR).
- **Mermaid:** `fill` with no `color`, a pair under 4.5:1, a passing pair, and a colour by name (not
  judged). The suite already runs in `pr-mermaid.yml`. `gh-post.test.sh` uses a stub checker, because
  `quality` does not install Mermaid's packages.
- **Hook:** each refused form, spelled long, short, joined (`-Fbody.md`, `--body=x`) and behind `env` and
  `bash -c`; each allowed form in Acceptance 6; `-R` naming another repository; a call from another
  repository's directory; a message holding the words `gh pr comment` inside quotes is not refused.
- **After the merge, by hand:** one real comment through the script on the build PR, and one refused
  direct `gh pr comment` in a live session.

## Risks / rollback

- **Every lane's next post is refused once.** The message is the fix: the same options after a different
  command. The skills change in the same PR. Text a lane has already drafted is unaffected.
- **A crash in the script stops all posting.** Intended for a check, and a person can post from a terminal.
  Rollback is to revert the hook branch alone; the script stays usable.
- **`gh` changes an option.** The table is checked against `gh` 2.96.0. A new option is an error that names
  itself until it is added.

## Known gaps (written into SECURITY.md)

Best-effort for agents that run this repository's hooks, not a boundary: `curl` or `node -e` with a token,
a script that calls `gh` itself, a session started outside this project, an agent that edits the copy it
runs. Text a person types on GitHub. Images. A term spelled with HTML entities, zero-width characters or
look-alike letters (the ref scan's own limits). A shell command run by a tool other than `Bash`: the guards
are registered for `Bash` only, and whether `Monitor` reaches them is _unverified_; the build probes it,
and adds the matcher to all the guards if it does not.

## Alternatives rejected

- **A hook that reads the text from the command.** See the count above.
- **A hook that rewrites the command** to call the script. It would edit shell text it can only partly
  read, and a person reading the transcript would see one command and get another.
- **A `gh` shim earlier on `PATH`.** It would also catch scripts, but it changes `gh` for every program
  on the machine, the maintainer's terminal included, and lives outside the repository.
- **A CI check on descriptions and comments for terms.** Too late (the text is public), and the list can
  never be in CI.
- **A new term class for phrases that are not personal data.** `[third-party]` already means "must match
  nowhere", which is the rule wanted.

## Out of scope

Secrets in posted text (gitleaks covers commits; a row if wanted). Other repositories. Commit messages
and branch names, which the push scan reads. Creating the term list, which only the maintainer does,
outside an agent session.

## Needs a decision

1. **A script plus a refusal, instead of a hook that reads the text.** The row asked for one hook.
   Recommended: the script, for the count above.
2. **The contrast rule joins the CI check** (§3), so a description that breaks it turns `pr-mermaid` red
   (advisory). Recommended: yes; it replaces the copy kept outside the repository.
3. **`gh pr merge` with its own subject or body is refused to agents** (§4). Recommended: yes; seven of
   about 230 merges used one, and that text is permanent on `main`.

## Review-response log (adversarial panel)

Lenses ([Review by risk](../../AGENTS.md#review-by-risk), "CI, hooks and guards"): correctness, and
security because the change decides what leaves the machine. No external read is owed. One round.
