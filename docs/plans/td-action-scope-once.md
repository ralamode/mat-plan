# Tech debt — each athlete Server Action checks sign-in and family once, not two to four times

> Debt row: [tech-debt.md](../tech-debt.md) → "Ten Server Actions resolve the household two to four
> times per call" (PERF-3 2a, #841). No `plan.md` row: a tech-debt payoff. Implementation branches,
> one per PR below, claimed one at a time: `perf/td-action-scope-once-<n>-<slug>`.

> **Status: v2.1, in review (2026-12-13).** Plan only; no code in this PR. v2 answers round 1 (log at
> the end).

_Roadmap alignment (2026-12-12): checked against the private roadmap; nothing to add here. Advances
no milestone and gates nothing. It removes repeated sign-in and membership reads; it adds no cache,
so ADR 0006 obligation 2 and `app/tenancy-is-not-cached.test.ts` are untouched. ADR 0010's native
transport calls the DAL, and each DAL function below keeps resolving its own scope, which is what
that transport needs (`0010-api-transports.md` §1). One thing that transport inherits unchanged: the
two log DAL functions still accept any `day` (the action bounds it), so a second transport must
bound it too._

## Goal

React's `cache()` memoises within a render, and a Server Action's body runs before any render
(`docs/lessons.md:908-910`). So every DAL call an action makes that resolves the household pays for
one Clerk `auth()` and one membership query. Ten actions make two to four such calls: first
`getProfileByPublicId` in the action (one resolve, plus a full profile `SELECT` with an `EXISTS`
subquery, `lib/dal/profiles.ts:186-226`), then the DAL write (a second resolve), and in the two edit
actions a pre-read and a stale re-read (a third and fourth). PERF-3 2a fixed the four row writes the
same way this plan proposes (`lib/dal/day/row-scope.ts`, `lib/dal/day/day.ts:90-135`).

After this work each of the ten resolves the household **once**, inside the one DAL function it
calls, and the action stops calling `getProfileByPublicId`. With `enterMutation`'s own session check
(`app/p/mutation-entry.ts:112`), that is two `auth()` calls and one membership query per save,
instead of three to five and two to four. Every refusal a person or a crafted POST sees stays
byte-identical, and the unknown-athlete report still fires exactly once.

Impact is small (about 5 ms per resolve locally, more on a cold connection), so the work is split
into five PRs a session can each finish, and none is urgent.

## What the code does today (fact sheet, 2026-12-12, base `17388381`; re-checked on `c4dca93d`)

| Action (file:line)                                | Calls that resolve, in order                                                                                                             | Resolves        | Profile fields the action uses            |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------- |
| `logBodyweightAction` (`actions.ts:81`)           | `getProfileByPublicId` :111 → `logBodyweight` (`entries.ts:276`, scope :280)                                                             | 2               | `id`                                      |
| `logLifeActivitiesAction` (`actions.ts:147`)      | `getProfileByPublicId` :180 → `logCheckinEntries` (`entries.ts:352`, :363)                                                               | 2               | `id`                                      |
| `editRoutineAction` (`actions.ts:438`)            | `getProfileByPublicId` :464 → `updateProfileRoutine` (`profiles.ts:270`, :274)                                                           | 2               | `id`                                      |
| `clearDayAction` (`clear-day-actions.ts:57`)      | `getProfileByPublicId` :68 → `clearDayEntries` (`entries.ts:640`, :644)                                                                  | 2               | `archived` (`clearDayOpenFor`, :71), `id` |
| `restoreClearAction` (`clear-day-actions.ts:103`) | `getProfileByPublicId` :116 → `restoreClearedDay` (`entries.ts:600`, :605)                                                               | 2               | `archived` (`dayOpenFor`, :123), `id`     |
| `renameAthleteAction` (`profile-actions.ts:84`)   | `getProfileByPublicId` :121 → `renameAthlete` (`profiles.ts:316`, :323)                                                                  | 2               | `id`                                      |
| `archiveAthleteAction` (`profile-actions.ts:247`) | `getProfileByPublicId` :216 → `archiveAthlete`: `getProfileByPublicId` :377, `getHouseholdScope` :380                                    | 3               | existence                                 |
| `restoreAthleteAction` (`profile-actions.ts:271`) | `getProfileByPublicId` :216 → `restoreAthlete`: :403, :406                                                                               | 3               | existence                                 |
| `editBodyweightAction` (`actions.ts:252`)         | profile :275 → `bodyweightRowDay` (`entries.ts:471`) → write (:441 or `clearBodyweightEntry` :486) → stale `ownedBodyweightValue` (:455) | 3; 4 when stale | `id`, `archived` (the blank-save refusal) |
| `editPracticeAction` (`actions.ts:360`)           | profile :371 → `practiceRowDay` (:503) → write (:512 or :522) → stale `ownedPracticeMinutes` (:536)                                      | 3; 4 when stale | `id`, `archived`                          |

Facts the design rests on:

- **F1.** No action uses `routine`, `kind`, `name`, `hasHistory` or `firstDay`. The only field beyond
  existence and the public id is `archived`, in four actions.
- **F2.** The miss report: `getProfileByPublicId` reports `resolve_profile` once on an unknown,
  deleted or other-household athlete (`profiles.ts:196`, `:231`); a non-uuid id returns `null` with
  no report (`:192`). The DAL's own miss returns emit nothing. `rowScope` reports the same event, the
  same way (`row-scope.ts:36-53`).
- **F3.** The DAL writes **throw** `PROFILE_NOT_FOUND` on a miss in six places: `logBodyweight`
  (`entries.ts:281` no scope, `:288` no athlete), `logCheckinEntries` (`:364`, `:371`),
  `restoreClearedDay` (`:606`, no scope only) and `clearDayEntries` (`:645`, no scope only). Today
  that is reachable only on a race, because the action has already refused. Once the action stops
  checking, every one becomes the main path and must answer a typed miss instead.
  ⚠️ **The two clears do not check the athlete at all in the DAL.** With a scope and another
  household's athlete, their writers answer `notFound` (`hide.ts:578-583`), which the DAL maps to
  `{ count: 0 }` / `{ restored: 0, keptHidden: 0 }` (`entries.ts:648`, `:610`), and the action
  answers that as success (`clear-day-actions.ts:96-101`: `count: 0` is "nothing left", a replay).
  So a missed athlete check there would be **silent, not loud**: PR 2 must add the check, not rely
  on a throw to surface it.
- **F4.** What re-checks ownership below the DAL, per action (corrected in v2):
  | Action                                                              | The writer's own check                                                                               | So the DAL's athlete check is                                                  |
  | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
  | `logBodyweight`                                                     | none: `insertBodyweightEntry` takes a trusted internal `profileId` (`writers/bodyweight.ts:211-213`) | the only guard                                                                 |
  | `logCheckinEntries`                                                 | none: `writeCheckinEntries` likewise (`writers/checkin.ts:29-33`)                                    | the only guard                                                                 |
  | `updateProfileRoutine`                                              | the update's own `isLiveProfile(publicId, scope)` WHERE (`profiles.ts:281`), DAL-local, no writer    | the WHERE is the guard                                                         |
  | edits (`editBodyweight`, `editPractice`, the two clears of a value) | `ownedEntryIds(scope)` (`writers/bodyweight.ts:63`, `writers/practice.ts:22`)                        | the refusal's source, not the only guard                                       |
  | `clearDayEntries`                                                   | `openProfile` and the archived check under `FOR SHARE` (`writers/hide.ts:581`)                       | the refusal's source                                                           |
  | `restoreClearedDay`                                                 | the athlete in the scope, but **no archived check** (`hide.ts:631-647`)                              | the refusal's source, and the action's `dayOpenFor` is the only archived check |
  | rename, archive, restore                                            | `isLiveProfile` in the writer (`writers/profile.ts:70-78`, `:255`, `:284`)                           | the refusal's source                                                           |
- **F5.** `reportScopeMiss` takes no scope and resolves again (`household.ts:651`), so a miss costs two
  resolves. The miss path is not what this row is about, and it stays as it is.
- **F6.** No test pins a resolve count for the ten. The precedent's pin is
  `row-actions.statements.test.ts:135-163`: the real action, the real DAL and resolver, over the
  recording pool (`lib/dal/recording-db.ts`), with Clerk's `auth()` counted and only the writers
  replaced. `lib/dal/day/day.test.ts:190-198` pins the DAL tier (`rowScope` once, `getHouseholdScope`
  never). A mocked resolver count alone cannot see a second resolving DAL call; the statements form
  can.
- **F7.** All ten are registered `scope: ACTION_SCOPE.profile` (`actions.registry.ts:18-23`,
  `clear-day-actions.registry.ts:13-14`, `profile-actions.registry.ts:25,39,41`). The profile arm of
  the matrix proves the wrong-household refusal by mocking `getProfileByPublicId` to `null` and
  asserting it was called with the body's id (`test/action-matrix.ts:563-601`). An action that stops
  calling it cannot pass that row, so each one **moves to `household`** with a `scopeMiss` thunk, as
  PERF-3 2a moved its four (`row-actions.registry.ts`, `row-actions.test.ts:142-181`). The household
  arm asserts less (no "no writer ran", `action-matrix.ts:620-652`), which is why `write-path.md`
  invariant 13 owes each such action its own foreign-id row (`row-actions.test.ts:245-258` form).

## Decisions

- **D1. The row writes' shape, action by action: the action's one DAL call resolves the scope and
  checks the athlete.** The action passes the parsed public id down; the DAL function resolves
  through a resolver that also checks the athlete, and answers a typed miss the action maps to the
  refusal it returns today. This is the shape `write-path.md` invariant 2 records ("the action's ONE
  DAL call resolves the scope once and hands it to helpers in the same layer"), and the one PERF-3 2a
  shipped.
- **D2. One new resolver, `athleteScope(publicId)`, in its own file `lib/dal/athlete-scope.ts`.**
  - **Returns** `Promise<{ scope: HouseholdScope; profileId: number; archived: boolean } | null>`.
    `profileId` is the internal `profiles.id`, selected by **the same statement** that carries the
    household conjunct (`isLiveProfile(publicId, scope)`), so the two log writers, which trust the id
    they are handed (F4), get it from the scoped read and from nothing else. It replaces the second
    `SELECT` in `logBodyweight` (`entries.ts:283-288`) and `logCheckinEntries` (`:366-371`). The
    internal id never leaves `lib/dal`: no action, DTO or result type carries it.
  - **Why a new file, not `day/row-scope.ts`** (changed from v1): three DAL modules call it
    (`day/`, `entries.ts`, `profiles.ts`), and `profiles.ts` importing from `day/` would invert the
    layering. `lib/dal/athlete-scope.ts` is owned by `write-path.md` (`apps/web/lib/dal/`).
    `rowScope` stays where it is and becomes `(await athleteScope(id))?.scope ?? null`, so there is
    one athlete check and one miss report for all fourteen writes.
  - **The statement**: `SELECT id, archived_at FROM profiles WHERE isLiveProfile(…) LIMIT 1`; no
    `EXISTS`, no `public_id` (it is the input). `archived_at` is read, never filtered on
    (`write-path.md` invariant 10: archived is a list filter, never a conjunct in `isLiveProfile`;
    restore must still find an archived athlete).
  - **Kept from `rowScope`**: the uuid guard (no query, no report on a non-uuid), and the single
    `reportScopeMiss({ action: resolve_profile, profilePublicId })` on a miss, with or without a
    scope.
  - **Its docblock says**: write-only (a page render keeps `getProfileByPublicId`, which `cache()`
    shares there); called **once per action, by the action's one DAL function**, which is what keeps
    `household.ts`'s constraint 1 ("one report site per kind of id per request",
    `household.ts:587-591`) true; and it names its consumers.
  - 🔴 **It returns a scope, so it is a household resolver**: PR 1a adds it to
    `packages/db/src/scope.test.ts` → `SCOPE_RESOLVERS` and to `lib/dal/scoped.test.ts`'s copy, and
    `write-path.md` invariant 2's list names it. `scoped.test.ts` reads any expression starting
    `await athleteScope(` as a resolved scope. The callers use the plain form
    (`const athlete = await athleteScope(id); if (!athlete) …`); v1's destructured example does not
    compile against `T | null` and is dropped.
- **D3. The day bound moves into the DAL as an argument, as the row writes do.** `lib/dal` may not
  read the time-zone cookie ("lib/dal + writers get day + tz as args"). Where a check needs today
  (`clearDayOpenFor`, `dayOpenFor`, the edits' row-day bound), the action reads
  `getActiveLocalDay()` and passes `today`; the DAL runs the same shared pure function
  (`packages/shared/src/day.ts:68-87`; for the edits, the shared `inWritableWindow` that
  `isWritableDay` wraps, `lib/entries/declared-day.ts:60-62`) with the archived flag from
  `athleteScope`. `amendDayRow(input, today)` is the precedent (`day.ts:121`).
- **D4. Every answer stays the same bytes, in the same order, and that is proved by a test the
  refactor does not edit.** Each PR's **first commit** adds a statements-style suite for its actions
  (F6's form: real action, real DAL, real `athleteScope` once it exists, recording pool, `auth()`
  counted, writers replaced). Its fixture answers each `profiles` statement by its own SQL text
  (`getProfileByPublicId`'s and `athleteScope`'s each get their own columns, since drizzle reads by
  position, `recording-db.ts:63-66`), never one row for every `/from "profiles"/`, or the refactor
  commit would have to edit the fixture. It holds one row per refusal in today's order, each asserting the
  exact refusal value, that no writer ran after it, and the revalidations, plus one success row with
  its counts. That commit is green on the code before the change. The refactor commit then edits
  **only the count lines** of that suite (resolves, `auth()`, membership lookups, statements); a
  reviewer reads the suite's diff between the two commits and sees nothing else move. The module's
  existing unit tests are edited where they mock `getProfileByPublicId`, and each PR lists those
  edits one for one.
- **D5. Rejected: a per-action memo of the principal and the scope** (for example an
  `AsyncLocalStorage` store set when the action starts, read by `getHouseholdScope`). The first
  reason is the guards: guard 5 (`scope.test.ts`) finds a resolver by its **name** in a source file
  outside `lib/dal`, and a `getStore()` call in a wrapper above `lib/dal` names no resolver, so the
  one mechanical check of "nothing above the DAL holds a scope" would not see it. The tenancy guard
  (`tenancy-is-not-cached.test.ts:87-90`) scans for `'use cache'`, `unstable_cache`, `cacheTag` and
  `export const revalidate`, not a store, so neither guard covers a cache keyed on a person. Its
  lifetime is also only as safe as every caller's use of `run` over `enterWith`. D1 removes the same
  queries and also the profile `SELECT` and `EXISTS` the actions never use (F1), with a pattern the
  guards already see. Not built; recorded so the next reader does not re-open it without a reason.
- **D6. Rejected: passing the scope from the action down.** Two panels rejected it
  (`write-path.md` invariant 2); nothing above `lib/dal` holds a scope.
- **D7. Out of scope: `enterMutation`'s own `auth()`.** It runs first so an unauthenticated flood is
  refused before the parse and the limiter (`pages-need-a-session.test.ts:454-457`). Sharing it with
  the scope's `auth()` would need D5's memo.
- **D8. The athlete miss is its own answer, never a writer's `notFound`.** Each converted DAL
  function returns a DAL-local union whose athlete-miss member is distinct
  (`{ athleteMissing: true }`), because two of them already return a writer `notFound` that means
  something else: a replay or "nothing left" for the clears (`entries.ts:610`, `:648`), a row that
  is not the athlete's for the edits (`actions.ts:381`, and the writer's `notFound` at `:396-398`). The action maps `athleteMissing` to
  today's athlete refusal and **returns before any `revalidatePath`**, including the unconditional
  ones that today run only after the athlete check passed (`actions.ts:196`,
  `clear-day-actions.ts:72-77`). No member carries a logged value (`entries.ts:582-589` is the
  precedent for keeping a stale value in the DAL); each PR's DAL test pins the result's keys.
- **D9. Each converted action moves from `profile` to `household` in its registry, in the PR that
  converts it** (F7). Per action, that PR: changes its registry entry to `ACTION_SCOPE.household`;
  gives its binding a `scopeMiss` thunk that makes its DAL function answer `athleteMissing`; adds it
  to `mutating-actions.test.ts`'s household list (one sorted line with its comment); adds one
  invariant-13 foreign-id row in its module's test (another household's athlete id reaches the DAL
  unchanged, the no-session bytes come back, nothing revalidated); and adds one DAL-tier miss case
  (the writer not called, one `resolve_profile` report). The household arm's byte-identical row
  replaces the profile arm's for that action, so the rows that **move** are named per PR below
  rather than claimed to "pass unchanged". `write-path.md` invariant 13's paragraph on household
  actions that carry an athlete id names each module as it moves, and its "`scope` is addressing"
  paragraph (`write-path.md:354-360`) gains the same sentence.

## The five PRs

Each is one concern, under 400 lines, and owes the lenses AGENTS.md → "Review by risk" names for
`lib/dal/**` and `*actions*.ts`: security, privacy and correctness, on Fable (household scope;
architecture dropped by the three-lens cap and named in each PR). Below the plan threshold each
records its review in the PR description. Order is by risk, lowest first. Rollback is in reverse
order: 4, 3, 2, 1b, 1a; each reverts alone once the ones after it are reverted, and none touches a
schema, data or a contract shape outside `lib/dal` and the action modules.

**Every PR touching an action module** names the lanes whose files it touches and asks the desk
before its claim (Q1).

### PR 1a — the resolver, with no behaviour change (`perf/td-action-scope-once-1a-resolver`)

| Path                                                               | Change | What & why                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/lib/dal/athlete-scope.ts`                                | NEW    | `athleteScope` (D2), with its docblock.                                                                                                                                                                                                                                       |
| `apps/web/lib/dal/athlete-scope.test.ts`                           | NEW    | Non-uuid → `null`, no query, no report; no scope → `null`, one report; other household, deleted, unknown → `null`, one report each; live → scope, `profileId`, `archived: false`; archived → `archived: true`; the statement carries the household conjunct and selects `id`. |
| `apps/web/lib/dal/day/row-scope.ts`                                | EDIT   | `rowScope` delegates to `athleteScope`; its docblock points there for the rules it no longer holds.                                                                                                                                                                           |
| `apps/web/lib/dal/day/row-scope.test.ts`                           | EDIT   | Still answers as before. Its fixture's profile row (`:21`) gains an `archived_at` column, since the statement now selects it.                                                                                                                                                 |
| `packages/db/src/scope.test.ts`, `apps/web/lib/dal/scoped.test.ts` | EDIT   | `SCOPE_RESOLVERS` gains `athleteScope`; the copy too. A planted fixture naming `athleteScope` outside `lib/dal` fails guard 5; `const a = await athleteScope(id)` reads as resolved.                                                                                          |
| `apps/web/app/p/[profileId]/actions.statements.test.ts`            | NEW    | D4's suite for PR 1b's three actions, green on today's code: per action, the refusal rows in today's order and a success row with today's counts (`auth()` 3, membership 2).                                                                                                  |
| `docs/features/write-path.md`, `docs/features/day-writers.md`      | EDIT   | Invariant 2's resolver list names `athleteScope`; `day-writers.md` (owns `lib/dal/day/`) says `rowScope` delegates.                                                                                                                                                           |

`rowScope`'s callers see one extra column read and no other change; `day.test.ts:190-198` and
`row-actions.statements.test.ts` run unchanged (they count `rowScope` and statements, not columns).

### PR 1b — the two logs and the routine (`perf/td-action-scope-once-1b-logs-routine`)

| Path                                                                                     | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/lib/dal/entries.ts`                                                            | EDIT   | `logBodyweight` and `logCheckinEntries` call `athleteScope(profilePublicId)` once, hand its `profileId` to the writer, and answer `{ athleteMissing: true }` instead of the four throws (F3, `:281/:288/:364/:371`). Their own `SELECT` of `profiles.id` goes. `quietDbErrors` wraps as today.                                                                                               |
| `apps/web/lib/dal/profiles.ts`                                                           | EDIT   | `updateProfileRoutine` calls `athleteScope`; its `null` miss is unchanged; the update keeps its `isLiveProfile` WHERE. Its docblock's "the caller resolves the profile first" sentences go.                                                                                                                                                                                                  |
| `apps/web/app/p/[profileId]/actions.ts`                                                  | EDIT   | `logBodyweightAction`, `logLifeActivitiesAction`, `editRoutineAction` drop `getProfileByPublicId` and map `athleteMissing` / `null` to `NO_PROFILE_LOG` / `NO_PROFILE_SAVE`, returning before any `revalidatePath` (D8). The two logs revalidate from the parsed id. `editRoutineAction` revalidates from `saved.id` (the canonical public id the update returns), never the raw form field. |
| `apps/web/app/p/[profileId]/actions.registry.ts`                                         | EDIT   | The three move to `household` (D9).                                                                                                                                                                                                                                                                                                                                                          |
| `apps/web/app/p/[profileId]/actions.test.ts`                                             | EDIT   | Three bindings gain `scopeMiss`; three foreign-id rows; the cases that mocked `getProfileByPublicId` for these three now drive the DAL's answer, listed one for one in the PR. An upper-case id to `editRoutineAction` saves and revalidates the lower-case path.                                                                                                                            |
| `apps/web/app/p/[profileId]/mutating-actions.test.ts`                                    | EDIT   | Three lines in the household list.                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/app/p/[profileId]/actions.statements.test.ts`                                  | EDIT   | Count lines only (D4): `auth()` 3 → 2, membership 2 → 1.                                                                                                                                                                                                                                                                                                                                     |
| `apps/web/lib/dal/entries.test.ts`, `entries-log-bodyweight.test.ts`, `profiles.test.ts` | EDIT   | Per DAL function: `athleteScope` once, `getHouseholdScope` never; the miss answers `athleteMissing` and the writer is not called. `entries.test.ts:124-141`'s household-conjunct proof moves to the statement that now supplies the INSERT's id. A non-uuid id to `updateProfileRoutine` → `null`, no query.                                                                                 |
| `packages/db/scripts/mutations/03-undo-1c-predicates.patch`                              | EDIT   | It has a hunk on `logCheckinEntries`' throw line; re-cut so it still applies and still turns `db:verify` red.                                                                                                                                                                                                                                                                                |
| `apps/web/lib/dal/household.ts`                                                          | EDIT   | Docblock only: constraint 1 (`:587-591`) names `athleteScope` as the report site for the converted writes, and drops them from "the profile-addressed actions funnel through `getProfileByPublicId`".                                                                                                                                                                                        |
| `docs/features/write-path.md`                                                            | EDIT   | Invariant 13 and the "`scope` is addressing" paragraph name the three; the "still resolve twice" sentence (`:423-424`) lists only what remains.                                                                                                                                                                                                                                              |

Order of refusals, before and after: session → zod → declared day (the two logs) → athlete → write.
Rows that move: the three actions' profile-arm rows ("refuses a profile outside the request's
household", "byte-identical to the no-session one") become household-arm rows plus a foreign-id row
each.

### PR 2 — Clear this day and Restore all (`perf/td-action-scope-once-2-clear-day`)

| Path                                                              | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/lib/dal/entries.ts`                                     | EDIT   | `clearDayEntries` and `restoreClearedDay` take `today`, resolve with `athleteScope`, run `clearDayOpenFor` / `dayOpenFor` with its `archived` (D3), and answer `{ athleteMissing: true }` or `{ closed: true }` before the writer; the two no-scope throws (`:606`, `:645`) go. This **adds** the DAL athlete check the clears lack today (F3 ⚠️). The writers keep their own checks under the lock (`hide.ts:581`). |
| `apps/web/app/p/[profileId]/clear-day-actions.ts`                 | EDIT   | Both read `getActiveLocalDay()` once, drop `getProfileByPublicId`, and map each typed answer to today's refusal; `athleteMissing` returns before any revalidate, `closed` revalidates as the closed-day refusal does today (`:72`).                                                                                                                                                                                  |
| `apps/web/app/p/[profileId]/clear-day-actions.registry.ts`        | EDIT   | Both move to `household` (D9).                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/app/p/[profileId]/clear-day-actions.test.ts`            | EDIT   | Two `scopeMiss` thunks, two foreign-id rows, mocked-profile cases re-homed one for one.                                                                                                                                                                                                                                                                                                                              |
| `apps/web/app/p/[profileId]/clear-day-actions.statements.test.ts` | NEW    | D4's suite, first commit on today's code; the refactor commit edits counts only. Rows include an archived athlete and yesterday's day, each refused with no write.                                                                                                                                                                                                                                                   |
| `apps/web/lib/dal/entries-restore-clear.test.ts`                  | EDIT   | `:82` and `:142` pin the throw; they now pin `athleteMissing`, with the writer not called.                                                                                                                                                                                                                                                                                                                           |
| `apps/web/lib/dal/writes-quiet-errors.test.ts`                    | EDIT   | The `:214-227` case ("a missing scope is still the plain refusal") is an intended edit: a missing scope now answers `athleteMissing`, still never a `DbWriteError`, still no writer call. The two `WRITES` rows gain `today`.                                                                                                                                                                                        |
| `apps/web/app/p/[profileId]/mutating-actions.test.ts`             | EDIT   | Two lines.                                                                                                                                                                                                                                                                                                                                                                                                           |
| `docs/features/delete-and-restore.md`                             | EDIT   | It owns `clear-day-actions*` and `entries-restore-clear.test.ts`: the athlete and open-day checks moved into the DAL.                                                                                                                                                                                                                                                                                                |
| `docs/features/write-path.md`                                     | EDIT   | Invariant 13 names the module; `:423-424` shrinks.                                                                                                                                                                                                                                                                                                                                                                   |

Order before and after: session → zod → athlete → day open (archived, then the bound) → write.

### PR 3 — rename, archive and restore an athlete (`perf/td-action-scope-once-3-athlete`)

**Starts after** the Tech-Debt row "A refusal on the add or rename form, submitted before
hydration, re-renders a blank form" merges (tech-debt-2's implementation PR): it edits
`profile-actions.ts` and its tests, so PR 3 starts from a `main` that has it.

| Path                                                  | Change | What & why                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/lib/dal/profiles.ts`                        | EDIT   | `renameAthlete`, `archiveAthlete`, `restoreAthlete` resolve with `athleteScope`; archive and restore drop their own `getProfileByPublicId` and second resolve (3 → 1). Archive's owner refusal stays `ownerScope(scope)` (`profiles.ts:383-387`) on the one scope, with `reportAuthorityRefusal` where it is. |
| `apps/web/app/p/profile-actions.ts`                   | EDIT   | `runAthleteStateAction` and `renameAthleteAction` drop `getProfileByPublicId`; `athleteMissing` maps to `NO_ATHLETE_SAVE`, as rename's `refused` and archive's `not_found` do today.                                                                                                                          |
| `apps/web/app/p/profile-actions.registry.ts`          | EDIT   | The three move to `household` (D9); the docblocks that say "`profile` because the body carries a `profileId`" are rewritten to the invariant-13 reason.                                                                                                                                                       |
| `apps/web/app/p/profile-actions.test.ts`              | EDIT   | Three `scopeMiss` thunks, three foreign-id rows, re-homed cases.                                                                                                                                                                                                                                              |
| `apps/web/app/p/profile-actions.statements.test.ts`   | NEW    | D4's suite, first commit on today's code.                                                                                                                                                                                                                                                                     |
| `apps/web/lib/dal/profiles-authority.test.ts`         | EDIT   | `:122`'s order test extends to the new order: a foreign id is `not_found` before the role is read, and a member's archive of an own athlete is `not_owner` with no write.                                                                                                                                     |
| `apps/web/app/p/[profileId]/mutating-actions.test.ts` | EDIT   | Three lines.                                                                                                                                                                                                                                                                                                  |
| `docs/features/write-path.md`                         | EDIT   | Invariant 11's order sentence; invariant 13; `:423-424`.                                                                                                                                                                                                                                                      |

Order before and after: session → zod → `athleteScope` → `ownerScope` (archive only) → write.

### PR 4 — the two edits (`perf/td-action-scope-once-4-edits`)

The largest change, last, because the order of four refusals moves into one DAL function.

| Path                                                    | Change | What & why                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/lib/dal/entries.ts`                           | EDIT   | New `amendBodyweight` and `amendPractice` (names to match `amendDayRow`), each taking the parsed input and `today`, each one `athleteScope`, the order below. Both branches (the clear and the edit) run inside `quietDbErrors` under today's operation names (`clearBodyweightEntry`, `editBodyweight`, `clearPracticeEntry`, `editPractice`).         |
| (same file)                                             | DELETE | Eight exported helpers lose their callers: `bodyweightRowDay`, `practiceRowDay`, `editBodyweight`, `clearBodyweightEntry`, `editPractice`, `clearPracticeEntry`, `ownedBodyweightValue`, `ownedPracticeMinutes`. Each is deleted or made module-private, so nothing outside the DAL function can resolve again.                                         |
| `apps/web/app/p/[profileId]/actions.ts`                 | EDIT   | `editBodyweightAction` and `editPracticeAction` call the one function and map each reason to today's message.                                                                                                                                                                                                                                           |
| `apps/web/app/p/[profileId]/actions.registry.ts`        | EDIT   | The two move to `household`; after this no app action is `profile`-addressed.                                                                                                                                                                                                                                                                           |
| `apps/web/app/p/[profileId]/actions.test.ts`            | EDIT   | Two `scopeMiss`, two foreign-id rows; `:706-812` and `:1021-1090` re-homed one for one into the DAL's tests, both replays included.                                                                                                                                                                                                                     |
| `apps/web/app/p/[profileId]/actions.statements.test.ts` | EDIT   | First commit: the two edits' rows on today's code. Refactor commit: counts only.                                                                                                                                                                                                                                                                        |
| `apps/web/lib/dal/writes-quiet-errors.test.ts`          | EDIT   | Four `WRITES` rows, one per branch per function (the clear and the edit of each), so no branch goes unproved. A row's name is today both the export the classification check reads (`:204-210`) and the operation in the error text (`:197`), so a row becomes `[export, operation, call]`; the four `READS` rows (`:178-181`) go with their functions. |
| `apps/web/app/p/[profileId]/mutating-actions.test.ts`   | EDIT   | Two lines, and a new pinned list beside the household one: the app's `profile`-addressed actions, empty, so the next one is read by a person.                                                                                                                                                                                                           |

The order, in two branches (only the edit re-reads stale, `actions.ts:320-344`, `:402-421`):

Both branches start the same: athlete → the row's day (the read `bodyweightRowDay` /
`practiceRowDay` makes today, now taking the scope; none → not found) → the bound
(`inWritableWindow(row.day, today)`; out → read-only day). Then (`actions.ts:290-343`, `:383-421`):

- **Clear (value `null`)**: the archived blank (an archived athlete's clear is refused, with **no**
  revalidate, `:294-300`, `:386`) → the clear → `cleared` is success; the writer's `stale` or
  `notFound` is refused as stale or not found. No re-read.
- **Edit (a value)**: no archived check (today has none on this branch) → the edit → a row
  written is success; on zero rows, the stale re-read (`ownedBodyweightValue` /
  `ownedPracticeMinutes`, module-private now, after the write, as today): none → not found, the same
  value → success (the replay, branch (b) of `actions.ts:252`'s docblock), another value → stale.

Each step answers a typed reason with no value in it (D8); nothing is reported but the athlete miss.
The actions revalidate on exactly the refusals they revalidate on today (every refusal past the
athlete check except the archived blank), and on both successes. Tests: the order table, one case per step, each proving no
later step ran; both replays; `athleteScope` once and `getHouseholdScope` never across the whole
call, the stale path included.

**The empty `profile` arm.** After PR 4 every app module's `PROFILE_ACTIONS` is empty, so its
`it.each([])` rows pass vacuously. That is safe and stays: each module's floor ("every action is
driven by exactly one addressing matrix", `action-matrix.ts:404-420`) still fails an action that
lands in neither arm, and `action-matrix.contract.test.ts` drives two `profile` entries
(`:104`, `:106`), so the arm itself keeps running rows. The arm is not deleted: a future action that
resolves its athlete in the action may still use it, and the new pinned list makes that a reviewed
choice.

## Test plan

- Each PR: D4's statements suite (first commit green on the old code, refactor commit edits counts
  only), the unit tests in its table, then `pnpm verify` on CI.
- Boundary tests (AGENTS.md: unauthenticated → refused, wrong owner → not found, bad body → zod
  refusal, replay → one effect): unauthenticated, bad body and replay run unchanged. **Wrong owner
  moves**, per D9, from the profile arm to the household arm plus a foreign-id row and a DAL-tier
  miss case; each PR lists its moved rows.
- `test/action-matrix.contract.test.ts` and `pages-need-a-session.test.ts` run unchanged: they pin
  the session check, the limiter and the refusal values, which this work must not move.
- `db:verify` and the mutation proofs run unchanged except the one patch PR 1b re-cuts; the
  two-household proof of `isLiveProfile` stays `db:verify`'s.
- e2e: `log-bodyweight.spec.ts`, `bodyweight-receipt.spec.ts`, `clear-day.spec.ts` and
  `athletes.spec.ts` (rename, archive, restore) drive these actions in a browser; each PR runs
  `pnpm e2e:local` before it opens, and names any of its actions no spec reaches.
- Measured, not assumed: each PR's description records the counts before and after for its actions,
  from its statements suite.

## Risks / rollback

| Risk                                                                                                           | Mitigation                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A DAL log write keeps throwing once the action stops checking, and the athlete error reaches `error.tsx` (F3). | Each PR converts every throw on its path to `athleteMissing`, and its statements suite drives an unknown, a deleted and another household's athlete through the real action.            |
| A clear with no DAL athlete check answers another household's athlete as a silent success (F3 ⚠️).             | PR 2 adds the check in the DAL; its foreign-id rows assert the no-session bytes, not `ok`.                                                                                              |
| A log writer is handed an internal id that did not come from a scoped read (F4).                               | D2: the id comes only from `athleteScope`'s statement, which carries the household conjunct; PR 1b's test pins that the INSERT's id comes from that statement.                          |
| A refusal changes its bytes or its order, and a crafted POST learns whether an athlete exists.                 | D4's suites, landed green before the change and not edited by it beyond counts; the household arm's byte-identical row per action. The two-household predicate itself is `db:verify`'s. |
| The miss report fires twice or not at all.                                                                     | `athleteScope` is the one reporter, called once per action (D2); the suites assert one `resolve_profile` probe per miss and none on a non-uuid.                                         |
| A new resolver the guards cannot see.                                                                          | D2: `SCOPE_RESOLVERS` and its copy in PR 1a, with fixtures.                                                                                                                             |
| A converted action keeps a `profile` registration and its wrong-household proof becomes vacuous.               | D9 per PR; the per-module floor; PR 4's pinned empty list.                                                                                                                              |
| PR 4 drops a stale-value or replay branch, or leaves a branch outside `quietDbErrors`.                         | Its two-branch order table, both replays re-homed one for one, and a `WRITES` row per branch.                                                                                           |
| Rollback.                                                                                                      | Reverse order (4, 3, 2, 1b, 1a); no schema, no data, no contract shape outside `lib/dal` and the action modules.                                                                        |

## Out of scope / deferred

- The miss path's second resolve inside `reportScopeMiss` (F5).
- `enterMutation`'s `auth()` (D7).
- Page renders: `cache()` already shares the scope there.
- Out-of-date comments, fixed in the PR that touches each file: `editRoutineAction`'s docblock
  (`actions.ts:433`) and `actions.ts:74-79` say the action re-resolves through
  `getProfileByPublicId` and the DAL maps a miss to a typed error (PR 1b); `household.ts:587-591` and
  `:521-522` (PR 1b, docblock only).
- The scope guard's self-exclusion skips every file named `*scope.test.ts` (`scope.test.ts:58`):
  its own Tech-Debt row, "The scope guard's self-exclusion skips every file named *scope.test.ts,
  not only itself". Note for PR 1a: `athlete-scope.test.ts` is one such file, so guard 5 does not
  scan it; it names `athleteScope` legitimately, inside `lib/dal`, either way.

## Open questions

- **Q1 (for the desk, at each claim): the action modules' owner.** `actions.ts`,
  `clear-day-actions.ts` and `profile-actions.ts` are the day page's and settings' action modules.
  Each implementation PR names the lanes whose files it touches and asks the desk before its claim.

## Review-response log (adversarial panel)

### Round 1 — v1 (2026-12-12): security, privacy, correctness, all on Fable

Architecture was dropped by the three-lens cap. A plan owes no Codex read. Comments on #1071:
security issuecomment-7652234645, privacy -7652234822, correctness -7652235033; verdicts
-7652237213. P0 0 · P1 7 (5 distinct, all hold) · P2 13.

| Finding                                                                                                                                                                                         | Severity | Verdict | Where v2 answers it                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1 = V1 = C1: the wrong-household rows cannot pass unchanged; each action moves to `household` with a `scopeMiss` and owes a foreign-id row                                                     | P1       | holds   | F7, D9; each PR's table; Test plan ("Wrong owner moves"); PR 4's empty-arm paragraph                                                                |
| S2 = C3: the log writers trust an internal id `athleteScope` did not return; F4 overstated                                                                                                      | P1       | holds   | D2 (`profileId` from the scoped statement); F4 rewritten per action; PR 1b's `entries.test.ts:124-141` line                                         |
| V2: `quietDbErrors` and its per-branch rows not named                                                                                                                                           | P1       | holds   | PR 4 (both branches wrapped, four `WRITES` rows, four `READS` rows go); PR 2's `:214-227` intended edit                                             |
| C2: order and bytes proved only by tests the refactor rewrites                                                                                                                                  | P1       | holds   | D4 (statements suite per PR, first commit green on the old code, counts-only edit); Risks row reworded (two-household predicates are `db:verify`'s) |
| S3 = V4 = C5: the athlete miss must be distinct from the writers' `notFound`; the clears' miss is silent                                                                                        | P2       | taken   | D8; F3 ⚠️; PR 2's table; the throw-pinning tests named (`entries-restore-clear.test.ts:82`, `:142`; `writes-quiet-errors.test.ts:214-227`)          |
| S4: PR 3 order line; `ownerScope`, not `isOwnerOf`                                                                                                                                              | P2       | taken   | PR 3's order line and `profiles-authority.test.ts:122` row                                                                                          |
| S5: D5 should lead with guard 5; tenancy test also matches `export const revalidate`                                                                                                            | P2       | taken   | D5                                                                                                                                                  |
| S6: `athleteScope`'s docblock: write-only, once per action                                                                                                                                      | P2       | taken   | D2                                                                                                                                                  |
| S7 = C4: `editRoutineAction` revalidates from a raw id                                                                                                                                          | P2       | taken   | PR 1b: `saved.id`, an upper-case case, a non-uuid DAL case                                                                                          |
| V3: PR 4's typed reasons carry no value                                                                                                                                                         | P2       | taken   | D8; PR 4                                                                                                                                            |
| V5 = C8 (part): the stale docblock is `household.ts:587-591` and others                                                                                                                         | P2       | taken   | PR 1b's `household.ts` row; Out of scope list                                                                                                       |
| C6: PR 4 has two branches; eight helpers; op names; re-home tests one for one                                                                                                                   | P2       | taken   | PR 4                                                                                                                                                |
| C7: guides (`day-writers.md`, `delete-and-restore.md`); the mutation patch; tables for PRs 2–4; split PR 1                                                                                      | P2       | taken   | PR 1a/1b split; tables for every PR; guide rows; the `03-undo-1c-predicates.patch` row                                                              |
| C8: cite drift (F3 lines; `day.ts:90-135`, `:121`; `clearDayAction` uses `id`); PR 3's gate by title                                                                                            | P2       | taken   | F3; Goal; D3; fact table; PR 3's "Starts after"                                                                                                     |
| Also (S, C): the destructured form does not compile; the log DAL functions take any `day`; `row-scope.test.ts:21` fixture; miss returns before `revalidatePath`; `write-path.md:423-424` per PR | P2       | taken   | D2; roadmap note; PR 1a; D8; each PR's guide row                                                                                                    |
| Outside the diff: `scope.test.ts:58` skips every `*scope.test.ts`                                                                                                                               | P2       | filed   | Tech-Debt row named in Out of scope                                                                                                                 |

**Author's changes in v2 beyond the findings** (for the re-check to read): `athleteScope` moves to
its own file `lib/dal/athlete-scope.ts` instead of `day/row-scope.ts` (D2 says why); it selects `id`
and `archived_at` and no longer `public_id`; PR 4 adds a pinned empty list of `profile`-addressed
actions to `mutating-actions.test.ts`; PR 4's order is corrected against `actions.ts:290-421`: the
archived blank guards the clear branch, not the edit (v1 had it on the edit).

### Round 1 re-checks — v2 (fix-only, 1d92eacc): security, privacy, correctness, on Opus

P0 0 · P1 0 on every lens; every round-1 P1 answered. Three new P2s and one placement note, each a
one-line change to this text that needs no re-check, taken in v2.1:

| Finding                                                                                                                            | Severity | Verdict | Where v2.1 answers it                                  |
| ---------------------------------------------------------------------------------------------------------------------------------- | -------- | ------- | ------------------------------------------------------ |
| V6: a `writes-quiet-errors.test.ts` row name is both the export key and the operation, so four rows cannot exist under two exports | P2       | taken   | PR 4's row: `[export, operation, call]`                |
| C9: a statements fixture that answers every `profiles` statement with one row breaks once `athleteScope` reads by position         | P2       | taken   | D4: each `profiles` statement answered by its own text |
| C10: `actions.ts:372` is the athlete miss itself                                                                                   | P2       | taken   | D8 cites `:381` and `:396-398`                         |
| C4 note: the upper-case case is an action test                                                                                     | P2       | taken   | moved to PR 1b's `actions.test.ts` row                 |
