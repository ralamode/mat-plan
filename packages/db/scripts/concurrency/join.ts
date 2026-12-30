import assert from 'node:assert/strict';

import { CURRENT_AUDIENCE_STATEMENT_VERSION, newId, SETUP_PUBLIC_REFUSAL } from '@mat-plan/shared';
import { eq, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import type { Executor } from '../../src/writers/executor';
import { joinHousehold, setupHousehold } from '../../src/writers/setup';
import { joinAdmissionValues } from '../verify/test-database';

import { inFlight, type RaceCase, type Session, waitUntilBlocked } from './harness';
import { admit, type Adult, membershipCount, newAdult } from './setup';

/**
 * **Joining a group from an invite while something else happens to it** (`JOIN-1` PR 2;
 * `docs/plans/beta1-join.md` J2). `db:verify` proves each answer on one connection
 * (`../verify/join.ts`); here the two transactions really overlap. The first session does its work and
 * keeps its transaction open, the second must block on it (the barrier), and then the first commits:
 *
 * - **a cancel**, once giving the invite a new id and once only ending it, by a clock read after the
 *   join began: the waiting join refuses;
 * - **a soft delete of the group**: the join waits on its `FOR SHARE`, then refuses. A `FOR KEY SHARE`
 *   would not wait at all, so this case is also what pins the lock's strength (mutation 1249);
 * - **another join** by the same adult: one membership, and the loser answers as the winner did;
 * - **a setup** by an adult who holds both kinds of admission: whichever commits first is the group
 *   they are in.
 */

const JOINED = { ok: true, existed: false, joined: true } as const;
const NOT_LINKED = { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_linked } as const;

type Invite = { readonly inviteId: string; readonly householdId: number };

/** A group with an owner, and that owner's live invite for `adult`, committed before the race. */
async function invited(on: Session, adult: Adult): Promise<Invite> {
  const [group] = await on.db
    .insert(schema.households)
    .values({ publicId: newId(), name: 'The Joined Group' })
    .returning({ id: schema.households.id });
  const values = await joinAdmissionValues(on.db, group!.id);
  await on.db
    .insert(schema.admissions)
    .values({ email: adult.email, expiresAt: sql`now() + interval '7 days'`, ...values });
  return { inviteId: values.publicId, householdId: values.householdId };
}

const join = (on: Executor, adult: Adult, invite: Invite, clientId: string = newId()) =>
  joinHousehold(on, {
    clerkUserId: adult.clerkUserId,
    verifiedPrimaryEmail: adult.email,
    clientId,
    inviteId: invite.inviteId,
    audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
  });

const setup = (on: Executor, adult: Adult) =>
  setupHousehold(on, {
    clerkUserId: adult.clerkUserId,
    verifiedPrimaryEmail: adult.email,
    clientId: newId(),
    name: 'The Race Family',
    audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
  });

/**
 * `first` runs in a transaction its session holds open; `second` starts and must block on it; then
 * `beforeCommit` runs in the first's transaction, and it commits. Returns both answers.
 */
async function overlap<A, B>(
  ctx: Parameters<RaceCase['run']>[0],
  what: string,
  first: (tx: Executor) => Promise<A>,
  second: (on: Executor) => Promise<B>,
  beforeCommit: (tx: Executor) => Promise<unknown> = async () => {},
): Promise<{ first: A; second: B }> {
  const observer = await ctx.open('the observer');
  const holder = await ctx.open('the first writer');
  const waiter = await ctx.open('the waiting writer');
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let answered!: (answer: A) => void;
  const firstAnswer = new Promise<A>((resolve) => {
    answered = resolve;
  });
  const held = inFlight(
    holder.db.transaction(async (tx) => {
      answered(await first(tx));
      await released;
      await beforeCommit(tx);
    }),
  );
  const firstResult = await Promise.race([
    firstAnswer,
    held.promise.then(() => assert.fail(`${what}: the first transaction ended before answering`)),
  ]);
  const waiting = inFlight(second(waiter.db));
  try {
    await waitUntilBlocked(observer, waiter, holder, waiting, what);
  } finally {
    release();
  }
  await held.promise;
  return { first: firstResult, second: await waiting.promise };
}

async function usedAtOf(on: Session, invite: Invite) {
  const [row] = await on.db
    .select({ usedAt: schema.admissions.usedAt })
    .from(schema.admissions)
    .where(eq(schema.admissions.publicId, invite.inviteId));
  return row?.usedAt;
}

/** A cancel that locked the invite before the join reached it, and wrote after the join began. */
function cancelCase(name: string, set: () => Record<string, unknown>): RaceCase {
  return {
    name: `join: ${name}`,
    async run(ctx) {
      const observer = await ctx.open('the setup');
      const adult = newAdult();
      const invite = await invited(observer, adult);
      const [row] = await observer.db
        .select({ id: schema.admissions.id })
        .from(schema.admissions)
        .where(eq(schema.admissions.publicId, invite.inviteId));
      const { second } = await overlap(
        ctx,
        `JOIN-1 race: ${name}`,
        (tx) =>
          tx
            .select({ id: schema.admissions.id })
            .from(schema.admissions)
            .where(eq(schema.admissions.id, row!.id))
            .for('update'),
        (on) => join(on, adult, invite),
        (tx) => tx.update(schema.admissions).set(set()).where(eq(schema.admissions.id, row!.id)),
      );
      assert.deepEqual(second, NOT_LINKED, `JOIN-1 race: ${name}: the join refuses`);
      assert.equal(await membershipCount(observer, adult), 0, 'JOIN-1 race: …with no membership');
    },
  };
}

export const JOIN_RACE_CASES: readonly RaceCase[] = [
  cancelCase('a cancel that ends the invite while the join waits', () => ({
    expiresAt: sql`clock_timestamp()`,
  })),
  cancelCase('a cancel that gives the invite a new id while the join waits', () => ({
    publicId: newId(),
  })),
  {
    name: 'join: a group deleted while the join waits is not joined',
    async run(ctx) {
      const observer = await ctx.open('the setup');
      const adult = newAdult();
      const invite = await invited(observer, adult);
      const { second } = await overlap(
        ctx,
        'JOIN-1 race: a join waits for a soft delete of its group',
        (tx) =>
          tx
            .update(schema.households)
            .set({ deletedAt: sql`now()` })
            .where(eq(schema.households.id, invite.householdId)),
        (on) => join(on, adult, invite),
      );
      assert.deepEqual(second, NOT_LINKED, 'JOIN-1 race: a join refuses a group deleted meanwhile');
      assert.equal(await usedAtOf(observer, invite), null, 'JOIN-1 race: …its invite unused');
      assert.equal(await membershipCount(observer, adult), 0, 'JOIN-1 race: …with no membership');
    },
  },
  ...[true, false].map((sameClientId): RaceCase => ({
    name: `join: two submits by one adult, ${sameClientId ? 'one clientId' : 'two clientIds'}, make one membership`,
    async run(ctx) {
      const observer = await ctx.open('the setup');
      const adult = newAdult();
      const invite = await invited(observer, adult);
      const clientId = newId();
      const { first, second } = await overlap(
        ctx,
        'JOIN-1 race: two submits of one join',
        (tx) => join(tx, adult, invite, clientId),
        (on) => join(on, adult, invite, sameClientId ? clientId : newId()),
      );
      assert.deepEqual(first, JOINED, 'JOIN-1 race: the winner joined');
      assert.deepEqual(
        second,
        sameClientId ? JOINED : { ok: true, existed: true },
        'JOIN-1 race: the loser of two joins answers as its winner did',
      );
      assert.equal(await membershipCount(observer, adult), 1, 'JOIN-1 race: one membership');
    },
  })),
  {
    name: 'join: an adult who sets up a group while joining another is in the one they set up',
    async run(ctx) {
      const observer = await ctx.open('the setup');
      const adult = newAdult();
      await admit(observer, adult);
      const invite = await invited(observer, adult);
      const { first, second } = await overlap(
        ctx,
        'JOIN-1 race: a join behind a setup',
        (tx) => setup(tx, adult),
        (on) => join(on, adult, invite),
      );
      assert.deepEqual(first, { ok: true, existed: false }, 'JOIN-1 race: the setup won');
      assert.deepEqual(
        second,
        { ok: false, reason: SETUP_PUBLIC_REFUSAL.in_another_group },
        'JOIN-1 race: a join that lost to a setup answers in_another_group, never a throw',
      );
      assert.equal(await usedAtOf(observer, invite), null, 'JOIN-1 race: …its invite unused');
      assert.equal(await membershipCount(observer, adult), 1, 'JOIN-1 race: one membership');
    },
  },
  {
    name: 'join: an adult who joins a group while setting one up is in the one they joined',
    async run(ctx) {
      const observer = await ctx.open('the setup');
      const adult = newAdult();
      await admit(observer, adult);
      const invite = await invited(observer, adult);
      const { first, second } = await overlap(
        ctx,
        'JOIN-1 race: a setup behind a join',
        (tx) => join(tx, adult, invite),
        (on) => setup(on, adult),
      );
      assert.deepEqual(first, JOINED, 'JOIN-1 race: the join won');
      assert.deepEqual(
        second,
        { ok: true, existed: true },
        'JOIN-1 race: a setup that lost to a join answers existed: true and makes no group',
      );
      assert.equal(await membershipCount(observer, adult), 1, 'JOIN-1 race: one membership');
    },
  },
];
