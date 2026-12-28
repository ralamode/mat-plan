import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { WEEKDAYS } from '../day';
import { uuidSchema } from '../id';
import { CONTRACT_SCHEMAS, EXAMPLE } from '../test-support/contract-schemas';
import { code } from '../test-support/source-graph';
import { inputHas, isUuid, isUuidNode, uuidsIn } from '../test-support/deep-keys';
import { dayPlanSchema } from './day-shapes';
import { everyTypeOnce, familyProgram, fixtureIds, heavyADraft } from './fixtures';
import { lowerCaseUuidSchema } from './pieces';
import * as writes from './writes';
import {
  assignDraftSchema,
  occurrencesSchema,
  programOrderSchema,
  programViewSchema,
  saveWorkoutSchema,
  weekDraftSchema,
  weekRepeatsAWorkout,
  workoutDraftSchema,
} from './program-shapes';

/**
 * Contract change C25: an id has one spelling after the parse.
 *
 * Postgres reads `0193A2B4-…` and `0193a2b4-…` as one uuid; a `Set`, a `Map` and `===` read them as
 * two. So every id in this contract is handed back in lower case, and a list that must not repeat
 * an id refuses the same id written in two cases.
 */

/**
 * The fixtures' ids are all digits (`00000000-0000-7000-8000-…`), so upper-casing one changes
 * nothing. These give every id in a value the same six letters in its first group, in one case or
 * the other; the rest of the id is kept, so two ids stay two.
 */
const LETTERS = 'abcdef00';
function spell<T>(value: T, letters: string): T {
  if (typeof value === 'string') {
    return (isUuid(value) ? letters + value.slice(letters.length) : value) as T;
  }
  if (Array.isArray(value)) return value.map((v) => spell(v, letters)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, spell(v, letters)])) as T;
  }
  return value;
}
const lower = <T>(value: T): T => spell(value, LETTERS);
const upper = <T>(value: T): T => spell(value, LETTERS.toUpperCase());

const { profile: A_PROFILE, program: A_PROGRAM, workout: A_WORKOUT, day: A_DAY } = EXAMPLE;
const week = familyProgram.week;
const [firstCard, secondCard] = heavyADraft.items;
if (!firstCard || !secondCard) throw new Error('heavy-a-draft needs two cards');

/**
 * Every schema of the contract that reads an id, with an input it accepts: **the registry's rows
 * whose example holds one** (`test-support/contract-schemas.ts`), of every class. A schema added to
 * the contract is added there, and is held to C25 here with no edit. One row more: a day with
 * every tracking type, which reaches ids the registry's day does not.
 */
const READS_AN_ID: Array<[string, z.ZodType, unknown]> = [
  ...CONTRACT_SCHEMAS.filter((entry) => uuidsIn(entry.example).length > 0).map(
    (entry): [string, z.ZodType, unknown] => [entry.name, entry.schema, entry.example],
  ),
  ['a day with every type', dayPlanSchema, everyTypeOnce],
];

describe('an id has one spelling after the parse (C25)', () => {
  it('reaches the write schemas on the `/program/writes` subpath, not only the barrel', () => {
    // The table is the registry's, and the registry lists the subpath; a table built from the
    // barrel's exports would silently skip what moved off it. Every subpath schema is held, except
    // the named ones that take no id (PR 3), each checked to take none.
    const TAKES_NO_ID = new Set([
      'householdNameSchema',
      'setupResultSchema',
      // GROUP-1: a group's rename names no group (plan decision 2), and its answer carries no id.
      'renameHouseholdSchema',
      'renameHouseholdResultSchema',
      'starterSlugSchema',
      // PR 5's receipts: days and weekdays only.
      'moveWorkoutResultSchema',
      'changeDaysResultSchema',
    ]);
    const takesAnId = (schema: z.ZodType) => inputHas(schema, isUuidNode);
    const subpath = Object.entries(writes as Record<string, unknown>).filter(
      (entry): entry is [string, z.ZodType] => entry[1] instanceof z.ZodType,
    );
    // Every exempt name is still on the subpath, so none is a stale entry that is never visited.
    expect(subpath.map(([name]) => name)).toEqual(expect.arrayContaining([...TAKES_NO_ID]));
    // The detector's controls: it sees the id in a write that takes one, and none in a result.
    expect(takesAnId(writes.setupHouseholdSchema)).toBe(true);
    expect(takesAnId(writes.copyStarterSchema)).toBe(true);
    expect(takesAnId(writes.moveWorkoutSchema)).toBe(true);
    expect(takesAnId(writes.setupResultSchema)).toBe(false);
    const names = READS_AN_ID.map(([name]) => name);
    for (const [name, schema] of subpath) {
      if (TAKES_NO_ID.has(name)) expect(takesAnId(schema), `${name} takes an id`).toBe(false);
      else expect(names, name).toContain(name);
    }
  });

  it('takes a uuid in either case and hands it back in lower case', () => {
    const quiet = lower(A_PROGRAM);
    const shouted = upper(A_PROGRAM);
    // The premise: the two differ, and they are one id to anything that folds case. The app-wide
    // schema folds it too since the root fix (`../id.ts`); it kept the caller's spelling until then.
    expect(shouted).not.toBe(quiet);
    expect(shouted.toLowerCase()).toBe(quiet);
    expect(uuidSchema.parse(shouted)).toBe(quiet);
    expect(lowerCaseUuidSchema.parse(shouted)).toBe(quiet);
    expect(lowerCaseUuidSchema.parse(quiet)).toBe(quiet);
    // Still a uuid check: lower-casing is all it adds.
    expect(lowerCaseUuidSchema.safeParse('P1').success).toBe(false);
    expect(lowerCaseUuidSchema.safeParse(` ${quiet}`).success).toBe(false);
    expect(lowerCaseUuidSchema.nullable().parse(null)).toBeNull();
  });

  it.each(READS_AN_ID)('%s: an upper-case id parses to the lower-case one', (_, schema, input) => {
    // The premise: the input holds an id, and the two spellings of it differ.
    expect(uuidsIn(input).length).toBeGreaterThan(0);
    expect(uuidsIn(upper(input))).not.toEqual(uuidsIn(lower(input)));
    expect(uuidsIn(upper(input)).map((id) => id.toLowerCase())).toEqual(uuidsIn(lower(input)));
    // 🔴 Every id the parse hands back is lower case, wherever it sits in the shape, and the
    // whole answer is the one the lower-case input gets.
    const parsed = schema.parse(upper(input));
    expect(uuidsIn(parsed)).toEqual(uuidsIn(lower(input)));
    expect(parsed).toEqual(schema.parse(lower(input)));
  });

  it("🔴 no shape names an id any way but the contract's", () => {
    // The table above covers the schemas that exist. This covers the next field added: the
    // contract has one way to say "an id", and it is `lowerCaseUuidSchema`, never the app-wide
    // `uuidSchema` it is made from. Every source file of `program/` is read, comments out, so a
    // shape in a new file is held too; `pieces.ts` is where the one is made from the other. A
    // second validator anywhere (`z.uuid()`) is `../id.test.ts`'s scan, not repeated here.
    const directory = fileURLToPath(new URL('./', import.meta.url));
    const sources = readdirSync(directory).filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.test.ts') && file !== 'pieces.ts',
    );
    expect(sources).toEqual(expect.arrayContaining(['program-shapes.ts', 'day-shapes.ts']));
    for (const file of sources) {
      expect(code(join(directory, file)), file).not.toMatch(/\buuidSchema\b/);
    }
    for (const file of ['program-shapes.ts', 'day-shapes.ts']) {
      expect(code(join(directory, file)), file).toMatch(/\blowerCaseUuidSchema\b/);
    }
  });
});

describe('an id written in two cases is one id (C25)', () => {
  it('refuses two cards whose ids differ only in case, on load and on save', () => {
    const one = lower(firstCard);
    const other = lower(secondCard);
    const twin = { ...other, prescriptionClientId: upper(one.prescriptionClientId) };
    // The premise: the same two cards under their own ids are a draft that saves, in either case.
    expect(saveWorkoutSchema.safeParse({ ...heavyADraft, items: [one, other] }).success).toBe(true);
    expect(
      saveWorkoutSchema.safeParse({ ...heavyADraft, items: [one, upper(other)] }).success,
    ).toBe(true);
    for (const schema of [workoutDraftSchema, saveWorkoutSchema]) {
      const result = schema.safeParse({ ...heavyADraft, items: [one, twin] });
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((issue) => issue.message)).toContain(
        'each card has its own prescriptionClientId',
      );
    }
  });

  it('refuses a workout twice on a day, a program twice in an order, an athlete twice in a Put on', () => {
    const slot = { workoutPublicId: lower(A_WORKOUT), label: null };
    const saves = (first: unknown[]) =>
      weekDraftSchema.safeParse({ programPublicId: A_PROGRAM, days: { ...week, 0: first } })
        .success;
    expect(saves([slot])).toBe(true);
    expect(saves([slot, { ...slot, workoutPublicId: upper(A_WORKOUT) }])).toBe(false);

    const orders = (programPublicIds: string[]) =>
      programOrderSchema.safeParse({ profilePublicId: A_PROFILE, programPublicIds }).success;
    expect(orders([lower(A_PROGRAM), upper(fixtureIds.program('p2'))])).toBe(true);
    expect(orders([lower(A_PROGRAM), upper(A_PROGRAM)])).toBe(false);

    const assigns = (profilePublicIds: string[]) =>
      assignDraftSchema.safeParse({
        programPublicId: A_PROGRAM,
        profilePublicIds,
        from: A_DAY,
        weekdays: [...WEEKDAYS],
      }).success;
    expect(assigns([lower(A_PROFILE), upper(fixtureIds.athlete('a2'))])).toBe(true);
    expect(assigns([lower(A_PROFILE), upper(A_PROFILE)])).toBe(false);

    // 0b-iii: a workout listed twice on one day, its id in two cases.
    const occurrence = {
      programPublicId: A_PROGRAM,
      workoutPublicId: lower(A_WORKOUT),
      name: 'Heavy A',
      programName: 'Spring',
      firstDueDay: A_DAY,
      onDay: A_DAY,
    };
    const lists = (second: string) =>
      occurrencesSchema.safeParse([occurrence, { ...occurrence, workoutPublicId: second }]).success;
    expect(lists(upper(fixtureIds.workout('w3')))).toBe(true);
    expect(lists(upper(A_WORKOUT))).toBe(false);
  });

  it('holds a program page’s week to its workouts whatever case the week names them in', () => {
    // `programViewSchema` checks each slot against a Set of the page's workouts.
    const page = lower(familyProgram);
    expect(programViewSchema.safeParse({ ...page, week: upper(page.week) }).success).toBe(true);
    // And still refuses a slot for a workout the page does not list.
    const stray = { workoutPublicId: upper(fixtureIds.workout('w5')), label: null };
    expect(
      programViewSchema.safeParse({ ...page, week: { ...page.week, 0: [stray] } }).success,
    ).toBe(false);
  });
});

describe('weekRepeatsAWorkout: why a refused week was refused (C25)', () => {
  const programPublicId = A_PROGRAM;
  const slot = (workoutPublicId: unknown, label: string | null = null) => ({
    workoutPublicId,
    label,
  });
  const withSunday = (...slots: unknown[]) => ({ programPublicId, days: { ...week, 0: slots } });
  const heavy = lower(A_WORKOUT);
  const light = lower(fixtureIds.workout('w3'));

  it('finds one workout twice on a day, in one spelling or two', () => {
    expect(weekRepeatsAWorkout(withSunday(slot(heavy), slot(heavy, 'Evening')))).toBe(true);
    expect(weekRepeatsAWorkout(withSunday(slot(heavy), slot(upper(A_WORKOUT))))).toBe(true);
    expect(weekRepeatsAWorkout(withSunday(slot(upper(A_WORKOUT)), slot(light), slot(heavy)))).toBe(
      true,
    );
  });

  it('finds a repeat on any day of the week, not only the first', () => {
    for (const day of WEEKDAYS) {
      // Every other day is as the program page holds it; only this one names a workout twice.
      const days = { ...week, [day]: [slot(heavy), slot(upper(A_WORKOUT), 'Evening')] };
      expect(weekRepeatsAWorkout({ programPublicId, days }), `day ${day}`).toBe(true);
      expect(weekDraftSchema.safeParse({ programPublicId, days }).success, `day ${day}`).toBe(
        false,
      );
      // And with that day set right again, the week is no repeat.
      const once = { ...week, [day]: [slot(heavy)] };
      expect(weekRepeatsAWorkout({ programPublicId, days: once }), `day ${day}`).toBe(false);
    }
  });

  it('agrees with the schema: a week it calls a repeat never parses', () => {
    for (const twice of [
      withSunday(slot(heavy), slot(heavy)),
      withSunday(slot(heavy), slot(upper(A_WORKOUT))),
    ]) {
      expect(weekRepeatsAWorkout(twice)).toBe(true);
      expect(weekDraftSchema.safeParse(twice).success).toBe(false);
    }
    // And the week a program page holds is no repeat, and parses.
    const asSaved = { programPublicId, days: week };
    expect(weekRepeatsAWorkout(asSaved)).toBe(false);
    expect(weekDraftSchema.safeParse(asSaved).success).toBe(true);
  });

  it('is not fooled by two different workouts, or one workout on two days', () => {
    expect(weekRepeatsAWorkout(withSunday(slot(heavy), slot(upper(light))))).toBe(false);
    expect(
      weekRepeatsAWorkout({
        programPublicId,
        days: { ...week, 0: [slot(heavy)], 2: [slot(heavy)] },
      }),
    ).toBe(false);
  });

  it('counts any repeat, whatever else is wrong with the draft', () => {
    const tooLong = 'x'.repeat(500);
    expect(weekRepeatsAWorkout(withSunday(slot(heavy, tooLong), slot(heavy)))).toBe(true);
    expect(weekRepeatsAWorkout({ days: { 0: [slot(heavy), slot(heavy)] } })).toBe(true);
  });

  it('never calls a slot with no id, or with an id that is no uuid, a repeat', () => {
    expect(weekRepeatsAWorkout(withSunday({}, {}))).toBe(false);
    expect(weekRepeatsAWorkout(withSunday(null, null))).toBe(false);
    expect(weekRepeatsAWorkout(withSunday(slot('w2'), slot('w2')))).toBe(false);
    expect(weekRepeatsAWorkout(withSunday(slot(7), slot(7)))).toBe(false);
  });

  it('takes anything', () => {
    for (const junk of [
      undefined,
      null,
      7,
      'week',
      [],
      {},
      { days: null },
      { days: 'x' },
      { days: { 0: 'x' } },
    ]) {
      expect(weekRepeatsAWorkout(junk)).toBe(false);
    }
  });
});
