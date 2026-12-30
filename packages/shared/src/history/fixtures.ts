import { addDays } from '../day';
import { deepFreeze } from '../program/fixtures/build';
import { todayTwoPrograms } from '../program/fixtures';
import { fixtureIds } from '../program/fixtures/ids';
import type { DayPlan } from '../program/day-shapes';
import type { DeletedRecords, HistoryPage, LastTime, LastTimeDetail, LoggedRecord } from './shapes';
import type {
  AddForgottenSetsResult,
  AmendActivityResult,
  AmendUnplannedSetResult,
  HideEntriesResult,
  LogActivityResult,
  LogUnplannedSetResult,
  RemoveItemNoteResult,
  RestoreHiddenResult,
  SetItemNoteResult,
} from './writes';

/**
 * **History's named fixtures** (`@mat-plan/shared/history/fixtures`). **All invented,** in the fixture
 * world of `../program/fixtures`: Athlete One is `a1`, today is Saturday 2026-11-14. Deep-frozen. Each
 * is its own story, so two of them do not describe one athlete's same days.
 */

const ONE = fixtureIds.athlete('a1');
const TWO = fixtureIds.athlete('a2');
const GOBLET = fixtureIds.item('goblet');
const PLANK = fixtureIds.item('plank');
const PUSHUPS = fixtureIds.item('pushups');
const TODAY = '2026-11-14';
const back = (days: number) => addDays(TODAY, -days);
/** A saved time on a day, to the microsecond. `n` keeps two of one day apart. */
const at = (days: number, n = 1) => `${back(days)}T22:15:0${n}.000417Z`;
const ENTRY = fixtureIds.entry(8001);
const SESSION = fixtureIds.session(1);

/** Every kind of card, with a workout and that day's extras sharing one day. */
export const historyPageFirst: HistoryPage = deepFreeze({
  profilePublicId: ONE,
  cards: [
    { kind: 'activity', publicId: ENTRY, day: TODAY, activity: 'walk', minutes: null },
    {
      kind: 'workout',
      publicId: fixtureIds.session(4),
      day: back(2),
      name: 'Upper A',
      programName: 'Family program',
      movements: ['Goblet squat', 'Push-ups'],
      sets: { done: 8, of: 9 },
      addedLate: 2,
      hasNote: true,
    },
    {
      kind: 'activity',
      publicId: fixtureIds.entry(8005),
      day: back(2),
      activity: 'practice',
      minutes: 90,
    },
    { kind: 'extras', day: back(2), count: 1, movements: ['Plank'] },
    {
      kind: 'workout',
      publicId: fixtureIds.session(5),
      day: back(5),
      name: null,
      programName: null,
      unplanned: true,
      movements: ['Goblet squat'],
      sets: { done: 3, of: null },
      addedLate: 0,
    },
    // Old: no name was kept, and nothing knows how many sets the day asked for.
    {
      kind: 'workout',
      publicId: SESSION,
      day: back(300),
      name: null,
      programName: null,
      movements: ['Push-ups'],
      sets: { done: 4, of: null },
      addedLate: 0,
    },
  ],
  next: { day: back(300), after: { at: at(300), publicId: SESSION } },
});

const [firstWorkout, ...otherWorkouts] = todayTwoPrograms.workouts;
const [firstItem, ...otherItems] = firstWorkout?.items ?? [];

/**
 * A day four days back as gate 2 reads it: a note on an item, with a set added late; training outside a
 * program; an activity nobody timed; and forgotten sets still open.
 */
export const dayWithGate2Records: DayPlan = deepFreeze({
  ...todayTwoPrograms,
  day: back(4),
  writable: false,
  workouts:
    firstWorkout === undefined || firstItem === undefined
      ? []
      : [
          {
            ...firstWorkout,
            sessionPublicId: SESSION,
            items: [
              {
                ...firstItem,
                itemKey: firstItem.prescriptionPublicId ?? firstItem.itemPublicId,
                itemNotes: [
                  {
                    itemKey: firstItem.prescriptionPublicId ?? firstItem.itemPublicId,
                    noteWords: 'Used the red kettlebell.',
                    version: at(4),
                  },
                ],
                rows: [
                  {
                    set: 1,
                    previous: null,
                    logged: {
                      entryPublicId: ENTRY,
                      values: { reps: 10, quantities: [] },
                      prescribedText: firstItem.prescribedText,
                      addedLate: true,
                      canCorrect: true,
                    },
                  },
                ],
              },
              ...otherItems,
            ],
          },
          ...otherWorkouts,
        ],
  unplanned: [
    {
      sessionPublicId: fixtureIds.session(3),
      items: [
        {
          itemPublicId: PUSHUPS,
          name: 'Push-ups',
          trackingType: 'reps',
          unit: null,
          itemKey: PUSHUPS,
          sets: [
            {
              entryPublicId: fixtureIds.entry(8003),
              set: 1,
              values: { reps: 20, quantities: [] },
              canCorrect: true,
            },
          ],
        },
        // Its one set was deleted, and the note on it can still be removed.
        {
          itemPublicId: PLANK,
          name: 'Plank',
          trackingType: 'time_sets',
          unit: 'sec',
          itemKey: PLANK,
          itemNotes: [{ itemKey: PLANK, noteWords: 'On the elbows.', version: at(4, 2) }],
          sets: [],
        },
      ],
    },
  ],
  activities: [
    { entryPublicId: fixtureIds.entry(8004), activity: 'walk', minutes: null, canCorrect: true },
  ],
  // Set 2 of the first item was un-ticked, and a practice was deleted: each keeps its place.
  deleted:
    firstItem === undefined
      ? []
      : [
          {
            entryPublicId: fixtureIds.entry(8006),
            hiddenAt: at(3),
            canRestore: true,
            kind: 'set',
            sessionPublicId: SESSION,
            prescriptionPublicId: firstItem.prescriptionPublicId,
            itemPublicId: firstItem.itemPublicId,
            name: firstItem.name,
            workoutName: firstWorkout?.name ?? null,
            set: 2,
            unticked: true,
          },
          {
            entryPublicId: fixtureIds.entry(8007),
            hiddenAt: at(2),
            canRestore: true,
            kind: 'activity',
            activity: 'practice',
          },
          {
            entryPublicId: fixtureIds.entry(8008),
            hiddenAt: at(2, 2),
            canRestore: false,
            kind: 'extra',
            itemPublicId: PLANK,
            name: 'Plank',
          },
          // Old: no session, no place in a workout and no number were kept.
          {
            entryPublicId: fixtureIds.entry(8009),
            hiddenAt: at(2, 3),
            canRestore: true,
            kind: 'set',
            sessionPublicId: null,
            prescriptionPublicId: null,
            itemPublicId: PUSHUPS,
            name: 'Push-ups',
            workoutName: null,
            set: null,
          },
        ],
  extras: [
    {
      entryPublicId: fixtureIds.entry(8010),
      itemPublicId: PLANK,
      name: 'Plank',
      trackingType: 'time_sets',
      sets: 3,
      amount: 30,
      unit: 'sec',
      canCorrect: true,
    },
  ],
  canAddForgotten: true,
});

/** A new athlete: nothing logged. */
export const historyPageEmpty: HistoryPage = deepFreeze({
  profilePublicId: TWO,
  cards: [],
  next: null,
});

/**
 * Goblet squat last done as an extra, after its last day in a program; Push-ups the same day for both;
 * Plank never done.
 */
export const lastTimeToday: LastTime = deepFreeze({
  profilePublicId: ONE,
  day: TODAY,
  items: [
    { itemPublicId: GOBLET, lastDay: back(3), previousDay: back(5), offeredFrom: back(5) },
    {
      itemPublicId: PUSHUPS,
      lastDay: back(5),
      previousDay: back(5),
      offeredFrom: back(5),
      hasNote: true,
    },
    { itemPublicId: PLANK, lastDay: null, previousDay: null, offeredFrom: null },
  ],
});

const goblet = (set: number, value: number, reps: number): LoggedRecord => ({
  kind: 'set',
  set,
  values: { reps, quantities: [{ slot: 'primary', unit: 'lb', value }] },
});

/** Two workouts on one day, one with both of its notes, and an extra in neither. */
export const lastTimeDetailBlocks: LastTimeDetail = deepFreeze({
  itemPublicId: GOBLET,
  lastDay: back(5),
  blocks: [
    {
      workoutName: 'Upper A',
      records: [goblet(1, 35, 10), { ...goblet(2, 40, 7), fellShort: true, band: true }],
      notes: [{ noteWords: 'Used the red kettlebell.' }, { noteWords: 'Heels on a plate.' }],
    },
    // The weight of the second set was never recorded: it is absent, not 0.
    {
      workoutName: 'Lower B',
      records: [goblet(1, 35, 8), { kind: 'set', set: 2, values: { reps: 8, quantities: [] } }],
      notes: [],
    },
    {
      workoutName: null,
      records: [
        { kind: 'extra', sets: 3, amount: 10, unit: null },
        // An extra that was only ticked, and an old entry that kept no set number.
        { kind: 'extra', sets: null, amount: null, unit: null },
        { kind: 'set', set: null, values: { reps: 10, quantities: [] } },
      ],
      notes: [],
    },
  ],
});

export const lastTimeDetailNever: LastTimeDetail = deepFreeze({
  itemPublicId: PLANK,
  lastDay: null,
  blocks: [],
});

/** An Admin's list: every kind of record, each way "who" is said, and one already being erased. */
export const deletedRecordsForOwner: DeletedRecords = deepFreeze({
  records: [
    {
      entryPublicId: fixtureIds.entry(8101),
      hiddenAt: at(31),
      profilePublicId: TWO,
      athleteName: 'Athlete Two',
      archived: true,
      day: back(40),
      what: { kind: 'check_in', name: 'Rice bucket' },
      deletedBy: { who: 'not_recorded' },
      restoreUntil: back(2),
      canRestore: false,
    },
    {
      entryPublicId: fixtureIds.entry(8102),
      hiddenAt: at(20),
      profilePublicId: ONE,
      athleteName: 'Athlete One',
      archived: false,
      day: back(21),
      what: { kind: 'clear_day', count: 20 },
      deletedBy: { who: 'adult', role: 'owner', joinedOn: back(200) },
      restoreUntil: addDays(TODAY, 9),
      canRestore: true,
    },
    {
      entryPublicId: fixtureIds.entry(8103),
      hiddenAt: at(6),
      profilePublicId: ONE,
      athleteName: 'Athlete One',
      archived: false,
      day: back(6),
      what: { kind: 'set', name: 'Goblet squat', set: 3, unticked: true },
      deletedBy: { who: 'adult', role: 'member', joinedOn: back(30) },
      restoreUntil: addDays(TODAY, 23),
      canRestore: true,
    },
    {
      entryPublicId: fixtureIds.entry(8104),
      hiddenAt: at(5),
      profilePublicId: ONE,
      athleteName: 'Athlete One',
      archived: false,
      day: back(7),
      what: { kind: 'activity', activity: 'walk' },
      deletedBy: { who: 'left' },
      restoreUntil: addDays(TODAY, 24),
      canRestore: true,
    },
    {
      entryPublicId: fixtureIds.entry(8105),
      hiddenAt: at(5, 2),
      profilePublicId: ONE,
      athleteName: 'Athlete One',
      archived: false,
      day: back(7),
      what: { kind: 'weigh_in', weighInName: 'morning' },
      deletedBy: { who: 'left' },
      restoreUntil: addDays(TODAY, 24),
      canRestore: true,
    },
    {
      entryPublicId: fixtureIds.entry(8106),
      hiddenAt: at(5, 3),
      profilePublicId: ONE,
      athleteName: 'Athlete One',
      archived: false,
      day: back(7),
      what: { kind: 'extra', name: 'Plank' },
      deletedBy: { who: 'left' },
      restoreUntil: addDays(TODAY, 24),
      canRestore: true,
    },
    // Old: which set it was is not known.
    {
      entryPublicId: fixtureIds.entry(8107),
      hiddenAt: at(4),
      profilePublicId: ONE,
      athleteName: 'Athlete One',
      archived: false,
      day: back(90),
      what: { kind: 'set', name: 'Push-ups', set: null },
      deletedBy: { who: 'adult', role: 'owner', joinedOn: back(200) },
      restoreUntil: addDays(TODAY, 25),
      canRestore: true,
    },
  ],
  total: 7,
  next: null,
});

const refused = <Word extends string>(reason: Word) => ({ ok: false, reason }) as const;
const TEN_REPS = { reps: 10, quantities: [] };

/** `each`: three sets sent, the middle one's place already held. `late` is a repeat of all three. */
export const ADD_FORGOTTEN_SETS_RESULTS = deepFreeze({
  each: {
    ok: true,
    sets: [
      { ok: true, entryPublicId: ENTRY, values: TEN_REPS },
      refused('slot_taken'),
      { ok: true, entryPublicId: fixtureIds.entry(8002), values: TEN_REPS },
    ],
  },
  late: {
    ok: true,
    sets: [
      { ok: true, entryPublicId: ENTRY, values: { reps: 12, quantities: [] }, applied: false },
      refused('slot_taken'),
      refused('own_hidden'),
    ],
  },
  notDue: { ok: true, sets: [refused('not_started')] },
  otherVersion: { ok: true, sets: [refused('started')] },
  tooLate: { ok: true, sets: [refused('closed_day')] },
  retry: refused('retry'),
} satisfies Record<string, AddForgottenSetsResult>);

const UNPLANNED = { ok: true, entryPublicId: ENTRY, sessionPublicId: SESSION, set: 1 } as const;
export const LOG_UNPLANNED_SET_RESULTS = deepFreeze({
  logged: { ...UNPLANNED, values: TEN_REPS },
  corrected: { ...UNPLANNED, values: { reps: 12, quantities: [] }, applied: false },
  deleted: refused('own_hidden'),
  closed: refused('closed_day'),
  full: refused('limit_reached'),
  notFound: refused('not_found'),
} satisfies Record<string, LogUnplannedSetResult>);

export const LOG_ACTIVITY_RESULTS = deepFreeze({
  logged: { ok: true, entryPublicId: ENTRY, activity: 'practice', minutes: 90 },
  notTimed: { ok: true, entryPublicId: ENTRY, activity: 'walk', minutes: null },
  corrected: { ok: true, entryPublicId: ENTRY, activity: 'walk', minutes: 25, applied: false },
  deleted: refused('own_hidden'),
  second: refused('day_taken'),
  noMinutes: refused('bad_value'),
} satisfies Record<string, LogActivityResult>);

export const AMEND_UNPLANNED_SET_RESULTS = deepFreeze({
  saved: { ok: true, entryPublicId: ENTRY },
  onAFinalDay: { ok: true, entryPublicId: ENTRY, dayFinal: true },
  blank: refused('bad_value'),
} satisfies Record<string, AmendUnplannedSetResult>);

export const AMEND_ACTIVITY_RESULTS = deepFreeze({
  saved: { ok: true, entryPublicId: ENTRY },
  onAFinalDay: { ok: true, entryPublicId: ENTRY, dayFinal: true },
  changed: refused('changed'),
} satisfies Record<string, AmendActivityResult>);

export const SET_ITEM_NOTE_RESULTS = deepFreeze({
  saved: { ok: true, version: at(0) },
  stale: refused('stale'),
  notStarted: refused('not_started'),
} satisfies Record<string, SetItemNoteResult>);

export const REMOVE_ITEM_NOTE_RESULTS = deepFreeze({
  removed: { ok: true },
  stale: refused('stale'),
} satisfies Record<string, RemoveItemNoteResult>);

export const HIDE_ENTRIES_RESULTS = deepFreeze({
  hidden: { ok: true, hiddenAt: at(0) },
  onAFinalDay: { ok: true, hiddenAt: at(0), dayFinal: true },
  notFound: refused('not_found'),
} satisfies Record<string, HideEntriesResult>);

/** `each`: one record for each answer a restore can give. */
export const RESTORE_HIDDEN_RESULTS = deepFreeze({
  each: {
    ok: true,
    entries: [
      { ok: true, entryPublicId: ENTRY },
      refused('changed'),
      refused('expired'),
      {
        ok: false,
        reason: 'started',
        workoutName: 'Upper A',
        pickedFirstDueDay: back(6),
        ownFirstDueDay: back(3),
      },
      refused('slot_taken'),
      refused('limit_reached'),
      refused('not_found'),
    ],
  },
  onAFinalDay: { ok: true, entries: [{ ok: true, entryPublicId: ENTRY }], dayFinal: true },
  retry: refused('retry'),
} satisfies Record<string, RestoreHiddenResult>);
