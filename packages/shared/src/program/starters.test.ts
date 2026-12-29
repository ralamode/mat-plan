import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CATALOG_MOVEMENTS } from '../catalog/data';
import { WEEKDAYS } from '../day';
import { TRACKING_TYPE } from '../movements';
import { FREE_TEXT_NOTE_MAX } from '../text';
import { programView, workoutDraft } from './fixtures/build';
import { STARTER_SLUGS } from './program-shapes';
import {
  DAILY_FIVE,
  STARTERS,
  starterWorld,
  type StarterDefinition,
  type StarterItem,
} from './starters';

/** The maintainer's confirmed record (`daily-five-default.md:8`): the source every dose is checked against. */
const RECORD = readFileSync(
  resolve(import.meta.dirname, '../../../../docs/programs/daily-five-default.md'),
  'utf8',
);

/** The record's library-name mapping ("Library names (2026-12-01)"): its old slugs to the library's. */
const RENAMED: Record<string, string> = {
  neck_isometric: 'neck_isometric_hold',
  'push-ups': 'push-up',
  'deep-squat_hold': 'deep_squat_hold',
  inverted_rows: 'inverted_row',
  'hollow-body_hold': 'hollow_hold',
};

type RecordRow = { slug: string; sets: number; target: string; howTo: string };

/** The rows of "## The seeded program"'s table, as the record writes them. */
function recordRows(): RecordRow[] {
  const section = RECORD.split('## The seeded program')[1]!.split('**Finisher')[0]!;
  return section
    .split('\n')
    .filter((line) => /^\| \d+\s+\|/.test(line))
    .map((line) => {
      const cells = line.split('|').map((c) => c.trim());
      const slug = cells[2]!.replace(/`/g, '');
      return {
        slug: RENAMED[slug] ?? slug,
        sets: Number(cells[3]),
        target: cells[4]!,
        howTo: cells[6]!,
      };
    });
}

/**
 * The record's "How to do it" as a person reads it (board ruling `lane/feat-starter/four-choices`,
 * 2026-12-27): its markdown, the dated aside and the code name taken out, "idx 4" said by the
 * exercise's name, and a per-side dose's "Each side." first. Nothing else is changed.
 */
function forAPerson(row: RecordRow): string {
  const text = row.howTo
    .replace(/\*\*/g, '')
    .replace(' (no side holds; maintainer, 2026-12-01)', '')
    .replace(' (`inverted_rows`)', '')
    .replace('idx 4', 'the deep squat hold')
    .replace(/'/g, '’');
  return row.target.endsWith('/side') ? `Each side. ${text}` : text;
}

/** O2: a set with no fixed target (an open "max" set) is refused. */
function hasFixedTargets(item: StarterItem): boolean {
  const whole = (n: number | undefined) => n !== undefined && Number.isInteger(n) && n > 0;
  if (!whole(item.sets)) return false;
  if (item.trackingType === TRACKING_TYPE.reps) return whole(item.reps) && item.sec === undefined;
  return whole(item.sec) && item.reps === undefined;
}

describe('The Daily Five is the maintainer’s confirmed record (K11)', () => {
  it('the record still says it is confirmed', () => {
    expect(RECORD).toContain('**Status: CONFIRMED by the maintainer, 2026-12-01**');
  });

  it('has the record’s eight items, in its order, each with the record’s dose', () => {
    const rows = recordRows();
    expect(rows).toHaveLength(8);
    expect(DAILY_FIVE.items.map((i) => i.slug)).toEqual(rows.map((r) => r.slug));
    for (const [i, row] of rows.entries()) {
      const item = DAILY_FIVE.items[i]!;
      expect(item.sets, row.slug).toBe(row.sets);
      const amount = Number(row.target.replace(/s?(\/side)?$/, ''));
      if (/^\d+s(\/side)?$/.test(row.target)) {
        expect(item, row.slug).toMatchObject({
          trackingType: TRACKING_TYPE.time_sets,
          sec: amount,
        });
      } else {
        expect(item, row.slug).toMatchObject({ trackingType: TRACKING_TYPE.reps, reps: amount });
      }
    }
  });

  it('each note is the record’s "How to do it", with only the ruled edits', () => {
    for (const [i, row] of recordRows().entries()) {
      expect(DAILY_FIVE.items[i]!.note, row.slug).toBe(forAPerson(row));
    }
  });

  it('every item is a library movement, under the library’s name and type', () => {
    for (const item of DAILY_FIVE.items) {
      const movement = CATALOG_MOVEMENTS.find((m) => m.slug === item.slug);
      expect(movement, item.slug).toBeDefined();
      expect({ name: movement!.name, type: movement!.trackingType }).toEqual({
        name: item.name,
        type: item.trackingType,
      });
    }
  });

  it('every note and the description fit the contract’s note', () => {
    for (const text of [DAILY_FIVE.description, ...DAILY_FIVE.items.map((i) => i.note)]) {
      expect(text.length).toBeLessThanOrEqual(FREE_TEXT_NOTE_MAX);
      expect(text).not.toMatch(/[\n\r`*]/);
    }
  });

  it('🔴 the description says only what the record says, its dose included', () => {
    const minutes = /\*\*duration:\*\* ~(\d+–\d+) min/.exec(RECORD)![1];
    const [, kit] = /\*\*notes:\*\* ([^.]+\.)/.exec(RECORD.replace(/\n\s+/g, ' '))!;
    const [, finisher] = /\*\*Finisher[^*]*\*\* (\d+ [^.]+\.)/.exec(RECORD)!;
    expect(DAILY_FIVE.description).toBe(`About ${minutes} minutes. ${kit} Finish with ${finisher}`);
  });

  it('is named as the record names it, on every day', () => {
    expect(RECORD).toContain('**name / slug:** "Daily Five" → `daily_five`');
    expect(DAILY_FIVE).toMatchObject({ name: 'Daily Five', slug: 'daily_five' });
    expect(DAILY_FIVE.weekdays).toEqual([...WEEKDAYS]);
  });

  it('every starter slug has its definition, and nothing else does', () => {
    expect(Object.keys(STARTERS)).toEqual([...STARTER_SLUGS]);
    for (const slug of STARTER_SLUGS) expect(STARTERS[slug].slug).toBe(slug);
  });
});

describe('O2: every set of a starter has a fixed target', () => {
  it.each(Object.values(STARTERS).flatMap((s) => s.items.map((i) => [s.slug, i] as const)))(
    '%s: %o',
    (_, item) => {
      expect(hasFixedTargets(item)).toBe(true);
    },
  );

  it('refuses an open "max" set, so the check can fail', () => {
    const max: StarterItem = { ...DAILY_FIVE.items[1]!, reps: undefined };
    expect(hasFixedTargets(max)).toBe(false);
    expect(hasFixedTargets({ ...DAILY_FIVE.items[0]!, sec: undefined })).toBe(false);
    expect(hasFixedTargets({ ...DAILY_FIVE.items[0]!, sets: 0 })).toBe(false);
  });
});

describe('starterWorld: what the writer and the screen read is the constant, row for row', () => {
  const today = '2026-12-27';
  const { world, programId, slugOf } = starterWorld(DAILY_FIVE, today);
  const program = world.programs.find((p) => p.id === programId)!;
  const workout = program.workouts[0]!;
  const draft = workoutDraft(world, programId, workout.wid);

  it('one program and one workout, both named the starter, with its description', () => {
    expect(world.programs).toHaveLength(1);
    expect(program.workouts).toHaveLength(1);
    expect({ program: program.name, workout: draft.name, description: draft.description }).toEqual({
      program: DAILY_FIVE.name,
      workout: DAILY_FIVE.name,
      description: DAILY_FIVE.description,
    });
  });

  it('every name, set, rep, second and note equals the constant’s row, in order', () => {
    const out = draft.items.map((d, i) => ({
      slug: slugOf.get(workout.items[i]!.iid),
      name: d.itemName,
      trackingType: d.trackingType,
      sets: d.sets,
      reps: d.targetReps,
      sec: d.quantities.find((q) => q.unit === 'sec')?.value ?? null,
      other: d.quantities.filter((q) => q.unit !== 'sec'),
      note: d.notes,
      superset: d.superset,
      restAfter: d.restAfter,
    }));
    expect(out).toEqual(
      DAILY_FIVE.items.map((item) => ({
        slug: item.slug,
        name: item.name,
        trackingType: item.trackingType,
        sets: item.sets,
        reps: item.reps === undefined ? null : String(item.reps),
        sec: item.sec ?? null,
        other: [],
        note: item.note,
        superset: null,
        restAfter: null,
      })),
    );
  });

  it('the week holds the workout on each of the starter’s weekdays, and nobody is on it', () => {
    const view = programView(world, programId);
    for (const day of WEEKDAYS) {
      expect(
        view.week[day].map((s) => s.workoutPublicId),
        String(day),
      ).toEqual(DAILY_FIVE.weekdays.includes(day) ? [view.workouts[0]!.workoutPublicId] : []);
    }
    expect(view).toMatchObject({ name: DAILY_FIVE.name, athletes: [], today });
    expect(view.workouts).toMatchObject([{ name: DAILY_FIVE.name, itemCount: 8 }]);
  });

  it('refuses a starter with more items than the world has keys', () => {
    const many: StarterDefinition = {
      ...DAILY_FIVE,
      items: Array.from({ length: 27 }, () => DAILY_FIVE.items[2]!),
    };
    expect(() => starterWorld(many, today)).toThrow(/more items/);
  });
});
