import { z } from 'zod';

import { ACTIVITY_TYPE_SEED_ROWS } from '../catalog-seed';
import { isoDaySchema } from '../date';
import { lowerCaseUuidSchema, setNumberSchema } from '../program/pieces';
import {
  DAY_STAGES,
  OCCURRENCE_PLACES,
  STAND_IN_KIND,
  STAND_IN_PRACTICE_STATES,
  STREAK_POLICIES,
} from './words';

/**
 * **What one day is judged on** (spec § The verdict): the input of S1's `judgeDay`, and of every row in
 * the vectors. Facts only: nothing here says "done", "a commitment" or "qualifies", which are the
 * rule's to decide, so a vector cannot hand the evaluator its own answer.
 *
 * No name, no load and no reason: none decides an outcome. A capture and the live tables both build it.
 */

/** One prescribed row, as the day asks for it. */
const factRowSchema = z.strictObject({
  /** How many sets it prescribes; 1 where the row says none. Done is each of 1 to this, not a count. */
  sets: setNumberSchema,
  /** The numbers of the sets confirmed, each once. Lighter or fewer reps still confirm a set. */
  setsConfirmed: z.array(setNumberSchema).refine((sets) => new Set(sets).size === sets.length, {
    message: 'a set is confirmed once',
  }),
  optional: z.boolean(),
  /** Its movement was withdrawn for safety on or before this day. */
  withdrawn: z.boolean(),
});

/**
 * What stands in for a workout. One taken off is not here: its work is `activity`. A practice with no
 * minutes yet, with minutes, and with its "completed" tick are three facts: only the tick is done.
 */
const replacementSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal(STAND_IN_KIND.workout), rows: z.array(factRowSchema) }),
  z.strictObject({
    kind: z.literal(STAND_IN_KIND.practice),
    state: z.enum(STAND_IN_PRACTICE_STATES),
  }),
]);

/** One occurrence first due on the day, moved onto it, or passed through it. */
const factOccurrenceSchema = z.strictObject({
  /** Two occurrences of one workout on a day share it. */
  workoutPublicId: lowerCaseUuidSchema,
  /** The workout's counting switch. A workout with no required row is not a commitment either way. */
  counts: z.boolean(),
  /** `moved_away`: it sat on this day and is on another now, the day it was first due or one between. */
  place: z.enum(OCCURRENCE_PLACES),
  /**
   * Two occurrences of one workout with the same number ask for the same rows; different, not. The same
   * number also means the same confirmed sets: a set logged in that workout that day counts for both.
   */
  version: z.number().int().positive(),
  /**
   * The athlete picked this one of two different versions. Also true for the one of a workout's two
   * occurrences that has a live replacement, matching or not.
   */
  picked: z.boolean(),
  rows: z.array(factRowSchema),
  replacement: replacementSchema.nullable(),
});

/**
 * Something recorded on the day, of any type: a weigh-in is here too, and the rule leaves it out.
 * **The only place "was there activity" is read from** (the table's `activity` line): a confirmed set
 * of an occurrence is in its rows, for "was it all done", and its entry is here once as well.
 */
const factActivitySchema = z.strictObject({
  type: z.enum(ACTIVITY_TYPE_SEED_ROWS.map((row) => row.key)),
  /**
   * The counting switch of the workout it was done in or, for a practice, of the one it stood in for.
   * A workout standing in for another is `false` when either switch is off (spec § Words). `null`:
   * outside any workout, a replacement taken off included. What an "off" means for the day is the rule's.
   */
  workoutCounts: z.boolean().nullable(),
});

export const dayFactsSchema = z.strictObject({
  day: isoDaySchema,
  /** False outside every tracking period, and for a date a zone change skipped. */
  tracked: z.boolean(),
  /** Where the day is: open twice over, closed and changeable, or final. */
  stage: z.enum(DAY_STAGES),
  /** The policy in force on that day. */
  policy: z.enum(STREAK_POLICIES),
  /** R1: on a program that has a counting workout some day, and none regularly due on this one. */
  recognizedRest: z.boolean(),
  excused: z.boolean(),
  occurrences: z.array(factOccurrenceSchema),
  activity: z.array(factActivitySchema),
});
export type DayFacts = z.infer<typeof dayFactsSchema>;
