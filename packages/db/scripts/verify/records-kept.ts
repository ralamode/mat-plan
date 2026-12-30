import assert from 'node:assert/strict';

import {
  ENTRY_KIND,
  newId,
  RESTORE_REASON,
  SEED_ACTIVITY_TYPE_KEYS,
  SEED_METRIC_KEYS,
} from '@mat-plan/shared';
import { RECORDS_KEPT_DAYS } from '@mat-plan/shared/records-kept';
import { RECORDS_KEPT_CASES } from '@mat-plan/shared/records-kept/cases';
import { eq, sql, type SQL } from 'drizzle-orm';

import { schema } from '../../src/client';
import { keptDaysOverSql } from '../../src/queries/records-kept';
import { restoreHidden } from '../../src/writers/hide';
import {
  activityTypeIdOf,
  PROGRAM_ROW_FIXTURE_DAY as DAY,
  programRowFixture,
  type ProgramRowFixture,
} from './day';
import { asTx, rolledBack, rowsOf, tokenDaysAgo, type VerifyTx } from './harness';

/**
 * **Beta 1 G2, S3 R2 — "30 days" in the database, and `expired`**
 * ([plan](../../../../docs/plans/beta1-g2-s3a-delete-and-restore.md) § What "30 days" means).
 *
 * 1. The shared table of cases through `keptDaysOverSql`, the fragment the restore runs, in three
 *    session time zones (mutations 1290 to 1292).
 * 2. `restoreHidden`'s order of answers around the end (1293, 1295).
 * 3. An id that is not there: the token's day decides, the same for a foreign id as a made-up one (1296, 1297).
 * 4. A restore held past midnight on day 30 is refused by its own `UPDATE` (1294).
 */
export async function verifyRecordsKept(): Promise<void> {
  await verifyCaseTable();
  await verifyOrderOfAnswers();
  await verifyMissing();
  await verifyMidnight();
  console.log(
    `✓ G2 S3 R2: a deleted record can be put back for ${RECORDS_KEPT_DAYS} whole UTC days, then answers expired`,
  );
}

// ── 1 ─────────────────────────────────────────────────────────────────────────────────────────────

/** The furthest zones from UTC. `Etc/GMT` names carry the opposite sign: `Etc/GMT+11` is UTC−11. */
const SESSION_ZONES = ['UTC', 'Etc/GMT+11', 'Etc/GMT-14'] as const;

async function verifyCaseTable(): Promise<void> {
  for (const zone of SESSION_ZONES) {
    await rolledBack(async (tx) => {
      await tx.execute(sql`select set_config('TimeZone', ${zone}, true)`);
      for (const { name, hiddenAt, now, over } of RECORDS_KEPT_CASES) {
        const at = (token: string) => sql`${token}::timestamptz`;
        assert.equal(
          await one<boolean>(tx, keptDaysOverSql(at(hiddenAt), at(now))),
          over,
          `R2 1: the SQL agrees with the shared table, session zone ${zone}: ${name}`,
        );
      }
      assert.equal(
        await one(tx, keptDaysOverSql(sql`null::timestamptz`)),
        null,
        'R2 1: a live row has no end',
      );
    });
  }
}

// ── 2 ─────────────────────────────────────────────────────────────────────────────────────────────

async function verifyOrderOfAnswers(): Promise<void> {
  await proof(async ({ weighIn, restore, liveNow }) => {
    // The two sides of the end, whatever the time of day this runs.
    const [lastDay, tooLate, recent] = [30, 31, 1].map((days) => tokenDaysAgo(days));

    const onLastDay = await weighIn(lastDay);
    assert.deepEqual(
      await restore([onLastDay], lastDay),
      [RESTORE_REASON.ok],
      'R2 2: a restore works on day 30',
    );
    assert.deepEqual(
      await restore([onLastDay], tooLate),
      [RESTORE_REASON.ok],
      'R2 2: a record that is live again answers ok, however old the token',
    );

    // Its slot is held by the live one above: `expired` comes before `slot_taken`, and before any swap.
    const past = await weighIn(tooLate);
    assert.deepEqual(
      await restore([past], tooLate, onLastDay),
      [RESTORE_REASON.expired],
      'R2 2: day 31 answers expired, before slot_taken',
    );
    assert.equal(await liveNow(onLastDay), true, 'R2 2: and the live weigh-in was not swapped out');
    assert.equal(await liveNow(past), false, 'R2 2: and the record stays deleted');

    // Deleted again since the sender saw it. The delete it is under NOW decides.
    const again = await weighIn(recent);
    assert.deepEqual(
      await restore([again], tooLate),
      [RESTORE_REASON.changed],
      'R2 2: a newer delete still inside its own 30 days answers changed, though the token has run out',
    );
    assert.deepEqual(
      await restore([past], tokenDaysAgo(40)),
      [RESTORE_REASON.expired],
      'R2 2: a newer delete that has run out too answers expired, so a purge changes nothing',
    );
  });
}

// ── 3 ─────────────────────────────────────────────────────────────────────────────────────────────

async function verifyMissing(): Promise<void> {
  await proof(async ({ f, weighIn, restore }) => {
    const [lastDay, tooLate] = [30, 31].map((days) => tokenDaysAgo(days));
    for (const [token, answer] of [
      [lastDay, RESTORE_REASON.not_found],
      [tooLate, RESTORE_REASON.expired],
    ] as const) {
      const foreign = await weighIn(token, f.foreigner.id);
      const siblings = await weighIn(token, f.sibling.id);
      assert.deepEqual(
        await restore([newId()], token),
        [answer],
        `R2 3: an id that is not there is judged by the token's day: ${answer}`,
      );
      for (const [whose, id] of [
        ['another group', foreign],
        ['another athlete', siblings],
      ] as const) {
        assert.deepEqual(
          await restore([id], token),
          [answer],
          `R2 3: ${whose}'s record answers exactly as a made-up id: ${answer}`,
        );
      }
    }
  });
}

// ── 4 ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * PGlite has one connection, so nothing can hold a restore on a lock until midnight. Instead the
 * session's own `clock_timestamp()` steps over it: a function of that name, on a schema put ahead of
 * `pg_catalog`, answers day 30's last instant once and day 31's first from then on. The writer's SQL is
 * untouched. The proof first checks that the stand-in is what the fragment reads.
 */
async function verifyMidnight(): Promise<void> {
  await proof(async ({ tx, weighIn, restore, liveNow }) => {
    const deleted = '2026-03-10T12:00:00.000000Z';
    const id = await weighIn(deleted);
    await tx.execute(sql`create schema stepped_clock`);
    await tx.execute(sql`create sequence stepped_clock.reads`);
    await tx.execute(sql`
      create function stepped_clock.clock_timestamp() returns timestamptz language sql volatile as $$
        select case when nextval('stepped_clock.reads') = 1
          then timestamptz '2026-04-09 23:59:59.999999+00'
          else timestamptz '2026-04-10 00:00:00+00' end
      $$`);
    await tx.execute(
      sql`select set_config('search_path', 'stepped_clock, ' || current_setting('search_path') || ', pg_catalog', true)`,
    );
    const ended = () => one<boolean>(tx, keptDaysOverSql(sql`${deleted}::timestamptz`));
    assert.deepEqual(
      [await ended(), await ended()],
      [false, true],
      'R2 4: the stand-in clock is the one the rule reads, and it steps over the end',
    );
    await tx.execute(sql`alter sequence stepped_clock.reads restart`);
    assert.deepEqual(
      await restore([id], deleted),
      [RESTORE_REASON.expired],
      'R2 4: a restore judged on day 30 and written on day 31 is refused by the write itself',
    );
    assert.equal(await liveNow(id), false, 'R2 4: and the record stays deleted');
  });
}

// ── The fixture ───────────────────────────────────────────────────────────────────────────────────

type World = {
  tx: VerifyTx;
  f: ProgramRowFixture;
  /** A weigh-in on the proof day, deleted at `token`. */
  weighIn: (token: string, profileId?: number) => Promise<string>;
  /** `restoreHidden` for the fixture's athlete: each id's reason, in the order sent. */
  restore: (ids: string[], hiddenAt: string, keepInsteadOf?: string) => Promise<string[]>;
  liveNow: (publicId: string) => Promise<boolean>;
};

const proof = (run: (world: World) => Promise<void>): Promise<void> =>
  rolledBack(async (tx) => {
    const f = await programRowFixture(tx);
    const activityTypeId = await activityTypeIdOf(tx, SEED_ACTIVITY_TYPE_KEYS.weighIn);
    await run({
      tx,
      f,
      weighIn: async (token, profileId = f.athlete.id) => {
        const publicId = newId();
        await tx.insert(schema.entries).values({
          publicId,
          clientId: newId(),
          profileId,
          activityDate: DAY,
          activityTypeId,
          kind: ENTRY_KIND.bodyweight,
          metricKey: SEED_METRIC_KEYS.bodyweight,
          unit: 'lb',
          valueNum: '100',
          deletedAt: sql`${token}::timestamptz`,
        });
        return publicId;
      },
      restore: async (ids, hiddenAt, keepInsteadOf) => {
        const answers = await restoreHidden(asTx(tx), {
          profilePublicId: f.athlete.publicId,
          scope: f.H_SCOPE,
          day: DAY,
          hiddenAt,
          entryPublicIds: ids,
          ...(keepInsteadOf ? { keepInsteadOf } : {}),
        });
        return ids.map((id) => answers.find((a) => a.entryPublicId === id)!.reason);
      },
      liveNow: async (publicId) => {
        const [row] = await tx
          .select({ deletedAt: schema.entries.deletedAt })
          .from(schema.entries)
          .where(eq(schema.entries.publicId, publicId));
        assert.ok(row, 'R2: the record exists');
        return row.deletedAt === null;
      },
    });
  });

async function one<T>(tx: VerifyTx, value: SQL): Promise<T> {
  return rowsOf<{ v: T }>(await tx.execute(sql`select ${value} as v`))[0]!.v;
}
