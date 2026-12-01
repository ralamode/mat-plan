import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { quantitySlotSchema } from '../quantity-slots';
import { CONTRACT_SCHEMAS, contractSchemasOf } from '../test-support/contract-schemas';
import {
  schemaNodesWith,
  schemaPropertiesNamed,
  schemaPropertyNames,
  valueKeys,
} from '../test-support/deep-keys';
import * as contract from './index';
import {
  DAY_PLAN_FIXTURES,
  laterBuildDayAsRead,
  PROGRAM_LIST_FIXTURES,
  PROGRAM_VIEW_FIXTURES,
  todayTwoPrograms,
  WORKOUT_DRAFT_FIXTURES,
} from './fixtures';
import * as tolerant from './tolerant';
import { tolerantDayPlanSchema } from './tolerant';
import * as writes from './writes';
import { readValueOriginSchema } from './value-origins';

/**
 * **The read-shape proof** (Beta 1 spec K12, L5; chunk 0 plan, PR 2). A read or a result carries no
 * `movedBy` and no `clientId`: who moved a workout is not shown to anyone (spec § Delta 2), and a
 * request's `clientId` is the caller's, never something a read hands back. Every proof below reads
 * the one registry (`test-support/contract-schemas.ts`) through the one walker
 * (`test-support/deep-keys.ts`), so a shape added to the contract is held to it with no edit here.
 */

/** Never in a read or a result. */
const NOT_READ = ['movedBy', 'clientId'] as const;
/** ADR 0010 §5's names, taken by no schema of any class. PR 1 proves both are dropped today. */
const RESERVED = ['confirmed', 'revision'] as const;

/** The JSON Schema of what a schema ACCEPTS: the contract's ids transform, so `io: 'input'`. */
const jsonOf = (schema: z.ZodType) => {
  const { $schema: _, ...json } = z.toJSONSchema(schema, { io: 'input' }) as Record<
    string,
    unknown
  >;
  return json;
};
const namesOf = (schema: z.ZodType) => schemaPropertyNames(jsonOf(schema));

/**
 * **The modules whose schemas are the contract**: the root barrel's `program/`, and each subpath that
 * holds a contract schema (`/program/tolerant`, `/program/writes`). A module added to the contract (PR 3's setup shapes) is added here once.
 */
const CONTRACT_MODULES: Record<string, Record<string, unknown>> = {
  'program/index': contract,
  'program/tolerant': tolerant,
  'program/writes': writes,
};

describe('the registry holds the whole contract', () => {
  const contractSchemas = Object.entries(CONTRACT_MODULES).flatMap(([module, exports]) =>
    Object.entries(exports)
      .filter(([name, value]) => name.endsWith('Schema') && value instanceof z.ZodType)
      .map(([name, schema]) => ({ module, name, schema })),
  );

  it('lists every schema the contract exports, as a read, an input, a result or a piece', () => {
    // The premise: the modules have schemas, and the barrel's two schema factories are not among them.
    expect(contractSchemas.length).toBeGreaterThan(40);
    expect(contractSchemas.map(({ name }) => name)).not.toContain('shortTextSchema');
    const registered = new Map(CONTRACT_SCHEMAS.map((entry) => [entry.name, entry.schema]));
    for (const { module, name, schema } of contractSchemas) {
      // 🔴 An export in no class fails here: register it in `contract-schemas.ts`.
      expect(registered.get(name), `${module}: ${name} is not in the registry`).toBe(schema);
    }
  });

  it('names each schema once, by its export, and each example parses', () => {
    const names = CONTRACT_SCHEMAS.map((entry) => entry.name);
    expect(new Set(names).size).toBe(names.length);
    const exported = new Map(contractSchemas.map(({ name, schema }) => [name, schema]));
    for (const entry of CONTRACT_SCHEMAS) {
      expect(exported.get(entry.name), entry.name).toBe(entry.schema);
      const parsed = entry.schema.safeParse(entry.example);
      expect(parsed.success, `${entry.name}: ${parsed.error?.message}`).toBe(true);
    }
  });

  it('classes every answer schema as a result, so the read proof cannot skip one', () => {
    const answers = CONTRACT_SCHEMAS.filter((entry) => entry.name.endsWith('ResultSchema'));
    expect(answers.length).toBeGreaterThan(2);
    for (const { name, class: schemaClass } of answers) expect(schemaClass, name).toBe('result');
  });
});

describe('a read or a result carries no movedBy and no clientId (K12, L5)', () => {
  // Every class but an input, which names its own `clientId`. A piece is held too: a read or a
  // result registered as a piece by mistake is still caught.
  const held = CONTRACT_SCHEMAS.filter((entry) => entry.class !== 'input');

  it('holds every read, result and piece schema, at any depth', () => {
    // The premise: the new answers are held.
    expect(held.map((entry) => entry.name)).toEqual(
      expect.arrayContaining(['dayPlanSchema', 'extraResultSchema', 'copyStarterResultSchema']),
    );
    for (const { name, schema } of held) {
      const names = namesOf(schema);
      for (const key of NOT_READ) expect(names.has(key), `${name} names ${key}`).toBe(false);
    }
  });

  it('is a walk that reaches depth, through anyOf and oneOf', () => {
    // `entryPublicId` sits under a nullable object (`logged`) inside three arrays (workouts, items,
    // rows); a nullable object is an `anyOf` in JSON Schema.
    const day = namesOf(contract.dayPlanSchema);
    expect(day.has('entryPublicId')).toBe(true);
    expect(day.has('prescribedText')).toBe(true);
    // A result is a discriminated union, so every key of its success is inside a union: the top
    // level declares no properties of its own, and `hiddenAt` is still found.
    const result = jsonOf(contract.rowResultSchema);
    expect(result.properties).toBeUndefined();
    expect(Array.isArray(result.oneOf) || Array.isArray(result.anyOf)).toBe(true);
    expect(schemaPropertyNames(result).has('hiddenAt')).toBe(true);
  });

  it('catches a clientId on a nullable object inside an array (control)', () => {
    // The shape a regression would most likely take: a key deep in an optional part of a read.
    const leaky = z.object({
      rows: z.array(
        z.object({ logged: z.object({ clientId: contract.lowerCaseUuidSchema }).nullable() }),
      ),
    });
    expect(namesOf(leaky).has('clientId')).toBe(true);
  });

  it('finds neither key in any fixture, the later build’s day included', () => {
    const fixtures = {
      ...DAY_PLAN_FIXTURES,
      ...WORKOUT_DRAFT_FIXTURES,
      ...PROGRAM_LIST_FIXTURES,
      ...PROGRAM_VIEW_FIXTURES,
      'later-build-day-as-read': laterBuildDayAsRead,
    };
    // The premise: the four FAM-1 maps and the later build are all here.
    expect(Object.keys(fixtures).length).toBeGreaterThan(30);
    for (const [name, fixture] of Object.entries(fixtures)) {
      const keys = valueKeys(fixture);
      for (const key of NOT_READ) expect(keys.has(key), `${name} holds ${key}`).toBe(false);
    }
  });

  it('drops both keys from a day that a producer sent them on', () => {
    const [first, ...rest] = todayTwoPrograms.workouts;
    if (!first) throw new Error('today-two-programs has no workout');
    const sent = {
      ...todayTwoPrograms,
      workouts: [
        {
          ...first,
          movedBy: 'Parent',
          clientId: contract.lowerCaseUuidSchema.parse(first.workoutPublicId),
        },
        ...rest,
      ],
    };
    // The premise: the payload holds both keys before the parse.
    expect(valueKeys(sent).has('movedBy')).toBe(true);
    const parsed = contract.dayPlanSchema.parse(sent);
    const keys = valueKeys(parsed);
    for (const key of NOT_READ) expect(keys.has(key)).toBe(false);
    expect(parsed).toEqual(todayTwoPrograms);
  });
});

describe('ADR 0010 §5’s reserved names, across the registry', () => {
  it('no schema of any class names confirmed or revision', () => {
    for (const { name, schema } of CONTRACT_SCHEMAS) {
      const names = namesOf(schema);
      for (const key of RESERVED) expect(names.has(key), `${name} names ${key}`).toBe(false);
    }
  });
});

describe('the tolerant repair’s key names have one meaning in a day', () => {
  it('every slot is a quantity slot, and every origin is a read origin', () => {
    const day = jsonOf(contract.dayPlanSchema);
    const slots = schemaPropertiesNamed(day, 'slot');
    const origins = schemaPropertiesNamed(day, 'origin');
    // The premise: both are found, where a quantity and an origin sit (a prescription's target, a
    // logged row's values and origins, PREVIOUS, an un-ticked row).
    expect(slots.length).toBeGreaterThan(1);
    expect(origins.length).toBeGreaterThan(1);
    // `tolerant.ts` rewrites a `slot` and an `origin` wherever it meets one, so a key of either name
    // that meant something else would be repaired as if it were a slot or an origin.
    for (const slot of slots) expect(slot).toEqual(jsonOf(quantitySlotSchema));
    for (const origin of origins) expect(origin).toEqual(jsonOf(readValueOriginSchema));
  });

  it('reaches record keys too: the day’s one text-keyed record is restAfter, and it is never repaired', () => {
    // A record's keys are data, not declared names, so the walk above cannot see a key `slot` or
    // `origin` in one. This lists every record in a day instead: `restAfter` is the only one, keyed
    // by a superset's group, which a person types.
    // Every node that declares `propertyNames` is a record, wherever it sits: under `items`, or
    // inside a nullable's `anyOf`.
    const records = schemaNodesWith(jsonOf(contract.dayPlanSchema), 'propertyNames');
    expect(records).toHaveLength(1);
    expect(records[0]).toMatch(/\.properties\.restAfter$/);
    // Control: the search finds a record that is nullable, and one inside a list.
    const hidden = z.object({
      a: z.record(z.string(), z.string()).nullable(),
      b: z.array(z.record(z.string(), z.string())),
    });
    expect(schemaNodesWith(jsonOf(hidden), 'propertyNames')).toHaveLength(2);
    // So a group named `slot` or `origin` is rest text, and the repair leaves both as they are.
    const [first, ...rest] = todayTwoPrograms.workouts;
    if (!first) throw new Error('today-two-programs has no workout');
    const sent = {
      ...todayTwoPrograms,
      workouts: [{ ...first, restAfter: { slot: 'Rest 90 s', origin: 'Rest 60 s' } }, ...rest],
    };
    expect(contract.dayPlanSchema.parse(sent)).toEqual(sent);
    expect(tolerantDayPlanSchema.parse(sent)).toEqual(sent);
  });

  it('the tolerant reader declares exactly the day’s names: the wrapper hides nothing', () => {
    expect(contractSchemasOf('read').map((entry) => entry.name)).toContain('tolerantDayPlanSchema');
    // A `z.preprocess` converts as its inner schema (chunk 0 plan, assumption A3).
    expect(namesOf(tolerantDayPlanSchema)).toEqual(namesOf(contract.dayPlanSchema));
  });
});
