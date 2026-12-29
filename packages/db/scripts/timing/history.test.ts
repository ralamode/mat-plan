import { ENTRY_STATUS } from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import {
  FIVE_YEARS_DAYS,
  HISTORY_MOVEMENTS,
  HISTORY_UNTIL,
  type HistoryDay,
  type HistoryEntry,
  historyOf,
  NEVER_LOGGED_MOVEMENT,
} from './history';

const GROUPS = Array.from({ length: 10 }, (_, i) => i);
const make = (group: number, seed = 1) => historyOf({ seed, group, until: HISTORY_UNTIL });
const histories = GROUPS.map((group) => make(group));
const [first] = histories as [HistoryDay[]];
const entriesOf = (days: HistoryDay[]) => days.flatMap((d) => d.entries);

/** How many days an athlete has a live row for a movement. */
function daysOn(days: HistoryDay[], movement: string): number {
  return days.filter((d) => d.entries.some((e) => e.movement === movement && !e.hidden)).length;
}

/** A row's content, without its ids. */
const content = (days: HistoryDay[]) =>
  entriesOf(days).map((e) => [
    e.kind,
    e.movement,
    e.value,
    e.status,
    e.sets.map((s) => [s.reps, s.weight]),
  ]);

describe('historyOf', () => {
  it('makes the same rows from the same seed', () => {
    expect(make(0)).toEqual(first);
  });

  it('gives another group, and another seed, other content and not only other ids', () => {
    expect(content(histories[1]!)).not.toEqual(content(first));
    expect(content(make(0, 2))).not.toEqual(content(first));
  });

  it('gives no two rows one id, in any group', () => {
    const ids = histories.flatMap((days) =>
      days.flatMap((d) => [
        ...(d.session ? [d.session.publicId, d.session.clientId] : []),
        ...d.entries.flatMap((e) => [
          e.publicId,
          e.clientId,
          ...e.sets.flatMap((s) => [s.publicId, s.clientId, s.weightClientId]),
        ]),
      ]),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('covers five years, oldest first, up to the last day', () => {
    const days = first.map((d) => d.day);
    expect(days).toEqual([...days].sort());
    expect(days.at(-1)! <= HISTORY_UNTIL).toBe(true);
    const span = (Date.parse(days.at(-1)!) - Date.parse(days[0]!)) / 86_400_000;
    expect(span).toBeGreaterThan(FIVE_YEARS_DAYS - 7);
    expect(span).toBeLessThan(FIVE_YEARS_DAYS);
  });

  it('holds every kind of row a real history does', () => {
    const entries = entriesOf(first);
    const has = (test: (e: HistoryEntry) => boolean) => expect(entries.some(test)).toBe(true);
    for (const kind of ['strength', 'program', 'extra', 'weighIn', 'habit'] as const) {
      has((e) => e.kind === kind && !e.hidden);
    }
    has((e) => e.hidden);
    has((e) => e.status === ENTRY_STATUS.skipped);
    has((e) => e.sets.some((s) => s.status === ENTRY_STATUS.sub_failure));
  });

  it('gives every program row one set, as the app stores it', () => {
    const program = entriesOf(first).filter((e) => e.kind === 'program');
    expect(program.every((e) => e.sets.length === 1 && e.planned !== null)).toBe(true);
  });

  it('gives an added exercise its reps and no weight, the same on every set, as the app stores it', () => {
    const extras = entriesOf(first).filter((e) => e.kind === 'extra');
    for (const { sets } of extras) {
      expect(sets.map((s) => s.weight)).toEqual([null, null, null]);
      expect(new Set(sets.map((s) => s.reps)).size).toBe(1);
    }
  });

  it.each([
    ['a main lift', HISTORY_MOVEMENTS.main, 450, 540],
    ['a usual one', HISTORY_MOVEMENTS.usual, 220, 290],
    ['a rare one', HISTORY_MOVEMENTS.rare, 25, 80],
    ['the one that stopped', HISTORY_MOVEMENTS.stopped, 40, 52],
  ] as const)('puts %s on as many days as the plan says, in every group', (_, slugs, low, high) => {
    for (const days of histories) {
      for (const slug of slugs) {
        const n = daysOn(days, slug);
        expect(n, slug).toBeGreaterThanOrEqual(low);
        expect(n, slug).toBeLessThanOrEqual(high);
      }
    }
  });

  it('stops the stopped one after the first year, and never logs the other', () => {
    const [stopped] = HISTORY_MOVEMENTS.stopped;
    const last = first.filter((d) => d.entries.some((e) => e.movement === stopped)).at(-1)!;
    expect(last.day < '2023-01-01').toBe(true);
    for (const days of histories) expect(daysOn(days, NEVER_LOGGED_MOVEMENT)).toBe(0);
  });
});
