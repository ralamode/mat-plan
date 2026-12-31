import { globSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import * as catalogOption from '../catalog/option';
import * as clearDayShapes from '../clear-day-shapes';
import * as groupShapes from '../group/shapes';
import * as hide from '../hide';
import * as historyShapes from '../history/shapes';
import * as historyWrites from '../history/writes';
import * as sharedRoot from '../index';
import * as practiceShapes from '../practice-shapes';
import * as progressShapes from '../progress/shapes';
import * as setupShapes from '../setup-shapes';
import { quantitySlotSchema } from '../quantity-slots';
import * as streakFacts from '../streak/facts';
import * as streakShapes from '../streak/shapes';
import { CONTRACT_SCHEMAS, contractSchemasOf } from '../test-support/contract-schemas';
import {
  schemaNodesWhere,
  schemaNodesWith,
  schemaPropertiesNamed,
  schemaPropertyNames,
  valueKeys,
} from '../test-support/deep-keys';
import { SRC } from '../test-support/source-graph';
import * as dueness from './dueness';
import * as contract from './index';
import * as prescribedText from './prescribed-text';
import * as scheduleRules from './schedule-rules';
import * as starters from './starters';
import { laterBuildDayAsRead, todayTwoPrograms } from './fixtures';
import { READ_FIXTURE_MAPS } from './fixtures/pending';
import * as tolerant from './tolerant';
import { tolerantDayPlanSchema } from './tolerant';
import * as keptWeightsForm from './kept-weights-form';
import * as weightCheck from './weight-check';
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
 * holds a contract schema (`/program/tolerant`, `/program/writes`), and household setup's words
 * (`setup-shapes`, PR 3: zod-free today, listed so a schema added there is held). `program/dueness`
 * (chunk 0 PR 7a) and `program/schedule-rules` (PR 8a) hold no schema either: the G1 due rule and
 * the schedule write rules, nor `program/weight-check` and
 * `program/kept-weights-form` (chunk 9 plan R19, R20), nor `program/starters` (chunk 2w 2w10), listed
 * because each is a `./program/*` subpath and so a schema added there is held. The three older ones beside
 * `program/` (`hide`, `practice-shapes`, `clear-day-shapes`) and the movement library's two reads
 * (`catalog/option`) joined in Beta 1 gate 2, F0, with the streak's two. A module added
 * to the contract is added here once; the walk below fails on one that is not.
 */
const CONTRACT_MODULES: Record<string, Record<string, unknown>> = {
  'catalog/option': catalogOption,
  'clear-day-shapes': clearDayShapes,
  'group/shapes': groupShapes,
  hide,
  'history/shapes': historyShapes,
  'history/writes': historyWrites,
  'practice-shapes': practiceShapes,
  'program/dueness': dueness,
  'program/index': contract,
  'program/prescribed-text': prescribedText,
  'program/schedule-rules': scheduleRules,
  'program/starters': starters,
  'program/tolerant': tolerant,
  'program/weight-check': weightCheck,
  'program/kept-weights-form': keptWeightsForm,
  'program/writes': writes,
  'progress/shapes': progressShapes,
  'setup-shapes': setupShapes,
  'streak/facts': streakFacts,
  'streak/shapes': streakShapes,
};

/**
 * **The modules whose schemas are not the contract**, each with why, and the schemas it may export.
 * The names are listed so that a schema ADDED to one of these is a decision too: it goes on this
 * list, or it is the contract's and is registered.
 */
const NOT_THE_CONTRACT: Record<string, { why: string; schemas: readonly string[] }> = {
  'activity-categories': { why: 'a list of words', schemas: ['activityCategorySchema'] },
  'activity-shapes': { why: 'a list of words', schemas: ['activityInputShapeSchema'] },
  bodyweight: {
    why: 'the weigh-in form’s input, read from FormData by an action older than the contract',
    schemas: ['logBodyweightSchema', 'editBodyweightSchema'],
  },
  'catalog-activity-types': { why: 'a seed row', schemas: ['activityTypeSeedRowSchema'] },
  'catalog-metrics': { why: 'a seed row', schemas: ['metricDefinitionSeedRowSchema'] },
  'catalog-movements': { why: 'a seed row', schemas: ['movementSeedRowSchema'] },
  'catalog/entry': {
    why: 'the movement library’s own records',
    schemas: ['catalogInstructionsSchema', 'catalogMediaSchema', 'catalogMovementSchema'],
  },
  'catalog/vocabulary': {
    why: 'lists of words',
    schemas: [
      'equipmentSchema',
      'muscleSchema',
      'modalitySchema',
      'supervisionSchema',
      'mediaKindSchema',
    ],
  },
  date: { why: 'a building block: a calendar day', schemas: ['isoDaySchema'] },
  day: { why: 'a building block: a weekday', schemas: ['weekdaySchema'] },
  enums: {
    why: 'lists of words',
    schemas: [
      'profileKindSchema',
      'householdRoleSchema',
      'muscleRoleSchema',
      'entryKindSchema',
      'entryStatusSchema',
      'setStatusSchema',
    ],
  },
  id: { why: 'a building block: an id', schemas: ['uuidSchema'] },
  metrics: { why: 'lists of words', schemas: ['metricValueTypeSchema', 'metricAggregationSchema'] },
  movements: {
    why: 'lists of words, and a movement’s name as text',
    schemas: [
      'movementPatternSchema',
      'trackingTypeSchema',
      'movementLabelSchema',
      'movementNameSchema',
    ],
  },
  profiles: {
    why: 'the athlete forms’ inputs, read from FormData by actions older than the contract',
    schemas: [
      'athleteNameSchema',
      'renameAthleteSchema',
      'athleteActionSchema',
      'addAthleteSchema',
    ],
  },
  programming: {
    why: 'lists of words, and seed rows',
    schemas: [
      'dayRoleSchema',
      'programBlockKindSchema',
      'prescriptionTargetSeedRowSchema',
      'prescriptionSeedRowSchema',
      'programBlockSeedRowSchema',
    ],
  },
  'quantity-slots': { why: 'a list of words', schemas: ['quantitySlotSchema'] },
  readiness: { why: 'a list of words', schemas: ['gateColorSchema'] },
  routine: {
    why: 'the older activity list’s stored settings',
    schemas: ['routineKeySchema', 'routineItemSchema', 'routineConfigSchema'],
  },
  sessions: { why: 'lists of words', schemas: ['sessionTypeSchema', 'sessionStatusSchema'] },
  strength: { why: 'a building block: a rep count', schemas: ['numericSetSchema'] },
  text: { why: 'a building block: a note as text', schemas: ['freeTextNoteSchema'] },
  units: { why: 'lists of words', schemas: ['unitDimensionSchema', 'unitSchema'] },
};

/** Each schema a module exports by name. A function that builds one is not seen until it is called. */
const schemasIn = (exports: Record<string, unknown>) =>
  Object.entries(exports).filter(
    (entry): entry is [string, z.ZodType] => entry[1] instanceof z.ZodType,
  );

describe('every module of the package that exports a schema is accounted for', () => {
  const modules = new Map<string, Record<string, unknown>>();

  // The whole package is loaded, the movement library's data included, so this has its own time limit.
  beforeAll(async () => {
    const files = globSync('**/*.ts', { cwd: SRC, exclude: (file) => file.endsWith('.test.ts') });
    for (const file of files) {
      const name = file.replace(/\.ts$/, '').split(sep).join('/');
      modules.set(name, (await import(join(SRC, file))) as Record<string, unknown>);
    }
  }, 60_000);

  /**
   * The schemas `loaded` exports that are neither the contract's nor listed as not. A schema is
   * matched by itself, not by its module, so a file that only passes on another's (`program/pieces`
   * through `program/index`, the root barrel) needs no line of its own.
   */
  const unaccounted = (loaded: ReadonlyMap<string, Record<string, unknown>>) => {
    const known = new Set<unknown>(
      Object.values(CONTRACT_MODULES).flatMap((exports) =>
        schemasIn(exports).map(([, schema]) => schema),
      ),
    );
    for (const [module, { schemas }] of Object.entries(NOT_THE_CONTRACT)) {
      for (const name of schemas) known.add(loaded.get(module)?.[name]);
    }
    return [...loaded].flatMap(([module, exports]) =>
      schemasIn(exports)
        .filter(([, schema]) => !known.has(schema))
        .map(([name]) => `${module}: ${name}`),
    );
  };

  it('finds none that is neither registered nor listed as not the contract', () => {
    // The premise: the walk reached the package, its folders included.
    expect(modules.size).toBeGreaterThan(80);
    expect([...modules.keys()]).toEqual(
      expect.arrayContaining(['index', 'hide', 'program/writes', 'catalog/entry']),
    );
    // 🔴 A name here is a schema no proof in this file sees.
    expect(
      unaccounted(modules),
      'What an action takes or a screen receives: add its module to CONTRACT_MODULES and the schema to ' +
        'contract-schemas.ts, on its own subpath and not in the root barrel. Only a list of words, a seed ' +
        'row, a building block or an older form goes in NOT_THE_CONTRACT, with the reason.',
    ).toEqual([]);
  });

  it('finds a new module’s schema, and one added to a listed module (control)', () => {
    const planted = new Map(modules);
    planted.set('streak/shapes', { streakSchema: z.object({ days: z.number() }), DAYS: 28 });
    planted.set('text', { ...modules.get('text'), newTextSchema: z.string() });
    expect(unaccounted(planted).sort()).toEqual([
      'streak/shapes: streakSchema',
      'text: newTextSchema',
    ]);
  });

  it('lists no module twice, and no schema its module has stopped exporting', () => {
    for (const [module, { schemas }] of Object.entries(NOT_THE_CONTRACT)) {
      expect(Object.keys(CONTRACT_MODULES), module).not.toContain(module);
      const exported = schemasIn(modules.get(module) ?? {}).map(([name]) => name);
      expect(exported, module).toEqual(expect.arrayContaining([...schemas]));
    }
    // Nothing is both: a registered schema cannot also be called not the contract.
    // By the schema itself, so another name does not hide it. `uuidSchema` is the one that is both: the
    // contract's `lowerCaseUuidSchema` is an alias of it (`program/pieces.ts`).
    const registered = new Set<unknown>(CONTRACT_SCHEMAS.map((entry) => entry.schema));
    const listed = Object.entries(NOT_THE_CONTRACT).flatMap(([module, { schemas }]) =>
      schemas.map((name) => ({ name, schema: modules.get(module)?.[name] })),
    );
    expect(listed.filter(({ schema }) => registered.has(schema)).map(({ name }) => name)).toEqual([
      'uuidSchema',
    ]);
    // And by name, so a listed schema cannot share a registered one's.
    const registeredNames = new Set(CONTRACT_SCHEMAS.map((entry) => entry.name));
    expect(listed.filter(({ name }) => registeredNames.has(name))).toEqual([]);
    // An answer is the contract's, whatever reason is given.
    expect(listed.filter(({ name }) => name.endsWith('ResultSchema'))).toEqual([]);
  });
});

describe('the registry holds the whole contract', () => {
  const contractSchemas = Object.entries(CONTRACT_MODULES).flatMap(([module, exports]) =>
    Object.entries(exports)
      .filter(([, value]) => value instanceof z.ZodType)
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
    // 🔴 This is what fails if a module leaves `CONTRACT_MODULES`: its schemas are still registered
    // and no listed module exports them, so a proof never stops seeing what moved off the barrel.
    expect(Object.keys(CONTRACT_MODULES)).toContain('program/writes');
    for (const entry of CONTRACT_SCHEMAS) {
      expect(exported.get(entry.name), entry.name).toBe(entry.schema);
      const parsed = entry.schema.safeParse(entry.example);
      expect(parsed.success, `${entry.name}: ${parsed.error?.message}`).toBe(true);
    }
  });

  it('lists every `./program/*` subpath the package exports, the fixtures (both subpaths) aside', () => {
    // A subpath nobody lists here is one whose schemas no proof sees.
    const manifest = JSON.parse(
      readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
    ) as { exports: Record<string, string> };
    const subpaths = Object.keys(manifest.exports)
      .filter((key) => key.startsWith('./program/') && !key.startsWith('./program/fixtures'))
      .map((key) => key.slice(2));
    expect(subpaths.length).toBeGreaterThan(2);
    for (const subpath of subpaths) expect(Object.keys(CONTRACT_MODULES)).toContain(subpath);
  });

  it('classes every answer schema as a result, so the read proof cannot skip one', () => {
    const answers = CONTRACT_SCHEMAS.filter((entry) => entry.name.endsWith('ResultSchema'));
    expect(answers.length).toBeGreaterThan(2);
    for (const { name, class: schemaClass } of answers) expect(schemaClass, name).toBe('result');
  });
});

/**
 * The action schemas in the root barrel since before chunk 0's amendment (2026-12-01): FAM-1's, then
 * the older practice, hide and clear ones. Frozen: a NEW write's input and result go on a subpath of
 * their own, and moving these is a tech-debt row of its own (docs/tech-debt.md), measured before it
 * is done.
 */
const WRITES_ALREADY_IN_THE_BARREL = new Set([
  'workoutDraftSchema',
  'saveWorkoutSchema',
  'weekDraftSchema',
  'createProgramSchema',
  'renameProgramSchema',
  'newItemSchema',
  'assignDraftSchema',
  'takeOffSchema',
  'programOrderSchema',
  'copyDraftSchema',
  'rowWriteSchema',
  'rowUntickSchema',
  'rowRetickSchema',
  'rowAmendSchema',
  'rowResultSchema',
  // Registered in Beta 1 gate 2, F0; in the barrel from their first PRs.
  'hideEntriesSchema',
  'restoreHiddenSchema',
  'logPracticeSchema',
  'editPracticeSchema',
  'practiceAmendResultSchema',
  'clearDaySchema',
  'clearDayResultSchema',
  'restoreClearSchema',
  'restoreClearResultSchema',
]);

/** The contract modules the root barrel re-exports. Frozen: a new one is a subpath of its own. */
const MODULES_IN_THE_BARREL = new Set([
  'catalog/option',
  'clear-day-shapes',
  'hide',
  'practice-shapes',
  'program/index',
]);

describe('a contract module has one way in (Beta 1 gate 2, F0)', () => {
  it('puts no schema of a module outside the frozen list in the root barrel, reads and pieces too', () => {
    const inTheBarrel = new Set<unknown>(schemasIn(sharedRoot).map(([, schema]) => schema));
    // The module's own schemas: `program/pieces`' ones reach several modules, and are the barrel's.
    const listed = new Set<unknown>(
      Object.entries(CONTRACT_MODULES)
        .filter(([module]) => MODULES_IN_THE_BARREL.has(module))
        .flatMap(([, exports]) => schemasIn(exports).map(([, schema]) => schema)),
    );
    for (const [module, exports] of Object.entries(CONTRACT_MODULES)) {
      const shipped = schemasIn(exports).filter(([, schema]) => inTheBarrel.has(schema));
      // The control: a listed module really is there, so the list cannot go stale.
      if (MODULES_IN_THE_BARREL.has(module)) expect(shipped.length, module).toBeGreaterThan(0);
      // 🔴 `@mat-plan/shared` is what a client component imports: a schema here ships to every route.
      else
        expect(
          shipped.filter(([, s]) => !listed.has(s)).map(([name]) => name),
          module,
        ).toEqual([]);
    }
  });

  it('publishes every module outside the barrel as a subpath of its own', () => {
    const { exports } = JSON.parse(
      readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
    ) as { exports: Record<string, string> };
    for (const [module, own] of Object.entries(CONTRACT_MODULES)) {
      if (MODULES_IN_THE_BARREL.has(module) || schemasIn(own).length === 0) continue;
      expect(Object.keys(exports), module).toContain(`./${module}`);
    }
  });
});

describe('a write’s schemas are not client JavaScript (chunk 0 plan § Amendment, 2026-12-01)', () => {
  it('keeps every registered input and result out of the root barrel, the frozen list aside', () => {
    const writes = CONTRACT_SCHEMAS.filter(
      (entry) => entry.class === 'input' || entry.class === 'result',
    );
    // The premise: the subpath's writes are among them, setup's included.
    expect(writes.map((entry) => entry.name)).toEqual(
      expect.arrayContaining([
        'addExtraSchema',
        'extraResultSchema',
        'copyStarterResultSchema',
        'setupHouseholdSchema',
        'setupResultSchema',
        'moveWorkoutSchema',
        'moveWorkoutResultSchema',
        'changeDaysSchema',
        'changeDaysResultSchema',
        'saveWorkoutResultSchema',
        'putOnResultSchema',
        'restoreAthleteSchema',
      ]),
    );
    for (const { name } of writes) {
      if (WRITES_ALREADY_IN_THE_BARREL.has(name)) continue;
      // 🔴 `@mat-plan/shared` is what a client component imports: a schema here ships to every route.
      expect(sharedRoot, `${name} is in the root barrel`).not.toHaveProperty(name);
    }
    // The control: the frozen list names schemas that are still there, so it cannot go stale.
    for (const name of WRITES_ALREADY_IN_THE_BARREL) expect(sharedRoot, name).toHaveProperty(name);
  });
});

describe('a read or a result carries no movedBy and no clientId (K12, L5)', () => {
  // `clientId` is an input's own; `movedBy` is no shape's, inputs included (K6: it comes from the
  // session). A piece is held too, so a read or a result registered as a piece is still caught.
  const notInputs = CONTRACT_SCHEMAS.filter((entry) => entry.class !== 'input');

  it('holds every schema to movedBy, and every read, result and piece to clientId, at any depth', () => {
    // The premise: the new answers are held.
    expect(notInputs.map((entry) => entry.name)).toEqual(
      expect.arrayContaining([
        'dayPlanSchema',
        'extraResultSchema',
        'copyStarterResultSchema',
        'moveWorkoutResultSchema',
        'changeDaysResultSchema',
      ]),
    );
    for (const { name, schema, class: schemaClass } of CONTRACT_SCHEMAS) {
      const names = namesOf(schema);
      expect(names.has('movedBy'), `${name} names movedBy`).toBe(false);
      if (schemaClass !== 'input')
        expect(names.has('clientId'), `${name} names clientId`).toBe(false);
    }
  });

  it('finds no loose object in a read or a result: only a record takes keys it does not name', () => {
    // A `z.looseObject` would pass any key, `movedBy` included, past the name check above.
    const open = (node: Record<string, unknown>) =>
      'additionalProperties' in node &&
      node.additionalProperties !== false &&
      !('propertyNames' in node);
    for (const { name, schema } of notInputs) {
      expect(schemaNodesWhere(jsonOf(schema), open), name).toEqual([]);
    }
    // The control: a loose object is found.
    const loose = z.object({ rows: z.array(z.looseObject({ set: z.number() })) });
    expect(schemaNodesWhere(jsonOf(loose), open)).toHaveLength(1);
  });

  it('is a walk that reaches depth, through anyOf and oneOf', () => {
    // `logged` is a nullable object: its keys are reached only through its `anyOf`, three arrays
    // down (workouts, items, rows). A walker that stopped at `anyOf` finds none of them.
    const day = jsonOf(contract.dayPlanSchema);
    const [logged] = schemaPropertiesNamed(day, 'logged') as Array<Record<string, unknown>>;
    expect(logged?.properties).toBeUndefined();
    expect(Array.isArray(logged?.anyOf)).toBe(true);
    const inLogged = schemaPropertyNames(logged);
    expect(inLogged.has('entryPublicId')).toBe(true);
    expect(inLogged.has('prescribedText')).toBe(true);
    // A result is a discriminated union, so every key of its success is inside a union: the top
    // level declares no properties of its own, and `hiddenAt` is still found.
    const result = jsonOf(contract.rowResultSchema);
    expect(result.properties).toBeUndefined();
    expect(Array.isArray(result.oneOf) || Array.isArray(result.anyOf)).toBe(true);
    expect(schemaPropertyNames(result).has('hiddenAt')).toBe(true);
  });

  it('reaches a move on a day in all three places, the ones inside a list included (PR 5, 0b-iii)', () => {
    // `canMoveBack` is on a moved-in workout (inside `workouts`), on a moved-away one (inside
    // `movedAway`, an optional list) and on an occurrence (inside `occurrences`, another):
    // a walker that stopped at an optional or an array misses one.
    const day = jsonOf(contract.dayPlanSchema);
    const holders = schemaNodesWhere(
      day,
      (node) => typeof node.properties === 'object' && 'canMoveBack' in (node.properties as object),
    );
    expect(holders).toHaveLength(3);
    // …and the property walker the movedBy and clientId proof uses reaches all three as well.
    expect(schemaPropertiesNamed(day, 'canMoveBack')).toHaveLength(3);
    for (const key of ['movedAway', 'workouts', 'occurrences']) {
      expect(
        holders.some((path) => path.includes(key)),
        key,
      ).toBe(true);
    }
    expect(namesOf(contract.dayPlanSchema).has('movedBy')).toBe(false);
  });

  it('reaches the occurrences on the program view, inside its athletes (0b-iii)', () => {
    const view = jsonOf(contract.programViewSchema);
    const holders = schemaNodesWhere(
      view,
      (node) => typeof node.properties === 'object' && 'onDay' in (node.properties as object),
    );
    expect(holders).toHaveLength(1);
    expect(holders[0]).toContain('athletes');
    expect(holders[0]).toContain('occurrences');
    expect(namesOf(contract.programViewSchema).has('started')).toBe(true);
    expect(namesOf(contract.programViewSchema).has('movedBy')).toBe(false);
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
      ...Object.assign({}, ...Object.values(READ_FIXTURE_MAPS)),
      'later-build-day-as-read': laterBuildDayAsRead,
    };
    // The premise: every read map, main and pending (P47), and the later build are all here.
    expect(Object.keys(fixtures)).toEqual(
      expect.arrayContaining(['today-two-programs', 'worst-case-day', 'worst-case-program']),
    );
    expect(Object.keys(fixtures).length).toBeGreaterThan(45);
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
