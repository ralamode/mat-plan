import {
  addDays,
  localWeekday,
  MAX_MOVED_ONTO_DAY,
  MISSED_MOVE_WINDOW_DAYS,
  MOVE_REASON_LABELS,
  type MoveReason,
  type MoveWorkoutRefusal,
} from '@mat-plan/shared';

import {
  daySaid as moveDaySaid,
  formatDayShort,
  keptDaySaid,
  onDaySaid,
  type SaidDay,
  TODAY_SAID,
  TOMORROW_SAID,
  YESTERDAY_SAID,
  weekdayName,
} from '@/lib/date';
import { formatList } from '@/lib/i18n/plural';

import { startingNamesText } from './starting-text';

/**
 * **The program page's words for moving a workout and for an athlete's days** (BETA1-G1 chunk 0
 * PR 9, P36; spec P1, P2). Lane P's module: chunk 4a fills it, including the move's and Change days'
 * refusal lines, each a function of its context (`MOVE_REFUSAL_COPY`, plan P40).
 *
 * `moveDay` is the day card's word (lane L, spec D12); `moveADay` is the program page's row, which
 * opens the same sheet for any of the athlete's coming days.
 */
export const MOVE_COPY = {
  moveDay: 'Move day',
  moveADay: 'Move a day',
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

/** "Move a day", as the row's button is read: the visible words first (WCAG 2.5.3), then who. */
export const moveADayLabel = (name: string) => `${MOVE_COPY.moveADay} for ${name}`;

/** A day as a radio names it (prototype `dayLabel`): "Today, Sat, Nov 14", "Tomorrow, …", or the date. */
export function moveDayLabel(day: string, today: string): string {
  if (day === today) return `Today, ${formatDayShort(day)}`;
  if (day === addDays(today, 1)) return `Tomorrow, ${formatDayShort(day)}`;
  return formatDayShort(day);
}

/** How a move's lines say a day: `lib/date.ts`'s one rule, shared with the day page's move line. */
export { keptDaySaid, moveDaySaid, onDaySaid };

/** A move that found the workout already there (spelled again in the day page's `day-copy.ts`). */
const NOTHING_CHANGED = 'Nothing changed.';

/** The sheet's fixed words (the accepted prototype's `move.*`, adapted to a two-week window). */
export const MOVE_SHEET_COPY = {
  skip: 'Just skipping it? Leave it unlogged. Nothing after it moves.',
  which: 'Which day',
  to: 'Move to',
  thisWeek: 'This week',
  nextWeek: 'Next week',
  reason: 'Why it’s moving',
  optional: '(optional)',
  noReason: 'No reason',
  move: 'Move',
  moving: 'Moving…',
  needWhich: 'Pick which day to move.',
  missedIntro: `A workout from the last ${MISSED_MOVE_WINDOW_DAYS} days that wasn’t logged can move to today or later.`,
  missedWhich: 'Which workout',
  missedNeedWhich: 'Pick which workout to move.',
  dueAgain: 'due again today',
  lastDay: 'last day it can move',
  needTo: 'Pick a day to move it to.',
  noDayLeft: 'No day this week or next can take it now.',
  failed: 'Couldn’t save the move. Check the connection and try again.',
  pastDay: 'The day has changed since this page opened. Nothing was moved.',
  movedHome: `It’s already back on its own day. ${NOTHING_CHANGED}`,
  reasonNotSaved: 'The reason wasn’t saved.',
  target: {
    home: 'Its own day. Choosing it puts the workout back.',
    rest: 'Rest day',
    full: `Already takes ${MAX_MOVED_ONTO_DAY} moved workouts, the most one day takes.`,
  },
} as const;

/** The title: from a program's row, the athlete; from a day card, the workout. */
export const moveSheetTitle = (from: { name: string } | { workout: string }) =>
  'name' in from ? `Move one of ${from.name}’s days` : `Move ${from.workout}`;

/** The missed list's title: named for the athlete, since the sheet covers the page's own heading. */
export const missedSheetTitle = (name: string) => `Move one of ${name}’s missed workouts`;
/** The missed list emptied while the sheet was open. */
export const noMissedLeftText = (name: string) =>
  `${name} has nothing left to move from the last ${MISSED_MOVE_WINDOW_DAYS} days.`;
/** A picked one that today has too: moving it is allowed, and seldom what is wanted. */
export const dueAgainText = (workout: string) =>
  `${workout} is due again today. Usually you leave this one unlogged and do today’s.`;

/** The occurrences are not on the read yet (absent is "not known", never "nothing coming"). */
export const notListedYetText = (name: string) => `${name}’s coming workouts can’t be listed yet.`;

/** Nothing left that a move can take: none listed at all, or only text rows. */
export const nothingToMoveText = (name: string, anyListed: boolean) =>
  anyListed
    ? `${name} has nothing else coming up on this program this week or next.`
    : `${name} has nothing coming up on this program this week or next.`;

/** A day card's one workout is no longer on the list: moved, logged or taken off somewhere else. */
export const notHereToMoveText = (workout: string | undefined) =>
  `${workout ?? 'This workout'} can’t be moved from here any more. Close this to see the latest.`;

/** A "Which day" radio's name: "Today, Sat, Nov 14, Heavy B". */
export const whichLabel = (day: string, today: string, workout: string) =>
  `${moveDayLabel(day, today)}, ${workout}`;
/**
 * Under a moved entry: the workout's own day (`firstDueDay`), never a chained move's last hop
 * (`fromDay`), so it names the day the picked line, the row's Moved line and Move home name.
 */
export const movedFromText = (day: string, today: string) =>
  `moved from ${moveDaySaid(day, today)}`;
/** A started entry, as text: today's, or yesterday's from its own card. */
export const startedStaysText = (workout: string) => `${workout} · already started, so it stays`;
/** An entry first due too long ago to move, as text. */
export const tooOldText = (workout: string, firstDueDay: string, today: string) =>
  `${workout} · first due ${moveDaySaid(firstDueDay, today)}, too long ago to move`;

/**
 * Whose day moves, once one is picked: only this workout, not the weekday for good. Named, since a
 * day can hold two of the program's workouts. "today’s Heavy B", but "Heavy B on Tue, Nov 17": a
 * possessive on a date reads (and is spoken) badly.
 */
export function onlyThisText(day: string, today: string, name: string, workout: string): string {
  const said = moveDaySaid(day, today);
  const which = said === onDaySaid(said) ? `${said}’s ${workout}` : `${workout} ${onDaySaid(said)}`;
  return `Only ${which} moves. ${name}’s other ${weekdayName(localWeekday(day))}s stay as they are.`;
}
/** A picked entry already moved: which workout, and where it came from. */
export const alreadyMovedText = (workout: string, home: string, on: string, today: string) =>
  `This is ${workout} from ${moveDaySaid(home, today)}, already moved to ${moveDaySaid(on, today)}.`;
export const earlierReasonText = (reason: MoveReason) =>
  `Its earlier move gave a reason: ${MOVE_REASON_LABELS[reason]}.`;

/** A "Move to" day that is text. */
export const hereNowText = (workout: string) => `${workout} is here now.`;
export const alreadyHasText = (workout: string) => `Already has ${workout}.`;
export const homeNotOfferedText = (workout: string) =>
  `Its own day, but ${workout} isn’t due there any more.`;
/** A "Move to" choice's hint. No position is named: the day's order is by program first. */
export const hasWorkoutsText = (workouts: readonly string[]) =>
  `Has ${formatList(workouts)}. ${workouts.length + 1} workouts show that day.`;
export const hasLoggedText = (workouts: readonly string[]) =>
  `Has ${formatList(workouts)}, with logged work that stays as logged.`;

/**
 * A pick the list took away while the sheet was open (a refresh under it: a Move back's answer, or
 * another phone). Said in the sheet's status. Each line gives the reason the row now shows, so a
 * screen reader hears why without going to look; `more` adds what to do when there is a choice left.
 */
export const lostDayText = (label: string, why: string, more: boolean) =>
  [`${label} can’t take it now.`, why, more ? 'Pick another day.' : null].filter(Boolean).join(' ');
/** The picked day is where the workout now is: the move happened, so no new pick is asked for. */
export const lostDayHereText = (workout: string, day: string, today: string) =>
  `${workout} is set for ${moveDaySaid(day, today)} now.`;
export const lostDayGoneText = (label: string, more: boolean) =>
  [`${label} isn’t on the list any more.`, more ? 'Pick another day.' : null]
    .filter(Boolean)
    .join(' ');
export const lostWorkoutText = (
  why: { kind: 'started' | 'too_old'; workout: string } | { kind: 'gone' },
  more: boolean,
  needWhich: string = MOVE_SHEET_COPY.needWhich,
) =>
  [
    why.kind === 'started'
      ? `${why.workout} was started, so it stays.`
      : why.kind === 'too_old'
        ? `${why.workout} is now too long ago to move.`
        : 'The workout you picked isn’t on the list any more.',
    more ? needWhich : null,
  ]
    .filter(Boolean)
    .join(' ');

/** Another program's workouts stay on the day this one leaves. */
export const staysOnText = (programs: readonly string[], day: string, today: string) =>
  `${formatList(programs)} stays ${keptDaySaid(day, today)}.`;

/** The footer's lead, once a day is picked. */
export const moveLeadText = (name: string, workout: string, to: SaidDay, from: string) =>
  `${name}: ${workout} ${onDaySaid(to)}, not ${from}. This once.`;
export const reasonLeadText = (reason: MoveReason) => `Reason: ${MOVE_REASON_LABELS[reason]}.`;
/** The action: "Move to Tue, Nov 17", or "Move" before a day is picked. */
export const moveActionText = (to: string | null) => (to ? `Move to ${to}` : MOVE_SHEET_COPY.move);

/**
 * "is back today", but "was moved back to yesterday" or "… to Wed, Nov 11" for any day before today,
 * as the day page's `DAY_COPY.moveLine.back` says it. `past` comes from comparing the ISO days: a
 * said date cannot tell a past day from a coming one.
 */
const isBack = (to: SaidDay, past: boolean) =>
  past ? `was moved back to ${to}` : `is back ${onDaySaid(to)}`;

/** A success, from the receipt's days. */
export function movedText(
  ctx: { workout: string; fromDay: string; toDay: string; firstDueDay: string; today: string },
  reasonPicked: boolean,
): string {
  const to = moveDaySaid(ctx.toDay, ctx.today);
  if (ctx.fromDay === ctx.toDay)
    // Step 7 wrote nothing: a lost answer's retry with a new reason stores no reason either.
    return [
      `${ctx.workout} ${ctx.toDay < ctx.today ? 'was' : 'is'} already set for ${to}. ${NOTHING_CHANGED}`,
    ]
      .concat(reasonPicked ? [MOVE_SHEET_COPY.reasonNotSaved] : [])
      .join(' ');
  if (ctx.toDay === ctx.firstDueDay) return `${ctx.workout} ${isBack(to, ctx.toDay < ctx.today)}.`;
  return `Moved ${ctx.workout} to ${to}. To put it back, use ${MOVE_COPY.moveADay} again.`;
}

/** What the sheet does after a refusal: stay (a retry), mark the day, or reload a stale page. */
export type MoveThen = 'stay' | 'mark' | 'stale';

/** A refusal's context: who, which workout, the day asked for and the day it is on, and whether it was a move home. */
export type MoveRefusalContext = {
  name: string;
  workout: string;
  /** The day asked for, as said in a sentence. */
  to: string;
  /** The day it is on now, as `keptDaySaid` says it: "set for today", "on yesterday". */
  kept: string;
  home: boolean;
};

const sentenceStart = (said: string) => said.charAt(0).toUpperCase() + said.slice(1);
const changedElsewhere = (c: MoveRefusalContext) =>
  `${c.name}’s week changed somewhere else. It now shows the latest; nothing was moved.`;
const stale = (line: string) => ({ line, then: 'stale' as const });

/**
 * **Every word a move answers, with its line and what follows** (plan P40). A new word in
 * `MOVE_WORKOUT_REFUSALS` is a compile break here, on purpose. `started`, `past_day`,
 * `already_on_day` and `out_of_window` reach the sheet only from a stale page (it offers no choice
 * the write is sure to refuse), so they reload; `limit_reached` and a move home's `not_scheduled`
 * are the two the list cannot predict, so they mark the day instead.
 */
export const MOVE_REFUSAL_COPY: Record<
  MoveWorkoutRefusal,
  (c: MoveRefusalContext) => { line: string; then: MoveThen }
> = {
  retry: () => ({ line: MOVE_SHEET_COPY.failed, then: 'stay' }),
  limit_reached: (c) => ({
    line: `${sentenceStart(c.to)} already takes ${MAX_MOVED_ONTO_DAY} moved workouts, the most one day takes. Pick another day.`,
    then: 'mark',
  }),
  not_scheduled: (c) =>
    c.home
      ? { line: `${c.workout} isn’t due on its own day any more. Pick another day.`, then: 'mark' }
      : stale(changedElsewhere(c)),
  started: (c) => stale(`${c.workout} has been started, so it stays ${c.kept}. Nothing was moved.`),
  past_day: () => stale(MOVE_SHEET_COPY.pastDay),
  not_found: (c) => stale(changedElsewhere(c)),
  invalid: (c) => stale(changedElsewhere(c)),
  already_on_day: (c) => stale(changedElsewhere(c)),
  out_of_window: (c) => stale(changedElsewhere(c)),
  moved_home: () => stale(MOVE_SHEET_COPY.movedHome),
};

/**
 * **Move back, on the program page's status bar** (BETA1-G1 P2b; spec P2's toast rule). The line
 * names whose workout moved and from which day: two siblings can share a workout, and the button
 * stays while the parent scrolls. "Move back" is spelled here and in lane L's `day-copy.ts` until
 * crossing 1's integration makes one import the other (a Tech-Debt row).
 */
export const MOVE_BACK_COPY = {
  moveBack: 'Move back',
  movingBack: 'Moving back…',
} as const;

/**
 * Spoken only, in the same live region: focus is back on the row, dozens of Tab stops away. Named
 * by the button's own label, "Move back" or "Move to Sat" (UX-1, WCAG 2.5.3).
 */
export const atTheBottomText = (label: string) => `${label} is at the bottom of the screen.`;

/**
 * The context of one move the bar talks about: who, which workout, and its days as said. `past`: the
 * day `to` names is before today (the ISO days compared), which a said date cannot show.
 */
export type MoveBackContext = {
  name: string;
  workout: string;
  from: string;
  to: SaidDay;
  past: boolean;
};

/**
 * Move back's retry alert: whose workout, and the day it was going to, since the button lingers
 * while the parent scrolls and two siblings can share a workout. After a move home from the sheet
 * the button says "Move to …", so the line drops "back" too (it would read as the step just done).
 * Held behind a dialog (`heldLabel`), focus came back to the dialog's trigger, not to the button,
 * so the line says where the button is instead (an alert has no spoken-only part; kept short for
 * 200% text).
 */
export function moveBackFailedText(
  c: Pick<MoveBackContext, 'name' | 'workout' | 'to'>,
  home: boolean,
  heldLabel?: string,
): string {
  const lead = `Couldn’t move ${c.name}’s ${c.workout} ${home ? '' : 'back '}to ${c.to}.`;
  return heldLabel
    ? `${lead} Try again with ${heldLabel}, at the bottom of the screen.`
    : `${lead} Check the connection and try again.`;
}

/** "Moved Ana’s Heavy B from today to tomorrow." */
export const movedLineText = (c: Omit<MoveBackContext, 'past'>) =>
  `Moved ${c.name}’s ${c.workout} from ${c.from} to ${c.to}.`;
/** A move with no Move back offered: P2a's way back stays, visible. */
export const movedNoBackText = (c: Omit<MoveBackContext, 'past'>) =>
  `${movedLineText(c)} To put it back, use ${MOVE_COPY.moveADay} again.`;
/** A move home from the sheet, and Move back's success: it was on that day before, either way. */
export const backOnText = (c: MoveBackContext) =>
  `${c.name}’s ${c.workout} ${isBack(c.to, c.past)}${c.past ? '' : `, not ${c.from}`}.`;
/**
 * Move back answered `ok` with nothing to do (`fromDay === toDay`): it was already there, moved by
 * another device or by this phone's own move that landed after Cancel. Who moved it is not said: the
 * page cannot tell. After a move home the button said "Move to …", so, as `moveBackFailedText`, the
 * line drops "back" (and says "set for" a day, as `movedText`'s "already set for").
 */
export const backElsewhereText = (
  c: Pick<MoveBackContext, 'name' | 'workout' | 'to' | 'past'>,
  home: boolean,
) => {
  const whose = `${c.name}’s ${c.workout}`;
  const where = c.past
    ? `was already moved ${home ? '' : 'back '}to ${c.to}`
    : home
      ? `is already set for ${c.to}`
      : `is already back ${onDaySaid(c.to)}`;
  return `${whose} ${where}. ${NOTHING_CHANGED}`;
};

/** The button's accessible name: the visible words first (WCAG 2.5.3), then whose workout. */
export const moveBackName = (back: string, c: Pick<MoveBackContext, 'name' | 'workout'>) =>
  `${MOVE_BACK_COPY.moveBack} to ${back}, ${c.name}’s ${c.workout}`;
export const movingBackName = (back: string, c: Pick<MoveBackContext, 'name' | 'workout'>) =>
  `Moving back to ${back}, ${c.name}’s ${c.workout}…`;
/**
 * After a move home from the sheet, "Move back" would read as the step just done: the button says
 * where it goes, in the line's own word: "Move to today", "Move to tomorrow", else the weekday the
 * line's date starts with ("Move to Wed", which fits the button's width). Always the start of
 * `moveToName`'s name for the same day (WCAG 2.5.3).
 *
 * The day is a receipt's `fromDay`, at most `MOVE_AHEAD_DAYS` (6) ahead, so a bare weekday is never
 * today's. The date branch is a guard should that window reach a week: "Tue" would read as today.
 */
export function moveToLabel(day: string, today: string): string {
  const said = moveDaySaid(day, today);
  if (said === TODAY_SAID || said === TOMORROW_SAID || said === YESTERDAY_SAID)
    return `Move to ${said}`;
  return localWeekday(day) === localWeekday(today)
    ? `Move to ${said}`
    : `Move to ${weekdayName(localWeekday(day), 'short')}`;
}
export const moveToName = (back: string, c: Pick<MoveBackContext, 'name' | 'workout'>) =>
  `Move to ${back}, ${c.name}’s ${c.workout}`;
export const movingToName = (back: string, c: Pick<MoveBackContext, 'name' | 'workout'>) =>
  `Moving to ${back}, ${c.name}’s ${c.workout}…`;

/**
 * A Move back refusal's context: the day it was sent back to (`to`, and whether it is before today,
 * `past`), and where it sits (`kept`).
 */
export type MoveBackRefusalContext = {
  name: string;
  workout: string;
  to: SaidDay;
  past: boolean;
  kept: string;
};

/** Move back's own refusal lines, as alerts; any other refusal is `MOVE_REFUSAL_COPY`'s (stale). */
export const MOVE_BACK_REFUSAL_COPY = {
  /** Never a day before today: `judge` answers `past_day` first, and a move home skips the cap. */
  limit_reached: (c: MoveBackRefusalContext) =>
    `${sentenceStart(c.to)} already takes ${MAX_MOVED_ONTO_DAY} moved workouts, the most one day takes, so ${c.name}’s ${c.workout} stays ${c.kept}. Use ${MOVE_COPY.moveADay} to pick another day.`,
  /** Only for a Move back to the workout's own day; elsewhere `not_scheduled` is a stale page. */
  not_scheduled: (c: MoveBackRefusalContext) =>
    `${c.workout} ${c.past ? `is no longer planned for ${c.to}` : `isn’t due ${onDaySaid(c.to)} any more`}, so ${c.name}’s ${c.workout} stays ${c.kept}. Use ${MOVE_COPY.moveADay} to pick another day.`,
  /**
   * "another": `judge` answers this only when a different occurrence of the workout is on that day.
   * No words of its own for a day before today: Move back is offered to one only as the workout's
   * own day, and only while no other occurrence is there.
   */
  already_on_day: (c: MoveBackRefusalContext) =>
    `${sentenceStart(c.to)} already has another ${c.workout}, so ${c.name}’s ${c.workout} stays ${c.kept}.`,
} as const;

/**
 * A row's "Moved" line: "Moved: Heavy B, Mon, Nov 16" and "Wed, Nov 18", with the workout's own
 * day first. The caller puts an `aria-hidden` arrow and an `sr-only` " to " between them.
 */
export const movedRowParts = (o: { name: string; firstDueDay: string; onDay: string }) => ({
  lead: `Moved: ${o.name}, ${formatDayShort(o.firstDueDay)}`,
  /** What a screen reader says for the arrow, which is hidden from it. */
  spokenTo: ' to ',
  now: formatDayShort(o.onDay),
});
