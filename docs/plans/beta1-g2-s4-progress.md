# Beta 1, gate 2, S4: Progress, and an export that asks first

> **Status: draft, for the panel.** Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Delta 1. Shapes: [F0's plan](./beta1-g2-f0-contract.md), PRs 8 and 10.
> Backlog: `V1-16`. Its link in `plan.md` follows when the PRs that have that file open have landed. No code ships with this plan.

## Goal

Each athlete gets a Progress page of plain numbers: every set of a movement, the best ones, and weigh-ins over time.
The export changes too. An Admin confirms who they are before a download, one download answers one request, a download that
breaks shows as failed, and the file gains a report of which days counted.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs4`.
- **Building starts** with the rest of G2: after the invited family's two weeks and the decision to widen. PR 1 is the exception, below.
- **Next:** X, the drills and measurements.
- _Roadmap alignment (2026-12-24): advances `V1-16`, whose wider charts stay with Insight v1; `CSV-1`'s files do not change; `ID-1`'s six items are
  answered in the log. Checked against the public rows only._

## What `main` has today

Read at `2557a7919`.

- **No chart library, and no Progress page.** `AGENTS.md` and `docs/design.md` name Recharts, but it was never installed.
- **A logged weight does not say what it counts.** No column says total, each hand or each side. G1b's migration 7(b) adds one, and its
  chunk 9 is the first to fill it. Every row before that stays empty for good, and a reader may not guess
  ([chunk 7's plan](./beta1-g1b-chunk-7-migrations.md), D1).
- **Nothing marks a weight as help.** On a machine-assisted pull-up a bigger number is an easier set. Chunk 8's plan lists it as an oddity.
- **A set can be marked as done with a band** (`entry_sets.is_band`), not which band, or whether it helped or resisted.
- **Entries have an index on athlete and day, and one on movement alone.** The second covers every group that uses a library movement.
- **Weigh-ins have one name today, `morning`,** and an empty name means the same. G1b's R6 adds three more.
- **The export** is a `GET` that builds the whole zip in memory (`apps/web/lib/dal/export.ts`), from three files a month. Two screens
  link to it: the foot of the day page and Settings (`components/profiles/export-control.tsx`). The link is the whole request.
- **The two month reads take every live entry,** so a new kind of entry would appear in today's files without anyone deciding it.
- **A line break in a cell throws** (`packages/shared/src/csv/row.ts`), which stops the export.

## The PRs

Eleven, and a twelfth if the measurement asks for an index. The spec's estimate was 8 to 11.

| #   | PR                                              | Holds                                                                                     | Waits for                                                                                                      |
| --- | ----------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | A golden of today's export                      | Every file of an invented athlete, byte for byte, and the zip's hash. A test only         | Nothing. **Merges before G2's first change**                                                                   |
| 2   | Five years of invented history, and the timings | The fixture and the timing run that HP7 and EX4 use, for S3 and S5 too. Decides the index | PR 1                                                                                                           |
| 3   | Reads: which movements, and every set of one    | `movementHistory`, and the list the page starts from                                      | F0 8; PR 2                                                                                                     |
| 4   | The Progress page and a movement's history      | Lane R's first files, its guide, the way in                                               | PR 3; the prototype's yes                                                                                      |
| 5   | The rule for a best, and its read               | `bestsOf`, pure, with vectors; `bests`                                                    | F0 8; G1b's 7(b)                                                                                               |
| 6   | Bests on a movement's page                      |                                                                                           | PRs 4, 5; G1b's chunk 9 in production                                                                          |
| 7   | Weigh-ins: the read                             | `weightSeries`                                                                            | F0 8                                                                                                           |
| 8   | Weigh-ins: the page, its chart and table        | The one chart                                                                             | PRs 4, 7                                                                                                       |
| 9   | The export is built and sent a file at a time   | Same bytes, same link, no whole zip in memory                                             | PR 1                                                                                                           |
| 10  | Migration: export requests                      | `export_requests`, its erasure edges and inventory row                                    | F0 10; the queue                                                                                               |
| 11  | Asking for an export                            | `askForExport`, the confirm step, the release; both links replaced                        | PRs 9, 10 applied; S1's role check inside a transaction; S2's audit and confirm step; the recent sign-in check |
| 12  | The report of days                              | The report's file, one a month                                                            | PR 9; S2's calendar                                                                                            |

**Order.** Three lines that share no file: 3 to 8, 9 to 11, and 12 after 9. Within the first, 3, 5 and 7 are the contract owner's, 4, 6 and 8 are
lane R's. **The report is planned here only by place and by what it waits for;** its columns are settled in its own PR, once S2's calendar read exists.

**PR 1 goes first of all of G2.** A golden cut later could hold a change nobody meant. It needs no shape and no migration, and changes no product file.

## Movement history and bests

### Which sets count

A set is listed when it is live, on a live entry of this athlete, for this movement, and was not skipped. A set that
fell short is listed with what was done. Hiding a set takes it out of both reads, and restoring it puts it back (HP4).

- **Another group's movement answers the existing 404,** and so does a movement this athlete never logged. A hidden or withdrawn one stays readable.
- **No note is read.** Neither query selects one, and a test saves a unique string as a note and looks for it in both answers (LT6).
- **A page ends at the end of a day.** It holds at least 50 sets where there are that many, then the rest of the last day, and the next page starts from a date.
  A cursor inside a day would skip or repeat a set when someone corrects that day between two taps. Within a day the order is the
  spec's, then the set's own number. F0's PR 8 settles the cursor; if it freezes another, the read follows that.

### The page needs a list that the spec does not name

`movementHistory` takes a movement, and nothing says which ones this athlete has. PR 3 adds `movementsLogged(profile)`: public id, name and last day,
newest first. It is a new read, so it is a change to the spec that the contract owner makes in F0's PR 8.

### What a best is

`bestsOf(sets)` lives in `packages/shared/src/progress/bests.ts`, reads no clock and no database, and has a table of vectors that someone other than its
builder approves. One set gives at most one measure:

| The set has                                | Measure   | Compared only with                                                                 |
| ------------------------------------------ | --------- | ---------------------------------------------------------------------------------- |
| A weight, and what it counts               | Heaviest  | The same unit, the same basis, and the same answer to "is it on top of bodyweight" |
| A weight, and nobody said what it counts   | None      | —                                                                                  |
| Reps, no weight                            | Most reps | The same                                                                           |
| A time, no weight                          | Longest   | The same unit                                                                      |
| A distance, no weight                      | Farthest  | The same unit                                                                      |
| A band, or a movement whose weight is help | None      | —                                                                                  |

- **Nothing is converted.** Pounds and kilograms are two groups.
- **More reps or a longer hold counts only when no weight was logged with it,** because the weight would have to match too. A loaded carry has a heaviest, not a farthest.
- **A tie goes to the earliest day,** then to the order within the day.
- **A time says "Longest" and never "fastest" or "best",** since nothing stored says that less is better.
- **Which movements' weight is help is a short list by name** beside the rule, today the one library movement. A group's own movement cannot say it, which the
  page states as a limit. A test holds that each name exists in the library.
- **An earlier weight has no best.** By HP2 an unknown leaves the measure out, and every weight logged before G1b's chunk 9 is unknown. The page says so in
  plain words instead of an empty space, and the sets are all in the history. **Open question 1.**
- **A best stays on Progress (HP8).** A source test allows `bests` to be imported by the Progress route alone, and the day's read has no key for it.

## Weigh-ins

- **Each name is its own series.** An empty name is the morning one. Two names are never joined or averaged.
- **At most a year at a time,** from a range in the address; the route passes the athlete's day, and the read reads no clock.
- **A difference** is the last less the first in the range, shown with both dates, and only when both have one unit. No colour, arrow, average, goal or word of praise.
- **A series with two units in the range has its table and no chart,** with a line saying why.
- **Weights are not on the first Progress screen.** It links to them. They are the most sensitive number here, and a phone is often read over a shoulder.
- Every signed-in adult of the group sees them, as on the day page. Nothing about who may read changes.

## The chart: plain SVG

Assumption 6 asked for a measurement. Recharts 3.11.3 with one line, two axes and a grid, bundled and minified with React left out, is
**390 KiB, or 115 KiB compressed,** and brings ten direct dependencies (measured 2026-12-24 with esbuild, outside the repo; Turbopack's figure will
differ). The budget for growth on a route is 8 KiB.

**So the server draws one SVG,** with no script, no dependency and no inline style, which the production content policy refuses. PR 8 changes the two lines that
name Recharts, in `AGENTS.md` and `docs/design.md`, to say that Insight v1 decides again if a chart must respond to touch. **Open question 2.**

- Axis words are page text beside the drawing, so 200% text enlarges them. The line is at least 3:1 in both themes.
- The table under it is the content, always there, with the same values (HP6). The drawing is hidden from a screen reader, which gets the table.
- The vertical axis states its lowest and highest value and does not start at zero, and the page says that, so a pound does not look like a cliff without a label.

## The export

### PR 9: one file at a time

`buildZip` becomes a wrapper over a generator that takes files one by one. The zip is stored, not compressed, so each file's size and checksum are known once that file is built,
and nothing after it is needed. PR 1's golden must not change.

- **The next month is read when the browser has taken the last one,** so a slow phone holds one file in memory, and no database connection while it waits.
- **Each file is its own read, as today.** A set saved during the download may be in or out. One long transaction would hold a connection for as long as the slowest phone.
- **No length is announced any more,** because it is not known. The browser shows no percentage.
- **A failure ends the connection with an error,** never with a finished zip. The report of it is one fixed message, with no id.
- **An athlete erased or hidden during the download** would make every later read empty, and a short zip that looks whole. So the last step before the zip's index
  checks that the athlete is still there, and otherwise ends in an error.

**Three things are not known, and a preview deployment answers them before PR 11 is built** _(unverified)_: that Next and Vercel pass the
error on, so that Chrome, desktop Safari and an iPhone each show a failed download; how long a download may run there; and
that an iPhone asks for the file only once. If one asks twice, a request that works once breaks it, and EX6 goes back to the spec.

### PRs 10 and 11: asking, then releasing

`export_requests`: a public id, the group, the athlete, the login, the session, when it ends, when it was used, and the client id that makes a repeated ask one row. No key joins
group and athlete. The migration is named `beta1_g2_s4_export_requests`; the queue gives its number, and its own plan gets the database review.

1. **Ask.** `askForExport` takes the athlete. It refuses a Member (`not_owner`) and an old sign-in (`confirm_again`), counts against `EXPORT_RATE_LIMIT`, and stores the
   request and its audit row together. It lasts 10 minutes.
2. **Download.** The `GET` keeps its address and takes the request's id. One transaction, in this order: the membership row `FOR SHARE`, and the role on it; the request, by one
   `UPDATE` that names the id, athlete, login and session and requires it unused and in time by the database's clock; the "released" row. Then the first byte.
3. **Any miss is the one 404 of today,** and leaves the request unused if the role was what failed.

- **The membership comes first** because removal locks it first too. The other order could deadlock against a removal that also deletes the person's requests.
- **Released is final (EX3).** Someone removed a moment later finishes the download they had. Someone removed a moment before gets nothing.
- **The link must never be fetched ahead.** It stays a plain `<a download>`, never Next's link.
- **The id appears in the address, and so in the host's request log.** It is useless once used, after 10 minutes, or in another session.
- **An old tab's link has no id and answers 404** until the page is reloaded. An older build, after a rollback, exports as it does today: owner only, with no confirmation.
- **Both places change together,** the day page's foot and Settings. The first is Today's file, so it takes its turn in that queue.
- **Erased** with the group, the athlete or the login, and purged after 24 hours. **The purge is `PURGE-1`'s scheduler, so PR 11 waits for its first PR as well.**

### PR 12, and files that other slices add

**The PR that first stores something adds its file,** because the spec wants its place in the export before the first row. So S3 adds unplanned work and
activities, S5 item notes, S6 replacements and typed targets. PR 9 gives them one list of file builders to add to. Each of them owes three things:

- **Today's month reads leave the new rows out,** in the same PR, so each entry is in exactly one file and today's files do not change.
- **A formula test** for each column of typed text, through `csvRow` (EX5).
- **An answer for a line break,** which `csvRow` refuses by stopping the export. An item note is the likely one.

**The report** is built from the calendar's own read, a month at a time, so the two cannot disagree by having two rules; EX2 still compares them on every fixture day.
It has its version in its path, holds moves, and leaves out the excusal's reason. It covers a month with no log, which today's files skip, and it is there whether or not counters are hidden, since only an Admin downloads it.

## Data and privacy

| New                                         | Who sees it          | Kept           | Erased with                                       |
| ------------------------------------------- | -------------------- | -------------- | ------------------------------------------------- |
| `export_requests`                           | Nobody               | 24 hours       | The group, the athlete, the login                 |
| The report, in a file on the Admin's device | Whoever has the file | Theirs to keep | Not reachable: the notice says so of any download |

- **Progress stores nothing.** It shows what the group's adults can already see a day at a time, in a form that makes a trend easy to see. That is a new use of
  weigh-ins, so the notice says so before PR 8 ships. **The edit is the privacy lane's.**
- **S1's zones and captures are not in a download until PR 12,** which carries the captures' outcomes. Zones stay in the full copy an adult can ask for. S1's tech-debt row closes there.
- **No name, weight, date or id** goes to a log or an error report from any PR here.

## Tests

| Criterion | Where it is proved                                                                                                                                                                                                                                                                                                                          |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EX1       | PR 1, run on the real reads over PGlite. Its fixture has a program row, an old strength entry with and without its frozen target, a skipped set, kilograms, a band, a worn weight, a check-in, a weigh-in, a hidden row, a formula-like note. Changing any one builder turns it red. A G1b PR that adds a column re-records it and says why |
| HP2, HP3  | `bestsOf`'s vectors: one for each line of the table, each kind of unknown, a tie on two days and in one day                                                                                                                                                                                                                                 |
| HP4       | `db:verify`: correct, hide and restore the best set, reading after each                                                                                                                                                                                                                                                                     |
| HP5, HP6  | Two names on one day; a unit that changes mid-range; the drawing's points equal the table's rows                                                                                                                                                                                                                                            |
| HP7       | PR 2: the server's read, 100 warm runs, 5 ms added to each statement as the ledger's lab does, on Postgres with nine other groups on the same library movements. Its row goes in the ledger as lab context                                                                                                                                  |
| HP7, HP8  | No chart or Progress module in Today's import graph                                                                                                                                                                                                                                                                                         |
| EX2       | PR 12, on every fixture day                                                                                                                                                                                                                                                                                                                 |
| EX3       | `db:concurrency`, both orders, with a mutation that drops the lock                                                                                                                                                                                                                                                                          |
| EX4       | PR 9: a child process exports five years and its peak memory stays under 256 MB; a slow reader never makes it build a second file ahead; a read that throws half-way ends in an error                                                                                                                                                       |
| EX5       | PR 12's columns, with each opening character and its full-width form                                                                                                                                                                                                                                                                        |
| EX6       | Second use, another login, another session, another athlete, 10 minutes later, and two at once                                                                                                                                                                                                                                              |
| GR1, GR10 | Another group's athlete and movement on each new read; a planted request survives no kind of erasure                                                                                                                                                                                                                                        |
| AX1, AX2  | Playwright on the live pages: both themes, 360px, 320px at 200% text, keyboard and focus                                                                                                                                                                                                                                                    |

**The index.** If a read misses 300 ms, or more than half of it is spent on other groups' rows, a migration adds one on athlete, movement and day, for live rows
(`beta1_g2_entries_movement_history`). S5's Last time looks entries up the same way, so **one index serves both,** and whichever slice needs it first names it to the queue.

## What to check again

| When this lands                              | Check                                                                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F0 PR 8                                      | The cursor; the list of movements; that a best carries movement, measure, unit, basis, assistance, date and source as data; that a weigh-in's name is a word, not a label |
| F0 PR 10                                     | The ask's result words; the audit's two event names; that a request names its athlete                                                                                     |
| The Progress prototype                       | The way in from a phone; what the first screen holds; the words for "no best yet"; the range control; the chart at 320px                                                  |
| The export's confirm step, in S2's prototype | Whether the download starts by itself or shows a link, and what a person is told if nothing arrives                                                                       |
| G1b's 7(b) and chunk 9                       | The basis column's name and words; the new weight slots; whether the export's golden was re-recorded                                                                      |
| S2                                           | The calendar read's month; what it shows for today and for days before the start                                                                                          |

## Rollout

Each Progress PR shows itself when it merges, and the way in arrives with PR 4. PR 9 changes no byte and can go back. PR 11 ships its action and its two links together. **To go back:** the previous build.

## Out of scope

Estimated maxes, goals, targets reached, advice and milestones; charts across movements; volume; comparing athletes; the full copy an adult asks for; Last time; the calendar's screen, which is S2's.

## Open questions

1. **Do weights logged before G1b's labels get a best?** HP2 leaves them out, since nobody said whether a number was one dumbbell or two. **Recommended:** follow HP2, and say so on
   the page. The alternative, a separate "not stated" group, would compare two unknowns.
2. **Plain SVG instead of Recharts,** which changes a line of the stack in `AGENTS.md`. **Recommended:** yes.
3. **PR 1 before the rest of G2,** and before the decision to widen. **Recommended:** yes. It is a test, and S1 is the first change it must come before.

## Review-response log
