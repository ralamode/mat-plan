import {
  addDays,
  localWeekday,
  MAX_DAY_EXTRAS,
  QUANTITY_DECIMALS,
  ROW_REFUSAL,
  type DayPlan,
  type RowRefusal,
} from '@mat-plan/shared';

import { daySaid, keptDaySaid, onDaySaid, onDayText, weekdayName } from '@/lib/date';
import {
  ATHLETE_SWITCHER_LABEL,
  MISSED_WORKOUT_BUTTON,
  MISSED_WORKOUT_NAME,
  NOT_SAVED_RELOAD,
  PROGRAMS_LABEL,
  SAVE_FAILED,
  UNDO_LABEL,
  VALUE_JOINER,
} from '@/lib/constants';
import { formatList, plural } from '@/lib/i18n/plural';

import type { RowWriteKind, TypedProblem } from './row-values';

/** P2's Move back, which its accessible name starts with. */
const MOVE_BACK = 'Move back';
/** A move or Move back that found the workout already there (spelled again in `move-copy.ts`). */
const NOTHING_CHANGED = 'Nothing changed.';
/** Change's line while a typed number is not saved (`DAY_COPY.change.notSaved`). */
const NOT_SAVED_LEAD = 'Not saved yet. Was';

/**
 * The day screen's words (FAM-1 step 13), defined once so the components and their tests read the
 * same strings (AGENTS.md → constants).
 *
 * "Couldn't save. Try again." is the prototype's (plan D24). Copy the prototype does not have is
 * written for a kid on a gym floor: what happened and what to do, never the program builder's
 * vocabulary.
 */
export const DAY_COPY = {
  heading: 'Workouts',
  /**
   * H9 (12d-ii): a ✓ refused on an un-ticked row whose load was logged in another unit, after
   * something was typed over it. 🔴 **It asks for no conversion** (plan U1.2): it names what was
   * logged, in words, and the way back (maintainer, orchestrator's chat, 2026-11-19, replacing
   * #644's "This now logs in kg: enter it in kg, then ✓."). `was` is the held value in words
   * ("27.5 pounds"); `to` the item's unit as a word (`''` for a plain count).
   */
  retypeLoad: (was: string, to: string) =>
    `Logged as ${was} before the workout changed to ${to || 'a plain number'}. Clear what you typed and tap ✓ to put it back.`,
  /**
   * 12d-iii (D44, Form 1; the logged line is the UX panel's, approved by the maintainer, 2026-11-18):
   * the line on a row whose quantity was logged in another unit than the item's now. 🔴 **No
   * conversion is ever asked for** (plan U1.2): the load stays as logged, and only whoever edited the
   * unit can fix it. `from` and `to` are the units as words (`pounds`; `''` for a plain count);
   * `noun` names what to fix ("load", "distance", "number").
   *
   * `unticked`: the row was un-ticked this visit, so it says what it held (`was`, "27.5 pounds"),
   * and offers the ✓ only while the ✓ really puts it back (nothing typed over it). `logs`: a set
   * un-ticked on an earlier visit (chunk 3a L1-1), whose empty load field the ✓ fills from the
   * prescription (#962 E2), says what the ✓ will store ("12.5 kilograms"; maintainer, 2026-12-10,
   * lane/day-page/held-unit-after-reload); once a load is typed, `typedLoad` takes its place, so
   * the line keeps its length under a thumb (D20).
   */
  otherUnit: (
    from: string,
    to: string,
    {
      noun,
      unticked,
    }: {
      noun: string;
      unticked: { was: string; canPutBack: boolean; logs?: string | null } | null;
    },
  ) => {
    const changed = `before the workout changed to ${to || 'a plain number'}.`;
    if (unticked) {
      const said = `Logged as ${unticked.was} ${changed}`;
      if (unticked.canPutBack) return `${said} Tap ✓ to put it back.`;
      return unticked.logs ? `${said} Tap ✓ to log ${unticked.logs}.` : said;
    }
    return `Logged ${from ? `in ${from}` : 'as a plain number'} ${changed} Ask whoever changed it to fix the ${noun}.`;
  },
  /** What a ✓ logs once a load is typed over a set held in an old unit (`otherUnit`'s `logs`). */
  typedLoad: 'what you typed',
  /** What the other-unit line asks to have fixed, by the row's type (12d-iii). */
  otherUnitNoun: { load: 'load', distance: 'distance', number: 'number' },
  /** 12c-iii (D38): a finished part's word for folding to one line, and its name. */
  collapse: 'Collapse',
  collapseLabel: (name: string) => `Collapse ${name}`,
  done: 'Done',
  doneMark: 'Done ✓',
  lastTime: 'Last time',
  logged: 'Logged',
  reload: 'Reload',
  /** Beside a button whose sheet's code did not load. */
  openFailed: 'Couldn’t open. Try again.',
  /** The card's Move day button, and what it says while the sheet's code is still on its way. */
  moveDay: {
    open: 'Move day',
    openLabel: (workout: string) => `Move day: ${workout}`,
    opening: 'Opening…',
    openingLabel: (workout: string) => `Opening… Move day: ${workout}`,
    /** Said where the person has moved on, so the sheet does not open over them. */
    ready: 'Move day is ready. Tap Move day.',
    /** Said there too, when it could not load: the line beside the button is not shown. */
    failedAway: 'Move day couldn’t open. Tap Move day to try again.',
  },
  /** Today's "Move a missed workout…" (P3), over the same sheet: the same lines, in its own words. */
  missedMove: {
    open: MISSED_WORKOUT_BUTTON,
    // Not a bare "Opening…": the button is its own label, with no card heading to say what opens.
    opening: 'Opening missed workouts…',
    ready: `The missed workouts list is ready. Tap ${MISSED_WORKOUT_NAME}.`,
    failedAway: `The missed workouts list couldn’t open. Tap ${MISSED_WORKOUT_NAME} to try again.`,
  },
  /** The set table (13b): its column headers, and what an empty Previous says to a screen reader. */
  set: 'Set',
  previous: 'Previous',
  /**
   * In a small card (L1-6): a set's Previous on its own line under the set ("Previous: 25 lb × 8"),
   * and a two-line set's first line ("Set 2"). Both are seen only: the row's cells say the same.
   */
  previousLine: 'Previous:',
  setLine: (set: number) => `Set ${set}`,
  reps: 'Reps',
  /** A number of reps in a sentence: `8 reps`, `1 rep`. */
  repsCount: (count: number) => plural(count, { one: '1 rep', other: `${count} reps` }),
  noPrevious: 'none',
  /** L15: PREVIOUS for a set logged with no load beside a weight column ("no weight × 15"). */
  noWeight: 'no weight',
  addSet: '+ Add set',
  /** "+ Add set" for a screen reader, which hears several on one page: which item it adds to. */
  addSetTo: (name: string) => `Add set to ${name}`,
  /** Column headers for a time quantity: v12's `Sec` and `Min`; other units show their code. */
  secHeader: 'Sec',
  minHeader: 'Min',
  /**
   * What "+ Add set" says, worded as `setRemoved` is, so adding and removing a set sound alike.
   * The prototype's `day.announce.setAdded` ("{item}: set added") is the older wording.
   */
  setAdded: (item: string, n: number) => `Set ${n} of ${item} added.`,
  setLabel: (name: string, set: number) => `${name} set ${set}`,
  /**
   * L4 (BETA1-G1 chunk 0 PR 9): a new set's values copied from the one before it, and how the row
   * says so: "as set 2", "copied", "copied from set 2".
   */
  asSet: (n: number) => `as set ${n}`,
  copied: 'copied',
  copiedFrom: (n: number) => `copied from set ${n}`,
  /**
   * L4 (chunk 3a § L1-2): the line under an item's set table when its empty sets copy set n's reps,
   * and the sr-only hint each muted reps field is described by (the prototype's `day.copy.all.one`,
   * `day.copy.all.many` and `col.hint.reps`, `index.html:3417-3418, 3451`).
   */
  copyLine: (from: number, to: number, n: number, value: string) =>
    from === to
      ? `Set ${from} copies set ${n} (${value}). Change it if it differs.`
      : `Sets ${from}–${to} copy set ${n} (${value}). Change any that differ.`,
  repsHint: (value: number, n: number) => `${value} reps, as set ${n}`,
  /**
   * L7 (chunk 3a L1-5): an added set never logged, removed by the control in "+ Add set"'s place:
   * its visible text, its accessible name (the item and that nothing is lost), and what is said
   * (the prototype's `day.removeSet`, `day.removeSetLabel`, `day.announce.setRemoved`).
   */
  removeSet: (n: number) => `Remove set ${n}`,
  removeSetLabel: (item: string, n: number) => `Remove set ${n} of ${item}, not logged yet`,
  setRemoved: (item: string, n: number) => `Set ${n} of ${item} removed.`,
  /**
   * Said when the program cuts a set while this phone's focus is in its row, as focus moves to the
   * exercise's name. Not worded as `setRemoved` is: the person did not remove it.
   */
  setCut: (item: string, n: number) => `Set ${n} of ${item} is no longer in this workout.`,
  /** Said when the program gains the set just added here, as "Remove set n" goes with focus on it. */
  setListed: (item: string, n: number) => `Set ${n} of ${item} is now in this workout.`,
  /** L11: adds an extra to the day. */
  addExtra: '+ Add an extra',
  /**
   * P4 (and P35): the old day's line names the workout that left it, and the new day's line says
   * where it came from; each adds the reason only when one was given. `day` is `dayOnPage`'s (the
   * year when the page's heading has one; its unbroken form for `goTo`);
   * `reason` is the reason as shown. `program` is given on a day the athlete is on two or more
   * programs, as the card's heading names it then (chunk 3a L1-3; the prototype's `day.movedAway`).
   */
  movedTo: (workout: string, day: string, reason?: string, program?: string) => {
    const what = program ? `${workout} (${program})` : workout;
    return reason ? `${what} moved to ${day} · ${reason}` : `${what} moved to ${day}`;
  },
  goTo: (day: string) => `Go to ${day}`,
  movedHere: (day: string, reason?: string) =>
    reason ? `Moved here from ${day} · ${reason}` : `Moved here from ${day}`,
  /**
   * P4: what the card's Move day line says once the workout is started, in place of the control
   * (chunk 3a L1-3; the prototype's `day.staysToday`, `staysYesterday`, `staysPast`). A started
   * workout cannot move (RG38), and the line keeps its place so nothing below it moves.
   */
  stays: (day: string, today: string) =>
    day === today
      ? 'Started today, so it stays on today.'
      : day === addDays(today, -1)
        ? 'Started yesterday, so it stays on yesterday.'
        : 'Started that day, so it stays there.',
  /** P2: the toast's way back after a move, and its name with the day it goes back to. */
  moveBack: MOVE_BACK,
  moveBackLabel: (day: string) => `${MOVE_BACK} to ${day}`,
  /**
   * P2: the line after a move from a card, and after its Move back (chunk 3a L1-3b; the
   * prototype's `change.move` and `undone.move`). Each takes the ISO days and `today`, and says
   * them itself: "on" before a date only ("is back today", "is back on Tue, Dec 15"), and "set for"
   * where a day is kept, as the program page's move lines (#1063). A day before today has its own
   * words ("was moved back to yesterday"): a missed workout's Move back goes to one, and a line left
   * open past midnight comes to name one. Its own words, not the sheet's,
   * whose "use Move a day again" would contradict the Move back beside it.
   */
  moveLine: {
    moved: (workout: string, from: string, to: string, today: string) =>
      `Moved ${workout} from ${daySaid(from, today)} to ${daySaid(to, today)}.`,
    back: (workout: string, day: string, today: string) =>
      day < today
        ? `${workout} was moved back to ${daySaid(day, today)}.`
        : `${workout} is back ${onDaySaid(daySaid(day, today))}.`,
    /**
     * Move back found it there already: another device, or this one's own move that landed after
     * Cancel. Who moved it is not said: the page cannot tell.
     */
    backElsewhere: (workout: string, day: string, today: string) =>
      `${
        day < today
          ? `${workout} was already moved back to ${daySaid(day, today)}.`
          : `${workout} is already back ${onDaySaid(daySaid(day, today))}.`
      } ${NOTHING_CHANGED}`,
    already: (workout: string, day: string, today: string) =>
      `${workout} ${day < today ? 'was' : 'is'} already set for ${daySaid(day, today)}. ${NOTHING_CHANGED}`,
    reasonNotSaved: 'The reason wasn’t saved.',
    failed: 'Couldn’t move it back. Check the connection and try again.',
    started: (workout: string, day: string, today: string) =>
      `${workout} has been started, so it stays ${keptDaySaid(day, today)}.`,
    notDue: (workout: string, home: string, day: string, today: string) =>
      `${workout} ${
        home < today
          ? `is no longer planned for ${daySaid(home, today)}`
          : `isn’t due ${onDaySaid(daySaid(home, today))} any more`
      }, so it stays ${keptDaySaid(day, today)}.`,
    changed: 'The week changed somewhere else. It now shows the latest; nothing was moved.',
    /** A Move back whose answer was lost, once a re-read shows it can't be offered: it may have landed. */
    unconfirmed: 'Couldn’t confirm the move back. The page now shows where it is.',
  },
  /** A day inside the move line's sentences: "today", "tomorrow", "yesterday", or the date. */
  daySaid,
  /** A row logged against a prescription the program has since changed (D7; v12's wording). */
  loggedAgainst: (text: string) => `Logged rows were against ${text}.`,
  superset: (letter: string) => `Superset ${letter}`,
  rest: (text: string) => `Rest ${text}`,
  /** A row whose prescription left the workout after it was logged (v12, `index.html:2432`). */
  removed: 'No longer in this workout. What was logged stays.',
  /**
   * The whole screen turns read-only after the first `closed_day`. It says only what happened: the
   * day closed under the page, or the athlete was archived mid-session, and the page's own notice,
   * which the reload brings, gives the reason (maintainer, 2026-11-17; UX panel, 12c). The page's
   * `CLOSED_DAY_NOTICE` ("today and yesterday stay open") would be false for an archived athlete.
   */
  closed: 'Not saved. This day is locked now.',
  /**
   * PERF-3 PR 3 (review P2-1): a save whose answer was lost while a second tap was kept. The row
   * shows what that tap asked for, so "try again" would undo it; Reload shows what is stored.
   */
  notConfirmed: 'Couldn’t confirm this saved.',
  progress: (done: number, total: number) => `${done} of ${total}`,
  notSaved: (count: number) => `${count} not saved`,
  logLabel: (name: string) => `Log ${name}`,
  fieldLabel: (name: string, unit: string) => (unit ? `${name}, in ${unit}` : name),
  /**
   * Change (13b-ii): the line under a logged row. Every number is printed with its unit or "reps", so
   * the line says which field it means. The maintainer's guards (2026-11-16): Undo returns the number
   * from before the first Change this visit, and a ✕ (cancel) stands in for Escape on a phone.
   */
  change: {
    changed: (from: string, to: string) => `Changed ${from} → ${to}`,
    changedBack: (to: string) => `Changed back to ${to}`,
    /**
     * The opening of `notSaved`, which tests match on, so a reworded line moves them with it. "yet":
     * this is a number still being typed, not a refusal ("Not saved." opens those: `closed`).
     */
    notSavedLead: NOT_SAVED_LEAD,
    notSaved: (was: string) => `${NOT_SAVED_LEAD} ${was}.`,
    failed: (still: string) => `Couldn’t save. Still ${still}.`,
    undoFailed: (still: string) => `Couldn’t undo. Still ${still}.`,
    /** A Change or Undo from an out-of-date screen: not saved, and this is what is stored. */
    stale: (now: string) => `Not saved. Another device changed this to ${now}.`,
    kept: {
      missing: (kept: string) => `Kept ${kept}: enter a number to change it.`,
      not_a_number: (kept: string) => `Kept ${kept}: numbers only.`,
      out_of_range: (kept: string, typed: string) => `Kept ${kept}. ${typed} won’t work.`,
    },
    undo: UNDO_LABEL,
    /** A failed save, still typed: send it again. */
    retry: 'Try again',
    /** The ✓'s description while a logged number is being changed: the ✓ saves it. */
    tickSaves: 'The ✓ saves the change.',
  },
  announce: {
    logged: (name: string) => `${name} logged`,
    /** L4: a ✓ whose empty reps took the set before's (chunk 3a § L1-2), only when nothing was typed there. */
    loggedCopied: (name: string, n: number) => `${name} logged, ${DAY_COPY.copiedFrom(n)}`,
    changed: (name: string, from: string, to: string) => `${name} changed from ${from} to ${to}`,
    changedBack: (name: string, to: string) => `${name} changed back to ${to}`,
    cancelled: (name: string) => `${name}: change cancelled`,
    unticked: (name: string) => `${name} un-checked`,
    failed: (name: string, message: string) => `${name}: ${message}`,
    /** Another phone (or tab) changed a row this one was changing, and what was typed still differs. */
    changedElsewhere: (name: string, to: string) =>
      `${name} was changed elsewhere to ${to}. Yours isn’t saved.`,
    /**
     * The stored number caught up with a row that showed "Not saved" or "Couldn't save", and nothing
     * typed differs any more: true whether another phone wrote it or this one's answer was lost.
     */
    savedAs: (name: string, to: string) => `${name} is saved as ${to}.`,
  },
} as const;

const STALE = 'This changed since the page loaded.';
const NOT_FOUND_COPY = NOT_SAVED_RELOAD;

/** The athlete the plan is for, by name (the plan names its own athlete in `athletes`). */
export function athleteNameOf(plan: DayPlan): string {
  return plan.athletes.find((a) => a.profilePublicId === plan.profilePublicId)?.name ?? '';
}

/**
 * The words of step 13d's parts: the program line, Program order, the athlete switcher and the
 * notices. v12's wording, except where the maintainer chose otherwise (2026-11-16): the switcher
 * shows first names, and "Programs ›" is not offered until the program pages exist.
 */
export const PROGRAM_COPY = {
  line: (names: readonly string[]) =>
    `${PROGRAM_COPY.lineLabel(names.length)} ${names.join(VALUE_JOINER)}`,
  /** The line's label alone, for the line whose names are links (15c, D49). */
  lineLabel: (count: number) => `${count === 1 ? 'Program' : 'Programs'}:`,
  order: 'Program order',
  orderTitle: (athlete: string) => `${athlete}’s programs`,
  orderExplainer:
    'The day page lists these programs’ workouts in this order. Inside a program, workouts follow the order set in its week. A program added later goes where it sits in the Programs list.',
  /**
   * The note above the programs that end today (15c, D47; the prototype's words): listed last, no
   * arrows, not counted in "N of M".
   */
  endingNote: (count: number) =>
    count > 1
      ? 'These come off after today, so they are listed last and can’t be moved.'
      : 'This one comes off after today, so it is listed last and can’t be moved.',
  moveUp: (program: string) => `Move ${program} up`,
  moveDown: (program: string) => `Move ${program} down`,
  moved: (program: string, place: number, of: number) => `${program} moved to ${place} of ${of}`,
  orderFailed: SAVE_FAILED,
  /** A reorder refused because the athlete's programs changed elsewhere: the page re-reads them. */
  orderStale: `${STALE} Here are the programs now.`,
  /**
   * The dialog's only body text once nothing stays to order (15c follow-up; maintainer, 2026-11-20):
   * a re-read while it is open took the athlete off every program (`orderEmpty`) or left only
   * programs ending today (`orderAllEnding`). It replaces the explainer and the lists, and wins over
   * `orderStale`.
   */
  orderEmpty: (athlete: string) =>
    `${athlete} isn’t on a program now, so there’s nothing to order.`,
  orderAllEnding: (athlete: string) =>
    `${athlete}’s programs all come off after today, so there’s nothing to order.`,
  /**
   * Approved by the maintainer (2026-11-20, 15c follow-up). Under Program order when its dialog's
   * code could not be loaded (a dropped connection on the gym floor): the button stays, and a tap
   * tries again. No existing line fits: `orderFailed` says a save failed, and nothing was saved.
   */
  orderOpenFailed: DAY_COPY.openFailed,
  done: DAY_COPY.done,
  switcher: ATHLETE_SWITCHER_LABEL,
  /**
   * No CURRENT program (`never`): "yet" was false for an athlete taken off their last program, and
   * no fourth state is added for one word (D46; maintainer, 2026-11-19). The key keeps its name.
   */
  notYet: 'Not on a program.',
  /** `notYet`'s second sentence, only on a day that can be logged (maintainer, 2026-11-17). */
  notYetLogHere: 'Bodyweight and practice log here.',
  notYetPutOn: (athlete: string) => `Put ${athlete} on a program to see their workouts.`,
  /** The Programs page's own heading, so the link and the page it opens cannot drift. */
  programs: PROGRAMS_LABEL,
  notThisDay: 'Not on a program on this day.',
  /**
   * Today, for an athlete whose program starts tomorrow (`startsTomorrow`; D46, maintainer,
   * 2026-11-19): after a parent chooses Tomorrow, "not on a program on this day" read as a failure.
   */
  startsTomorrow: 'Starts on a program tomorrow.',
  /**
   * A future day (look-ahead), placed by the page in place of the read-only notice: v12's words
   * (`index.html:2605`; maintainer, 2026-11-17). A day that has not happened is not a missed one.
   * `changed`: a workout was moved onto or off this day, so it is not what every such weekday has.
   */
  comingUp: (athlete: string, day: string, changed = false) =>
    changed
      ? 'Coming up. You can log it on the day.'
      : `Coming up. This is what ${athlete} has on ${weekdayName(localWeekday(day))}s. You can log it on the day.`,
  /** Every program the athlete is on rests this day. */
  restAll: (day: string) => `Rest day. Nothing is scheduled on ${weekdayName(localWeekday(day))}s.`,
  /** Some programs rest, on a day with two or more. */
  restSome: (programs: readonly string[]) => `Rest day on ${formatList(programs)}.`,
  /**
   * The rest lines' twin (`showsOnlyLogged`), on a day that shows only what was logged and has no
   * workouts (maintainer, 2026-11-17). "Workouts", because Bodyweight and Life sit above it with
   * their own "Nothing logged." and may hold a weigh-in or a practice. The day as the page's date
   * line writes it (`onDayText`): a weekday alone is ambiguous months back.
   */
  nothingLogged: (day: string, today: string) => `No workouts logged ${onDayText(day, today)}.`,
} as const;

/** What the field says when a typed value cannot be sent. The field takes focus. */
export const TYPED_PROBLEM_COPY: Record<TypedProblem, string> = {
  not_a_number: 'Numbers only.',
  out_of_range: 'That number won’t work. Check it.',
  missing: 'Enter a number, then ✓.',
  // H9 (12d-ii): the load was logged in another unit, so it is never filled from the plan. The row
  // says it with both units when it can (`DAY_COPY.retypeLoad`); this is the fallback.
  other_unit: 'This was logged in another unit. Enter it again in this one, then ✓.',
};

/**
 * A refusal as the row shows it. `reload`: the page is out of date, so offer a reload. No refusal
 * marks the field: the screen checks every number by the writer's own rule before sending it, so
 * a refused write is never the typed number's fault (UX panel, 12b).
 */
export type RefusalCopy = { message: string; reload: boolean };

const UNTICK_FAILED = 'Still logged. Couldn’t un-check; try again.';
/** A write that can be tried again, by kind; a Change's own line says what is still stored. */
const RETRY_COPY: Record<RowWriteKind, string> = {
  tick: SAVE_FAILED,
  untick: UNTICK_FAILED,
  amend: SAVE_FAILED,
};

/**
 * Every refusal, for a ✓ (`tick`), an un-tick (`untick`) and a Change (`amend`). `closed_day` is here for
 * completeness; the screen shows it once, at the top, and turns read-only.
 */
export function refusalCopy(reason: RowRefusal, write: RowWriteKind): RefusalCopy {
  switch (reason) {
    case ROW_REFUSAL.retry:
    case ROW_REFUSAL.own_hidden:
      return { message: RETRY_COPY[write], reload: false };
    case ROW_REFUSAL.bad_value:
      // A ✓ and a Change are both checked before they are sent, by the writer's own rule
      // (`fillRowValues`, C10), so a refused one means the item changed under the page (its unit,
      // its type): a reload, not the number. Asking for a new number would fail every time, and a
      // Check row has no field to fix (UX panel, 12b).
      return { message: STALE, reload: true };
    case ROW_REFUSAL.closed_day:
      return { message: DAY_COPY.closed, reload: false };
    case ROW_REFUSAL.not_scheduled:
      return {
        message:
          'This workout isn’t scheduled on this day any more. Numbers not saved here will be cleared.',
        reload: true,
      };
    case ROW_REFUSAL.not_found:
      // True for every cause, a lapsed session among them (`noSession` answers `not_found`), where
      // "this changed" blamed the program (maintainer, 2026-11-17; UX panel, 12c).
      return { message: NOT_FOUND_COPY, reload: true };
    case ROW_REFUSAL.program_changed:
    case ROW_REFUSAL.slot_taken:
    // An extra's word, worded by `extraRefusalCopy` and `extraNotDone`; no row write answers it.
    case ROW_REFUSAL.limit_reached:
      return { message: STALE, reload: true };
  }
}

/**
 * **Extras** (Beta 1 L11; chunk 3a L1-4): the section under the day's workouts, its cards, its Undo
 * and the "Add an extra" sheet. The prototype's `extra.*` strings, word for word
 * (`docs/prototypes/beta-1/index.html`), plus a count's field, which the prototype has no item for.
 */
export const EXTRA_COPY = {
  heading: 'Extras',
  /** Under the heading where "Add an extra" is offered. */
  intro:
    'Something done today that isn’t in a program. It’s logged to today and changes no program.',
  /** Where extras are listed and each can still be removed. */
  introOpen: 'Logged on this day, outside any program. Each can be removed while the day is open.',
  /** Where extras are listed and none can be removed. */
  introPast: 'Logged on this day, outside any program.',
  /** Why "Add an extra" is not offered, on a day that is open or coming (I-07). */
  whyYesterday: 'Extras are added to today only, so one done yesterday can’t be added now.',
  whyFuture: 'Extras are added on the day they’re done.',
  whyNoProgram: (name: string) => `Extras sit beside a program, and ${name} isn’t on one today.`,
  tag: 'Extra · not in a program',
  /** A plain ✓ extra, in place of "3 × 15". */
  plain: 'Done',
  add: DAY_COPY.addExtra,
  /** The day has `MAX_DAY_EXTRAS`: under "+ Add an extra", and what a tap on it says. */
  full: `No room for another extra: a day holds at most ${MAX_DAY_EXTRAS}. Remove one first.`,
  /** `limit_reached` in the open sheet, whose page listed fewer. */
  fullInSheet: `Not added: a day holds at most ${MAX_DAY_EXTRAS} extras. Close this and remove one first.`,
  title: 'Add an extra',
  sub: (name: string, date: string) => `${name} · today, ${date}`,
  changeItem: 'Change item',
  checkOnly: 'Checked off in one tap: there is nothing to type.',
  /** After the hint, for a lift: the sheet has no weight field. */
  weightLater: 'Weight can’t be typed here yet. This logs sets and reps only.',
  /** On the opener and said, while the items load. */
  loading: 'Loading items…',
  /** Said where the person has moved on, so the sheet does not open over them. */
  ready: 'Items are ready. Tap Add an extra.',
  loadFailed: 'The items didn’t load. Check your connection and tap Add an extra again.',
  loadGone: 'The items didn’t load. Reload the page, then try again.',
  sending: 'Adding…',
  sendingItem: (item: string) => `Adding ${item}…`,
  /** Cancel, once "Add to today" is sent: closing no longer stops it. */
  closeSending: 'Close',
  doneLegend: 'What was done',
  doneHint: 'Fill in both, or leave both empty to log a plain ✓.',
  /** A duration's or a count's one field: no sets, so nothing to pair it with. */
  oneHint: 'Leave it empty to log a plain ✓.',
  /** A distance: one run needs no Sets, so an empty Sets is one set. */
  distanceHint: 'Leave Distance empty to log a plain ✓. Leave Sets empty for one set.',
  lead: (name: string) => `Logged to today for ${name}. It changes no program.`,
  submit: 'Add to today',
  sets: 'Sets',
  reps: 'Reps',
  seconds: 'Seconds',
  minutes: 'Minutes',
  distance: 'Distance',
  unit: 'Unit',
  chooseUnit: 'Choose…',
  howMany: 'How many',
  added: (item: string, what: string) => `${item} added to today as an extra: ${what}.`,
  remove: 'Remove',
  removeLabel: (item: string) => `Remove the extra ${item}`,
  removing: 'Removing…',
  removed: (item: string) => `${item} removed`,
  undoLabel: (item: string) => `Undo: put ${item} back`,
  restored: (item: string) => `${item} is back.`,
  err: {
    both: 'Fill in both, or leave both empty for a plain ✓.',
    sets: (max: number) => `Sets: a whole number from 1 to ${max}.`,
    reps: (max: number) => `Reps: a whole number from 1 to ${max}.`,
    seconds: 'Seconds: a number like 22.5.',
    minutes: 'Minutes: a number like 22.5.',
    distance: 'Distance: a number like 22.5.',
    distanceEmpty: 'Distance: type a number, or clear Sets for a plain ✓.',
    distanceDecimals: `Distance: at most ${QUANTITY_DECIMALS} decimal places, like 3.107.`,
    distanceMost: (most: string) => `Distance: at most ${most}. Check the number and the unit.`,
    unit: 'Unit: choose one, like Miles or Metres.',
    howMany: (max: number) => `How many: a whole number from 1 to ${max}.`,
  },
  /** `not_scheduled` on an extra: the athlete is no longer on a program today (K9). */
  notOnProgram: (name: string) => `Not added: ${name} isn’t on a program today any more.`,
  /** An Add that met midnight. */
  addedLate: (item: string) =>
    `${item} wasn’t added. It’s past midnight, and extras are added to today only.`,
  /** A write that did not happen, said on the page: what is still true, then what to do. */
  notDone: {
    add: (item: string) => `${item} wasn’t added.`,
    remove: (item: string) => `${item} wasn’t removed.`,
    restore: (item: string) => `${item} isn’t back yet.`,
  },
  /** `limit_reached`, said on the page. An Undo names the way back only where Add is offered. */
  notDoneFull: {
    add: (item: string) =>
      `${item} wasn’t added: a day holds at most ${MAX_DAY_EXTRAS} extras. Remove one, then add it again.`,
    restore: (item: string, canAdd: boolean) =>
      `${item} isn’t back: a day holds at most ${MAX_DAY_EXTRAS} extras.${
        canAdd ? ' To have it back, remove another, then add it again.' : ''
      }`,
  },
  tryAgain: {
    connection: 'Check your connection and try again.',
    wait: 'Wait a moment and try again.',
    reload: 'Reload the page.',
  },
} as const;

/**
 * An extra's refusal (K9 answers in row words), as the sheet or the card shows it. A row's own
 * copy, except `not_scheduled`, whose row sentence names a workout; an extra has none. `athlete`:
 * the sentence is about who is on no program, not about the item.
 */
export function extraRefusalCopy(reason: RowRefusal, athlete: string): RefusalCopy {
  if (reason === ROW_REFUSAL.not_scheduled) {
    return { message: EXTRA_COPY.notOnProgram(athlete), reload: true };
  }
  if (reason === ROW_REFUSAL.limit_reached) {
    return { message: EXTRA_COPY.fullInSheet, reload: false };
  }
  return refusalCopy(reason, 'tick');
}

/** An extras write the page answers for in place: the sheet closed over an Add, a Remove, an Undo. */
export type ExtraWrite = keyof typeof EXTRA_COPY.notDone;

/**
 * A write that did not happen, named by its item: `dropped` when no answer came (the connection),
 * a `retry` answer (too many at once, or a race), or anything else, which only a fresh page mends.
 */
export function extraNotDone(
  write: ExtraWrite,
  item: string,
  why: { reason: RowRefusal; dropped: boolean },
  canAdd = true,
): RefusalCopy {
  if (why.reason === ROW_REFUSAL.limit_reached && write !== 'remove') {
    // No Reload: the refused write has already read the day again.
    return { message: EXTRA_COPY.notDoneFull[write](item, canAdd), reload: false };
  }
  const again = why.reason === ROW_REFUSAL.retry || why.reason === ROW_REFUSAL.own_hidden;
  const next = why.dropped ? 'connection' : again ? 'wait' : 'reload';
  return {
    message: `${EXTRA_COPY.notDone[write](item)} ${EXTRA_COPY.tryAgain[next]}`,
    reload: next === 'reload',
  };
}

/** What a weight field or a spoken weight says beside its number: words from `WEIGHT_COPY`. */
type WeightWords = { kind?: string; basis?: string };

/**
 * A weight column's words for a screen reader (BETA1-G1 chunk 9 W0; L1, L2, L8, L16), ahead of the
 * screen that says them. A `value` carries its unit in words ("25 pounds"). `kindSaid` is how a kind
 * is **heard**; the visible label ("ankle") is the shared helper's, with the choice of kinds.
 */
export const WEIGHT_COPY = {
  /** By the basis's stored spelling (spec § Delta 11). `total` is said only where the header shows it. */
  basisSaid: { total: 'total', each_hand: 'each hand', each_side: 'each side' },
  /** By the kind's stored spelling (spec K2). */
  kindSaid: {
    held: 'held weight',
    pack: 'backpack',
    vest: 'vest',
    ankle: 'ankle weights',
    wrist: 'wrist weights',
    ankle_wrist: 'ankle and wrist weights',
  },
  /** A column with no kind, beside one that has one. */
  noKindSaid: 'main weight',
  /** "Squat set 2, vest, in pounds, total": two weight fields in one row never share a name. */
  field: (name: string, unit: string, { kind, basis }: WeightWords = {}) =>
    [DAY_COPY.fieldLabel(kind ? `${name}, ${kind}` : name, unit), basis].filter(Boolean).join(', '),
  header: (a: string, b: string) => `Weights, left to right: ${a}, then ${b}`,
  /** One weight in a ✓'s announcement: "vest 20 pounds", "25 pounds each hand". */
  value: (value: string, { kind, basis }: WeightWords = {}) =>
    [kind, value, basis].filter(Boolean).join(' '),
  /** Where an untouched weight came from, said with its own number: a row can hold two. */
  prescribed: (value: string) => `${value} as prescribed`,
  last: (value: string) => `${value} as last time`,
  copied: (value: string, n: number) => `${value} ${DAY_COPY.copiedFrom(n)}`,
  bodyweight: 'bodyweight',
  /** An added column left empty, beside another weight. Alone, it is `DAY_COPY.noWeight`. */
  noKind: (kind: string) => `no ${kind}`,
  /**
   * After a weight column is added while some sets are logged. It names those sets, never a range
   * that takes in one still to do, and asks for **this** weight: the first may be logged already.
   */
  late: (sets: readonly number[]) => {
    const which = formatList(sets.map(String));
    return plural(sets.length, {
      one: `Set ${which} is already logged and stays logged. If it had this weight too, type it in that set’s new field.`,
      other: `Sets ${which} are already logged and stay logged. If they had this weight too, type it in each set’s new field.`,
    });
  },
} as const;
