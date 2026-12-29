import {
  assertLocalDbUrl,
  HOUSEHOLD_ROLE,
  PROFILE_KIND,
  PROGRAM_BLOCK_KIND,
  SEED_ACTIVITY_TYPE_KEYS,
  SEED_METRIC_KEYS,
  SESSION_TYPE,
  UNIT_DIMENSION_BY_CODE,
} from '@mat-plan/shared';
import { and, count, getTableName, gte, inArray, isNull, max, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgTable } from 'drizzle-orm/pg-core';

import { createDb, createDbPool, type Schema, schema } from '../../src/client';
import { type OwnerScope, ownerScope } from '../../src/scope';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { insertHouseholdMember } from '../../src/writers/ownership';

import {
  countHistory,
  HISTORY_MOVEMENTS,
  type HistoryDay,
  historyIds,
  historyOf,
  type HistoryShapeName,
  NEVER_LOGGED_MOVEMENT,
  WORKOUT_COUNT,
  workoutMovements,
} from './history';

/**
 * Loads the invented history into a local database that is migrated and seeded
 * ([plan](../../../../docs/plans/v1-16-timing-run.md) D6).
 *
 * Plain bulk inserts, never the writers: they would take minutes, and they are not what is timed. The
 * database's own checks still hold every row. Rows go in by day across all the groups, as real use
 * writes them: loading group by group would put one athlete's rows side by side and flatter a read.
 */

type Db = NodePgDatabase<Schema>;

/** What a read is timed on: a movement of each kind (plan D4). */
export type HistoryCase = { name: string; movementId: number; movementPublicId: string };
export type LoadedHistory = {
  /** The first group's owner scope and athlete. */
  scope: OwnerScope;
  profileId: number;
  profilePublicId: string;
  until: string;
  cases: HistoryCase[];
};

export type HistoryOptions = {
  seed: number;
  until: string;
  groups: number;
  days?: number;
  shape?: HistoryShapeName;
  /** A login to make the first group's owner. */
  owner?: string;
  /** Leave autovacuum off on the loaded tables, for a database that is timed and then dropped. */
  holdStill?: boolean;
  /** The most bind parameters in one insert. Postgres allows 65,535. */
  maxParameters?: number;
};

const CONTEXT = 'the timing history';
const UNIT = 'lb';
const HISTORY_TABLES = [
  schema.sessions,
  schema.entries,
  schema.entrySets,
  schema.entrySetQuantities,
] as const;

/** Load into the database at `url`, refused before it connects unless it is on this machine. */
export async function loadHistory(url: string, options: HistoryOptions): Promise<LoadedHistory> {
  assertLocalDbUrl(url, CONTEXT);
  const pool = createDbPool(url);
  try {
    return await fillHistory(createDb(pool), options);
  } finally {
    await pool.end();
  }
}

/** {@link loadHistory}'s inserts, on a handle. Only it and its test call this: it cannot tell where
 * the handle points. */
export async function fillHistory(db: Db, options: HistoryOptions): Promise<LoadedHistory> {
  const { seed, until, days, shape, maxParameters = 20_000 } = options;

  /** Insert in as few statements as the parameter limit allows, in the order given. */
  async function insertAll<T extends PgTable>(table: T, rows: T['$inferInsert'][]): Promise<void> {
    if (rows.length === 0) return;
    const size = Math.max(1, Math.floor(maxParameters / Object.keys(rows[0]!).length));
    for (let at = 0; at < rows.length; at += size) {
      await db
        .insert(table)
        .overridingSystemValue()
        .values(rows.slice(at, at + size));
    }
  }

  const slugs = [...Object.values(HISTORY_MOVEMENTS).flat(), NEVER_LOGGED_MOVEMENT];
  const library = await db
    .select({
      id: schema.movements.id,
      publicId: schema.movements.publicId,
      slug: schema.movements.slug,
      name: schema.movements.name,
    })
    .from(schema.movements)
    .where(and(inArray(schema.movements.slug, slugs), isNull(schema.movements.householdId)));
  const movementOf = (slug: string) => {
    const movement = library.find((m) => m.slug === slug);
    if (!movement) throw new Error(`${CONTEXT}: the movement library has no ${slug}`);
    return movement;
  };
  const activities = await db
    .select({
      id: schema.activityTypes.id,
      key: schema.activityTypes.key,
      unit: schema.activityTypes.defaultUnit,
    })
    .from(schema.activityTypes);
  const activityOf = (key: string) => {
    const activity = activities.find((a) => a.key === key);
    if (!activity) throw new Error(`${CONTEXT}: no activity type ${key}`);
    return activity;
  };

  // Both lists are complete before the first row goes in.
  slugs.forEach(movementOf);

  const groups = [];
  for (let group = 0; group < options.groups; group += 1) {
    const nextId = historyIds(group);
    const people = await insertGroup(db, group, nextId, movementOf);
    groups.push({ ...people, days: historyOf({ seed, group, until, days, shape, nextId }) });
  }
  const timed = groups[0];
  if (!timed) throw new Error(`${CONTEXT}: at least one group`);

  const nextOf = async (table: (typeof HISTORY_TABLES)[number]) => {
    const [row] = await db.select({ last: max(table.id) }).from(table);
    return (row?.last ?? 0) + 1;
  };
  // The ids are given here, in day order, so a child row needs no look-up of its parent's.
  const first = {
    sessions: await nextOf(schema.sessions),
    entries: await nextOf(schema.entries),
    sets: await nextOf(schema.entrySets),
    weights: await nextOf(schema.entrySetQuantities),
  };
  const rows = {
    sessions: [] as (typeof schema.sessions.$inferInsert & { id: number })[],
    entries: [] as (typeof schema.entries.$inferInsert & { id: number })[],
    sets: [] as (typeof schema.entrySets.$inferInsert & { id: number })[],
    weights: [] as (typeof schema.entrySetQuantities.$inferInsert & { id: number })[],
  };

  const byDay = new Map<string, { group: (typeof groups)[number]; day: HistoryDay }[]>();
  for (const group of groups) {
    for (const day of group.days) {
      const onDay = byDay.get(day.day) ?? [];
      onDay.push({ group, day });
      byDay.set(day.day, onDay);
    }
  }
  const lift = activityOf(SEED_ACTIVITY_TYPE_KEYS.scLift);
  const weighIn = activityOf(SEED_ACTIVITY_TYPE_KEYS.weighIn);
  for (const date of [...byDay.keys()].sort()) {
    for (const { group, day } of byDay.get(date)!) {
      const at = (minute: number) => new Date(Date.parse(`${date}T00:00:00Z`) + minute * 60_000);
      const sessionId = first.sessions + rows.sessions.length;
      if (day.session) {
        const { workout, program, publicId, clientId } = day.session;
        const created = at(17 * 60);
        rows.sessions.push({
          id: sessionId,
          publicId,
          clientId,
          profileId: group.profileId,
          activityDate: date,
          sessionType: program ? SESSION_TYPE.workout : SESSION_TYPE.strength,
          workoutId: program ? group.workouts[workout]!.id : null,
          workoutName: program ? group.workouts[workout]!.name : null,
          createdAt: created,
          updatedAt: created,
        });
      }
      for (const entry of day.entries) {
        const id = first.entries + rows.entries.length;
        const created = at(entry.minute);
        const movement = entry.movement === null ? null : movementOf(entry.movement);
        const activity =
          entry.kind === 'weighIn' ? weighIn : entry.activity ? activityOf(entry.activity) : lift;
        const inSession = entry.kind === 'strength' || entry.kind === 'program';
        rows.entries.push({
          id,
          publicId: entry.publicId,
          clientId: entry.clientId,
          profileId: group.profileId,
          activityDate: date,
          kind: entry.kind === 'weighIn' ? 'bodyweight' : null,
          unit: entry.kind === 'habit' ? (activity.unit ?? 'count') : UNIT,
          valueNum: entry.value === null ? null : String(entry.value),
          metricKey: entry.kind === 'weighIn' ? SEED_METRIC_KEYS.bodyweight : null,
          activityTypeId: activity.id,
          movementId: movement?.id ?? null,
          movementName: movement?.name ?? null,
          sessionId: inSession ? sessionId : null,
          prescriptionId: entry.planned
            ? group.workouts[entry.planned.workout]!.prescriptions[entry.planned.idx]!
            : null,
          prescriptionSet: entry.planned?.set ?? null,
          status: entry.status,
          createdAt: created,
          updatedAt: created,
          deletedAt: entry.hidden ? created : null,
        });
        for (const set of entry.sets) {
          const setId = first.sets + rows.sets.length;
          rows.sets.push({
            id: setId,
            publicId: set.publicId,
            clientId: set.clientId,
            entryId: id,
            idx: set.idx,
            reps: set.reps,
            status: set.status,
            createdAt: created,
            updatedAt: created,
          });
          rows.weights.push({
            id: first.weights + rows.weights.length,
            clientId: set.weightClientId,
            entrySetId: setId,
            slot: 'primary',
            dimension: UNIT_DIMENSION_BY_CODE[UNIT],
            unit: UNIT,
            valueNum: String(set.weight),
            createdAt: created,
            updatedAt: created,
          });
        }
      }
    }
  }

  if (options.holdStill) {
    for (const table of HISTORY_TABLES) {
      await db.execute(sql`alter table ${table} set (autovacuum_enabled = false)`);
    }
  }
  await insertAll(schema.sessions, rows.sessions);
  await insertAll(schema.entries, rows.entries);
  await insertAll(schema.entrySets, rows.sets);
  await insertAll(schema.entrySetQuantities, rows.weights);

  const expected = groups.map((g) => countHistory(g.days));
  for (const [table, from, name] of [
    [schema.sessions, first.sessions, 'sessions'],
    [schema.entries, first.entries, 'entries'],
    [schema.entrySets, first.sets, 'sets'],
    [schema.entrySetQuantities, first.weights, 'weights'],
  ] as const) {
    const [stored] = await db.select({ n: count() }).from(table).where(gte(table.id, from));
    const wanted = expected.reduce((n, c) => n + c[name], 0);
    if (stored?.n !== wanted) {
      throw new Error(`${CONTEXT}: stored ${stored?.n} ${name}, not the ${wanted} it made`);
    }
    // The next row a writer adds takes its id from the sequence, which giving ids does not move.
    if (wanted > 0) {
      const sequence = sql`pg_get_serial_sequence(${`public.${getTableName(table)}`}, 'id')`;
      await db.execute(sql`select setval(${sequence}, ${from + wanted - 1})`);
    }
    await db.execute(sql`vacuum (analyze) ${table}`);
  }

  const cases = [
    ['a main lift', HISTORY_MOVEMENTS.main[0]],
    ['a rare one', HISTORY_MOVEMENTS.rare[0]],
    ['one stopped years ago', HISTORY_MOVEMENTS.stopped[0]],
    ['one never logged', NEVER_LOGGED_MOVEMENT],
  ] as const;
  const scope = householdScopeForScript(timed.householdId);
  if (options.owner) {
    await insertHouseholdMember(
      db,
      scope,
      {
        publicId: historyIds(options.groups)(),
        clerkUserId: options.owner,
        role: HOUSEHOLD_ROLE.owner,
      },
      { kind: 'byHand' },
    );
  }
  const owner = ownerScope(scope);
  if (!owner) throw new Error(`${CONTEXT}: the first group's scope is not an owner's`);
  return {
    scope: owner,
    profileId: timed.profileId,
    profilePublicId: timed.profilePublicId,
    until,
    cases: cases.map(([name, slug]) => {
      const { id, publicId } = movementOf(slug);
      return { name, movementId: id, movementPublicId: publicId };
    }),
  };
}

/** One group: its athlete, and a program of four workouts with their exercises. */
async function insertGroup(
  db: Db,
  group: number,
  nextId: () => string,
  movementOf: (slug: string) => { id: number },
) {
  const id = async (rows: Promise<{ id: number }[]>) => (await rows)[0]!.id;
  const householdId = await id(
    db
      .insert(schema.households)
      .values({ publicId: nextId(), name: `Timing group ${group + 1}` })
      .returning({ id: schema.households.id }),
  );
  const profilePublicId = nextId();
  const profileId = await id(
    db
      .insert(schema.profiles)
      .values({
        publicId: profilePublicId,
        name: `Timing athlete ${group + 1}`,
        kind: PROFILE_KIND.kid,
        householdId,
      })
      .returning({ id: schema.profiles.id }),
  );
  const blockId = await id(
    db
      .insert(schema.programBlocks)
      .values({
        publicId: nextId(),
        clientId: nextId(),
        householdId,
        slug: 'timing',
        name: 'Timing program',
        kind: PROGRAM_BLOCK_KIND.template,
      })
      .returning({ id: schema.programBlocks.id }),
  );
  const workouts = [];
  for (let workout = 0; workout < WORKOUT_COUNT; workout += 1) {
    const name = `Workout ${workout + 1}`;
    const workoutId = await id(
      db
        .insert(schema.workouts)
        .values({ publicId: nextId(), clientId: nextId(), blockId, name })
        .returning({ id: schema.workouts.id }),
    );
    const prescriptions = [];
    for (const [idx, slug] of workoutMovements(workout).entries()) {
      prescriptions.push(
        await id(
          db
            .insert(schema.prescriptions)
            .values({
              publicId: nextId(),
              clientId: nextId(),
              blockId,
              workoutId,
              movementId: movementOf(slug).id,
              idx,
              sets: 4,
              targetReps: '5',
            })
            .returning({ id: schema.prescriptions.id }),
        ),
      );
    }
    workouts.push({ id: workoutId, name, prescriptions });
  }
  return { householdId, profileId, profilePublicId, workouts };
}
