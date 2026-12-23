# Beta 1 — the setup tick: an adult's 13+ statement, written at setup (13+ PR 5)

> **Status: draft, under review.** Implements [the 13+ statement plan](./beta1-audience-13-plus-statement.md)
> § The writers and readers and § Test plan's "Owed by 13+ PR 5", on the columns migration `0037`
> added (#1131).

## Where this sits

- **Pillar:** Beta 1, the 13+ direction ([spec § Delta 10](../specs/beta-1-g1-first-invited-family.md),
  items 3 and 4). **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `a13t` ("13+ - the setup
  tick, with the setup screen"), after `a13n` (#1120) and `a13m` (#1131), both on `main`.
- **Gates:** `a13t` gates the invite week (`iw`). It merges **before** slice 2's integration (s2i),
  which mounts the setup screen _(desk, B-20261223-0003-2)_, so the first route that mounts setup
  already carries the tick, as `docs/privacy/data-inventory.md:70-72` requires.
- **Split:** `create-household`'s refusal (the statement plan's D3, the owed list's seventh line)
  is **13+ PR 5b**, its own PR after this one merges _(desk, B-20261223-0002, option A)_: it retires
  a correction and rewrites its `db:verify` proofs, a correction row with its own lenses. Its
  `it.todo` stays in `owed.test.ts` until then. Its runbook line already says it is never the fix for
  a tester (`docs/runbooks.md:4283`), so the gap between the two merges is operator-only.
- _Roadmap alignment (2026-12-23): advances the 13+ direction (spec § Delta 10); gates the invite
  week through `a13t`. Checked against `ID-1`: the statement is written per membership, by the
  membership's own insert, so a second membership (keep-open item 3) carries its own; nothing is
  allowed or refused by age (item 5): a setup with no tick is a missing statement, refused as
  incomplete input. Checked against the private roadmap; nothing to add here._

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
   unticked makes no call and says what to do; ticked, the request carries `'v1'`.
2. A first setup writes `('v1', now())` on the owner's membership; every by-hand bind writes NULL/NULL.
3. Each `it.todo` for PR 5 in `packages/db/src/writers/setup/owed.test.ts` but `create-household`'s
   is a real proof and is deleted there.
4. The notice, the inventory and `SECURITY.md` say setup writes the statement.

## Decisions

- **P1 — the input key is `audienceStatement`, its value a version id** (`'v1'`), not
  `audienceStatementVersion`. The key is what the adult ticked; the columns are where it is kept.
  Naming the key after the column would put the column's schema key in the screen, the fake and
  every test body, and `apps/web/lib/audience-statement-is-dark.test.ts` would have to allow all of
  them, which is the "no reader" scan widened, not narrowed. With this key the scan's allowlist
  grows by exactly the writer and its proof (below).
- **P2 — a missing or unlisted version is `invalid` at the edge.** `setupHouseholdSchema` gains
  `audienceStatement: z.enum(AUDIENCE_STATEMENT_VERSIONS)`, so a body with no key, `null`, `''`,
  `true` or `'v2'` fails the parse and the action answers `invalid` before the DAL runs. The screen
  never sends such a body (it refuses an unticked submit itself), so the screen's mapping of
  `invalid` to the name field stays: it answers only a forged or broken client. _Rejected:_ a
  distinct public word for "no tick". A word only a forged client can earn adds a contract member
  and a screen branch for nobody.
- **P3 — a listed version that is not current is the writer's `statement_outdated`.** It is checked
  in `setupHousehold`'s transaction **after** `setupAnswerWithoutClerk` (the replay and the member
  answer) and **before** `refusalBeforeWriting` (the admission). So:
  - a replay of a setup that landed before a wording bump gets its first answer (spec § Replay
    contract), not a refusal;
  - a member calling again gets `existed: true`, as today;
  - the answer never depends on the caller's admission, so it cannot be used to learn one: it joins
    `SETUP_REFUSALS` (the writer's words, also the Sentry tag) and maps to a **new public word,
    `statement_outdated`**, in `SETUP_PUBLIC_REFUSALS`, not to `not_linked`.
  - The screen answers it with a **full load** of the page it is on, as for `not_found`: the old
    page's bundle has the old wording, and only a load shows the new one (with the box unticked and a
    new `clientId`).
  - **Unreachable in production today**: the list has one member, which is current. It exists so the
    two-deploy wording change (statement plan D2) cannot fail open. Its proof sends a value cast past
    the type (below), which exercises the same branch: the writer compares with the current version,
    so "listed but not current" and "not current" are one test there; the edge proves "unlisted".
  - _Rejected:_ reusing `not_found` (its meaning, "this id is another household's", is pinned by ADR
    0010 §6 and K13); reusing `retry` (the screen would resend the same old version forever);
    checking in the DAL (the writer is the one place every caller, the join writer included, passes).
- **P4 — `insertHouseholdMember(exec, scope, row, statement)`**, `statement` a required fourth
  argument, `{ version: AudienceStatementVersion } | { byHand: true }`. `{ version }` writes
  `audience_statement_version = version` and `audience_statement_at = now()` in the same insert;
  `{ byHand: true }` writes neither (NULL/NULL). A separate argument rather than a field of `row`, so
  every call site's case reads on its own line. Callers today: setup (`{ version }`), and twelve
  by-hand or fixture binds (`{ byHand: true }`): `household-claim` and `create-household`
  (`scripts/corrections/registry.ts:1053`, `:1170`), and the `db:verify` fixtures in `verify.ts`
  (4), `verify/erasure.ts` (6) and `verify/test-database.ts` (1). The erasure fixtures that the
  statement plan's test plan already plants with a statement keep doing so by hand.
- **P5 — the screen: one checkbox, between the name and Create.**
  - A native `<input type="checkbox">` with a `<label>` holding `AUDIENCE_STATEMENT_WORDING[CURRENT_AUDIENCE_STATEMENT_VERSION].text`,
    read through `@mat-plan/shared/values` (already exported there, zod-free). **Unticked on every
    mount**: agreement is never prefilled.
  - Placed after the name field and right above Create, so the promise is made at the moment of
    commitment and is the last thing read before the button. _Rejected:_ inside the "Privacy notice"
    section (it is a statement the adult makes, not something the app tells them); a second step (the
    screen is one page by design, § O-6).
  - The whole label row is the target: the row is at least 44px tall, the box 24px, the text wraps.
  - **Create with the box unticked**: no call; an error under the box, `COPY.statementRequired`
    ("Tick the box to confirm this, then create the group."), wired with `aria-describedby` and
    `aria-invalid`, and focus moves to the box. When the name is also empty, both errors show and
    focus goes to the name (the first invalid field, in reading order). Ticking clears the error.
  - No `required` attribute: the browser's own bubble would replace the screen's error and differ
    per browser.
  - No text for an adult who cannot tick truthfully. The notice's "Who it is for" carries that, and
    the screen already links the notice above the name.
  - The request sends `audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION`, read from the same
    const as the wording, so the two cannot disagree.
  - The tick survives a `retry` and an `invalid` (the same mount), and is gone after a full load.
- **P6 — the preview's fake answers as the writer does**: after its same-`clientId` and member
  answers, a version other than the current one is `statement_outdated`; the schema parse refuses the
  rest as `invalid`. Its test gets one row per answer (lessons: a fake answers the writer's table).

## File-by-file changes

Granted for this PR only by B-20261223-0002 (items 1–6) and lane/onboarding-screens/13plus-pr-5.

**packages/shared**

- EDIT `src/program/writes.ts`: `setupHouseholdSchema` gains `audienceStatement:
z.enum(AUDIENCE_STATEMENT_VERSIONS)`; its docblock says "exactly three keys" and why the text is
  never sent. `setupResultSchema`'s docblock table gains the `statement_outdated` row.
- EDIT `src/setup-shapes.ts`: `SETUP_REFUSALS` gains `statement_outdated`; `SETUP_PUBLIC_REFUSALS`
  gains `statement_outdated`; `PUBLIC_SETUP_REFUSAL_OF` maps it to itself. Docblocks: the admission
  words are still the only ones folded into `not_linked`.
- EDIT `src/setup-shapes.test.ts`: the two lists' members, the map.
- EDIT the shared schema test that pins `setupHouseholdSchema`'s keys (if any; else NEW cases in
  `src/program/writes.test.ts`): missing, `null`, `''`, `true`, `'v2'` refused; `'v1'` accepted.

**packages/db**

- EDIT `src/writers/ownership.ts`: `insertHouseholdMember`'s fourth argument (P4), with a docblock
  naming D3 and the statement plan.
- EDIT `src/writers/setup/setup-household.ts`: input `audienceStatement: AudienceStatementVersion`;
  the check after the replay and member answer (P3); `makeHousehold` passes `{ version }`. Docblock
  order list gains the step.
- EDIT `src/writers/setup/owed.test.ts`: delete the seven PR 5 lines proved here; keep
  `create-household`'s (13+ PR 5b) and the join writer's.
- EDIT `scripts/verify/setup.ts`: the proofs (Test plan).
- EDIT `scripts/verify.ts`, `scripts/verify/erasure.ts`, `scripts/verify/test-database.ts`,
  `scripts/corrections/registry.ts`: `{ byHand: true }` at each call (P4). No other change.
- NEW `scripts/mutations/750-*.patch`, `751-*.patch` (this lane's block, 750–754): below.

**apps/web**

- EDIT `lib/dal/setup/setup.ts`: pass `audienceStatement` to `setupHousehold`. `SetupAnswer` is
  unchanged in shape (its writer words widen with `SETUP_REFUSALS`).
- EDIT `app/setup-actions.ts`: docblock step 3 says three keys. No logic change: the parse and the
  mapping already carry the new words.
- EDIT `components/onboarding/setup-screen.tsx`: P5, and `setupOutcome` maps `statement_outdated` to
  `{ kind: 'reload' }`.
- EDIT `components/onboarding/onboarding-copy.ts`: `setup.statementRequired`.
- EDIT `components/onboarding/setup-screen.test.tsx`: the screen's cases (Test plan).
- EDIT `app/design/program/fakes.ts` + `fakes.test.ts`: P6.
- EDIT the request bodies that call setup: `app/setup-actions.test.ts`,
  `test/case-table/cases/rg10.ts`, `rg48.ts`, and any other body the type check finds.
- EDIT `lib/audience-statement-is-dark.test.ts`: `ALLOWED` gains `packages/db/src/writers/ownership.ts`
  (the one writer) and `packages/db/scripts/verify/setup.ts` (its proof); the docblock and the
  failure message say "one writer, no reader". Nothing else is allowed: the setup writer passes a
  version through `insertHouseholdMember` and never names a column.

**docs**

- EDIT `docs/privacy/notice.md` (maintainer-gated wording, on the 07:00 list): "Who it is for", line
  28-29, from "The screen that asks is being added to setup; until it is there, nobody can set up or
  join a group in the app." to "Setting up a group in the app asks it. Joining a group in the app is
  not built yet." The date line, a "What changed" entry. Then `pnpm privacy:generate` re-renders
  `apps/web/lib/privacy/notice-content.ts`.
- EDIT `docs/privacy/data-inventory.md`: § 2's no-writer row removed; § 8's row "written by setup's
  tick (13+ PR 5); the join screen's when built"; § 1a's `household_members` cell ("both NULL on
  every row until 13+ PR 5 writes them" → set by setup for a household's first owner, NULL for an
  adult bound by hand); the header lines 26-27 and 70-72 (the order-of-work warning is met: setup's
  first mount carries the tick); re-review trigger 3 (lines 845-847) marked done but for
  `create-household`'s refusal, named as 13+ PR 5b.
- EDIT `.github/SECURITY.md:443-446`: "nothing writes them until 13+ PR 5's setup tick" → setup
  writes them; the corrections write none.
- EDIT `docs/plans/beta1-audience-13-plus-statement.md`: none (merged plan; deviations are recorded
  here: P1's key name, P3's public word, the 5b split).
- EDIT `docs/plan.md:2860`: link this plan. Changelog fragment. Feature guides `guides:check` names.

## Test plan

**`db:verify` (`scripts/verify/setup.ts`), each in a rolled-back transaction:**

1. A first setup with `'v1'` writes the owner's membership with `audience_statement_version = 'v1'`
   and `audience_statement_at` set and within the transaction's `now()`.
2. **Not current, refused before any write:** a setup whose `audienceStatement` is cast past the
   type (`'v0' as AudienceStatementVersion`, and `undefined as never`, the no-tick case at the
   writer) answers `statement_outdated`; households, memberships and admissions counts are
   unchanged; the admission is still unused. Run with an eligible admission **and** with none, and
   both answer `statement_outdated` (P3: no admission oracle).
3. **The replay after a bump:** a setup that landed with `'v1'` is replayed with the same `clientId`
   and a cast `'v0'`: the first answer (`existed: false`), no write. A member calling again with a
   new `clientId` and `'v0'`: `existed: true`.
4. **The replay keeps the first time:** after the first setup, `audience_statement_at` is set by hand
   to `now() - interval '1 hour'`; the replay; the column still reads that value (inside one
   transaction `now()` is one instant, so without the hand-set value a rewrite would be invisible).
5. **By hand writes NULL:** `insertHouseholdMember(..., { byHand: true })` leaves both NULL (the
   claim correction's proof already binds; one assertion there).

**Mutations** (this lane's block): `750` makes `makeHousehold` pass `{ byHand: true }` (the statement
dropped from the owner insert): proof 1 goes RED. `751` deletes the writer's version check: proof 2
goes RED.

**Vitest:**

- `setupHouseholdSchema`: missing, `null`, `''`, `true`, `'v2'` → refused; `'v1'` → accepted.
- `setup-shapes.test.ts`: the new word in both lists, mapped to itself.
- `setup-actions.test.ts` (the action's boundary tests): a body with no `audienceStatement`, and one
  with `'v2'`, answer `invalid` and the DAL is not called; a valid body passes `'v1'` through.
- `setup-screen.test.tsx`: the box renders unticked with `'v1'`'s exact text as its accessible name;
  Create unticked makes no call, shows the error, focuses the box; both missing shows both errors and
  focuses the name; ticked sends `audienceStatement: 'v1'`; the tick survives a `retry`;
  `setupOutcome({ ok: false, reason: 'statement_outdated' })` is a reload.
- `fakes.test.ts`: one row per answer, the new one included.
- `audience-statement-is-dark.test.ts`: the narrowed allowlist.

**Local before the PR:** the changed tests, `typecheck`, `db:verify`, `db:mutations --only 750` and
`--only 751`; `guides:check`, `status:check`. Screenshots at three widths through the preview route
(`/design/program`'s setup state); the screen is not mounted on a live route until s2i, so
`e2e:local` covers nothing of it (`e2e/onboarding.a11y.spec.ts:22` says why).

## Risks / rollback

- **A body without the key fails every setup.** Every caller is typed by `SetupHousehold`, so the
  type check finds each; the screen is not mounted on `main` until s2i, which merges after this.
- **`statement_outdated` is a contract member no client sends today.** Additive to
  `SETUP_PUBLIC_REFUSALS`; the only client is this screen, which handles it. ADR 0010's native client
  is not built. A later native client must map it (a reload or refetch of the wording).
- **Fix-forward.** Nothing here migrates; a wrong shape is a code revert. A household set up while
  the build was live keeps its statement.

## Out of scope

- `create-household`'s refusal (13+ PR 5b).
- The join writer and its tick (the join chunk).
- A re-tick when the wording changes (statement plan D2).
- Mounting the setup screen (s2i).

## Open questions

- The notice's replacement sentence (Docs, above) is maintainer wording: it goes in the PR's "Needs
  a decision" with the recommendation as built.

## Review-response log

Lenses (AGENTS.md → Review by risk). Rows matched: the write path and a contract shape
(`packages/db/src/writers/**`, `packages/shared/src/program/**`, `*-shapes.ts`, `*actions*.ts`:
correctness, architecture), the household scope (`writers/ownership.ts`: security, privacy),
`docs/privacy/**` (privacy, security), and a screen (`ux-reviewer`). **Strict.** Four engineering
lenses exceed the cap of three: **`architecture-reviewer` is dropped**, by the drop order. Lenses:
`security-reviewer`, `privacy-reviewer`, `correctness-reviewer`; `ux-reviewer` three times (one per
sub-lens: a new consequential control an adult agrees to); the external read on the diff.
