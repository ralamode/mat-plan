import { z } from 'zod';

import { keyBySelf } from './key-by-self';
import { PROFILE_KINDS } from './profile-kinds';

/**
 * Small domain enums stored as text + CHECK (per AGENTS.md: `status`-style enums
 * are text+CHECK, not reference tables). Defined once here so the zod validators
 * and TS types stay in sync; the DB CHECK constraints mirror these literal lists
 * (a coverage test asserting the match lands with the catalogs at V1-2).
 */

/** Defined in the zod-free `./key-by-self`; re-exported here, where its importers find it. */
export { keyBySelf };

/**
 * Profile kind: the list, its keyed lookup and its labels live in the zod-free `./profile-kinds`
 * (so a client imports them through `@mat-plan/shared/values`); the zod enum lives here.
 */
export { PROFILE_KIND, PROFILE_KIND_LABELS, PROFILE_KINDS } from './profile-kinds';
export type { ProfileKind } from './profile-kinds';
export const profileKindSchema = z.enum(PROFILE_KINDS);

/**
 * Household role — who a Clerk account is to a household (AUTH-1 1b).
 *
 * **Two values, not four.** Beta 1's `COACH-1` is a *cross-household grant*, which is a different
 * shape from a role string on a membership row — reserving `'coach'` here in advance would be a
 * literal nothing can produce and nothing can consume.
 *
 * ⚠️ **`householdRoleSchema` has no input to validate in Beta 0** and that is deliberate, not an
 * oversight: nothing accepts a user-supplied role — the only writer is a maintainer-run correction
 * that passes `HOUSEHOLD_ROLE.owner`. It exists so the zod/TS/DB triple stays whole, and gets its
 * first caller at `COACH-1`. Said here so a reviewer does not hunt for the call site.
 *
 * The DB mirrors this list as `household_members_role_check`, whose literals are **inlined** (a CHECK
 * cannot import a const) and bound back to this array by `assertCheckCoversConst` in `db:verify` —
 * the `sessions_day_role_check` pattern, not `profiles_kind_check`, which is the one enum CHECK in
 * the file with no such assertion.
 */
export const HOUSEHOLD_ROLES = ['owner', 'member'] as const;
export type HouseholdRole = (typeof HOUSEHOLD_ROLES)[number];
export const householdRoleSchema = z.enum(HOUSEHOLD_ROLES);
export const HOUSEHOLD_ROLE = keyBySelf(HOUSEHOLD_ROLES);

/**
 * A muscle's role on a library movement (`CAT-3` A1, `movement_muscles.role`): one optional primary
 * and any number of secondaries (spec rule 9). The catalog entry says the same thing as two fields
 * (`primaryMuscle`, `secondaryMuscles` in `./catalog/entry`), so today only the database's storage
 * names a role. It lives here for the reason `HOUSEHOLD_ROLES` does: the zod/TS/DB triple stays
 * whole, and A2's seed maps the two fields onto it.
 *
 * The DB mirrors it as `movement_muscles_role_check`, whose literals are inlined and bound back to
 * this array by `assertCheckCoversConst` in `db:verify`. The partial unique index that allows one
 * primary per movement (`uq_movement_muscles_one_primary`) repeats `'primary'`, which the proof that
 * inserts `MUSCLE_ROLE.primary` twice pins.
 */
export const MUSCLE_ROLES = ['primary', 'secondary'] as const;
export type MuscleRole = (typeof MUSCLE_ROLES)[number];
export const muscleRoleSchema = z.enum(MUSCLE_ROLES);
export const MUSCLE_ROLE = keyBySelf(MUSCLE_ROLES);

/**
 * The name every household-creating writer gives a household (`PRIV-3` RC, D8).
 *
 * `households.name` is `NOT NULL` and nothing in the app reads it, so a fixed, neutral value is the
 * whole answer: no name is asked for, so no personal data is typed in. Here beside `HOUSEHOLD_ROLE`
 * rather than in `seed-ids.ts` because it names REAL households, not seed rows.
 * The seed's fixture household (`seedFixtures`) writes it too, since `OPS-2` PR 1.
 */
export const HOUSEHOLD_DEFAULT_NAME = 'Home';

/** v0 entry discriminator — the thin-slice stand-in for the activity_type catalog (V1-1). */
export const ENTRY_KINDS = ['bodyweight', 'strength'] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];
export const entryKindSchema = z.enum(ENTRY_KINDS);
export const ENTRY_KIND = keyBySelf(ENTRY_KINDS);

/** Log status — the full vocabulary the DB CHECKs allow on entries, entry_sets and sessions. */
export const ENTRY_STATUSES = ['done', 'skipped', 'sub_failure'] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];
export const entryStatusSchema = z.enum(ENTRY_STATUSES);
export const ENTRY_STATUS = keyBySelf(ENTRY_STATUSES);

/**
 * The statuses a SET (`entry_sets` row) may carry (GAP-1 P1-1b). The criterion: **a status belongs
 * on the entry only if it can be true when there are zero sets** — `skipped` can, nothing was
 * attempted.
 *
 * `sub_failure` means "went to failure short of the prescribed reps". It is an observation about ONE
 * attempt, which is why it lives here and not on the entry: it cannot be true with zero sets (no
 * attempt means no failed attempt — that is `skipped`).
 *
 * `skipped` is deliberately EXCLUDED. A skipped SET row is never written, and pinning that now is
 * free: the CSV export derives `sets` from `COUNT(entry_sets)`, so a skipped set row would silently
 * over-count and force a `WHERE status <> 'skipped'` nobody would remember to add. A movement that
 * did not happen carries zero set rows (P1-1a), not a placeholder.
 *
 * `satisfies readonly EntryStatus[]` makes the subset relationship a COMPILE-TIME proof against
 * `ENTRY_STATUSES` — a typo or a removed member fails the build here.
 */
export const SET_STATUSES = [
  ENTRY_STATUS.done,
  ENTRY_STATUS.sub_failure,
] as const satisfies readonly EntryStatus[];
export type SetStatus = (typeof SET_STATUSES)[number];
export const setStatusSchema = z.enum(SET_STATUSES);
export const SET_STATUS = keyBySelf(SET_STATUSES);

/**
 * Human-facing spelling of each status (GAP-1 P1-1c). Lives HERE, not app-local, for one reason that
 * matters more than tidiness: **`sub-failure` is the CSV export byte.** The contract writes the literal
 * `sub-failure` into the `reps` column (V1-13 D7, pinned by P1-1b), so the badge and the exporter must
 * emit the SAME string — an app-local map guarantees the exporter re-types it and they drift.
 *
 * Sibling maps (`DAY_ROLE_LABELS`, `SESSION_TYPE_LABELS`) already live in `shared` for the same reason.
 * `done` is included for totality even though no surface renders it — a `done` status is the absence of
 * a badge, never the word "done".
 */
export const ENTRY_STATUS_LABELS: Record<EntryStatus, string> = {
  [ENTRY_STATUS.done]: 'done',
  [ENTRY_STATUS.skipped]: 'skipped',
  [ENTRY_STATUS.sub_failure]: 'sub-failure', // underscore → hyphen: the CSV byte, not a cosmetic choice
};
