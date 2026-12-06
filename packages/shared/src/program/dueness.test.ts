import { describe, expect, it } from 'vitest';

import { addDays, localWeekday, type Weekday, WEEKDAYS } from '../day';
import {
  activeMove,
  assignmentOn,
  assignmentsOn,
  inMoveWindow,
  movableOccurrences,
  occurrencesOn,
  occurrenceStarted,
  regularlyDueOn,
  type ScheduleFacts,
  type ScheduleMove,
  workoutDueOn,
} from './dueness';
import { fixtureIds } from './fixtures/ids';
import { occurrencesSchema } from './program-shapes';
import { MISSED_MOVE_WINDOW_DAYS, MOVE_AHEAD_DAYS } from './schedule';

/**
 * The G1 due rule from facts, never from flags (chunk 0 plan, `beta1-g1-chunk-0-refresh-pr-7.md` →
 * § Tests and their controls). Each case changes one fact of a world where the workout IS due, so
 * a case that passes for another reason would show as the control failing.
 *
 * The world: program A (workouts W and X; every weekday's slots are X then W, the reverse of the
 * workouts' order, so slot order and workout order can be told apart) and program B (Y on every
 * weekday), the athlete on both since well before today, A first, all seven weekday rows live.
 */

const TODAY = '2026-12-09';
// Fixture-shaped ids, so the list parses as the read (`occurrencesSchema`) whole.
const A = fixtureIds.program('p901');
const B = fixtureIds.program('p902');
const W = fixtureIds.workout('w901');
const X = fixtureIds.workout('w902');
const Y = fixtureIds.workout('w903');
const SINCE = '2026-11-01';

const everyDay = (ids: string[]) =>
  Object.fromEntries(WEEKDAYS.map((k) => [k, ids])) as Record<Weekday, string[]>;
const weekdayOf = (day: string) => localWeekday(day) as Weekday;
const sevenRows = (assignmentId: string, from = SINCE, lastDay: string | null = null) =>
  WEEKDAYS.map((weekday) => ({ assignmentId, weekday, from, lastDay }));

function world(change: (facts: ScheduleFacts) => void = () => {}): ScheduleFacts {
  const facts: ScheduleFacts = {
    archived: false,
    programs: [
      {
        programPublicId: A,
        name: 'Program A',
        live: true,
        order: 0,
        workouts: [
          { workoutPublicId: W, name: 'W' },
          { workoutPublicId: X, name: 'X' },
        ],
        week: everyDay([X, W]),
      },
      {
        programPublicId: B,
        name: 'Program B',
        live: true,
        order: 1,
        workouts: [{ workoutPublicId: Y, name: 'Y' }],
        week: everyDay([Y]),
      },
    ],
    assignments: [
      { assignmentId: 'a', programPublicId: A, from: SINCE, lastDay: null },
      { assignmentId: 'b', programPublicId: B, from: SINCE, lastDay: null },
    ],
    weekdays: [...sevenRows('a'), ...sevenRows('b')],
    moves: [],
    sets: [],
  };
  change(facts);
  return facts;
}

const move = (over: Partial<ScheduleMove> & Pick<ScheduleMove, 'firstDueDay' | 'toDay'>) => ({
  assignmentId: 'a',
  workoutPublicId: W,
  fromDay: over.firstDueDay,
  clientId: `move-${over.firstDueDay}-${over.toDay}`,
  ...over,
});

const mutable = (facts: ScheduleFacts) =>
  facts as {
    -readonly [K in keyof ScheduleFacts]: ScheduleFacts[K] extends readonly (infer T)[]
      ? T[]
      : ScheduleFacts[K];
  };

const D = TODAY;
const LATER = addDays(TODAY, 2);

describe('workoutDueOn: the regular branch', () => {
  it('control: W is due on D in the base world', () => {
    expect(workoutDueOn(world(), W, D)).toBe(true);
    expect(regularlyDueOn(world(), W, D)).toBe(true);
  });

  it('is not due outside the assignment', () => {
    const facts = world((f) => {
      mutable(f).assignments[0] = { ...f.assignments[0]!, from: addDays(D, 1) };
    });
    expect(workoutDueOn(facts, W, D)).toBe(false);
    expect(workoutDueOn(facts, W, addDays(D, 1))).toBe(true);
  });

  it('is not due when W is not live (not in its program’s live workouts)', () => {
    const facts = world((f) => {
      mutable(f).programs[0] = { ...f.programs[0]!, workouts: [{ workoutPublicId: X, name: 'X' }] };
    });
    expect(workoutDueOn(facts, W, D)).toBe(false);
    expect(workoutDueOn(facts, X, D)).toBe(true);
  });

  it('is not due when its program is not live', () => {
    const facts = world((f) => {
      mutable(f).programs[0] = { ...f.programs[0]!, live: false };
    });
    expect(workoutDueOn(facts, W, D)).toBe(false);
    expect(workoutDueOn(facts, Y, D)).toBe(true);
    // Nor is the athlete on it that day: the resolver's join leaves a hidden program out. The row
    // itself is still found; `assignmentOn` answers the row only.
    expect(assignmentsOn(facts, D).map((a) => a.assignmentId)).toEqual(['b']);
    expect(assignmentOn(facts, A, D)?.assignmentId).toBe('a');
  });

  it('lists a program once on a day two of its rows cover (no constraint refuses the overlap)', () => {
    const facts = world((f) => {
      mutable(f).assignments = [
        { ...f.assignments[0]!, assignmentId: 'a1', lastDay: D },
        { ...f.assignments[0]!, assignmentId: 'a2', from: D },
        f.assignments[1]!,
      ];
      mutable(f).weekdays = [
        ...sevenRows('a1', SINCE, D),
        ...sevenRows('a2', D),
        ...sevenRows('b'),
      ];
    });
    expect(assignmentsOn(facts, D).map((a) => a.assignmentId)).toEqual(['a1', 'b']);
    expect(occurrencesOn(facts, D).map((o) => o.workoutPublicId)).toEqual([X, W, Y]);
  });

  it('is due on a weekday row’s last day, and on the assignment’s: both are inclusive', () => {
    const facts = world((f) => {
      const rows = mutable(f).weekdays;
      const i = rows.findIndex((r) => r.assignmentId === 'a' && r.weekday === weekdayOf(D));
      rows[i] = { ...rows[i]!, lastDay: D };
      mutable(f).assignments[0] = { ...f.assignments[0]!, lastDay: D };
    });
    expect(workoutDueOn(facts, W, D)).toBe(true);
    expect(workoutDueOn(facts, W, addDays(D, 7))).toBe(false);
  });

  it('is not due when a weekday row drops D’s weekday (closed before D)', () => {
    const facts = world((f) => {
      const rows = mutable(f).weekdays;
      const i = rows.findIndex((r) => r.assignmentId === 'a' && r.weekday === weekdayOf(D));
      rows[i] = { ...rows[i]!, lastDay: addDays(D, -1) };
    });
    expect(workoutDueOn(facts, W, D)).toBe(false);
    expect(workoutDueOn(facts, W, addDays(D, -7))).toBe(true);
  });

  it('is not due on a weekday with no live row: a soft-deleted row is no fact', () => {
    // The loader hands over live rows only (P45), so a row added and dropped before it started is
    // simply absent, and the weekday it named is not due.
    const facts = world((f) => {
      mutable(f).weekdays = f.weekdays.filter(
        (r) => !(r.assignmentId === 'a' && r.weekday === weekdayOf(D)),
      );
    });
    expect(workoutDueOn(facts, W, D)).toBe(false);
    expect(workoutDueOn(facts, W, addDays(D, 1))).toBe(true);
  });

  it('is not due when the week does not have W on D’s weekday', () => {
    const facts = world((f) => {
      const week = { ...f.programs[0]!.week, [weekdayOf(D)]: [X] };
      mutable(f).programs[0] = { ...f.programs[0]!, week };
    });
    expect(workoutDueOn(facts, W, D)).toBe(false);
    expect(workoutDueOn(facts, X, D)).toBe(true);
  });

  it('is not due when an active move has taken the occurrence away, and regularlyDueOn still is', () => {
    const facts = world((f) => {
      mutable(f).moves.push(move({ firstDueDay: D, toDay: LATER }));
    });
    expect(workoutDueOn(facts, W, D)).toBe(false);
    expect(regularlyDueOn(facts, W, D)).toBe(true);
    expect(activeMove(facts, { assignmentId: 'a', workoutPublicId: W, firstDueDay: D })).toEqual(
      facts.moves[0],
    );
  });
});

describe('workoutDueOn: the move branch', () => {
  // W is moved from D to a day where it is not regularly due: the week drops W on that weekday.
  const TO = addDays(D, 1);
  const movedWorld = (change: (f: ScheduleFacts) => void = () => {}) =>
    world((f) => {
      const week = { ...f.programs[0]!.week, [weekdayOf(TO)]: [X] };
      mutable(f).programs[0] = { ...f.programs[0]!, week };
      mutable(f).moves.push(move({ firstDueDay: D, toDay: TO }));
      change(f);
    });

  it('holds where the regular branch would not: the week without W', () => {
    expect(regularlyDueOn(movedWorld(), W, TO)).toBe(false);
    expect(workoutDueOn(movedWorld(), W, TO)).toBe(true);
  });

  it('holds where the regular branch would not: a dropped weekday', () => {
    const facts = movedWorld((f) => {
      mutable(f).weekdays = f.weekdays.filter(
        (r) => !(r.assignmentId === 'a' && r.weekday === weekdayOf(TO)),
      );
    });
    expect(workoutDueOn(facts, W, TO)).toBe(true);
  });

  it('fails on its own when the move’s assignment has ended before the destination', () => {
    const facts = movedWorld((f) => {
      mutable(f).assignments[0] = { ...f.assignments[0]!, lastDay: D };
    });
    expect(workoutDueOn(facts, W, TO)).toBe(false);
  });

  it('holds on the assignment’s last day: `lastDay` is inclusive', () => {
    const facts = movedWorld((f) => {
      mutable(f).assignments[0] = { ...f.assignments[0]!, lastDay: TO };
    });
    expect(workoutDueOn(facts, W, TO)).toBe(true);
  });

  it('fails on its own when W is not live', () => {
    const facts = movedWorld((f) => {
      mutable(f).programs[0] = { ...f.programs[0]!, workouts: [{ workoutPublicId: X, name: 'X' }] };
    });
    expect(workoutDueOn(facts, W, TO)).toBe(false);
  });

  it('a cleared row takes nothing away and lands nowhere', () => {
    const facts = movedWorld((f) => {
      mutable(f).moves[0] = { ...f.moves[0]!, clearedByClientId: 'home' };
    });
    expect(workoutDueOn(facts, W, D)).toBe(true);
    expect(workoutDueOn(facts, W, TO)).toBe(false);
  });

  it('a superseded row is no destination; the active row of its chain is', () => {
    const NEXT = addDays(D, 3);
    const facts = movedWorld((f) => {
      mutable(f).moves[0] = { ...f.moves[0]!, supersededByChangeId: 'second' };
      mutable(f).moves.push(move({ firstDueDay: D, fromDay: TO, toDay: NEXT, clientId: 'second' }));
    });
    expect(workoutDueOn(facts, W, TO)).toBe(false);
    // NEXT has W at home too, so the moved occurrence is the one listed there (P42).
    expect(occurrencesOn(facts, NEXT).find((o) => o.workoutPublicId === W)?.move?.clientId).toBe(
      'second',
    );
    expect(workoutDueOn(facts, W, D)).toBe(false);
  });

  it('taken off today and put on again tomorrow: a move of the first assignment is not due under the second', () => {
    const facts = world((f) => {
      mutable(f).assignments = [
        { assignmentId: 'a', programPublicId: A, from: SINCE, lastDay: D },
        { assignmentId: 'a2', programPublicId: A, from: addDays(D, 1), lastDay: null },
        f.assignments[1]!,
      ];
      mutable(f).weekdays = [...sevenRows('a', SINCE, D), ...sevenRows('a2', addDays(D, 1))];
      mutable(f).moves.push(move({ firstDueDay: D, toDay: LATER }));
      // A move of the first assignment whose firstDueDay falls in the second's period: K14's key
      // holds the assignment, so it takes nothing away from the second's occurrence that day.
      mutable(f).moves.push(move({ firstDueDay: addDays(D, 3), toDay: addDays(D, 5) }));
    });
    expect(assignmentOn(facts, A, LATER)?.assignmentId).toBe('a2');
    const D3 = occurrencesOn(facts, addDays(D, 3)).find((o) => o.workoutPublicId === W);
    expect(D3).toMatchObject({ assignmentId: 'a2', firstDueDay: addDays(D, 3) });
    expect(D3?.move).toBeUndefined();
    expect(
      activeMove(facts, { assignmentId: 'a2', workoutPublicId: W, firstDueDay: addDays(D, 3) }),
    ).toBeUndefined();
    expect(occurrencesOn(facts, LATER).filter((o) => o.workoutPublicId === W)).toEqual([
      // W is regularly due under the second assignment; the first one's move is not due.
      expect.objectContaining({ assignmentId: 'a2', firstDueDay: LATER, onDay: LATER }),
    ]);
    expect(occurrencesOn(facts, LATER).find((o) => o.workoutPublicId === W)?.move).toBeUndefined();
  });
});

describe('occurrencesOn', () => {
  it('lists A’s workouts in that weekday’s slot order, not the workouts’ order, then B’s', () => {
    expect(occurrencesOn(world(), D).map((o) => o.workoutPublicId)).toEqual([X, W, Y]);
    const wFirst = world((f) => {
      const week = { ...f.programs[0]!.week, [weekdayOf(D)]: [W, X] };
      mutable(f).programs[0] = { ...f.programs[0]!, week };
    });
    expect(occurrencesOn(wFirst, D).map((o) => o.workoutPublicId)).toEqual([W, X, Y]);
  });

  it('two active moves of W onto one day (no write makes them): the earlier first due day wins', () => {
    const TO = addDays(D, 1);
    const facts = world((f) =>
      mutable(f).moves.push(
        move({ firstDueDay: addDays(D, -1), toDay: TO }),
        move({ firstDueDay: addDays(D, -2), toDay: TO }),
      ),
    );
    expect(occurrencesOn(facts, TO).filter((o) => o.workoutPublicId === W)).toEqual([
      expect.objectContaining({ firstDueDay: addDays(D, -2) }),
    ]);
  });

  it('ranks programs since left by the row that covers the day, as the resolver does', () => {
    // A (rows 1 and 3) and B (row 2), all ended before today: on a day of A's first stretch A's
    // row comes first, on a day of its second B's does.
    const facts = world((f) => {
      mutable(f).programs = f.programs.map((p) => ({ ...p, order: null }));
      mutable(f).assignments = [
        { assignmentId: 'a1', programPublicId: A, from: '2026-11-02', lastDay: '2026-11-05' },
        { assignmentId: 'b', programPublicId: B, from: '2026-11-02', lastDay: '2026-11-13' },
        { assignmentId: 'a2', programPublicId: A, from: '2026-11-08', lastDay: '2026-11-13' },
      ];
      mutable(f).weekdays = [
        ...sevenRows('a1', '2026-11-02', '2026-11-05'),
        ...sevenRows('b', '2026-11-02', '2026-11-13'),
        ...sevenRows('a2', '2026-11-08', '2026-11-13'),
      ];
    });
    expect(assignmentsOn(facts, '2026-11-04').map((a) => a.assignmentId)).toEqual(['a1', 'b']);
    expect(assignmentsOn(facts, '2026-11-10').map((a) => a.assignmentId)).toEqual(['b', 'a2']);
    expect(occurrencesOn(facts, '2026-11-10').map((o) => o.workoutPublicId)).toEqual([Y, X, W]);
    // A current program ranks first, by its order, on any day.
    const current = world((f) => {
      mutable(f).programs = [
        { ...f.programs[0]!, order: 1 },
        { ...f.programs[1]!, order: 0 },
      ];
    });
    expect(occurrencesOn(current, D).map((o) => o.workoutPublicId)).toEqual([Y, X, W]);
  });

  it('W regularly due and moved onto the same day: one occurrence, the moved one, after the home ones', () => {
    const FROM = addDays(D, -2);
    const facts = world((f) => mutable(f).moves.push(move({ firstDueDay: FROM, toDay: D })));
    const day = occurrencesOn(facts, D);
    // At home X comes before W anyway; with W first in the slots, W still moves to the moved-in place.
    expect(day.map((o) => o.workoutPublicId)).toEqual([X, W, Y]);
    const wFirst = world((f) => {
      mutable(f).programs[0] = { ...f.programs[0]!, week: everyDay([W, X]) };
      mutable(f).moves.push(move({ firstDueDay: FROM, toDay: D }));
    });
    expect(occurrencesOn(wFirst, D).map((o) => o.workoutPublicId)).toEqual([X, W, Y]);
    expect(day.find((o) => o.workoutPublicId === W)).toMatchObject({
      firstDueDay: FROM,
      onDay: D,
    });
    // Its home day no longer has it.
    expect(occurrencesOn(facts, FROM).map((o) => o.workoutPublicId)).toEqual([X, Y]);
  });

  it('two workouts of one program moved onto one day: by first due day, then the program’s workouts order', () => {
    const TO = addDays(D, 1);
    const onlyY = (f: ScheduleFacts) => {
      // TO holds no regular A workout, so both moved-in ones are the program's only entries.
      const week = { ...f.programs[0]!.week, [weekdayOf(TO)]: [] };
      mutable(f).programs[0] = { ...f.programs[0]!, week };
    };
    const sameDay = world((f) => {
      onlyY(f);
      mutable(f).moves.push(
        move({ workoutPublicId: X, firstDueDay: D, toDay: TO }),
        move({ workoutPublicId: W, firstDueDay: D, toDay: TO }),
      );
    });
    expect(occurrencesOn(sameDay, TO).map((o) => o.workoutPublicId)).toEqual([W, X, Y]);

    const xEarlier = world((f) => {
      onlyY(f);
      mutable(f).moves.push(
        move({ workoutPublicId: W, firstDueDay: D, toDay: TO }),
        move({ workoutPublicId: X, firstDueDay: addDays(D, -1), toDay: TO }),
      );
    });
    expect(occurrencesOn(xEarlier, TO).map((o) => o.workoutPublicId)).toEqual([X, W, Y]);
  });
});

describe('occurrenceStarted and inMoveWindow', () => {
  it('a set on the day, live or un-ticked (both are in the facts), starts it', () => {
    const facts = world((f) =>
      mutable(f).sets.push({ programPublicId: A, workoutPublicId: W, day: D }),
    );
    expect(occurrenceStarted(facts, W, D)).toBe(true);
    expect(occurrenceStarted(facts, W, addDays(D, 1))).toBe(false);
    expect(occurrenceStarted(facts, X, D)).toBe(false);
  });

  it('the window is first due on or after today − MISSED_MOVE_WINDOW_DAYS', () => {
    expect(inMoveWindow(addDays(TODAY, -MISSED_MOVE_WINDOW_DAYS), TODAY)).toBe(true);
    expect(inMoveWindow(addDays(TODAY, -MISSED_MOVE_WINDOW_DAYS - 1), TODAY)).toBe(false);
    expect(inMoveWindow(addDays(TODAY, MOVE_AHEAD_DAYS), TODAY)).toBe(true);
  });
});

describe('movableOccurrences (P42)', () => {
  const onlyW = (f: ScheduleFacts) => {
    mutable(f).programs = [{ ...f.programs[0]!, workouts: [{ workoutPublicId: W, name: 'W' }] }];
    mutable(f).assignments = [f.assignments[0]!];
  };
  const days = (facts: ScheduleFacts) =>
    movableOccurrences(facts, TODAY).map((o) => [o.onDay, o.firstDueDay]);

  it('lists today − MISSED_MOVE_WINDOW_DAYS to today + MOVE_AHEAD_DAYS, and parses as the read', () => {
    const list = movableOccurrences(world(onlyW), TODAY);
    expect(list.map((o) => o.onDay)).toEqual(
      Array.from({ length: MISSED_MOVE_WINDOW_DAYS + MOVE_AHEAD_DAYS + 1 }, (_, i) =>
        addDays(TODAY, i - MISSED_MOVE_WINDOW_DAYS),
      ),
    );
    expect(list[0]).toEqual({
      programPublicId: A,
      workoutPublicId: W,
      name: 'W',
      programName: 'Program A',
      firstDueDay: addDays(TODAY, -MISSED_MOVE_WINDOW_DAYS),
      onDay: addDays(TODAY, -MISSED_MOVE_WINDOW_DAYS),
    });
    expect(occurrencesSchema.safeParse(list).success).toBe(true);
    // Control: the same list with one entry twice is refused, so the parse above is the refined one.
    expect(occurrencesSchema.safeParse([...list, list[0]]).success).toBe(false);
  });

  it('an occurrence pulled earlier than home, before the window, and missed is still listed', () => {
    const HOME = addDays(TODAY, -3);
    const EARLY = addDays(TODAY, -MISSED_MOVE_WINDOW_DAYS - 2);
    const facts = world((f) => {
      onlyW(f);
      mutable(f).moves.push(move({ firstDueDay: HOME, toDay: EARLY }));
    });
    expect(days(facts)[0]).toEqual([EARLY, HOME]);
    expect(days(facts)).not.toContainEqual([HOME, HOME]);
    // The scan starts at EARLY here, so it reaches days before the window: an occurrence first due
    // there and still at home is not listed, and the next entry is the window's first day.
    const before = addDays(TODAY, -MISSED_MOVE_WINDOW_DAYS - 1);
    expect(days(facts)).not.toContainEqual([before, before]);
    const first = addDays(TODAY, -MISSED_MOVE_WINDOW_DAYS);
    expect(days(facts)[1]).toEqual([first, first]);
  });

  it('one moved into the window from before it is listed (too old is the write’s answer)', () => {
    const OLD = addDays(TODAY, -MISSED_MOVE_WINDOW_DAYS - 3);
    const facts = world((f) => {
      onlyW(f);
      mutable(f).moves.push(
        move({ firstDueDay: OLD, toDay: addDays(TODAY, -1), reason: 'travel' }),
      );
    });
    const entry = movableOccurrences(facts, TODAY).find((o) => o.firstDueDay === OLD);
    expect(entry).toMatchObject({ onDay: addDays(TODAY, -1), fromDay: OLD, reason: 'travel' });
    expect(inMoveWindow(OLD, TODAY)).toBe(false);
  });

  it('leaves a past started occurrence out, an un-ticked set included, and lists today’s as started', () => {
    const facts = world((f) => {
      onlyW(f);
      mutable(f).sets.push(
        { programPublicId: A, workoutPublicId: W, day: addDays(TODAY, -1) },
        { programPublicId: A, workoutPublicId: W, day: TODAY },
      );
    });
    const list = movableOccurrences(facts, TODAY);
    expect(list.map((o) => o.onDay)).not.toContain(addDays(TODAY, -1));
    expect(list.find((o) => o.onDay === TODAY)?.started).toBe(true);
    expect(list.find((o) => o.onDay === addDays(TODAY, 1))).not.toHaveProperty('started');
  });

  it('is [] for an archived athlete, whose days are still due', () => {
    const facts = world((f) => {
      mutable(f).archived = true;
    });
    expect(movableOccurrences(facts, TODAY)).toEqual([]);
    expect(workoutDueOn(facts, W, TODAY)).toBe(true);
  });

  it('orders by onDay, then the athlete’s program order', () => {
    const list = movableOccurrences(world(), TODAY).filter((o) => o.onDay === TODAY);
    expect(list.map((o) => o.workoutPublicId)).toEqual([X, W, Y]);
    const reordered = world((f) => {
      mutable(f).programs = [
        { ...f.programs[0]!, order: 1 },
        { ...f.programs[1]!, order: 0 },
      ];
    });
    expect(
      movableOccurrences(reordered, TODAY)
        .filter((o) => o.onDay === TODAY)
        .map((o) => o.workoutPublicId),
    ).toEqual([Y, X, W]);
  });
});
