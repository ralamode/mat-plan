---
feature: The write path (DAL, actions, idempotency)
owns:
  - apps/web/lib/dal/
  - apps/web/app/p/[profileId]/actions.ts
  - apps/web/app/p/[profileId]/action-state.ts
  # AUTH-1 1c-3b, narrowed at 1d: the session + limiter for all seven mutations live in ONE function, so
  # the blast radius of an edit here is every write in the app. The enumeration it is checked against
  # lives next to it.
  # WP-1 moved this up out of the dynamic segment so every `/p` action module can import it by
  # ONE pinned alias (`@/app/p/mutation-entry`) — see invariant 1.
  - apps/web/app/p/mutation-entry.ts
  - apps/web/app/p/[profileId]/mutating-actions.ts
  # FAM-1 step 0b: the registry is one file per Server Action module, and the refusal matrices are
  # one shared suite each module's own test calls. These four are the pieces this guide's own two
  # modules carry, plus the shared suite. A NEW module's `*.registry.ts` sits in its own directory
  # and belongs to that directory's guide, never to this list (invariant 1).
  - apps/web/app/p/[profileId]/actions.registry.ts
  - apps/web/app/p/profile-actions.registry.ts
  - apps/web/test/action-matrix.ts
  - apps/web/test/action-registry.ts
  # Beta 1 chunk 0, PR 6b: the boundary mocks the action tests repeat (`next/cache`,
  # `next/navigation`, the partial limiter), and the case table's session and today, written once.
  - apps/web/test/action-boundaries.ts
  # PROF-1 a-r: the household-level athlete actions, and the FIRST second Server Action module in the
  # app. WP-1 made the boundary suites scan every `'use server'` module rather than `actions.ts`
  # alone, which is what makes this module covered the moment it appears — see invariant 1.
  - apps/web/app/p/profile-actions.ts
  - packages/db/src/writers/
  - packages/db/src/client.ts
  - packages/db/src/scope.ts
  - packages/db/src/queries/household-profiles.ts
  - packages/db/src/queries/household-scope.ts
  # GROUP-1 PR 1: the group's name, its rename's proofs and its race with an erasure.
  - packages/db/src/queries/household-name.ts
  - packages/db/scripts/verify/household.ts
  - packages/db/scripts/concurrency/household.ts
  - packages/db/src/queries/export-month.ts
  - packages/db/src/queries/household-movements.ts
  - packages/db/src/queries/shown-item-name.ts
  - packages/db/scripts/verify/movement-rename.ts
  - packages/db/scripts/concurrency/movement-rename.ts
  - packages/db/src/queries/live-sets.ts
  - packages/db/src/queries/last-bodyweight.ts
  # V1-22 chunk 2: the ONE renderer for the CSV's `prescribed` column, plus the live-match composer
  # the log-time writer and the export both call — one definition, two packages, and a byte
  # permanence invariant that lives BETWEEN them. No guide owned it when written.
  - packages/shared/src/csv/prescribed.ts
  # ⚠️ `apps/web/lib/csv/`, NOT `lib/programming/`, and the directory matters: `programming.md` owns
  # `apps/web/lib/programming/` BY PREFIX, so a file placed there and listed here would be owned
  # TWICE — and `guides:check` is per-guide, so every later touch would have to edit both guides or
  # fail CI. It is an export-path concern in any case.
  - packages/db/src/queries/export-prescribed.ts
  # TEN-1 1c made seedProgram household-scoped. Since FAM-1 step 1 it runs only on test databases
  # (seed(db, { fixtures: true })); production's seed no longer calls it.
  - packages/db/src/seed.ts
---

# The write path

**Read this before adding a Server Action, a DAL function, or anything that writes.**

## What this is

Every mutation in the app goes through the same three-layer seam: a thin Server Action validates, a
`server-only` DAL function authorizes and shapes, and a writer in `packages/db` performs the actual
SQL in one transaction. Reads that are batch or external go through Route Handlers instead.

The layering is not ceremony — it is what makes ownership checks testable and what keeps a crafted
POST from reaching the database.

## The map

```mermaid
flowchart LR
  CLIENT["client component<br/>useActionState"] -->|"FormData"| ACTION

  subgraph action["'use server' — a PUBLIC endpoint"]
    ACTION["actions.ts<br/>1. zod-validate ALL input<br/>2. call the DAL<br/>3. revalidatePath"]
  end

  subgraph dal["lib/dal/* — import 'server-only'"]
    SCOPE["getHouseholdScope()<br/>THE household scope point<br/>0 rows → null (dark) · ≥2 → throw"]
    DALFN["1. resolve the SCOPE<br/>2. authorize OWNERSHIP<br/>public_id ∧ live ∧ household_id<br/>3. return a minimal DTO"]
    SCOPE --> DALFN
  end

  subgraph writer["packages/db/src/writers"]
    TX["CREATE: ONE transaction<br/>profile resolved by public_id IN-TX<br/>per-row ON CONFLICT"]
    UPD["AMEND: ONE guarded UPDATE, no tx<br/>shape + ownership + seen-value in the WHERE<br/>null → re-read, branch"]
    CLR["CLEAR (blank amend): ONE tx<br/>lock the row FOR UPDATE OF entries<br/>compare unit + seen-value in JS → hideEntries"]
  end

  ACTION --> DALFN --> TX --> DB[(postgres)]
  DALFN --> UPD --> DB
  DALFN --> CLR --> DB
  ACTION -->|"typed envelope<br/>{ok:false, error, fieldErrors?}"| CLIENT
  TX -.->|"throws"| ERRBOUND["error.tsx + Sentry"]
```

## Files

| File / dir                                     | What it is for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/p/[profileId]/actions.ts`                 | The **per-athlete DAY** Server Actions — five since FAM-1 12f PR 3 removed the old forms' three (check-ins, a strength session, a set edit), each addressed by the route's `profileId`: four log or amend, one saves a routine. Thin by contract: validate → DAL → revalidate. (This read "the **logging** Server Actions", which `editRoutineAction` is not.)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `app/p/profile-actions.ts`                     | The **athlete-management** Server Actions (PROF-1): `renameAthleteAction`, `archiveAthleteAction`, `restoreAthleteAction`, and **`addAthleteAction` — the first HOUSEHOLD-scoped action** (a-1w): no `profileId` in its body, so see invariant 13 for what proves its isolation. 🔴 **The two id-only actions share one local helper, and the ONE thing it does not absorb is `enterMutation`** — each action opens with its own, because `app/pages-need-a-session.test.ts` scans each exported action's own body and a boundary check hidden one call deep is one a reader of the action cannot see. **Share the plumbing; never share the boundary.** A separate module because these manage athletes rather than log against one, and a-1's `addAthleteAction` carries no `profileId` at all — so it cannot live under a segment named by one. ⚠️ Its refusal is `NO_ATHLETE_SAVE`, deliberately a different string from `NO_PROFILE_*` (PUX-8: "athlete" is the human noun, "profile" the schema's).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `packages/db/src/writers/profile.ts`           | `renameProfile` — one guarded `UPDATE profiles SET name`. 🔴 **It is in `packages/db` while `updateProfileRoutine` is not, and the reason is specific:** acceptance criterion 4 is a **row count** ("write nothing"), which only a real database can report — so `db:verify` runs this function against two households, in both directions. Read its docblock before adding a second writer here.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `packages/db/src/writers/household.ts`         | `renameHousehold` (`GROUP-1`): an admin renames their own group. It takes an `OwnerScope`, reads the stored name through `queries/household-name.ts`, and makes one guarded `UPDATE households SET name`. Invariant 4c below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `lib/dal/household-settings.ts`                | `getHouseholdName()` and `renameCallersHousehold()`, the one importer of the two above (`program-imports.test.ts`). A member is answered `not_owner` before the writer runs. `app/settings/actions.ts` calls the rename; no page calls either yet.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `action-state.ts`                              | The shared typed envelope + `INITIAL_ACTION_STATE` that `useActionState` starts from. `typed` echoes what was typed on six named refusals of the add and rename actions, so a form that mounts from a no-JS answer starts from it; never on a refusal pinned byte-identical to the no-session answer ([plan](../plans/td-unhydrated-refusal.md), D1). `checkWeights` is for Restore: the weights to look at while the athlete is still archived ([program-contract.md](./program-contract.md) invariant 46). Nothing sets it yet.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `mutating-actions.ts`, `*.registry.ts`         | **The action registry: one file per Server Action module** (FAM-1 step 0b). `mutating-actions.ts` holds the entry types (`MatrixEntry`, `ExcludedEntry`, `ActionRegistry`) and, in its docblock, the three files a new module adds. The entries are in `actions.registry.ts` and `profile-actions.registry.ts`, each beside its module, each `as const satisfies ActionRegistry`. 🔴 **There is no hand-written merge**: see invariant 1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `apps/web/test/action-matrix.ts`               | **`describeActionMatrices`: the refusal matrices, as one function** each module's own test calls over its own registry (unauth, rate-limited, wrong household, household scope miss, byte-identical refusals). It also holds the binding types that make a missing binding a compile error; `test/action-matrix.test.ts` pins them. ⚠️ The calling test must `vi.mock` six boundaries, listed in its docblock (`refresh` joined `revalidatePath` at PERF-3 2a, so a refusal that refreshes the router is red), and the suite's first case names any that is not mocked. **It drives both envelopes** (contract change C7): a form action, and an action that speaks the FAM-1 contract (`refusal: TRANSPORT_REFUSALS` in its registry); `test/action-matrix.contract.test.ts` proves the second. `describeMatrixRows` is the rows without the three module-on-disk checks, exported for that test alone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/test/action-registry.ts`             | TEST SUPPORT: finds each module's `*.registry.ts` by name and merges them into `MUTATING_ACTIONS`. ⚠️ It starts from the modules, not from a glob of registries, so a module with no registry is a named `null` that `action-wiring.test.ts` fails on, rather than an absence nothing notices.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/test/action-boundaries.ts`           | TEST SUPPORT: the `vi.mock` factories every action test repeats (`next/cache`, a throwing `redirect`, the partial limiter), plus the case table's signed-in login and today. The `vi.mock` calls stay in each file, because they are hoisted per file. No `@/lib/env` factory: the bypass predicate is named only where `bypass-is-contained.test.ts` allows.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `lib/dal/`                                     | All Drizzle access and all `process.env` reads. `import 'server-only'`. Returns DTOs, not rows.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `lib/dal/profiles.ts`                          | The archive's `not_owner` is the shared word (`@mat-plan/shared`, `caller-words.ts`). ⚠️ **Holds `updateProfileRoutine`, the one writer still DAL-local.** 🔴 **That is a BOUND, not a principle:** it stays here until ACT-1 retires the routine editor, because moving a shipped writer is a diff with no behavioural question in it and that editor is on its way out. Do **not** read it as _"a writer is shared iff its refusal was phrased as an acceptance criterion"_ — that is how `renameProfile`'s placement happened to be argued, and the next author (`createProfile`, archive/restore, V1-9b) cannot apply it from the code. **The usable rule is the `writers/` row's: a write whose REFUSAL is itself the behaviour under test belongs there, because a row count needs a real database.** Its foreign-id refusal is therefore proven only by the exact-WHERE case in `profiles.test.ts`, accepted until ACT-1 ([plan](../plans/td-routine-editor-authz.md) § 2). Also the one READ that resolves untrusted JSONB: `getProfileByPublicId` maps `routine_config` through `resolveProfileRoutine`, which pairs the membership set (the whole catalog) with the neutral first-run fallback — see [programming](./programming.md) invariant 5. Never pass those two lists by hand.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `lib/dal/household.ts`                         | **`getHouseholdScope()`** — the ONE place in the repo that derives a household from a request, plus `reportScopeMiss` (ADR 0006's miss-path event). AUTH-1 replaces only this body. Its comments name the no-household screen's copy, `NO_HOUSEHOLD_COPY`, now in `components/onboarding/onboarding-copy.ts` (BETA1-G1 chunk 0 PR 9).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `lib/dal/db.ts`                                | The app's one pool and Drizzle client. `handleDroppedConnections` keeps a dropped connection from being an uncaught exception, and gives back the pool place of one in use, which drizzle does not do when `BEGIN` fails (`db.test.ts`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `lib/dal/recording-db.ts`                      | TEST SUPPORT: a Drizzle client over a recording pg pool, for emitted-SQL proofs of reads `db:verify` cannot execute (they are `server-only`). Rows are ARRAYS — drizzle queries with `rowMode: 'array'`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `packages/db/src/scope.ts`                     | `HouseholdScope` (branded, carrying **`householdId` AND `role`** since `PROF-1 b-s`) + `householdScopeForRequest`. 🔴 **The role is AUTHORITY, so two modules may name `scope.role` and `src/scope.test.ts` lists both with a reason:** this file _narrows the type_ (`ownerScope()` → `OwnerScope`, a second brand), and `writers/ownership.ts` _turns it into SQL_ (`isOwnerOf`). ⚠️ **The brand is not the whole guard and must not be sold as one** — it makes a non-owner caller a COMPILE error (pinned by an `@ts-expect-error`, which fails as `TS2578` if the brand erodes), while a **one-word** `as OwnerScope` still compiles (a subtype cast), which is why `src/scope.test.ts` guards that cast lexically: `ownerScope()` and one named `verify.ts` forgery are its only allowed sites. 🔴 **`isOwnerOf` is NOT a database-side check** — this row called the SQL conjunct "the half that survives a forgery", and it is not: it emits `$1 = $2` over the scope's own role field, reads no column, and a forgery that writes `role: 'owner'` passes it. The **only** authority is the single live-row read in `queries/household-membership.ts`. What the conjunct buys is that a lost narrowing matches **0 rows** instead of writing, which `db:verify` proves and patch `14` proves can fail; patch `15` pins the role's source. `householdScopeForScript` lives in `writers/household-scope-script.ts`, which the package barrel does **not** re-export — so `apps/web` cannot reach it by **module resolution**, so nothing in `apps/web` can mint one; the one fixture script that derived one instead was removed on 2026-11-20 (below). `PRIV-3`'s erasure core (`src/erasure/erase.ts`) is not one of its callers: it takes an `OwnerScope`, which its caller mints there and narrows with `ownerScope()` (the module's "Who may call it").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `packages/shared/src/csv/prescribed.ts`        | **The `prescribed` column, defined once** (V1-22 chunk 2). `formatPrescribedForExport` renders `SETSxREPS [@ load]`, hoisted VERBATIM from an inline composer in `export.ts` — truthiness included, because it renders bytes that already exist in every exported month. `liveMatchesByKey` folds a day's program to `movement_id → string`, with the ambiguity rule (a movement programmed twice in one day renders `''`, never an arbitrary pick). 🔴 **The legacy log-time writer and the export both called these** (the writer is deleted, LEGACY-1), which made "the frozen path and the live path agree" structural rather than a test's assertion. ✅ **Its `movement_id` key is final, not provisional** — the docblock's "a `PICK-1` invariant schedules a later PR to replace" the slug proxy was retired at `PICK-1` PR 3, because chunk 2 keyed BOTH sides on the id when it shipped (`movement-picker.md` invariant 7).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `packages/db/src/queries/export-prescribed.ts` | `resolvePrescribed` — **frozen first, live only on NULL** (beside the fold since FAM-1 14a's review; `db:verify`'s export proof fills `prescribed` through it, but its rows are all snapshotted, so the `??` guard is pinned by its unit test, not by the proof). 🔴 Pure, and in its own module, because the expression it holds is the most dangerous in the chunk: `\|\|` in place of `??` sends every frozen `''` back to today's program, and `''` is what 11 of the 13 seeded prescriptions render. Inline in the DAL it had no unit-level pin; a probe proved the equivalent mutation at the _writer_ is harmless, so only this one needed the module.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `packages/db/src/queries/`                     | The single-sourced, security-load-bearing reads: `household-profiles.ts` (the picker — the whole isolation boundary under ADR 0006), `household-scope.ts` (the resolver's own probe), `export-month.ts`. Owned by name, not by prefix: `program-day.ts` belongs to [programming](./programming.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `packages/db/src/writers/`                     | The write cores — transactional creates, single guarded-UPDATE amends — shared so the DAL **and** `db:verify` prove the same guard.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `…/writers/hide.ts`                            | **The only module in the app that HIDES an entry** (ADR 0008 decision 3.3; the one other write of `entries.deleted_at` is FAM-1 11c-ii's revive in `writers/day/log-row.ts`, which only clears it, through `UNHIDE`) — `hideEntries` and `restoreHidden`, and since V1-9b B2-0 the clear's two writers `clearDay` / `restoreClear` (`clearDay` refuses an archived athlete itself, under a `FOR SHARE` lock on the profile, so a concurrent archive cannot slip between the action's check and the hide; the day's row writers take the same `FOR SHARE` first since Beta 1 chunk 2w 2w4, day-writers.md invariant 38; `restoreClear` takes it `FOR NO KEY UPDATE`, because it counts the day's extras against `MAX_DAY_EXTRAS`) and `UNHIDE`, the one un-hide every writer sets (it clears `hide_reason` too). 🔴 **Its story is [delete-and-restore.md](./delete-and-restore.md), which owns it**; this row exists so a reader of the writers' table is sent there rather than reconstructing the rules here. The two things worth knowing before you touch any `entries` reader: the hide event token is **TEXT end to end** (a JS `Date` truncates Postgres's microseconds) (the hide clock: invariant 5 there), and a hidden parent keeps **live children** — `ON DELETE CASCADE` is hard-delete only — so every reader reaches ownership through the parent. **V1-9b B1-2:** the clear's predicate (`clearEventOn`, with `ownedOnDay` and `hiddenAtText`) lives in `queries/clear-events.ts`, which this module imports, so the banner's read, `clearDay`'s replay and `restoreClear` share one definition. The app reaches `restoreClear` through `lib/dal/entries.ts` → `restoreClearedDay`, which counts the items (and the extras left out, `pastLimit`) and never passes a `heldBy.value` up; its action is `app/p/[profileId]/clear-day-actions.ts` (delete-and-restore.md owns it).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `…/writers/bodyweight.ts` → `bodyweightSlot`   | The day-slot predicate — the natural key of `BODYWEIGHT_DAY_UNIQUE_INDEX` as a reusable conjunct. Extracted at `V1-9b` B1-1b when `restoreHidden`'s holder lookup became its second caller: branch (b) asks "is this day's slot taken?" and the restore asks "who is holding it?", and two hand-written copies are two answers free to drift from the index they mirror. ⚠️ It does **not** carry `deleted_at IS NULL`; callers add it, because only a LIVE row holds a slot while a hidden one is what is being restored into it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `…/writers/single-value.ts`                    | **Clear for a single value** (V1-24 3b-bw): `clearBodyweight` and `clearPractice` (3b-life-a), with the amends' pre-reads `bodyweightRowForAmend` and `practiceRowForAmend`, per-metric wrappers over one private core; a practice's unit is the metric's own, pinned, never posted. The practice amend's guarded UPDATE and its re-read are `…/writers/practice.ts`. It hides through `hideEntries`; the trap above ("A BLANK amend is a hide") has the order.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `…/writers/checkin.ts`                         | **The check-in / life insert** (V1-5), moved out of `lib/dal/entries.ts` at `V1-9b` B1-1. 🔴 **Its reason to be here is the `writers/` row's rule applied exactly:** the behaviour under test is a REFUSAL, and a refusal needs a real database. In the DAL its only coverage was an emitted-SQL assertion — the shape of the statement, never what it does to rows — and `verify.ts` imports only `../src/*`, so no mutation patch could redden anything about it. ⚠️ It returns **five** outcomes (`created`, `replay`, `day_taken`, `own_hidden`, `conflict`) where the DAL returned one boolean, because after B0 a hidden row **holds** its `client_id` rather than sharing it, so "did not insert" stopped having one meaning; `day_taken` (V1-24 3b-0) is a second live practice on a held day. Since 3b-0 its insert is target-less and `practiceSlot` (the practice index's key) lives here; the trap "Check-ins' CREATE is target-less too" has the order. `B1-2` (#387) carries the outcome through the DAL, and the actions map it. Its re-select is deliberately NOT `deleted_at`-guarded, because a hidden holder is the answer it exists to report.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `…/writers/session-rows.ts`                    | **Entry-graph rows for the FAM-1 row writer** (FAM-1 11a, widened at 11b): `insertEntrySetRows`, an entry's `entry_sets` rows and each set's `entry_set_quantities`. Its input is DERIVED (`Pick<RowValues,'reps'\|'quantities'>` plus the set row's mode columns and status): `reps` omitted → the column is omitted, never a placeholder; each quantity carries its own slot and unit, and the dimension is derived per quantity. ⚠️ **Not exported from the package index**: it writes part of an entry inside its caller's transaction, and the caller decides when (never on a replay, or the sets double). [strength-logging.md](./strength-logging.md) owns it too. FAM-1 11c-i adds `updateEntrySetRows` beside it, for the day page's Change ([day-writers.md](./day-writers.md) invariant 23).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `…/writers/unique-violation.ts`                | **`isUniqueViolationOn(error, indexNames)`**: the one matcher for "a named unique index refused this write" (`23505` on one of the names, read off drizzle's `cause`). `hide.ts`'s restore calls it over `RESTORE_SLOT_INDEXES`. Narrow on purpose: any other `23505` propagates.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `…/writers/program/movement-rename.ts`         | **`renameHouseholdMovement`** (`MOV-1`, Beta 1 G1b 8.5): a group renames an item it made, name and slug together. Its rules are in "A group renames an item it made", below. Called by `/settings/movements` (8.6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `…/writers/program/household-items.ts`         | What `newItem` and the rename share: **`lockHouseholdItems`**, the one way to take the household-items lock, and `itemAlreadyNamed`, the rename's check that a name is free.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `…/queries/household-movements.ts`             | `householdMovementRows`: a group's own items, oldest first, each with its live logs in the group (`MOV-1`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `…/writers/movement-catalog.ts`                | **Every way a movement is resolved, and the whole of it.** `findOrCreateMovement` — household-scoped since `TEN-2b`, resolving **GLOBAL-FIRST**: the curated namespace (`household_id IS NULL`), then this household's own, then an insert into this household's own. **`findOrCreateTypedMovement`** (FAM-1 step 3) is the same resolver taking a `trackingType` and returning `{ id, trackingType }`: the type is written **only when it inserts**, and a match returns the existing item with its own type, silently (D25: nothing retypes a row; mutation 42 guards it). `findOrCreateMovement` is that, minus the type, with no app caller since LEGACY-1 (`PICK-1` PR 2's id path, the session resolver, was deleted with the legacy writer). 🔴 **Read its docblocks before touching it** — they hold why the order is not household-first, and why a throw interpolates nothing. ⚠️ The `23505` fallback this row used to describe is **gone since `TEN-2d`**; what survives it is DATA (a cross-household `entries.movement_id` that blocks household deletion), measured at zero and asserted in `db:verify`. Status: [data-inventory.md](../privacy/data-inventory.md) §4.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `…/writers/program/seed-fixtures.ts`           | **Since 2026-11-19 (lane P, a board guest edit in `seed.ts`): `seedFixtures` also writes a fourth athlete, Athlete Four (`SEED_PROFILE_4_PUBLIC_ID`), owned by the Change e2e, and `seedProgramFixtures` puts it on a test-only program (`seed-e2e.ts`).** **`seedProgramFixtures(db, scope, library)`**, filled in by lane P's step 6c with the real program writers (FAM-1 step 0c fixed its name, file and signature). **Called since FAM-1 step 1** by `seed(db, { fixtures: true })` only, in the same branch as `LEGACY_PROGRAM_FIXTURE`, with the seed household's scope; production's seed passes `fixtures: false` and never calls it (`seed.ts` → `SEED_FIXTURES_ENV`). ⚠️ The caller resolves the household and passes the scope; this module must not mint one. `writers/program/` belongs to lane P's guide ([plan](../plans/fam-1-family-program.md) §6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `…/writers/ownership.ts` (FAM-1)               | **The program writers' insert helpers** (FAM-1 4a-i), here because this is the one module that unwraps `scope.householdId`. **`insertHouseholdMember`** takes a required `statement` since 13+ PR 5: `{ kind: 'ticked', version }` stores the version and the database's `now()`, `{ kind: 'byHand' }` (operator scripts only, `audience-statement-is-dark.test.ts`) leaves both NULL, and a version that is not current throws. **`programBlockIsLegacy()`** (FAM-1 5b) is THE legacy-block predicate, shared by `queries/program-day.ts`' two reads (mutations 55, 56) and the seed's re-select. **`liveTemplateBlockIn(scope)`** is THE template-block rule (this household's, `kind = template`, live), exported so lane P's writers reuse it; since FAM-1 11b it is composed from **`templateBlockIn(scope)`** (the same without liveness, for a reader that must tell hidden from foreign, so the scope stays in the WHERE). **`programBlockOfProfile(profileId)`** (11b) ties a block to the profile's own household column to column, so runbook pre-flight (f) holds whatever a scope widens to (mutation 111). Since FAM-1 12a it is reached only through **`athleteTemplateBlockIn(scope, profileId)`** (`templateBlockIn` ∧ `programBlockOfProfile`) and **`liveAthleteTemplateBlockIn`** (the same, live): one spelling for the row writer's `rowWorkout` and the day resolver's scoped workout, scoped prescription and assignment read, so no reader gates by one conjunct and forgets the other (mutation 111 drops it from that helper; 246 drops the live one from the assignment read). **`workoutIsLive()`** is the one "a workout and its block are not hidden" expression, for `rowWorkout` (mutation 126) and the resolver. `insertProgramBlockOwnedBy` sets `kind = template` explicitly (`program_blocks_template_client_id_check` requires its `client_id`) and does not swallow a slug collision: a 23505 on `PROGRAM_BLOCK_SLUG_UNIQUE_INDEX` means another save took the slug the caller picked, and lane P's writers catch that race by the const; `programBlockByClientId` reads it back. `insertWorkoutOwnedBy` **answers a replay FIRST** (`created: false`, unchanged, with its `deleted` flag, whatever its block's state), then refuses (`null`, nothing written) a block outside `liveTemplateBlockIn` or a copy source in another household; ⚠️ a replay does not apply a changed name, so save-workout updates in place after it, and its `FOR SHARE` read holds only inside the caller's transaction. Mutations 46–51. **`apps/web` imports none of them** (`apps/web/test/program-imports.test.ts`). The seed's `seedProgram` re-select adopts only a `legacy` block. |
| `…/writers/ownership.ts`, the lock             | **`lockProfileExclusive`**: the athlete's exclusive lock, with its `lock_timeout`, for the three writes that count extras ([day-writers.md](./day-writers.md)). Call it first in a transaction; outside one it guards nothing, so `apps/web` may not import it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `packages/db/src/queries/live-sets.ts`         | **The one two-query read of live sets and their quantities** (`readLiveSets`). `listEntriesForDay` (which no longer selects `sessions.feel`, since nothing renders it) and `readRowValues` both read through it, so the load-bearing parent filter (live set ids only) lives once; mutation 172 drops it. `lib/dal/entries.test.ts` pins the DAL's call, and `test/program-imports.test.ts` its one importer. The month export joins the same tables in its own query. Since Beta 1 G1 chunk 2a each set also carries `originColumns` (the reps' and each quantity's stored origin), **beside `quantities`, never inside**: the DAL hands `quantities` to a DTO as they are, so an origin inside one would reach a page no reader asked for. `storedOrigins` (`day/stored-row-values.ts`) is the one place a NULL becomes absent.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `apps/web/lib/dal/quiet-db-errors.ts`          | `quietDbErrors` / `DbWriteError`: a DAL write's thrown database error rethrown with only the operation, the error's type, the SQLSTATE and the stack's frame lines, never its params. Shared since FAM-1 12b by `program/writes.ts` and `day/day.ts`, and since V1-9b B1-2 by every write in `entries.ts` and `profiles.ts` (`writes-quiet-errors.test.ts`). A writer's own throw is rethrown too, under its class name only: a plain `Error`'s message (`Profile not found`) is dropped, so a typed refusal raised as a throw cannot be told apart by `instanceof` above the DAL. It still reaches `error.tsx`. Reads take it too where a parameter or a returned row is personal: the scope read (`household.ts`, the Clerk user id), the picker's read (`program/picker.ts`) and the workout editor's read (`program/reads.ts`, #608).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `apps/web/lib/dal/catalog-library.ts`          | `CATALOG_LIBRARY`: the movement library in effect, **named once** (CAT-3 P11-ii-a). The picker's read, its "How to" and `newItem` all take it, so the aliases the picker shows and the ones `newItem` matches come from one list (K23). K29 (A2-ii): `lib/env.ts` names it once, the test library on a fixtures database and the real one otherwise.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/lib/dal/scoped.test.ts`              | TEN-1 1d's structural guard: nothing in `lib/dal` reaches `db` unscoped, and nothing builds its own ownership predicate. Two exception lists, both enumerated with a reason, both final. Not to be confused with `packages/db/src/scope.test.ts`, which guards the scope **type**. 🔴 **It scans every directory under `lib/dal`, not only the top level** (FAM-1 step 0b): `lib/dal/program/` and `lib/dal/day/` are covered from the PR that creates them. Because neither holds a query yet, the suite plants a nested leak in a temp directory and runs the same listing and detectors over it; a declaration's id carries its relative path (`program/x.ts#name`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `packages/db/src/client.ts`                    | Pool + schema binding. Node runtime, Fluid `attachDatabasePool`, pooled string through PgBouncer. Also `withVerifiedTls` — upgrades a hosted `sslmode=require` to `verify-full`, leaves a no-TLS local string alone. And `DB_POOL_MAX`, the pool's connection ceiling (10 per instance), pinned for the day page's parallel reads, at most 5 in flight a render ([day-page.md](./day-page.md) invariant 8). And an optional `onConnect` hook, which pg-pool awaits before a new connection's first query: `db:seed` sets its timeouts with it; the app passes none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

### Where the new pieces are documented

FAM-1's lanes each have their own guide, which owns the directory that lane's new files go in
([features README → lanes](./README.md#guides-for-work-run-in-lanes)). A file under one of these
paths owes **its lane's guide, not this one**, though this guide's invariants still apply to it; each
lane guide says which.

| Path                                                                                                                                                                                 | Guide                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| `packages/db/src/writers/program/` (`seed-fixtures.ts` above), `queries/program/`                                                                                                    | [program-writers.md](./program-writers.md)   |
| `packages/db/src/writers/day/`, `queries/day/`                                                                                                                                       | [day-writers.md](./day-writers.md)           |
| `apps/web/lib/dal/program/`, `apps/web/app/programs/` (its actions)                                                                                                                  | [program-writers.md](./program-writers.md)   |
| `apps/web/lib/dal/day/`, `apps/web/app/p/[profileId]/row-actions*`                                                                                                                   | [day-writers.md](./day-writers.md)           |
| `seed.ts`'s `equipment` and `muscles` inserts, `seedCatalog` and `SeedCounts`/`reportSeed` (`CAT-3` A2-i), `ownership.ts`'s `movementIsCatalog()`, the library's tables (`CAT-3` A1) | [movement-catalog.md](./movement-catalog.md) |

The shapes those lanes agree on, the fakes and the preview route are
[program-contract.md](./program-contract.md).

## Invariants

1. **Every Server Action is a PUBLIC endpoint.** Page middleware does not protect it — it is a POST
   anyone can craft. Re-authenticate, re-authorize ownership, and zod-validate **inside** each one.
   Re-authenticating means **`sessionUserOrNull()`** (`lib/dal/session.ts`) as the action's **first**
   line, returning the action's not-found copy. Until SEC-1 no action re-authenticated at all, and
   requests carrying a prefetch header skipped the proxy, so every action was reachable without any
   check.

   🔴 **All four mandatory boundary tests run over every action, by construction (`DX-21` PR 1).**
   The matrices in `test/action-matrix.ts` drive unauthenticated, wrong owner, a bad body and a
   replay for every action a module's registry names. A binding must carry `invalid` (one key of the
   valid body broken, and the action's whole answer), and the row proves zod refuses it before the
   ownership lookup, any export of a writer's module, a redirect or a revalidation. Every action
   whose valid body carries a `clientId` is sent twice: the first call hands a pinned writer the
   body's own `clientId`, and the second, answered by each writer's declared replay answer
   (`writer(fn, answer)`, typed as the writer's own), returns the same envelope. Setup answers its
   replay before the writer (`replay: 'before-writer'`). The pinned lists (household, principal,
   row-write limit, replayed, each module's writers) live once, in `test/action-pins.ts`, and each
   module's test checks its own half of them against its registry, both ways.

   🔴 **CI fails an action those tests would not reach (`DX-21` PR 2).** `pnpm server-actions:check`
   (`.github/scripts/check-server-actions.mjs`, in CI's `quality`) reads every source file as raw text
   and fails on a `'use server'` nobody listed, an export form the matrix cannot read, or an import
   nobody pinned. Its list is `apps/web/test/server-actions.json`. `test/action-wiring.test.ts` holds
   what needs a syntax tree: each module's test really calls the matrix and mocks none of its files,
   and no helper a module imports reaches the database. ⚠️ It stops an omission or a shortcut, not a
   deliberate disguise: a module name assembled at run time is left to review.

   🔴 **As of `AUTH-1` 1d this is ONE check, and the history matters because it explains the shape.**
   `1c-1` landed the session DARK beside the gate; `1c-3b` made it an **addition, not a swap**,
   because `getHouseholdScope()` did not consult the principal until `1c-4`, so a session alone meant
   _"anyone this Clerk instance admits"_; `1c-4` discharged that; `1d` deletes the gate.
   ⚠️ **Dropping a conjunct narrowed the CHECK, not the boundary** — the gate was a SHARED code, so
   it never identified a caller. ⚠️ The action refusal returns the **principal, not a boolean**: a
   boolean cannot supply the `userId` that `checkMutationLimit()` keys on, and two shapes asking one
   question at one call site is how the source guard ends up matching the weaker call.

   🔴 **It is ONE function, `enterMutation`, not seven copies** (`app/p/mutation-entry.ts`
   — collapsed on review of #323). Seven pasted copies of a security predicate is seven places to land
   one conjunct short, and six of those are only caught by a reviewer noticing an absence.

   ```
   // mutation-entry.ts — the two checks, in this order, once (a third, the gate, went at 1d):
   const user = await sessionUserOrNull();              // AUTH-1 1c-3b
   if (!user) return { ok: false, error: refusal };     // the SAME bytes: 404-never-403, ADR 0006
   const limit = await checkMutationLimit(user.userId); // keyed on the principal, so it comes second

   // every action — and `refusal` is a PARAMETER because six answer NO_PROFILE_LOG and the
   // routine editor answers NO_PROFILE_SAVE, and both of a caller's branches use the same string:
   const entry = await enterMutation(NO_PROFILE_LOG);
   if (!entry.ok) return entry;
   ```

   🔴 **An action that speaks the FAM-1 contract enters through the same function (contract change
   C7).** `ProgramActions` and `DayActions` take one typed input and resolve a `ProgramResult` or a
   `RowResult`, not an `ActionState`, so there is no copy to return. Such an action passes
   `TRANSPORT_REFUSALS` (`@mat-plan/shared`) where a form action passes its string:

   ```
   const entry = await enterMutation(TRANSPORT_REFUSALS);                        // a program write
   const entry = await enterMutation(TRANSPORT_REFUSALS, ROW_WRITE_RATE_LIMIT);  // a row write
   if (!entry.ok) return entry;   // { ok: false, reason: 'not_found' } or { ok: false, reason: 'retry' }
   ```

   | The check fails           | A form action answers                  | A contract action answers |
   | ------------------------- | -------------------------------------- | ------------------------- |
   | no session                | its not-found copy (`NO_PROFILE_LOG`…) | `not_found`               |
   | over the rate limit       | `RATE_LIMITED`                         | `retry`                   |
   | (after entry) a wrong id  | the same not-found copy                | `not_found`, same bytes   |
   | (after entry) a bad input | field errors                           | `invalid` / `bad_value`   |

   `not_found` for no session is ADR 0006 again: a caller cannot tell "signed out" from "another
   household's id" from "no such id", so no refusal list has a "forbidden" member and none may
   be added. `retry` is true because the limit is checked before the parse and before any read or
   write: nothing happened, and the screen may send the same `clientId` again. ⚠️ Two costs, both accepted: a
   rate-limited caller reads the screen's ordinary "Couldn't save. Try again." and not
   `RATE_LIMITED`'s "wait a moment"; and a caller whose session ended reads the screen's words for a
   thing that is gone (the builder's "This workout no longer exists.", with the draft still open),
   because the answer must not say why.
   ⚠️ **Import `enterMutation` alone on its line**: the source guard pins
   `import { enterMutation } from '@/app/p/mutation-entry'`, so adding `type ContractEntry` inside
   the same braces turns the guard red. An action rarely needs the type; if it does, it is a second
   `import type` line.
   **It is an overload, not a second function**, so the two checks and their order are still written
   once, and the source guard below reads a contract action exactly as it reads a form action: the
   awaited `enterMutation(` call, `if (!entry.ok) return entry;`, the pinned import. A second entry
   function would have made that guard accept either name, which is the alternation it forbids.

   🔴 **The caller may pick the limiter's POLICY, never its key (FAM-1 step 0b, D23).**
   `enterMutation(refusal, policy = MUTATION_RATE_LIMIT)` hands the policy to
   `checkMutationLimit(user.userId, policy)`. `lib/rate-limit.ts` holds two mutation policies: `MUTATION_RATE_LIMIT`
   (120 per 5 minutes, the default) and `ROW_WRITE_RATE_LIMIT` (600 per 5 minutes), for the day
   page's row writes, where a ✓ is one write and a parent logging two athletes' days passes 120
   ([plan](../plans/fam-1-family-program.md) D23). **The row actions pass the second one**
   (`app/p/[profileId]/row-actions.ts`, FAM-1 step 12b).
   - **A policy is one of the named consts, not a pair of numbers** (`MutationLimitPolicy`), and the
     limiter is chosen by identity with the default as the fallback. So an action cannot write
     itself a budget, and a look-alike object is counted against the tighter limit.
   - **Each policy has its own limiter instance and its own key prefix** (`mat-plan:mutate`,
     `mat-plan:row-write`), because Upstash fixes the window when an instance is built. They are
     separate budgets for one person: `rate-limit.test.ts` drains each to its own number.
   - ⚠️ **The parameter does not move the call.** The session still comes first, the limiter second,
     both before the caller's zod parse, and the order guard below is unchanged.
   - **Which policy an action uses is asserted twice.** The matrix's limiter row expects the
     default unless the action's binding declares `limit`, compared **by identity**, so an action
     that passes the looser policy without saying so in its test is red, and so is one that passes a
     look-alike object. And `mutating-actions.test.ts` pins the list of actions that hand
     `enterMutation` a second argument at all, read from source, so the 5× budget is granted in a
     list a person reads and not only in a module's own test.

   🔴 **The in-process call is MORE load-bearing after `1d`, not less.** The proxy's gate bounce used
   to be a second, independent thing standing between a stranger and an action; it is gone, so these
   calls are the only thing there. The proxy was never the boundary anyway — CVE-2025-29927, and
   SEC-1's own scar was a prefetch header skipping the matcher.

   🔴 **The export handler checks a session like everything else.** It hand-rolled the gate predicate's
   exact body — `isValidGateCookie(cookies().get(GATE_COOKIE_NAME), env.…)` — from V1-13b until the
   follow-up to 1c-3b, which is the duplication this chunk's argument is against; `1d` removed the
   predicate entirely. ⚠️ **One consequence to know before editing that file:** its
   `export const dynamic = 'force-dynamic'` is now the ONLY thing marking the handler dynamic, because
   the gate's unconditional `cookies()` read is gone. Remove it and a cached response is one
   household's CSV served to another. The Route-Handler guard in `pages-need-a-session.test.ts` narrowed
   with each step and must stay a single named helper, never an alternation.

   📌 **`lib/rate-limit.ts` holds THREE limiters**: the two mutation policies (the note above; the row
   writes' callers are the row actions since FAM-1 step 12b) and, since the FAM-1 export follow-up, the
   export's (`checkExportLimit`, `mat-plan:export`), which is not a `MutationLimitPolicy` and has the
   export route as its one caller; its docblock says so. A dead limiter (`limiter-error`, a timeout
   included) is reported by `reportLimiterUnavailable` in the same file: one id-free Sentry event per
   process per limiter family (`mutation` covers both mutation policies; `export`), with a per-family
   fingerprint so Sentry's Dedupe keeps the two apart. A breadcrumb is sent only with a later event,
   and a request the dead limiter let through raises none.
   **Its MUTATION limiter and `lib/dal/session.ts` landed DARK in `1c-1` and are
   LIVE from `1c-3b`.** ⚠️ Said "not the whole of `rate-limit.ts` — its **gate** limiter has been live since
   V1-14a"; `1d` deletes that limiter, so the mutation limiter is the whole file. Live since
   V1-14a. Both carried "ships dark" / "nothing imports this module yet" contracts for two chunks
   after that stopped being true. Their docblocks are the ones a future author reads before touching either, so
   when a chunk switches a module on, its contract docblock moves in the same PR — a module that
   documents itself as unused while it holds the mutation boundary makes an unprotected surface and a
   protected one look identical in the docs.

   **The source guard is SPLIT, and both halves are the claim.** `pages-need-a-session.test.ts` requires,
   **per action**, the awaited `enterMutation()` call, that its refusal is returned, and that
   `actions.ts` imports the helper from `./mutation-entry` (so a local function of the same name
   satisfies nothing); and **once, in the helper**, that the two conjuncts (three until `1d`) appear there **in
   order**. That order assertion only became expressible when the copies collapsed — seven slices with
   three independent presence checks could not say it — and it is load-bearing rather than stylistic:
   the limiter is keyed on the principal, so it must follow the session, and both must precede the
   caller's zod parse and DB read. ⚠️ It must be a **source** guard because the limiter fails open and
   is `unconfigured` under vitest, so a call placed after the write passes every behavioural test.

   ✅ **This is now enforced, not requested** (`AUTH-1` 1b-bis). The old wording here —
   _"a new action without it fails the unauth suite only if you add it to that suite: do"_ — was an
   invariant that depended on remembering, which is not an invariant. Two guards close it from both
   sides, and **neither alone is sufficient**:
   - `app/pages-need-a-session.test.ts` → _"every Server Action re-checks the boundary itself"_ enumerates
     every `'use server'` module **under `apps/web`** (not just `app/`) and asserts the call appears
     **inside each exported function**, sliced per function so one check cannot cover the module. It is
     a **source-text** guard: it proves the call is present, not that it runs before the DAL.
   - The refusal matrices (`apps/web/test/action-matrix.ts`, run by each module's own test) prove
     the ordering — `getProfileByPublicId` is not called when the action refuses — and
     `test/action-wiring.test.ts` cross-checks the registry against the modules on disk.

   🔴 **The action list is one file PER MODULE since FAM-1 step 0b, and nothing composes them by
   hand.** It was one literal (`MUTATING_ACTIONS` in `mutating-actions.ts`) with two more in
   `actions.test.ts` (`ACTION_BINDINGS`, `VALID_BODY`), which every new action extended. Two lanes
   adding actions edited the same three literals, and the first is owned by this guide, so each of
   those PRs owed it. **A Server Action module now adds three files, side by side, and one entry in
   `apps/web/test/server-actions.json`:** its imports (`DX-21`; a change there is the maintainer's to
   approve).

   | File                    | What it holds                                                                                                                                                                                             |
   | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `x-actions.ts`          | the `'use server'` module                                                                                                                                                                                 |
   | `x-actions.registry.ts` | `ACTION_REGISTRY`: one `{ refusal, scope }` entry per exported action. `refusal` is what the action hands `enterMutation`: its copy, or `TRANSPORT_REFUSALS` for an action that speaks the FAM-1 contract |
   | `x-actions.test.ts`     | its `vi.mock`s, a binding and a valid body per action, and the call to `describeActionMatrices` (`@/test/action-matrix`), which runs every refusal matrix over that registry                              |

   `MUTATING_ACTIONS` still exists, as the merge of every module's registry, found by file name
   (`apps/web/test/action-registry.ts`). `mutating-actions.ts` keeps the entry types and states this
   rule in its docblock, which is the file to open first.
   **What makes a missing piece red** (each was run as a probe on the PR that made the change):
   - an exported action missing from its module's registry: the module's own matrix, and the
     on-disk equality in `test/action-wiring.test.ts`;
   - a module with no registry beside it, or no test beside it that calls `describeActionMatrices`
     over that registry: `test/action-wiring.test.ts`. ⚠️ This one is a **source guard**, because one
     test file cannot observe that another ran: it reads the syntax tree for one top-level call, so a
     call in a comment, an `if` or a skipped describe does not count. The call takes the module from
     the test's own path and checks the registry it is handed is the sibling file's object, so the
     presence of the call is all the guard has to show;
   - a registry entry without a binding or a valid body: a **type** error at the call
     (`ActionBindings`, `ValidBodies`), pinned with `@ts-expect-error` in
     `test/action-matrix.test.ts` and so held by `pnpm typecheck`, not by `vitest run`.

   **The matrices drive both envelopes (contract change C7).** A registry entry whose `refusal` is
   `TRANSPORT_REFUSALS` is called with its typed input alone and is expected to answer
   `{ ok: false, reason }`; its binding's `fn` is the action itself and its valid body is the
   input object. Every row is the same row: no session, the limiter and its policy, the wrong
   household or the scope miss, and the byte-identical refusals. Binding a form action to a contract
   entry, or the reverse, is a type error. `test/action-matrix.contract.test.ts` runs the rows over
   three actions defined in that file (a `RowResult` one under the row limit, a household
   `ProgramResult` one, a form one), because no real contract action existed when the matrix
   learned the shape; four ways of breaking them were run as probes and each turned its rows red.
   ⚠️ A profile-addressed contract action is driven the way a form one is: the wrong-household row
   mocks `getProfileByPublicId` to `null` and asserts it was called with the input's profile id. An
   action that resolves its profile some other way registers `scope: 'household'`, supplies a
   `scopeMiss`, and owes its own foreign-id row (invariant 13).

   ⚠️ **Three pinned lists are still edited by hand, on purpose.** A new module is added to the
   module list in `pages-need-a-session.test.ts`; a household-addressed action to the household list
   in `mutating-actions.test.ts`; and an action that enters with `ROW_WRITE_RATE_LIMIT` to the
   row-policy list in the same file, which a source scan of every module is compared against (empty
   today). Each exists so a person reads the change, each is one entry per line and sorted so two
   PRs adding one each merge cleanly, and neither file is owned by a guide.
   ⚠️ **Each module's matrix asserts its OWN writers.** A refusal asserts that no writer this module's
   bindings declare ran; over the merged table it was every writer any module declared. The half
   that went was unreachable: an action can only call what its module imports, and a writer the
   module's test does not mock throws on first touch.
   ⚠️ **Why per module and not one composed table:** `vi.mock` is per test file, and a module's
   bindings name the mocked DAL functions its actions call. One composed table meant one file
   holding every module's mocks, which is the shared literal again.
   🔴 **The cross-check reads EVERY module since WP-1, not just `actions.ts`.** It used to hard-code
   that one file, which made the whole refusal apparatus single-module: a new `app/p/*-actions.ts`
   could pass the pinned module list and the source-text guard and face **no** unauth, rate-limit,
   wrong-household or byte-identical test. Reading the scan forces every exported action into the
   registry, where `ActionBindings` then forces a binding and every matrix runs it. ⚠️ Detecting an
   _unlisted module_ would not be equivalent — that is bookkeeping, and the action would still be
   untested.
   **Each registry entry is `{ refusal, scope }` or `{ excluded: { reason, provenBy } }`** — one
   discriminated union, not a list beside a list. `scope` is **addressing**, never `HouseholdScope`:
   `profile` means the action resolves the athlete its body names (`getProfileByPublicId`), which the
   wrong-household matrix can make foreign; `household` means it resolves none itself, so a household
   matrix drives a DAL scope miss instead. A body may carry an athlete's id and still be
   household-addressed when the writer makes the one check of that athlete inside the scope (Put on,
   Take off, Program order: FAM-1 15 and 15c), or when the action's one DAL call checks it inside
   the one scope it resolves (the day page's four row writes since PERF-3 2a,
   `lib/dal/day/row-scope.ts`); such an action owes invariant 13's foreign-id row. A third,
   `principal` (household setup, chunk 2w 2w1), is addressed by the caller's login alone: the caller
   holds no household and the body names none, so neither matrix can drive it, and its binding
   carries its own rows (`principalRows` in `test/action-matrix.ts`), one per state of the login
   with its exact answer. Because the
   two members are exclusive — **which required `excluded?: never` on one and `scope?: never` on the
   other; WP-1 claimed exclusivity without them and it was not true, since TypeScript's
   excess-property check on a non-discriminated union only needs each property to exist in SOME
   member** — **"a household-addressed action may never be excluded" is a type error rather than a
   rule in prose**, and `excludedActionNames(MUTATING_ACTIONS)` is pinned empty so every future
   exclusion is an edit a human reads.
   **New actions go in a per-feature `*-actions.ts` module under `app/p/`**, never appended to
   `actions.ts`. The settled list of module names lives in the CRUD-1 spec's seams table — it calls
   itself "the one home", so it is not copied here. ⚠️ **`1c` switched the asserted call to the session check and `1d`
   left it as the only one; it must never widen the regex to an alternation** — one matching either
   passes on either and proves neither.
   🔴 **WP-1 tested that rule and kept it.** Moving `mutation-entry.ts` up to `app/p/` made
   `'./mutation-entry'` wrong from the route folder, and the obvious edit was to accept `'./'` OR
   `'../'`. That is the forbidden shape, and here it would open a concrete hole: a NEW local
   `app/p/[profileId]/mutation-entry.ts` — a weaker `enterMutation` with no limiter — satisfies the
   relative form from `actions.ts` while the order assertion inspects only the canonical file. The
   fix is **one pinned specifier, the alias `@/app/p/mutation-entry`**, which is depth-independent
   and cannot be satisfied by a sibling. It also survives the third depth the spec already plans
   (`app/p/[profileId]/program/` for V1-22's edit actions). That rule is why the gate conjunct was DELETED at `1d` rather
   than folded into an `||` with the session one.

   ⚠️ **`programBlockInHousehold(scope)` is the second PREFIXED helper (`PROF-1` a-g)**, per the
   naming convention in `writers/ownership.ts`: `program_blocks` carries its own `household_id`, so
   it gets a prefix rather than reaching through `profiles`. Its consumers are the template-block helpers and the erasure graph (`householdHasProgram` was one
   until FAM-1 12f PR 4 deleted it), and it reads `scope.householdId` — which is why it lives in that module and
   nowhere else.

   `householdRowIs(scope)` and `householdMemberInHousehold(scope)` (`PRIV-3` PR 1) are two more
   leaves of the same kind, for the `households` row and its `household_members`. Their consumer is
   the erasure graph ([erasure.md](./erasure.md)), and `householdRowIs` has three more. Two are
   per-household advisory locks that read only the row's `id` as their key: `newItem`'s (FAM-1 caps,
   C35) and `copyStarter`'s (`ADVISORY_LOCK.householdStarter`, chunk 2w 2w10).
   `renameHousehold` (`GROUP-1`) is the one writer that updates a household row through it, with
   `isOwnerOf` beside it; no writer writes a membership through the other.

   `admissionInHousehold(scope)` (Beta 1 G1 chunk 1 (d)) is a third, for `admissions`. Its one
   consumer is the erasure graph. An unused create admission has `household_id` NULL, so it matches
   no household; only the admit correction's purge removes it.

2. **Ownership is proven by `public_id`, resolved inside the transaction.** Never trust an internal
   `bigint` id from a request. This is the BOLA/IDOR seam and it is why writers take
   `profilePublicId`, not `profileId`.

   **Since TEN-1 that predicate also carries the HOUSEHOLD.** `isLiveProfile(publicId, scope)` emits
   three conjuncts — `public_id` ∧ `deleted_at IS NULL` ∧ `household_id = scope` — and the scope
   parameter is **required and positional on purpose**: an unconverted call site is a **compile
   error**, which is the only mechanism that makes a sweep this wide safe. **Never** default it or
   make it optional; `packages/db/src/scope.test.ts` fails the build if you do. Since `PRIV-3` 3-i it
   is composed from `athleteInHousehold(publicId, scope)` (`public_id` ∧ household, live or hidden),
   which the erasure core resolves an athlete with: a hidden athlete is still erased. Same argument
   order; only `isLiveProfile` adds `deleted_at IS NULL`.

   - **`lib/dal/*` resolves the scope; nothing above it holds one.** Each DAL function calls
     `getHouseholdScope()` itself and passes the result down. Page, action and Route Handler
     signatures carry no scope — invariant 8 already makes `lib/dal` the one layer allowed ambient
     server state, and a threading mistake one layer up is a leak the compiler cannot see (the
     parameter is present, just wrong).
   - ⚠️ **Each resolve in a Server Action is paid for: `cache()` does not share there** (PERF-3 2a,
     `docs/lessons.md` → Next.js 16). React memoises within a render; an action's body runs before
     one, so an action that calls `getProfileByPublicId` and then a DAL write resolves the scope
     twice (two `auth()` calls, two membership lookups). The fix keeps the rule above: the action's
     ONE DAL call resolves the scope once and hands it to helpers in the same layer
     (`lib/dal/day/row-scope.ts` for the four row writes: 3 `auth()` and 2 lookups per ✓ became 2
     and 1, pinned by `row-actions.statements.test.ts`). Never by passing a scope down from the
     action: two panels rejected that. The actions that still resolve twice or more are a
     `tech-debt.md` row.
   - 🔴 **A `lib/dal` function that RETURNS a scope is a household resolver, and joins
     `packages/db/src/scope.test.ts` → `SCOPE_RESOLVERS` in the PR that adds it** (`getHouseholdScope`,
     `rowScope` today). That list is what the guards actually check: guard 5 fails any source file
     outside `lib/dal` (`.ts`, `.tsx` and, under `allowJs`, `.js`/`.jsx`/`.mjs`; test files included,
     the sweeps skipping only `scope.test.ts` itself, by exact path) that names a listed
     resolver (an import or a call), and any `lib/dal` file that re-publishes one under another name
     (`{ rowScope as x }`, `= rowScope`), each with planted fixtures proving it fires;
     `lib/dal/scoped.test.ts` reads `await <resolver>(` as a resolved scope from a copy it checks
     against the list, and also a listed resolver as the FIRST element of an awaited
     `Promise.all([…])` (PERF-3 2b: a ✓ reads its scope and the activity type together); a resolver
     in a later position is not read as one. Neither form checks that the value is then used (a text
     scan). An unlisted resolver is seen by neither, which is how `rowScope` first
     shipped (its review, PERF-3 2a). ⚠️ A text scan, so deliberate evasion (a computed key on a
     namespace import, `Object.values(await import(…))`) is out of its scope and a reviewer's.
   - **`ScopeMissEvent.actor` is `'clerk_session'` from 1c-3b** — a constant, never the id. The
     requester's Clerk id in a third-party store is the same cross-tenant linkage the owning
     household id is forbidden for, and a new personal-data flow besides.
   - **`requireSession(path)` brings the person back to that page after they sign in** (JOIN-1). The
     path is a constant on `SIGN_IN_RETURN_PATHS` (`lib/sign-in-return.ts`): static pages only, never
     an id or anything from the request. Build the address with `signInPathReturningTo()`; never write
     `redirect_url` by hand. Arriving back does not prove it is the same person.
   - 🔴 **`getCurrentUser()` can return a principal Clerk never issued** (`AUTH-1` 1c-3a), and
     anything reasoning about the principal has to know it. `lib/dal/session.ts` reads
     `sessionBypassUserId()` **before** `clerkIsConfigured()`, so in a local harness every request
     carries a committed fixture id (`E2E_SESSION_BYPASS_USER`) with no Clerk involvement at all.
     That is what lets `e2e:local`, `screenshot:ephemeral` and CI's smoke reach a `requireSession()`
     page with no keys and no egress — and it is why the smoke proves _the call sites_, never _Clerk_.
     **The arming decision is `lib/env.ts`'s alone** and is keyed on **database locality**, not on
     `VERCEL`: those are system variables gated on a dashboard toggle, so a rule keyed on them
     silently no-ops when it is off — which for an auth bypass means default-OPEN on a real
     deployment. It **refuses at module import**, so a mis-wired deployment fails its build rather
     than promoting and serving. `apps/web/test/bypass-is-contained.test.ts` pins one armer, one
     reading module (three reads in it), two injectors and one disarmer (`playwright.config.ts`, the signed-out e2e server's `''`,
     `docs/plans/td-signed-out-e2e.md`); `lib/env-session-bypass.test.ts` pins the refusals — including the one
     OPS-1 deliberately allows and this does not (`ALLOW_LIVE_DB` + a remote database, i.e.
     `pnpm dev:prod`).
   - 🔴 **`hasRecentSignIn()` is always true under that stand-in** (`JOIN-1`), so the smoke
     cannot tell whether an action asks it. Each action that needs it owes its own test that a `false`
     answer refuses before any write. `lib/dal/session.test.ts` proves the check itself on Clerk's own
     code. It shares the file's one `auth()` call with `getCurrentUser()` through the private
     `readAuth()`, so the fail-closed branch exists once. It authorizes nothing: the caller still
     checks the session, the role and the household.
   - 🔴 **A page NEVER calls `getHouseholdScope()`** (`AUTH-1` 1c-2). The picker needs to tell "no
     household" from "a household with no athletes yet" — `listProfiles` returns `[]` for both — and
     the obvious patch is to have `p/page.tsx` resolve the scope and branch on it. That puts a
     `HouseholdScope` in `app/`, breaking invariant 2. **`householdState(): 'none' | 'resolved'`** is
     the discriminator instead: it rides the same `cache()`d resolver and returns **no scope**, so the
     capability never leaves the DAL. **`packages/db/src/scope.test.ts` fails the build** if any file
     outside `lib/dal` names a household resolver (`SCOPE_RESOLVERS`: `getHouseholdScope`, and since
     PERF-3 2a `rowScope`) — nothing is minted and nothing is
     unwrapped on that path, so the three older guards all stay green while a `HouseholdScope` lands
     in `app/`. ⚠️ It is deliberately coarser than the resolver, which has **three** outcomes (a
     scope, `null`, a throw); the **five** are the causes that collapse into `null`, and they share
     one honest screen, while the ones that differ for an operator are carried by `scope_outcome` in
     Sentry. Widening that union to put a cause on screen is how a family gets told something only an
     operator can act on. 🔴 **Callers must establish a principal first** (`requireSession()` /
     `sessionUserOrNull()`): after 1c-4, `'none'` also covers _no session_, so a sessionless caller
     would be shown a wrong-Google-account explanation.
   - **`scope.householdId` is read in exactly ONE MODULE** (`writers/ownership.ts`), which
     `packages/db/src/scope.test.ts` pins by name as `UNWRAPS_SCOPE`. The scope is a **capability**,
     not a tenant id: a call site that unwraps it to build its own `eq()` has turned it back into a
     number, and COACH-1's _"not mine, but shared with me"_ would then have to widen every such site
     instead of one function (ADR 0006, fwd-1).
     ⚠️ **"One MODULE", never "one function"** — TEN-2b made that distinction matter, and `AUTH-1` 1b
     tested it again: `insertHouseholdMember` landed **in this module** rather than the separate
     `writers/household-members.ts` its plan proposed, precisely because a scoped insert must unwrap
     the scope and a new module would have forced that allowlist to grow. `insertMovementOwnedBy` is
     the same shape for the same reason. **If you are writing a scoped insert, it belongs here** — and
     if you think it does not, the guard will tell you before review does.
   - **A wrong-household id is a 404, never a 403**, and never a new error shape: it takes the exact
     path an unknown id already takes (`notFound()` / `NO_PROFILE_LOG`, now in `lib/constants.ts` so
     the byte-identity is structural). The threat is not enumeration but a _leak_ — an id an attacker
     holds came from a shared link or a screenshot, and 403 would confirm the leak is live.
   - **Zero live households → `null` (the app goes dark); ≥2 → THROW.** Different states, different
     paths: `null` for both would render _"Seed the database to get started"_ for an invariant
     violation, telling a parent their data does not exist and suggesting a production write.
   - **No file in `apps/web` outside `lib/dal/` names a scope constructor.** `apps/web/scripts/screenshot-ephemeral.ts`
     used to (TEN-1 1c: `fixtureScope` derived one from its throwaway database for fixture writers),
     and `scope.test.ts` allowlisted it by name. FAM-1 12f retired those writers, so the function and
     the allowance were removed (2026-11-20). The guard is now absolute: exactly one module derives a
     scope, and a second assertion keeps `app/`, `lib/` and `components/` free of any constructor.
     A script that needs a scope again argues for it in that guard, sits under `scripts/`, and
     derives from the database rather than naming an id.
   - ⚠️ **Scoping is not authorization.** Before AUTH-1 the principal is a shared access code, so
     TEN-1 buys _consistent scoping_ — B's data is unreachable from a request scoped to A. It does
     not prove the requester is who they claim. That is the most likely thing to over-claim here.
   - ✅ **THE ONE WRITE PATH THAT WAS OUTSIDE THIS INVARIANT IS NOW INSIDE IT.** `findOrCreateMovementId`
     took no scope at all through TEN-2a (`movements.household_id` existed but nothing read it);
     `TEN-2b` gave the core a `HouseholdScope`, and **`PICK-1` PR 2 deleted the app-side wrapper** —
     every way a movement is resolved now lives in `packages/db/src/writers/movement-catalog.ts` and
     takes a scope positionally. **The history below is kept because it is the measured verdict, not
     a worry**, and because the record of what a shared catalog namespace costs is the argument
     against re-introducing one. TEN-1 chunk 1d **proved** the consequence in both directions against a real
     database — `db:verify` → _"TEN-1 1d: the catalog verdict"_ — rather than asserting it:
     - one household typing a movement is handed another household's row, inheriting its `name`,
       `is_bodyweight` and `unit_default`, and `programDayRows` renders those on the **other**
       household's Today card under its own correct scope;
     - whoever types a name **first** pins that slug permanently (`ON CONFLICT (slug) DO NOTHING`
       discards the second household's text, and the seed only ever touches its own slugs, so nothing
       repairs it);
     - this function can only ever write `is_bodyweight: false` and no `unit_default`, so a movement
       first typed by one household is declared loaded-with-no-default-unit for everybody — and given
       the inviolable load rule that is safety-adjacent, not cosmetic;
     - 🔴 **a session write the seam REFUSED had already committed the caller's text**, because the
       legacy DAL resolved every movement before the legacy writer's in-transaction re-resolve, the
       actual seam. A cross-tenant **write** primitive surviving its own refusal. ✅ **That path is
       deleted** (LEGACY-1: the DAL in C1, where `TEN-2b-1` closed as overtaken; the writer and its
       session resolver in C2b). The live creator, `newItem`, creates in one transaction, and every
       refusal returns before its insert.

     **`TEN-2` is the fix**, and the recorded verdict is that it belongs in Beta 0 — before a second
     household exists: [the plan](../plans/ten-1-household-scope.md) → _"1d as built"_. Do not read
     "the writer is scoped" as "the strength write path is tenant-isolated".

3. **The writer is shared with `db:verify`.** A guard that exists only in the DAL is a guard no proof
   covers. When a writer's WHERE encodes a rule, `packages/db/scripts/verify.ts` exercises the **same
   function** — cross-profile, wrong-shape, soft-deleted — against PGlite.

4. **Expected errors return a typed envelope; unexpected ones throw.** `{ok:false, error, fieldErrors?}`
   for anything a user can cause, surfaced through `useActionState`. Throwing for those would drop the
   athlete into `error.tsx` and lose the form. Conversely, never leak internals into the envelope.
   ⚠️ **Without JavaScript the envelope IS the form's first state** (the page re-rendered from the
   browser's own POST), so a form whose refusal must keep the typing echoes it (`typed`) and seeds
   from it; the add and rename forms do (`use-arrival-focus.ts` holds the focus half).

5. **Idempotency is a client UUIDv7 + a DB UNIQUE + `ON CONFLICT`** — never an app-level "does it
   exist?" check, which races. Per-row at every level of a graph, with no parent short-circuit.
   🔴 **Every id is lower-cased by the parse** (`uuidSchema`, `packages/shared/src/id.ts`), because
   the `uuid` column compares without regard to case and a JS `Set` or `===` does not: two schemas
   shipped the gap (a check-in submit, a strength session that dropped a movement's sets), and the
   hide and restore schemas held it with no caller yet. A reader of the RAW body after the parse must fold for itself. `editRoutineAction` has no body
   schema (its routine is checked by `validateRoutineForWrite`), so it parses its `profileId` with `uuidSchema` directly: the one action that does. A new mutation takes a body schema (AGENTS.md → Server conventions → Contract). A route segment is checked, never parsed, so a page takes identity from
   its DTO (`profile.id`), not from the URL. `id.test.ts` fails on a second uuid validator in the source (zod's uuid builders, the `uuid` package's `validate` by name, namespace or `require`, and a uuid-shaped regex whatever its name, with three allowed files that parse no input).

6. ✅ **No `client_id` unique is partial any more — `V1-9b` B0 was the change.** All five
   (`sessions`, `supersets`, `entries`, `entry_sets`, `entry_set_quantities`) were
   `WHERE deleted_at IS NULL`, which meant a hidden row stopped being an `ON CONFLICT` target and a
   replay of the same write inserted a **twin**. `uq_profiles_client_id` was built right at
   `PROF-1` a-0 and is now the rule rather than the exception (ADR 0008 decision 3.4).
   🔴 **The arbiters still say `where: isNull(deletedAt)`, and that is deliberate — do not "tidy" it
   in the PR that changes an index.** A supplied predicate still infers against a non-partial index
   (`verify.ts`'s `upsertReturningId` fixture infers through one on every run), so the two can
   change in either order
   without a window where neither works. Dropping the `where:` in the same deploy as the index change
   is how you get a statement that matches nothing in between.
   ⚠️ **A NEW `client_id` arbiter is non-partial from birth** — the rule is in the
   `db-migration` skill.
   ⚠️ **The trap B0 creates, in all three writers that key on `client_id`** — replaying a write whose
   row was hidden is now a **refusal** rather than a duplicate. Each answers differently, and that
   is worth knowing before B1-2 unifies them:
   - **bodyweight** → `insertBodyweightEntry` infers no target, so it falls through its own three
     branches: `dayTaken` if the day's slot is held, otherwise the throw in **(c)**, whose message
     now names this case. Asserted first in the B0 block, and the case mutation `39` reddens (since
     LEGACY-1 PR B).
   - **check-ins** → `own_hidden` per item; since `V1-9b` B1-2 (#387) the action names the field
     that did not save.
   - **life activities** → `own_hidden`; since B1-2 the action refuses rather than reporting
     success (the copy was `HIDE_COPY.loggedThenDeleted`, deleted with its last caller at 12f).
     🔴 **All four were a silent TWIN before B0**, which is the defect, so a refusal — even an ugly one
     — is the improvement. Strength and bodyweight keep the throw (the plan's Decision 7 cut a typed
     replay-of-hidden); #387 gave check-ins and life their typed refusals.
     **Still true for a PARTIAL index, of which several remain on `deleted_at`:** the predicate must be
     repeated or Postgres rejects the statement outright. drizzle:
     `onConflictDoUpdate({ target, targetWhere })`.
     ⚠️ **Bodyweight's CREATE is the exception: target-less `ON CONFLICT DO NOTHING` (V1-24 PR 1e).**
     It has two uniques, `uq_entries_client_id` and 1d's natural key `uq_entries_profile_day_bodyweight`
     (one live weigh-in per `(profile, day, coalesce(context, 'morning'))`, an EXPRESSION drizzle's
     `target` cannot name). `insertBodyweightEntry` (`packages/db/src/writers/bodyweight.ts`) uses NO
     target, so every unique index is an arbiter: there is no spec to mis-infer, and a concurrent re-POST
     waits and does nothing instead of raising `23505`. It pays the three costs explicitly, and a change
     to it must keep paying them:
   - **(a) `RETURNING` is empty on any conflict** → it re-selects; it never assumes a row.
   - **(b) a second device's different weight must not read as success** → the re-select branches: the
     row is THIS submit's (`client_id` AND profile match, live, AND a weigh-in) → `{ id }`; the day's slot
     — the SAME `coalesce(context, 'morning')` key as the index — holds another
     submit's row → `{ dayTaken: true }`, the typed "already logged" envelope.
   - **(c) it swallows a violation of ANY unique**, including future ones → a no-op that is neither
     THROWS. Adding a unique index to `entries` means deciding how this writer answers it.
     🔴 **(c) is retried once first**, in this writer and in `writeCheckinEntries` (per item there): the
     insert and the re-reads are separate statements, so a day holder cleared between them leaves
     nothing to explain the skip, and the day is free by then. Only a second miss throws.
     `verify/single-values.ts` stages it with a statement-level `AFTER INSERT` trigger that hides the
     holder inside the skipped insert (mutations 420, 421).
     The replay lookup is scoped to the profile (the pre-1e fallback looked up `client_id` alone and could
     hand back another profile's public id). `db:verify` ("V1-24 1e") drives the app's own statement for
     insert, replay, other-device, soft-delete, the foreign-`client_id` throw, a soft-deleted submit's
     replay (→ `dayTaken`, never the dead row's id), another metric's `client_id` (→ throws), and an
     evening slot (not read as the default slot taken). The metric pin on the replay lookup is the same
     lesson as the amend's: a POST reusing a check-in's `client_id` must not be answered with that row.
   - ⚠️ **Check-ins' CREATE is target-less too, since V1-24 3b-0.** `writeCheckinEntries` gained
     the practice day index `uq_entries_profile_day_practice` (one live `practice_minutes` row per
     `(profile, day)`), so a `client_id` target would turn a second phone's practice into a bare
     `23505` and lose its whole batch. Target-less skips per row, and a non-insert is classified in a
     fixed order, proved in `verify/single-values.ts`, with a mutation patch on each pin and on the order: **replay** (this
     profile's live row holds the id, same metric and day) → **`day_taken`** (a practice, and a live
     practice holds `practiceSlot`) → **`own_hidden`** (this profile's hidden row holds the id; the day
     is free) → **`conflict`** (any other holder) → one retry of the items nothing explains (a holder
     cleared mid-write; a retry that finds the day held again answers `day_taken`, proved by
     `verifyRetryLandsOnTakenDay`) → the throw. Before any of it the writer folds each `client_id` to
     lower case, because the classifier matches by JS string and Postgres by `uuid`, and **throws on a
     repeated id**: two items under one id write one row. That is a precondition every caller keeps
     (the day page's one-item practice cannot send one; the unwired `/api/sync` **must**
     collapse identical replays and refuse different items sharing an id per item before calling;
     nothing does yet), not an answer. The writer also refuses an id that is not a hyphenated RFC 9562
     uuid (`lowerCaseUuidSchema`, `CHECKIN_CLIENT_ID_NOT_UUID`): Postgres would read braces or bare
     hex as the same uuid, and zod 4 also refuses a version or variant digit outside the RFC. The day decides before `own_hidden`, as
     bodyweight's slot does. The bodyweight and strength inserts cannot hit this index (their metric
     is never `practice_minutes`). Since 3b-life-b, `logLifeActivitiesAction` (typed minutes, practice only)
     refuses `day_taken`, `conflict` and `own_hidden`, each with its own copy, and the form mints a new
     `client_id` on any refusal.
     The two caveats below apply to it as well.
   - **Two caveats that would silently change it:** (1) under **REPEATABLE READ / SERIALIZABLE**, DO
     NOTHING against a conflicting row the snapshot cannot see raises a serialization failure (40001)
     instead of doing nothing — `logBodyweight` and `logCheckinEntries` run autocommit at READ COMMITTED,
     keep them there; (2) a
     **DEFERRABLE** unique constraint on `entries` cannot be an arbiter, and with a target-less ON
     CONFLICT that makes **every** bodyweight insert error ("ON CONFLICT does not support deferrable
     unique constraints as arbiters"). Never add one to `entries`.
   - **Concurrency is proven against real Postgres, not PGlite** (one connection, so `db:verify` can only
     run the cases in sequence): see the plan's "1e as built" for the two-connection probe.

7. **`ON DELETE CASCADE` is hard-delete only, and this app soft-deletes.** A soft-deleted parent leaves
   live children. Every read must filter through a live parent, or it counts rows whose owner is gone.

8. **Nothing outside `lib/dal/*` imports `db` or reads `process.env`.** Enforced by review and by the
   `server-only` import; breaking it is how a secret reaches a client bundle.

9. **⚠️ NO household-scoped read may enter a cache without the household id in the key** (ADR 0006's
   obligation 2). Under option A the household comes from the session, so `/p` and `/p/<profileId>`
   are **byte-identical URLs for every household** — _nothing in any cache key distinguishes
   tenants._ `export const dynamic = 'force-dynamic'` in `app/layout.tsx` is the only thing between
   that and serving one family's athletes to another, and since TEN-1 that directive is load-bearing
   for **tenancy**, not just for the CSP nonce. `app/tenancy-is-not-cached.test.ts` pins it, the
   export handler's own dynamism (a Route Handler inherits **no** segment config — it is dynamic only
   because it calls `cookies()`), and the rule that no `unstable_cache` / `'use cache'` /
   `export const revalidate` appears in `apps/web` at all. `revalidatePath` is **not** affected:
   profile public ids are globally unique, so the 12 call sites cannot collide across households —
   non-obvious, and the reason TEN-1 needed no route sweep.

10. 🔴 **`archived_at` is a LIST FILTER, never a conjunct in `isLiveProfile`** (PROF-1 b). Archive
    means "not currently training", not "gone" and not "locked". So the ownership predicate ignores
    it entirely, and an archived athlete still resolves, still renames, still exports and still
    accepts a write from an offline queue that was already in flight. What changes is which **lists**
    include them: `listProfiles` (the picker) drops them in the DAL; `listHouseholdAthletes`
    (Group settings) keeps them. **Both come from one query** — the tenancy predicate those two
    share is defined exactly once, in `queries/household-profiles.ts`.
    ⚠️ **Folding archive into `isLiveProfile` would be the plausible "tidy-up" that breaks the
    feature**: a typo in an archived athlete's name would become unfixable without restoring them
    first, and their history would stop exporting — which is the opposite of what the privacy notice
    promises. Mutation patch `13` exists because that is the fix a future author is most likely to
    reach for, and `db:verify` asserts the rename and the export path against an archived row.

11. 🔴 **Owner authority is a PARAMETER TYPE, and the refusal ORDER belongs to the DAL** (PROF-1 b).
    `archiveProfile` takes `OwnerScope`; `restoreProfile` takes a plain `HouseholdScope`, because
    restore is any-member (decision M1) — requiring owner authority to undo an owner's mistake is the
    failure mode, not the protection. And because `archiveProfile`'s predicate is
    `isLiveProfile ∧ isOwnerOf`, **0 rows cannot distinguish "unknown id" from "not owner"**: the
    distinct refusal exists only because `archiveAthlete` resolves, _then_ narrows, _then_ writes.
    That order is in the DAL and not in the action, for invariant 3's reason — a guard that exists
    only in the action is one a second caller can skip. ⚠️ `isOwnerOf` is **not** a database-side
    check (it compares the scope's own role field as a bound parameter, reading no column); see its
    docblock for what it does buy.

12. 🔴 **A create is REPLAY-FIRST, its conflict target is NAMED, and its two scoped reads are the
    whole cross-household boundary** (PROF-1 a-1w). `createProfile` looks the `client_id` up **inside
    the scope** before inserting, checks the quota **after** that lookup and before the insert (so a
    replay at the cap still succeeds; the quota is the `athleteCap` it is passed, defaulting to
    `MAX_HOUSEHOLD_ATHLETES`, validated, and raised only while the test session bypass is armed:
    `docs/plans/td-e2e-athlete-slots.md`), inserts `ON CONFLICT (client_id) DO NOTHING`, then re-reads
    through **the same scoped lookup**.
    🔒 **All of it runs under one per-household advisory lock** (`ADVISORY_LOCK.householdAthletes`,
    taken first, through the household row), so concurrent adds are serialized and the quota holds
    under a burst; a household that is gone answers `refused` before anything is counted. Its wait is
    bounded: `setLocalLockTimeout` (`writers/executor.ts`) sets `lock_timeout` to `LOCK_TIMEOUT` in
    the same transaction first, so a stuck holder ends the next add as a throw, not a hang (it bounds
    every later lock wait in that transaction too, the insert's foreign-key lock included). The
    household row is read `FOR KEY SHARE` (as `newItem` reads it, #714), so an add during an erasure
    waits, finds no household and answers `refused`, never a 23503 (`db:verify` proves the lock mode
    on a replay, which inserts nothing; mutation 591). The lock
    comes BEFORE the replay lookup on purpose: a same-key twin then finds its twin's row instead of
    counting it ([plan](../plans/td-athlete-cap-lock.md)).
    ⚠️ **`locks.ts` holds one session-scoped lock, and it is not the app's**: `ADVISORY_LOCK.admitCorrection`
    serializes the admit correction (`scripts/corrections/admit.ts`, chunk 2w 2w2), which spans Clerk calls. The
    correction takes it with `pg_try_advisory_lock` on one dedicated client over the direct string, never
    behind PgBouncer, and a run that finds it held refuses. No app path may copy it: every lock the app takes
    stays `_xact_` (the file's header). The admit decision itself lives in `src/admit/core.ts` since the
    operator Admit screen's PR 1 ([plan](../plans/beta1-admit-screen.md) D1, D2), and the app's way to the
    same key is `src/admit/lock.ts`'s `withAdmitLockTx`: a **transaction** lock on a holder transaction kept
    open across the Clerk calls, the one transaction allowed to span them (`locks.ts`'s header says why).
    The two locks exclude each other; `db:concurrency` proves both directions, with a patch
    for each property the holder rests on: `1090` the lock is the holder's, `1091` so is the write, `1092`
    it may not sit idle past a minute, `1093` no Clerk call starts once it is lost.
    ⚠️ **`uq_profiles_client_id` is GLOBAL and non-partial**, so a caller-chosen key collides across
    households by design — which makes `profileByClientId`'s `inHousehold` the only thing standing
    between household B and household A's row. **Without it, B's replay of A's key returns A's
    `public_id`**, which the action then redirects B to: a cross-household identifier in the other
    household's URL bar, with **no row created**. So a proof that counts rows cannot see it —
    `db:verify` asserts the **returned value**, and mutation patch `20` removes the conjunct.
    ⚠️ **Two further edits are forbidden by patches rather than by prose:** `DO UPDATE` on that
    conflict (patch `21`) would let B **rewrite** A's row through the conflict path with every scoped
    read intact; and a **bare** `onConflictDoNothing()` with no target swallows every unique
    violation — `profiles_public_id_unique` included — turning an unrelated failure into a silent
    no-op a parent reads as "couldn't add this athlete".
    ⚠️ **`public_id` is minted inside `insertProfileOwnedBy`**, never taken from the body, so a
    crafted request cannot choose an athlete's URL.

13. 🔴 **A HOUSEHOLD-addressed action has no `profileId` to make foreign, so its matrix drives a
    SCOPE MISS instead** (PROF-1 a-1w). Every mutating action before `addAthleteAction` carries an id
    the wrong-household suite can point at another household. This one carries none. The household
    matrix (`apps/web/test/action-matrix.ts`, run for this action by `app/p/profile-actions.test.ts`)
    therefore makes the DAL answer `no_scope` and
    asserts the refusal is **byte-identical** to the unauthenticated one, that nothing was
    revalidated, and that nothing navigated.
    ⚠️ **Its binding is a discriminated union for a reason:** `scopeMiss` is required for a household
    entry and meaningless for a profile one, because only the action's own author knows which DAL
    function to make miss. And the suite has a **non-vacuity floor** — `it.each([])` passes
    silently, so a registry filter that matches nothing would report success. ⚠️ The floor changed
    form at FAM-1 step 0b, when the matrices became per module: "the household matrix drives at
    least one action" is false for a module that has none, so each module's suite asserts that every
    action lands in exactly one addressing matrix and that the actions carrying a `scopeMiss` are
    exactly the household rows; that the app has a household-addressed action, and which, stays
    pinned in `mutating-actions.test.ts`.
    🔴 **A household-addressed action that CARRIES AN ID is not covered by this matrix alone**
    (review of FAM-1 step 0b, for step 7a). The matrix gives a household action one lever, its
    `scopeMiss` thunk, which drives "no household resolved". `addAthleteAction` carries no id, so
    that is its whole question. "Rename this program" or "save this workout", addressed by a program
    id, is also `scope: 'household'`, and would pass every row while its DAL accepted another
    household's id. Such an action owes its own foreign-id row in its module's test (the same
    refusal bytes, no write) and a `db:verify` proof of the writer's refusal against two households.
    The same holds for an action whose body carries an ATHLETE id that the writer checks
    (`reorderProgramsAction`, FAM-1 15c, in `app/p/[profileId]/row-actions.ts`: lane P's
    `lockAthletes` is the one check, so it is `household` and its test hands it another household's
    athlete id).
    And for the day page's four row writes (✓, un-✓, re-✓, Change) since PERF-3 2a: they no
    longer call `getProfileByPublicId`, so they moved from `profile` to `household`. Their
    `scopeMiss` makes the day DAL answer `not_found`; `row-actions.test.ts` hands each another
    household's athlete id (the id reaches the DAL unchanged, the no-session bytes come back); the
    DAL's refusal with no writer call is `lib/dal/day/day.test.ts` and
    `row-actions.statements.test.ts`; the scoped read and its `resolve_profile` report are
    `lib/dal/day/row-scope.test.ts`; `isLiveProfile` against two households is `db:verify`'s.

14. ✅ **Retired with the legacy session resolver (LEGACY-1 C2b).** It held `PICK-1` PR 2's rules
    for that resolver: the id decides and the name is a label, every id resolved before any typed
    name is created, and a re-check inside the writer's transaction. The live writers (`saveWorkout`,
    `day/row-steps.ts`, `newItem`) re-check a movement inside their own transactions through
    `movementIsAvailableTo` (`writers/ownership.ts`), the one availability predicate; the row writer
    reads the movement's name from its row. ⚠️ `entries.movement_name` is **not a CSV column**: the export's `movement`
    column reads `movements.slug` through the entry's `movement_id` (`queries/export-month.ts` →
    `csvMovement`).

### A write that did not happen is never reported as `ok` (V1-9b B1-2)

`writers/checkin.ts` answers **five** outcomes (`day_taken` since V1-24 3b-0), and `logCheckinEntries` now carries the outcome
through instead of collapsing it to `created`. The one that matters is **`own_hidden`** — this
athlete's own _deleted_ row holds the submitted `client_id`, so nothing was written:

| Path                      | Before                                                        | Now                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `logLifeActivitiesAction` | **discarded the result entirely** and returned `{ ok: true }` | Since V1-24 3b-life-b only `created`/`replay` are `ok`: `own_hidden`, `day_taken` and `conflict` are refusals with `PRACTICE_COPY` copy |

🔴 **`conflict` and `own_hidden` are NOT the same answer.** `own_hidden` is their own deleted row:
the end state is _not_ what they wanted, and `ok` there is the lie B1-1 was written to remove
(criterion 9). A `conflict` is a different row holding the id. Since 3b-0 the writer only calls a
same-profile, same-metric, same-day holder a `replay`, so a genuine double-tap is a `replay`; and
since 3b-life-b (Wake gone, so no midnight retry lands there) the life action refuses `conflict` too
_(maintainer, 2026-11-16)_.

⚠️ **A `client_id` must not outlive the row it was minted for**, and the lifetime is the FORM's job,
not the server's. `life-form.tsx`'s practice form is keyed `form-${day}` (since V1-24 3b-life-b) and
mounts only while the day has no practice, so a logged row's id leaves with the form, and it mints a
new id on any refusal (the bodyweight row keys its form on the day and unmounts it while a value
shows, the same rule); the server never mints one on the person's behalf, because
it cannot tell a fresh intent from a replay — and a v1.5 sync replay that silently resurrected a row
deleted on another device would be the worst outcome in this feature. The per-form lifetime table is
in the [V1-9b plan](../plans/v1-9b-delete-and-restore.md); `delete-and-restore.md` owns the rest.

15. 🔴 **The export's strength log is folded beside its query, and a session must be the athlete's**
    (FAM-1 14a, [plan](../plans/fam-1-14-export.md); the file's own rules are
    [csv-export-contract.md](../csv-export-contract.md) → "Program rows").
    - `foldStrengthMonth` lives in `queries/export-month.ts`, not the DAL, so `db:verify` proves the
      chain from `logRow` to the file (`verify/day.ts`, `verifyExport`). `lib/dal/export.ts` only
      calls it and fills `prescribed`.
    - The fold keys a program row on the day resolver's own `programItemKey` (mutation 366), so the
      page and the export cannot disagree about what one item is.
    - **The sessions join's ON carries `sessions.profile_id = entries.profile_id`** and
      `sessions.deleted_at IS NULL` (runbook (i)): a session of another athlete, or a hidden one,
      lends no `workout_name` and no `session_type` (mutation 365). In the ON, not the WHERE, so the
      athlete's own entry is still exported.

16. **The export's check-ins file, and one bodyweight test** (FAM-1 14b, [plan](../plans/fam-1-14-export.md)):
    `checkinMonthRows` reads every live entry with no movement that is not `bodyweightEntry()` (no
    movement, AND the weigh-in activity OR the bodyweight metric), and `bodyweightMonthRows` uses the
    same conjunct, so each live entry lands in exactly one of the three files (`verify/day.ts`, the 14b
    proof; mutations 368–371, 376–379). A weigh-in naming a movement is the strength log's alone. Its `entryId` is for the proof only: `lib/dal/export.ts` maps fields one by one.
    **The export is the household owner's** (FAM-1 export follow-up, [plan](../plans/fam-1-export-owner-only.md)
    PR B): `buildExportEntries` narrows with `ownerScope()` and returns `null` (the route's one `404`)
    for any other login, before a month is read, with one `export_profile` authority event. `isOwnerOf` on `loggedMonths` makes a scope cast past that narrowing read zero months (`db:verify` + mutation 610); it reads no column, so the authority stays the membership row's role. The three file reads are
    deliberately not owner-gated: every member may see those rows in the app (Q2), and the DAL reads
    files only for the months `loggedMonths` returned.

### A group renames an item it made (`MOV-1`, Beta 1 G1b 8.5)

`renameHouseholdMovement` ([plan](../plans/beta1-g1b-chunk-8-catalog.md) § PRs 8.5 and 8.6; the
flowchart is [architecture.md §4](../architecture.md)). What a change to it must keep:

- **One lock with `newItem`, taken before the name is checked.** "Push ups" and "Pushups" read as one
  item and have different slugs, so the unique index lets both through. Only `lockHouseholdItems` makes
  the second writer check after the first has written (mutation 1046; three race cases in
  `db:concurrency`). A new writer of an item's name takes it too, as `PRIV-3` 3c-iii's `rename-item` will.
  The race file's `race`, `householdWith` and `loggableItem` are shared: a replayed ✓'s race
  (`concurrency/amended-replay.ts`, 2w7) uses them, and each `newTick()` keeps one `clientId`.
- **The order:** household lock, item `FOR UPDATE`, stale check, name check, write. `logRow` reads the
  item `FOR KEY SHARE` ([day-writers.md](./day-writers.md) invariant 34), so a ✓ in flight lands first
  (mutation 1055, a race case). Keep the `FOR UPDATE`: the slug's unique index is partial, so the
  `UPDATE` alone locks the row `FOR NO KEY UPDATE`, which does not wait for a ✓.
- **A library movement, another group's item and an unknown id are one answer**, `not_found`
  (`movementInHousehold`; mutation 1045).
- **The name check is skipped only when the slug does not change.** Never when the "same movement" key
  matches: the key drops a plural `s`, so a group's "Goblet Squats" could take the library's slug.
- **`itemAlreadyNamed` and `newItem` must find the same item for a name.** `newItem` keeps its own two
  steps because it answers with the whole item; `db:verify` compares the two over every library name
  and alias.
- **A replay is known by state:** the stored name is already the new one, so it answers the first
  success and writes nothing. A name that differs from the one the form showed is `stale` (1047).
- **The unique index is the last guard,** for a row the lock's readers do not list (a deleted item still
  holds its slug). Its error is caught outside the transaction and never logged: it carries the typed name.
- **No log is rewritten.** Which name a logged item shows is `shownItemName`, one rule for every read:
  the group's own item by its current name, anything else as it was logged (1048, 1049). `lib/dal/entries.ts`
  follows it too, joining the item through `movementInHousehold`. The export prints the item's current slug, so
  past rows follow a rename.
- **`householdMovementRows` lists only the group's own live items, and counts only its own athletes'
  live logs** (1056, 1057): another group's name, or that it logged something, never shows.

## Traps

- **A household-scoped write in the seed goes inside the `fixtures` branch** (`seedFixtures`), never in
  `seedReference` (`OPS-2` PR 1). Production's `db:seed` runs without the flag on every push to `main`,
  so anything outside the branch reaches a real family's database. `verify/seed.ts`'s Proof A counts
  every `HOUSEHOLD_GRAPH` table after a production seed, and it fails on the first such row.
- **The flag also picks the movement library** (`CAT-3` A2-ii, F1-i): without it `CATALOG_MOVEMENTS`,
  with it `CATALOG_FIXTURE`, both from `seedLibraryOf`, and no legacy row on either since F1-i. With fixtures,
  `assertSeedOwnsDatabase` runs before any write: the library is global, so a refused run must not
  leave it behind ([plan](../plans/cat-3-a2-ii-seed-switch.md), D1, D2).
- **The seed also runs over rows an older seed wrote, in CI** (`migrate-upgrade`, `ci.yml`;
  [plan](../plans/td-neon-branch-rehearsal.md), PR 1). The base branch's migrations and fixture seed
  run first, then the head's migrations and production's seed (no fixtures), as `migrate.yml` does on
  a merge. A seed change that only works on an empty database fails there, not in production. The
  runners allowed to set the fixtures flag are listed in `seed.ts` → `SEED_FIXTURES_ENV`, and
  `seed-fixtures-is-contained.test.ts` pins them.
- **The seed's report is counts only** (`CAT-3` A2-i). `seedReference` returns `SeedCounts`, numbers
  only, and `seed()` prints them through `reportSeed`. `migrate.yml`'s log is public, so never print a
  slug a household also holds or a row's `name`; list them from your own console (`docs/runbooks.md` →
  "the seed's shadow guard fired").
- **A DB constraint reached by a crafted body is a 500 that discards the whole transaction.** For a
  gym-floor session that is the worst possible failure — the athlete loses everything they logged.
  Validate at the boundary so the constraint is a backstop, not the error message.

- **⚠️ An AMEND is a different verb from a CREATE, and its guard is the WHERE (V1-24 PR 1b).**
  `updateBodyweightEntryById` does not re-check ownership in the action — the
  guarded UPDATE _is_ the check, and it lives in `packages/db/src/writers/` so `db:verify` runs the
  same code the app does. Every pin in that WHERE refuses a crafted POST, and the metric pin matters
  most: **without `metric_key = 'bodyweight'` the endpoint rewrites any entry the profile owns** — a
  push-up bout, a sleep reading — into a bodyweight. It is a **constant, never an argument**, because
  a parameter can be passed wrong by a future caller. A program row's numbers are `amendRow`'s
  (`day-writers.md` invariant 23). The legacy set edit that shared this rule is deleted (LEGACY-1).

  Two more rules that WHERE encodes:
  - **The live-profile predicate is `writers/ownership.ts`, and since TEN-1 it carries the household.**
    It had 11 hand-typed copies; the amends, `listEntriesForDay` and the old adherence read converted at
    V1-24/DAL-1, TEN-1 1b converted the three profile-resolution sites plus everything `ownedEntryIds`
    reaches, and **TEN-1 1c converted the tail: the hand-written count is now ZERO.** 1c's seven sites
    were `logCheckinEntries`, the legacy writer's resolve (deleted since), `programDayRows`'s
    `isThisProfile`, `export-month`'s three reads, and `seed.ts`'s plural variant (`inArray` where
    `isLiveProfile` has `eq`, so it takes the household half, `inHousehold`, directly). A security
    predicate is the last thing that should drift between call sites, so a new read or write uses the
    helper — never an eighth copy, and never a hand-written `household_id =` beside it.

    **THREE deliberate exceptions, each documented where it lives, none a copy of this predicate.**
    `reportScopeMiss` in `lib/dal/household.ts` is an _existence-only_ probe that reaches `db` with no
    scope on purpose (it is how the miss path tells `cross_household` from `unknown_resource`) and
    returns `void` so it cannot be copied into something that returns data. **Since FAM-1 contract
    change C11 it reports four kinds of id** (a profile's, a program's, a workout's, a
    prescription's), still as that one declaration. For the three program kinds it asks "live, in a
    household that is not the caller's" through `programBlockInHousehold`, negated, because a
    program read serves less than "live, in my household" and the caller's own row can miss. A DAL
    function that resolves one of those ids calls it on a miss; none writes a probe of its own. No
    limiter reads the event: the mutating actions are limited per signed-in user by `enterMutation`
    (invariant 1), and the runbook's alert is the event's only consumer. That alert fires on an issue's
    triggers (a new issue, an escalating one, a regressed one), not per event, and was first
    created on 2026-11-17 (UTC): [runbooks.md](../runbooks.md) → "A cross-household scope miss". `getActivityTypeByKey` and
    `getMetricDefinition` in `catalog.ts` are global reference reads.
    ✅ **`findOrCreateMovementId` was a fourth and is not any more** — `TEN-2b` scoped it, and
    `scoped.test.ts`'s dead-entry assertion is what forced its allowlist entry out rather than letting
    it stand as coverage nobody re-earned. **`PICK-1` PR 2 then deleted the function itself**, so
    `catalog.ts` holds no write path at all. ✅ **`TEN-2c` dropped `movements_slug_unique`**, so each
    household now holds its own row for a slug, and `TEN-2d` (0018) **deleted** the resolver's `23505`
    fallback — 0017 had already made it unreachable, and it outlived the drop by one PR only because
    nothing couples `migrate.yml` to the Vercel deploy. The denial window is closed. ⚠️ **That is still
    not "no residual":** the pre-`TEN-2b` rows at `household_id IS NULL` are served to every
    household by global-first, closing at `TEN-2c-1`. It was a **schema window, not a scoping gap**,
    which is why it was never an allowlist entry — see `writers/movement-catalog.ts`'s docblock and
    [data-inventory.md](../privacy/data-inventory.md) §4.
    The canonical lists are `ALLOWED_UNSCOPED` and `PROBE` in `apps/web/lib/dal/scoped.test.ts` —
    read them there rather than trusting this restatement.

    **Since TEN-1 1d those exceptions are a TEST rather than this paragraph** —
    `apps/web/lib/dal/scoped.test.ts`, two assertions with one exception list each: (1) nothing in
    `lib/dal` reaches `db` without resolving or being handed a `HouseholdScope` (exceptions:
    `catalog.ts`'s **two** reference reads, since `TEN-2b` scoped the third, and household setup's
    write, `setup/setup.ts#setupHouseholdForCaller`, whose caller has no household yet: chunk 2w
    2w1), and (2) nothing builds
    its own ownership predicate (exception:
    `household.ts#reportScopeMiss`, the probe). Two lists rather than one because assertion 1 **cannot** see the
    probe: it resolves a scope to classify the outcome and then queries without it, so it reads as
    scoped there. The unit is a **top-level declaration, exported or not**, because a private helper
    reaching `db` unscoped is the same leak as a public one (`export.ts` → `liveMatchesFor` is that
    shape). Comments are stripped, so a `// TODO: getHouseholdScope()` cannot satisfy it. And a
    **dead-entry** assertion fails if an allowlisted function stops needing its entry, so `TEN-2` has
    to delete `findOrCreateMovementId`'s rather than leave it standing — the
    `household-synthetic-is-dark.test.ts` lesson: an allowlist that cannot go stale.

    ⚠️ **It is a call-site guard, so it cannot see SQL.** Delete the household conjunct from
    `isLiveProfile` and the `db:verify` matrix goes red in both directions while that file stays
    **green** (`db:mutations`' patch 01 demonstrates exactly that). Three vehicles, none of them the
    proof alone. The other half of the containment — the scope **type** — is
    `packages/db/src/scope.test.ts`, and the two deliberately do not overlap.

    ✅ **`packages/db/scripts/corrections/registry.ts`'s three copies are gone too (1d).** They were
    outside the domain the `lib/dal` guard inspects, so they were stated rather than claimed away;
    they now ride `isLiveProfile` / `inHousehold`, and no correction holds a raw `household_id`. See
    "When the app cannot fix the data" below.

  - **The amend's re-read (`findAmendableBodyweight`) shares the UPDATE's shape predicate**, so the
    three-way branch can only ever see a row the UPDATE could have written. It lives in the writer, not
    the app DAL, so `db:verify` proves it.
  - **Zero rows means four different things** — wrong owner, stale id, wrong shape, someone got there
    first — and the action must tell them apart. `editBodyweightAction` re-selects under the same
    ownership scope and branches three ways, including the **replay** case: a lost response on gym
    wifi retries the POST, the row has already moved, and answering _"someone else changed this"_
    would be a conflict with nobody, over a value that is already correct.

- **⚠️ A BLANK amend is a hide, not an UPDATE (V1-24 3b-bw).** On the day page it is an empty ✓ in
  the inline Change (named `Clear weight`; the hint under the field says so). `editBodyweightAction` reads the row
  first (`bodyweightRowForAmend`, which sees a hidden row and returns only its day), bounds
  the write by **the row's own day** through `resolveDeclaredDay` (a posted `day` is never read), then
  sends a blank to `clearBodyweight` (`…/writers/single-value.ts`) and a number to the guarded UPDATE.
  `clearBodyweight` opens its own transaction, locks the row `FOR UPDATE OF entries`, compares unit and
  `seenValue` **after** the lock (so a concurrent amend is `stale`, not `notFound`), and hides through
  `hideEntries`, which stays the only app writer of `deleted_at`. A hidden row is a replay unless the
  day's slot is held again. The metric is a pinned constant per wrapper, never an argument.
  `editBodyweightSchema` turns only a STRING that is empty after trim into `null`; an absent `value`
  is refused, so a crafted POST cannot clear by omission.
  **`editPracticeAction` (V1-24 3b-life-a) is the same order** through `practiceRowForAmend`,
  `clearPractice` and `updatePracticeEntryById` (`…/writers/practice.ts`), and it is this module's
  **first action in the FAM-1 contract** that AGENTS.md requires of a new mutation: typed input
  (`editPracticeSchema`) and a typed result (`practiceAmendResultSchema`, both
  `packages/shared/src/practice-shapes.ts`), refusals returned as reasons, FormData only at the edge
  (`practice-amend.tsx` builds the input and maps each reason to copy).

- **⚠️ `logBodyweight` dedupes ONLY on `client_id`, so the UI is what prevents a second submit
  (V1-24 PR 1a).** `entries` has no natural-key uniqueness — the only unique index is
  `uq_entries_client_id`. The bodyweight form used to reset itself **and mint a fresh `client_id`**
  on every success, which made a second submit a second ROW, over an input the reset had just
  emptied. That is how prod ended up with duplicate weigh-ins.

  `BodyweightSection` (`app/p/[profileId]/bodyweight-section.tsx`) now renders the form only when
  the day has no weigh-in, the form's `client_id` is **stable for the life of the mount**, and the
  form is keyed on the **day** so a day change remounts it (a mount surviving a client-side day change
  replays one day's key for another — an `ON CONFLICT DO NOTHING` no-op that reports success). **Do
  not re-introduce key rotation or drop that key.** This removes the second-submit path; it does
  **not** make a duplicate impossible — two mounts (two phones, two tabs) hold two keys and can still
  write two rows until V1-24 PR 1d's index. So the receipt lists every live row, and nothing may
  assume one weigh-in per day yet. ⚠️ That index must be scoped `WHERE metric_key = 'bodyweight'`:
  `metric_key` is the discriminant for **every** metric, and the accumulating calisthenics log
  several rows a day by design.

- **The bodyweight plausibility bound lives in the shared schema, keyed on the unit** —
  `BODYWEIGHT_BOUNDS` in `packages/shared/src/bodyweight.ts` (20–500 lb, 10–230 kg), checked in a
  `superRefine` whose issue is filed on `value` so `flatten().fieldErrors.value` carries it to the
  form. Any spec or fixture that logs a bodyweight through the action must use an in-range value (the
  e2e warm-up used `0.5`).

- **⚠️ React 19 resets UNCONTROLLED fields in a `<form action>` when the action settles — even when
  it returns `{ ok: false }`.** A rejection that names the typed value ("check the decimal point")
  then points at an empty input, and a `<select>` snaps back to its `defaultValue`. On the weigh-in
  that turned a kg user's corrected `84.5` into a saved 84.5 **lb** — in range, so nothing caught
  it. `bodyweight-form.tsx` therefore holds `value` and `unit` in state; `e2e/a11y.spec.ts` pins that both survive a rejection. Any form whose fields
  must outlive a rejected submit needs the same. **⚠️ Controlling a `<select>` is not enough:** the
  reset is a native `form.reset()`, and React keeps a controlled input's `value` attribute in sync
  but never a select's `defaultSelected`, so the select shows the first option while state holds
  another. The form re-asserts it in a layout effect.
  🔴 **A RADIO is the same family, and `defaultChecked` is the fix — not a layout effect** (PROF-1
  a-1u). React freezes a controlled radio's `defaultChecked` at mount, so a native `form.reset()`
  returns it to unchecked no matter what `checked` renders. Probed three ways on the add-athlete form:
  `checked={kind === v}` → **wiped**; `defaultChecked={kind === v}` driven by state → **survives**;
  `checked` plus a `useEffect` that re-asserts `.checked` → survives, but pokes the DOM after React
  has committed and paints a frame of unchecked radios. So: hold the value in state, render it as
  `defaultChecked`, and keep `onChange`. ⚠️ **"Controlled" is not one property here** — React syncs a
  text input's `value` attribute (so a controlled text field survives) and neither a select's
  `defaultSelected` nor a radio's `defaultChecked`, which is why the three cases need three different
  answers and why `a-1u` shipped the wrong one first. The e2e assertion that the radio survives a
  name-only refusal is what caught it.

- **⚠️ A duplicate-name warning is ADVISORY, and the write path says so (PROF-1 a-1d).**
  `createProfile` folds the name (`foldName`, NFKD + `\p{M}` + `\p{Cf}`) and answers
  `{ reason: 'duplicate', match, atCap }` **before** the quota — deliberately, because an archived
  twin occupies a slot and a full household must still be offered **Restore**, which needs none.
  Three things about it are load-bearing and easy to undo by accident:
  **(1) the fold is compared in JS inside `ownership.ts`**, never as `lower(name) = $1`, or the
  folding rule forks into a weaker SQL copy;
  **(2) the `client_id` exclusion is NULL-SAFE** — `profiles.client_id` is nullable and the seed
  writes none, so a bare `ne()` drops every pre-`a-1w` athlete and the warning dies for every
  household that exists, while fixtures built through `createProfile` keep passing;
  **(3) the acknowledgement is a FOLDED NAME, compared server-side to `foldName(parsed.name)`** — a
  boolean would let consent to "Ada" wave "Bea" through.
  🔴 **It prevents nothing.** Two requests with different keys and the same name both insert; a
  unique index on a folded name is impossible because "Add another" is a feature. Do not describe it
  as a constraint.

  🔴 **(4) RENAME runs the same check, but gated on the FOLD — not on the id** (PROF-1 a-1d-ren).
  `renameProfile` reads the stored name and skips the lookup entirely when
  `foldName(new) === foldName(stored)`. ⚠️ **Excluding the athlete being renamed is NOT equivalent
  and was the plan's first answer:** two live athletes sharing a name is the _designed_ case, so a
  parent fixing `ada` → `Ada` on Ada #1 would be warned about **Ada #2** — a collision that already
  existed and that this edit does not create. The fold guard also makes an exclusion parameter
  unreachable **sequentially**, which is why `findNameMatch` has none: with the fold unchanged the
  lookup never runs, and with it changed the row's stored name folds to the OLD value and cannot
  match. ⚠️ **Under concurrency the match CAN be self** — two renames of the same row to the same new
  name, where the second's lookup finds the row after the first commits. The stored name is correct
  either way (the rename is idempotent on the fold), so that is advisory copy being wrong rather than
  corruption, and an exclusion parameter would not have helped: the write had already landed.
  ⚠️ **Narrowed, not retired, by the stale-rename fix:** a rival that commits before the pre-read is
  now answered `ok` (stored = name); one landing between the pre-read and the lookup still
  self-matches.

  🔴 **(4b) A stale rename is REFUSED, not last-write-wins** (the stale-rename fix,
  [plan](../plans/td-stale-rename-refused.md)). `renameProfile` takes a **required** `seenName`, the
  name the form showed, and applies only if it is still stored: the `seenValue` idiom, compared by
  value. **Unlike the amends, the branch lives in the WRITER** (`classifyRename`, run on the pre-read
  and on the 0-row re-read), so `db:verify` proves every arm:
  - stored = name → `ok` with no write (a replay, or two devices choosing the same name);
  - stored ≠ seenName → `stale` with the stored name, **before** the duplicate guard;
  - the UPDATE carries `name = seenName`, so a rename landing between the read and the write matches
    0 rows and is classified again.

  The scoped pre-read is now leak-bearing (`stale.current` is a minor's name), proved both ways.
  🔴 **The form's `seenName` is captured once at mount and advances only on a `stale` answer**
  (`rename-form.tsx`). Captured from the first answer's echo when the page arrived with one (a
  `stale` answer's stored name, else the echoed `seenName`), else from the stored name: a no-JS
  refusal must never re-seed it from the stored name while the field shows the typed one. Never bind it to the `name` prop: a server refresh would advance it silently
  while the field keeps stale typing, and the next Save would overwrite with no refusal. While the
  refusal shows (it is LATCHED: kept across a field error or a page-level refusal, cleared only by `ok`
  or `duplicate`), `seenName` rides on the submitter: Save anyway carries the stored name, and the
  sentinel carries an EMPTY one, which no stored name equals, so every Enter re-refuses. **The latch
  holds only once the page has loaded.** Before that every answer mounts the form afresh, so the next
  refusal drops this one and brings the plain Save back. After a field error it carries the `seenName`
  last submitted: the empty one after Enter, which can never overwrite, or the stored name after Save anyway, which the parent
  already chose to overwrite. After a page-level refusal the field starts from the stored name too.
  ⚠️ The rename
  envelope carries **no `atCap`** — a rename creates nothing, so the quota is never consulted and the
  field would always be `false`; it is optional in `ActionState` for exactly that reason.

  **(4c) A group's rename follows the same rule** (`GROUP-1` PR 1,
  [plan](../plans/beta1-group-rename.md)). `renameHousehold` classifies the stored name before its
  `UPDATE` and again after one that matched nothing. It differs from an athlete's rename in four ways:
  - only the group's admin may call it (`OwnerScope`), and the request names no group: it is the
    caller's membership;
  - a 0-row `UPDATE` whose stored name still equals `seenName` answers `retry`, never `stale`, which
    would name the name the form already shows;
  - there is no duplicate check: "taken" would tell one group that another exists;
  - it speaks the typed contract (`renameHouseholdSchema`), not `FormData`, and revalidates Group
    settings on `stale` as well as on `ok`.

  It has no `clientId`, an accepted exception to the idempotency rule: a replay finds the name stored
  and answers `ok`.

  🔴 **(5) And the fifth one lives in the FORM, which this guide does not own** — recorded here
  because it is the only place both halves are visible. The acknowledgement travels as a submit
  button's `name`/`value`, so **which button is the form's default decides whether an unacknowledged
  Enter silently acknowledges.** HTML activates the first submit button in **tree order** on every
  implicit submission (Enter in a text field, Enter on a focused radio, a soft keyboard's Go, an IME
  confirm) — and while the warning shows, the primary "Add" is unmounted, which promoted the
  callout's "Add another" to default and created the second athlete from a stray Enter.
  `add-athlete-form.tsx` therefore renders a **hidden submit sentinel first in the form**, carrying
  the _unacknowledged_ label, so implicit submission re-warns instead. Two traps follow from it: a
  **keydown handler is not a substitute** (it guards only the element it is attached to, and the
  radio path slips past), and **jsdom cannot prove any of this** — it implements no implicit
  submission, so "no submit fired" is vacuously true there. The unit test is structural (the
  sentinel is first, and unacknowledged); the real key is driven in `e2e/athletes.spec.ts`.
  ⚠️ If a later change re-introduces a visible submit above the sentinel, or makes the sentinel
  conditional on something other than "a warning is showing", the Enter hazard returns silently.

- **`revalidatePath` is not optional.** Per-user data is dynamic and must never be cached across
  users; forgetting the revalidate after a mutation shows the athlete stale data and looks like the
  write failed, which prompts a duplicate submit. **One exception (PERF-3):** the day page's four row
  writes (`row-actions.ts`) call Next's `refresh()` instead. It puts the same fresh page in the
  response, but `revalidatePath` also emptied the router's prefetch cache, so every link on the day
  page was fetched again after each ✓ (about 16 requests, measured on production 2026-11-26). It is safe
  only while the router's prefetches hold no ✓-dependent data: today they hold route trees and the
  layouts above each `loading.tsx`. A layout under `/p` or `/programs` that renders a per-day count, a
  `<Link prefetch>` (full prefetch) to a page with counts, or turning on PPR or `cacheComponents`
  would serve that data for up to 5 minutes after a ✓; such a change returns these actions to
  `revalidatePath`. `e2e/day-page.spec.ts` pins the response header (`x-action-revalidated: 2`).
  Turning on PPR or `cacheComponents` has a second re-check, outside the write path: the nav rail's
  memory (`components/layout/nav-rail-memory.tsx`, [plan](../plans/td-nav-rail-memory.md)) reads
  `useParams()` inside `[profileId]/loading.tsx`, and the switcher row drawn from it
  (`RememberedSwitcher` in `nav-rail-memory.tsx`) reads `usePathname()` there too, as does the
  choice of the fallback's shape by route (`ShapeForRoute`, in the same module); a
  dynamic param would suspend all three. The outer `app/p/loading.tsx` reads `usePathname()` too
  (`FrameForRoute`, same module), so it would suspend as well, and nothing sits above it: no
  fallback at all, the old page left up with no busy state.

- **Server Actions are not HTTP routes and cannot be tested as such.** Test them as plain async
  functions with Clerk's `auth()` and Drizzle mocked. Async Server Components need Playwright, not
  Vitest. This is why logic belongs in the (synchronous, testable) DAL.

- **`packages/db` is typechecked since DX-7 — `verify.ts` included.** `pnpm typecheck` runs
  `apps/web` **and** `packages/db` (`packages/db/tsconfig.json`), so `scripts/**` — unreachable from any
  app import, and where the `db:verify` proofs live — is finally covered. Before that a writer's `sets`
  parameter type could say a field was REQUIRED while `db:verify`'s fixtures omitted it, and nothing
  objected until Postgres reported `invalid input syntax for type numeric: "undefined"`; DX-7 found
  exactly that, three times. **Still handle both** (`=== null || === undefined`) in a writer taking
  values from both zod output and hand-written fixtures — the writer's inner signature deliberately
  permits omission, and the type only covers callers the compiler can see.
  ⚠️ **`packages/engine` has no tsconfig of its own**: it is checked only _transitively_, via the
  app's imports, so a file nothing imports is still checked by nothing. `packages/shared` has one
  (tests included), so a type-level pin in a shared test does fail.

- **A derived column must be derived from the value actually being written.** `entry_set_quantities`
  stores `dimension` alongside `unit` and a composite FK checks the pair. Hard-coding `'mass'` there
  was correct while movements were lb/kg-only and became an FK violation — surfacing as a 500 — the
  moment a movement could be logged in `sec`. Derive it (`UNIT_DIMENSION_BY_CODE[unit]`).

- **✅ The proxy matcher INCLUDES `/api` — since `AUTH-1` 1a, and this bullet said the opposite until
  2026-11-01.** It did exclude `/api` and `/api/*`, which is why V1-13b's export lives at
  `/p/[profileId]/export`. 1a dropped the exclusion (`auth()` throws when `clerkMiddleware()` did not
  run, so an excluded handler could not authenticate at all), and ⚠️ **what has NOT changed is the
  rule:** the matcher is not an authorization boundary, so a handler under `/api` still owes its own
  in-process **session** check, and `/api/sync` additionally owes an origin or token check.
  `app/pages-need-a-session.test.ts` requires that check of every Route Handler it discovers — **one named
  helper, never an alternation**. ⚠️ At `1d` the matcher's own justification changed too: it is no
  longer "what decides whether the gate runs" but "`auth()` must be able to answer and the headers
  must land".

  🔴 **This is the ONE list of where the stale claims lived** — both classes, since the sweeps kept
  finding them together: the `/api`-matcher claim, and the auth-state claim ("no auth until Clerk
  v1.5", "actions are deliberately unlimited"). Everything else cites this list rather than keeping a
  copy, and nothing here is counted, because two attempts at a count were both wrong:

  - `apps/web/app/p/[profileId]/export/route.ts` — the handler's own docblock, quoting a matcher that
    was no longer in the file
  - `.github/SECURITY.md` — the `/api/sync` paragraph, contradicting the top of the same file
  - `apps/web/e2e/export-csv.spec.ts` — the justification comment on the gating test for that handler
  - `docs/runbooks.md` — the preview section, as an operational fact
  - `docs/status.md` — the MVP record
  - `docs/plans/ops-1-preview-isolation.md` — a merged plan: annotated, original text kept
  - `docs/plans/ai-1-nl-logging.md` — ⚠️ **not history**: the design doc whose S8 security argument
    rested on the premise, for an endpoint nobody has built yet
  - `.claude/agents/security-reviewer.md` (twice) and `.claude/skills/review-pr/SKILL.md` — handed to
    a reviewer **as fact**, citing a `tech-debt.md` entry that no longer exists
  - `.claude/skills/add-server-action/SKILL.md` — the same class aimed at the **author**: "no auth
    until Clerk (v1.5)", "actions are deliberately unlimited", "nothing to test yet"
  - `.claude/skills/review-pr/reporting-contract.md` — a second copy of the auth state, reaching a
    reviewer **before** the corrected one

  ✅ **RECONCILED at `AUTH-1` 1d (2026-11-05)**, which is exactly what this note asked for: when the
  gate conjunct went, every copy became a separate place to get it wrong. Updated in the same PR —
  `.github/SECURITY.md`, `AGENTS.md`'s rate-limit line, `.claude/agents/security-reviewer.md`,
  `.claude/skills/review-pr/SKILL.md`, `.claude/skills/add-server-action/SKILL.md`,
  `apps/web/e2e/export-csv.spec.ts`, `apps/web/app/p/[profileId]/export/route.ts`, `docs/runbooks.md`,
  `docs/status.md` and `docs/plans/ai-1-nl-logging.md` (not history — a live design doc).
  ⚠️ **Dated plans and changelog fragments are NOT rewritten**, so a grep for the old claim still
  finds them; that is the policy, not an oversight. Still no count here: two attempts at one were
  both wrong.

- **⚠️ The bodyweight export carries each row's UNIT; `kg` is converted, everything but `lb`/`kg`
  throws (CSV-1).** The legacy column is `weight_lb`, so a kg weigh-in written bare reads as pounds
  downstream. `lib/dal/export.ts` must keep mapping `unit` from `bodyweightMonthRows`. A kg row writes
  the pounds equivalent (one decimal) and keeps `logged <value> kg` in notes — Ray's decision
  (2026-10-02), because a kg weigh-in is ordinary and cannot be repaired in the app (the amend keeps the
  unit; there is no delete), so refusing would have 500'd the whole export (EXP-1). A NEW bodyweight unit
  must get its own rule in `buildBodyweight`, or it throws.

- **`sslmode=require` encrypts but does NOT verify the certificate.** Neon's strings ship `require`,
  which leaves the connection open to an active machine-in-the-middle. `createDbPool` upgrades it to
  `verify-full`, and deliberately leaves a string with **no** `sslmode` untouched — local Postgres has
  no TLS, and forcing it there would break every local run to fix a hosted-only concern.

- **The UI must never be STRICTER than the endpoint it fronts.** `resolveDeclaredDay` accepts a write
  within ±1 day (`WRITABLE_DAY_RADIUS`), so the page gates its forms on the _same_ exported constant
  (`isWritableDay`) rather than a re-typed `1`. V1-15 hit this twice: hiding yesterday's forms would
  have refused what the server allows, and flooring day-navigation at `profiles.created_at` alone
  would have clamped away a day that was still writable.

- **Sentry does NOT auto-instrument Server Actions.** They must be wrapped in
  `withServerActionInstrumentation` or the failure is invisible.

- **⚠️ A boundary test that cannot fail is worse than none, and `db:verify` has a gate for that
  (TEN-1 1b).** `pnpm db:mutations` applies each committed patch in
  `packages/db/scripts/mutations/`, runs `db:verify`, asserts it goes **RED**, and reverts; it runs
  inside `pnpm verify`. **Five mutations today**: deleting the household conjunct (must redden 18
  assertions), pointing `verify.ts`'s `A_SCOPE` at the household next door (the "dual" — it catches
  the half the first cannot, because a **negative** assertion like _"refuses a non-done row"_ still
  returns `null` when threaded with the wrong scope and would silently stop proving its own message),
  **undoing 1c's seven conversions**, dropping the **correction's** household conjunct, and — for
  1d's catalog verdict — removing the shared `movementSlug` derivation. **Each patch names the
  assertion that must fail FIRST in a sibling `.expect` file, and the runner compares it**, so a patch
  that reddens the wrong proof fails the gate rather than passing as "something went red". And since
  1d the TEN-1 block in `verify.ts` runs **1b-then-1c** (`ten1ReadMatrix` over two lists), so patch
  03's full claim — _every 1b assertion green, then a 1c one_ — is what one run shows; before the
  reorder the 1b rows below a 1c failure were unreached rather than green, because `db:verify` is
  fail-fast. **Order is load-bearing there: do not interleave a 1c proof back above a 1b one.**

  **Patch 04 is deliberately NOT "scope the catalog".** That is `TEN-2`, not a one-line break, and a
  leak assertion driven by the same name on both sides cannot be falsified by any change that keeps
  the signature. It breaks the property the verdict actually rests on — that one derivation is the
  single **global arbiter** two households' different spellings converge on. Without it the verdict
  would be measuring fixture ordering.
  **Patches, never a runtime flag:** a switch that can disable a BOLA predicate must not exist in
  shipped `packages/db` source. Editing a mutated line means regenerating its patch — the gate then
  fails loudly with _"does not apply"_ rather than passing vacuously.

- **⚠️ Every new `db:verify` leak assertion ships with its POSITIVE twin.** `verify.ts` learned this at
  V1-10: _"asking only one way would pass even with the household scoping deleted, since the
  globally-newest block happens to be the verify one — the assertion would then be proving fixture
  ordering, not ownership."_ So a zero-rows assertion always comes with one proving the same call
  returns rows for the right household. ⚠️ **`PROF-1 b-s` found the sharp edge of that rule and did
  NOT widen it:** a proof needed a member-roled scope, which would have been a third mint. The fix
  was to **spread** `{ ...A_SCOPE, role: 'member' }` instead — and that is a better test, because the
  case under test is a _forgery_, which is what a spread-and-overwrite is; a minted member scope
  would have been a legitimately-made one, a weaker thing. A guard that pushes back is sometimes
  right about more than it was written for.
  And `verify.ts` mints **exactly two** scopes, `A_SCOPE` and
  `B_SCOPE`: a scope minted at a call site makes an assertion pass for the wrong reason, invisibly.

- **⚠️ FAM-1's new `db:verify` proofs do not go in `verify.ts` (step 0c).** That file was the one
  place every data lane would append to, so each lane has a proof module beside it:
  `packages/db/scripts/verify/{schema,program,day,single-values}.ts` (lanes A, P, E and S; each
  header names its owner and steps), and `verify/erasure.ts` after them ([erasure.md](./erasure.md)). `verify.ts` calls each once, **last**, so a lane's rows cannot
  change what an older whole-table assertion counts, and a lane's proof cannot become the first
  failure under an existing mutation patch. The database, `expectRejectedBy`,
  `assertCheckCoversConst` and the catalog readers moved, bodies unchanged, to `verify/harness.ts`;
  its `VerifyContext` docblock says what a module can rely on when it runs (**the database is not
  pristine by then**). A read that must deep-equal a contract fixture goes through
  `verify/normalize-fixture.ts` on both sides (public ids become labels, named timestamp fields a
  placeholder, days untouched). A module that needs its own household mints its scope as a named
  `const`; `src/scope.test.ts` fails an inline mint there, as it does in `verify.ts`.
  [Plan](../plans/fam-1-family-program.md) §4 and §6.

## When the app cannot fix the data

Some shapes are **deliberately not editable** (a bodyweight set, a labelled set, a non-`done` set) and
there is **no delete action anywhere in the app** — so a mis-tap can be unrecoverable through the UI.
For data already on the board, use a **correction**:

```bash
pnpm --filter @mat-plan/db db:correct            # list
pnpm --filter @mat-plan/db db:correct <name>     # dry run (default — writes nothing)
```

Guarded, idempotent, dry-run-by-default, targeted by `public_id`. Add one in
`packages/db/scripts/corrections/registry.ts`; rules in its README, runbook in
[runbooks.md](../runbooks.md). **A correction treats the data — the bug that produced it still needs
its own PR.**

- **A correction NAMES its household, and that is the per-era guard (TEN-1 1b + 1d).** It has no
  request to derive a scope from, so `liveHouseholdScope(db, SEED_HOUSEHOLD_PUBLIC_ID)` resolves one
  by `public_id` — never an internal id — and every predicate in the file rides it:
  `isLiveProfile(publicId, scope)` where there is a `public_id`, `inHousehold(scope)` for the one
  **bulk** shape (a whole household's profiles). After 1d there is **no hand-written ownership
  predicate left in the registry**, and no correction holds a raw `household_id`, so ADR 0006's
  capability rule holds in this script too.

  Why the conjunct matters more here than anywhere else: a `WHERE` guarded only by the value being
  corrected **from** is idempotent per ROW but not per ERA. `routine_config IS NULL` is the correct
  state for a newly-created athlete after PROF-1, so an unscoped `--apply` later would stamp this
  household's routine onto somebody else's brand-new kid — a write with no delete action behind it,
  i.e. exactly the unrecoverable class corrections exist to repair rather than cause. The household
  predicate makes the correction **expire on its own**, and `db:verify` proves it in both directions
  by running the registry entry's own dry run.

- **Fixture athletes are role-named, and the name is a const.** `SEED_PROFILE_NAME` /
  `SEED_PROFILE_2_NAME` (`packages/shared/src/seed-ids.ts`) hold `Athlete One` / `Athlete Two`. Never
  re-type the literal and never put a real first name in a fixture, a comment or a test — this repo is
  public and holds minors' data (AGENTS.md → "No personal names"; `OSS-1`). `db:verify` pins the
  literal **once**, on the assertion side, so a real name cannot come back unnoticed. Prose about a
  real logged incident says "an athlete", not a fixture name — the fixture is not the child.

## Changing it

| If you are…                   | Start here                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------- |
| adding a mutation             | a writer in `packages/db/src/writers/` first, so `db:verify` can prove it       |
| adding a Server Action module | `app/p/[profileId]/mutating-actions.ts`: its docblock lists the three files     |
| adding a read                 | `lib/dal/` — and decide DTO shape before the query, not after                   |
| changing a request/response   | the shared zod schema in `packages/shared` in the SAME PR (types via `z.infer`) |
| adding a batch/external read  | a Route Handler, not a Server Action — actions dispatch sequentially            |

Mandatory boundary tests in the same PR: **unauth → reject · wrong-owner → forbid · bad body →
zod-reject**, plus replay → one effect. Then `pnpm verify` and `pnpm e2e:local`.

## Background

- [AGENTS.md](../../AGENTS.md) → "Server conventions" and "Backend / API PR rules"
- [.github/SECURITY.md](../../.github/SECURITY.md) — BOLA-first
- [spec.md](../spec.md) §4 — the data model
