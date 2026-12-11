# A pull request can land bundle growth past the budget by naming each row that grew and why

_`PERF-1` (b) follow-up: the per-route client JavaScript budget gets a way to accept growth a
feature needs, without loosening it for every PR. Status: **reviewed** (correctness and security lenses, 2026-12-11; § Review-response log)._

## Where this sits

- **Owning row:** `PERF-1` (b) in [plan.md](../plan.md), the bundle-size guard. Its previous change
  ([perf-1-bundle-guard-vs-main.md](./perf-1-bundle-guard-vs-main.md), 2026-12-11) compares each PR
  with its base's build in the same run. What is measured and the 8 KiB tolerance stay the same.
- **Unblocks** the day page's extras PR (#1023), whose own code grows three rows by 10 to 12 KiB
  each and cannot shrink further (the movement picker is already lazy). Every later feature PR of
  that size is in the same place.
- **Decided by the maintainer (2026-12-11):** option 1 of the board's question: a label owned by
  this lane, read from the PR event like the skip labels; a row's failure becomes a warning only
  when the PR body has one attribution line per grown row; tolerance unchanged. Option 2 (a larger
  tolerance, or a budget per row) was declined: it loosens the gate for every PR.
- _Roadmap alignment (2026-12-11): checked against the private roadmap; nothing to add here. No
  `ID-1` keep-open item is touched._ Roadmap: none moved.

## Goal

Before the same-run comparison, a PR whose growth was intended re-pasted the committed baseline
with an attribution line for its own growth (#983, #996, #1003). The baseline is gone, so that
route is gone too, and the only label left (`ci-skip-bundle-base`) is for a base that does not
build. A feature whose own client code is past 8 KiB on any row now has no way to land.

After this change, such a PR adds the `bundle-growth-accepted` label and writes, in its body, one
line per row past the budget:

```
Bundle growth `/p/[profileId]`: the extras section, its three writes and its copy (about 10 KiB); the day page needs them on first paint.
```

Then it pushes. The guard turns that row's `::error::` into a `::warning::` that quotes the reason,
and the job passes. A row past the budget with no line still fails, label or not. What the property
"every growth is named in the PR that causes it" gains: CI checks that the name exists, and the
reason appears in the run's annotations next to the measured delta. The table and the status line
mark the row accepted; they never print the reason (§ Acceptance 6).

## Acceptance

Each is a case in `.github/scripts/check-bundle-size.test.sh` (`pnpm guards:test`, and CI's
`quality` job).

1. **Label and one line per grown row: pass, with a warning per row.** With the label and a line
   for `/p/[profileId]` grown +8,193 B, exit 0; the log has `::warning::bundle: /p/[profileId]
+8.0 KiB (+8,193 B; 10,600 → 18,793); past the budget +8.0 KiB, accepted under the
bundle-growth-accepted label: <the reason>`; the table's delta cell reads `+8.0 KiB, accepted`;
   the status line starts `Bundle size: **growth accepted**` and never says `**pass**`.
2. **The label alone accepts nothing.** Label, no line for the row: exit 1, and the error says the
   body has no ``Bundle growth `/p/[profileId]`:`` line.
3. **A line alone accepts nothing.** A line, no label: exit 1, and the error says to add the
   `bundle-growth-accepted` label and push.
4. **Each row needs its own line.** Two rows past the budget, one attributed: exit 1; the attributed
   row is a warning and the other an error, and the `**FAIL**` status counts both ("1 row(s) grew past … and are not
   accepted (1 more accepted under the `bundle-growth-accepted` label)"). A line naming a different row does not count, and the
   `(lazy client chunks)` row is attributed like any route.
5. **What counts as a line.** The body is split on CRLF, CR or LF (the web editor stores CRLF). A
   line, after optional spaces or tabs and an optional `-`, `*` or `+` list marker, is
   ``Bundle growth `<row>`: <reason>``: the route name as Next reports it (the table shows it
   escaped), inside backticks since `(lazy client chunks)` has spaces, and a reason holding at least
   20 letters or digits once the characters in 6 are replaced (diff round 1). Not counted: a shorter reason, the row without backticks, another
   casing of `Bundle growth`, and any line inside an HTML comment (`<!--` to the next `-->`, or to
   the end when unclosed; `<!-->` and `<!--->` are empty comments), which the rendered description hides. A line inside a code fence or a
   `<details>` block counts: a reader can open it, and § Docs points the reviewer at the warnings,
   which quote what was accepted. Of several lines for one row, the first that qualifies wins.
6. **The reason is printed only where it is data, only when accepted, and bounded.** The reason
   appears in exactly one place: the row's `::warning::` line, which the runner parses as a
   workflow command from its leading `::`, so the reason after it is the command's message. It is
   printed only when the label is set and the row is accepted, so text from an unlabelled PR never
   reaches the run's output. Every character a person cannot see or that reorders text becomes `?` when
   the line is read (`\p{Cc}`, `\p{Cf}` — bidi marks, overrides and isolates, zero-width
   characters, the BOM, tag characters — `\p{Co}`, `\p{Cs}`, `\p{Cn}`, U+2028, U+2029, and
   every default-ignorable code point, which takes in the Hangul fillers, letters that render
   blank; diff round 1 and its re-check). U+2800 (braille blank) is left as is: it is a symbol,
   so it never counts toward the 20 letters. It is cut to 300 code points (with `…`), so a surrogate pair is never split, `##[` becomes `## [`
   (the runner's older command syntax matches `##[` anywhere in a line), and then the existing
   `esc` (`%`, CR, LF, `|`). The table and the status line name rows and deltas only.
7. **Where the label and body come from, and when they are read.** The label comes from the job's
   event context, like the other labels: `BUNDLE_GROWTH_ACCEPTED: ${{
contains(github.event.pull_request.labels.*.name, 'bundle-growth-accepted') }}`; only `true`
   counts. No step can rewrite it, unlike the event file. The body comes from the event file
   (`GITHUB_EVENT_PATH`, `pull_request.body`), never from an `env:` value or a `${{ }}`
   expression. Both are read only when a row is past the budget: a PR within the budget passes as
   today whatever they hold. Past the budget: an unset `GITHUB_EVENT_PATH` (a local run) is no
   lines, so exit 1 with the existing error and its hint; a path that is set but unreadable, an
   event with no `pull_request` object, or a `body` that is neither a string nor null is exit 2
   (cannot measure, never a pass).
8. **Nothing else moves, and the self-test is sealed.** `TOLERANCE_BYTES` is 8192; +8,192 B passes;
   the `ci-skip-bundle-base` cases, the push mode and the fail-closed cases are unchanged and still
   tested. A push to `main` reads neither the label nor the event. The self-test unsets
   `GITHUB_EVENT_PATH` and `BUNDLE_GROWTH_ACCEPTED` on every case and sets them only from the
   case's own fixture, so CI's real event (a labelled PR, or a push payload with no
   `pull_request`) cannot change a result; one case runs the whole suite's harness under a
   push-shaped and a labelled event file to prove it. A 65,536-line body and a body of repeated
   `<!--` are parsed (each case finishes; the parser is a line split and `indexOf`, no backtracking
   regex).

## How it works

### The guard (`.github/scripts/check-bundle-size.mjs`)

- `compare` collects the rows past the budget as now. If there are none, nothing new runs.
- Otherwise it calls `readAcceptance(eventPath)`, which reads the event JSON with the existing
  `readJson` (an unreadable file is `CannotMeasure`, exit 2), checks the shape, and returns a `Map`
  of row → reason from the body with HTML comments removed first (an `indexOf` loop).
- Per row past the budget: the label and a line → a `::warning::` with the reason, and the row is
  marked accepted in the table; otherwise the existing `::error::` text, unchanged so the existing
  cases still match, followed by one hint sentence naming what is missing (the line, the label, or
  both). The hint never quotes the body.
- Exit 1 while any row past the budget is not accepted. The status line: `**FAIL**` when any error
  remains, counting the rows not accepted and the rows accepted; `**growth accepted**` when every
  row past the budget is accepted, naming those rows with their deltas.
- The literals (`bundle-growth-accepted`, `Bundle growth`, 20, 300) are named constants at the top,
  beside `SKIP_BASE_LABEL`.

### CI (`.github/workflows/ci.yml`)

One `env:` line on the "Bundle size" step, `BUNDLE_GROWTH_ACCEPTED`, beside `SKIP_BUNDLE_BASE` and
built the same way (a boolean from the job's event context), and a comment naming the label. The
runner already sets `GITHUB_EVENT_PATH` for every step. No trigger, permission or action changes.

### Docs

- The script's header (the one home for the guard's modes and exit codes): a paragraph for the
  label, the line's form, where each input comes from, what is printed and where, and that the
  label never goes in `.github/dependabot.yml` (it would accept growth on every bump, with lines
  written by upstream release notes). The **Exit** block: "growth accepted" under 0; "past the
  budget, an unreadable or misshapen event" under 2.
- AGENTS.md → CI checks, the labels sentence: `bundle-growth-accepted` as an acceptance label (it
  skips nothing), read from the event the same way, pointing at the header.
- review-pr → dimension 11: with the label, the reviewer reads the **quoted reasons in the
  warnings at the head being shipped** (not the rendered body, which can hide text), checks each
  against the diff (what grew, and that the cost is worth it), and reads the deltas there.
- plan.md's `PERF-1` row: one sentence and a link to this plan. A changelog fragment.

## Files

| File                                                            | Change                                             |
| --------------------------------------------------------------- | -------------------------------------------------- |
| `.github/scripts/check-bundle-size.mjs`                         | `readAcceptance`, the per-row decision, the header |
| `.github/scripts/check-bundle-size.test.sh`                     | the cases in § Acceptance; an event-file helper    |
| `.github/workflows/ci.yml`                                      | one `env:` line and a comment                      |
| `AGENTS.md`                                                     | the labels sentence                                |
| `.claude/skills/review-pr/SKILL.md`                             | dimension 11                                       |
| `docs/plan.md`                                                  | the `PERF-1` row                                   |
| `docs/plans/perf-1-bundle-growth-label.md`                      | this plan                                          |
| `docs/changelog/2026-12-11-chore-perf-1-bundle-growth-label.md` | the fragment                                       |

The `bundle-growth-accepted` label is created on the repository (`gh label create`) when the PR is
ready, so #1023 can use it the moment this merges.

## Risks

- **The label is not a second person's approval.** Every PR here is opened from one account, so
  whoever adds the label is usually the author. What it buys is an explicit act, a line per row
  that CI checks exists, and a reason a reviewer checks is true. A fork PR's author cannot add a
  label (that needs triage access or more). **Once a maintainer labels a PR, though, whoever
  controls its body and head decides which rows are accepted, on every later push**; the only
  check is dimension 11 at the shipped head. A fork or Dependabot PR can also edit the guard
  itself, which is the existing trust model for every CI script (SECURITY.md → Supply chain).
- **A line covers its row's whole delta, on every later push.** A line written for +10 KiB still
  accepts the row at +40 KiB after another push. The warning prints the delta on every run, and
  dimension 11 reads it at the head being shipped. Tying the line to a number would bring back the
  re-paste churn this guard was built to end; see Alternatives.
- **Both inputs are from the event, not live.** As with the skip labels, adding the label or
  editing the body changes nothing until a push; a re-run replays the old event (docs/lessons.md →
  GitHub / PRs). The error's hint says "then push".
- **Rollback:** revert the PR. With no label in use the guard behaves exactly as today.

## Alternatives considered

- **A larger tolerance, or a budget per row** (option 2): loosens the gate for every PR; declined
  by the maintainer.
- **Read the body from an `env:` value** (`${{ github.event.pull_request.body }}`): works, but a
  body near GitHub's 65,536-character limit in multibyte text can pass Linux's 128 KiB per-string
  limit and fail the step's exec.
- **Read the label from the event file too** (the first draft, "one snapshot for both"): any
  earlier step in the job (an install script, a test, the build) can rewrite that file, while the
  expression context is evaluated by the runner. Same payload, so nothing is gained by the file.
- **The line must state the delta** (for example within 1 KiB of the measured one): a line would go
  stale whenever `main` or the PR moves, which is the churn the same-run comparison removed.
- **A cap on accepted growth:** not asked for, and any number would be arbitrary; the warning and
  the review see every delta.
- **Ignore the label on a PR from a fork:** this repo takes no fork PRs today; the label is a
  maintainer's act either way. Not done.

## Out of scope

- Budgeting the total distinct client JS, or growth many PRs add together (the header's "not
  measured" list is unchanged).
- Any change to `ci-skip-bundle-base`.

## Review-response log

_Lenses (AGENTS.md → Review by risk, CI row): correctness; security, because the guard starts
parsing a body any PR author writes and printing part of it into the run's annotations. Opus. No
external read (this writes nothing to production). One plan round (rule/review-caps: a plan gets
one lens round plus fix-only re-checks)._

### Plan round 1, correctness lens (Opus, 2026-12-11): P0 1 · P1 2 · P2 6

| #    | Finding                                                                                                                                                                                   | Verdict    | Response                                                                                                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0-1 | The self-test's `expect` does not unset `GITHUB_EVENT_PATH`, so CI's real event (a labelled #1023, or main's push payload) would flip existing cases; this PR's own CI would not show it. | holds (P0) | Acceptance 8: every case unsets it and the label variable and sets them from its own fixture; a case runs the harness under a push-shaped and a labelled event. |
| P1-1 | Acceptance 7 said both "no event file is unchanged" and "unreadable event is exit 2".                                                                                                     | holds (P1) | Acceptance 7: an unset path is no lines (exit 1, existing error); a set but unreadable or misshapen one is exit 2.                                              |
| P1-2 | Goal and Acceptance 6 promised the reason in the table and summary; the design prints it only in the annotation.                                                                          | holds (P1) | Resolved toward the annotation only (security P1-1 below): Goal and Acceptance 6 now say the table and status never print the reason.                           |
| P2-1 | CRLF bodies untested.                                                                                                                                                                     | taken      | Acceptance 5 names the split; a CRLF case.                                                                                                                      |
| P2-2 | Code fences not stated.                                                                                                                                                                   | taken      | Acceptance 5: counted, with the reason (the warnings are what the reviewer reads).                                                                              |
| P2-3 | "The row as the table prints it" is wrong: the table escapes.                                                                                                                             | taken      | Acceptance 5 reworded.                                                                                                                                          |
| P2-4 | "First line wins" skips non-qualifying lines.                                                                                                                                             | taken      | "The first that qualifies wins"; a case with a short line before a valid one.                                                                                   |
| P2-5 | The `**FAIL**` status miscounts when one row is accepted.                                                                                                                                 | taken      | Acceptance 4 and § How it works: both counts.                                                                                                                   |
| P2-6 | Docs: the header's Exit block; AGENTS.md calls these skip labels; dimension 11.                                                                                                           | taken      | § Docs.                                                                                                                                                         |

### Plan round 1, security lens (Opus, 2026-12-11): P0 0 · P1 1 · P2 4

| #    | Finding                                                                                                                                                                                                        | Verdict    | Response                                                                                                                                                                                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1-1 | The runner's older `##[` command syntax matches anywhere in a line; a reason in the summary (printed to stdout too) or the table could mask log text or fake an annotation; Markdown injection in the summary. | holds (P1) | Acceptance 6: the reason is printed only in the `::warning::` line, only when accepted; `##[` broken, control and bidi characters replaced, cut to 300; never in the table, status or a hint. |
| P2-1 | The line grammar and comment stripping could be quadratic.                                                                                                                                                     | taken      | Line split and `indexOf`, no `m`-flag regex; the two large-body cases in Acceptance 8.                                                                                                        |
| P2-2 | The event file can be rewritten by any earlier step; the other labels come from the expression context.                                                                                                        | taken      | Acceptance 7: the label is a `${{ contains(…) }}` boolean, as the others are; only the body is read from the file. Alternatives records the first draft.                                      |
| P2-3 | Risks overstated what the label protects on fork and Dependabot PRs.                                                                                                                                           | taken      | Risks reworded; the header says the label never goes in `dependabot.yml`. The fork check is in Alternatives, not done.                                                                        |
| P2-4 | HTML comments are not the only text a reader cannot see (`<details>`).                                                                                                                                         | taken      | Dimension 11 reads the quoted reasons in the warnings, not the rendered body.                                                                                                                 |
| —    | Outside the diff: `quality`'s checkout keeps the token (`persist-credentials` unset) while PR code runs.                                                                                                       | filed      | Tech-Debt (Beta 1) row: "quality's checkout keeps the job token on disk while the PR's code runs".                                                                                            |

### Diff round 1 (Opus, 2026-12-11): correctness P0 0 · P1 1 · P2 6; security P0 0 · P1 0 · P2 1

Verdicts are in the PR's "Diff round 1 — verdicts" comment, each checked against the code before
any fix.

- **Correctness P1-1 (holds):** the ambient-label half of the self-test's seal had no case that
  could fail. A case now sets the ambient label with the case's own line and no `LBL`; removing the
  `-u` turns it red (probed).
- **Security P2-1 and correctness P2-2 (held at P1, raised):** zero-width characters, bidi marks
  and tag characters passed the sanitizer and filled the 20-character minimum, so an accepted
  warning could read blank. That is the warning dimension 11 tells the reviewer to trust. Fixed:
  Acceptance 5 and 6 above, with cases for each character kind and for 25 zero-width spaces alone.
- **P2s fixed as one-line changes:** a CR-only body case, a code-point cut, `<!-->` and `<!--->`
  as empty comments, the list-marker space and bold-prefix cases, and the test's bidi characters
  built from octal bytes.
- **Filed:** "The growth label's comment stripper hides a visible line after `--!>` or an
  inline-code `<!--`" (Tech-Debt (Beta 1)). It fails closed; only the hint misleads.
- **Rejected:** a time bound on the large-body cases (a wall-clock assertion would be flaky on
  shared runners; a quadratic regression at 65,536 lines would take minutes, which the job shows).

### Re-check of the round-1 fix (Opus, 2026-12-11): correctness P0 0 · P1 1 · P2 1; security P0 0 · P1 0 · P2 1

- **Closed:** the ambient-label seal, the `\p{Cf}`-class characters, and every one-line P2 (each
  reverted in a probe copy, each turning its case red).
- **Still open, held at P1 (correctness P1, security P2):** the Hangul fillers (U+3164, U+FFA0,
  U+115F, U+1160) are letters that render blank, so 25 of them passed the minimum and the warning
  read blank. That is the same property the round-1 P1 was held for. Fixed:
  `\p{Default_Ignorable_Code_Point}` joins `INVISIBLE`, with a case for 25 fillers.
- **P2, a one-line fix:** a tab after the colon printed as `?`, because the replace ran before the
  trim. Now trimmed first, with a case.
