# A pull request can land bundle growth past the budget by naming each row that grew and why

_`PERF-1` (b) follow-up: the per-route client JavaScript budget gets a way to accept growth a
feature needs, without loosening it for every PR. Status: **draft** (§ Review-response log)._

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

Then it pushes. The guard turns that row's `::error::` into a `::warning::` that quotes the line,
and the job passes. A row past the budget with no line still fails, label or not. What the property
"every growth is named in the PR that causes it" gains: the name is checked by CI, not only by a
reviewer, and it appears in the run's annotations and summary next to the measured delta.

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
   row is a warning and the other an error. A line naming a different row does not count, and the
   `(lazy client chunks)` row is attributed like any route.
5. **What counts as a line.** A line, after optional leading spaces and an optional `-`, `*` or `+`
   list marker, is ``Bundle growth `<row>`: <reason>``, the row exactly as the table prints it
   (inside backticks, since `(lazy client chunks)` has spaces), and a reason of at least 20
   characters after trimming. Not counted: a reason shorter than that, the row without backticks, a
   different casing of `Bundle growth`, and any line inside an HTML comment (`<!-- … -->`, which the
   rendered description hides from a reader). A label named anything but exactly
   `bundle-growth-accepted` does not count.
6. **The reason is escaped and bounded.** A reason holding `%`, CR, LF or `|` reaches the annotation
   and the table escaped (the guard's existing `esc`); a reason longer than 300 characters is cut to
   300 with `…`. A reason cannot start a workflow command.
7. **Where the label and body come from, and when they are read.** Both come from the event file the
   runner writes (`GITHUB_EVENT_PATH`, `pull_request.labels[].name` and `pull_request.body`), one
   snapshot for both. They are read only when a row is past the budget: a PR within the budget
   passes as today whatever the event holds, and a run with no event file is unchanged. When a row
   is past the budget and the event cannot be read, or `body` is neither a string nor null, or
   `labels` is not an array of objects with a string `name`: exit 2 (cannot measure, never a pass).
8. **Nothing else moves.** `TOLERANCE_BYTES` is 8192; +8,192 B passes with no event file; the
   `ci-skip-bundle-base` cases, the push mode and the fail-closed cases are unchanged and still
   tested. A push to `main` never reads the event's labels.

## How it works

### The guard (`.github/scripts/check-bundle-size.mjs`)

- `compare` collects the rows past the budget as now. If there are none, nothing new runs.
- Otherwise it calls `readAcceptance(process.env.GITHUB_EVENT_PATH)`, which reads the event JSON
  with the existing `readJson` (so an unreadable file is `CannotMeasure`, exit 2), checks the two
  shapes, and returns `{ labelled, lines }`: whether a label's `name` is exactly
  `bundle-growth-accepted`, and a `Map` of row → reason from the body with HTML comments removed
  first (`<!--` to the next `-->`, or to the end when unclosed). The first line for a row wins.
- Per row past the budget: labelled and a line → a `::warning::` with the reason, and the row is
  marked accepted in the table; otherwise the existing `::error::` text, unchanged so the existing
  cases still match, followed by one hint sentence naming what is missing (the line, the label, or
  both).
- Exit 1 while any row past the budget is not accepted. The status line: `**FAIL**` as now when
  any error remains; `**growth accepted**` when every row past the budget is accepted, naming those
  rows and the count within the budget.
- The literals (`bundle-growth-accepted`, `Bundle growth`, 20, 300) are named constants at the top,
  beside `SKIP_BASE_LABEL`.

### CI (`.github/workflows/ci.yml`)

No step changes: the runner sets `GITHUB_EVENT_PATH` for every step. One comment line above the
"Bundle size" step names the label and points at the script's header. The PR body is never put in
an `env:` value or a `${{ }}` expression, so it never reaches a shell, and an env value cannot hit
the 128 KiB per-string limit a long body could.

### Docs

- The script's header (the one home for the guard's modes): a paragraph for the label, the line's
  form, and what it does not do.
- AGENTS.md → CI checks, the labels list: `bundle-growth-accepted` beside `ci-skip-bundle-base`,
  pointing at the header.
- review-pr → dimension 11: with the label, the reviewer checks each line against the diff (what
  grew, and that the cost is worth it) and reads the deltas in the warnings at the head being
  shipped.
- plan.md's `PERF-1` row: one sentence and a link to this plan. A changelog fragment.

## Files

| File                                                            | Change                                             |
| --------------------------------------------------------------- | -------------------------------------------------- |
| `.github/scripts/check-bundle-size.mjs`                         | `readAcceptance`, the per-row decision, the header |
| `.github/scripts/check-bundle-size.test.sh`                     | the cases in § Acceptance; an event-file helper    |
| `.github/workflows/ci.yml`                                      | one comment line                                   |
| `AGENTS.md`                                                     | the labels list                                    |
| `.claude/skills/review-pr/SKILL.md`                             | dimension 11                                       |
| `docs/plan.md`                                                  | the `PERF-1` row                                   |
| `docs/plans/perf-1-bundle-growth-label.md`                      | this plan                                          |
| `docs/changelog/2026-12-11-chore-perf-1-bundle-growth-label.md` | the fragment                                       |

The `bundle-growth-accepted` label is created on the repository (`gh label create`) when the PR is
ready, so #1023 can use it the moment this merges.

## Risks

- **The label is not a second person's approval.** Every PR here is opened from one account, so
  whoever adds the label is usually the author. What it buys is an explicit act plus a line per
  row that CI checks exists and a reviewer checks is true. A fork PR cannot add a label (it needs
  triage access), so a stranger's PR cannot accept its own growth; it can still edit the guard
  itself, which is the existing trust model for every CI script (SECURITY.md → Supply chain).
- **A line covers its row's whole delta, on every later push.** A line written for +10 KiB still
  accepts the row at +40 KiB after another push. The warning prints the delta on every run, and
  review-pr's dimension 11 reads it at the head being shipped. Tying the line to a number would
  bring back the re-paste churn this guard was built to end; see Alternatives.
- **The label read is from the event, not live.** As with the skip labels, adding the label or
  editing the body changes nothing until a push; a re-run replays the old event (docs/lessons.md →
  GitHub / PRs). The error's hint says "then push".
- **Rollback:** revert the PR. With no label in use the guard behaves exactly as today.

## Alternatives considered

- **A larger tolerance, or a budget per row** (option 2): loosens the gate for every PR; declined
  by the maintainer.
- **Read the body from an `env:` value** (`${{ github.event.pull_request.body }}`): works, but a
  body near GitHub's 65,536-character limit in multibyte text can pass Linux's 128 KiB per-string
  limit and fail the step's exec; the event file has no such limit, and holds the labels too.
- **The line must state the delta** (for example within 1 KiB of the measured one): a line would go
  stale whenever `main` or the PR moves, which is the churn the same-run comparison removed.
- **A cap on accepted growth:** not asked for, and any number would be arbitrary; the warning and
  the review see every delta.

## Out of scope

- Budgeting the total distinct client JS, or growth many PRs add together (the header's "not
  measured" list is unchanged).
- Any change to `ci-skip-bundle-base`.

## Review-response log

_Lenses (AGENTS.md → Review by risk, CI row): correctness; security, because the guard starts
parsing a body any PR author writes and printing it into the run's annotations. Opus. No external
read (this writes nothing to production)._
