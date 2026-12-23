# GROUP-1 — the group's name is shown in Group settings, and an admin can change it

> Backlog: [plan.md](../plan.md) → `GROUP-1`. Decided in the
> [G1 spec](../specs/beta-1-g1-first-invited-family.md) § Delta 9 item 3 _(maintainer, 2026-12-16)_.
> Status: reviewed, round 1 reconciled and re-checked (log at the end). One plan for two PRs. No code ships with it. The code says _household_; every screen says _group_.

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

1. Anyone signed in to a group sees its name in Group settings, at 360px, for any name the rule allows.
2. An admin changes it there and the page shows the new name without a reload.
3. A login that is not the group's admin sees the name, no Rename control and who can change it; a
   crafted request from one writes nothing.
4. No request can name a group: the write reaches only the caller's own, even when another group has
   the same name.
5. If the name changed since the form was opened, nothing is written until the admin has seen the
   current name and tapped "Save anyway". Pressing Enter never overwrites it.
6. The name still appears on no other screen, in no page title, header, filename, export, log or
   Sentry event. (The join's invite and `DEL-1`'s confirmation show it under their own plans, as plain text and never a link: § Privacy.)
7. The published notice and the inventory are true on the day the screen ships.
8. No message says a name was not saved when it may have been.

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
4. **No `clientId`,** an accepted exception to AGENTS.md's rule 6. The same rename sent again finds the
   name stored and answers `ok`. One case writes twice: a rename whose answer was lost, undone by
   another admin, then sent again by hand. That is a person asking again, so it is right to apply it.
   The client never retries by itself.
5. **No duplicate check.** Names are not unique across groups, and a "taken" answer would tell one
   group another exists.
6. **No history.** The old name is overwritten, as the retention table already says of a correction.
7. **One rule for the name:** setup's `householdNameSchema` and `HOUSEHOLD_NAME_MAX` (60 code points,
   one line, trimmed). Neither is redefined.
8. **No migration.** The database CHECK on `households.name`'s length stays owed where it is recorded
   (`packages/shared/src/program/owed.test.ts`, the migration queue). Both actions that write it parse
   with the same schema, so this work neither needs it nor makes it more urgent.
9. **The name never travels on `HouseholdScope`**
   ([auth-1-clerk-google.md](./auth-1-clerk-google.md) → deferred items). It has its own read.

## Contract

```ts
// packages/shared/src/setup-shapes.ts: zod-free, re-exported from ./values
export const RENAME_HOUSEHOLD_REFUSALS = [
  'invalid',
  'not_found',
  'not_owner',
  'stale',
  'retry',
] as const;

// packages/shared/src/program/writes.ts, beside householdNameSchema
export const renameHouseholdSchema = z.object({
  name: householdNameSchema,
  seenName: householdNameSchema, // compared, never stored; every stored name already passes this rule
});
export const renameHouseholdResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.discriminatedUnion('reason', [
    z.object({ ok: z.literal(false), reason: z.literal('stale'), current: householdNameSchema }),
    z.object({ ok: z.literal(false), reason: z.enum([/* the other four */]) }),
  ]),
]);
```

- The union is nested: two `ok: false` arms side by side throw at the first parse. The result test
  parses every arm. `TRANSPORT_REFUSALS satisfies Record<string, RenameHouseholdRefusal>`, as
  `practice-shapes.ts` does.
- `not_found`: no session, no group, or a group erased meanwhile. `retry`: over the rate limit, or a
  name that changed away and back around the write. **Every typed refusal means nothing was written.**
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

The `UPDATE` changes no key column, so it does not block the foreign-key checks of anyone logging. An
erasure locks the same row, so a rename waits for it, then matches no row and answers `not_found`. That
wait has no `lock_timeout`, as an athlete's rename has none: an erasure is one short operator
transaction, and the platform ends a request that outlives it.

## File-by-file changes

### PR 1 — `feat(settings)`: a write that renames the caller's own group, not used by any page yet

| Path                                                                                                                                                                    | Change   | What & why                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/src/setup-shapes.ts`, `values.ts`, `program/writes.ts` (+ tests)                                                                                       | EDIT     | § Contract. **contract-shapes' files**: the desk places the edit                                                                                                                                                                                                                                                                                           |
| `packages/shared/src/test-support/contract-schemas.ts`, `program/{id-case,visible-names,control-chars}.test.ts`; `apps/web/app/design/program/contract-exports.test.ts` | EDIT     | The registries that list every contract schema and text input. `seenName` goes in the control-character table like any typed text                                                                                                                                                                                                                          |
| `packages/db/src/queries/household-name.ts`                                                                                                                             | NEW      | `householdName(exec, scope)`: the caller's live row's name, or `null`, through `householdRowIs(scope)`                                                                                                                                                                                                                                                     |
| `packages/db/src/writers/household.ts`                                                                                                                                  | NEW      | `renameHousehold(exec, owner: OwnerScope, input)`: read, classify, one guarded `UPDATE` (`householdRowIs`, `isOwnerOf`, `deleted_at IS NULL`, `name = seenName`), `updated_at = now()`. 0 rows → read and classify again, as `renameProfile`, except that a stored name still equal to `seenName` answers `retry`: `stale` naming the same name would loop |
| `packages/db/src/writers/ownership.ts`, `src/index.ts`                                                                                                                  | EDIT     | `householdRowIs`' docblock says no writer writes through it; now one does. Exports                                                                                                                                                                                                                                                                         |
| `packages/db/scripts/verify.ts`, `verify/household.ts` (NEW), `verify/harness.ts`, mutation patches                                                                     | EDIT/NEW | § Test plan. The forged-member case lives in `verify.ts`, the one file `scope.test.ts` lets forge an owner; `rivalBeforeUpdate` moves from `verify.ts` to the harness. Patch numbers are the desk's to allot                                                                                                                                               |
| `packages/db/scripts/concurrency/household.ts` + its registration                                                                                                       | NEW      | The erasure race                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/lib/dal/household-settings.ts` (+ test)                                                                                                                       | NEW      | `getHouseholdName()` and `renameCallersHousehold(input)`: scope, `ownerScope`, `reportAuthorityRefusal`, `quietDbErrors` (the name must not reach a log through a query's params). Tested with the DAL real and `@mat-plan/db` mocked, as `profiles-authority.test.ts`                                                                                     |
| `apps/web/lib/dal/household.ts` (+ test)                                                                                                                                | EDIT     | `canRenameHousehold` on `householdState()`, its own boolean by that function's rule (its `toEqual` pins change); `AUTHORITY_ACTION.renameHousehold`. The event keeps its fixed message, "athlete authority refused", though a group is not an athlete: the live alert filters on those words. The new tag value tells the two apart                        |
| `apps/web/app/settings/actions.ts`, `actions.registry.ts`, `actions.test.ts`                                                                                            | NEW      | `renameHouseholdAction`, FAM-1 style: Sentry wrapper with no options → `enterMutation(TRANSPORT_REFUSALS)` → zod → DAL → `revalidatePath(SETTINGS_PATH)` on `ok` **and** `stale`                                                                                                                                                                           |
| `apps/web/app/pages-need-a-session.test.ts`; `apps/web/test/{action-pins.ts,server-actions.json,program-imports.test.ts}`                                               | EDIT     | The pins a new action owes. In `program-imports.test.ts`: `household-settings.ts` is the one importer of the read and the writer, and `getHouseholdName` has no importer yet; PR 2 makes that list exactly `app/settings/page.tsx`                                                                                                                         |
| `apps/web/test/case-table/`                                                                                                                                             | EDIT     | Cases for `ok` and `stale`, with a `Transport` member for the rename: no exemption reason fits a new contract action. `not_owner` stays with the DAL test: the case table has no member login                                                                                                                                                              |
| `docs/features/{write-path,program-contract}.md`, `docs/runbooks.md`, a changelog fragment                                                                              | EDIT/NEW | The owned globs' guides; the runbook's list of `authority_action` values                                                                                                                                                                                                                                                                                   |

⚠️ `action-pins.ts` and `server-actions.json` are [verifier paths](../../.github/verifier-paths), so
PR 1 waits for the maintainer's approval.

### PR 2 — `feat(settings)`: Group settings shows the group's name, and an admin can change it

| Path                                                                                            | Change   | What & why                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/settings/group-name.tsx` (+ test)                                                 | NEW      | § Screen                                                                                                                                                                                                                                                                                          |
| `apps/web/app/settings/athlete-list.tsx`                                                        | EDIT     | Renders the section after its error and Undo lines and before Athletes, and passes it the page's one live region as `onStatus`, as `ProgramHeader` takes it. Those lines keep their place. If the join has lifted the region to the page by then, use that                                        |
| `apps/web/app/settings/{page,loading}.tsx`                                                      | EDIT     | The name, read together with the athletes; the skeleton gains an admin's section (28 + 12 + 44 = 84px): every Beta 1 joiner is an admin                                                                                                                                                           |
| `apps/web/components/ui/name-field.tsx` (+ test)                                                | EDIT     | `describedBy`, and `go` for `enterKeyHint`                                                                                                                                                                                                                                                        |
| `apps/web/lib/constants.ts`                                                                     | EDIT     | § Screen's copy in `SETTINGS_COPY`                                                                                                                                                                                                                                                                |
| `apps/web/components/onboarding/onboarding-copy.ts` (+ test)                                    | EDIT     | Setup's hint becomes the shared one: its docblock's reason, that no screen shows the name, ends here. **onboarding-screens' file**: asked of the desk                                                                                                                                             |
| `apps/web/app/design/`                                                                          | EDIT     | A preview state of the section with a 60-character unbroken name: reading, editing, stale                                                                                                                                                                                                         |
| `apps/web/e2e/{athletes,a11y,ui5-geometry}.spec.ts`, `apps/web/scripts/screenshot-ephemeral.ts` | EDIT     | § Test plan; the capture states                                                                                                                                                                                                                                                                   |
| `docs/runbooks.md`                                                                              | EDIT     | Step 3's rename-correction sentence goes; the "in the app" table gains the row. An admin who cannot sign in still writes to the operator, and so does one whose stored name breaks the rule: no writer in the repo stores such a name, but no CHECK forbids it, and the form could not replace it |
| `docs/privacy/{notice,data-inventory}.md`, `apps/web/lib/privacy/notice-content.ts`             | EDIT     | **erasure's files**, § Privacy. They ship **in this PR**, not after it                                                                                                                                                                                                                            |
| `docs/plan.md`, `docs/milestones/beta-1.md`, `docs/roadmap.md`, a fragment                      | EDIT/NEW | `GROUP-1` and `MANUAL-1` E1 done; the bar                                                                                                                                                                                                                                                         |

Both PRs aim to stay under 400 changed lines without tests and docs. PR 1 is not useful alone, on
purpose: showing the name is what makes the notice's sentence false, so the screen, the control and the
notice change once, together.

## Screen

`/settings`, a section above Athletes: it says which group the rest of the page is about. At 360px the
content is 328px wide.

**Reading.** `<h2>` "Group name". Below it one row, as a program's name has: the name (`dir="auto"`,
`NAME_WRAP_CLASS`) and, for an admin, "Rename" at the right (`shrink-0`, 44px, accessible name "Rename
the group"). For anyone else, the name, then "Only a group admin can change this name."

**Editing.** Rename swaps the row for a form named "Rename the group", focused inside the tap so a phone
raises its keyboard:

- the shared `NameField`: label "New name", the counter, `maxLength` 60, prefilled, `autoCapitalize`
  words, the keyboard's Go. Its hint, the same under setup's field: "Everyone signed in to your group
  sees this name. A label such as Home is enough.";
- "Save" and "Cancel", 44px each, in a row that wraps (at 200% text they do not fit one line).

Text is cleaned as the program builder's names are (runs of spaces, tabs and line breaks become one
space). `seenName` is taken when the form opens. **It is never read from the page again**, which
re-renders when an athlete is archived; only a `stale` answer moves it.

| Moment                                                        | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Save, and the text is still the latest known name             | The form closes with no call                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Save, empty                                                   | "Give the group a name." under the field, focus on it, no call                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Saving                                                        | "Saving…"; Save and Cancel are dimmed (`aria-disabled`, `PENDING_CLASS`) and they and Escape do nothing: the write cannot be recalled                                                                                                                                                                                                                                                                                                                                                                          |
| Saved                                                         | The form closes, focus returns to Rename, then the live region says "Group renamed to Mat Rats."                                                                                                                                                                                                                                                                                                                                                                                                               |
| `stale`                                                       | A `Callout`, focused, which also describes the field: "Not saved. This name was changed to “Mat Rats”. Save anyway to replace it, or cancel to keep it." Plain Save is gone. **Enter in the field makes no call and returns focus to the callout.** Only the "Save anyway" button inside it sends (`type="button"`, or it would become the form's default for Enter; dimmed while saving), with "Mat Rats" as `seenName`. The callout stays while the person types and through a `retry`                       |
| `invalid`                                                     | "That name can't be used. Try a different one." under the field                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `retry`: nothing was written                                  | An alert: "Couldn't save the name. Try again in a minute." The typed name stays                                                                                                                                                                                                                                                                                                                                                                                                                                |
| A lost connection or a server error: it may have been written | An alert: "We can't tell if the name was saved. Try again, or cancel to see the current name." The typed name stays. **Only `ok`, `stale` or a full load ends this state**: until then Save always sends, Cancel is a full load of `/settings`, and a `retry` or `invalid` keeps these words instead of its own (`retry` adds "in a minute"). After a lost "Save anyway", these words replace "Not saved…" in the callout and the button stays. If the write had landed, the same name sent again answers `ok` |
| `not_found`, `not_owner`                                      | A full load of `/settings`, which shows what is true: signed out, no group, or the line saying who can change the name                                                                                                                                                                                                                                                                                                                                                                                         |
| Cancel, Escape, or any close                                  | Focus returns to Rename                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

The visible quoted name sits in a `<bdi>` inside a span with `NAME_WRAP_CLASS`: the callout's text is about
268px wide and an unbroken 60 characters about 450px. The alert is cleared at each Save, so a repeat is
read again. Before hydration the form is not on the page, so nothing can post it.

## Privacy

What changes is **who can read a value already held**: from nobody in the app to anyone signed in to
the group, athletes using a signed-in phone included. PR 1 also gives Sentry one more fixed tag value,
for a refused rename. No name, id or new recipient goes with it.

- The sentences below are on `main` since #1161 (`notice.md:47-50`, `data-inventory.md:1152, 1582`).
  Find them again by `grep` at build time.
- **Notice** (erasure's hunks): "No screen shows the name yet" and "It can't be changed in the app: ask
  and we change it" become: anyone signed in to your group sees it in Group settings, and an admin can
  change it there. "A family name is not needed", "not in the export" and "kept until the group is
  deleted" stay. The list of what an admin can do gains renaming, "Who can see it" gains the name, and
  "Last updated", the re-review line and a "What changed" entry are added; older dated lines stay as
  written. The app's copy is regenerated by `apps/web/scripts/generate-privacy-notice.ts`.
- **Inventory:** the `households` row's readers, the free-text column's note, the "no reader in the app"
  line, retention ("no screen edits it"), the dated re-read entry, re-review trigger 3, and § 7's list
  of the acts Sentry is told about (`rename_household`). **§ 7's line rides PR 1**, because a crafted request can already send the tag; the rest ride PR 2.
- **Erasure and export:** unchanged. The name is a column of a row the erasure graph already deletes.
- **A surname.** The hint says who reads the name and that a label is enough. Examples, fixtures and
  published screenshots use a name that is not a surname.
- **Shown to outsiders later.** The name can hold a right-to-left override or text shaped like an
  address: the one rule refuses only control characters. So **whichever of PR 2 and the join
  (`JOIN-1`, #1172) ships second checks** that each place showing it renders plain text in `<bdi>`,
  never a link, and that the join extends the hint on **both** forms to say invited people see it.

## Test plan

- **`db:verify`, two real households with the same name, "Home" (PR 1).** With different names, `name =
seenName` alone would protect the other row and hide a lost household scope; in production most groups
  are "Home". The other household is created first.
  - A rename changes the caller's row; the other's `name` and `updated_at` do not move, and that proves the `UPDATE`. The read is proved after it, when the names differ: `householdName` and a `stale` answer's `current` are the caller's new name, never "Home". The other household has the lower id, and the mutation run must show the unscoped read going red.
  - A stale `seenName` writes nothing; the same name again answers `ok` and leaves `updated_at` alone.
  - A rival rename between the read and the `UPDATE` answers `stale`; a soft delete there answers
    `not_found`; a name that changed away and back answers `retry`.
  - A forged member scope writes nothing (in `verify.ts`).
- **Mutation patches, one conjunct each:** the household in the read; the household in the `UPDATE`;
  `isOwnerOf`; `deleted_at` in the `UPDATE`; `name = seenName`; the replay arm that answers `ok`.
- **`db:concurrency` (PR 1):** a rename waiting on an erasure answers `not_found`.
- **Action boundary (PR 1), through the household matrix:** no session, no group, over the limit, a bad
  body (empty, 61 code points, a line break, no `seenName`; an extra id is ignored).
- **DAL (PR 1), written assertions:** a member gets `not_owner` and the writer is never called; the Sentry
  event holds the fixed tag and no name; a database error reaches the log with no name in it.
- **Shapes (PR 1):** 60 astral code points pass and 61 fail, on both fields; every result arm parses; a
  contract test pins the refusal words.
- **Imports:** the scan above (PR 1), widened to the settings page (PR 2).
- **Component (PR 2):** each row of § Screen's table, focus after each; a double tap sends once; the page
  re-rendering mid-edit does not move `seenName`; after a lost answer to Home → Mat Rats, Cancel loads the page, and typing "Home" again sends; a lost answer then a `retry` never says "Couldn't save"; a lost "Save anyway" drops "Not saved".
- **e2e (PR 2):** one flow in `athletes.spec.ts`: read the current name, rename to a short one, reload, still
  there; then a second page makes it stale and Enter twice does not overwrite. `afterEach` puts the
  first name back, because parallel workers share the group. It is the only test that writes the name.
- **Layout (PR 2):** the preview states, at 360px and at 195px (200% text on a 390px phone): axe, 44px
  targets, no overflow. `ui5-geometry.spec.ts` gets its own first-control selector for Settings, still
  Archive, so its baseline is not re-recorded. The skeleton test also measures the Athletes heading.
- **Screenshots** at three widths: reading, editing, stale.
- **Run:** `pnpm db:verify`, the filtered Vitest files, `pnpm e2e:local athletes`; CI runs the rest.

## Alternatives rejected

- **PR 1 shows the name, PR 2 renames it.** Ships something sooner, but the notice and inventory would
  change twice, and the first screen would show a wrong name with no way to fix it.
- **A separate `/settings/name` page,** as an athlete's edit has. One field does not earn a route, a
  skeleton and a way back.
- **Any member renames,** as any member renames an athlete. See decision 1.
- **Reusing `useNameForm`.** It is typed to `ProgramResult` and its refusals, and has no `stale`. The
  parts it is made of (`NameField`, `useAttempt`, `focusField`) are shared and used here.
- **The section after Archived, or before Help.** Fewer pixels above Athletes, but a page about "your
  group" would name it last. One row keeps the cost to about 116px with its gap.
- **Cancel during a save closes the form,** as the program builder does. It would show the old name for a write that may still land. The wait ends with the request. If long waits turn up in use, Cancel becomes a full load of the page after about 10 seconds.
- **Last write wins.** Cheaper by one field, and silently undoes the other admin's rename.

## Risks / rollback

- **The screen ships and the notice does not.** Same PR; erasure's hunks are a merge condition.
- **`DEL-1` asks an admin to type the group's name.** A rename between the page's load and the tap makes
  the typed name wrong. Its check must read the stored name when it is submitted and refuse a mismatch;
  a rename during the 7 days changes nothing about the request, which holds no name. For `DEL-1`'s plan.
- **The join shows the name to an invited adult.** It reads the current name each time, so a rename
  shows there. That plan (#1172) treats the name as able to
  imitate an address; § Privacy holds the check either way.
- **An owner removed mid-request can still rename.** Removal is an operator correction in Beta 1, so the
  window is one request. `isOwnerOf` compares a value read earlier in
  the request. G2's draft re-checks the role inside the write; this writer joins that list, and its
  exported list of owner actions.
- **Rollback:** revert PR 2 with its notice hunks; no page calls PR 1 without it. No data to undo.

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

## `ID-1`'s six keep-open items

| #   | Item                                                        | This plan                                                                                                        |
| --- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile                   | Met: no profile is read or written                                                                               |
| 2   | Every access decision goes through `getHouseholdScope()`    | Met                                                                                                              |
| 3   | Nothing outside the resolver relies on one group per person | Met: the resolver picks the group. If a login can hold two, an optional public group id in the input is additive |
| 4   | Nothing pins an athlete to a household                      | Met                                                                                                              |
| 5   | No age-based permission                                     | Met                                                                                                              |
| 6   | Roles stay a shared const plus a CHECK                      | Met: `canRenameHousehold` and `not_owner` name what may be done; no role is added                                |

## Review-response log (adversarial panel)

> Panel cost: security 134k · 5m49s, privacy 105k · 3m44s, correctness 221k · 9m29s, UX interaction
> 106k · 1m17s, UX accessibility 136k · 1m36s, UX trust 99k · 1m34s
> Models: high-stakes contract, write path, household scope, privacy · security, privacy,
> correctness: fable · UX ×3: opus · external: not owed (no migration, correction or operator script)

Round 1 (2026-12-23), six lenses. Counts as raised: BLOCKING 6, SHOULD 29.

| #   | Lens                              | Finding                                                                                                                                          | Verdict                                                                                                                                                        |
| --- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | UX ×3 (BLOCKING ×3)               | In the stale state, Enter saves over the other admin's name; `seenName` could follow the page                                                    | **accepted**: § Screen, acceptance 5, e2e                                                                                                                      |
| 2   | UX trust (BLOCKING)               | "Couldn't save" is false after a lost answer, and Cancel then shows the old name                                                                 | **accepted**: acceptance 8, its own row and words, Cancel reloads                                                                                              |
| 3   | Security (BLOCKING), correctness  | The scope proof stays green without the scope when the two names differ; the read had no patch; the `deleted_at` patch could not fail            | **accepted**: same-name households, six patches                                                                                                                |
| 4   | Correctness (BLOCKING), security  | No proof that a member's request writes nothing, and the planned file may not hold one                                                           | **accepted**: forged case in `verify.ts`, a DAL test, a patch; 0 rows with the seen name answers `retry`                                                       |
| 5   | Correctness                       | The result type as described throws at the first parse                                                                                           | **accepted**: nested union written out                                                                                                                         |
| 6   | Correctness                       | Files missing from PR 1; two are verifier paths; no exemption reason fits the case table                                                         | **accepted**: table completed, cases written                                                                                                                   |
| 7   | Correctness                       | The wait behind an erasure is unbounded and unproven                                                                                             | **part accepted**: a concurrency case. The bound is **rejected**: same as an athlete's rename, and a timeout would add an error for a wait that ends by itself |
| 8   | Correctness, UX accessibility     | The e2e shares one group across workers, and nothing supplies a 60-character name                                                                | **accepted**: preview states; one writer, restored in `afterEach`                                                                                              |
| 9   | Security                          | `ID-1`'s answers were missing                                                                                                                    | **accepted**: the table above                                                                                                                                  |
| 10  | Security                          | The risk of the name imitating an address rests on an unmerged plan                                                                              | **accepted**: a check on whichever ships second. Refusing such characters is **rejected here**: the rule is shared by every name                               |
| 11  | Privacy                           | The notice and inventory hunks were incomplete, Sentry's list included                                                                           | **accepted**: § Privacy                                                                                                                                        |
| 12  | Privacy, UX trust, UX interaction | The form does not say who sees the name; the examples suggest a surname; "every adult" understates the readers                                   | **accepted**: one hint on both forms, new examples and wording                                                                                                 |
| 13  | Privacy                           | Nothing tests that the name stays off other screens                                                                                              | **accepted**: importer pins                                                                                                                                    |
| 14  | UX interaction, UX accessibility  | The section would push Undo down, and lifting the live region is needless                                                                        | **accepted**: rendered by the island after Undo; no lift                                                                                                       |
| 15  | UX interaction                    | The placement was not argued, and the section too tall                                                                                           | **accepted**: one row; the alternative recorded                                                                                                                |
| 16  | UX interaction                    | Cancel does nothing while saving                                                                                                                 | **rejected**: § Alternatives. It is now visibly dimmed                                                                                                         |
| 17  | UX interaction, UX trust          | Someone who is not an admin is not told who can rename                                                                                           | **accepted**: a line on the page                                                                                                                               |
| 18  | UX accessibility                  | An alert that is also focused is read twice; the long name and the buttons overflow; focus after Cancel; the geometry pin; the skeleton's height | **accepted**: § Screen, § Test plan                                                                                                                            |

Re-check (2026-12-23): each lens read the fixes to its own findings. All six BLOCKINGs closed. Three new
SHOULDs came from the fixes, all **accepted**: "Couldn't save" could return after a lost answer (UX
trust); the read's proof could not fail while both names matched (security); the case table has no member
login (correctness).

NITs taken: the shared field's label and Go key, one bound for both names, the no-`clientId`
exception. Not taken: telling an admin that the changed name in a `stale` answer may be their own lost save, which "Save anyway" recovers; naming the old name in the saved message, which only a screen reader would hear;
and rewording the refusal event's message, which would silence the alert that filters on it.
