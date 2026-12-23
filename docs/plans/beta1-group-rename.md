# GROUP-1 — the group's name is shown in Group settings, and an admin can change it

> Backlog: [plan.md](../plan.md) → `GROUP-1`. Decided in the
> [G1 spec](../specs/beta-1-g1-first-invited-family.md) § Delta 9 item 3 _(maintainer, 2026-12-16)_.
> One plan for two PRs. No code ships with it. The code says _household_; every screen says _group_.

## Where this sits

- **Pillar:** Beta 1, after the invite. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar
  `ren` ("Household rename, the name shown (2 PRs)"), which starts after `inv`. It gates nothing.
- **Beside it:** the second adult's join and `DEL-1` also change Settings. The three run there one
  after another (beta-1.md → the notes under the chart).
- _Roadmap alignment (2026-12-23): advances `MANUAL-1` row E1; gates nothing. `ID-1`'s six keep-open
  items are answered in the log below. No roadmap item moves. Checked against the public rows; this
  session did not open the private roadmap._

## Goal

An admin types the group's name once, at setup, and then never sees it: no screen shows it, and no
control changes it. A mistyped name takes an operator correction that has not been written
([runbooks.md](../runbooks.md) → "A tester reports a wrong entry", step 3). After this, Group settings
shows the name to everyone in the group, and an admin changes it there.

## Acceptance

§ Delta 9 item 3, verbatim: _"**The household can be renamed in Household settings** after the invite,
and the name is shown there, in two PRs."_

1. Every adult in a group sees its name in Group settings, at 360px, for any name the rule allows.
2. An admin changes it there and the page shows the new name without a reload.
3. A login that is not the group's admin sees the name and no Rename control; a crafted request from
   one writes nothing.
4. No request can name a group: the write reaches only the caller's own.
5. If the name changed since the form was opened, nothing is written, and the admin sees the current
   name and chooses.
6. The name still appears on no other screen, in no page title, header, filename, export, log or
   Sentry event. (The join's invite and `DEL-1`'s confirmation show it under their own plans.)
7. The published notice and the inventory are true on the day the screen ships.

## Decisions

1. **Only the group's admin renames it; everyone in the group sees it.** The name will be shown to
   people outside the group once the join ships, so it is part of who administers the group, like
   archiving. In Beta 1 every joiner is an owner (D17), so nobody meets the difference yet. Widening
   it later is one type on the writer and one boolean; narrowing it later takes something away.
   ⚠️ Neither the G1 spec nor the G2 draft says who may: **asked of the desk** (§ Open questions).
2. **The input carries no group id.** The scope comes from the caller's membership, as every write's
   does. There is no other-household case for a request to express.
3. **A rename from an out-of-date name is refused** (`stale`, with the current name), as an athlete's
   is ([write-path.md](../features/write-path.md) invariant 4b). Two admins can hold Settings open.
4. **No `clientId`.** Sending the same rename again finds the name already stored and answers
   `ok`, so a lost response is safe to retry.
5. **No duplicate check.** Names are not unique across groups, and a "taken" answer would tell one
   group another exists.
6. **No history.** The old name is overwritten, as the retention table already says of a correction.
7. **One rule for the name:** setup's `householdNameSchema` and `HOUSEHOLD_NAME_MAX` (60 code points,
   one line, trimmed). Neither is redefined.
8. **No migration.** The database CHECK on `households.name`'s length stays owed where it is recorded
   (`packages/shared/src/program/owed.test.ts`, the migration queue). Both app writers parse with the
   same schema, so this work neither needs it nor makes it more urgent.
9. **The name never travels on `HouseholdScope`**
   ([auth-1-clerk-google.md](./auth-1-clerk-google.md) → deferred items). It has its own read.

## Contract

```ts
// packages/shared/src/setup-shapes.ts: zod-free, re-exported from ./values
export const RENAME_HOUSEHOLD_REFUSALS = ['invalid', 'not_found', 'not_owner', 'stale', 'retry'] as const;
export const HOUSEHOLD_NAME_ECHO_MAX = HOUSEHOLD_NAME_MAX * 2; // UTF-16 units of 60 code points

// packages/shared/src/program/writes.ts, beside householdNameSchema
export const renameHouseholdSchema = z.object({
  name: householdNameSchema,
  seenName: z.string().max(HOUSEHOLD_NAME_ECHO_MAX), // compared, never stored, never trimmed
});
// { ok: true } | { ok: false, reason: 'stale', current: string } | { ok: false, reason: <the other four> }
export const renameHouseholdResultSchema = …;
```

- `not_found`: no session, no group, or a group erased meanwhile. `retry`: over the rate limit
  (both from `TRANSPORT_REFUSALS`).
- **[ADR 0010](../decisions/0010-api-transports.md):** §1 puts household administration on the web
  only, so there is no `/api/v1` route and nothing to amend. If one is ever added, `not_owner` is
  §6's 403 `forbidden` row and `stale` is a 409 with its word. The words are additive (§2).

## Flow

```mermaid
sequenceDiagram
  participant A as Admin, Group settings
  participant S as renameHouseholdAction
  participant W as renameHousehold (writer)
  participant D as households
  A->>S: name, seenName
  S->>S: session, rate limit, zod
  S->>S: scope from membership, admin only
  S->>W: owner scope, name, seenName
  W->>D: read the caller's live row
  alt already this name
    W-->>A: ok, nothing written
  else not the name the form showed
    W-->>A: stale, with the current name
  else
    W->>D: UPDATE where own row, live, name = seenName
    W-->>A: ok, and Settings re-renders
  end
```

The `UPDATE` changes no key column, so it does not block the foreign-key checks of anyone logging. It
waits behind an erasure's row lock, then matches no row and answers `not_found`.

## File-by-file changes

### PR 1 — `feat(settings)`: a write that renames the caller's own group, not used by any page yet

| Path                                                                                                                                                      | Change   | What & why                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/src/setup-shapes.ts`, `values.ts`, `program/writes.ts` (+ tests)                                                                         | EDIT     | § Contract. **contract-shapes' files**: the desk places the edit                                                                                                                                                                    |
| `packages/shared/src/test-support/contract-schemas.ts`, `program/{id-case,visible-names}.test.ts`; `apps/web/app/design/program/contract-exports.test.ts` | EDIT     | The registries that list every contract schema and export                                                                                                                                                                           |
| `packages/db/src/queries/household-name.ts`                                                                                                               | NEW      | `householdName(exec, scope)`: the caller's live row's name, or `null`, through `householdRowIs(scope)`                                                                                                                              |
| `packages/db/src/writers/household.ts`                                                                                                                    | NEW      | `renameHousehold(exec, owner: OwnerScope, input)`: classify, one guarded `UPDATE` (`householdRowIs`, `isOwnerOf`, `deleted_at IS NULL`, `name = seenName`), `updated_at = now()`; 0 rows → re-read and classify, as `renameProfile` |
| `packages/db/src/writers/ownership.ts`                                                                                                                    | EDIT     | `householdRowIs`' docblock says no writer writes through it; now one does                                                                                                                                                           |
| `packages/db/src/index.ts`                                                                                                                                | EDIT     | Exports                                                                                                                                                                                                                             |
| `packages/db/scripts/verify/household.ts` + its mutation patches                                                                                          | NEW      | § Test plan. Patch numbers are the desk's to allot                                                                                                                                                                                  |
| `apps/web/lib/dal/household-settings.ts`                                                                                                                  | NEW      | `getHouseholdName()` and `renameCallersHousehold(input)`: scope, `ownerScope`, `reportAuthorityRefusal`, `quietDbErrors` (the name must not reach a log through a query's params)                                                   |
| `apps/web/lib/dal/household.ts`                                                                                                                           | EDIT     | `canRenameHousehold` on `householdState()`, its own boolean by that function's rule; `AUTHORITY_ACTION.renameHousehold`                                                                                                             |
| `apps/web/app/settings/actions.ts`, `actions.registry.ts`, `actions.test.ts`                                                                              | NEW      | `renameHouseholdAction`, FAM-1 style: Sentry wrapper with no options → `enterMutation(TRANSPORT_REFUSALS)` → zod → DAL → `revalidatePath(SETTINGS_PATH)` on `ok` **and** `stale`                                                    |
| `apps/web/app/pages-need-a-session.test.ts`; `apps/web/test/{action-pins.ts,server-actions.json,case-table/coverage.ts,program-imports.test.ts}`          | EDIT     | The pins a new action owes: `HOUSEHOLD_ACTIONS`, the writer pin, the two DAL importers; no case-table case (`earlier`'s sibling reason, written there)                                                                              |
| `docs/features/{write-path,program-contract}.md`, a changelog fragment                                                                                    | EDIT/NEW | The owned globs' guides. Not `program-writers.md`: nothing under its globs changes                                                                                                                                                  |

### PR 2 — `feat(settings)`: Group settings shows the group's name, and an admin can change it

| Path                                                                                            | Change        | What & why                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/settings/group-name.tsx` (+ test)                                                 | NEW           | § Screen                                                                                                                                                   |
| `apps/web/app/settings/settings-announcer.tsx` (+ test)                                         | NEW, or reuse | The page's one live region, lifted out of `AthleteList`. The join's plan needs the same lift: whichever of the two merges first does it, the other uses it |
| `apps/web/app/settings/{page,athlete-list,loading}.tsx`                                         | EDIT          | The section first, before Athletes; the name read in the page's existing `Promise`s; the skeleton gains the section's measured bars                        |
| `apps/web/lib/constants.ts`                                                                     | EDIT          | `SETTINGS_COPY.groupName` and the lines in § Screen; the field's label and empty error are setup's (`ONBOARDING_COPY.setup`), imported                     |
| `apps/web/components/onboarding/{onboarding-copy,setup-screen}.ts*`                             | EDIT          | Only if setup's hint is false by then: its docblock says no screen shows the name. **onboarding-screens' files**: asked of the desk                        |
| `apps/web/e2e/{athletes,a11y,ui5-geometry}.spec.ts`, `apps/web/scripts/screenshot-ephemeral.ts` | EDIT          | § Test plan; the capture states                                                                                                                            |
| `docs/runbooks.md`                                                                              | EDIT          | Step 3's rename-correction sentence goes; the "in the app" table gains the row. An admin who cannot sign in still writes to the operator                   |
| `docs/privacy/{notice,data-inventory}.md`, `apps/web/lib/privacy/notice-content.ts`             | EDIT          | **erasure's files**, § Privacy. They ship **in this PR**, not after it                                                                                     |
| `docs/plan.md`, `docs/milestones/beta-1.md`, `docs/roadmap.md`, a fragment                      | EDIT/NEW      | `GROUP-1` and `MANUAL-1` E1 done; the bar                                                                                                                  |

Both PRs stay under 400 changed lines without tests and docs. PR 1 is not useful alone, on purpose:
showing the name is what makes the notice's sentence false, so the screen, the control and the notice
change once, together.

## Screen

`/settings`, a section first under the `<h1>`, before Athletes. At 360px the content is 328px wide.

**Reading.** `<h2>` "Group name". Below it the name (`text-base`, `NAME_WRAP_CLASS`, so 60 unbroken
characters wrap), then, for an admin, an outline button "Rename" on its own line; its accessible name is
"Rename the group". A login that is not an admin gets the name alone.

**Editing.** Rename swaps the name and the button for a form in the same place: setup's `NameField`
(label "Group name", the counter, `maxLength` 60, `autoCapitalize="words"`, Enter submits), prefilled,
focused inside the tap so a phone raises its keyboard. Below it, "Save" and "Cancel", 44px each. Escape
is Cancel. `NameField` already turns autocomplete off, so a phone does not offer an address for "Home".

| Moment                                       | What happens                                                                                                                                                                                                                                                                                  |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Save, unchanged or only spaces added         | The form closes with no call                                                                                                                                                                                                                                                                  |
| Save, empty                                  | "Give the group a name." under the field, focus on it, no call                                                                                                                                                                                                                                |
| Saving                                       | The button reads "Saving…", a second tap sends nothing, and Cancel does nothing: the write cannot be recalled                                                                                                                                                                                 |
| Saved                                        | The form closes, focus returns to Rename, then the live region says "Group renamed to Smiths."                                                                                                                                                                                                |
| `stale`                                      | An alert over the buttons, focused, in the athlete rename's words: "Not saved. This name was changed to “Smiths”. Save anyway to replace it, or cancel to keep it." The button reads "Save anyway" and sends `Smiths` as `seenName`; Cancel closes and shows "Smiths". The typed name is kept |
| `retry`, a lost connection or a server error | "Couldn't save the name. Try again." as an alert; the form keeps what was typed                                                                                                                                                                                                               |
| `invalid`                                    | The same words as empty, under the field                                                                                                                                                                                                                                                      |
| `not_found`, `not_owner`                     | A full load of `/settings`: the page then shows what is true (signed out, no group, or no Rename)                                                                                                                                                                                             |

The quoted names in both messages sit in their own `<bdi>`, so a right-to-left name does not reorder
the sentence. Before hydration the form is not on the page, so nothing can post it.

## Privacy

What changes is **who can read a value already held**: from nobody in the app to every adult in the
group. No new data, no new recipient, no new copy.

- **Notice** (erasure's hunks): "No screen shows the name yet" and "It can't be changed in the app: ask
  and we change it" become: everyone in the group sees it in Group settings, and an admin can change it
  there. "It is not in the export" and "kept until the group is deleted" stay true.
- **Inventory:** the `households` row's readers, the free-text column's note, the "no reader in the app"
  line, and retention ("no screen edits it") all name the screen; a rename still keeps no earlier name.
- **Erasure and export:** unchanged. The name is a column of a row the erasure graph already deletes.
- A person may type a surname. Setup prefills a neutral "Home", and this form prefills whatever is
  stored and asks for no more.

## Test plan

- **`db:verify`, two real households (PR 1):** a rename changes the caller's row and not the other's; a
  stale `seenName` writes nothing and answers the current name; the same name again answers `ok` and
  leaves `updated_at` alone; a soft-deleted group answers `not_found`; a rival rename committed between
  the read and the `UPDATE` answers `stale` (the interleave rig mutation 430 uses). **Mutation patches**
  drop, one each: the household conjunct, the `name = seenName` conjunct, the `deleted_at` conjunct.
- **Action boundary (PR 1), through the household matrix:** no session, no group, over the limit, a bad
  body (empty, 61 code points, a line break, no `seenName`, an extra id, which is ignored). Then by
  hand: a member is refused with `not_owner`, writes nothing, and the Sentry event holds the fixed tag
  and no name; a thrown database error reaches the log with no name in it.
- **Shapes (PR 1):** 60 astral code points pass both fields; a contract test pins the refusal words.
- **Component (PR 2):** each row of § Screen's table; focus after each; a double tap sends once; a member
  sees no button.
- **e2e (PR 2):** one flow in `athletes.spec.ts`: rename, see it, reload, still there, put it back. The
  existing overflow, a11y and geometry sweeps cover `/settings` at 360px, now with a 60-character
  unbroken name. Screenshots at three widths: reading, editing, stale.
- **Run:** `pnpm db:verify`, the filtered Vitest files, `pnpm e2e:local athletes`; CI runs the rest.

## Alternatives rejected

- **PR 1 shows the name, PR 2 renames it.** Ships something sooner, but the notice and inventory would
  change twice, and the first screen would show a wrong name with no way to fix it.
- **A separate `/settings/name` page,** as an athlete's edit has. One field does not earn a route, a
  skeleton and a way back.
- **Any member renames,** as any member renames an athlete. See decision 1.
- **Reusing `useNameForm`.** It is typed to `ProgramResult` and its refusals, and has no `stale`. The
  parts it is made of (`NameField`, `useAttempt`, `focusField`) are shared and used here.
- **Last write wins.** Cheaper by one field, and silently undoes the other admin's rename.

## Risks / rollback

- **The screen ships and the notice does not.** Same PR; erasure's hunks are a merge condition.
- **`DEL-1` asks an admin to type the group's name.** A rename between the page's load and the tap makes
  the typed name wrong. Its check must read the stored name when it is submitted and refuse a mismatch;
  a rename during the 7 days changes nothing about the request, which holds no name. For `DEL-1`'s plan.
- **The join shows the name to an invited adult.** It reads the current name each time, so a rename
  shows there. That plan already treats the name as able to imitate an address.
- **G2 adds roles that change while people are signed in.** `isOwnerOf` compares a value read earlier in
  the request. G2's draft re-checks the role inside the write; this writer joins that list, and its
  exported list of owner actions.
- **Rollback:** revert PR 2 with its notice hunks; PR 1 is unreachable without it. No data to undo.

## Out-of-scope / deferred

- The name anywhere else: the home page, the rail, a page title, the export.
- The `households.name` CHECK (decision 8). An audit row for the rename (G2).
- An operator rename correction: no longer needed for an admin who can sign in.

## Review lenses

From [AGENTS.md → Review by risk](../../AGENTS.md#review-by-risk), row by row, for both PRs together:

| Row                                                         | Matches                          | Lenses                            |
| ----------------------------------------------------------- | -------------------------------- | --------------------------------- |
| Schema, migration, seed or correction                       | No: no migration (decision 8)    | none                              |
| Auth, household scope, `lib/dal/**`, `writers/ownership.ts` | Yes, PR 1                        | security, privacy                 |
| Erasure, export, logging, `docs/privacy/**`                 | Yes, PR 2's notice and inventory | privacy, security                 |
| The write path, a contract shape, `*actions*.ts`            | Yes, PR 1                        | correctness, ~~architecture~~     |
| Subsystem; CI, hooks and guards                             | No                               | none                              |
| Anything a person sees                                      | Yes, PR 2: a new flow            | ux, three times, one per sub-lens |

Four engineering lenses would pass the cap of three, so `architecture-reviewer` is dropped, first in
the rule's order; correctness is also prompted on the shape's consumers. Both build PRs are
**strict** and owe an external read of the diff. This plan owes none: its implementation runs no
migration, correction or operator script.

## Open questions

1. **Who may rename?** Proposed: the admin only (decision 1). For the maintainer, through the desk. A
   different answer changes the writer's scope type, one boolean and the member's view, in PR 1.
2. **contract-shapes** places § Contract's edit to its files, or takes it: the desk, before PR 1.
