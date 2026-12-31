import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

import { CURRENT_AUDIENCE_STATEMENT_VERSION, newId, SETUP_PUBLIC_REFUSAL } from '@mat-plan/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import { setupHousehold, type SetupHouseholdOutcome } from '../../src/writers/setup';

import { inFlight, type RaceCase, type Session, waitUntilBlocked } from './harness';

/**
 * **Setting up a household, two submits at once** (Beta 1 G1 chunk 2w, 2w1; spec K13's race rows,
 * RG10; the owed lines in `packages/shared/src/program/owed.test.ts` marked "real Postgres").
 *
 * `db:verify` stages what a loser SEES on PGlite's one connection (`../verify/setup.ts`); these
 * cases make the two transactions really overlap. Each race has a **winner**, whose `setupHousehold`
 * runs inside a transaction its session holds open after the writer has answered (the writer takes
 * a savepoint there, as it does inside any caller's transaction), and a **loser**, whose
 * `setupHousehold` runs on its own session from the start, reads the admission as still eligible,
 * and reaches its one consuming `UPDATE`. The barrier holds until Postgres reports the loser blocked
 * by the winner's session (`pg_blocking_pids`); only then does the winner commit. So the loser's
 * statement is the one that waited, and its answer is what the writer makes of losing:
 *
 * - **one adult, two `clientId`s**: the `UPDATE` waits on the admission's row and then matches
 *   nothing; the re-check after the empty update finds the winner's membership: `existed: true`;
 * - **one adult, one `clientId`** (a double submit): the same wait, and the re-check finds the
 *   winner's use of that `clientId` among the adult's memberships: `existed: false`, identically;
 * - **two adults, one `clientId`**: each consumes their own admission, so the wait is on
 *   `uq_admissions_used_client_id`, and the loser's `23505` is answered by its own admission, still
 *   unused: `not_found`, never a throw.
 *
 * Each race runs in both orders (either submit may win). Every case makes its own adults and
 * admissions, with fresh random ids, because the run's cases share one database.
 */

const NAME = 'The Race Family';

export type Adult = { readonly clerkUserId: string; readonly email: string };
type Submit = { readonly adult: Adult; readonly clientId: string };

/** A fresh adult: a Clerk-shaped id and a lower-case address the email CHECK accepts. */
export function newAdult(): Adult {
  const tag = randomBytes(6).toString('hex');
  return { clerkUserId: `user_race${tag}`, email: `race-${tag}@example.test` };
}

/** A live create admission for `adult`, committed before the race starts. */
export async function admit(on: Session, adult: Adult): Promise<void> {
  await on.db
    .insert(schema.admissions)
    .values({ email: adult.email, expiresAt: sql`now() + interval '7 days'` });
}

export async function householdCount(on: Session): Promise<number> {
  const { rows } = await on.client.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM households',
  );
  return rows[0]!.n;
}

export async function membershipCount(on: Session, adult: Adult): Promise<number> {
  const rows = await on.db
    .select({ id: schema.householdMembers.id })
    .from(schema.householdMembers)
    .where(
      and(
        eq(schema.householdMembers.clerkUserId, adult.clerkUserId),
        isNull(schema.householdMembers.deletedAt),
      ),
    );
  return rows.length;
}

/** The admission `clientId` consumed, or `undefined`: by the id it recorded, since its email is cleared. */
async function usedUnder(on: Session, clientId: string) {
  const [row] = await on.db
    .select({ householdId: schema.admissions.householdId, email: schema.admissions.email })
    .from(schema.admissions)
    .where(eq(schema.admissions.usedClientId, clientId));
  return row;
}

/** Whether `adult`'s create admission is still there, unused, with its email. */
async function stillUnused(on: Session, adult: Adult): Promise<boolean> {
  const rows = await on.db
    .select({ id: schema.admissions.id })
    .from(schema.admissions)
    .where(
      and(
        eq(schema.admissions.email, adult.email),
        isNull(schema.admissions.usedAt),
        isNull(schema.admissions.householdId),
      ),
    );
  return rows.length === 1;
}

const submit = (on: Session['db'], s: Submit) =>
  setupHousehold(on, {
    clerkUserId: s.adult.clerkUserId,
    verifiedPrimaryEmail: s.adult.email,
    clientId: s.clientId,
    name: NAME,
    audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
  });

/**
 * **The interleaving.** `winner` sets up inside a transaction its session keeps open; `loser`
 * starts once the winner's writer has answered, and must block on the winner's session (the
 * barrier) before the winner commits. Returns both answers.
 */
async function race(
  ctx: Parameters<RaceCase['run']>[0],
  winner: Submit,
  loser: Submit,
  what: string,
): Promise<{ won: SetupHouseholdOutcome; lost: SetupHouseholdOutcome }> {
  const observer = await ctx.open('the observer');
  const first = await ctx.open('the winning submit');
  const second = await ctx.open('the losing submit');

  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let answered!: (outcome: SetupHouseholdOutcome) => void;
  const wonAnswer = new Promise<SetupHouseholdOutcome>((resolve) => {
    answered = resolve;
  });
  const held = inFlight(
    first.db.transaction(async (tx) => {
      answered(await submit(tx, winner));
      await released; // the winner's rows stay uncommitted, and its locks held, until the barrier
    }),
  );
  // The winner's writer has answered; its transaction is still open.
  const won = await Promise.race([
    wonAnswer,
    held.promise.then(() =>
      assert.fail(`${what}: the winner's transaction ended before answering`),
    ),
  ]);

  const losing = inFlight(submit(second.db, loser));
  try {
    await waitUntilBlocked(observer, second, first, losing, what);
  } finally {
    release();
  }
  await held.promise;
  const lost = await losing.promise;
  return { won, lost };
}

/** Both orders of one race: `a` wins, then (on fresh rows) `b` wins. */
function bothOrders(
  name: string,
  build: () => { a: Submit; b: Submit },
  check: (
    observer: Session,
    outcome: { won: SetupHouseholdOutcome; lost: SetupHouseholdOutcome },
    winner: Submit,
    loser: Submit,
    householdsBefore: number,
  ) => Promise<void>,
): RaceCase[] {
  return (['the first submit wins', 'the second submit wins'] as const).map((order) => ({
    name: `${name} (${order})`,
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { a, b } = build();
      await admit(setup, a.adult);
      if (b.adult !== a.adult) await admit(setup, b.adult);
      const [winner, loser] = order === 'the first submit wins' ? [a, b] : [b, a];
      const before = await householdCount(setup);
      const outcome = await race(ctx, winner, loser, `${name} (${order})`);
      await check(setup, outcome, winner, loser, before);
    },
  }));
}

/** Two submits from one adult with different `clientId`s: `existed: false`, then `existed: true`. */
export const setupTwoClientIds: readonly RaceCase[] = bothOrders(
  'setup: two submits with different clientIds make one household; the loser answers existed: true',
  () => {
    const adult = newAdult();
    return { a: { adult, clientId: newId() }, b: { adult, clientId: newId() } };
  },
  async (observer, { won, lost }, winner, _loser, before) => {
    assert.deepEqual(won, { ok: true, existed: false }, '2w1 race: the winner made the household');
    assert.deepEqual(
      lost,
      { ok: true, existed: true },
      '2w1 race: the loser of two submits with different clientIds re-checks after its empty update and answers existed: true',
    );
    assert.equal(await householdCount(observer), before + 1, '2w1 race: one household, not two');
    assert.equal(await membershipCount(observer, winner.adult), 1, '2w1 race: one membership');
    assert.ok(
      (await usedUnder(observer, winner.clientId))?.email === null,
      "2w1 race: the admission holds the winner's clientId, its email cleared",
    );
  },
);

/** A double submit (one adult, one `clientId`): the identical `existed: false` both times. */
export const setupDoubleSubmit: readonly RaceCase[] = bothOrders(
  'setup: a double submit with one clientId answers existed: false twice and makes one household',
  () => {
    const adult = newAdult();
    const clientId = newId();
    return { a: { adult, clientId }, b: { adult, clientId } };
  },
  async (observer, { won, lost }, winner, _loser, before) => {
    assert.deepEqual(won, { ok: true, existed: false }, '2w1 race: the first answer');
    assert.deepEqual(
      lost,
      won,
      '2w1 race: the loser of a double submit (one clientId) answers the identical first result',
    );
    assert.equal(await householdCount(observer), before + 1, '2w1 race: one household, not two');
    assert.equal(await membershipCount(observer, winner.adult), 1, '2w1 race: one membership');
  },
);

/** Two adults, each admitted, racing with one `clientId`: `existed: false` and `not_found`. */
export const setupOneClientIdTwoAdults: readonly RaceCase[] = bothOrders(
  'setup: two adults racing with one clientId: one existed: false, the other not_found, never a throw',
  () => {
    const clientId = newId();
    return { a: { adult: newAdult(), clientId }, b: { adult: newAdult(), clientId } };
  },
  async (observer, { won, lost }, winner, loser, before) => {
    assert.deepEqual(won, { ok: true, existed: false }, '2w1 race: the winner made the household');
    assert.deepEqual(
      lost,
      { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_found },
      "2w1 race: the loser's 23505 on uq_admissions_used_client_id is answered not_found, never thrown",
    );
    assert.equal(await householdCount(observer), before + 1, '2w1 race: one household, not two');
    assert.equal(await membershipCount(observer, winner.adult), 1, '2w1 race: the winner owns it');
    assert.equal(await membershipCount(observer, loser.adult), 0, '2w1 race: the loser has none');
    assert.ok(
      await stillUnused(observer, loser.adult),
      "2w1 race: the loser's admission is still unused, its email kept",
    );
  },
);

/** Setup's race cases, in the order the runner takes them. */
export const SETUP_RACE_CASES: readonly RaceCase[] = [
  ...setupTwoClientIds,
  ...setupDoubleSubmit,
  ...setupOneClientIdTwoAdults,
];
