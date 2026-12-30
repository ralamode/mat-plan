import { keyBySelf } from '../key-by-self';

/** **Progress's words** (Beta 1 gate 2, F0 group 2). Zod-free: `@mat-plan/shared/progress/words`. */

/** What a page of each list holds. */
export const MOVEMENTS_PAGE_SIZE = 50;
export const MOVEMENT_HISTORY_PAGE_SIZE = 50;

/** A weigh-in chart shows one of these, never two typed dates. The first is the default. */
export const WEIGHT_RANGES = ['3_months', '1_year'] as const;
/** The most days from a range's first to its last. */
export const WEIGHT_RANGE_DAYS_MAX = 366;
export type WeightRange = (typeof WEIGHT_RANGES)[number];

/**
 * Why a set is in no best. A set that fits two is counted once, under the first here.
 *
 * - `help`: the movement is one where help is given. - `band`: a band was used.
 * - `two_weights`: such as a bar and a vest. - `unlabelled`: nobody recorded what the weight counts.
 * - `no_measure`: nothing here is better by being more, such as a run's time.
 */
export const LEFT_OUT_REASONS = [
  'help',
  'band',
  'two_weights',
  'unlabelled',
  'no_measure',
] as const;
export type LeftOutReason = (typeof LEFT_OUT_REASONS)[number];
export const LEFT_OUT_REASON = keyBySelf(LEFT_OUT_REASONS);

/**
 * What kind of weight a `heaviest` was: the exercise's own (`built_in`), or one a person added. The
 * added kinds are gate 1b's `WEIGHT_KINDS`, which arrives with migration (b) and its CHECK, never
 * earlier. ⚠️ When it does, this list becomes `['built_in', ...WEIGHT_KINDS]`; a test holds the two equal.
 */
export const WEIGHT_CARRIED = [
  'built_in',
  'held',
  'pack',
  'vest',
  'ankle',
  'wrist',
  'ankle_wrist',
] as const;
