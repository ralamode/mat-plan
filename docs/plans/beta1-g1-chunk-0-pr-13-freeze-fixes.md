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

None: the maintainer answered the shape (option 1, 2026-12-09).

## Review-response log

_(filled by the panel)_
