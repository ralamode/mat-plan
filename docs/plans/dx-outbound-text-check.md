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

After the build, an agent session posts text through one script, `gh-post.mjs`, which runs both checks on
the exact bytes it then hands to `gh`. The local hook refuses the direct `gh` forms and names the script.

Roadmap alignment (2026-12-18): no `docs/plan.md` or `docs/roadmap.md` row owns this
(`git grep -in "outbound\|pr body\|mermaid" -- docs/plan.md docs/roadmap.md` finds only DX-20, whose
check this reuses). It is ops work from the maintainer's prioritized list (`tech-debt` label). Checked
against the private roadmap; nothing to add here.

## Order

Two build pull requests, because the review's fixes make one too large:

1. **The script** (§1–§3): `gh-post.mjs`, the scan's `--text` mode and the Mermaid checker's changes. Nothing
   sends an agent to the script yet, and no direct `gh` form is refused. It changes no
   code of #1129's; the two meet only in `package.json`, `SECURITY.md` and `lessons.md`, by added lines.
2. **The switch** (§4–§7): the hook branch, the session-start line, `SECURITY.md`'s statement of both, and
   every place that tells an agent how to post (the skills, the pull request template,
   `publish-screenshots.ts`). These move together because the script posts nothing on a machine with no term
   list: a skill that named it in PR 1 would stop posting there before the rule that asks for it exists.

PR 2 needs #1129 on `main`: it extends that hook (`guard-verifiers.mjs`), its argument reader and its
registration, cited here at `4fc806e7`. **PR 2's first step is to re-read those functions on `main`** and
to correct this plan if review changed them. **PR 2 merges only once the term list is in place on every
machine where the maintainer's agents run**; the maintainer confirms that in the pull request, because an
agent session does not read the list. Both PRs change verifier paths, so both carry
`verifier-change` and the maintainer approves and merges them.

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
   prints the term's line number in the list, its class, and each line of the text it is on. **No
   output of the command, from any check or any error, holds the term or the line's text.**
2. The same for a term in a `--title`, in `--body`, and in text piped to `--body-file -`.
3. With a Mermaid block that does not parse, or that sets `fill` without a readable `color`, it posts
   nothing and prints the block's line and the parser's message.
4. With clean text, `gh` receives exactly the bytes that were checked: the file is read once, and a
   change to it after that changes nothing. Text that is not valid UTF-8, or holds a NUL, is refused.
5. **The caller's directory does not change the answer.** Run from another repository, from a linked
   worktree or from a plain folder, the same list is found.
6. A check that cannot run posts nothing: an unreadable or world-readable term list,
   `MAT_PLAN_PII_TERMS` naming a file that is not there, Mermaid's packages missing or out of date, a
   crash, or a machine with **no** term list at all. The message for that last case names the runbook step
   that puts the list in place, and says a person does it in their own terminal.
7. An edit with no body option leaves the description as it was.
8. In a session with the hook, the direct forms in "What the hook refuses" are denied for this
   repository, whatever the posted text itself contains, and the message gives the replacement. The same
   forms naming another repository, calls that post no text (`gh pr edit --add-label`, `gh pr view`)
   and `--help` are untouched. One exception: a GraphQL call names no repository, so the listed
   mutations are refused from any directory, as #1129 already does for its own.
9. `gh-post.mjs` cannot do anything `guard-verifiers.mjs` refuses: an option or verb off its table, or a
   second positional, is an error, so it has no way to merge, approve, or remove a label.

## Design

### 1. `scan-refs.mjs --text`: the term scan, on text from stdin

A third mode beside `--push` and the full scan, so the list, its safety checks and the matching stay in
one place. stdin is JSON, `[{ "where": "title", "text": "…" }, { "where": "body", "text": "…" }]`. It
calls `loadTerms()` and `termsIn()` unchanged.

- **Where the list is.** `--push` finds the main checkout from the caller's directory, which is right for
  a hook git starts inside the repository and wrong here: from another repository it finds no list and
  passes. `--text` starts from **the script's own real path** (`import.meta.url`), with every `GIT_*`
  variable removed, and takes that repository's common directory, so a worktree's copy finds the main
  checkout's list too. If `MAT_PLAN_PII_TERMS` is set and the file is missing, **both** modes exit 2:
  someone who names a list expects it to be read.
- Every match counts, in both classes. The per-blob `allow=` option and the author exception are about
  git objects and do not apply, so a household name that is also a common word is refused here exactly
  as it already is in a commit message.
- Each hit prints `[#<list line>] (<class>) · <where> · lines <n, …>`: every line it is on, found by
  running the term's own expression on the same normalized text and counting line breaks before each
  match. `where` must be one of the two fixed words; anything else is a usage error.
- **Nothing read from stdin is ever printed.** In this mode every unexpected error prints one fixed
  sentence and the error's code, never its message: `JSON.parse` quotes its input.
- "No list" means the file does not exist (`lstat` gives `ENOENT`) and nothing else: a folder that cannot be read, or a dangling link, exits 2.
- Exit codes: 0 clean · 1 found · 2 could not scan · **4 no list** (new, this mode only). 4 stops a post as
  2 does; it is separate so the caller can say how to fix it. `--push` still passes with no list.

### 2. `.github/scripts/gh-post.mjs` (NEW, about 220 lines)

`node <main checkout>/.github/scripts/gh-post.mjs <verb> …`, with `gh`'s own argument names:

| Verb                                  | Options allowed (besides `-R/--repo`)                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `pr create`                           | `--title --body --body-file --base --head --draft --label --milestone --assignee --reviewer`, and their short forms |
| `pr edit <n>`, `issue edit <n>`       | `--title --body --body-file --base` (pr) `--add-label --milestone --add-assignee --add-reviewer` (pr)               |
| `pr comment <n>`, `issue comment <n>` | `--body --body-file --edit-last --create-if-none`                                                                   |
| `pr review <n>`                       | `--comment` or `--request-changes` (one is required), `--body --body-file`                                          |
| `issue create`                        | `--title --body --body-file --label --milestone --assignee`                                                         |
| `comment-edit <comment id>`           | `--body --body-file`; runs `gh api -X PATCH repos/<this repo>/issues/comments/<id> -F body=@-`                      |
| `check`                               | `--title --body --body-file`; runs both checks and posts nothing                                                    |

1. **Arguments.** One options table per verb, read with `node:util`'s `parseArgs` (`strict: true`) after a
   small pass that joins each value option to its value (`--body "- item"` becomes `--body=- item`,
   `-t=x` becomes `--title=x`): `parseArgs` alone refuses a value that starts with `-`. Options `gh`
   accepts more than once (`--label`, `--add-label`, `--assignee`, `--reviewer`) are kept as lists; any
   other repeated option is an error, not "the last one wins".
   - Exactly one positional where the table shows one, none elsewhere, after `--` included: a number
     (`^[1-9][0-9]*$`) or this repository's `/pull/<n>` or `/issues/<n>` URL. A URL becomes the number **plus `-R <this repository>`**, so the caller's directory cannot redirect it; with a URL, a `-R` that names another repository is an error.
   - `--fill`, `--template`, `--editor` and `--web` are unknown on purpose: their text is never seen here.
   - Both of `--body` and `--body-file`, neither where a body is needed, or an empty body: exit 2.
   - A usage error prints fixed text and the verb's allowed options. It never prints what was typed,
     because a badly quoted title arrives as an "unexpected argument". A body file that cannot be read gives fixed text and the error's code.
2. **Read the body once** into memory: the argument, the file, or stdin for `-`. Refuse bytes that are not
   valid UTF-8, or hold a NUL: the checks read text and `gh` sends bytes, and the two must be the same.
3. **The term scan runs first**, with the title and body on **stdin** (never in an argument, where `ps`
   would show them). Only one result continues: exit 0 **with the scan's own clean line**. Everything else stops, with the scan's lines if it printed any: another exit code, a signal, a failed start, or a silent 0. The Mermaid check does not run
   on refused text: its report quotes the source, and its packages have no reason to read it.
   - **Exit 4, no list**, stops with its own message: _"nothing was posted: this machine has no private-term
     list. A person puts it in place, in their own terminal: docs/runbooks.md → "Scan every ref for personal
     data", step 1. Do not create it from an agent session."_
4. **Mermaid.** If any line of the body holds three backticks or three tildes, run `check-mermaid.mjs
--stdin` (§3). Exit 0 **and** its `0 failing` summary line pass. Before that, the installed lockfile
   (`node_modules/.pnpm/lock.yaml`) must equal `pnpm-lock.yaml` byte for byte; absent or different
   stops, with the one install command, main checkout's absolute path included.
5. **Run `gh`** with an argument list built from the parsed values, never from the leftover input, in the
   caller's directory, and return its exit code. **`--body-file -`, with the checked bytes on stdin, is added only
   when a body was given:** on a title-only or label-only edit it would blank the description. A
   title goes as an argument, as `gh` requires, after it has passed.

Its own exit codes: 1 when a check found something, 2 for a usage error or a check that could not run (no list
included), otherwise `gh`'s.

**The Mermaid checker's process is confined.** About 150 packages that until now ran only in a CI job with
no secrets would run under a person's account, beside `gh`'s stored token, env files and the term list.
So the script starts it as `node --permission --allow-fs-read=<mermaid-check folder>/*`, with an
environment of `PATH` alone and a 30-second limit, and the text on stdin. Probed on Node 26: the real checker
parses good blocks and reports a bad one, while reading outside the folder, writing, child processes,
workers and network connections are all `ERR_ACCESS_DENIED`. By Node's documentation (not run here), 22.13 to 24 restrict files but not the
network; a Node without `--permission` fails to start it, which stops the post. CI's `pr-mermaid` job pins Node 22, so **PR 1's first commit is the case that runs the confined checker there**; if it fails, the confinement is redesigned before anything else is built.

The packages are installed once, in the main checkout only:
`pnpm --dir <main checkout>/.github/mermaid-check install --frozen-lockfile` (its own lockfile, no install
scripts, `node_modules` already ignored). That is why the hook's message names the main checkout's copy.

### 3. The repo's Mermaid checker gains the contrast rule and reads stdin

AGENTS.md requires that a `style` or `classDef` that sets `fill` also sets `color` at 4.5:1 or more.
The only check for it is in a maintainer's script outside the repository. That rule moves into
`check-mermaid.mjs`, corrected on the way, and runs after a block parses:

- it asks whether `fill` and `color` are **present**, whatever their value, so `fill:lightyellow` alone
  fails and `fill:#fff,color:black` passes; the old function saw only hex and got both wrong. The values
  `none` and `transparent` are no fill;
- it computes the ratio only when both values are hex;
- it splits statements on `;` as well as on line breaks.

`pr-mermaid` in CI then enforces it too, and nothing needs the outside script any more. No diagram in a
tracked file fails it today. DX-20's checker, not that script, is the one reused: it is in the repository,
has a self-test, pins the packages, and finds fences with a Markdown parser.

`--stdin` is a third source beside `--event` and `--file`, so no copy of the text is written to disk.

### 4. What the hook refuses

A new check in `guard-verifiers.mjs`, called from `checkGh()` **before** its `guarded` verb list and from
`checkApi()` **before** its loop over reasons: both return early for most of these forms today. `--help`
and `-h` are never refused. For this repository only:

- `gh pr create|new`, `gh issue create|new`, `gh pr|issue comment` (except `--delete-last`): always;
- `gh pr|issue edit` with `-t`, `--title`, `-b`, `--body`, `-F` or `--body-file`;
- `gh pr review` with a body option;
- `gh pr|issue close` and `reopen` with `-c` or `--comment` (comment first, then close or reopen);
- `gh pr revert` with `-t`, `-b`, `-F` or their long forms (its default text quotes a title already checked);
- `gh api` writes to `issues…`, `pulls…`, `commits/<sha>/comments` and `comments/<id>` with a field whose last
  segment is `body` or `title` (so `comments[][body]` too), a review dismissal's `message`, or with `--input`, except on `labels`,
  `assignees` and `requested_reviewers`, which carry no text;
- GraphQL: the mutations that create, update or dismiss a pull request, an issue, a comment, a review (`dismissPullRequestReview`) or a review thread go in a **second list, matched as whole words**, so that `updatePullRequest` does not refuse `updatePullRequestBranch`. `GRAPHQL_DENIED` keeps its substring match: `RepositoryRuleset` and `BranchProtectionRule` are fragments that need it.

`gh pr merge` with its own subject or body is **not** refused (Decided, 3); #1129's check on merging a
verifier pull request still applies to it.

**Which repository a call targets must not depend on the text it posts.** At `4fc806e7` the guard takes any
positional holding `github.com/` as the target, does not know that `-c` takes a value on `close`, and finds
`GH_REPO=` anywhere in the command, heredocs included. So a closing comment that links to another project
makes the call look like that project's. Three changes, which #1129's own checks gain too:

- value options are read **per verb** (`-c` has a value on `close` and `reopen` and none on `review`; `-m` has a
  value on `edit` and none on `merge`), in a second pass once the verb is known;
- a URL names the repository only in the one positional that names the pull request or issue;
- `GH_REPO` counts only as an assignment on that call or an earlier `export` in the command, which
  `invocations()` in `guard-main-checkout.mjs` then reports; a value it cannot read counts as ours. #1129 is
  to fix its own `GH_REPO` reading before it merges; PR 2 builds on that and adds only what is left.

The message: _"post this through the checked script: `node <main>/.github/scripts/gh-post.mjs pr comment
5 …` (same options)"_. A form the script has no verb for (an inline review comment, a reply to one, a
revert's text) gets _"there is no checked route for this form: post it as a `pr comment`"_ instead of a
command that does not exist. It is #1129's rule for failures too: once one of these forms is recognized, an
error denies. There is no escape hatch in the command; a person posts from a terminal, where no hook runs.

**Why in that file and not a new hook:** it already resolves which repository a `gh` call targets, reads
`gh`'s options and is registered from the main checkout's copy. A second file would need those ~110 lines
moved to a shared module and one more process on every command. Its header gains a second section, and the
refusal's closing sentence depends on which rule fired. Its comparison with `origin/main` runs only
before a lookup, and a refusal makes none, so it does not cover this branch, the script or the checkers.

### 5. What a refusal tells the agent, and what it must not

The agent wrote the text, so a line number lets it find the term; the term itself is not printed, because
a transcript is another copy (runbooks.md). The message adds: _"reword that line; do not quote the term,
or mention the hit, anywhere"_. An agent could learn a term by trying words one at a time. That is
accepted: the push scan already answers the same question, and the scan protects against a slip.

A term that is a false hit (a common word) is a question for the maintainer, who owns the list. Nothing
in the command overrides it.

### 6. Seeing that the list is missing

On a machine without the list, the push scan passes every push, by design, for contributors, and the script
posts nothing. A session should learn both before its first post, so `session-context.mjs` prints one line at
session start when the list is absent: _"No private term list on this machine: gh-post.mjs will refuse every
post, and pushes are not checked for listed terms (docs/runbooks.md → "Scan every ref for personal data", step
1)"_. It loads `scan-refs.mjs` with a dynamic import inside a `try`: a failure there
costs this one line, not the whole briefing.

**What this means for a contributor.** In a clone whose `origin` is this repository, an agent that runs its
hooks on a machine with no list cannot post to it at all. The person posts from their own terminal, where no hook runs, or writes a
list of their own. It needs at least one real term: the scan treats a list with none as an error. The runbook
says both.

### 7. `publish-screenshots.ts`

Its one `gh pr comment` goes through `gh-post.mjs`. With `--comment`, the `check` verb
runs on the whole comment text (heading, note if there is one, file names; the image addresses do not exist yet)
**before** the script's first write, so a refused text, or a machine with no list, leaves nothing published. Without
`--comment` it prints the text for a person to post, as today. The call keeps the script's environment
without `GH_TOKEN` and `GITHUB_TOKEN`, which it removes on purpose. Its API reads and uploads stay.

## File-by-file changes

| PR  | Path                                                                              | Change | What & why                                                                                                                                                 |
| --- | --------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `.github/scripts/scan-refs.mjs`, `scan-refs.test.sh`                              | EDIT   | `--text` (§1); header and `parseArgs`; `--text` with any other option is an error; a set variable with no file exits 2 in every mode                       |
| 1   | `.github/scripts/gh-post.mjs`, `gh-post.test.sh`                                  | NEW    | §2                                                                                                                                                         |
| 1   | `.github/mermaid-check/check-mermaid.mjs`, its `.test.sh`                         | EDIT   | §3, and one case that runs the real checker through `gh-post.mjs`                                                                                          |
| 1   | `.github/mermaid-check/pnpm-workspace.yaml`                                       | EDIT   | its comment says only the workflow installs these packages; name the main checkout's copy too                                                              |
| 1   | `package.json`                                                                    | EDIT   | `guards:test` gains `gh-post.test.sh`                                                                                                                      |
| 1   | `.github/SECURITY.md` → Supply chain                                              | EDIT   | where Mermaid's packages now run, and what confines them                                                                                                   |
| 1   | `docs/runbooks.md` → "Scan every ref…"                                            | EDIT   | `gh-post.mjs` needs the list too; any phrase that must not be public goes under `[third-party]`, and comes out when it becomes public; the install command |
| 1   | `.github/PULL_REQUEST_TEMPLATE.md`, `ship-pr` (`:167`), `pr-mermaid.yml`'s header | EDIT   | each sentence that says the check misses contrast, or only parses, which §3 makes false; no posting command changes here                                   |
| 1   | `docs/lessons.md` (`:243`), a changelog fragment                                  | EDIT   | the Mermaid entry says where the check now runs, and that it catches contrast                                                                              |
| 2   | `.claude/hooks/guard-verifiers.mjs`, its `.test.sh`                               | EDIT   | §4                                                                                                                                                         |
| 2   | `.claude/hooks/guard-main-checkout.mjs`, `hooks.test.sh`                          | EDIT   | `invocations()` reports a call's `GH_REPO`                                                                                                                 |
| 2   | `.claude/hooks/session-context.mjs`, `hooks.test.sh`                              | EDIT   | §6; `scan-refs.mjs` exports the path rule                                                                                                                  |
| 2   | `ship-pr` (`:155`), `review-pr` (`:274`), the PR template                         | EDIT   | the posting commands they give                                                                                                                             |
| 2   | `apps/web/scripts/publish-screenshots.ts`                                         | EDIT   | §7                                                                                                                                                         |
| 2   | `docs/runbooks.md` → "Scan every ref…"                                            | EDIT   | what a contributor with no list does (§6)                                                                                                                  |
| 2   | `AGENTS.md`                                                                       | EDIT   | "Outbound writes…" names the post check beside the push scan, and that a missing list stops a post but not a push; "Hooks always run" gains one sentence   |
| 2   | `.github/SECURITY.md`, a changelog fragment                                       | EDIT   | the gaps below, beside #1129's residuals                                                                                                                   |

`review-post.sh`, `open-or-comment-issue.sh` and `ci.yml`'s own `gh` calls run in Actions, where there is
no term list and the hook is off. They do not change.

PR 1 is about 250 lines of code and 300 of tests; PR 2 about 150 and 180.

## Test plan

Every case runs with a made-up list and a stub `gh` on `PATH` that records its arguments and stdin. No case
uses a real term or the network. **`gh-post.mjs` has no setting that replaces a check**: a test copies the
script, the scan and a stub checker into a throwaway git repository at their real relative paths, and
breaks the copy. Every "not posted" case asserts the exit code and the reason, not only that the stub was
never called, because a script that fails for any reason also never calls it.

- **`--text`:** a hit in each class; a term split across a line break, reported at its first line; a term on
  lines 3 and 40 names both; a three-letter term inside a longer word does not hit; the output holds
  neither the term nor any other word of the input, with stdin that is not JSON included; no list exits 4; a list in a locked folder and a dangling link exit 2; a list with
  mode 0644 and an unknown `where` exit 2; the variable naming a missing file exits 2 here and with
  `--push`.
- **The caller's directory:** a hit posted from another git repository, from a linked worktree, from a plain
  folder, and with `GIT_DIR` set to another repository, is refused each time. A clean post by URL from another repository reaches the stub with `-R` naming this one.
- **`gh-post`, bytes:** for each verb, the stub's arguments and stdin equal the input (a trailing newline,
  CRLF, non-ASCII and a 60 KB body included); a body that is not UTF-8, holds a NUL or is empty is
  refused. _A file replaced after it is read:_ the copied **scan** rewrites the source file (the checker cannot: its process may not write), the case asserts that the file did change, and the stub `gh` must still receive the first bytes.
- **`gh-post`, arguments:** a title-only, a label-only and a `--base`-only edit pass **no** body option to
  the stub; `--body "- item"`, `-b "---"`, `-t=x`, and `--label A --label B` arrive as `gh` would read them;
  `-- --approve`, `-- --remove-label=verifier-change`, two positionals, a comment id holding `/` or `..`, a repeated `--title`, a URL with a `-R` naming another repository, each option off the table and `pr merge` exit 2; a usage error never prints the
  argument it refused.
- **`gh-post`, checks:** a hit in a title, a body, a file and stdin; a term inside a diagram that does not
  parse either (the term is in no output, and the checker was not started); the scan made to crash, killed by a signal, and exiting 0 in silence;
  Mermaid's packages missing; a different lockfile; a checker that exits 0 without its summary line; the stub's
  own exit code comes back; `check` never calls `gh`.
- **`gh-post`, no list:** a clean comment, a title-only edit and `check` each exit 2, with the stub never called and a
  message that names the runbook step; the same comment with a list in place is posted, so it is the list that
  decides.
- **The check can fail:** two cases in the suite delete the call to the scan, and the call to the checker, from
  the copied script, and assert that the bad text is then posted. They keep the other cases honest.
- **Mermaid:** named `fill` without `color` fails; hex `fill` with a named `color` passes; a pair under
  4.5:1 fails; a `style` after `;` is read; a fence inside a quote and inside a list is found; `--stdin`
  with `--file` is an error. The suite runs in `pr-mermaid.yml`, where the packages are installed, so the
  case that joins `gh-post.mjs` to the real, confined checker is there: one good block and one bad.
- **Hook:** each refused form, spelled long, short, joined (`-Fbody.md`, `--body=x`) and behind `env` and
  `bash -c`; each allowed form in Acceptance 8, **paired with a denied twin** that differs only in the
  part that decides; `-R` naming another repository; a call from another repository's directory; a
  message holding the words `gh pr comment` inside quotes is not refused, and neither is `gh pr merge 5 --squash --match-head-commit <head> --subject … --body …` on an ordinary pull request (its denied twin drops `--match-head-commit`, #1129's rule). Text that names another
  repository stays refused: a closing comment with a link to it, `--comment` the same, a `--body` and a
  heredoc holding `GH_REPO=`. #1129's own cases pass unchanged, plus one for `updateBranchProtectionRule`, which a whole-word match would let through, and one allowed `updatePullRequestBranch`.
- **`publish-screenshots.ts`:** with `--comment`, no list and no note, and with a listed term in a file name, the stub
  `gh` sees no upload and no comment.
- **After PR 2 merges, by hand:** one real comment through the script, and one refused direct `gh pr
comment` in a live session.

## Risks / rollback

- **After PR 2, every session's next direct post is refused once.** The message is the fix: the same options
  after a different command, and the skills give the new command from the same merge. Text already drafted is unaffected.
- **After PR 2, a missing list stops an agent's posts.** Chosen (Decided, 4). The session-start line and the refusal
  both name the fix, a person can always post from a terminal, and PR 2 waits for the list (Order).
- **A crash in the script stops all posting.** Intended for a check, and a person can post from a terminal.
  Rollback is to revert PR 2; the script stays usable.
- **`gh` changes an option.** The table is checked against `gh` 2.96.0. A new option is a usage error, which lists the allowed ones, until it is added.

## Known gaps (written into SECURITY.md)

Best-effort for agents that run this repository's hooks, not a boundary:

- **Other routes out:** `curl` or `node -e` with a token; a script that calls `gh` itself; a tool that reaches
  GitHub without a shell (a connector, a browser); a wrapper the hook's reader does not know (`lockf`,
  `gtimeout`, `retry`); a command built from a variable that holds two words (`X="pr comment"; gh $X`); a
  shell command run by a tool other than `Bash`. The guards are registered for `Bash` only, and whether
  `Monitor` reaches them is _unverified_; PR 2 probes it, and adds the matcher to all the guards if it does not.
- **Public text with no checked route:** label names and descriptions, milestones, releases, the repository
  description, commit comments from `gh` subcommands, discussions, gists. Rare and short; the full
  `pnpm scan:refs` reads labels, milestones and the description afterwards.
- **What the scan cannot see:** images and their file names; a term spelled with HTML entities, zero-width
  characters or look-alike letters, joined by `-`, `_` or `.`, or broken by a quote marker (`>`) at a line
  start. These are the ref scan's own limits.
- **The subject and body given to `gh pr merge`**. They are allowed and not checked, and they are
  permanent on `main`. Without them the squash text is the title, or the single commit's subject, followed by the
  commit messages; the title was checked when it was posted, and the push scan read the messages.
- **A clone of a fork.** The hook reads "this repository" from `origin`, so there a direct post to this one counts as
  another repository's and is not refused.
- **A list that is short, old or filler** counts as a list: the scan cannot tell. And with no list, a push is
  still not checked; only posts stop.
- **Whose copy runs:** nothing compares the script or the checkers with `origin/main`, so a worktree's older
  copy runs if it is the one typed. The message names the main checkout's.
- A session started outside this project; an agent that edits the copy it runs; text a person types on GitHub.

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
and branch names, which the push scan reads. The contents of the term list, which only the maintainer
writes, outside an agent session.

## Decided _(maintainer, 2026-12-18)_

1. **A script plus a refusal**, instead of the one hook the list's row asked for. Yes.
2. **The contrast rule joins the CI check** (§3), so a description that breaks it turns `pr-mermaid` red. Yes;
   the check stays advisory.
3. **Refuse `gh pr merge` with its own subject or body to agents?** No. Seven of about 230 merges used one. It is
   listed under Known gaps.
4. **Does a missing term list block a post?** Yes, with a message that names the runbook step. The plan had
   recommended posting with a warning, because contributors have no list; §6 says what they do instead.

## Review-response log (adversarial panel)

Lenses ([Review by risk](../../AGENTS.md#review-by-risk), "CI, hooks and guards"): correctness (C), and
security (S, B) because the change decides what leaves the machine. Both Opus. No external read is owed.
Both lenses call the choice of a script over a text-reading hook sound.

### Round 1: P0 3 (C1 and B1 are one finding) · P1 11 · P2 18

Each P0 and P1 was checked against the code before the plan changed. "Ran" means reproduced by the author;
"read" means confirmed in the code or in `gh` 2.96.0's help.

| Finding                                                                                        | Verdict      | What changed                                                                                          |
| ---------------------------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------- |
| **C1 = B1, P0.** The list is looked up from the caller's directory, and no list reads as clean | Holds (read) | §1: found from the script's own path; a set variable with no file exits 2; "no list" has its own code |
| **C2, P0.** `--body-file -` on every edit would blank a description on a title or label edit   | Holds (read) | §2 step 5: added only when a body was given; empty bodies refused                                     |
| **C3, P1 = S2, P1.** Text inside a comment decides which repository the hook sees              | Holds (read) | §4: options read per verb, the URL from one positional, `GH_REPO` only as an assignment               |
| **C4, P1 = S3, P1.** Refused forms are missing, unreachable, or have no replacement            | Holds (read) | §4: forms added, called before the early returns, whole-word GraphQL names, `--help` free             |
| **C5, P1.** `parseArgs` refuses a body starting with `-` and keeps only the last `--label`     | Holds (ran)  | §2 step 1: values joined first, lists kept, other repeats refused                                     |
| **C6, P1.** The contrast function sees hex only                                                | Holds (read) | §3: presence of any value; the ratio for hex pairs                                                    |
| **C7, P1 = S1, P1.** The Mermaid report and error messages can print a listed term             | Holds (ran)  | §2 step 3: the scan runs first and stops alone; every error text is fixed                             |
| **C8, P1.** No stated way to inject faults, and no test joins the script to the real checker   | Holds (read) | Test plan: a copied tree, no override, the reason asserted, one joined case, two self-checks          |
| **S4, P1.** Words after `--` pass through to `gh`, past the label guard                        | Holds (ran)  | §2 step 1: one checked positional; arguments built from parsed values                                 |
| **S5, P1.** ~150 packages move from a job with no secrets to a person's account                | Holds (ran)  | §2: started under `node --permission` with `PATH` alone; probed with the real checker                 |

Declined parts: S3 also asked for labels, milestones and releases. They stay out, named under Known gaps:
they are short and rare, and the full scan reads labels and milestones.

All P2s were taken in the text at plan stage: the checker runs on any fence (C-N1, N7); the dynamic import
(C-N2); no temporary file (C-N3, N1); the token handling and the early check of `--note` (C-N4); the gaps
list (C-N5, C-N9, N2); bytes that are not UTF-8 (C-N6, N4); what the comparison with `origin/main` covers
(C-N7, N3); `-m` on a merge (C-N8); the squash text (C-N10, N8); every line of a hit (N5); the install path
and the lockfile comparison (N6).

### Re-check of the fixes: P0 0 · P1 3 · P2 5

Both lenses read only the fixes at `a5e77b65`. Every round 1 finding is closed. The fixes brought in three P1s, all
found by the correctness lens (F); security rated F1 a P2.

| Finding                                                                                              | Verdict      | What changed                                                                           |
| ---------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------- |
| **F1, P1** (security 4, P2). A URL reduced to its number posts to whatever repository `gh` is run in | Holds (read) | §2 step 1: a URL also passes `-R`; a conflicting `-R` is an error                      |
| **F2, P1.** The replaced-file test has the confined checker write a file, which it cannot do         | Holds (ran)  | Test plan: the copied scan rewrites it, and the case asserts the change                |
| **F3, P1.** Whole-word matching over #1129's GraphQL list drops refusals it has today                | Holds (read) | §4: that list keeps its match; the new names go in a second list; one more denied case |

The P2s are taken in the text: only a file that does not exist is "no list" (security 1); only a clean line or exit
4 continues (security 2; exit 4 stops since the maintainer's answer 4); no error prints what was typed (security 3); a dismissal's `message` (security 5); the
confined checker is proven on CI's Node first (F4).

### The maintainer's answers (2026-12-18)

Answers 1 and 2 confirm the plan. Answer 3 takes `gh pr merge` out of §4 and into Known gaps. Answer 4 changes
Acceptance 6, §1, §2, §6, §7 and the no-list tests, and moves every step that sends an agent to the script from PR 1
to PR 2, with the list's presence as PR 2's condition to merge. The rows above stay as they were written.

### Last re-check: P0 0 · P1 0 · P2 6

The correctness lens read F1 to F3's fixes and the answers' edits as one round (`a5e77b65..9e2ab745`). F1, F2 and F3
are closed. The six P2s hold and are taken in the text: the whole comment is checked before an upload, with two
cases (R1); PR 1 corrects every sentence that says CI misses contrast (R2); the contributor paragraph reaches the
runbook in PR 2 (R3); a fork's clone is named as a gap (R4); the allowed merge case is one #1129 allows (R5); "by any
route" is gone, because #1129 refuses a merge through the API (R6).
