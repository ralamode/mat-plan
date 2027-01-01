import assert from 'node:assert/strict';

import { CURRENT_AUDIENCE_STATEMENT_VERSION, newId, SETUP_REFUSAL } from '@mat-plan/shared';
import { inArray, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import {
  ADMISSION_PURGE_AFTER_DAYS,
  countDue,
  countOverdue,
  isPurgeDue,
} from '../../src/queries/setup/purge';
import {
  createAdmissionStanding,
  holdsEligibleCreateAdmission,
} from '../../src/queries/setup/admission';
import { admitStepOne } from '../../src/admit/core';
import { HOUSEHOLD_GRAPH } from '../../src/erasure/graph';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { setupHousehold } from '../../src/writers/setup';
import { asTx, orFail, rolledBack, type VerifyContext } from './harness';
import { accepts } from './last-deploy';
import { joinAdmissionValues } from './test-database';

/**
 * `db:verify` proofs for K13's purge predicate (Beta 1 G1 chunk 2w plan, PR 2w2): which admissions
 * the admit correction's `--purge` deletes, and that PURGE-1's counts read the same fragment. One
 * rolled-back transaction, so the shared database keeps no admission. Called after `verifySetup`,
 * LAST, so no earlier mutation's first failure moves.
 *
 * The four shapes K13 names: due (unused, expired more than 30 days), not yet due (expired 29
 * days), used (never due: its household erases it), and an unused join admission (due like a create
 * one). Plus the boundary on each side of the 30th day, measured against a fixed `now`.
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
        {
          email: 'purge-join@example.test',
          expiresAt: daysAgo(40),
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
      ['purge-due@example.test', 'purge-edge-in@example.test', 'purge-join@example.test'],
      'K13 purge: due = unused, expired more than 30 days (a join admission included); never used, never recent',
    );

    // The counts read the same predicate: what PURGE-1 reports is what --purge deletes.
    assert.equal(
      await countDue(exec, { now }),
      3,
      'K13 purge: countDue counts the purge predicate',
    );
    assert.equal(
      await countOverdue(exec, { now, graceDays: 9 }),
      1,
      'K13 purge: countOverdue counts only rows due for more than the grace (the join, 40 days)',
    );
    assert.equal(
      await countDue(exec, { now: daysAgo(-365) }),
      6,
      'K13 purge: a year on, every unused admission is due and the used one still is not',
    );
  });
  console.log(
    '✓ 2w2: the purge deletes unused admissions 30 days past expiry, joins included, never a used one; its counts read the same predicate',
  );
}

/**
 * ⏳ **Until `docs/plans/beta1-join.md`'s PR 1b:** the database takes an unused admission with a
 * household and neither `public_id` nor `invited_by_member_id`. No writer makes one, and every
 * other fixture fills all three, so only this row shows that setup, the admit's join check, the create
 * key and the erasure read the HOUSEHOLD: a setup that read `public_id` instead would let this address
 * set up a group. The purge is shown to treat the row as it does any other.
 *
 * PR 1b's CHECK refuses the row. Its CI runs this code on that migration, so the proof accepts the CHECK
 * when that PR names it (`../last-deploy/README.md`); the PR then removes this function and its id.
 */
export async function verifyHouseholdOnlyAdmission(): Promise<void> {
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const [check] = (
      await tx.execute<{ exists: boolean }>(
        sql`SELECT EXISTS (SELECT 1 FROM pg_constraint
                            WHERE conname = 'admissions_join_shape_check'
                              AND conrelid = 'admissions'::regclass) AS "exists"`,
      )
    ).rows;
    if (accepts('admission-household-only', check!.exists)) return;

    const [household] = await tx
      .insert(schema.households)
      .values({ publicId: newId(), name: 'Household only' })
      .returning({ id: schema.households.id });
    const email = 'household-only@example.test';
    const [row] = await tx
      .insert(schema.admissions)
      .values({ email, expiresAt: sql`now() + interval '7 days'`, householdId: household!.id })
      .returning({ id: schema.admissions.id });

    const HOUSEHOLD_ONLY_SCOPE = householdScopeForScript(household!.id);
    const inGraph = HOUSEHOLD_GRAPH.find((g) => g.table === schema.admissions)!;
    const erased = await tx
      .select({ id: schema.admissions.id })
      .from(schema.admissions)
      .where(inGraph.householdRows(HOUSEHOLD_ONLY_SCOPE));
    assert.deepEqual(
      erased,
      [row],
      'PRIV-3: erasing a household reaches an unused admission by its household alone',
    );
    assert.deepEqual(
      await orFail('RG48: a setup on a household-only admission', () =>
        setupHousehold(exec, {
          clerkUserId: 'user_verifyhouseholdonly',
          verifiedPrimaryEmail: email,
          clientId: newId(),
          name: 'Refused',
          audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
        }),
      ),
      { ok: false, reason: SETUP_REFUSAL.no_admission },
      'RG48: setup refuses an address whose only admission has a household',
    );

    assert.deepEqual(
      [
        await holdsEligibleCreateAdmission(exec, email),
        await createAdmissionStanding(exec, email),
        await admitStepOne(exec, email, 'admit'),
      ],
      [false, 'none', { kind: 'join' }],
      'RG48: an admission with a household is a join by the household alone: never eligible for setup, and an admit leaves it',
    );

    // `uq_admissions_live_create_email` reads the household too, so a create admission coexists.
    await assert.doesNotReject(
      tx.transaction(async (inner) => {
        await inner
          .insert(schema.admissions)
          .values({ email, expiresAt: sql`now() + interval '7 days'` });
      }),
      'RG48: a create admission for the address of a household-only one is storable',
    );

    const dueIn = async (days: number) =>
      tx
        .select({ id: schema.admissions.id })
        .from(schema.admissions)
        .where(
          sql`${inArray(schema.admissions.id, [row!.id])} AND ${isPurgeDue({
            now: new Date(Date.now() + (7 + days) * 86_400_000),
          })}`,
        );
    assert.deepEqual(
      [(await dueIn(29)).length, (await dueIn(31)).length],
      [0, 1],
      'K13 purge: a household-only admission is due 30 days past its expiry, as any unused one',
    );
    console.log(
      '✓ RG48: an unused admission with a household, and no public id or sender, is a join by its household alone: refused by setup, left by an admit, beside a create admission for its address, erased with its household, purged as any unused one',
    );
  });
}
