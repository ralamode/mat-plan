import {
  addDays,
  MAX_MOVED_ONTO_DAY,
  MISSED_MOVE_WINDOW_DAYS,
  MOVE_AHEAD_DAYS,
  type Occurrence,
} from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import {
  hasADayToMoveTo,
  homeMarkKey,
  missedOccurrences,
  moveBackOffer,
  movedOn,
  moveToDays,
  NO_REFUSALS,
  stillOn,
  targetRows,
  whichEntries,
  type TargetKind,
} from './move-day-model';

// A Saturday: this week ends tomorrow, so the window crosses a Sunday into next week.
const TODAY = '2026-11-14';
const day = (n: number) => addDays(TODAY, n);
const P1 = { programPublicId: 'p1', programName: 'Family program' };
const P2 = { programPublicId: 'p2', programName: 'Stretching' };

/** One occurrence, regularly due on `onDay` unless `firstDueDay` says otherwise. */
function occ(
  workout: string,
  onDay: string,
  extra: Partial<Occurrence> & { program?: typeof P1 } = {},
): Occurrence {
  const { program = P1, ...rest } = extra;
  return {
    ...program,
    workoutPublicId: workout,
    name: workout,
    firstDueDay: onDay,
    onDay,
    ...rest,
  };
}
const moved = (
  workout: string,
  from: string,
  to: string,
  extra: Partial<Occurrence> & { program?: typeof P1 } = {},
) => occ(workout, to, { firstDueDay: from, fromDay: from, ...extra });

const kinds = (list: Occurrence[], picked: Occurrence, refused = NO_REFUSALS) =>
  Object.fromEntries(targetRows(list, picked, TODAY, refused).map((r) => [r.day, r.kind]));

describe('whichEntries: what "Which day" lists', () => {
  it("one program's entries from today on, in the list's order; earlier days and other programs are not", () => {
    const list = [
      occ('A', day(-1)),
      occ('A', day(0)),
      occ('S', day(0), { program: P2 }),
      occ('B', day(2)),
    ];
    const entries = whichEntries(list, { programPublicId: 'p1' }, TODAY);
    expect(entries.map((e) => [e.kind, e.occurrence.workoutPublicId, e.occurrence.onDay])).toEqual([
      ['movable', 'A', day(0)],
      ['movable', 'B', day(2)],
    ]);
  });

  it("today's started entry is text; so is one first due too long ago, and started wins", () => {
    const old = day(-MISSED_MOVE_WINDOW_DAYS - 1);
    const edge = day(-MISSED_MOVE_WINDOW_DAYS);
    const list = [
      occ('A', day(0), { started: true }),
      moved('B', old, day(1)),
      moved('C', edge, day(1)),
      moved('D', old, day(0), { started: true }),
    ];
    expect(whichEntries(list, { programPublicId: 'p1' }, TODAY).map((e) => e.kind)).toEqual([
      'started',
      'too_old',
      // On the window's last day it still moves: `inMoveWindow` is `<=`.
      'movable',
      'started',
    ]);
  });

  it('a fixed `from` lists that one occurrence, whatever program or day', () => {
    const list = [occ('A', day(0)), moved('A', day(-2), day(3)), occ('S', day(0), { program: P2 })];
    const entries = whichEntries(list, { workoutPublicId: 'A', firstDueDay: day(-2) }, TODAY);
    expect(entries).toEqual([{ kind: 'movable', occurrence: list[1] }]);
  });
});

describe('targetRows: what "Move to" offers', () => {
  it('lists today to today + MOVE_AHEAD_DAYS, this week to Sunday and next week from Monday', () => {
    const picked = occ('A', day(0));
    const rows = targetRows([picked], picked, TODAY);
    expect(rows.map((r) => r.day)).toEqual(moveToDays(TODAY));
    expect(rows).toHaveLength(MOVE_AHEAD_DAYS + 1);
    expect(rows.map((r) => r.week)).toEqual([
      'this',
      'this',
      'next',
      'next',
      'next',
      'next',
      'next',
    ]);
  });

  it('from a Monday, the whole window is this week', () => {
    const monday = '2026-11-16';
    const picked = occ('A', monday);
    expect(targetRows([picked], picked, monday).map((r) => r.week)).toEqual(
      Array(MOVE_AHEAD_DAYS + 1).fill('this'),
    );
  });

  it('each kind, and only the choices are choosable', () => {
    const picked = occ('A', day(0));
    const list = [
      picked,
      occ('A', day(1)),
      occ('B', day(2)),
      occ('C', day(2), { program: P2 }),
      moved('X', day(-1), day(3)),
      moved('Y', day(-2), day(3)),
    ];
    const rows = targetRows(list, picked, TODAY);
    const byDay = Object.fromEntries(rows.map((r) => [r.day, r]));
    expect(byDay[day(0)]?.kind).toBe('here');
    expect(byDay[day(1)]?.kind).toBe('already_has');
    expect(byDay[day(2)]).toMatchObject({ kind: 'has', choosable: true, workouts: ['B', 'C'] });
    expect(byDay[day(3)]).toMatchObject({ kind: 'full', choosable: false });
    expect(byDay[day(4)]).toMatchObject({ kind: 'rest', choosable: true, workouts: [] });
    const choosable = rows.filter((r) => r.choosable).map((r) => r.kind);
    expect(new Set(choosable)).toEqual(new Set<TargetKind>(['has', 'rest']));
  });

  it(`the cap is MAX_MOVED_ONTO_DAY moved entries on the day, every program; one fewer still takes it`, () => {
    const picked = occ('A', day(0));
    const fewer = Array.from({ length: MAX_MOVED_ONTO_DAY - 1 }, (_, i) =>
      moved(`M${i}`, day(-1), day(2), { program: P2 }),
    );
    const full = Array.from({ length: MAX_MOVED_ONTO_DAY }, (_, i) =>
      moved(`N${i}`, day(-1), day(3), i % 2 ? {} : { program: P2 }),
    );
    // Regularly due entries do not count toward the cap.
    const due = [occ('D1', day(3)), occ('D2', day(2))];
    const k = kinds([picked, ...fewer, ...full, ...due], picked);
    expect(k[day(2)]).toBe('has');
    expect(k[day(3)]).toBe('full');
  });

  it("a started entry on a day is said (only today can have one): the picked workout's other day", () => {
    const picked = occ('A', day(1));
    const k = kinds([picked, occ('B', day(0), { started: true })], picked);
    expect(k[day(0)]).toBe('started_on');
  });

  describe('its home (a moved entry)', () => {
    it("a chained move's home is offered, and the write decides", () => {
      const picked = moved('A', day(1), day(4), { fromDay: day(2) });
      expect(kinds([picked], picked)[day(1)]).toBe('home');
    });

    it('a first move with `canMoveBack` offers home; without it, home is text', () => {
      const back = moved('A', day(1), day(4), { canMoveBack: true });
      expect(kinds([back], back)[day(1)]).toBe('home');
      const noBack = moved('A', day(1), day(4));
      expect(kinds([noBack], noBack)[day(1)]).toBe('home_not_offered');
    });

    it('home is never capped', () => {
      const picked = moved('A', day(1), day(4), { canMoveBack: true });
      const full = Array.from({ length: MAX_MOVED_ONTO_DAY }, (_, i) =>
        moved(`N${i}`, day(-1), day(1)),
      );
      expect(kinds([picked, ...full], picked)[day(1)]).toBe('home');
    });

    it('🔴 a home that has another occurrence of the workout is "already has", not home', () => {
      // A wins over home in `judge`'s order: `already_on_day` follows `not_scheduled`, both text.
      const picked = moved('A', day(1), day(4), { fromDay: day(2) });
      const other = moved('A', day(-1), day(1));
      expect(kinds([picked, other], picked)[day(1)]).toBe('already_has');
    });
  });

  describe('refusals met while the sheet is open', () => {
    it('a `limit_reached` marks the day for every workout', () => {
      const picked = occ('A', day(0));
      const otherPick = occ('B', day(1));
      const refused = { days: new Map([[day(2), 'full now']]), homes: new Map() };
      const rows = targetRows([picked, otherPick], picked, TODAY, refused);
      expect(rows.find((r) => r.day === day(2))).toMatchObject({
        kind: 'refused',
        choosable: false,
        refusedLine: 'full now',
      });
      expect(kinds([picked, otherPick], otherPick, refused)[day(2)]).toBe('refused');
    });

    it("a home's `not_scheduled` marks that workout's home only; another workout can take the day", () => {
      const picked = moved('A', day(1), day(4), { canMoveBack: true });
      const other = occ('B', day(0));
      const refused = {
        days: new Map<string, string>(),
        homes: new Map([[homeMarkKey(picked, day(1)), 'not due there']]),
      };
      expect(kinds([picked, other], picked, refused)[day(1)]).toBe('refused');
      // Nothing sits on A's home now (A moved off it): for B it is a rest day, a choice.
      expect(kinds([picked, other], other, refused)[day(1)]).toBe('rest');
    });

    it('a refused mark on a home day does not hide home: home is never capped', () => {
      const picked = moved('A', day(1), day(4), { canMoveBack: true });
      const refused = { days: new Map([[day(1), 'full now']]), homes: new Map() };
      expect(kinds([picked], picked, refused)[day(1)]).toBe('home');
    });
  });
});

describe('stillOn: the other programs left on the day', () => {
  it("names each other program with a workout on the picked one's day, once", () => {
    const picked = occ('A', day(0));
    const list = [
      picked,
      occ('B', day(0)),
      occ('S', day(0), { program: P2 }),
      occ('T', day(0), { program: P2 }),
      occ('U', day(1), { program: P2 }),
    ];
    expect(stillOn(list, picked)).toEqual(['Stretching']);
    expect(stillOn([picked, occ('B', day(0))], picked)).toEqual([]);
  });
});

describe('moveBackOffer: the spec P2 toast rule', () => {
  const request = { workoutPublicId: 'A', firstDueDay: day(1) };

  it('a receipt whose fromDay equals its toDay offers none', () => {
    expect(moveBackOffer(request, { fromDay: day(1), toDay: day(1) }, [], TODAY)).toEqual({
      kind: 'no',
    });
  });

  it('a plain move offers its fromDay when it is today or later, never a past day', () => {
    const chained = { workoutPublicId: 'A', firstDueDay: day(-2) };
    for (const from of [day(0), day(3)])
      expect(moveBackOffer(chained, { fromDay: from, toDay: day(5) }, undefined, TODAY)).toEqual({
        kind: 'yes',
        toDay: from,
      });
    expect(moveBackOffer(chained, { fromDay: day(-1), toDay: day(5) }, undefined, TODAY)).toEqual({
      kind: 'no',
    });
  });

  it('a first move is decided by the matching re-read entry’s flag', () => {
    const receipt = { fromDay: day(1), toDay: day(3) };
    const flagged = [moved('A', day(1), day(3), { canMoveBack: true })];
    const unflagged = [moved('A', day(1), day(3))];
    expect(moveBackOffer(request, receipt, flagged, TODAY)).toEqual({ kind: 'yes', toDay: day(1) });
    expect(moveBackOffer(request, receipt, unflagged, TODAY)).toEqual({ kind: 'no' });
  });

  it('waits while no entry matches: the list from before the move, none, or another move', () => {
    const receipt = { fromDay: day(1), toDay: day(3) };
    // The list from before the move: the entry on its first due day, with no fromDay (C-N4).
    expect(moveBackOffer(request, receipt, [occ('A', day(1))], TODAY)).toEqual({ kind: 'wait' });
    expect(moveBackOffer(request, receipt, undefined, TODAY)).toEqual({ kind: 'wait' });
    // A chain that moved on since: its flag is T1 → T2's, never this move's.
    const movedOnSince = [
      occ('A', day(4), { firstDueDay: day(1), fromDay: day(3), canMoveBack: true }),
    ];
    expect(moveBackOffer(request, receipt, movedOnSince, TODAY)).toEqual({ kind: 'wait' });
    // The same workout and days, but another move's fromDay (a replay after D → X → T1, C-5).
    const otherFrom = [
      occ('A', day(3), { firstDueDay: day(1), fromDay: day(2), canMoveBack: true }),
    ];
    expect(moveBackOffer(request, receipt, otherFrom, TODAY)).toEqual({ kind: 'wait' });
    // Another workout with the same two days.
    const other = [moved('B', day(1), day(3), { canMoveBack: true })];
    expect(moveBackOffer(request, receipt, other, TODAY)).toEqual({ kind: 'wait' });
    // The same workout, another occurrence (first due another day).
    const sibling = [occ('A', day(3), { firstDueDay: day(8), fromDay: day(1), canMoveBack: true })];
    expect(moveBackOffer(request, receipt, sibling, TODAY)).toEqual({ kind: 'wait' });
  });
});

describe('movedOn: the rows’ "Moved" lines', () => {
  it('this program’s moved entries from today on, in the list’s order', () => {
    const list = [
      moved('A', day(-3), day(-1)),
      occ('B', day(0)),
      moved('C', day(-1), day(0)),
      moved('S', day(1), day(2), { program: P2 }),
      // A chain D → T1 → T2: listed once, its own day is firstDueDay.
      occ('D', day(4), { firstDueDay: day(1), fromDay: day(3) }),
    ];
    expect(movedOn(list, 'p1', TODAY).map((o) => [o.name, o.firstDueDay, o.onDay])).toEqual([
      ['C', day(-1), day(0)],
      ['D', day(1), day(4)],
    ]);
  });

  it('absent occurrences list nothing', () => {
    expect(movedOn(undefined, 'p1', TODAY)).toEqual([]);
  });
});

describe('hasADayToMoveTo: whether a day card offers Move day', () => {
  const everyDay = Array.from({ length: MOVE_AHEAD_DAYS + 1 }, (_, i) => occ('A', day(i)));

  it('🔴 no for a workout already on every day in reach, started ones counted', () => {
    expect(hasADayToMoveTo(everyDay, 'A', TODAY)).toBe(false);
    const started = everyDay.map((o, i) => (i ? o : { ...o, started: true as const }));
    expect(hasADayToMoveTo(started, 'A', TODAY)).toBe(false);
  });

  it('yes once one day does not have it, whatever other workouts do', () => {
    expect(hasADayToMoveTo(everyDay.slice(1), 'A', TODAY)).toBe(true);
    expect(hasADayToMoveTo(everyDay, 'B', TODAY)).toBe(true);
  });
});

describe('missedOccurrences: what today’s page offers', () => {
  const missed = (list: Occurrence[], programs = ['p1', 'p2']) =>
    missedOccurrences(list, programs, TODAY).map((o) => `${o.name} ${o.firstDueDay}`);

  it('the days before today, newest first, back to the window’s edge by the first due day', () => {
    const edge = -MISSED_MOVE_WINDOW_DAYS;
    const list = [
      occ('Too old', day(edge - 1)),
      moved('Too old, moved', day(edge - 1), day(-2)),
      occ('Edge', day(edge)),
      moved('Moved, then missed', day(-5), day(-3)),
      occ('S', day(-1), { program: P2 }),
      occ('Today', day(0)),
    ];
    expect(missed(list)).toEqual([
      `S ${day(-1)}`,
      `Moved, then missed ${day(-5)}`,
      `Edge ${day(edge)}`,
    ]);
  });

  it('🔴 not one that was started, nor one from a program the athlete has left', () => {
    const list = [
      occ('Started', day(-2), { started: true }),
      occ('Left', day(-2), { program: P2 }),
      occ('A', day(-2)),
    ];
    expect(missed(list, ['p1'])).toEqual([`A ${day(-2)}`]);
  });

  it('not one that every day in reach already has', () => {
    const list = Array.from({ length: MOVE_AHEAD_DAYS + 3 }, (_, i) => occ('Daily', day(i - 2)));
    expect(missed(list)).toEqual([]);
    expect(missed(list.slice(0, -1))).toHaveLength(2);
  });

  it('those due again today come after the rest', () => {
    const list = [occ('A', day(-4)), occ('Routine', day(-1)), occ('Routine', day(0))];
    expect(missed(list)).toEqual([`A ${day(-4)}`, `Routine ${day(-1)}`]);
    // Today's is under way: nothing is left to do instead, so the newest comes first again.
    list[2] = occ('Routine', day(0), { started: true });
    expect(missed(list)).toEqual([`Routine ${day(-1)}`, `A ${day(-4)}`]);
  });
});
