import { DB_ENV_MESSAGE } from '@mat-plan/shared';
import { asc, count, eq, isNull, sql } from 'drizzle-orm';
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

  it('gives the first read rows it can answer from, for a main lift', async () => {
    const found = [];
    for (const { name, movementId } of history.cases) {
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
