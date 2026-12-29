import { DB_ENV_MESSAGE } from '@mat-plan/shared';
import { asc, count, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import * as client from '../../src/client';
import { schema } from '../../src/client';
import { previousRows } from '../../src/queries/day/previous';
import { seed } from '../../src/seed';
import { asNodePg, createPglite, migratePglite } from '../verify/pglite';

import { countHistory, HISTORY_UNTIL, historyOf } from './history';
import { fillHistory, type HistoryOptions, loadHistory, type LoadedHistory } from './load';

const OPTIONS: HistoryOptions = { seed: 1, until: HISTORY_UNTIL, groups: 2, days: 90 };
const LOGIN = 'user_timing_history';

async function loaded(options: Partial<HistoryOptions> = {}) {
  const db = createPglite();
  await migratePglite(db);
  await seed(asNodePg(db), { fixtures: false });
  return { db: asNodePg(db), history: await fillHistory(asNodePg(db), { ...OPTIONS, ...options }) };
}
type Db = Awaited<ReturnType<typeof loaded>>['db'];

const storedEntries = (db: Db) =>
  db
    .select({
      publicId: schema.entries.publicId,
      profileId: schema.entries.profileId,
      day: schema.entries.activityDate,
      movement: schema.entries.movementName,
      reps: schema.entrySets.reps,
      weight: schema.entrySetQuantities.valueNum,
    })
    .from(schema.entries)
    .leftJoin(schema.entrySets, eq(schema.entrySets.entryId, schema.entries.id))
    .leftJoin(
      schema.entrySetQuantities,
      eq(schema.entrySetQuantities.entrySetId, schema.entrySets.id),
    )
    .orderBy(asc(schema.entries.id), asc(schema.entrySets.idx));

describe('fillHistory', () => {
  let db: Db;
  let history: LoadedHistory;
  beforeAll(async () => {
    ({ db, history } = await loaded({ owner: LOGIN }));
  }, 60_000);

  it('stores every row the generator made', async () => {
    const made = [0, 1].map((group) =>
      countHistory(historyOf({ seed: 1, group, until: HISTORY_UNTIL, days: 90 })),
    );
    for (const [table, name] of [
      [schema.sessions, 'sessions'],
      [schema.entries, 'entries'],
      [schema.entrySets, 'sets'],
      [schema.entrySetQuantities, 'weights'],
    ] as const) {
      const [stored] = await db.select({ n: count() }).from(table);
      expect(stored?.n, name).toBe(made[0]![name] + made[1]![name]);
      expect(stored?.n, name).toBeGreaterThan(0);
    }
  });

  it('puts rows in by day, the groups side by side', async () => {
    // Which athletes each page of the table holds. Loading group by group would leave one on each.
    const page = sql<number>`(ctid::text::point)[0]::int`;
    const pages = await db
      .select({ page, athletes: sql<number>`count(distinct ${schema.entries.profileId})::int` })
      .from(schema.entries)
      .groupBy(page);
    expect(pages.length).toBeGreaterThan(10);
    expect(pages.filter((p) => p.athletes === 2).length).toBeGreaterThanOrEqual(pages.length - 1);
  });

  it('stores each kind of row as the app writes it', async () => {
    const { entries, activityTypes, entrySets, entrySetQuantities } = schema;
    const kinds = await db
      .selectDistinct({
        activity: activityTypes.key,
        kind: entries.kind,
        unit: entries.unit,
        named: isNotNull(entries.movementName),
        inSession: isNotNull(entries.sessionId),
        planned: sql<boolean>`num_nonnulls(${entries.prescriptionId}, ${entries.prescriptionSet}) = 2`,
        prescribed: entries.prescribedSnapshot,
        weighed: isNotNull(entrySetQuantities.id),
      })
      .from(entries)
      .innerJoin(activityTypes, eq(activityTypes.id, entries.activityTypeId))
      .leftJoin(entrySets, eq(entrySets.entryId, entries.id))
      .leftJoin(entrySetQuantities, eq(entrySetQuantities.entrySetId, entrySets.id))
      .where(sql`${entries.status} <> 'skipped'`);
    const base = { kind: null, named: true, inSession: true, planned: false, prescribed: null };
    const habit = { ...base, named: false, inSession: false, weighed: false };
    expect(kinds).toHaveLength(7);
    expect(kinds).toEqual(
      expect.arrayContaining([
        { ...base, activity: 'sc_lift', unit: 'lb', weighed: true },
        {
          ...base,
          activity: 'workout_item',
          unit: 'lb',
          planned: true,
          prescribed: '4 × 5',
          weighed: true,
        },
        { ...base, activity: 'workout_item', unit: 'count', inSession: false, weighed: false },
        { ...habit, activity: 'weigh_in', kind: 'bodyweight', unit: 'lb' },
        ...['brush_teeth', 'rice_bucket', 'splits'].map((activity) =>
          expect.objectContaining({ ...habit, activity }),
        ),
      ]),
    );
  });

  it('stores the same rows when the inserts are split small', async () => {
    const small = await loaded({ maxParameters: 200 });
    expect(await storedEntries(small.db)).toEqual(await storedEntries(db));
  }, 60_000);

  it('leaves the ids ready for the next row a writer adds', async () => {
    const [last] = await db.select({ id: sql<number>`max(id)::int` }).from(schema.entries);
    const next = await db.execute<{ id: number }>(
      sql`select nextval(pg_get_serial_sequence('public.entries', 'id'))::int as id`,
    );
    expect(next.rows[0]!.id).toBe(last!.id + 1);
  });

  it('makes the asked login the first group’s owner', async () => {
    const members = await db
      .select({ login: schema.householdMembers.clerkUserId })
      .from(schema.householdMembers)
      .where(isNull(schema.householdMembers.deletedAt));
    expect(members).toEqual([{ login: LOGIN }]);
  });

  it('leaves nothing behind when it fails, so it can be run again', async () => {
    const fresh = createPglite();
    await migratePglite(fresh);
    const own = asNodePg(fresh);
    await seed(own, { fixtures: false });
    const rename = (from: string, to: string) =>
      own.update(schema.activityTypes).set({ key: to }).where(eq(schema.activityTypes.key, from));
    // Looked up only once the groups are in, so the load fails half-way.
    await rename('splits', 'not_splits');
    await expect(fillHistory(own, OPTIONS)).rejects.toThrow('no activity type splits');
    expect(await own.select({ n: count() }).from(schema.profiles)).toEqual([{ n: 0 }]);
    await rename('not_splits', 'splits');
    await fillHistory(own, OPTIONS);
    expect(await own.select({ n: count() }).from(schema.profiles)).toEqual([{ n: 2 }]);
  }, 60_000);

  it('leaves no table to be analyzed in the middle of a run', async () => {
    const still = await loaded({ groups: 1, holdStill: true });
    const tables = await still.db.execute<{ name: string; analyzed: boolean; held: boolean }>(sql`
      select relname as name, reltuples >= 0 as analyzed,
        coalesce('autovacuum_enabled=false' = any(reloptions), false) as held
      from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace`);
    expect(tables.rows.filter((t) => !t.analyzed)).toEqual([]);
    expect(tables.rows.filter((t) => t.held).map((t) => t.name)).toEqual(
      expect.arrayContaining(['sessions', 'entries', 'entry_sets', 'entry_set_quantities']),
    );
  }, 60_000);

  it('gives the first read rows it can answer from, for a main lift', async () => {
    const found = [];
    for (const { name, movementId } of history.movements) {
      const answers = await previousRows(db, history.profileId, history.until, [
        { movementId, set: 1 },
      ]);
      if (answers.size > 0) found.push(name);
    }
    expect(found).toContain('a main lift');
    expect(found).not.toContain('one stopped years ago');
    expect(found).not.toContain('one never logged');
  });
});

describe('loadHistory', () => {
  it('refuses a database that is not on this machine, before it connects', async () => {
    const pool = vi.spyOn(client, 'createDbPool');
    await expect(loadHistory('postgres://u:p@db.example.invalid/x', OPTIONS)).rejects.toThrow(
      DB_ENV_MESSAGE.nonLocalDatabase('the timing history'),
    );
    expect(pool).not.toHaveBeenCalled();
  });
});
