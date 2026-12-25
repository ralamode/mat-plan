import {
  collapseWhitespace,
  quantityText,
  FREE_TEXT_NOTE_MAX,
  hasStarted,
  LOGGABLE_DIMENSION_LABELS,
  MAX_DAY_SLOTS,
  MAX_HOUSEHOLD_ITEMS,
  MAX_PROGRAM_WORKOUTS,
  MAX_WORKOUT_ITEMS,
  MONDAY_FIRST,
  MAX_SETS_PER_MOVEMENT,
  PROGRAM_REFUSAL,
  SLOT_LABEL_MAX,
  TRACKING_TYPE_FIELDS,
  UNIT_LABELS,
  type CHECK_WEIGHTS,
  type ProgramRefusal,
  type ProgramView,
  type TrackingType,
  type Unit,
  type UnitDimension,
  type Weekday,
} from '@mat-plan/shared';

import {
  AMEND_COPY,
  HOME_LINK,
  itemCountText,
  OPTIONAL_LABEL,
  PROGRAMS_LABEL,
  SAVE_FAILED,
} from '@/lib/constants';
import { formatDayShort, lastDayText, onDayText, unbrokenDay, weekdayName } from '@/lib/date';
import { formatValueUnit } from '@/lib/entries/format-value-unit';
import { shortDate } from '@/lib/entries/last-time';
import { APP_LOCALE } from '@/lib/i18n/locale';
import { formatList, plural, quote } from '@/lib/i18n/plural';

/**
 * The program builder's words, and the small rules that pick between them (FAM-1 lane B). Pure, so
 * each sentence is tested without rendering a screen. The wording is the accepted prototype's
 * (`docs/prototypes/beta-0/index.html`: `vPrograms`, `vProgram`, `usedBy`, `usedOn`, `provText`).
 */
export const BUILDER_COPY = {
  /** The rail's word too, so it lives in `lib/constants.ts` (see `PROGRAMS_LABEL`). */
  programs: PROGRAMS_LABEL,
  /** Home's way in (7b-i): the chevron says navigation, as Settings' row does (`SETTINGS_COPY.navLink`). */
  programsNavLink: `${PROGRAMS_LABEL} ›`,
  /** The program page's document title: never the program's name (PROF-1 D8). */
  programTitle: 'Program',
  home: HOME_LINK,
  backToPrograms: '← Programs',
  noPrograms: 'No programs yet.',
  noOneYet: 'No one yet',
  createProgram: '+ Create a program',
  createProgramForm: 'Create a program',
  create: 'Create',
  creating: 'Creating…',
  /** The app's one Cancel word (`AMEND_COPY.cancel`), also `SheetFormFooter`'s default. */
  cancel: AMEND_COPY.cancel,
  programName: 'Program name',
  programNamePlaceholder: 'e.g. Morning program',
  /**
   * Said before Create, where the permanence starts (7b plan, §Caps). True since H7 (a): the app
   * cannot delete a program, and the notice says how to ask for one to be removed (runbook "Remove
   * one program, workout or typed item on request").
   */
  createHint:
    'A program can be renamed but not deleted in the app. To have one removed, ask (see the privacy notice).',
  severalPrograms: 'A person can be on several programs.',
  rename: 'Rename',
  save: 'Save',
  /** The program page's status bar, until a message: every change there saves as it is made. */
  savesAsYouGo: 'Changes save as you make them.',
  renamed: 'Program renamed',
  whosOnIt: 'Who’s on it',
  noOneOnIt: 'No one yet.',
  takeOff: 'Take off',
  takingOff: 'Taking off…',
  /** A Take off answered `not_found`: the page is stale, as Put on's `PUT_ON_COPY.stale` says. */
  takeOffStale:
    'This program changed somewhere else. It now shows the latest; no one was taken off.',
  workouts: 'Workouts',
  noWorkouts: 'No workouts yet.',
  newWorkout: '+ New workout',
  week: 'Week',
  restDay: 'Rest day',
  optional: OPTIONAL_LABEL,
} as const;

/**
 * Text typed the way the schemas store it: runs of whitespace (a pasted tab or line break
 * included) become one space, and the ends are trimmed. The contract refuses a control character
 * and a line break, so a pasted tab would otherwise come back `invalid` under text that looks fine.
 */
export const cleanName = (raw: string) => collapseWhitespace(raw).trim();

/** A pending button's class; defined in `components/ui/pending-class.ts`, re-exported for the builder. */
export { PENDING_CLASS } from '@/components/ui/pending-class';

/** What a refused name write says, under the field. */
export function nameRefusal(reason: ProgramRefusal): string {
  switch (reason) {
    case PROGRAM_REFUSAL.name_taken:
      return 'A program with this name already exists.';
    case PROGRAM_REFUSAL.invalid:
      return 'Give the program a name.';
    case PROGRAM_REFUSAL.not_found:
      return 'This program no longer exists.';
    default:
      return SAVE_FAILED;
  }
}

/**
 * The line under a program's name. **Everyone on `athletes` counts**, an athlete whose last day is
 * today included: they are on it through today, so an edit now still changes their day.
 */
export function usedByText(athletes: readonly string[]): string {
  if (athletes.length === 0) return 'No one is on this yet. Changes affect no one.';
  const who =
    athletes.length === 1 ? athletes[0] : athletes.length === 2 ? 'both' : `all ${athletes.length}`;
  return `Used by ${formatList(athletes)}. Changes apply to ${who}.`;
}

/**
 * Accessible names that name their subject, so a screen reader's list of buttons tells them
 * apart. The visible word is a prefix of each (WCAG 2.5.3, as `changeLabel` in `lib/constants`).
 */
export const renameLabel = (program: string) => `${BUILDER_COPY.rename} ${program}`;
export const takeOffLabel = (athlete: string) => `${BUILDER_COPY.takeOff} ${athlete}`;
export const takingOffLabel = (athlete: string) => `${BUILDER_COPY.takingOff} ${athlete}`;

/** A start after today, "starts Fri, Nov 20": the program page's athlete line and Home's tile. */
export const startsText = (day: string) => `starts ${unbrokenDay(day)}`;

/** An athlete's line on the program page: "since Mon, Nov 9 · last day today · also on Stretching". */
export function athleteHint(athlete: ProgramView['athletes'][number], today: string): string {
  const parts = [
    hasStarted(athlete, today) ? `since ${unbrokenDay(athlete.since)}` : startsText(athlete.since),
  ];
  if (athlete.lastDay) parts.push(lastDayText(athlete.lastDay, today));
  if (athlete.alsoOn.length) parts.push(`also on ${formatList(athlete.alsoOn)}`);
  return parts.join(' · ');
}

/**
 * What Take off says once it worked, from its answer (C15): `started` is a last day (today). Without
 * one the start was removed, which is true both for a start not begun and for one begun today with
 * nothing logged, so the line says only that they are off (roadmap thread, 2026-11-19). A started
 * one says how to undo it: a Put on before midnight reopens the same stretch.
 */
export function takenOffText(athlete: string, program: string, started: boolean): string {
  return started
    ? `${athlete} comes off ${program} after today. Until midnight, putting them back on undoes this. What they’ve logged stays.`
    : `${athlete} is off ${program}.`;
}

export function takeOffFailedText(athlete: string): string {
  return `Couldn’t take ${athlete} off. Try again.`;
}

/** "6 items · Used Mon, Tue" or "… · Not on any day yet". */
export function workoutSummary(itemCount: number, usedOn: readonly number[]): string {
  const items = itemCountText(itemCount);
  const days = usedOn.length
    ? `Used ${formatList(
        usedOn.map((k) => weekdayName(k, 'short')),
        APP_LOCALE,
        'unit',
      )}`
    : 'Not on any day yet';
  return `${items} · ${days}`;
}

/** Where a copied workout came from: the program's name as it was on the day of the copy. */
export function copiedFromText(from: { programName: string; on: string }): string {
  return `Copied from ${from.programName} · ${formatDayShort(from.on)}`;
}

/** The link control's words, which the intro line names too. */
const LINK_NEXT = 'Superset with next';

/** The workout editor's words (FAM-1 step 8; the prototype's `vWorkout`). */
export const EDITOR_COPY = {
  backToProgram: '← Program',
  editWorkout: 'Edit workout',
  newWorkout: 'New workout',
  workoutName: 'Name',
  workoutNamePlaceholder: 'e.g. Heavy A',
  description: 'Description',
  items: 'Items',
  noItems: 'No items yet.',
  checkHint: 'Checked off in one tap.',
  sets: 'Sets',
  reps: 'Reps',
  unit: 'Unit',
  chooseUnit: 'Choose…',
  instructions: 'Instructions',
  instructionsHint: 'Shown with the item, every time.',
  // Counts live only in the number boxes (maintainer, 2026-12-06): a count written here goes
  // stale when the boxes change. "Here" rather than "above": the hint is read as the field's
  // description, with no layout to point at.
  instructionsSetsRepsHint:
    'Shown with the item, every time. No set or rep counts here; for a split, write “half the sets”.',
  instructionsSetsHint:
    'Shown with the item, every time. No set counts here; for a split, write “half the sets”.',
  rest: 'Rest',
  restPlaceholder: 'e.g. 90 s after each round',
  supersetIntro: `A superset is items done back to back. Tap “${LINK_NEXT}” under an item; add a third the same way.`,
  linkNext: LINK_NEXT,
  unlinkNext: 'Unlink from next',
  up: 'Up',
  down: 'Down',
  remove: 'Remove',
  save: 'Save workout',
  discardQuestion: 'Discard your changes to this workout?',
  discard: 'Discard',
  keepEditing: 'Keep editing',
  alreadyFirst: 'Already first.',
  alreadyLast: 'Already last.',
  nameTaken: 'A workout with this name is already in this program.',
} as const;

/** The instructions field's hint: it names the counts the card's own boxes hold, and no others. */
export function instructionsHint(fields: { readonly sets: boolean; readonly reps: boolean }) {
  if (fields.sets && fields.reps) return EDITOR_COPY.instructionsSetsRepsHint;
  if (fields.sets) return EDITOR_COPY.instructionsSetsHint;
  return EDITOR_COPY.instructionsHint;
}

/** The program page's bar after a workout's Save, once the editor has gone (`arrival.ts`). */
export const workoutSavedText = (workout: string) => `${workout} saved.`;
/** The workout editor's back link: its accessible name; the visible text is "← {program}". */
export const backToLabel = (program: string) => `Back to ${program}`;

export type MoveDirection = 'up' | 'down';

/** A field's refusal, under it. Each names its field, so two on one card can be told apart. */
export const EDITOR_ERRORS = {
  name: 'Give the workout a name, then Save.',
  sets: `Sets: a whole number from 1 to ${MAX_SETS_PER_MOVEMENT}.`,
  reps: 'Reps: a whole number, or leave it blank.',
  value: (label: string) => `${label}: a number like 22.5, or leave it blank.`,
  ceiling: (label: string, ceiling: number, unit: Unit) =>
    `${label}: at most ${formatValueUnit(ceiling, unit)}.`,
  unit: (label: string) => `${label}: choose a unit.`,
  tooLong: `At most ${FREE_TEXT_NOTE_MAX} characters.`,
  rest: `Rest: at most ${SLOT_LABEL_MAX} characters.`,
} as const;

/** The words a type's quantity field is called by, where the type does not fix its unit. */
const QUANTITY_WORDS: Partial<Record<TrackingType, string>> = {
  weight_reps: 'Weight',
  distance: 'Distance',
  count: 'Target',
};

/**
 * What a card's quantity field is called, or `null` for a type with no quantity
 * (`TRACKING_TYPE_FIELDS[type].slot`). A fixed unit names its own field: "Minutes", "Seconds".
 */
export function quantityLabel(type: TrackingType): string | null {
  const { slot, unit } = TRACKING_TYPE_FIELDS[type];
  if (!slot) return null;
  return unit ? UNIT_LABELS[unit] : (QUANTITY_WORDS[type] ?? null);
}

/** The unit select's group names: the shared ones, plus a count. */
export const UNIT_GROUP_LABELS: Partial<Record<UnitDimension, string>> = {
  ...LOGGABLE_DIMENSION_LABELS,
  count: 'Count',
};

/** Names that tell a card's buttons apart; the visible word comes first (WCAG 2.5.3). */
export const moveLabel = (direction: MoveDirection, item: string) =>
  `${EDITOR_COPY[direction]}: ${item}`;
export const removeLabel = (item: string) => `${EDITOR_COPY.remove} ${item}`;

/** A superset's letter, read out: "A1" is "Superset A, item 1". */
export function supersetSpoken(label: string): string {
  const letter = supersetLetterOf(label);
  return `Superset ${letter}, item ${label.slice(letter.length)}`;
}

/** What a move or a remove did to the supersets, for the status line. */
export type SupersetChange = { ended: number; left: readonly string[]; droppedRests: number };

function supersetChangeText({ ended, left, droppedRests }: SupersetChange): string {
  const parts: string[] = [];
  if (ended) {
    parts.push(plural(ended, { one: 'A superset ended.', other: `${ended} supersets ended.` }));
  }
  if (left.length) {
    parts.push(`${formatList(left)} left ${left.length === 1 ? 'its' : 'their'} superset.`);
  }
  if (droppedRests) {
    parts.push(
      plural(droppedRests, { one: 'Its rest is gone.', other: `${droppedRests} rests are gone.` }),
    );
  }
  return parts.join(' ');
}

export function movedText(item: string, direction: MoveDirection, change: SupersetChange): string {
  return [`${item} moved ${direction}.`, supersetChangeText(change)].filter(Boolean).join(' ');
}

export function removedText(item: string, change: SupersetChange): string {
  return [`${item} removed. Cancel undoes all changes.`, supersetChangeText(change)]
    .filter(Boolean)
    .join(' ');
}

/** A unit changed under a typed number: say what the number now means. */
export function unitChangedText(item: string, value: number, from: Unit, to: Unit): string {
  return `${item}: now ${quantityText(value, to)} (was ${quantityText(value, from)}).`;
}

/** The save bar after a refused Save. No count, so it stays true as fields are fixed. */
export function fieldsToFixText(count: number): string {
  return count === 1
    ? 'One field needs fixing before saving.'
    : `${count} fields need fixing before saving.`;
}

/**
 * What a refused Save says in the save bar. `name_taken` is said under the name as well.
 * `check_weights` never reaches here from the editor, which shows its notes instead (chunk 9 plan,
 * P8); any other caller reads it as a failed save.
 */
export function saveRefusal(reason: ProgramRefusal | typeof CHECK_WEIGHTS): string {
  switch (reason) {
    case PROGRAM_REFUSAL.name_taken:
      return EDITOR_COPY.nameTaken;
    case PROGRAM_REFUSAL.invalid:
      return 'Couldn’t save: part of this workout wasn’t accepted. Check it and try again.';
    case PROGRAM_REFUSAL.not_found:
      return 'This workout no longer exists.';
    // A new workout in a program at `MAX_PROGRAM_WORKOUTS` (C35): the stop is at "+ New workout",
    // so this is a race or a typed URL (7b-ii, plan §Caps). An edit is never capped.
    case PROGRAM_REFUSAL.limit_reached:
      return `${PROGRAM_FULL} This one wasn’t saved.`;
    default:
      return SAVE_FAILED;
  }
}

/**
 * The link control's visible words: joining two supersets says so before the tap (a merge can drop
 * a rest); otherwise "Superset with next" or "Unlink from next". Never the item's name, which may
 * be 100 characters at 360px; the next card's heading is right below it.
 */
export function linkText(link: {
  linked: boolean;
  joins: readonly [string, string] | null;
}): string {
  if (link.linked) return EDITOR_COPY.unlinkNext;
  return link.joins ? `Join supersets ${link.joins[0]} and ${link.joins[1]}` : EDITOR_COPY.linkNext;
}

/**
 * The control's accessible name: its visible words first (WCAG 2.5.3), then the two items it
 * joins, this card's own first, as the card's other buttons name their own item.
 */
export const linkLabel = (visible: string, item: string, next: string) =>
  `${visible}: ${item} and ${next}`;

/** A superset's letter from its label: "A2" is "A", "AA1" is "AA". */
export const supersetLetterOf = (label: string) => label.replace(/\d+$/, '');

/** A rest a link or unlink removed, said one way. */
const restRemovedText = (rest: string) => `Rest “${rest}” removed.`;

/** A rest field's name, told apart from the others by its superset's letter. */
export const restForLabel = (letter: string) => `of superset ${letter}`;

/**
 * What a link did, for the status line: by superset letter, never by item names, so it stays
 * within two lines in the save bar. A join names the rest it removed; the one kept is in the field.
 */
export function linkedText(link: {
  letter: string;
  joined: 'pair' | 'one' | 'groups';
  size: number;
  from: readonly [string, string] | null;
  dropped: string | null;
}): string {
  // A new pair: its rest field is on its last card, which may be off-screen.
  if (link.joined === 'pair')
    return `Linked: superset ${link.letter}. Its rest is on its last item.`;
  if (link.joined === 'one') return `Linked: superset ${link.letter} now has ${link.size} items.`;
  const done = `Supersets ${link.from![0]} and ${link.from![1]} are now ${link.letter}.`;
  return link.dropped ? `${done} ${restRemovedText(link.dropped)}` : done;
}

/** What an unlink did: the superset ended, lost an item, or became two. By letter. */
export function unlinkedText(unlink: {
  letter: string;
  ended: boolean;
  /** The size of the one side still a superset, or `null` when both are. */
  size: number | null;
  droppedRest: string | null;
}): string {
  if (unlink.ended) {
    const done = `Unlinked: superset ${unlink.letter} ended.`;
    return unlink.droppedRest ? `${done} ${restRemovedText(unlink.droppedRest)}` : done;
  }
  return unlink.size === null
    ? `Unlinked: superset ${unlink.letter} is now two.`
    : `Unlinked: superset ${unlink.letter} now has ${unlink.size} items.`;
}

/** The opposite tap, straight after: everything is as it was before the first. */
export function undoneText(linked: boolean): string {
  return linked ? 'Linked again: as it was.' : 'Unlinked again: as it was.';
}

/** The item picker's words (FAM-1 step 9; the prototype's `vPicker2`). */
const HOUSEHOLD_FULL = `Your group has the most custom items it can keep (${MAX_HOUSEHOLD_ITEMS})`;
export const ITEM_PICKER_COPY = {
  title: 'Add items',
  open: '+ Add items',
  newItem: '+ New item',
  noMatch: 'No item matches. Make it a new item with the button above.',
  /** `noMatch` at the household cap: the cap line beside it says why no new item can be made. */
  noMatchAtCap: 'No item matches.',
  searchLabel: 'Search items',
  /** Not the label's words, which the box cuts at 320px with 200 % text. */
  searchPlaceholder: 'Search',
  /** An empty name. A name with nothing to tell it apart is the contract's own refusal (C8). */
  giveAName: 'Give the item a name.',
  pickToAdd: 'Pick items to add',
  /** The shared picker's tag reads "already in {this}". */
  alreadyIn: 'this workout',
  formTitle: 'New item',
  name: 'Name',
  namePlaceholder: 'e.g. Bear crawl',
  tracks: 'What it tracks',
  chooseType: 'Choose…',
  chooseTypeFirst: 'Choose what it tracks.',
  create: 'Create',
  creating: 'Creating…',
  failed: 'Couldn’t create it. Try again.',
  refused: 'That name wasn’t accepted. Check it and try again.',
  /**
   * The household holds `MAX_HOUSEHOLD_ITEMS` of its own (C35; 7b-ii, plan §Caps), said before any
   * typing; a name that is already an item still selects it (never capped, contract invariant 30).
   */
  householdFull: `${HOUSEHOLD_FULL}. Pick one from the list instead.`,
  /** `newItem` refused `limit_reached`: a race the stop above did not see. */
  full: `${HOUSEHOLD_FULL}, so this one wasn’t made. Pick one from the list instead.`,
  /**
   * P8's footer, "N picked · View" (BETA1-G1 chunk 0 PR 9): the count, the control that opens the
   * picked list, and its name for a screen reader, which hears the count with it.
   */
  pickedCount: (n: number) => `${n} picked`,
  view: 'View',
  viewLabel: (n: number) =>
    plural(n, { one: 'View the one picked', other: `View the ${n} picked` }),
} as const;

/** "New item: “Bear Crawl”", or the plain "+ New item" for an empty search. */
export const newItemLabel = (typed: string) =>
  typed ? `New item: ${quote(typed)}` : ITEM_PICKER_COPY.newItem;

/** The Add button, with the count. */
export const addItemsText = (n: number) => `Add ${itemCountText(n)}`;

/** The picked items, in the order they were picked, above the Add button. */
export const pickedText = (names: readonly string[]) =>
  `${ITEM_PICKER_COPY.pickedCount(names.length)}: ${formatList(names)}`;

/** Why a tap selected nothing: the workout is full. */
export const capText = (max: number) => `A workout holds at most ${max} items.`;
/** Under the editor's "+ Add items", and what a tap on it says, once the workout is full (7b-ii). */
export const workoutFullText = `This workout is full: a workout holds at most ${MAX_WORKOUT_ITEMS} items.`;

/**
 * The caps the program page stops at (FAM-1 7b-i, plan §Caps). Each says "is full … holds at most
 * N", from the shared consts, and offers no delete, because none exists.
 */
export const programIsFull = (workouts: number) => workouts >= MAX_PROGRAM_WORKOUTS;
const PROGRAM_FULL = `This program is full: a program holds at most ${MAX_PROGRAM_WORKOUTS} workouts.`;
/** Under "+ New workout", once the program holds `MAX_PROGRAM_WORKOUTS`. */
export const programFullText = `${PROGRAM_FULL} To add one, change a workout that’s not on any day, or create another program.`;
export const dayIsFull = (slots: number) => slots >= MAX_DAY_SLOTS;
/** Under a full day's header, and what its "+ Add" says when tapped. */
export const dayFullText = (day: number) =>
  `${weekdayName(day)} is full: a day holds at most ${MAX_DAY_SLOTS} workouts.`;
/** Days ticked for a copy that filled while the dialog was open, so were left out; '' for none. */
export const skippedFullText = (days: readonly number[]) =>
  days.length
    ? `${formatList(days.map((day) => weekdayName(day)))} ${days.length > 1 ? 'were' : 'was'} full, so skipped.`
    : '';
/** A full day's checkbox, as "has it" is named. */
export const dayFullLabel = (day: number) => `${weekdayName(day)}, ${WEEK_COPY.full}`;

/** What each type logs, shown under the type chooser once one is picked. */
export const TRACKING_TYPE_EXAMPLES: Record<TrackingType, string> = {
  check: 'Done or not done.',
  count: 'One number in a unit, like a 10 lb vest or 20 reps.',
  reps: 'Sets of reps, like 3 × 10.',
  weight_reps: 'Sets of reps at a weight, like 3 × 8 at 20 lb.',
  duration: 'One length of time, like 5 min.',
  time_sets: 'Sets of a time, like 3 × 30 s.',
  distance: 'Sets of a distance, like 1 × 400 m.',
};

/**
 * The permanence warning (the single picker's, `asTypedHint`, made true for the builder): an item
 * is the household's, it cannot be deleted, its type is set once (plan D25), and it can be renamed in Group settings
 * (`MOV-1`).
 */
export const newItemWarning = (name: string) =>
  `Adds ${name ? quote(name) : 'this item'} for everyone in your group. Check the spelling and what it tracks. It can’t be deleted, and what it tracks can’t be changed. You can rename it in Group settings.`;

/** The form's Create, when the name is already an item: it selects that one instead. */
export const selectExistingText = (name: string) => `Select ${name}`;
export const alreadyListedText = (name: string, type: string) =>
  `Already in the list as ${name} (${type}).`;
/** Made by this Create, or by an earlier one of the same form that got no answer. */
export const createdText = (name: string) => `${name} created and selected.`;
/** A name that already existed, and is in the screen's list. */
export const existedText = (name: string, type: string) =>
  `${name} is in the list (${type}). Selected.`;
/**
 * The server answered an item the screen's list did not have (`existed`, not listed): another
 * parent made it first, or a library row added after the list was read. "Is in the list" would
 * be false, and the type the person chose was not used, so this says what happened (7a-ii trust
 * lens; maintainer, 2026-11-17).
 */
export const existedUnlistedText = (name: string, type: string) =>
  `${name} already exists (${type}), so nothing new was made. Selected.`;
export const addedText = (n: number) => `${itemCountText(n)} added.`;

/** A row ticked from the search's Enter, where no row has focus to say so. */
export const selectedText = (name: string) => `${name} selected.`;

/** What a refused new item says: a name refusal under the field, anything else in the footer. */
export function newItemRefusal(reason: ProgramRefusal): {
  field: string | null;
  footer: string | null;
} {
  if (reason === PROGRAM_REFUSAL.invalid) return { field: ITEM_PICKER_COPY.refused, footer: null };
  if (reason === PROGRAM_REFUSAL.limit_reached)
    return { field: null, footer: ITEM_PICKER_COPY.full };
  return { field: null, footer: ITEM_PICKER_COPY.failed };
}

/** Made or found, but not ticked: the workout is full. */
export const notTickedText = (name: string) =>
  `${name} is in the list, not ticked. ${capText(MAX_WORKOUT_ITEMS)}`;

/** The week editor's words (FAM-1 step 10; the prototype's Week section). */
export const WEEK_COPY = {
  intro: 'Each day runs its workouts in this order. A day with none is a rest day.',
  today: 'today',
  add: '+ Add',
  workout: 'Workout',
  chooseWorkout: 'Choose a workout',
  label: 'Label',
  labelHint: 'Shown above the workout on the day. It doesn’t change the order; use ↑ ↓.',
  days: 'Days',
  hasIt: 'has it',
  /** A day at `MAX_DAY_SLOTS`, in the days fieldset. */
  full: 'full',
  oncePerDay: 'A workout runs at most once a day; days that already have it are skipped.',
  pickADay: 'Pick at least one day that doesn’t have it yet.',
  addButton: 'Add',
  undo: 'Undo',
  addLabel: '+ Label',
  editLabel: 'Edit label',
  noWorkouts: 'Make a workout first, then add it to days.',
  stale:
    'This week was changed somewhere else. It now shows the latest; your last change wasn’t saved.',
  labelPlaceholder: 'e.g. Morning',
  labelInvalid: 'A label is one line of plain text.',
  failed: 'Couldn’t save that change. The week is back as it was. Try again.',
} as const;

/** "Heavy A (already on Monday)": an option already on the day the form opened from. */
export const alreadyOnText = (workout: string, day: number) =>
  `${workout} (already on ${weekdayName(day)})`;

/** "Add a workout on Monday". */
export const addOnLabel = (day: number) => `Add a workout on ${weekdayName(day)}`;
export const moveOnLabel = (direction: MoveDirection, workout: string, day: number) =>
  `Move ${workout} ${direction} on ${weekdayName(day)}`;
export const removeFromLabel = (workout: string, day: number) =>
  `Remove ${workout} from ${weekdayName(day)}`;

/** "Heavy A added on Mon, Wed and Fri. Already on Tue, so skipped." */
export function addedOnText(workout: string, added: readonly number[], skipped: readonly number[]) {
  // Monday first, whatever order the days were ticked in.
  const short = (days: readonly number[]) =>
    formatList(
      [...days]
        .sort((a, b) => MONDAY_FIRST.indexOf(a as Weekday) - MONDAY_FIRST.indexOf(b as Weekday))
        .map((day) => weekdayName(day, 'short')),
    );
  return [
    added.length ? `${workout} added on ${short(added)}.` : '',
    skipped.length ? `Already on ${short(skipped)}, so skipped.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export const removedFromText = (workout: string, day: number) =>
  `${workout} removed from ${weekdayName(day)}.`;
/** The row left where a removed slot was. */
export const removedRowText = (workout: string) => `${workout} removed`;
export const restoredText = (workout: string, day: number) =>
  `${workout} is back on ${weekdayName(day)}.`;
export const movedOnText = (workout: string, direction: MoveDirection, day: number) =>
  `${workout} moved ${direction} on ${weekdayName(day)}.`;
export const labelSetText = (workout: string, day: number, label: string | null) =>
  label
    ? `${workout} on ${weekdayName(day)} is labelled ${quote(label)}.`
    : `${workout} on ${weekdayName(day)} has no label.`;

/** A refusal that can only mean the page's week is stale: the editor refreshes the page. */
export const isStaleWeek = (reason: ProgramRefusal) =>
  reason === PROGRAM_REFUSAL.once_per_day || reason === PROGRAM_REFUSAL.not_found;

/**
 * What a refused week says: a stale page (the editor never sends a repeat), a full day, or a
 * failure. `limit_reached` names the days of the sent week at or over `MAX_DAY_SLOTS`, Monday
 * first: the editor stops at the cap, so a day at it is the one a race could have pushed past.
 */
export function weekRefusal(reason: ProgramRefusal, sent?: ProgramView['week']): string {
  if (reason === PROGRAM_REFUSAL.limit_reached) {
    const full = sent ? MONDAY_FIRST.filter((day) => dayIsFull(sent[day].length)) : [];
    const days = full.length ? formatList(full.map((day) => weekdayName(day))) : 'A day';
    return `${days} ${full.length > 1 ? 'are' : 'is'} full: a day holds at most ${MAX_DAY_SLOTS} workouts. Nothing was added; the week is back as it was.`;
  }
  return isStaleWeek(reason) ? WEEK_COPY.stale : WEEK_COPY.failed;
}

/** The Undo button's name: the row's words are not linked to it. */
export const undoLabel = (workout: string, day: number) =>
  `Undo: put ${workout} back on ${weekdayName(day)}`;

/** A day that already has the chosen workout, in the days fieldset. */
export const hasItLabel = (day: number) => `${weekdayName(day)}, ${WEEK_COPY.hasIt}`;

/** The Put-on dialog's words (FAM-1 step 10b; the prototype's `openStart`). */
export const PUT_ON_COPY = {
  open: 'Put someone on this program…',
  everyoneOn: 'Everyone in the group is on it.',
  who: 'Who',
  intro: 'This adds a program; their other programs stay.',
  starting: 'Starting',
  onIt: 'on it',
  noProgramYet: 'no program yet',
  /** The Starting fieldset when everyone ticked was taken off today: putting them on reopens it. */
  stayOnNoGap: 'They stay on, with no gap.',
  /** No athlete in the household at all: "Home" is the link. */
  addAthleteBefore: 'Add an athlete from ',
  addAthleteLink: 'Home',
  addAthleteAfter: ' first.',
  pickSomeone: 'Pick someone first',
  start: 'Start',
  startPending: 'Starting…',
  failed: 'Couldn’t start them. Try again.',
  stale: 'This program changed somewhere else. It now shows the latest; no one was started.',
  dayChanged: 'The day has changed since this page loaded. It now shows today; no one was started.',
} as const;

/**
 * `noProgramYet` as a line of its own, capitalised (Home's tile, FAM-1 15 PR 3): the one exported
 * form, so the dialog's "keeps no program yet" and Home's "No program yet" cannot drift apart.
 */
export const NO_PROGRAM_YET_LINE = `${PUT_ON_COPY.noProgramYet.charAt(0).toUpperCase()}${PUT_ON_COPY.noProgramYet.slice(1)}`;

export const putOnTitle = (program: string) => `Put someone on ${program}`;
/**
 * The page was opened from an athlete's not-on-a-program day (the starter's copy, Beta 1 crossing
 * 2): the trigger names them, and their row in the sheet says why they are ticked. "Came here",
 * never "started": the sheet's Start and "Starting:" would read it as already on it (UX P2).
 */
export const putOnNameLabel = (name: string) => `Put ${name} on this program…`;
export const cameFromDayText = () => `${PUT_ON_COPY.noProgramYet} · you came here from their day`;
export const keepsText = (programs: readonly string[]) =>
  programs.length ? `keeps ${formatList(programs)}` : PUT_ON_COPY.noProgramYet;
export const candidateOnLabel = (name: string, hint: string) => `${name}, ${hint}`;
export const startLabel = (count: number, program: string) =>
  count ? `${PUT_ON_COPY.start} ${count} on ${program}` : PUT_ON_COPY.start;
/** The action when everyone ticked was taken off today: nobody starts, they are kept on. */
export const keepLabel = (count: number, program: string) => `Keep ${count} on ${program}`;
/** Above the footer: who is about to start, by name, so the dialog confirms what it will do. */
export const startingNamesText = (names: readonly string[]) =>
  `${PUT_ON_COPY.starting}: ${formatList(names)}`;
/** Mixed ticks: the ones taken off today are kept on, whatever day the others start. */
export const stayOnEitherWayText = (names: readonly string[]) =>
  `${formatList(names)} ${names.length > 1 ? 'stay' : 'stays'} on from today either way.`;
/** Someone new joins a program others are on: the targets are the program's, not per person. */
export const sameTargetsText = (program: string) =>
  `Everyone on ${program} gets the same targets. Check them under ${BUILDER_COPY.workouts} before starting.`;
export const fromText = (when: 'today' | 'tomorrow', day: string) =>
  `${when === 'today' ? 'Today' : 'Tomorrow'}, ${formatDayShort(day)}`;

/**
 * What the chosen start changes, named (the trust lens): the workouts that go on their page that
 * day, or that the day has none and when the first one is. Today also says what was logged stays.
 */
export function startEffectText(
  when: 'today' | 'tomorrow',
  workouts: readonly string[],
  next: { day: string; workouts: readonly string[] } | null,
  /** The start's weekday has a workout but is not one of the picked days (spec P1; UX N2). */
  notTheirDay = false,
): string {
  const day = when === 'today' ? 'Today' : 'Tomorrow';
  const kept = when === 'today' ? ' What they’ve already logged today stays.' : '';
  if (workouts.length) {
    return `${day}: ${formatList(workouts)} ${workouts.length > 1 ? 'go' : 'goes'} on their page.${kept}`;
  }
  const first = next ? ` Their first workout is ${formatDayShort(next.day)}.` : '';
  const none = notTheirDay ? ' isn’t one of their days.' : ': nothing from this program.';
  return `${day}${none}${first}${kept}`;
}

/**
 * Shown when someone NEW ticked keeps another program: where this one goes in their day's order.
 * Since 6d-iii (#641) a Put on places a new row by the household's Programs-list order (D41) and
 * keeps the athlete's own order of the others; someone ticked back on returns to their old place, so
 * this line is not shown for them. The day page's Program order control is 15c's.
 */
export const orderHintText = (program: string) =>
  `On their day page, ${program} goes in by the order of your Programs list. Their other programs keep their order.`;
/** Shown when someone ticked keeps another program and Take off is wired: how to switch instead. */
export const switchHintText = (programs: readonly string[]) =>
  `To switch instead, start tomorrow, then take them off ${formatList(programs)} from that program’s page.`;
export function startedText(
  names: readonly string[],
  program: string,
  from: string,
  today: string,
) {
  // The day page's own phrase for a day (`onDayText`, #517): one wording on both screens.
  return `${formatList(names)} ${names.length > 1 ? 'start' : 'starts'} ${program} ${onDayText(from, today)}.`;
}
/** Someone put back on after a Take off: they never left, whatever the start date (C15). */
export const backOnText = (names: readonly string[], program: string) =>
  `${formatList(names)} ${names.length > 1 ? 'stay' : 'stays'} on ${program}.`;

/** The Copy dialog's words (FAM-1 step 10b; the prototype's `openCopy`). */
export const COPY_COPY = {
  open: 'Copy to…',
  to: 'To',
  chooseProgram: 'Choose a program',
  chooseFirst: 'Choose where to copy it',
  days: 'On which days',
  optional: OPTIONAL_LABEL,
  labelHint: 'Shown above the workout on those days.',
  separate: 'The copy is separate: editing one never changes the other.',
  /** The copy's permanence, as `BUILDER_COPY.createHint` says the program's (H7 (a)). */
  permanent:
    'A copy can’t be deleted in the app. To have one removed, ask (see the privacy notice).',
  copy: 'Copy',
  copying: 'Copying…',
  name: 'Name',
  nameMissing: 'Give the copy a name.',
  nameInvalid: 'A name is one line of plain text.',
  failed: 'Couldn’t copy it. Try again.',
  stale: 'This program changed somewhere else. It now shows the latest; nothing was copied.',
} as const;

/**
 * What a copy refused `limit_reached` says (D13: the refusal carries no cap field, so the words name
 * both causes). Into this program with no day picked, only the program can be full.
 */
export function copyRefusal(
  reason: ProgramRefusal,
  copy: { sameProgram: boolean; dayPicked: boolean; target: string },
): string {
  if (reason !== PROGRAM_REFUSAL.limit_reached) return COPY_COPY.failed;
  if (copy.sameProgram && !copy.dayPicked) {
    return `${PROGRAM_FULL} Nothing was copied. Create another program to copy it into.`;
  }
  // Into another program, it is named: "This program" would read as the page the parent is on.
  const which = copy.sameProgram ? 'This program' : copy.target;
  return `${which} can’t take another workout, or one of those days is full (${MAX_PROGRAM_WORKOUTS} workouts in a program, ${MAX_DAY_SLOTS} on a day).`;
}

/** The trigger's name: the visible words first (WCAG 2.5.3), then which workout. */
export const copyToLabel = (workout: string) => `${COPY_COPY.open} a program: ${workout}`;
export const copyTitle = (workout: string) => `Copy ${workout}`;
export const thisProgramOption = (program: string) => `This program: ${program}`;
/** This program in Copy's To, once it holds `MAX_PROGRAM_WORKOUTS`: a copy here would be refused. */
export const thisProgramFullOption = (program: string) => `${thisProgramOption(program)} (full)`;

export const copyTakenText = (name: string) =>
  `There’s already a ${name} here. Give the copy another name.`;
/** A copy to another program keeps its name; that program already has one. */
export const copyTakenElsewhereText = (program: string, name: string) =>
  `${program} already has a ${name}. Give the copy another name.`;

/** Who sees the copy: the people on the target program. */
export const targetPeopleText = (program: string, people: readonly string[]) =>
  people.length
    ? `On ${program}: ${formatList(people)}. They’ll see it on the days you pick.`
    : `No one is on ${program} yet.`;
/** An athlete on both programs who already does this workout on a picked day. */
export const doubleText = (
  athlete: string,
  workout: string,
  days: readonly number[],
  program: string,
) =>
  `${athlete} already does ${workout} on ${formatList(days.map((d) => weekdayName(d, 'short')))} (${program}).`;
export const putOnInsteadText = (program: string) =>
  `If you want someone to get every change to ${program}, put them on it instead: they get its whole week, and every later change.`;

export function copiedText(
  workout: string,
  target: string,
  days: readonly number[],
  sameProgram: boolean,
): string {
  const on = days.length ? `, on ${formatList(days.map((d) => weekdayName(d, 'short')))}` : '';
  return sameProgram
    ? `${workout} added${on}.`
    : `${workout} copied to ${target}${on}. Editing one won’t change the other.`;
}

/**
 * A loaded number the card cannot hold (FAM-1 editor): what it was, and what to do. Information
 * only; the field stays empty for a person to type (plan D27).
 */
export function droppedText(was: { value: number; unit: Unit }, fixedUnit: Unit | null): string {
  const unit = (u: Unit) => (UNIT_LABELS[u] ?? u).toLowerCase();
  const saved = `This was saved as ${was.value} ${unit(was.unit)}`;
  return fixedUnit
    ? `${saved}, which this item can’t hold. Enter it in ${unit(fixedUnit)}.`
    : `${saved}. Choose a unit and enter it again.`;
}

// ── A prescribed weight far above an athlete's last (chunk 9 plan P8) ─────────────────────────────

/** A number and its unit, never split across two lines: "200\u00a0lb" (the editor's `quantityText`). */
export const unbrokenQuantity = (value: number, unit: Unit) =>
  quantityText(value, unit).replace(' ', '\u00a0');

/** The far-weight note's fixed words and the save bar's line after a save that asked (P8). */
export const FAR_WEIGHT_COPY = {
  /**
   * The same words as the day page's far weigh-in note (`WEIGH_IN_COPY.fixNumber`), written here
   * because no lane imports another lane's file (`test/lane-imports.test.ts`).
   */
  fixNumber: 'Fix the number',
  everyone: 'Everyone on this program gets this number.',
  pressSaveToFinish: 'Not saved yet. Press Save to finish.',
} as const;

/** The note's first line: "Check the number: 200 lb is far above:". */
export const checkWeightText = (value: number, unit: Unit) =>
  `Check the number: ${unbrokenQuantity(value, unit)} is far above:`;

/**
 * One athlete's line: "Athlete One’s last, 25 lb on Dec 22". In another unit, their weight first
 * and the prescribed unit's in brackets: "10 kg (22 lb)". The machine converts only to show; it
 * never changes the number typed.
 */
export function farLastText(
  athlete: {
    name: string;
    last: { value: number; unit: Unit; day: string; inTargetUnit?: number };
  },
  targetUnit: Unit,
  today: string,
): string {
  const { last } = athlete;
  const converted =
    last.inTargetUnit !== undefined && last.unit !== targetUnit
      ? ` (${unbrokenQuantity(last.inTargetUnit, targetUnit)})`
      : '';
  return `${athlete.name}’s last, ${unbrokenQuantity(last.value, last.unit)}${converted} on ${shortDate(today, last.day)}`;
}

/** Who had nothing to compare with: "Nothing to compare with yet: Athlete Two." */
export const noHistoryText = (names: readonly string[]) =>
  `Nothing to compare with yet: ${formatList(names)}.`;

/** "Keep 200 lb": the note's second button. */
export const keepWeightText = (value: number, unit: Unit) =>
  `Keep ${unbrokenQuantity(value, unit)}`;

/** A note's button with its item, the visible words first (WCAG 2.5.3): "Fix the number for DB bench press". */
export const forItemLabel = (visible: string, item: string) => `${visible} for ${item}`;

/** The save bar while notes are open: "Not saved yet. 2 weights to check." */
export const weightsToCheckText = (open: number) =>
  plural(open, {
    one: 'Not saved yet. 1 weight to check.',
    other: `Not saved yet. ${open} weights to check.`,
  });

/** The weight check before anyone starts (chunk 9 plan P9): its title, headings and buttons. */
export const WEIGHTS_CHECK_COPY = {
  title: 'Check these weights',
  /** Said, and shown first, when a second answer differs from what was kept. */
  changedSince: 'The weights changed. Check them again.',
  /** Beside a weight that is new or different since the last list. */
  changed: 'Changed',
  farHeading: 'Far above their last',
  noneHeading: 'Nothing to compare with yet',
  noneIntro: 'There is no logged weight to compare. Is each number right for them?',
  noneFar: 'No logged weights to compare these with. Check each number yourself.',
  toChange:
    'To change a weight, close this and open its workout. What you picked here is kept. Everyone on the program gets the new number.',
  /** The tick box after the list: "tick", since "check" here means reading the weights. */
  confirm: 'I’ve checked these weights',
  /** In the footer, always, ticked or not: it must never appear or go, which would move the buttons. */
  tickFirst: 'To start, tick the box under the list.',
  goBack: 'Go back',
  startWith: 'Start with these weights',
  tooMany: 'Too many weights to start at once. Go back and pick fewer athletes.',
} as const;

/** "Athlete One and Athlete Two haven’t started yet." Someone kept on from today is not named. */
export const notStartedText = (names: readonly string[]) =>
  names.length
    ? plural(names.length, {
        one: `${formatList(names)} hasn’t started yet.`,
        other: `${formatList(names)} haven’t started yet.`,
      })
    : 'Nobody has started yet.';

/** "Lower A · Bench press": which workout to open to change it. */
export const itemInWorkoutText = (workout: string, item: string) => `${workout} · ${item}`;

/** "Bench press, 200 lb", the number and its unit never split. */
export const itemWeightText = (item: string, value: number, unit: Unit) =>
  `${item}, ${unbrokenQuantity(value, unit)}`;

/** Under "Nothing to compare with yet" when every weight there names the same athletes. */
export const noneForAllText = (names: readonly string[]) =>
  plural(names.length, {
    one: `${formatList(names)} has no logged weight to compare. Is each number right for them?`,
    other: `${formatList(names)} have no logged weight to compare. Is each number right for them?`,
  });

/**
 * The line above "Start with these weights": how many weights are far, over whose last, and how
 * many have nothing to compare with. A second athlete is a count, never a list: the names are in
 * the body, and this line stays in view.
 */
export function weightsSummaryText(farAthletes: readonly string[], far: number, none: number) {
  if (!far) return WEIGHTS_CHECK_COPY.noneFar;
  const whose =
    farAthletes.length === 1
      ? `${farAthletes[0]}’s last`
      : `what ${farAthletes.length} athletes last lifted`;
  const farText = plural(far, {
    one: `1 weight is far above ${whose}.`,
    other: `${far} weights are far above ${whose}.`,
  });
  if (!none) return farText;
  const noneText = plural(none, {
    one: '1 has nothing to compare with.',
    other: `${none} have nothing to compare with.`,
  });
  return `${farText} ${noneText}`;
}
