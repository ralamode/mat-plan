# The contract gains household setup's shapes, the starter's slug and the soft notes' constants

Beta 1 gate 1, chunk 0, PR 3 ([plan](../plans/beta1-g1-chunk-0-contract.md) → PR 3 and its
§ Amendment (2026-12-03); spec K8, K11, K12, K13). Contract only: nothing is stored, no action is
wired and no screen changes.

- **Household setup.** `setupHousehold` takes exactly a `clientId` and a household name (at most 60
  characters, one line, something to read); never an email, never a household id. Its answer
  follows K13's table: `existed: false` for the first setup and for a retry of it, `existed: true`
  for a member calling again, and an optional `joined`, reserved for a later invite to join a
  household, that no writer sets yet. Both schemas are on `@mat-plan/shared/program/writes`.
- **Setup's refusals.** The writer's three admission words stay on the server (and in Sentry); a
  client sees one outcome for all three, "not linked yet" (`not_linked`). The transport's
  `not_found` and `retry` are valid setup answers too.
- **`HOUSEHOLD_NAME_MAX`** is on `@mat-plan/shared/values`, so the setup screen's field can read its
  limit without loading zod.
- **`STARTER_SLUGS`** (`daily_five`), which migration (e)'s check constraint will read.
- **The soft notes' constants:** `BODYWEIGHT_SOFT_CHANGE` (8%), `SURE_GRACE_MS` (1000 ms) and
  `LATE_GRACE_MS` (700 ms), each judged only after the existing 300 ms double-tap window.
- The control-character, visible-name and id-case proofs hold the new input; the id-case check on
  the writes subpath now covers the schemas that take an id, with a control.
- Docs: the program-contract guide owns the three new shared files; the spec lists
  `day-navigation.spec.ts` under lane L; the Beta 1 chart marks PR 2 done.
