# Beta 1, gate 2, S4: Progress, and an export that asks first

> **Status: reviewed, and its six questions answered** _(maintainer, 2026-12-24)_; § Decisions has them. Six lenses read it; § Review-response log has each verdict. Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Deltas 1 to 4. Screens: gate 2's prototype, `docs/prototypes/beta-1/g2/feel-first.html` (#1235), signed off _(maintainer, 2026-12-29)_; the earlier page in #1225 is a record. Shapes: [F0's plan](./beta1-g2-f0-contract.md), PRs 8 and 10.
> Backlog: `V1-16`. Its link in `plan.md` follows when the PRs that have that file open have landed. No code ships with this plan.

## Goal

Each athlete gets a Progress page of plain numbers: every set of a movement, the best ones, and weigh-ins over time.
The export changes too. An Admin confirms who they are before a download, one download answers one request, a download that
breaks shows as failed, and the file gains a report of which days counted.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs4`.
- **Building starts** with the rest of G2, now that gate 2's prototype has its yes _(maintainer, 2026-12-29)_. PR 1 is the exception, below.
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

Fourteen, and one more if the measurement asks for an index: the 14 to 15 of the spec's Delta 3, item 7. The spec's first estimate was 8 to 11. The extra three are the test that must come first, the purge, and asking once about an unlikely number (PR 14).

| #   | PR                                               | Holds                                                                                                            | Waits for                                                                                                                                                                                                  |
| --- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A golden of today's export                       | Every file of an invented athlete, byte for byte, and the zip's hash. A test only                                | Nothing. **Merges before G2's first change**                                                                                                                                                               |
| 2   | Five years of invented history, and a timing run | The fixture and the harness, for S3 and S5 too. No read yet                                                      | PR 1                                                                                                                                                                                                       |
| 3   | Reads: which movements, and every set of one     | `movementHistory`, and the list the page starts from. Times both, and decides the index                          | F0 8; PR 2                                                                                                                                                                                                 |
| 4   | The Progress page and a movement's history       | Lane R's first files, its guide, the way in, the streak's two numbers                                            | PR 3; S1's `streakFor`                                                                                                                                                                                     |
| 5   | The rule for a best, and its read                | `bestsOf`, pure, with vectors; `bests`, timed                                                                    | F0 8; PR 2; G1b's 7(b), 7(c), its reviewed movement map, and its Delta on weights that say nothing                                                                                                         |
| 6   | Bests on a movement's page                       |                                                                                                                  | PRs 4, 5, 14; G1b's chunk 9 in production                                                                                                                                                                  |
| 7   | Weigh-ins: the read                              | `weightSeries`, timed                                                                                            | F0 8; PR 2                                                                                                                                                                                                 |
| 8   | Weigh-ins: the page, its chart and table         | The one chart                                                                                                    | PRs 4, 7; the prototype's yes; **the notice**                                                                                                                                                              |
| 9   | The export is built and sent a file at a time    | Same bytes, same link, no whole zip in memory                                                                    | PRs 1, 2; **the three answers from a preview**, below                                                                                                                                                      |
| 10  | Migration: export requests                       | `export_requests`, its erasure edges and inventory row                                                           | F0 10; the queue                                                                                                                                                                                           |
| 11  | The purge of export requests                     | One more delete on the purge's scheduled run and its pinned list                                                 | PR 10 applied; the scheduler (see The purge, below)                                                                                                                                                        |
| 12  | Asking for an export                             | `askForExport`, the export page, the release; both links replaced                                                | PRs 9, 11; S1's role check inside a transaction; S2's audit and confirm step; the recent sign-in check; its own drawn page, UX pass and yes, since gate 2's prototype draws no export page; **the notice** |
| 13  | The report of days                               | The report's file, one a month                                                                                   | PR 9; S2's calendar; its own columns reviewed; **the notice**                                                                                                                                              |
| 14  | An unlikely number is asked about once           | Its numbers beside `FAR_WEIGHT`, the pure check and its table; the ask on every screen where a set is typed. LG8 | S5's PRs 1 and 2 (last time's); its own UX pass before it is built. **Merges before PR 6**                                                                                                                 |

**Order.** Three lines that share no file: 3 to 8, 9 to 12, and 13 after 9. PR 14 shares no file with them and merges before PR 6, so no best is on a screen before a typing slip is asked about (the spec's Delta 3, item 4). Within the first, 3, 5 and 7 are the contract owner's, 4, 6 and 8 are
lane R's. **The report is planned here only by place and by what it waits for.** Its columns come in its own PR's plan, with a privacy pass before code.

**PR 1 goes first of all of G2.** A golden cut later could hold a change nobody meant. It needs no shape and no migration, and changes no product file.

## Movement history and bests

### Which sets count

A set is listed when it is live, on a live entry of this athlete, for this movement, and was not skipped. A set that
fell short is listed, and says so. Hiding a set takes it out of both reads, and restoring it puts it back (HP4).

- **Another group's movement answers the existing 404,** and so does one this athlete never logged. The movement's name is read only after that is settled.
  If every set of a movement is hidden, its page says there is nothing to show.
- **No Progress read selects a note.** Each returns named fields only.
- **50 sets a page, with the spec's cursor:** date, session, item, then the set's number, each side's ties broken by id. The number is the one the
  prescription gave where there is one. Entries with no session come last in their day. A correction never moves a set in this order.
- **Paging follows History's rule (AX6):** Show older keeps what is on the page, focus goes to the first new set, and coming back returns to the same place. A page can end inside a day; the rest then joins that day's heading, not a second one.
  At the end, a line saying so takes the button's place.
- **Sets are a list under each day's heading, and the heading links to that day,** where a typing mistake can be corrected.

### The page needs a list that the spec does not name

`movementHistory` takes a movement, and nothing says which ones this athlete has. PR 3 adds `movementsLogged(profile)`: public id, name and last day, by name as the signed-off prototype lists them, 50 at a time, with a search by name. The answer carries the total. The page shows six, then "Show all" with the total; past 50, the rest come a page at a time. It is a new read, so it is a change to the spec that the contract owner makes in F0's
PR 8. An athlete with weigh-ins and no sets still gets the link to weigh-ins.

### What a best is

`bestsOf(sets)` lives in `packages/shared/src/progress/bests.ts`, reads no clock and no database, and has a table of vectors that someone other than its
builder approves. The first line that fits decides, so each set gives one measure or none:

| #   | The set                                                                    | Measure                    | Compared only with                                                                            |
| --- | -------------------------------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------- |
| 1   | Has a band; or its movement is on the list where help is given             | None: help; or used a band |                                                                                               |
| 2   | Has two weights, such as a bar and a vest                                  | None: two weights          |                                                                                               |
| 3   | Has one weight, and it says what it counts                                 | Heaviest                   | The same unit, basis, kind (built in, or added and how), and answer to "on top of bodyweight" |
| 4   | Has one weight that does not say                                           | None: unlabelled           |                                                                                               |
| 5   | Reps, and nothing else                                                     | Most reps                  | The same                                                                                      |
| 6   | A time and nothing else, on a movement the map calls a static hold         | Longest                    | The same unit                                                                                 |
| 7   | A distance and nothing else                                                | Farthest                   | The same unit                                                                                 |
| 8   | Anything else: a run or sprint's time, reps to a height, a machine's count | None                       |                                                                                               |

- **A set that fits both reasons in line 1 is counted once, as help.**
- **A weight of zero is no weight.** Twelve pull-ups with a zero typed are twelve reps.
- **A best is the whole set:** its weight, reps, time or distance, whether it fell short, its date, and a link to its day. "185 lb × 1, fell short" and never
  "185 lb" alone, because a bare number invites someone to load it for eight.
- **What was left out is part of the answer:** how many sets, and why. The page says it beside the best, not only when there is none, in the signed-off prototype's words: "41 sets are left out: nobody recorded whether the weight was in each hand or in total." Without it the page would call 95 the heaviest above a history that holds 135.
- **Unlabelled weights are not only old ones.** G1b stores no basis for an added weight held or not labelled, nor on an item that has none
  ([chunk 7's plan](./beta1-g1b-chunk-7-migrations.md), D1). By HP2 they stay out. **Decision 1.**
- **Longest is only for holds.** The library times sprints and shuttle runs too, where the longest is the worst. A group's own movement has no class, so no Longest. Nor have stretches and other timed skills, and the page says that.
- **The list where help is given** names the library's one machine-assisted and four band-assisted movements, and a test holds that each exists. A group's own
  movement with "assist" in its name is treated the same. One that helps and does not say so is a limit the page states.
- **Nothing is converted.** At the heaviest weight, the most reps wins. A tie on both goes to the earliest day, then to the order within the day. The group logged most recently comes first.
- **A best stays on Progress (HP8).** A source test lets the Progress route alone import `bests` or `bestsOf`, and the day's read has no key for either.

### PR 14: asking once about an unlikely number

A typing slip, 80 reps for 8, would otherwise become a best. The spec's Delta 3, item 4 and LG8 settle the rule; this is where it is built.

- **When it asks:** the reps or seconds typed for a set are more than 3 times its target, or, with no target, more than 3 times last time's.
  A target given as a range is read at its top. Last time's is the most that S5's Last time shows for that item, in the same measure: its detail (S5's PR 2), not only the summary.
  Exactly 3 times, or a set with neither to compare with, saves without asking.
- **A soft note, like the far-weight one.** The screen asks once; kept, the number saves as typed and can be a best; changed, the new number is
  judged afresh. The server never refuses a set for it and stores no mark. The once lives in the open form's state: nothing goes to browser storage, and no flag is sent with the set. Its numbers (3 times, for each comparison) go beside `FAR_WEIGHT` in
  `packages/shared/src/soft-notes.ts`, pinned by literal in its test, and the check is a pure function with a table test in `packages/shared`.
- **Every screen where a set is typed:** a logged set, a correction, and a forgotten set once S3's adding step ships. A correction does not ask about a
  number the person did not change. A screen that lands after PR 14 uses the same check, and its own plan says so.
- **Not before:** a set saved before PR 14, or from a page opened before it, is not asked about, and correcting it corrects its best (HP4).
- The screen change has its UX pass before it is built, and lane L's end-to-end tests for LG8 pass on the live page (the spec's lane L).

## Weigh-ins

- **Each name is its own series.** An empty name is the morning one. Two names are never joined or averaged.
- **The read returns live weigh-ins only:** day, value, unit and name. Weigh-ins carry notes, and those are never selected.
- **Two ranges and no date fields:** 3 months and 1 year, as links, each with older and newer. The one in use is marked as current, and a tap announces the new range and how many readings it holds. The address holds the range; the data layer checks it and answers
  a bad one with the first range. The route passes the athlete's day, and the read reads no clock. A free range would let someone pick the start of a cut and read off the total.
- **No difference between two ends is shown.** HP5 says when one may be, not that one must. The day page has the plain change since the last weigh-in. So none is shown, to anyone: **decision 4.**
- **No goal, average, arrow, colour or praise,** and every line on the page, the chart's words included, joins G1's L17 test, which holds a 13–17's weigh-in lines
  to a list of words.
- **One unit to a chart: the last weigh-in's.** The table has them all, and a line under the chart says how many weigh-ins are only in the table. One with a single reading has no chart. An empty one links to the last that holds something.
- **Weights are not on the first Progress screen.** It links to them. They are the most sensitive number here, and a phone is often read over a shoulder.
- **Every signed-in adult of the group sees them,** as on the day page. `V1-16` calls this trend "parent-gated", and that row changes: **decision 5.**

## The chart: plain SVG

Assumption 6 asked for a measurement. Recharts 3.11.3 with one line, two axes and a grid, bundled and minified with React left out, is
**390 KiB, or 115 KiB compressed,** and brings ten direct dependencies (measured 2026-12-24 with esbuild, outside the repo; Turbopack's figure will
differ). The budget for growth on a route is 8 KiB.

**So the server draws one SVG,** with no script, no dependency and no inline style, which the production content policy refuses. PR 8 changes the two lines that
name Recharts, in `AGENTS.md` and `docs/design.md`, to say that Insight v1 decides again if a chart must respond to touch. **Decision 2.**

- Each reading is a dot, joined by a line. Its colour is pinned by a test at 3:1 or more in both themes, since only one of the five chart tokens passes in both, and it shows in forced colours.
- Axis words are page text beside the drawing, so 200% text enlarges them. The heading names the series and the range.
- **The table is in view with its newest five rows** (HP6), for each series, and the rest are one labelled tap away: "Show all 365". All open, a year of mornings would push the next series some 17 phone screens down. Its columns are the day, the weight, and "From the one before", the difference from the weigh-in just before, in plain words. That is not a change over the range (HP5). At 320px and 200% text a row is wider than the screen (about 350px against 288), so there it stacks, and stacked rows keep their table roles and each value its label. To a screen reader the drawing is one image, whose label gives the dates, how many weigh-ins, and that the numbers are in the table below.
- **The axis has a smallest span,** a named constant the prototype settles, so a pound of ordinary change does not fill the whole height. Its ends are labelled.
- The drawing is JSX elements with numbers in them, never markup built from text. `SECURITY.md` lists SVG as absent, and PR 8 updates that line.

## The export

### PR 9: one file at a time

`buildZip` becomes a wrapper over a generator that takes files one by one. The zip is stored, not compressed, so each file's size and checksum are known once that file is built,
and nothing after it is needed. PR 1's golden must not change.

- **Every refusal comes before the first header.** The session, athlete, role and list of months are settled first, so a Member's 404 stays byte for byte today's.
- **The next month is read when the browser has taken the last one,** so a slow phone holds one file in memory, and no database connection while it waits.
  A cancelled download stops the reads.
- **Each file is its own read, as today.** A set saved during the download may be in or out. One long transaction would hold a connection for as long as the slowest phone.
- **Every read checks that the athlete is still there,** by the scope settled at the start. One erased half-way ends the download in an error, never in a short zip that looks whole. An archived athlete still exports, as the notice promises.
- **No length is announced any more,** because it is not known. The browser shows no percentage.
- **A failure ends the connection with an error,** never with a finished zip. The report of it is one fixed message, with no id.

**Three things are not known, and PR 9 does not merge until its preview answers them** _(unverified)_. Today a failure is an error page with no file; after PR 9 it might be a
broken file that looks finished, perhaps kept as the full record before an athlete is erased.

1. Do Next and Vercel pass the error on, so that Chrome and Firefox on Android, desktop Safari, an iPhone and its home-screen app each show a failed download?
2. How long may a download run there?
3. Does any of them ask for the file twice, look at it first, or resume part of it?

A happy download answers none of the first. The branch carries a throw at a set month while its preview is tested, removed before the merge, and the PR records what each browser showed.
For the second and third, the preview also runs a deliberately slow download and logs the method and `Range` of every request each browser sends.

If a browser hides the failure, PR 9 stops and EX4 goes back to the spec. If one asks twice, a request that works once breaks it, and EX6 does.

### PRs 10 to 12: asking, then releasing

`export_requests`: a public id, the group, the athlete, the login, **a digest of the sign-in session's id, never null**, when it ends, when it was used, and the client id that makes a repeated ask one
row. No key joins group and athlete. The migration is named `beta1_g2_s4_export_requests`; the queue gives its number, and its own plan gets the database review.
Nothing reads the session's id today, so PR 12 adds one reader beside `getCurrentUser`, and the ask refuses when there is none. The test bypass supplies a different one for each session.

1. **Ask.** `askForExport` takes the athlete. It refuses a Member (`not_owner`) and an old sign-in (`confirm_again`), counts against `EXPORT_RATE_LIMIT`, and stores the
   request and its audit row together. A repeat matches on login and session as well as client id. It lasts 10 minutes, and a login has at most five open.
2. **Look, without a lock.** The `GET` keeps its address and takes the request's id. It refuses a prefetch and any navigation that a browser marks as from another site. Then it reads the request plainly, for the same login, session, group and athlete, unused and in time;
   a miss answers 404 there, so nobody can hold a lock by repeating a dead link.
3. **Release, in one transaction and this order:** the membership row by group and login, `FOR SHARE`, and the role on it; the athlete, `FOR KEY SHARE`, live and of that group; the request, by one `UPDATE` that names the id, group,
   athlete, login and session and requires it unused and in time by `clock_timestamp()`; the "released" row. Then the first byte.

- **Any miss is the one 404 of today.** A failed role also uses the request up, with no "released" row, so someone just demoted cannot hold up the change to their membership by repeating their open links.
- **`HEAD` never releases.** Next answers `HEAD` by running `GET` unless the route has its own, so a download manager's look would use the request up with no byte sent. PR 12 adds one that opens no transaction.
- **The order is membership, athlete, request,** because removal and an athlete's erasure lock in that order too. A whole group's erasure takes athletes before
  memberships, so it can still deadlock with a release. Postgres ends one of them: a release then sends no byte, and an erasure is run again, as its guide says.
- **Released is final (EX3).** Someone removed a moment later finishes the download they had. Someone removed a moment before gets nothing.
- **The link must never be fetched ahead.** It stays a plain `<a download>`, never Next's link.
- **The id appears in the address, and so in the host's request log,** which the inventory's line on those logs then says. It is useless once used, after 10 minutes, or in another session.
- **`SECURITY.md` says today that the export only reads.** PR 12 changes those lines, and records why a `GET` may write here: the id is the token, and the checks above.

**One export page for each athlete, and both of today's links go to it.** A page gives the trip to sign in an address to come back to, keeps the confirm step out of Today, and has somewhere to
stand after the tap, when the browser tells the page nothing. The spec's "step inside the sheet already open" (AX3) has no sheet here, so this is a reading of it that S2's owner confirms. The page holds, in every case:

- **Before:** what the file is, and "sign in again first" when the sign-in is too old, before the person confirms rather than after. The no-history sentence stays.
- **After asking:** a real link with the athlete's name, and focus on it. Nothing starts by script. Beside it, always: it works once, for 10 minutes; the app cannot tell whether the file arrived; open it to check.
- **Ask again** is always there and makes a new request with a new client id. It takes the link's place when the 10 minutes pass, which is announced; focus moves to it if it was on the link, and the time is checked again when the tab comes back into view.
- **Each refusal in words, announced:** not an Admin, sign in again, too many.

The request's id is in the download's address only, never the page's.

**An old tab's link has no id and answers 404** until the page is reloaded. **Going back past PR 12 brings back a download with no confirmation, no single use and no record of it,** so PR 12 is fixed forward. **Decision 6.**

**The purge.** `PURGE-1`'s own job deletes nothing, so PR 11 adds this delete to the purge's scheduled run, on its pinned list. S3 builds that run, unless `PURGE-1` has (the spec's Delta 3, item 6). **It takes rows more than one hour old,** so a request is gone within 25 hours when every daily run succeeds; a request is dead after 10 minutes anyway. The spec says 25 (Delta 4, item 4), and F0's PR 10 carries it. The notice says 25 before the first request is stored. No request is stored until this runs in production.

### PR 13, and files that other slices add

**The PR that first stores something adds its file,** because the spec wants its place in the export before the first row. So S3 adds unplanned work and
activities, S5 item notes, S6 replacements (practices, and those taken off or put back, included) and typed targets. A practice stays in the activities file with its "completed" tick, whether or not it stands in for a workout; the replacements file only names it. PR 9 gives them one list of file builders to add to. Each of them owes four things:

- **Today's month reads leave the new rows out,** in the same PR, so each entry is in exactly one file and today's files do not change.
- **One such row in the golden's fixture,** with today's bytes unchanged. Without it, nothing would notice a leak.
- **A formula test** for each column of typed text, through `csvRow` (EX5).
- **An answer for a line break,** which `csvRow` refuses by stopping the export. An item note is the likely one.

**The report** is built from the calendar's own read, a month at a time, so the two cannot disagree by having two rules; EX2 still compares them on every fixture day.
It has its version in its path. It covers a month with no log, which today's files skip, and it is there whether or not counters are hidden, since only an Admin downloads it.
**It never holds** an excusal's reason, a note, a login, or who did something. It does hold moves, days excused, the names of workouts as they were, and the targets as written.

## Data and privacy

| New                                         | Who sees it          | Kept                                    | Erased with                                       |
| ------------------------------------------- | -------------------- | --------------------------------------- | ------------------------------------------------- |
| `export_requests`                           | Nobody               | 25 hours, when every daily run succeeds | The group, the athlete, the login                 |
| The report, in a file on the Admin's device | Whoever has the file | Theirs to keep                          | Not reachable: the notice says so of any download |

**D22: the words come before the storage or the new use.** All of these edits are the privacy lane's to write. The notice is on `main` before the PR that needs it. The inventory changes in that PR, so it never describes what is not there:

| PR     | Inventory                                               | Notice                                                                                                                |
| ------ | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 4, 6   | Who can read what: the new page                         | None: the same sets, to the same people                                                                               |
| 8      | The same, for weigh-ins                                 | A year of weigh-ins can be seen at once, by every adult of the group, and by anyone holding a phone that is signed in |
| 10, 11 | The table, the session's digest, its clock              | With PR 12                                                                                                            |
| 12     | Request logs hold a one-use id; the export's audit rows | Getting your data out; how long we keep it                                                                            |
| 13     | What an export holds; no longer "no export reads moves" | What the download contains                                                                                            |
| 14     | None: it stores nothing                                 | None                                                                                                                  |

- **Progress stores nothing.** It shows what the group's adults can already see a day at a time, in a form that makes a trend easy to see.
- **S1's zones and captures are in no download until PR 13,** which carries the captures' outcomes. Zones stay in the full copy an adult can ask for. S1's plan says it adds a tech-debt row
  holding S4 to this; it is not on `main` yet, and PR 13 closes it.
- **No name, weight, date or id** goes to an error report or an application log from any PR here.
- **The invented athlete is generated from a seed,** never made from a real export.

## Tests

| Criterion | Where it is proved                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EX1       | PR 1, in the app's case-table runner, calling the real `buildExportZip` over PGlite, so that `lib/dal/export.ts` itself is under test. Its fixture has a program row, an old strength entry with and without its frozen target, a skipped movement, a set that fell short, kilograms, a band, a worn weight, a check-in, a weigh-in, a hidden row, a formula-like note. Dropping one column in the DAL turns it red. A G1b PR that adds a column re-records it and says why |
| HP2, HP3  | `bestsOf`'s vectors: each line of the table, each pair of lines that both fit, a banded set on a band-assisted movement, zero, labelled and unlabelled together, a set that fell short, a tie on weight with more reps on the later day, a tie on both on two days and in one day, a shuttle run                                                                                                                                                                            |
| LG8       | PR 14: the check's table (3 times exactly, just above, a range read at its top, no target with last time's, no target and no last time, reps and seconds); an action test that 80 reps against a target of 8 saves; end-to-end on a logged set, a changed number judged afresh, a correction that leaves the number alone, and a forgotten set once S3's adding step ships                                                                                                  |
| HP4       | `db:verify`: correct, hide and restore the best set, reading after each                                                                                                                                                                                                                                                                                                                                                                                                     |
| HP5, HP6  | Two names on one day; a unit that changes mid-range, where the chart draws the last weigh-in's unit, the table holds every row and the line gives the count left out; a cleared weigh-in; one reading; a nearly flat series; the drawing's points equal the table's rows; no change over the range in the response or on the page, for a teenager and for an adult                                                                                                          |
| HP7       | PRs 3, 5 and 7, on PR 2's harness: 100 warm runs, 5 ms added to each statement as the ledger's lab does, on Postgres with nine other groups on the same library movements. The row goes in the ledger as lab context                                                                                                                                                                                                                                                        |
| HP7, HP8  | No chart or Progress module in Today's import graph                                                                                                                                                                                                                                                                                                                                                                                                                         |
| LT6       | One unique note on a set, an entry and a weigh-in, looked for in every Progress response and in a failed one                                                                                                                                                                                                                                                                                                                                                                |
| ST15      | While hide counters is on, Progress shows no streak number or outcome mark, in text or in an accessible name; otherwise it opens with Now and Longest, from S1's `streakFor`                                                                                                                                                                                                                                                                                                |
| EX2       | PR 13, on every fixture day                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| EX3       | `db:concurrency`: release against removal, both orders, and against an athlete's erasure; a mutation drops the lock. No loop of dead links, of a demoted Admin's open links, or of a link opened from the login's other session holds up a removal                                                                                                                                                                                                                          |
| EX4       | PR 9: a slow reader never has more than one file built ahead of it; a read that throws half-way ends in an error; an athlete erased half-way does too; five years stays under 256 MB, with the database in another process. The first is the one that fails on today's code                                                                                                                                                                                                 |
| EX5       | PR 13's columns, with each opening character and its full-width form                                                                                                                                                                                                                                                                                                                                                                                                        |
| EX6       | Second use, another login, another session, no session, another athlete, 10 minutes later, two at once; a `HEAD`, a prefetch and a cross-site navigation use nothing up                                                                                                                                                                                                                                                                                                     |
| LG5       | PR 11: an old request is gone after one run, a live one is not, and a second run changes nothing                                                                                                                                                                                                                                                                                                                                                                            |
| GR1, GR10 | Another group's athlete and movement on each of the four new reads; a planted request survives no kind of erasure. **One mutation patch for each condition** of those reads and of the release                                                                                                                                                                                                                                                                              |
| AX1, AX2  | Playwright on the live pages: both themes, 360px, 320px at 200% text, keyboard and focus. States: the last page of sets, an empty range, two units, the export page before, after, expired and refused. The table is measured open. Links are checked at 44px by name                                                                                                                                                                                                       |

**The index.** If a read misses 300 ms, or more than half of it is spent on other groups' rows, a migration adds one on athlete, movement and day, for live rows
(`beta1_g2_entries_movement_history`). S5's Last time looks entries up the same way, so **one index serves both,** and whichever slice needs it first names it to the queue.

## What to check again

| When this lands                          | Check                                                                                                                                                                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F0 PR 8                                  | The list of movements and its search; **that a best carries its whole set, whether it fell short, and what was left out and why**; the kind of an added weight; that a weigh-in's name is a word, not a label                   |
| F0 PR 10                                 | The ask's result words; the audit's two event names; that a request names its athlete; one hour old on the daily run, 25 hours at most                                                                                          |
| The signed-off prototype                 | It settles the way in, the first screen (the streak, movements, weigh-ins), the ranges, the words for sets left out and the chart's span. The chart at 320px is checked again when it is built                                  |
| The export's confirm step, not drawn yet | That it is drawn as a page, with its state after the tap and Ask again                                                                                                                                                          |
| G1b's 7(b) and chunk 9                   | The basis column's name and words; the new weight slots; whether the export's golden was re-recorded                                                                                                                            |
| S2                                       | The calendar read's month; what it shows for today and for days before the start                                                                                                                                                |
| PR 12, before it merges                  | Whether a signed-in request can still reach an older deployment, on the production host or at its own URL: is Skew Protection on, for how long, and can an old URL sign in. If either can, the PR says how that is closed first |

## Rollout

Each Progress PR shows itself when it merges, and the way in arrives with PR 4. PR 9 changes no byte and can go back. PR 12 ships its action, its page and both links together, and is fixed forward. The rest go back to the previous build. **Once PR 12 is live, no rollback goes past it:** an older change is undone by a new version that reverts it.

## Out of scope

Estimated maxes, goals, targets reached, advice and milestones; charts across movements; volume; comparing athletes; the full copy an adult asks for; Last time; the calendar's screen, which is S2's.

## Decisions

All six as recommended _(maintainer, 2026-12-24)_.

1. **Weights that never say what they count do not count as a best,** as HP2 says, since nobody recorded whether a number was one dumbbell or two. The page says how many sets were left out, beside every best.
2. **The one chart is plain SVG, without Recharts.** This changes a line of the stack in `AGENTS.md`, in PR 8, which builds the chart, and not before.
3. **PR 1 merges first:** before the rest of G2, and before the decision to widen. It is a test that records exactly what today's export contains, and S1 is the first change it must come before.
4. **Weigh-ins never show the change over a range, for anyone.** HP5 allows one. For a teenager in a weight-class sport it is the total of a cut, and the table has the numbers.
5. **Every signed-in adult of the group sees the weigh-in trend,** as on the day page. `V1-16`'s "parent-gated" was written before only adults held accounts, and the row changes when the plan is linked.
6. **A fault in the new export (PR 12) is fixed with a new version, never by going back to the old one.** The build before PR 12 lets a download out with no confirmation and no record.

## Review-response log

### Panel (round 1), 2026-12-24, on `047244db9`

> Panel cost: privacy 133k · 4m31s, security 138k · 5m38s, correctness 181k · 8m14s, UX interaction 96k · 2m21s, UX accessibility 93k · 1m31s, UX trust 122k · 2m39s
> Models: high-stakes export, auth and shapes · privacy: fable, security: fable, correctness: fable, UX: opus

Strict: it matches the rows for schema, the household scope, export, contract shapes and screens. Those name five engineering lenses, and three may read. **Dropped: `architecture-reviewer`, and `db-safety-reviewer`,
which is never dropped from a migration.** No migration is written here. PR 10's own plan, and the index's if there is one, owe it.

| #   | Lens                               | Critique                                                                   | Verdict              | Resolution                                                                                                                                                                                        |
| --- | ---------------------------------- | -------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | Privacy, blocking                  | No PR builds the 24-hour purge, and `PURGE-1` deletes nothing              | **accepted**         | PR 11, its test, and the true bound                                                                                                                                                               |
| P2  | Privacy, blocking                  | No PR waits for the notice or the inventory (D22)                          | **accepted**         | § Data and privacy's second table, and "Waits for"                                                                                                                                                |
| P3  | Privacy                            | `weightSeries` does not say live rows or name its fields                   | **accepted**         | § Weigh-ins; LT6                                                                                                                                                                                  |
| P4  | Privacy                            | `V1-16` says "parent-gated"                                                | **accepted**         | Decision 5                                                                                                                                                                                        |
| P5  | Privacy                            | `ID-1`'s six items are unanswered                                          | **accepted**         | Below                                                                                                                                                                                             |
| P6  | Privacy                            | The report's columns escape review                                         | **accepted**         | PR 13's own plan and pass; what it never holds is fixed now                                                                                                                                       |
| P7  | Privacy                            | The row said to hold S4 to S1's data is not on `main`                      | **accepted**         | § Data and privacy says so                                                                                                                                                                        |
| S1  | Security, blocking                 | `GET` now writes: `HEAD`, prefetch and cross-site requests use it up       | **accepted**         | PR 12's `HEAD` and checks; `SECURITY.md` changes with it                                                                                                                                          |
| S2  | Security                           | The lock order can deadlock with an erasure                                | **accepted**         | Athlete before request; what remains is stated                                                                                                                                                    |
| S3  | Security                           | Dead links can hold a lock against a removal                               | **accepted**         | A plain read first; a race case. Whether share locks jump the queue is _unverified_, and that case answers it                                                                                     |
| S4  | Security                           | Going back drops the control silently                                      | **accepted**         | Fixed forward; decision 6                                                                                                                                                                         |
| S5  | Security                           | Nothing defines or reads "the session"                                     | **accepted**         | One reader, a digest, never null                                                                                                                                                                  |
| S6  | Security                           | A refusal could come after the headers; an archive and undo mid-way passes | **accepted**         | Settled first; checked in every read                                                                                                                                                              |
| S7  | Security                           | New conditions have no mutation patch                                      | **accepted**         | One for each                                                                                                                                                                                      |
| C1  | Correctness, blocking              | New weights can say nothing too, and two weights have no rule              | **accepted in part** | Lines 2 to 4 of the table, and PR 5 waits for G1b's Delta. "Says nothing by design" is **not** a group of its own: two held weights with no basis may be one hand or two, which HP2 calls unknown |
| C2  | Correctness, blocking; UX trust    | "Longest" lists the slowest sprint                                         | **accepted in part** | Static holds only. `loaded_time` stays out: with no weight on it, the set is missing the number that matters                                                                                      |
| C3  | Correctness                        | The table overlaps and misses cases                                        | **accepted**         | First line that fits, and a vector for each overlap                                                                                                                                               |
| C4  | Correctness                        | PR order has four gaps                                                     | **accepted**         | § The PRs                                                                                                                                                                                         |
| C5  | Correctness; UX trust, blocking    | PR 9 ships before anyone knows that a failure shows                        | **accepted**         | The preview's answers gate PR 9; the memory test now fails on today's code                                                                                                                        |
| C6  | Correctness                        | The golden would miss the DAL                                              | **accepted**         | It runs `buildExportZip` itself                                                                                                                                                                   |
| C7  | Correctness                        | `HEAD`                                                                     | **accepted**         | As S1                                                                                                                                                                                             |
| C8  | Correctness                        | LT6 and ST15 have no test                                                  | **accepted**         | Both added                                                                                                                                                                                        |
| U1  | UX interaction and trust, blocking | "Heaviest" is false above unlabelled heavier sets                          | **accepted**         | What was left out is part of the answer                                                                                                                                                           |
| U2  | UX trust, blocking                 | A best without its reps, or that it fell short, invites a bad load         | **accepted**         | A best is the whole set                                                                                                                                                                           |
| U3  | UX, all three, two blocking        | A failed download has no way back                                          | **accepted**         | The export page and Ask again; the prototype's yes gates PR 12                                                                                                                                    |
| U4  | UX accessibility                   | One sheet for the ask in both places                                       | **rejected**         | A page, as the interaction lens argued: it has an address to come back to, and Today stays clear of it. The focus and announcement rules are kept                                                 |
| U5  | UX                                 | Paging, the movement list and the way to a day are undefined               | **accepted**         | § Movement history                                                                                                                                                                                |
| U6  | UX accessibility and interaction   | An open table buries the next series; tables overflow at 320px             | **accepted**         | A disclosure for each series; sets are lists                                                                                                                                                      |
| U7  | UX accessibility                   | Four of the five chart colours fail 3:1; one reading draws nothing         | **accepted**         | § The chart                                                                                                                                                                                       |
| U8  | UX trust                           | L17 is not cited; a free range measures a cut                              | **accepted**         | Three ranges, no difference, L17's test; decision 4                                                                                                                                               |
| U9  | UX trust                           | The fitted axis exaggerates                                                | **accepted**         | A smallest span                                                                                                                                                                                   |
| U10 | UX trust                           | A group's own assisted movement gets a false best                          | **accepted**         | Line 1, by name                                                                                                                                                                                   |
| U11 | UX interaction                     | Send an old tab's link to the export page                                  | **rejected**         | The link is a download, so a browser would likely save that page as a file _(unverified)_                                                                                                         |

Smaller notes taken: the cursor is the spec's, not a day's end, since a correction cannot move a set within it; "daily" bounds; an archived athlete still exports; a cap on open requests; the SVG's line in `SECURITY.md`.

**`ID-1`'s six items.**

| #   | Item                                       | Answer                                                                                           |
| --- | ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| 1   | The principal is a login, never a profile  | Holds. A request names a login and an athlete as two facts, and nothing reads one from the other |
| 2   | Access goes through `getHouseholdScope()`  | Holds for every read and the ask. The release reads the role again, by S1's one function         |
| 3   | Nothing assumes one household for a person | Holds. The release finds the membership by group and login, never login alone                    |
| 4   | Nothing pins an athlete to a household     | Holds. `export_requests` has two separate keys and no index on the pair                          |
| 5   | No permission by age                       | Holds. No read here asks an age or a `kind`                                                      |
| 6   | Roles stay a shared constant and a check   | Holds. No role is added                                                                          |

### Fix-only re-checks (round 2), on `7f58e2169`

> Panel cost: privacy 20k · 44s, security 22k · 1m17s, correctness 24k · 1m30s, UX interaction 22k · 26s, UX accessibility 11k · 22s, UX trust 17k · 26s
> Models: high-stakes no (re-checks) · the same six reviewers, each on its own findings

Every blocking finding is closed, and both partial acceptances and both rejections were judged sound. What was left, all **accepted**: focus and headings when a page ends inside a day; a band is not called help; a range
change, an expired link and a narrow table for people who use a screen reader or large text; the inventory in the same PR as its code; the purge's 24 hours against a daily run; a demoted Admin's open links; requests to the
previous deployment; and a way to make a download fail on a preview. Round 3 read these last fixes.

### Fix-only re-checks (round 3), on `5b5bf64e4`

> Panel cost: security 70k · 48s, privacy 65k · 29s, correctness 70k · 32s, UX 64k · 28s
> Models: high-stakes no (re-checks) · all four: opus, medium effort

Round 2's last fixes and the recorded answers. No blocking or should-fix finding. Nine small ones, all **accepted** and fixed in a line or so: the look before a release names the login and session; an older deployment's own URL;
no rollback past PR 12; what the preview must run to answer its second and third questions; the purge's true bound; which reason wins in line 1; a test that no change over a range is shown; a stacked table keeps its roles;
and the 24 or 48 hours on the list of what to check again. The author checked these.

### Checked against the signed-off prototype and Delta 2, 2026-12-29

One lens, correctness, read the plan against `feel-first.html` at `2f4cdddba`, the spec with Delta 2, and `main`. No P0, four P1, eight P2. All **hold** and are fixed.

| #    | Finding                                                                                                          | Fix                                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| P1-1 | ST15's test said Progress reads no streak; the prototype opens Progress with it, and the spec's route R reads it | Hidden only while hide counters is on                         |
| P1-2 | Ranges of 3 months, 6 months and 1 year; the prototype has two                                                   | 3 months and 1 year                                           |
| P1-3 | A range with two units had no chart; the prototype draws the last weigh-in's unit                                | One unit to a chart, and a count of the rest                  |
| P1-4 | A tie on weight went to the earliest day, so 55 lb × 5 beat a later 55 lb × 8                                    | The most reps wins, then the earliest                         |
| P2-1 | The movements' order                                                                                             | By name, as signed off; the earlier page had the newest first |
| P2-2 | "S2's first scheduled run", which Delta 2 took away                                                              | Whichever slice first needs it                                |
| P2-3 | The weigh-in table behind a tap                                                                                  | In view, five rows, with "From the one before"                |
| P2-4 | Building waited for two weeks of use                                                                             | It waits for the prototype's yes, given                       |
| P2-5 | The prototype's yes was taken to cover PR 12, whose page isn't drawn                                             | PR 12 waits for its own page, UX pass and yes                 |
| P2-6 | Practices as replacements, and those taken off or put back, had no file                                          | Named, one file each                                          |
| P2-7 | The report left out the targets as written                                                                       | Added                                                         |
| P2-8 | The header cited Delta 1 only, and asked questions the prototype answers                                         | Both updated                                                  |

The re-check of these fixes, by the same lens: every P1 closed, P0 0, P1 0, P2 5. All five are fixed in a line each and checked by the author: the streak's numbers come from S1's `streakFor`, not the calendar read; the list of movements returns its total and pages past 50; who builds the purge's scheduler is the spec owner's to settle; the words for sets left out and the chart's label are the prototype's.

### The spec's Delta 3, item 4, 2026-12-30

_Roadmap alignment (2026-12-30): checked against the private roadmap; nothing to add here._

Delta 3, item 4 gave S4 a soft note on an unlikely number of reps or seconds, before a best is on any screen, and item 7 counted S4 at 14 to
15 with it. The plan had no PR for it. PR 14 and § PR 14 add it, PR 6 waits for it, and the Tests table gains LG8.

Its lenses were S1's plan's (round 1, on `25e5aa04c`; S1 part 1's log has the counts). On this plan, P0 0 · P1 0 · P2 4, each folded in a line:
LG8's row lacked a case with no target and a last time, a changed number and the server's never refusing (correctness); last time's is
S5's detail, PR 2, and the forgotten set waits for S3's adding step (correctness); the header's Deltas and "lane L" (correctness); and where
the once is remembered, with a row in the notice table (privacy).
