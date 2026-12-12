# Tech debt — each athlete Server Action checks sign-in and family once, not two to four times

> Debt row: [tech-debt.md](../tech-debt.md) → "Ten Server Actions resolve the household two to four
> times per call" (PERF-3 2a, #841). No `plan.md` row: a tech-debt payoff. Implementation branches,
> one per PR below, claimed one at a time: `perf/td-action-scope-once-<n>-<slug>`.

> **Status: v1, in review (2026-12-12).** Plan only; no code in this PR.

_Roadmap alignment (2026-12-12): checked against the private roadmap; nothing to add here. Advances
no milestone and gates nothing. It removes repeated sign-in and membership reads; it adds no cache,
so ADR 0006 obligation 2 and `app/tenancy-is-not-cached.test.ts` are untouched. ADR 0010's native
transport calls the DAL, and each DAL function below keeps resolving its own scope, which is what
that transport needs (`0010-api-transports.md` §1)._

## Goal

React's `cache()` memoises within a render, and a Server Action's body runs before any render
(`docs/lessons.md:908-910`). So every DAL call an action makes that resolves the household pays for
one Clerk `auth()` and one membership query. Ten actions make two to four such calls: first
`getProfileByPublicId` in the action (one resolve, plus a full profile `SELECT` with an `EXISTS`
subquery, `lib/dal/profiles.ts:186-226`), then the DAL write (a second resolve), and in the two edit
actions a pre-read and a stale re-read (a third and fourth). PERF-3 2a fixed the four row writes the
same way this plan proposes (`lib/dal/day/row-scope.ts`, `lib/dal/day/day.ts:108-136`).

After this work each of the ten resolves the household **once**, inside the one DAL function it
calls, and the action stops calling `getProfileByPublicId`. With `enterMutation`'s own session check
(`app/p/mutation-entry.ts:112`), that is two `auth()` calls and one membership query per save,
instead of three to five and two to four. Every refusal a person or a crafted POST sees stays
byte-identical, and the unknown-athlete report still fires exactly once.

Impact is small (about 5 ms per resolve locally, more on a cold connection), so the work is split
into four PRs a session can each finish, and none is urgent.

## What the code does today (fact sheet, 2026-12-12, base `17388381`)

| Action (file:line)                                | Calls that resolve, in order                                                                                                             | Resolves        | Profile fields the action uses            |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------- |
| `logBodyweightAction` (`actions.ts:81`)           | `getProfileByPublicId` :111 → `logBodyweight` (`entries.ts:276`, scope :280)                                                             | 2               | `id`                                      |
| `logLifeActivitiesAction` (`actions.ts:147`)      | `getProfileByPublicId` :180 → `logCheckinEntries` (`entries.ts:352`, :363)                                                               | 2               | `id`                                      |
| `editRoutineAction` (`actions.ts:438`)            | `getProfileByPublicId` :464 → `updateProfileRoutine` (`profiles.ts:270`, :274)                                                           | 2               | `id`                                      |
| `clearDayAction` (`clear-day-actions.ts:57`)      | `getProfileByPublicId` :68 → `clearDayEntries` (`entries.ts:640`, :644)                                                                  | 2               | `archived` (`clearDayOpenFor`, :71)       |
| `restoreClearAction` (`clear-day-actions.ts:103`) | `getProfileByPublicId` :116 → `restoreClearedDay` (`entries.ts:600`, :605)                                                               | 2               | `archived` (`dayOpenFor`, :123), `id`     |
| `renameAthleteAction` (`profile-actions.ts:84`)   | `getProfileByPublicId` :121 → `renameAthlete` (`profiles.ts:316`, :323)                                                                  | 2               | `id`                                      |
| `archiveAthleteAction` (`profile-actions.ts:247`) | `getProfileByPublicId` :216 → `archiveAthlete`: `getProfileByPublicId` :377, `getHouseholdScope` :380                                    | 3               | existence                                 |
| `restoreAthleteAction` (`profile-actions.ts:271`) | `getProfileByPublicId` :216 → `restoreAthlete`: :403, :406                                                                               | 3               | existence                                 |
| `editBodyweightAction` (`actions.ts:252`)         | profile :275 → `bodyweightRowDay` (`entries.ts:471`) → write (:441 or `clearBodyweightEntry` :486) → stale `ownedBodyweightValue` (:455) | 3; 4 when stale | `id`, `archived` (the blank-save refusal) |
| `editPracticeAction` (`actions.ts:360`)           | profile :371 → `practiceRowDay` (:503) → write (:512 or :522) → stale `ownedPracticeMinutes` (:536)                                      | 3; 4 when stale | `id`, `archived`                          |

Facts the design rests on:

- **F1.** No action uses `routine`, `kind`, `name`, `hasHistory` or `firstDay`. The only field beyond
  existence is `archived`, in four actions.
- **F2.** The miss report: `getProfileByPublicId` reports `resolve_profile` once on an unknown,
  deleted or other-household athlete (`profiles.ts:196`, `:231`); a non-uuid id returns `null` with
  no report (`:192`). The DAL's own miss returns emit nothing. `rowScope` reports the same event, the
  same way (`row-scope.ts:36-53`).
- **F3.** Four DAL writes **throw** `PROFILE_NOT_FOUND` on a miss (`logBodyweight` `entries.ts:281`,
  `:287`; `logCheckinEntries` `:364`, `:369`; `clearDayEntries` `:645`; `restoreClearedDay` `:606`).
  Today that is reachable only on a race, because the action has already refused. Once the action
  stops checking, it becomes the main path, so each of them must answer a typed miss instead.
- **F4.** The writers re-check ownership inside their own statements (`writers/bodyweight.ts:63`,
  `writers/practice.ts:22` via `ownedEntryIds(scope)`; `writers/hide.ts:581`; `writers/profile.ts:70-78`,
  `:255`, `:284`). The DAL's athlete check is the refusal's source, not the only guard.
- **F5.** `reportScopeMiss` takes no scope and resolves again (`household.ts:651`), so a miss costs two
  resolves. The miss path is not what this row is about, and it stays as it is.
- **F6.** No test pins a resolve count for the ten. `lib/dal/day/day.test.ts:190-198` pins the row
  writes' (`rowScope` once each, `getHouseholdScope` never), and is the precedent for the new tests.

## Decisions

- **D1. The row writes' shape, action by action: the action's one DAL call resolves the scope and
  checks the athlete.** The action passes the parsed public id down; the DAL function resolves
  through a resolver that also checks the athlete, and answers a typed miss the action maps to the
  refusal it returns today. This is the shape `write-path.md` invariant 2 records ("the action's ONE
  DAL call resolves the scope once and hands it to helpers in the same layer"), and the one PERF-3 2a
  shipped.
- **D2. One new resolver, `athleteScope(publicId)`, returns the scope and the athlete's archived
  flag.** It lives in `lib/dal/day/row-scope.ts` beside `rowScope`, and `rowScope` becomes
  `(await athleteScope(id))?.scope ?? null`, so there is one athlete check and one miss report for
  all fourteen writes. Its `SELECT` adds `archived_at` to the `public_id` it already reads; no
  `EXISTS`. It keeps `rowScope`'s uuid guard (no query, no report on a non-uuid), its
  `isLiveProfile(id, scope)` predicate and its single `reportScopeMiss(resolve_profile)` on a miss.
  Return type: `Promise<{ scope: HouseholdScope; archived: boolean } | null>`. 🔴 It returns a scope,
  so it is a household resolver: PR 1 adds it to `packages/db/src/scope.test.ts` → `SCOPE_RESOLVERS`
  and to `lib/dal/scoped.test.ts`'s copy, and `write-path.md` invariant 2's list names it.
  - ⚠️ `scoped.test.ts` reads `await <resolver>(` as a resolved scope. `const a = await
athleteScope(id)` matches; destructuring (`const { scope } = await athleteScope(id)`) also starts
    with `await athleteScope(`, so it matches too. PR 1 proves both forms with the test's fixtures.
- **D3. The day bound moves into the DAL as an argument, as the row writes do.** `lib/dal` may not
  read the time-zone cookie ("lib/dal + writers get day + tz as args"). Where a check needs today
  (`clearDayOpenFor`, `dayOpenFor`, the edits' row-day bound), the action reads
  `getActiveLocalDay()` and passes `today`; the DAL runs the same shared pure function
  (`packages/shared/src/day.ts:68-87`; for the edits, the shared `inWritableWindow` that
  `isWritableDay` wraps, `lib/entries/declared-day.ts:60-62`) with the archived flag from
  `athleteScope`. `amendDayRow(input, today)` is the precedent (`day.ts:122`).
- **D4. Every answer stays the same bytes, in the same order.** Each PR lists, per action, the order
  of refusals before and after, and its tests assert each refusal's exact value and that no write
  runs after it. In particular the unknown-athlete answer stays identical to the no-session one where
  `test/action-matrix.ts` pins that today.
- **D5. Rejected: a per-action memo of the principal and the scope** (for example an
  `AsyncLocalStorage` store set when the action starts, read by `getHouseholdScope`). It would be
  smaller (one file and a wrapper per action), but it is a cache keyed on a person, a new mechanism
  no guard checks (`tenancy-is-not-cached.test.ts` scans for `'use cache'`, `unstable_cache` and
  `cacheTag`, not a store), and its lifetime is only as safe as every caller's use of `run` over
  `enterWith`. D1 removes the same queries and also the profile `SELECT` and `EXISTS` the actions
  never use (F1), with a pattern the guards already see. Not built; recorded so the next reader does
  not re-open it without a reason.
- **D6. Rejected: passing the scope from the action down.** Two panels rejected it
  (`write-path.md` invariant 2); nothing above `lib/dal` holds a scope.
- **D7. Out of scope: `enterMutation`'s own `auth()`.** It runs first so an unauthenticated flood is
  refused before the parse and the limiter (`pages-need-a-session.test.ts:454-457`). Sharing it with
  the scope's `auth()` would need D5's memo.

## The four PRs

Each is one concern, under 400 lines, and owes the lenses AGENTS.md → "Review by risk" names for
`lib/dal/**` and `*actions*.ts`: security, privacy and correctness, on Fable (household scope;
architecture dropped by the three-lens cap and named in each PR). Below the plan threshold each
records its review in the PR description. Order is by risk, lowest first.

### PR 1 — the resolver, and the three simple saves (`perf/td-action-scope-once-1-resolver`)

| Path                                                               | Change   | What & why                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/lib/dal/day/row-scope.ts`                                | EDIT     | Add `athleteScope` (D2); `rowScope` delegates to it. The docblock moves to `athleteScope` and names its consumers.                                                                                                                                       |
| `apps/web/lib/dal/day/row-scope.test.ts`                           | EDIT/NEW | `athleteScope`: non-uuid → `null`, no query, no report; no scope → `null`, one report; other household, deleted, unknown → `null`, one report each; live → scope and `archived: false`; archived → `archived: true`. `rowScope` still answers as before. |
| `packages/db/src/scope.test.ts`, `apps/web/lib/dal/scoped.test.ts` | EDIT     | `SCOPE_RESOLVERS` gains `athleteScope`; the copy too. A planted fixture naming `athleteScope` outside `lib/dal` fails guard 5; the destructured form reads as resolved (D2 ⚠️).                                                                          |
| `apps/web/lib/dal/entries.ts`                                      | EDIT     | `logBodyweight` and `logCheckinEntries` resolve with `athleteScope(profilePublicId)` and answer `{ notFound: true }` on a miss instead of throwing (F3). The writers are unchanged.                                                                      |
| `apps/web/lib/dal/profiles.ts`                                     | EDIT     | `updateProfileRoutine` resolves with `athleteScope`; its `null` miss is unchanged.                                                                                                                                                                       |
| `apps/web/app/p/[profileId]/actions.ts`                            | EDIT     | `logBodyweightAction`, `logLifeActivitiesAction`, `editRoutineAction` drop `getProfileByPublicId`, pass the parsed id, and map `notFound` / `null` to `NO_PROFILE_LOG` / `NO_PROFILE_SAVE` exactly as before. `revalidatePath` uses the parsed id.       |
| the three actions' tests, `entries.test.ts`, `profiles.test.ts`    | EDIT     | Per DAL function: `athleteScope` called once, `getHouseholdScope` never (the `day.test.ts:190-198` form). Per action: `getProfileByPublicId` not called; each refusal's value unchanged.                                                                 |
| `docs/features/write-path.md`                                      | EDIT     | Invariant 2 names `athleteScope` with `rowScope`, and the "still resolve twice" sentence lists only what remains.                                                                                                                                        |

Order of refusals, unchanged: session → zod → declared day (the two logs) → athlete → write.

### PR 2 — Clear this day and Restore all (`perf/td-action-scope-once-2-clear-day`)

- `clearDayEntries` and `restoreClearedDay` take `today` and the athlete's public id, resolve with
  `athleteScope`, run `clearDayOpenFor` / `dayOpenFor` with its `archived` (D3), and answer typed
  `notFound` and `closed` results instead of throwing (F3). The writers keep their own archived check
  under the lock (`hide.ts:581`).
- The two actions read `getActiveLocalDay()` once, drop `getProfileByPublicId`, and map each typed
  answer to today's refusal.
- Order before and after: session → zod → athlete → day open → write. Tests as in PR 1, plus an
  archived athlete and yesterday's day each refused with no write.

### PR 3 — rename, archive and restore an athlete (`perf/td-action-scope-once-3-athlete`)

- `renameAthlete`, `archiveAthlete` and `restoreAthlete` resolve with `athleteScope`; archive and
  restore drop their own `getProfileByPublicId` and second resolve (3 → 1). Archive's owner check
  reads the role from the same scope (`isOwnerOf`, `writers/profile.ts:255`), and
  `reportAuthorityRefusal` stays where it is.
- `runAthleteStateAction` and `renameAthleteAction` drop `getProfileByPublicId`; `renameAthlete`'s
  `{ ok: false, reason: 'refused' }` on a miss is mapped to the same `NO_ATHLETE_SAVE` as today.
- ⚠️ **After the add/rename refusal work merges** (Tech-Debt rank 196, claimed by another lane on
  2026-12-12): it edits `profile-actions.ts` and its tests. PR 3 starts from a `main` that has it.

### PR 4 — the two edits (`perf/td-action-scope-once-4-edits`)

The largest change, last, because the order of four refusals moves into one DAL function.

- New DAL functions `amendBodyweight` and `amendPractice` (names to match `amendDayRow`) take the
  parsed input and `today`, and do, in this order and under one `athleteScope`: athlete → the row's
  day (the reads `bodyweightRowDay` / `practiceRowDay` make today, now taking the scope) → the bound
  (`inWritableWindow(row.day, today)`, the check `resolveDeclaredDay` applies through
  `isWritableDay`) → the archived blank
  (value `null` on an archived athlete) → the clear or the edit → on zero rows, the stale re-read
  (`ownedBodyweightValue` / `ownedPracticeMinutes`, after the write, as today). Each step answers a
  typed reason; nothing is reported but the athlete miss.
- The actions map each reason to the message they return today, revalidate on exactly the refusals
  they revalidate on today (every refusal past the athlete check except the archived blank), and keep
  replay (branch (b) of the docblock at `actions.ts:252`) answering the same success.
- The four exported pre-read and re-read helpers lose their callers; each is deleted or made
  module-private in the same PR, so nothing outside the DAL function can resolve again.
- Tests: the order table, one case per step, each proving no later step ran; a replay returns the
  same answer; `athleteScope` once and `getHouseholdScope` never across the whole call, the stale
  path included.

## Test plan

- Each PR: the unit tests above, then `pnpm verify` on CI. The boundary tests AGENTS.md requires
  (unauthenticated → refused, wrong owner → not found, bad body → zod refusal, replay → one effect)
  already exist for all ten and must pass unchanged; a PR that edits one says why.
- `test/action-matrix.contract.test.ts` and `pages-need-a-session.test.ts` run unchanged: they pin
  the session check, the limiter and the refusal values, which this work must not move.
- e2e: `log-bodyweight.spec.ts`, `bodyweight-receipt.spec.ts`, `clear-day.spec.ts` and
  `athletes.spec.ts` (rename, archive, restore) drive these actions in a browser; each PR runs
  `pnpm e2e:local` before it opens, and names any of its actions no spec reaches.
- Measured, not assumed: each PR's description records the resolve count before and after for its
  actions, from the new tests.

## Risks / rollback

| Risk                                                                                                                 | Mitigation                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A DAL write keeps throwing on a miss once the action stops checking, and the athlete error reaches `error.tsx` (F3). | Each PR converts every throw on its path to a typed answer, and tests the unknown, deleted and other-household athlete through the action. |
| A refusal changes its bytes or its order, and a crafted POST learns whether an athlete exists.                       | D4: the per-action order tables, exact-value assertions, and the action matrix unchanged.                                                  |
| The miss report fires twice or not at all.                                                                           | `athleteScope` is the one reporter; tests assert one `reportScopeMiss` per miss and none on a non-uuid.                                    |
| A new resolver the guards cannot see.                                                                                | D2: `SCOPE_RESOLVERS` and its copy in PR 1, with fixtures for the call and the destructured form.                                          |
| PR 4 drops the stale-value or replay branch of an edit.                                                              | Its order table covers both branches; the replay test is one of the boundary tests.                                                        |
| Rollback.                                                                                                            | Each PR reverts alone; no schema, no data, no contract shape outside `lib/dal` and the action modules.                                     |

## Out of scope / deferred

- The miss path's second resolve inside `reportScopeMiss` (F5).
- `enterMutation`'s `auth()` (D7).
- Page renders: `cache()` already shares the scope there.
- Two comments the fact sheet found out of date, fixed in the PR that touches each file:
  `editRoutineAction`'s docblock says the DAL maps a missing profile to a typed error (it returns
  `null`, `profiles.ts:270-288`), and `household.ts:594-596` says a miss never resolves a second time
  (F5 shows it does).

## Open questions

- **Q1 (for the desk, at each claim): the action modules' owner.** `actions.ts`,
  `clear-day-actions.ts` and `profile-actions.ts` are the day page's and settings' action modules.
  Each implementation PR names the lanes whose files it touches and asks the desk before its claim.

## Review-response log (adversarial panel)

_Pending: round 1 (security, privacy, correctness on Fable)._
