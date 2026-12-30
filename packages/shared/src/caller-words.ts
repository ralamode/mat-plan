import { keyBySelf } from './key-by-self';

/**
 * **What a write answers about the person calling, and which writes answer it** (Beta 1 gate 2, spec
 * § Delta 1, item 24). Zod-free. One home for each word. `RENAME_HOUSEHOLD_REFUSALS`
 * spells `not_owner` out, and a test ties it to this one.
 */

/** The caller's own group, but not an Admin of it. Never said about another group (ADR 0006). */
export const NOT_OWNER = 'not_owner';
/** The write needs a sign-in within the last 10 minutes. Nothing was written. */
export const CONFIRM_AGAIN = 'confirm_again';

/**
 * Gate 2's writes that only an owner may make, by action name. Not here: the older ones (renaming the
 * group, archiving an athlete, the full copy), whose answers are not `<action>ResultSchema`. Each can answer `not_owner`, and its
 * result is registered as `<action>ResultSchema` (`streak/shapes.test.ts` holds both). Each group's
 * shapes add theirs.
 */
export const OWNER_ACTIONS = [
  'setTrainingZone',
  'setStreakPolicy',
  'excuseDays',
  'changeExcusal',
  'revokeExcusal',
  'changeRole',
  'removeMember',
  'askForExport',
] as const;
export type OwnerAction = (typeof OWNER_ACTIONS)[number];

/**
 * The writes that need a recent sign-in: the owners', and leaving a group. Each can answer `confirm_again`.
 * Archiving and restoring an athlete need one too, and say it as the page's `confirmAgain`.
 */
export const RECENT_SIGN_IN_ACTIONS = [...OWNER_ACTIONS, 'leaveHousehold'] as const;

export const CALLER_WORD = keyBySelf([NOT_OWNER, CONFIRM_AGAIN] as const);
