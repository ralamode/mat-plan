// @mat-plan/shared/values — imports no zod (enforced by apps/web/test/client-routes-are-zod-free.test.ts).
//
// The values a client component imports, from modules that never load zod at run time: the barrel's
// zod-carrying modules (`./enums`, `./profiles`, `./practice-shapes`, `./catalog-activity-types`)
// make top-level `z.enum` / `z.object` calls, so importing any value from one of them puts zod in the
// client bundle. Each value is defined once, in a zod-free module (this one for the scalars), and
// its domain module re-exports it, so the barrel is unchanged.
//
// **The convention:** import from this subpath where it takes the barrel off a client path (today
// `apps/web/lib/constants.ts`, `lib/life/life-activities.ts`, `components/layout/nav-rail.tsx` and
// `app/settings/athlete-list.tsx`).
// Elsewhere the barrel is fine. A type comes through `import type`; a new value a client needs moves
// into a zod-free module and is re-exported both here and by its domain module. Every module this
// file reaches imports nothing that imports zod; types cross only through `import type`. `./units` and
// `./enums` never import this file: `quantityText` reaches both, and its test counts type imports, which
// here lead to most of the contract.
//
// Not in the root barrel (`./index.ts`): the barrel already publishes every name here.

export { ACTIVITY_TYPE_KEYS } from './catalog-seed';
export type { ActivityTypeKey } from './catalog-seed';
export {
  PROFILE_KIND,
  PROFILE_KIND_LABELS,
  PROFILE_KIND_STANDALONE_LABELS,
  PROFILE_KINDS,
} from './profile-kinds';
export type { ProfileKind } from './profile-kinds';
// Household setup (Beta 1 chunk 0 PR 3): the name field's limit and prefill, and the words the setup screen
// routes a result by; and the words Group settings' rename routes a result by (GROUP-1).
export {
  HOUSEHOLD_DEFAULT_NAME,
  HOUSEHOLD_NAME_MAX,
  RENAME_HOUSEHOLD_REFUSAL,
  RENAME_HOUSEHOLD_REFUSALS,
  SETUP_PUBLIC_REFUSAL,
  SETUP_PUBLIC_REFUSALS,
} from './setup-shapes';
export type { RenameHouseholdRefusal, SetupPublicRefusal } from './setup-shapes';
// What a write answers about the caller (Beta 1 gate 2): not an Admin, or not signed in lately enough.
export { CONFIRM_AGAIN, NOT_OWNER } from './caller-words';
// The adult's 13+ statement (13+ PR 3, `a13m`): the setup and join screens show the current
// version's wording beside the box and send the version.
export {
  AUDIENCE_STATEMENT_VERSIONS,
  AUDIENCE_STATEMENT_WORDING,
  CURRENT_AUDIENCE_STATEMENT_VERSION,
} from './audience-statement';
export type { AudienceStatementVersion } from './audience-statement';
// A move's limits and reasons (Beta 1 chunk 0 PR 5): the day page's look-ahead, which
// `apps/web/lib/constants.ts` re-exports, what the move sheet offers, and each reason's label.
export {
  LOOK_AHEAD_DAYS,
  MAX_MOVED_ONTO_DAY,
  MISSED_MOVE_WINDOW_DAYS,
  MOVE_AHEAD_DAYS,
  MOVE_REASON,
  MOVE_REASON_LABELS,
  MOVE_REASONS,
} from './program/schedule';
export type { MoveReason } from './program/schedule';
// Renaming an item a group made (MOV-1, PR 8.5): the words the rename screen routes an answer by.
export {
  MOVEMENT_RENAME_CONFLICTS,
  MOVEMENT_RENAME_REFUSAL,
  MOVEMENT_RENAME_REFUSALS,
  MOVEMENT_SEEN_NAME_MAX,
} from './movement-rename-words';
// The weights to check before a Put on or a Restore (chunk 9 plan R19, R20): what the lists show, how
// a number is spelled, how old a last weight is, the entry that keeps one, how many one request takes, and
// the grace after they show.
export { keptProgramWeight, keptWeight, WEIGHT_OUTCOME } from './program/kept-weights';
export { MAX_DAY_EXTRAS, MAX_KEPT_PROGRAM_PAIRS, MAX_KEPT_PROGRAM_WEIGHTS } from './program/limits';
export { quantityText } from './program/quantity-text';
export { isoDayDiff } from './iso-day-diff';
export { SURE_GRACE_MS } from './soft-notes';

/**
 * How many athletes one household may hold _(maintainer, 2026-11-09: **25**)_.
 *
 * 🔴 **A create with no in-app delete needs a quota, and the mutation limiter is not one.**
 * `MUTATION_RATE_LIMIT` is 120 attempts / 5 min **per principal** and `checkMutationLimit`
 * **fails open** when Upstash is unconfigured or erroring — so one invited member can mint ~34,500
 * profiles a day, or an unbounded number with Redis down. The rows are not stolen data (the names are
 * the caller's own); what makes them a problem is that **nothing in the app can remove one**
 * (archive is owner-only and hides rather than deletes), and that `householdProfileRows` has no
 * `LIMIT` and runs one `EXISTS` per row on the single Neon project every household shares.
 *
 * ⚠️ **Revisit condition, recorded beside the number because that is where it will be read**
 * _(maintainer, 2026-11-09: "we can revisit if we ever surface a delete")_: 25 is sized for a world
 * where a wrong row is permanent without the operator. Whichever chunk ships an in-app per-profile
 * delete (`A3` / `V1-9b`) changes that arithmetic and re-opens this number.
 *
 * ✅ **It holds under a concurrent burst.** `createProfile` counts and inserts under a per-household
 * `pg_advisory_xact_lock` (`ADVISORY_LOCK.householdAthletes`, `packages/db/src/writers/locks.ts`), as
 * `newItem` does for items, so N adds at once are serialized and the Nth past 25 is refused `full`.
 * Until 2026-11-19 it was a count-then-insert that a burst overshot; the fix needed no `Executor`
 * change after all (plan: docs/plans/td-athlete-cap-lock.md).
 *
 * (History: an earlier draft claimed the burst "is bounded by the limiter". It never was:
 * `checkMutationLimit` fails open. The lock above is what bounds it now.)
 *
 * In `packages/shared` because three consumers must agree: the writer enforces it, the DAL maps the
 * refusal, and the copy says what the limit is. ⚠️ The writer enforces the cap it is PASSED, which
 * defaults to this; the app passes `householdAthleteCap()`, which is this unless the test session
 * bypass is armed (`E2E_HOUSEHOLD_ATHLETES`, `docs/plans/td-e2e-athlete-slots.md`).
 */
export const MAX_HOUSEHOLD_ATHLETES = 25;

/**
 * The plausible range, a typo guard and not a unit cap (`MAX_QUANTITY_BY_UNIT.min` is 1440).
 * The floor catches a number meant as hours ("2" for two hours) _(maintainer, 2026-11-16)_; the
 * ceiling, a slipped digit ("900" for 90). `practice-shapes.test.ts` pins both, and that both are
 * inclusive.
 */
export const PRACTICE_MINUTES_MIN = 10;
export const PRACTICE_MINUTES_MAX = 300;
