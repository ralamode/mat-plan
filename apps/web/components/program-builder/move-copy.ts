import { weekdayName } from '@/lib/date';
import { formatList } from '@/lib/i18n/plural';

import { startingNamesText } from './builder-text';

/**
 * **The program page's words for moving a workout and for an athlete's days** (BETA1-G1 chunk 0
 * PR 9, P36; spec P1, P2). Lane P's module: chunk 4a fills it, including the move's and Change days'
 * refusal lines, each a function of its context (`Record<MoveWorkoutRefusal, (ctx) => { message,
 * reload }>`, plan P40), once PR 8 narrows the refusal subsets.
 */
export const MOVE_COPY = {
  moveDay: 'Move day',
  changeDays: 'Change days',
} as const;

/**
 * **The days an athlete trains a program on** (spec P1; the accepted prototype's `days.*` and
 * `puton.need.days`). Put on asks for them first; the Change days sheet reuses these words.
 */
export const DAYS_COPY = {
  theirDays: 'Their days',
  none: 'No days picked yet.',
  /** Under a day the program has no workout on, in the day grid (the prototype's `strip.rest`). */
  rest: 'rest',
  everyDay: 'Every day',
  /** Put on's intro once it asks for days: the step is said before it is met (UX N1). */
  putOnIntro:
    'This adds a program; their other programs stay. Pick who, then the days they train it.',
  /** Two or more new people ticked: the contract takes one list of days for everyone put on. */
  sameForAll:
    'Everyone you tick gets these days. To give someone other days, put them on one at a time.',
  pickToSee: 'Pick their days to see when they start.',
} as const;

const shortDays = (days: readonly number[]) => formatList(days.map((d) => weekdayName(d, 'short')));

/** The day fieldset's legend: one new person's name, or "Their days". */
export const daysLegend = (name: string | null) => (name ? `${name}’s days` : DAYS_COPY.theirDays);
/** A day as its checkbox is read: "Monday: Strength", or "Monday" when it has no workout. */
export const dayWorkoutsLabel = (day: number, workouts: readonly string[]) =>
  workouts.length ? `${weekdayName(day)}: ${formatList(workouts)}` : weekdayName(day);
/** A day it has none on: inactive, and said why. */
export const dayRestLabel = (day: number) => `${weekdayName(day)}: no workout in this program`;
/** The shortcut names the days it picks (UX S6): a later day added to the week is not one of them. */
export const everyProgramDayLabel = (days: readonly number[]) =>
  days.length === 7 ? DAYS_COPY.everyDay : `Every program day (${shortDays(days)})`;
/** A workout none of the picked days has, with the days it is on: "Conditioning (Fri)". */
export const leftOutText = (
  name: string | null,
  workouts: readonly { name: string; on: readonly number[] }[],
) =>
  `Not in ${name ? `${name}’s` : 'their'} week: ${formatList(
    workouts.map((w) => `${w.name} (${shortDays(w.on)})`),
  )}.`;
/** Start tapped with someone new ticked and no day picked. */
export const needDaysText = (name: string | null) =>
  name ? `Pick ${name}’s days.` : 'Pick their days.';
/** Above the footer once days are picked: who starts, and on which days, in one line (UX S4). */
export const startingOnDaysText = (names: readonly string[], days: readonly number[]) =>
  `${startingNamesText(names)}, on ${shortDays(days)}`;
