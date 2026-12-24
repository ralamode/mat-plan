import { keyBySelf } from './key-by-self';

/**
 * **The words a rename answers with, and the cap on the name it sends back** (`MOV-1`). Zod-free, and
 * re-exported by `@mat-plan/shared/values`, because the rename screen is a client component. The
 * schemas built on them are in `./movement-rename`.
 */

/**
 * The cap on `seenName`. **Not the name rule:** an older row may hold a name today's rule refuses,
 * and renaming it is how it gets fixed. This only bounds the payload.
 */
export const MOVEMENT_SEEN_NAME_MAX = 1000;

/**
 * Why a rename did not happen, with nothing more to say. `not_found` is one answer for an unknown
 * item, another group's and a library movement (ADR 0006); `stale` says the name changed since the
 * form showed it; `invalid` and `retry` are as for every other write.
 */
export const MOVEMENT_RENAME_REFUSALS = ['not_found', 'invalid', 'stale', 'retry'] as const;
/**
 * The new name already names another item: one of the group's own (`name_taken`), or a library
 * movement (`catalog_name`). Each comes with that item's name.
 */
export const MOVEMENT_RENAME_CONFLICTS = ['name_taken', 'catalog_name'] as const;
export const MOVEMENT_RENAME_REFUSAL = keyBySelf([
  ...MOVEMENT_RENAME_REFUSALS,
  ...MOVEMENT_RENAME_CONFLICTS,
] as const);
