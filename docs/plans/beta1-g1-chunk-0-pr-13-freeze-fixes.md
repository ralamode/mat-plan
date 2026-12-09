# BETA1-G1 chunk 0 · PR 13 (0e-iii) — what the freeze's dry run found, fixed before the freeze

> Part of [the chunk 0 plan](./beta1-g1-chunk-0-contract.md). A `§` reference this file does not
> hold is a section of that plan or of one of its refreshes (the plan's § The refreshes lists them).
> Facts start at F90, decisions at P73 and assumptions at A37, after PR 10's refresh. Panelled
> before its code; the rows are in § Review-response log.

_Roadmap alignment (2026-12-09): advances `BETA1-G1` chunk 0; gates PR 11's freeze (checks 1 and 3)
and so Gate A. It adds no data shape and no column: ADR 0010 and `ID-1`'s six keep-open items are
untouched (it moves modules, adds two pending screens' props and teaches a preview fake three
answers the contract already names). Checked against the private roadmap; nothing to add here._

## Where this sits

PR 11 (#960, the freeze) ran its checks read-only on 2026-12-09. Two of six failed as written:
**check 1, the cold dry run** (lanes L and O import lane P's modules; lane O has no preview screen
to build against; two shared files have no named owner) and **check 3, the inventory** (three of
lane L's named states are not reached by a fake). Check 1's own rule says what it finds "moves into
the contract in a PR of its own, before this one". The maintainer chose that (2026-12-09): one
contract PR before PR 11, carrying all of it. This is that PR. It is numbered **13**, last, and
ordered before 11, as PR 12 was before 7; the board's working name for it was "0e-ii", which is
PR 10's id, so the repo uses **0e-iii**.

```mermaid
flowchart LR
  P10["10 · 0e-ii (#952) ✅"] --> P13["13 · 0e-iii (this)"] --> P11["11 · 0e-i + 0f (#960): the freeze"] --> GA(["Gate A"])
  style P13 fill:#fde68a,stroke:#b45309,color:#111827
```

## What the code says today (F90–F99)

| #   | Fact                                                                                                                                                                                                                                                                          | Where                                                                                             |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| F90 | Lane L imports lane P's copy: `day-copy.ts` takes `BUILDER_COPY` (only `.programs`, which is `PROGRAMS_LABEL`), `SAVE_FAILED` and `weekdayName`; `program-order-dialog.tsx` takes `lastDayText`; `program-parts.test.tsx` takes `lastDayText`, `programPath`, `PROGRAMS_PATH` | `components/day/day-copy.ts:3`, `program-order-dialog.tsx:15`, `program-parts.test.tsx:27-29`     |
| F91 | Lane O's O-8 sets an arrival message with `arrival.ts`' writer (`noteArrival`), which lives in lane P's directory                                                                                                                                                             | lane O plan `beta1-g1-5a-onboarding-and-ops.md:459`; `components/program-builder/arrival.ts`      |
| F92 | `routes.ts` says it sits in lane P's folder only "because a lane edits only its own files". Nine files outside lane P import it, among them the nav rail, `lib/dal/program/revalidate.ts` and the e2e steps                                                                   | `components/program-builder/routes.ts:9-10`                                                       |
| F93 | `PREVIEW_SCREENS` has four entries; the harness mounts the day and program fakes only. `createFakeSetupActions` exists with a seed (`member`, `admission`, `usedElsewhere`) and its table test, and nothing mounts it                                                         | `app/design/program/preview-registry.ts:55-76`, `preview-harness.tsx:30-35`, `fakes.ts:1299-1340` |
| F94 | Neither lane O screen exists: no `setup-screen.tsx`, no `starter-screen.tsx`. Lane O's plan fixes their paths and props (O-6: `{ clientId, actions: SetupActions }`; O-8: a Server Component with a client island)                                                            | lane O plan `:349`, `:453-455`                                                                    |
| F95 | The registry test holds the union of every screen's fixtures equal to the read maps' keys, so a screen whose states are fake seeds, not read fixtures, cannot be registered today                                                                                             | `preview-registry.test.ts:57-62`                                                                  |
| F96 | The day fake's un-tick nulls `logged` and keeps the row (a prescribed set) or drops it (an added set); it never writes `unticked`. Nothing produces `unticked` yet: the read is `'unticked-read': 'pending'`                                                                  | `fakes.ts:405-433`; `day-shapes.ts:94-106`; `test/case-table/register.ts:32`                      |
| F97 | The day fake's replay answers the row as it is now, with no `applied`; it keeps no record of its first answer, so a replay after an amend is indistinguishable from an unchanged one. `rowResultSchema` says the amended case answers `applied: false`; no writer does yet    | `fakes.ts:343-346`; `day-shapes.ts:591-606`; `owed.test.ts:128` (an `it.todo`)                    |
| F98 | The day fake stores no origins on a ✓ and leaves them untouched on an amend; origins on screen come only from the cloned fixture                                                                                                                                              | `fakes.ts:368-372`, `:466-489`                                                                    |
| F99 | No test checks PR 7's inventory claim that each named fixture "is reached by a fake"; `fakes.test.ts` drives eight named day fixtures                                                                                                                                         | `fakes.test.ts:2443-2797`; refresh PR 7 § Risks                                                   |

## What this PR settles

**P73 · The program paths move to `apps/web/lib/program-routes.ts`, whole.** All five helpers, with
`routes.test.ts` beside them. Lane P keeps no copy and re-exports nothing; every importer (lane P's
included) imports the new path. Whole, not the two lane L uses: the five share one base, and F92's
reason for the old place is the very gap the freeze closes. `owed.test.ts`' "7b builds a page per
path" reads the new path.

**P74 · The shared words move to contract-owned homes; lane P's module keeps only lane P's.**
`weekdayName`, `unbrokenDay` and `lastDayText` go to `lib/date.ts`, beside `onDayText` and
`formatDayShort` (the same kind: a day or weekday as words). `SAVE_FAILED` goes to `lib/constants.ts`,
beside `AMEND_COPY`. `day-copy.ts` reads `PROGRAMS_LABEL` directly instead of `BUILDER_COPY.programs`.
`builder-text.ts` imports what it still uses from the new homes and re-exports none of it. Their
tests move with them (`builder-text.test.ts`' cases for the three, unchanged in substance).

**P75 · `arrival.ts` moves to `apps/web/lib/arrival.ts`, whole,** with its test. The editor (lane P)
writes it, the program page (lane P) takes it, and lane O's starter writes it (F91).

**P76 · A guard holds it: a lane's file imports nothing from another lane's list.**
`apps/web/test/lane-imports.test.ts` reads the three lane lists from the spec's frontmatter (the
parser `guides:check` uses, imported, not copied) and fails when a file in one lane's list imports a
path in another's. Controls: a fixture pair of lists where an import crosses (red), and the same
pair without it (green). Without it, check 1 is a one-time sweep, and the next shared string lands
in lane P's file again.

**P77 · Setup and the starter join the preview as pending screens, with props fixed now.**
The contract owner creates the two files lane O's plan names, each a stub marked `// pending-screen:`
(P68) that renders its props as plain text and is replaced by lane O's O-6 and O-8:

- `components/onboarding/setup-screen.tsx`: `{ clientId: string; actions: SetupActions }` (O-6's).
- `components/onboarding/starter-screen.tsx`: `{ program: ProgramView; clientId: string; copyStarter: NonNullable<ProgramActions['copyStarter']> }`.
  O-8's split into a server screen and a client island is lane O's; these props are what the
  composing page and the preview hand it.

`PREVIEW_SCREENS` gains `setup` and `starter`, lane `O`. Their states are **fake seeds, not read
fixtures** (F95): `SETUP_SEEDS`, one per result the setup fake can give (created, already a member,
used elsewhere, each admission refusal; `retry` is `fail=next`), and `STARTER_SEEDS` (first copy,
already copied; `retry` and the refusal via `fail=next`). Both maps live in
`app/design/program/fakes.ts` beside their fakes. The registry test's union becomes read maps ∪ seed
maps, each screen held to its own kind. The harness gains two cases: setup mounts
`createFakeSetupActions(SETUP_SEEDS[fixture])`; the starter renders `starterStandIn` with
`copyStarterOnce`'s seed. This is the "result-preloaded preview state" lane O's O-6 asks for (lane O
plan `:411-413`).

**P78 · The day fake writes `unticked` where the contract says a row has one.** An un-tick of a
prescribed set on a writable day sets `logged: null` and `unticked: { values, origins }` (the row's
own, as they were). An added set is still dropped (invariant 13). A re-tick or a new ✓ clears
`unticked`. Every answer stays inside `dayPlanSchema`, whose refine already forbids both keys.

**P79 · The day fake keeps its first answer per `clientId`, and answers a replay as the contract
says.** Unchanged since: the identical first answer, with no `applied`. Amended since: `{ ok: true,
entryPublicId, values: <as stored now>, applied: false }`. Un-ticked since: the writer's rule for a
hidden entry (the same as today's fake answer, recorded in the test). `owed.test.ts:128`'s `it.todo`
becomes a test; a new owed line names the day writer's `applied: false` for 2w.

**P80 · The day fake derives origins the way the contract describes a G1 writer.** A ✓: a number the
client sent is `typed`, a number filled from the prescription is `prescribed`. An amend: each number
that changed becomes `typed`; the rest keep theirs; `noCopy` is kept. `copied` and `last` come only
from a fixture (the fake has no history to copy from). This is a fake rule, so it is a row in
`day-writers.md`'s "the fake and the writer answer alike, except" list until 2w's writer derives
origins, and an owed line names that writer's own rule.

**P81 · "Reached by a fake" is a test for the three, not prose.** Each of
`origins-and-marked-weight`, `unticked-set` and `ROW_RESULTS.replayed` gets a `fakes.test.ts` case
that drives the fake from a neighbouring fixture to the named one and deep-equals the row (or the
result). A general reachability guard over every inventory name is not built here (§ Out of scope).

**P82 · Two owners named.** The Move sheet is lane P's (the milestone's handoffs table loses "the dry
run may move it"; the slot interface stays as written). `apps/web/e2e/a11y-checks.ts` joins
`program-contract.md`'s `owns:`, the contract owner's.

## The files

| Path                                                                                                                                       | Change      | Why                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ---------------------------------------------------- |
| `apps/web/lib/program-routes.ts` (+ `.test.ts`)                                                                                            | NEW (moved) | P73                                                  |
| `apps/web/components/program-builder/routes.ts` (+ test)                                                                                   | DELETE      | P73                                                  |
| `apps/web/lib/arrival.ts` (+ `.test.ts`)                                                                                                   | NEW (moved) | P75                                                  |
| `apps/web/components/program-builder/arrival.ts` (+ test)                                                                                  | DELETE      | P75                                                  |
| `apps/web/lib/date.ts` (+ test)                                                                                                            | EDIT        | P74: three helpers                                   |
| `apps/web/lib/constants.ts`                                                                                                                | EDIT        | P74: `SAVE_FAILED`                                   |
| `apps/web/components/program-builder/builder-text.ts` (+ test)                                                                             | EDIT        | P74: import, no re-export                            |
| ~25 importers (lane P's screens and tests, the composing pages, nav rail, `revalidate.ts`, e2e steps and specs, `screenshot-ephemeral.ts`) | EDIT        | import lines only                                    |
| `apps/web/components/day/day-copy.ts`, `program-order-dialog.tsx`, `program-parts.test.tsx`                                                | EDIT        | lane L off lane P                                    |
| `apps/web/test/lane-imports.test.ts`                                                                                                       | NEW         | P76                                                  |
| `.github/scripts/read-lanes.mjs`, `check-feature-guides.mjs`                                                                               | NEW / EDIT  | P76: the lane parser, extracted unchanged (A37)      |
| `apps/web/components/onboarding/setup-screen.tsx`, `starter-screen.tsx`                                                                    | NEW (stubs) | P77                                                  |
| `apps/web/app/design/program/preview-registry.ts` (+ test), `preview-harness.tsx` (+ test), `fakes.ts` (+ test)                            | EDIT        | P77–P81                                              |
| `packages/shared/src/program/owed.test.ts`                                                                                                 | EDIT        | P79, P80                                             |
| `docs/features/program-contract.md`, `program-builder.md`, `day-page.md`, `day-writers.md`                                                 | EDIT        | file maps, owners (P82), the fake's exceptions (P80) |
| `docs/milestones/beta-1.md`                                                                                                                | EDIT        | P82: the Move sheet's owner                          |
| `docs/plans/beta1-g1-chunk-0-contract.md`                                                                                                  | EDIT        | PR 13's row in § The PRs and the order chart         |
| changelog fragment, `docs/status.md` pointer                                                                                               | NEW / EDIT  | the usual                                            |

## Size

Source, by the plan's count: the moves are ~70 lines relocated and ~40 import lines; the guard
~60; the stubs ~40; registry, harness and seeds ~90; the day fake ~60. **About 300**, under the
target. Cut if it grows: P76 (the guard) first, into its own PR before PR 11.

## Tests and their controls

- The moved modules' tests move unchanged; `builder-text.test.ts` keeps its cases for lane P's words.
- P76: a crossing fixture fails, a clean one passes; the real tree passes.
- P77: `preview-harness.test.tsx` mounts each new entry; each setup seed answers its named result;
  `pending-render.test.tsx` is untouched (it renders shipped screens only).
- P78–P81: one case each, each with a control (the un-tick of an added set has no `unticked`; an
  unchanged replay has no `applied`; an unchanged number keeps `copied`).

## Out of scope

- **Contract-owned files that import lane P's words** (`app/p/page.tsx`, `profile-tile.tsx`,
  `add-athlete-form.tsx`): integration's, not a lane's, so not a gate 1 failure. `lastDayText`'s move
  fixes `profile-tile.tsx` in passing.
- **A reachability guard over every inventory name.** P81 makes the three failing ones real; a
  general one is a Tech-Debt row.
- **The writers' own `unticked`, `applied: false` and origins.** 2w's; each has an owed line.

## Assumptions and unverified claims

- **A37 (checked, false).** `guides:check`' parser (`readLanes`, `check-feature-guides.mjs:127`)
  is not importable: the script exports nothing and runs (and `process.exit`s) on import. So P76
  first moves `readLanes` and `normalizeLaneEntry` into `.github/scripts/read-lanes.mjs`, which both
  the script and the test import; `check-feature-guides.test.sh` proves the script unchanged. That
  makes P76 a CI-script change too (AGENTS.md → Review by risk: the correctness lens, already on).
- **A38.** No copy guard pins `SAVE_FAILED` or the three helpers to `builder-text.ts` by path
  (`copy-is-keyed.test.ts` reads `.tsx` only). Probe: the suite on CI.

## Open questions

None for this PR: the maintainer answered the shape (option 1, 2026-12-09). One the panel raised
for PR 11 is asked: `contract-shapes-6` (§ Amendment, P79).

## Amendment (2026-12-09): the panel's round 1, reconciled

Each change below is a finding of § Review-response log that held. Where this section and the
decisions above differ, this section wins; the decisions above are kept as written so the log reads
against them.

**F100 · Lane P imports lane L too** (C1, K3). `e2e/program-builder.spec.ts:31` (lane P's) takes
`PROGRAM_COPY` from `components/day/day-copy` (lane L's), for the journey that crosses both: a new
athlete's day page links to Programs, they are put on, a ✓, Take off and back on (`:260-395`).
**P83:** that journey moves to a contract-owned spec, `apps/web/e2e/program-day-journey.spec.ts`,
in `program-contract.md`'s `owns:` (the milestone: "the contract owner's real-only cases go in spec
files of their own"). Lane P's spec keeps the builder-only cases and imports nothing of lane L's.
P76's "the real tree passes" holds only after this.

**F101 · Lane O's setup form builds on lane P's form parts** (C2). O-6 reuses `NameField`,
`FieldLabel` and `useAttempt` (lane O plan `:356-360`); `field-label.tsx` takes `BUILDER_COPY`, and
`use-name-form.ts` reaches the zod barrel, which O-6's zod-free screen cannot. **P84:**
`use-attempt.ts`, `name-field.tsx` and `field-label.tsx` move to `components/ui/` (the contract
owner's shared UI), `FieldLabel`'s "(optional)" word to `lib/constants.ts`. `useNameForm` stays lane
P's; lane O writes its own submit hook over `useAttempt`.

**P79, amended (K1, K2, C7).** "Amended since" is not a remembered answer. The fake keeps, per
entry, one flag, **set by a successful amend and by nothing else** (an un-tick, a re-tick and a
revive leave it). A replay of the ✓ holding a `clientId`: the flag clear → the identical first
answer; set → `{ ok: true, entryPublicId, values: <as stored>, applied: false }`; the entry hidden
→ `own_hidden` (`day-shapes.ts:504`). A revive replaces the `clientId` and drops the old one's
record, so the old one answers `slot_taken` (`:506`, held by `fakes.test.ts:462`). An amend A→B→A
sets the flag: the contract's "amended", not a value comparison. **The writer's stored fact** was asked as
`contract-shapes-6` and answered the same day (maintainer, through the board, 2026-12-09): a
nullable `entries.amended_at`, set only by the amend writer; a ✓ replay is "amended since" when it
is set and later than that ✓'s write (`created_at`, or the revive's time). PR 11's Delta names it;
the column lands in chunk 1, after Gate A. The fake's flag is that column's stand-in. _Amended by
board#21 (Fable-approved under the maintainer's delegation, 2026-12-09), after the contract lens
found no column records a revive's time:_ the revive sets `amended_at` to NULL in its own `.set`
in `log-row.ts`, never in the shared `UNHIDE` a re-tick also uses, and a replay is "amended since"
while it is not null.

**P80, amended (C3, K4).** The origin rule lives in **one shared helper beside `fillRowValues`**
(`packages/shared/src/program/pieces.ts`), which the fake calls now and 2w's writer calls later, so
it is not derived twice. A ✓: a number sent is `typed`, one filled from the prescription
`prescribed`. A `check` row stores no origins block (spec `:754`). An amend: a changed number
becomes `typed` and **loses `noCopy`**; an unchanged one keeps its origin and its mark (spec `:996`,
L9). A ✓ on a row that carries `unticked`: every number not changed keeps the held value and origin
(L5, spec `:1546`); a changed one is `typed`. **`copied` is not derived by the fake** (L4's fill
from the set before changes the fill rule itself, which is the live writer's, so 2w's): a Fake parity
row in `day-writers.md` and an owed line for 2w. `rowWriteSchema`'s docblock, which still says
prescription-only fill (`day-shapes.ts:477-479`, `:495`), is reported to PR 11's Delta.

**P78, amended (K5).** A row whose prescription was removed (`prescriptionPublicId: null`) is
dropped on un-tick, as an added set is, and its item with it when it has no rows left. After every
un-tick, re-tick and ✓ path, the test parses the whole plan with `dayPlanSchema`, so an `unticked`
left beside `logged` fails.

**P81, amended (K2).** "Reached" is defined per state, each from a named start and action.
`ROW_RESULTS.replayed`: the fake seeded with a ✓ on entry 1101 (the seed carries the entry id, a
`DayFakeSeed` field), amended to the fixture's values, then the first ✓ replayed; the result
deep-equals `ROW_RESULTS.replayed`, whose docblock is reworded ("amended", not "re-ticked").
`unticked-set`: the fixture's logged neighbour, un-ticked; the row deep-equals the fixture's.
`origins-and-marked-weight`: rendered from the fixture, then an amend of one field leaves every
other origin and the `noCopy` mark as the fixture has them, and a ✓ on `dbbench` set 1 with one
number sent derives `typed` and `prescribed`.

**P76, amended (K6).** The guard asserts `readLanes` returned no errors and exactly three non-empty
lanes, so a renamed key or a CRLF spec cannot pass it empty. It resolves `@/` and relative paths,
and reads `import … from`, `export … from`, `vi.mock(…)` and `import(…)`.

**P77, amended (C4, C5, U1–U7, K8, C8).**

- **Frozen exports:** `SetupScreen` and `StarterScreen`. Both are imported by the `'use client'`
  harness, so each stays synchronous with no server-only import, said in its docblock; O-8's
  server/island split happens inside lane O's file.
- **The starter's props gain `programHrefFor: (programPublicId: string) => string`**: the composing
  page passes `programPath`, the harness `programPreviewHref`, so O-8's arrival and "Open your copy"
  stay on the preview, as the day preview's `programHrefFor` does.
- **Each seed carries its `clientId`**, a fixed id, so the used-elsewhere seed answers `not_found`
  and the server-rendered harness matches the client. The harness test drives the mounted actions
  with the mounted `clientId`.
- **One seed per public result,** prefixed so link names stay unique: `setup-created`,
  `setup-existed`, `setup-not-linked`, `setup-not-found`; `starter-first-copy`, `starter-existed`,
  `starter-limit-reached` (the starter fake gains an at-cap seed). `retry` is a row each in
  `FAILING`, and that test's count moves with it. The per-refusal cases stay in `fakes.test.ts`.
  They are **result-seeded** states: loading one shows the form; the result shows after a tap,
  which is lane O's own spec's job.
- **Each stub passes the preview's a11y walk:** one non-empty `<h1>` (the starter: the program's
  name; setup: `ONBOARDING_COPY.setup.heading`, "Set up your household", O-6's text, the one key
  added now), a list of workout names with `NAME_WRAP_CLASS`, no JSON, nothing wider than 360px.
  The harness test asserts one `<h1>` per stub.
- The seeds live in `app/design/program/preview-seeds.ts`, so the registry stays data only. New
  comments avoid the phrase the mistyped-marker check reads. Setup's success leaves the preview for
  a live route (`/p/new`, `/p`): accepted on a dev route, said in the entry's comment.

**P82, amended (C6, K7).** `lib/program-routes.ts`, `lib/arrival.ts` and `lib/date.ts` join the
milestone's Shared UI row (contract owner, integration), with `components/ui/`'s new parts; not a
guide's `owns:`, which would bill every date change to one guide. `lib/arrival.ts`' docblock says it
is per-document client state, never imported by a Server Component.

**Size, amended (K-size).** The moves touch about 40 files, and the fake work is nearer 100 lines.
**About 420 source lines,** past the target. The cut, if the re-check or the desk wants one: the
moves, the form parts and the guard (P73–P76, P83, P84) first, then the preview and the fake
(P77–P81), both before PR 11.

## Amendment 2 (2026-12-09): the re-check, reconciled

The re-check read only § Amendment. Each change below is a finding of the log's round 2 that held;
where this section and § Amendment differ, this section wins.

**P77, amended again (contract N1).** `programHrefFor`, a function, cannot cross from the composing
page (a Server Component) to O-8's client island, and the copy's id is known only from the tap's
result. The starter's props replace it with **`copyHref?: string`**: where the copy opens when the
caller already knows it. The harness passes `programPreviewHref(starterStandIn.programPublicId)` (the
id the starter fake answers); the composing page omits it, and the island calls
`programPath(result.programPublicId)` from `lib/program-routes.ts`. Serialisable, and the preview and
the live route take the same code path past one `??`.

**P79, amended again (correctness N1, N3).** The fake's flag means **"amended since the entry's
current ✓"**: set by a successful amend, **cleared by a revive** (the ✓ that brings a hidden entry
back), left by an un-tick and a re-tick. That is the writer's fact read the same way (`amended_at`
later than the revive's time). The replay's order: the entry hidden → `own_hidden` first (the
contract's "while it is hidden", `day-shapes.ts:498-500`); else the flag set → `applied: false`;
else the identical first answer. Control: ✓, amend, un-tick, revive under a new `clientId`, replay
that `clientId` → the identical answer, no `applied`.

**P78, amended again (correctness N2, N4).** The re-tick of a row whose item P78 dropped puts the
item back **at its former index** with the row in it, so the entry is in the plan and can be
un-ticked again (the test does both). Dropping a removed-prescription row leaves `progress`
unchanged (such rows are in neither number, `fakes.ts:327-330`); the test asserts it.

**P80, amended again (correctness K4 P2, contract N3 and N4).** On a ✓ over a row that carries
`unticked`, a number is **not changed** when it is **sent and equal** to the held one (spec `:997`,
"retyping the same number is not a change"): it keeps the held origin and mark. An **absent**
number fills from the prescription and is `prescribed`, as for any ✓ (plan D13; the revive docblock,
`day-shapes.ts:494-497`); L5's "nothing changed" is met because lane L's fields hold the held
numbers (L5) and send them. So the fill rule is unchanged, and the one shared helper takes the row's
`unticked` as an input and returns the values and their origins together, so the held-value merge is
not derived twice. Its docblock says `copied` (L4) and re-marking a newly typed number (RG30) are
2w's and G1b's, added later as further fill sources; the per-number source is data
(`{ value, origin }`), so they land additively.

**P81, amended again (correctness K2, not resolved by § Amendment).** The three paths, each probed
against `PENDING_DAY_PLAN_FIXTURES`:

- `unticked-set`: start from the same world without `unticked` (athlete a1, today); ✓ the Neck set 1
  sending 30 sec; un-tick it; the row deep-equals the fixture's.
- `origins-and-marked-weight`: a ✓ on `dbbench` **set 3** (unlogged) sending only the weight derives
  reps `prescribed` and weight `typed` (set 1 is logged and answers `slot_taken`); an amend of one
  field of a logged row leaves every other origin and the `noCopy` mark as the fixture has them.
- `ROW_RESULTS.replayed`: the `DayFakeSeed` field registers entry 1101 as the **hidden** entry on the
  Neck set 1; a ✓ under `clientId` C revives 1101; an amend to 45; the replay of C deep-equals
  `ROW_RESULTS.replayed`.

**P83, amended (correctness K3 P2).** The journey moves with what it uses from
`program-builder.spec.ts`: `programsLink`, `homeTile`, `familyProgramId`, `CHECK_WORKOUT`,
`CHECK_ITEM`, and `added` with its `afterEach`.

**P76, amended again (correctness K6 P2).** The guard reads imports through `test/import-graph.ts`'s
`importsOf`, the compiler's resolver the import-pins guard uses (static, type-only, side-effect,
re-export, `export *`, `import()`, `require`, multi-line; extensions and index files resolved), plus
the literal first argument of `vi.mock`, `vi.doMock`, `vi.importActual`, `vi.importMock` and
`vi.unmock`. One control per form.

**Lane O's plan (contract N2, P2).** `beta1-g1-5a-onboarding-and-ops.md:356-360` and `:411` still
describe reusing `useNameForm` and a read-only import of lane P's parts, which P76 now fails. That
file is the onboarding-screens lane's: the desk is told, and the lane's start amends those passages
to "`NameField`, `FieldLabel`, `useAttempt` from `components/ui/`; its own submit hook". Owed line
in the handoff.

## Built (2026-12-09)

Built as § Amendment 2 has it, with one deviation. **The origins helper lives in
`value-origins.ts`, not `pieces.ts`:** `rowOrigins` and `fillRowWithOrigins` sit beside the origin
shapes, because `value-origins.ts` already imports `pieces.ts` at module scope and the helper in
`pieces.ts` would close an import cycle. The rule is the same one P80 states, and 2w's writer calls
the same export. Two existing fake tests also expect `origins` on their rows now: an expectation
added, nothing thinned.

## Review-response log

### Round 1 (2026-12-09, at `a674249a`): contract (Fable), correctness (Opus), UX once (Opus)

Contract: P0 2 · P1 4 · P2 2. Correctness: P0 3 · P1 5 · P2 2. UX: P0 0 · P1 3 · P2 4. Rows merge
findings two lenses made. Severities are the author's verdicts after checking each against the code.

| Id              | Lens                  | Sev | Finding                                                                                                 | Verdict                                                                              | Where            |
| --------------- | --------------------- | --- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------- |
| C1 = K3         | Contract, Correctness | P0  | Lane P's e2e spec imports lane L's `PROGRAM_COPY`; check 1 still fails                                  | **holds**                                                                            | F100, P83        |
| C2              | Contract              | P0  | O-6 builds on lane P's form parts; in place is not zod-free                                             | **holds**                                                                            | F101, P84        |
| K1              | Correctness           | P0  | "Amended since" has no stored fact; remembering the first answer is not the contract                    | **holds**: the fake's rule fixed here; the writer's fact asked (`contract-shapes-6`) | P79 amended      |
| K2              | Correctness           | P0  | P81 cannot reach `replayed` (new id) or the origins fixture's `copied`/`last`                           | **holds**                                                                            | P81 amended      |
| C3 = K4         | Contract, Correctness | P1  | P80 contradicts the spec (`noCopy` on amend, L5's ✓ on un-ticked, `check` rows) and copies a derivation | **holds**; `copied` kept out, as a parity row                                        | P80 amended      |
| C4 = U2         | Contract, UX          | P1  | Starter props give O-8 no destination on the preview; export names unfrozen                             | **holds**                                                                            | P77 amended      |
| C5 = U1, U3, K8 | All three             | P1  | Stubs fail the a11y walk; `clientId` source unstated; seed names collide; `retry` needs `FAILING` rows  | **holds**                                                                            | P77 amended      |
| C6 = K7         | Contract, Correctness | P1  | The moved modules get no owner                                                                          | **holds**                                                                            | P82 amended      |
| K5              | Correctness           | P1  | Removed-prescription rows; `unticked` clearing enforced only by a refine no test parses                 | **holds**                                                                            | P78 amended      |
| K6              | Correctness           | P1  | The guard passes with zero lanes; import forms unspecified                                              | **holds**                                                                            | P76 amended      |
| C7              | Contract              | P2  | P79's un-ticked-since and revive cases unnamed; the parity list                                         | held at P2, fixed in the plan                                                        | P79 amended      |
| C8              | Contract              | P2  | `arrival` is client-only; the marker phrase; seeds out of the registry                                  | held at P2, fixed in the plan                                                        | P77, P82 amended |
| U4 = K-seeds    | UX, Correctness       | P2  | Duplicate seeds; "result-preloaded" overstates                                                          | held at P2, fixed in the plan                                                        | P77 amended      |
| U5              | UX                    | P2  | No `limit_reached` starter seed                                                                         | held at P2, fixed in the plan                                                        | P77 amended      |
| U6              | UX                    | P2  | The starter must stay importable from the client harness                                                | held at P2, merged into C4                                                           | P77 amended      |
| U7              | UX                    | P2  | Setup's success leaves for live routes                                                                  | held at P2, accepted                                                                 | P77 amended      |
| K-size          | Correctness           | P2  | Size undercounted                                                                                       | held at P2                                                                           | Size, amended    |

**Re-check owed:** the contract lens (C1, C2, C3–C6, and the UX P1s U1–U3 it shares) and the
correctness lens (K1–K6) read only this amendment, at `effort: medium`.

### Round 2 (2026-12-09, at `00901d81`): the re-check of § Amendment — contract (Fable), correctness (Opus)

Contract: P0 0 · P1 1 · P2 3; C1–C6 and U1–U3 resolved. Correctness: P0 0 · P1 3 · P2 4; K1, K3, K5,
K6 resolved (K1 and K5 with a new finding each), K4 resolved with a P2, **K2 not resolved**.

| Id         | Lens        | Sev | Finding                                                                                     | Verdict                                                                                                           | Where            |
| ---------- | ----------- | --- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------- |
| N1 (C)     | Contract    | P1  | `programHrefFor`, a function, cannot cross to O-8's island on the live route                | **holds**                                                                                                         | P77, Amendment 2 |
| K2         | Correctness | P1  | Two of P81's three paths cannot produce the deep-equal; `replayed` needs 1101 hidden        | **holds**                                                                                                         | P81, Amendment 2 |
| N1 (K)     | Correctness | P1  | A revive must clear the amended flag, or the fake answers `applied: false` the writer won't | **holds**                                                                                                         | P79, Amendment 2 |
| N2 (K)     | Correctness | P1  | A re-tick after P78 dropped the item leaves the row in no list                              | **holds**                                                                                                         | P78, Amendment 2 |
| N2 (C)     | Contract    | P2  | Lane O's plan still describes the arrangement P84 replaces                                  | held at P2; lane O's file, so owed to that lane, desk told                                                        | Amendment 2      |
| N3 (C), K4 | Both        | P2  | What "not changed" means on a ✓ over `unticked`; the held-value merge derived twice         | held at P2, fixed in the plan; contract's "absent = not changed" rejected: D13 fills absent from the prescription | P80, Amendment 2 |
| N4 (C)     | Contract    | P2  | The helper's signature should leave room for `copied` and re-marking                        | held at P2, fixed in the plan                                                                                     | P80, Amendment 2 |
| N3 (K)     | Correctness | P2  | Precedence of hidden over amended unstated                                                  | held at P2, fixed in the plan                                                                                     | P79, Amendment 2 |
| N4 (K)     | Correctness | P2  | `progress` on a removed-prescription drop unstated                                          | held at P2, fixed in the plan                                                                                     | P78, Amendment 2 |
| K3         | Correctness | P2  | P83 must name the helpers the journey uses                                                  | held at P2, fixed (and built so)                                                                                  | P83, Amendment 2 |
| K6         | Correctness | P2  | The guard's import forms and resolution                                                     | held at P2, fixed: the compiler's resolver                                                                        | P76, Amendment 2 |

**Re-check owed** on the four P1 fixes only (one pass per finding set): contract on N1 (C), correctness
on K2, N1 (K) and N2 (K), each reading only § Amendment 2.

**Round 3, the contract lens's re-check of Amendment 2** (2026-12-09): P0 0 · P1 0 · P2 1. N1 (C)
resolved; the N3 verdict (an absent number fills from the prescription) confirmed and the finding
withdrawn. New, held at P2 and fixed here as a one-sentence docblock plus a test case:
`rowWriteSchema`'s docblock (contract-owned) gains "a ✓ on a row that carries `unticked` sends the held
numbers; one left out is the prescription's, as for any ✓", and P81's `unticked-set` path gains a re-✓
sending the held values (same values and origins) with its control (an empty ✓ gives `prescribed`).
Optional, taken: the harness test asserts the starter's `copyHref` equals `programPreviewHref` of the id
the mounted fake answers.

**Round 3, the correctness lens's re-check of Amendment 2** (2026-12-09): P0 0 · P1 0 · P2 1. K2, N1,
N2, N3 and N4 resolved; P80 holds. Build note taken: the seeded hidden 1101 holds the plan's own item
and row objects (`hiddenOn` compares by reference). New, held at P2 and fixed in the plan: P78's
restore records each dropped item's place in the workout's **original item order**, not a raw index,
so two items dropped and re-ticked in drop order come back in their order; a control drops two and
re-ticks both. **The plan is settled: no P0 or P1 open in any lens.**
