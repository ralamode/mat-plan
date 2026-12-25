# Beta 1 — the setup tick: an adult's 13+ statement, written at setup (13+ PR 5)

> **Status: reviewed (round 1: three engineering lenses, three UX lenses), reconciled below;
> implemented in the same PR.** Implements [the 13+ statement plan](./beta1-audience-13-plus-statement.md)
> § The writers and readers and § Test plan's "Owed by 13+ PR 5", on the columns migration `0037`
> added (#1131).

## Where this sits

- **Pillar:** Beta 1, the 13+ direction ([spec § Delta 10](../specs/beta-1-g1-first-invited-family.md),
  items 3 and 4). **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `a13t` ("13+ - the setup
  tick, with the setup screen"), after `a13n` (#1120) and `a13m` (#1131), both on `main`.
- **Gates:** `a13t` gates the invite week (`iw`). It merges **before** slice 2's integration (s2i),
  which mounts the setup screen _(desk, B-20261223-0003-2)_, so the first route that mounts setup
  already carries the tick, as `docs/privacy/data-inventory.md:70-72` requires. Until s2i, no route
  reaches setup (`apps/web/test/program-imports.test.ts`, `SETUP_ACTIONS`' `may: () => false`).
- **Split:** `create-household`'s refusal (the statement plan's D3, the owed list's seventh line)
  is **13+ PR 5b**, its own PR after this one merges _(desk, B-20261223-0002, option A)_: it retires
  a correction and rewrites its `db:verify` proofs, a correction row with its own lenses. Its
  `it.todo` stays in `owed.test.ts` until then. Whether 5b gates the invite week is the desk's call
  (`docs/milestones/beta-1.md:721` gates `iw` on `a13t` only); this plan recommends it does.
- _Roadmap alignment (2026-12-23): advances the 13+ direction (spec § Delta 10); gates the invite
  week through `a13t`. Checked against `ID-1`'s six keep-open items (the security lens answered each,
  log below): the statement is written per membership, by the membership's own insert, so a second
  membership (item 3) carries its own; nothing is allowed or refused by age (item 5): a setup with no
  tick is a missing statement, refused as incomplete input. Checked against the private roadmap;
  nothing to add here._

## Goal

An adult who sets up a group ticks "I'm 18 or older, and everyone I add will be 13 or older" on the
setup screen, and the database keeps which version they ticked and when, on their membership row.
A setup with no tick, or with a version that is not the current one, makes nothing.

## Acceptance

From the statement plan (§ The writers and readers), verbatim: _"`setupHousehold`'s input gains the
version, a `z.enum` over `AUDIENCE_STATEMENT_VERSIONS` in the setup schema, so a forged string is
refused at the edge. A version that is listed but not current is refused in the writer, **after**
the replay answer and before any write, with its own refusal word … `insertHouseholdMember` takes a
**required** `statement: { version } | { byHand: true }`, so every caller names its case at compile
time and a correction's NULL is a visible choice; it writes `audience_statement_at = now()`. The
screen shows the current version's wording beside the box and sends the version, never the text. A
call with no tick is refused before any write."_

Done when:

1. The setup screen shows the current wording beside an unticked checkbox. Create with the box
   unticked makes no call and says that a group can be set up only if the statement is true;
   ticked, the request carries `'v1'`.
2. A first setup writes `('v1', now())` on the owner's membership; every by-hand bind writes NULL/NULL.
3. Each `it.todo` for PR 5 in `packages/db/src/writers/setup/owed.test.ts` but `create-household`'s
   is a real proof and is deleted there.
4. The notice, the inventory, the runbook, `SECURITY.md` and the spec's K13 say what setup now does,
   and none says setup is open before s2i.

## Decisions

- **P1 — the wire key is `audienceStatement`, its value a version id** (`'v1'`). A wire key names
  what the client sends (the statement it showed), not the column it lands in. A side effect: the
  dark scan (`apps/web/lib/audience-statement-is-dark.test.ts`), which matches the column names and
  schema keys, keeps its allowlist to the writer and the proof.
- **P2 — a missing or unlisted version is `invalid` at the edge.** `setupHouseholdSchema` gains
  `audienceStatement: z.enum(AUDIENCE_STATEMENT_VERSIONS)`, so a body with no key, `null`, `''`,
  `true` or `'v2'` fails the parse and the action answers `invalid` before the DAL runs. The screen
  never sends such a body (it refuses an unticked submit itself), so the screen's mapping of
  `invalid` to the name field stays: it answers only a forged or broken client. _Rejected:_ a
  distinct public word for "no tick", which only a forged client could earn.
- **P3 — a listed version that is not current is `statement_outdated`, a public word only.**
  - **The word joins `SETUP_PUBLIC_REFUSALS` and not `SETUP_REFUSALS`** (security P1-1 = correctness
    P1-1), as `not_found` already does: the writer answers it directly, `SetupHouseholdOutcome.reason`
    and the DAL's `SetupAnswer` gain `typeof SETUP_PUBLIC_REFUSAL.statement_outdated`, and the
    action's pass-through becomes `isSetupRefusal(reason) ? publicSetupRefusal(reason) : reason`
    (one line). `SETUP_REFUSALS` stays the three admission words, so the five guards that a writer
    word never reaches a client (`setup-shapes.test.ts:101-117`, `contract-exports.test.ts:171-175`,
    `setup-actions.test.ts:426-435`, `fakes.test.ts:3402`) stay universal and unedited.
  - **Not reported to Sentry.** The DAL reports only `isSetupRefusal` words (`setup.ts:170`); this
    one is a stale page, not an outcome anyone acts on. So inventory § 7's list of setup's Sentry
    words (`data-inventory.md:1475-1476`) is unchanged, and the plan says so.
  - **The check is one shared helper**, `isCurrentAudienceStatement(version, current =
CURRENT_AUDIENCE_STATEMENT_VERSION)` in `packages/shared/src/audience-statement.ts`, called by
    the writer, the fake and later the join writer (correctness P1-2). Its unit test passes a second
    value as `current`, so a list-membership implementation fails: that is the "listed but not
    current" proof while the list has one member.
  - **Order in the writer:** after `setupAnswerWithoutClerk` (replay, then member) and before
    `refusalBeforeWriting` (the admission), inside the transaction. So a replay after a wording bump
    gets its first answer (spec § Replay contract); a member gets `existed: true`; and the answer is
    the same for every admission state, so it reveals none. It needs no "confirmed before answered"
    re-read: it reads nothing a concurrent winner changes. The lost-race re-read is reached only with
    a current version.
  - **The screen answers it with a full load of `APP_HOME_PATH`**, as for `not_found`: the old bundle
    has the old wording, and only a load shows the new one (box unticked, new `clientId`).
  - **Web only** (ADR 0010 §1, `docs/decisions/0010-api-transports.md:73`): no native client calls
    setup, and the web client deploys in step with the server, so the new required key is not the
    breaking change §2 warns of.
  - **Unreachable in production today** (one listed version, current). It exists so the two-deploy
    wording change (statement plan D2) cannot fail open.
  - _Rejected:_ reusing `not_found` (pinned by ADR 0010 §6 and K13 to "another household's id");
    `retry` (the screen would resend the old version forever); the check in the DAL (the join writer
    would not pass it).
- **P4 — `insertHouseholdMember(exec, scope, row, statement)`**, `statement` a required fourth
  argument, **`{ kind: 'ticked'; version: AudienceStatementVersion } | { kind: 'byHand' }`** (a
  shared discriminant: security NIT, `{ version } | { byHand: true }` accepts both keys at once).
  - `ticked` writes `audience_statement_version = version` and `audience_statement_at = now()` in the
    same insert, and **throws** when `!isCurrentAudienceStatement(version)` (a programmer error, as
    defence in depth; security P2-4). `byHand` writes neither (NULL/NULL).
  - `.values()` is built field by field, never `...row` (security NIT: a wider `row` could carry the
    columns past the argument). No `.returning()`, ever: a returned row would be a reader.
  - Callers: setup (`ticked`) and thirteen by-hand or fixture binds (`byHand`): `household-claim` and
    `create-household` (`scripts/corrections/registry.ts:1053`, `:1170`), the `db:verify` fixtures in
    `verify.ts` (4), `verify/erasure.ts` (6) and `verify/test-database.ts` (1).
- **P5 — the screen: one checkbox, between the name and Create.**
  - _Rejected:_ a "By creating a group, you confirm…" line under Create (one tap kept, but spec § Delta
    10 item 3 and `notice.md:26` say the adult ticks; a record of "tapped Create" is not a tick); the
    statement as the button's text (wraps to three lines at 360px, and the button's name becomes an
    agreement); a separate step (§ O-6 made setup one page); Create disabled until ticked (no reason
    shown on a gym floor). **The one-tap path is gone on purpose:** the prefilled name keeps typing at
    zero; the tick is the one required tap. The screen's docblock says so.
  - **Form order:** name → statement (box, hint, error) → retry callout → Create, so the box never
    moves when the callout appears (UX lens 3 F7, lens 2 NIT-1), with `gap-5` (20px) between the
    statement block and Create.
  - **Markup:** a wrapper `<div className="flex flex-col gap-1">` holding
    `<label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-base">` with a native
    `<input type="checkbox" className="mt-0.5 size-6 shrink-0 accent-current">` (the shipped 24px style,
    `movement-filter-panel.tsx:270-289`) and the wording; then, **outside the label**, the hint and the
    error paragraphs, `ml-9` to sit under the text. The label's accessible name is exactly the
    wording. `min-h-11` is what keeps the row 44px at tablet and desktop widths, where the text is
    one line (lens 2 P2-1).
  - **The wording** is `AUDIENCE_STATEMENT_WORDING[CURRENT_AUDIENCE_STATEMENT_VERSION].text`, through
    `@mat-plan/shared/values`, and the request sends `CURRENT_AUDIENCE_STATEMENT_VERSION`: one const
    for both. **Unticked on every mount.** _Amended 2026-12-23: served unticked; a tick made
    before hydration is kept, and the box opts out of browser form restore (`autoComplete="off"`)._
  - **The hint, always shown** (UX lens 3 F1): "mat-plan is for people 13 and older.", reusing
    `ADD_ATHLETE_COPY.audience` (`lib/constants.ts`), wired by `aria-describedby`.
  - **The error** (`COPY.statementRequired`): **"A group can be set up only if this is true. If it is,
    tick the box."** (UX lenses 1 and 3, P1: a condition, not an order; it is the screen's one text for
    an adult who cannot tick truthfully). Plain text with no `role`, read through the box's
    `aria-describedby` when focus lands on it, and in the describedby list only while shown; the box
    gets `aria-invalid` then. One `role="alert"` at most per submit (`NameField`'s own), so two errors
    never mount two alerts while focus moves (lens 2 P2-2).
  - `aria-required="true"` on the box; no `required` attribute (the browser's bubble would replace the
    screen's error).
  - **Its own state**, `statementError`, cleared only by the box's `onChange`; typing in the name never
    clears it (lens 2 P2-4).
  - Create unticked: no call, the error shows, focus moves to the box. Name empty too: both errors
    show, focus goes to the name (first in reading order).
  - The tick survives `retry` and `invalid` (same mount), and is gone after a full load.
  - **Copy re-read** (`onboarding-copy.ts:63-66` requires it on a notice change; privacy P1-2):
    `setup.next` becomes "Needed: a group name and a tick, then one athlete. Everything after that is
    optional."; the first privacy line gains "…, and which version of the statement below you ticked,
    and when." (no more than `notice.md:27-28` says).
- **P6 — the preview's fake** answers `statement_outdated` from a **seeded state**
  (`FakeSetupState.statementOutdated?: true`), after its same-`clientId` and member answers, because
  after the schema parse only `'v1'` survives and it is current (correctness P1-3). It calls
  `isCurrentAudienceStatement` for the parsed version too. A preview seed shows the reload path.

## File-by-file changes

Granted for this PR by B-20261223-0002 (items 1–6) and lane/onboarding-screens/13plus-pr-5. The
files the panel added beyond those items are asked as one follow-up (onboarding-screens-4) before
they are edited; they are marked **(asked)**.

**packages/shared**

- EDIT `src/program/writes.ts`: `setupHouseholdSchema` gains `audienceStatement`; docblock "exactly
  three keys", why the text is never sent. `setupResultSchema`'s docblock table gains the row.
- EDIT `src/setup-shapes.ts`: `SETUP_PUBLIC_REFUSALS` gains `statement_outdated`, with its docblock
  (a word about the page, not the caller). `SETUP_REFUSALS` unchanged.
- EDIT `src/setup-shapes.test.ts`: the public list's members; the key list pinned to three
  (`:73-81`); the missing-key cases rebuilt (below).
- EDIT `src/audience-statement.ts` **(asked)**: `isCurrentAudienceStatement`; its test file.
- EDIT `src/test-support/contract-schemas.ts:333-337`, `src/program/control-chars.test.ts:99`,
  `src/program/visible-names.test.ts:87-91` **(asked)**: the valid body gains the key.
- NEW cases for `setupHouseholdSchema`: missing, `null`, `''`, `true`, `'v2'` refused; `'v1'` accepted.

**packages/db**

- EDIT `src/writers/ownership.ts`: P4.
- EDIT `src/writers/setup/setup-household.ts`: input `audienceStatement`; P3's check and order;
  `makeHousehold` passes `ticked`. Docblock's order list gains the step.
- EDIT `src/writers/setup/owed.test.ts`: delete the seven lines proved here; keep `create-household`'s
  (5b) and the join writer's, and add the join writer's "refuses a version that is not current".
- EDIT `scripts/verify/setup.ts`: the proofs (Test plan).
- EDIT `scripts/verify.ts`, `scripts/verify/erasure.ts`, `scripts/verify/test-database.ts`,
  `scripts/corrections/registry.ts`: `{ kind: 'byHand' }` at each call. No other change.
- EDIT `scripts/concurrency/setup.ts:99-105` **(asked)**: the new key.
- NEW `scripts/mutations/750`–`753` (this lane's block, 750–754), each `.patch` + `.expect`, and four
  rows in `scripts/mutations/README.md`.
- EDIT (regenerate) `scripts/mutations/08-*`, `936-*`, `945-*` **(asked: the contract owner's and the
  scope's patches)**: re-cut against the new signature, each `.expect` unchanged, the README's
  "regenerated" note. Probe after the writer edit:
  `for p in 08 936 945; do git apply --check packages/db/scripts/mutations/$p-*.patch || echo "$p broken"; done`.

**apps/web**

- EDIT `lib/dal/setup/setup.ts`: pass `audienceStatement`; `SetupAnswer` gains the word.
- EDIT `app/setup-actions.ts`: the pass-through line (P3) and docblock step 3.
- EDIT `components/onboarding/setup-screen.tsx`, `onboarding-copy.ts`: P5; `setupOutcome` maps
  `statement_outdated` to `{ kind: 'reload', to: APP_HOME_PATH }`.
- EDIT `components/onboarding/setup-screen.test.tsx`: existing cases tick first; the new cases.
- EDIT `app/design/program/fakes.ts`, `fakes.test.ts`, `preview-seeds.ts` **(asked for the seed)**: P6.
- EDIT `app/design/program/contract-exports.test.ts:160` **(asked)**: the type's three keys.
- EDIT the request bodies: `app/setup-actions.test.ts`, `test/case-table/cases/rg10.ts`, `rg48.ts`.
  **Every negative body is the valid body with one key changed**, built by one `body({ … })` helper
  (`setup-actions.test.ts:165` has it), so a "missing name" case cannot pass for the missing tick
  (correctness P1-6). Found by `git grep -n "setupHouseholdSchema\|setupHousehold(" -- '*.test.ts'
'*.test.tsx' apps/web/test`, not by the type check.
- EDIT `e2e/onboarding.a11y.spec.ts` **(asked)**: `failOnce` ticks the box (by role and exact name);
  each loop (light, dark, 200%) gains "the statement refused" and "both refused" states.
- EDIT `lib/audience-statement-is-dark.test.ts`: `ALLOWED` gains `packages/db/src/writers/ownership.ts`
  (pinned to the two names inside `insertHouseholdMember`'s body, privacy P2-4a) and
  `packages/db/scripts/verify/setup.ts`; a second scan: `kind: 'byHand'` appears only under
  `packages/db/scripts/**` (security P2-4).

**docs**

- EDIT `docs/privacy/notice.md:28-29` (maintainer wording, 07:00 list): "The screen that asks is being
  added to setup; until it is there, nobody can set up or join a group in the app." → **"The setup
  screen asks for this tick before it makes a group. Setting up a group in the app is not open yet,
  and joining one is not built."** True before and after s2i (which drops "is not open yet" and owes
  `:46-47`). The date line and a "What changed" entry; `pnpm privacy:generate`. The erasure lane's
  open edit at `:30-31` is adjacent; whichever merges second takes main.
- EDIT `docs/privacy/data-inventory.md`: a new dated "Notice re-read" header entry (the 2026-12-18
  entry at `:26-27` stays as written, with a ✅ note), ✅ on `:63-64`; `:70-72` rewritten, not retired
  (setup's half met; the join half kept); § 2's no-writer row removed; § 8's row "written by setup's
  tick; the join screen's when built; a household made by `create-household` has none until 5b";
  § 1a's cell written by path ("set when setup makes the membership; NULL when a correction does");
  § 1a's `created_at` parenthetical and § 4 re-read, results recorded; re-review trigger 3 marked
  done but for 5b.
- EDIT `docs/runbooks.md:4283-4286`: "13+ PR 5 makes the correction refuse" → 13+ PR 5b.
- EDIT `.github/SECURITY.md:439-446`: the whole bullet: setup writes the statement; no route mounts
  setup until s2i; `create-household` does not refuse until 5b; join not built.
- EDIT `docs/specs/beta-1-g1-first-invited-family.md` **(asked: the contract owner's)**: a dated K13
  amendment (the third input key, the `statement_outdated` row) with the cross-lane impact note
  (lane O's fake and the case-table bodies change), and `:97`'s "no writer until 13+ PR 5".
- EDIT `docs/plan.md:2858-2861`: "will tick … no writer until" → written by setup; link this plan.
- EDIT `docs/tech-debt.md:18`: close "A setup sent with no tick and retried across 13+ PR 5's
  deploy": setup is unmounted at the merge, so the window never opens.
- Changelog fragment; the feature guides `guides:check` names (program-contract.md's `SETUP_REFUSALS`
  line stays true under P3).

## Test plan

**`db:verify` (`scripts/verify/setup.ts`), each in a rolled-back transaction:**

1. A first setup with `'v1'` writes the owner's membership with `audience_statement_version = 'v1'`
   and, asserted in SQL, `audience_statement_at = now()` (exact: a JS clock in the insert fails it).
2. **Not current, refused before any write:** `audienceStatement` cast past the type (`'v0'`, and
   `undefined as never`, the no-tick case at the writer) answers `statement_outdated`; households,
   memberships and admissions unchanged, the admission still unused. Run with an eligible admission,
   an expired one **and** none: all three answer `statement_outdated` (no admission oracle).
3. **The replay after a bump:** a setup that landed with `'v1'`, replayed with the same `clientId` and
   a cast `'v0'`: the first answer, no write. A member calling again with a new `clientId` and `'v0'`:
   `existed: true`, and the statement's time unchanged.
4. **The replay keeps the first time:** after the first setup, `audience_statement_at` set by hand to
   `now() - interval '1 hour'`; the replay; the column still reads that value. No mutation: a pin.
5. **By hand writes NULL:** `insertHouseholdMember(…, { kind: 'byHand' })` leaves both NULL, here
   (not in `verify.ts`, which the dark scan does not allow).
6. **The sink refuses a stale version:** `insertHouseholdMember(…, { kind: 'ticked', version: 'v0' as … })`
   throws, and no row is written.

**Mutations** (750–753): `750` `makeHousehold` passes `byHand` (proof 1 RED); `751` deletes the
writer's check (proof 2 RED; the sink's throw is not `statement_outdated`); `752` moves the check
after `refusalBeforeWriting` (proof 2's no-admission arm RED); `753` moves it before
`setupAnswerWithoutClerk` (proof 3 RED). Local: `db:mutations --only 08,750,751,752,753,936,945`.

**Vitest:**

- `isCurrentAudienceStatement`: current → true; another listed value as `current` → false; unlisted → false.
- `setupHouseholdSchema`: the edge cases (P2); `setup-shapes.test.ts`: the public word, three keys.
- `setup-actions.test.ts`: no key and `'v2'` → `invalid`, the DAL not called; `statement_outdated`
  from the DAL passes as itself; the writer words still never reach a client (unedited).
- The DAL called directly (`setupHouseholdForCaller`, typed, no zod) with a cast sentinel: the mocked
  writer receives it (`toMatchObject`), so a DAL that hard-codes the current version fails.
- `setup-screen.test.tsx`: unticked on mount, the accessible name is `'v1'`'s exact text; the hint is
  in its describedby; Create unticked: no call, the error, focus on the box, `aria-invalid`; both
  missing: both errors, focus on the name, one `role="alert"`; typing a name keeps the statement
  error; clicking the error text leaves the box unticked; ticked sends `audienceStatement: 'v1'`; the
  tick survives `retry`; the box's position is unchanged after a retry callout appears (the order);
  `setupOutcome` for the word is `toStrictEqual({ kind: 'reload', to: APP_HOME_PATH })`.
- `fakes.test.ts`: one row per answer, the seeded `statement_outdated` included, after replay and member.
- `audience-statement-is-dark.test.ts`: the allowlist, the in-body pin and the `byHand` scan.

**Local before the PR:** the changed tests, `typecheck`, `db:verify`, the mutations above,
`pnpm e2e:local -- onboarding.a11y`, `guides:check`, `status:check`. Screenshots at three widths
from the preview route's setup state, before and after (`--build` for the after set).

## Risks / rollback

- **A body without the key fails every setup.** Every typed caller is found by the type check and
  every untyped one by the grep above; no route mounts the screen until s2i, which merges after this.
- **A wording bump's reload is silent** (filed, below); unreachable until a `'v2'` exists.
- **Fix-forward.** Nothing here migrates; a wrong shape is a code revert. A household set up while
  the build was live keeps its statement.

## Out of scope

- `create-household`'s refusal (13+ PR 5b). The join writer and its tick. A re-tick (statement plan D2).
  Mounting the setup screen (s2i). `packages/db/src/schema.ts:232`'s "no writer" docblock (a schema
  file; filed, below).

## Open questions

- The notice's replacement sentence and the screen's error and hint are wording an adult reads and
  agrees by: the PR's "Needs a decision" carries them with the recommendation as built.

## Review-response log

**Lenses** (AGENTS.md → Review by risk). Rows: the write path and a contract shape
(`packages/db/src/writers/**`, `packages/shared/src/program/**`, `*-shapes.ts`, `*actions*.ts`:
correctness, architecture), the household scope (`writers/ownership.ts`: security, privacy),
`docs/privacy/**` (privacy, security), a screen (`ux-reviewer`). **Strict.** Four engineering lenses
exceed the cap: **`architecture-reviewer` is dropped** (drop order); the correctness lens was asked to
flag seams in its place. Lenses: security, privacy, correctness; `ux-reviewer` ×3 (one per sub-lens:
a new control an adult agrees by); the external read on the diff.

### Round 1 (plan at cc5348e1)

> Models: high-stakes (write path, household scope, privacy, contract shapes) · security: fable,
> privacy: fable, correctness: fable; ux ×3: opus. Counts: security P0 0 · P1 1 · P2 5;
> privacy P0 0 · P1 2 · P2 5; correctness P0 0 · P1 7 · P2 1 (+4 P2 in also-found); UX 1 P0 0 · P1 1 ·
> P2 4; UX 2 P0 0 · P1 1 · P2 5; UX 3 P0 0 · P1 2 · P2 6. The privacy lens stopped at the board's
> context cap after its reads; its unread files are listed in its report.

| #     | Lens (same finding)                                  | Critique (short)                                                                                                                      | Verdict     | Resolution                                                                    |
| ----- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------- |
| SEC1  | Security P1-1 = Correctness P1-1                     | `statement_outdated` in `SETUP_REFUSALS` breaks five "writer word never sent" guards                                                  | holds at P1 | P3: public word only, as `not_found`; the five guards unedited                |
| COR2  | Correctness P1-2                                     | A cast cannot prove "listed but not current" with one listed version                                                                  | holds at P1 | P3: `isCurrentAudienceStatement` with an injectable `current`, unit-tested    |
| COR3  | Correctness P1-3                                     | The fake's new branch is unreachable after its parse                                                                                  | holds at P1 | P6: a seeded state, a preview seed                                            |
| COR4  | Correctness P1-4 = UX 2 P1-1                         | `onboarding.a11y.spec.ts` covers the screen and P5 breaks it                                                                          | holds at P1 | File list + test plan: tick in `failOnce`, two new states per loop            |
| COR5  | Correctness P1-5                                     | Patches 08, 936, 945 stop applying; `--only` cannot see it                                                                            | holds at P1 | Regenerated, probe named, local run lists them                                |
| COR6  | Correctness P1-6                                     | Untyped negative bodies pass for the missing key                                                                                      | holds at P1 | One `body()` helper, one key changed per case; grep, not the type check       |
| COR7  | Correctness P1-7 = Security P2-6                     | K13 is the one outcome copy; ADR 0010 check unrecorded; native-client line wrong                                                      | holds at P1 | Spec K13 amendment (asked); P3's "web only" bullet; risk line removed         |
| PRV1  | Privacy P1-1 = UX 3 F2                               | The notice sentence reads as "setup asks your age" and says setup is open                                                             | holds at P1 | New sentence, true before and after s2i; `:70-72` rewritten, join half kept   |
| PRV2  | Privacy P1-2 = UX 1 P2-5 = UX 3 F3                   | The screen's "what the app keeps" line omits the tick's record                                                                        | holds at P1 | P5 copy re-read: the clause, no more than the notice                          |
| UX1   | UX 1 P1-1 = UX 3 F1                                  | The error orders a statement; nothing for an adult who cannot tick                                                                    | holds at P1 | P5: conditional error; the 13+ hint line, reused const                        |
| SEC2  | Security P2-2 = Privacy P2-3                         | Sentry tag side effect; inventory § 7 lists its words                                                                                 | P2, folded  | P3: not reported, so § 7 stays true                                           |
| SEC3  | Security P2-3                                        | No mutation moves the check                                                                                                           | P2, folded  | Mutations 752, 753                                                            |
| SEC4  | Security P2-4                                        | `byHand` callable from app code; the sink takes any listed version                                                                    | P2, folded  | The `byHand` scan; the sink throws on a non-current version (proof 6)         |
| SEC5  | Security P2-5 = Privacy P2-5, P2-7                   | Runbook `:4286`, SECURITY.md `:439-446` false after the split                                                                         | P2, folded  | Both in the file list, naming 5b                                              |
| PRV4  | Privacy P2-4                                         | The dark test's narrowing is looser than "one writer"                                                                                 | P2, folded  | In-body pin, proof 5 moved to `verify/setup.ts`, no `.returning()`            |
| PRV5  | Privacy P2-5                                         | § 1a by path; whether 5b gates `iw`                                                                                                   | P2, folded  | § 1a written by path; the gate is a desk call, recommended                    |
| PRV6  | Privacy P2-6                                         | Inventory convention, § 4 re-read, tech-debt `:18`, stale spec/plan lines                                                             | P2, folded  | All in the file list but `schema.ts:232` (filed)                              |
| COR8  | Correctness P2-8                                     | The DAL proof cannot tell pass-through from hard-coded                                                                                | P2, folded  | A direct DAL test with a sentinel                                             |
| COR-A | Correctness (also found)                             | Exact `now()`; mutation on the order; the reload's target; the join writer's todo                                                     | P2, folded  | Proof 1 in SQL; 753; `APP_HOME_PATH`; the new `it.todo`                       |
| UX-A  | UX 1 P2-2, P2-3 · UX 2 P2-1–P2-5, NITs · UX 3 F4, F7 | `next` line; the rejected clickwrap; label classes; one alert; own error state; outside the label; `aria-required`; order and spacing | P2, folded  | All in P5 and its tests                                                       |
| SEC-N | Security NITs · correctness NITs                     | Non-exclusive union; `...row`; thirteen, not twelve; the key's rationale                                                              | NIT, folded | P4's `kind`; field-by-field values; the count; P1 reworded                    |
| UX1-4 | UX 1 P2-4 · UX 3 F5                                  | The `statement_outdated` reload is silent and loses the name                                                                          | P2, filed   | Tech-debt: "A wording change's setup reload says nothing about why"           |
| UX3-6 | UX 3 F6                                              | The notice says nothing on recovering from an untrue tick                                                                             | P2, filed   | Tech-debt: "The notice gives no way back from a 13+ statement ticked wrongly" |
| UX3-8 | UX 3 F8                                              | The notice's "no statement" list is incomplete until 5b                                                                               | P2, folded  | § 8's row names it; the erasure lane's `:30-31` edit owns the notice's list   |
| UX2-N | UX 2 NIT-2                                           | The 24px checkbox style's second use: extract a class const                                                                           | P2, filed   | Tech-debt: "The 24px checkbox style is written out twice"                     |
| UX2-K | UX 2 also found                                      | The keyboard's Done submits and meets the tick error first                                                                            | P2, filed   | Tech-debt: "Setup's name field's Done key submits before the tick"            |
| PRV-S | Privacy (outside)                                    | `schema.ts:232` still says "no writer until 13+ PR 5"                                                                                 | P2, filed   | Tech-debt: "schema.ts's 13+ column docblock says no writer"                   |
| UX1-O | UX 1 (outside)                                       | A stale tab's missing Server Action answers `retry` forever                                                                           | P2, filed   | Tech-debt: "An old tab's setup answers Couldn't save forever after a deploy"  |

`ID-1`'s six keep-open items, answered by the security lens on this plan (its report): (1) the
statement sits on the membership, no profile is tied to a login; (2) no new access decision, the
insert still takes a `HouseholdScope`; (3) one statement per membership row, and the replay is still
"among the caller's memberships"; (4) no athlete-to-household key; (5) a statement, not an age check;
(6) roles untouched, the version follows the const-plus-CHECK shape. All hold.

Tech-debt: filed 7 · folded 15 · repeated 0 (rows written at the shipit, titles as above).
