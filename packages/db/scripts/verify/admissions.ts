import assert from 'node:assert/strict';

import { newId } from '@mat-plan/shared';
import { inArray, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import {
  ADMISSION_PURGE_AFTER_DAYS,
  countDue,
  countDueInvites,
  countOverdue,
  isPurgeDue,
} from '../../src/queries/setup/purge';
import { asTx, rolledBack, type VerifyContext } from './harness';
import { joinAdmissionValues } from './test-database';

/**
 * `db:verify` proofs for K13's purge predicate (Beta 1 G1 chunk 2w plan, PR 2w2): which admissions
 * the admit correction's `--purge` deletes, and that PURGE-1's counts read the same fragment. One
 * rolled-back transaction, so the shared database keeps no admission. Called after `verifySetup`,
 * LAST, so no earlier mutation's first failure moves.
 *
 * The four shapes K13 names: due (unused, expired more than 30 days), not yet due (expired 29
 * days), used (never due: its household erases it), and an unused join admission, an invite, which is
 * due sooner, 7 days past expiry (`docs/plans/beta1-join.md` J4). Plus the boundary on each side of the
 * 30th day and of an invite's 7th, measured against a fixed `now`. An invite's days are written as
 * numbers here, not read from the constant, so a changed constant fails. The two overdue rows sit one
 * day past their kind's days plus the 9-day grace, so a longer grace fails too.
 */
export async function verifyAdmissionPurge(_ctx: VerifyContext): Promise<void> {
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const [household] = await tx
      .insert(schema.households)
      .values({ publicId: newId(), name: 'Purge proof' })
      .returning({ id: schema.households.id });
    const now = new Date('2026-12-17T12:00:00Z');
    const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

    const inserted = await tx
      .insert(schema.admissions)
      .values([
        { email: 'purge-due@example.test', expiresAt: daysAgo(31) },
        { email: 'purge-recent@example.test', expiresAt: daysAgo(29) },
        {
          email: 'purge-edge-in@example.test',
          expiresAt: daysAgo(ADMISSION_PURGE_AFTER_DAYS + 0.01),
        },
        {
          email: 'purge-edge-out@example.test',
          expiresAt: daysAgo(ADMISSION_PURGE_AFTER_DAYS - 0.01),
        },
        { email: 'purge-overdue@example.test', expiresAt: daysAgo(40) },
        {
          email: 'purge-join@example.test',
          expiresAt: daysAgo(17),
          ...(await joinAdmissionValues(exec, household!.id)),
        },
        {
          email: 'purge-join-edge-in@example.test',
          expiresAt: daysAgo(7.01),
          ...(await joinAdmissionValues(exec, household!.id)),
        },
        {
          email: 'purge-join-edge-out@example.test',
          expiresAt: daysAgo(6.99),
          ...(await joinAdmissionValues(exec, household!.id)),
        },
        { email: 'purge-live@example.test', expiresAt: daysAgo(-7) },
        {
          email: null,
          expiresAt: daysAgo(60),
          usedAt: daysAgo(70),
          usedClientId: sql`gen_random_uuid()`,
          householdId: household!.id,
        },
      ])
      .returning({ id: schema.admissions.id, email: schema.admissions.email });
    const ids = inserted.map((r) => r.id);

    const due = await tx
      .select({ email: schema.admissions.email })
      .from(schema.admissions)
      .where(sql`${inArray(schema.admissions.id, ids)} AND ${isPurgeDue({ now })}`);
    assert.deepEqual(
      due.map((r) => r.email).sort(),
      [
        'purge-due@example.test',
        'purge-edge-in@example.test',
        'purge-join-edge-in@example.test',
        'purge-join@example.test',
        'purge-overdue@example.test',
      ],
      'K13 purge: due = unused, expired more than 30 days, or 7 for an invite; never used, never recent',
    );

    // The counts read the same predicate: what PURGE-1 reports is what --purge deletes.
    assert.deepEqual(
      [await countDue(exec, { now }), await countDueInvites(exec, { now })],
      [5, 2],
      'K13 purge: countDue counts the purge predicate, and how many of those are invites',
    );
    assert.equal(
      await countOverdue(exec, { now, graceDays: 9 }),
      2,
      'K13 purge: countOverdue counts only rows due for more than the grace: the operator’s at 40 days, the invite at 17',
    );
    assert.equal(
      await countOverdue(exec, { now, graceDays: 10 }),
      0,
      'K13 purge: one more day of grace and neither is overdue',
    );
    assert.throws(
      () => isPurgeDue({ now, extraDays: -1 }),
      RangeError,
      'K13 purge: a negative grace is refused, for an invite as for the operator’s admission',
    );
    assert.equal(
      await countDue(exec, { now: daysAgo(-365) }),
      9,
      'K13 purge: a year on, every unused admission is due and the used one still is not',
    );
  });
  console.log(
    '✓ 2w2: the purge deletes unused admissions 30 days past expiry, an invite 7, never a used one; its counts read the same predicate',
  );
}
