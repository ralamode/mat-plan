import assert from 'node:assert/strict';

import {
  CURRENT_AUDIENCE_STATEMENT_VERSION,
  HOUSEHOLD_ROLE,
  newId,
  SETUP_PUBLIC_REFUSAL,
  SETUP_REFUSAL,
} from '@mat-plan/shared';
import { and, eq, getTableName, isNull, sql, type SQL } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';

import { schema } from '../../src/client';
import {
  createAdmissionStanding,
  holdsEligibleCreateAdmission,
} from '../../src/queries/setup/admission';
import type { Executor } from '../../src/writers/executor';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { insertHouseholdMember } from '../../src/writers/ownership';
import { setupAnswerWithoutClerk, setupHousehold } from '../../src/writers/setup';
import {
  asTx,
  lockTimeoutSetBy,
  orFail,
  rolledBack,
  type VerifyContext,
  type VerifyTx,
} from './harness';

/**
 * `db:verify` proofs for setting up a household (Beta 1 G1, chunk 2w plan 2w1; spec K13, O1, RG10,
 * RG48; D8's predicate). Every proof runs in a rolled-back transaction, so the shared database keeps
 * no household, membership or admission from here. Called LAST by `verify.ts`, after every other
 * module, so no earlier mutation's first failure moves.
 *
 * **Three races are staged on PGlite's one connection** (mutations 932, 937, 938). A race needs two
 * connections; what this module stages is what the loser SEES: the winner's rows appear inside the
 * writer's own transaction just before the statement that loses (so the conditional update matches
 * nothing, or the insert meets a `23505`), and again, committed as far as the writer can tell, in the
 * outer transaction once the writer has rolled its own back. The interleaving itself, two
 * transactions waiting on one row, is 2w0's runner's (`scripts/concurrency/`).
 */

const NAME = 'The Setup Family';
/** The 13+ statement a screen shows today, and one it never does (cast past the type, as only an old page could send). */
const TICKED = CURRENT_AUDIENCE_STATEMENT_VERSION;
const NOT_CURRENT = 'v0' as never;

/** A fresh, distinct verify identity: a Clerk-shaped id and an address the CHECK accepts. */
function adult(tag: string): { clerkUserId: string; email: string } {
  return { clerkUserId: `user_verifysetup${tag}`, email: `setup-${tag}@example.test` };
}

/** An admission: `create` (no household) or `join` (a household set at issue), live or expired. */
async function admit(
  tx: VerifyTx,
  email: string,
  opts: { expired?: boolean; joinHouseholdId?: number } = {},
): Promise<void> {
  await tx.insert(schema.admissions).values({
    email,
    expiresAt: opts.expired ? sql`now() - interval '1 day'` : sql`now() + interval '7 days'`,
    householdId: opts.joinHouseholdId ?? null,
  });
}

async function newHousehold(tx: Executor, name: string): Promise<number> {
  const [row] = await tx
    .insert(schema.households)
    .values({ publicId: newId(), name })
    .returning({ id: schema.households.id });
  return row!.id;
}

/** The row counts a refusal must leave as they were. */
async function counts(tx: VerifyTx): Promise<string> {
  const [row] = (
    await tx.execute<{ h: number; m: number; used: number }>(
      sql`SELECT (SELECT count(*) FROM households)::int AS h,
                 (SELECT count(*) FROM household_members)::int AS m,
                 (SELECT count(*) FROM admissions WHERE used_at IS NOT NULL)::int AS used`,
    )
  ).rows;
  return JSON.stringify(row);
}

async function admissionOf(tx: VerifyTx, where: SQL) {
  const [row] = await tx
    .select({
      email: schema.admissions.email,
      usedAt: schema.admissions.usedAt,
      usedClientId: schema.admissions.usedClientId,
      householdId: schema.admissions.householdId,
    })
    .from(schema.admissions)
    .where(where);
  return row;
}

async function membershipsOf(tx: VerifyTx, clerkUserId: string) {
  return tx
    .select({
      householdId: schema.householdMembers.householdId,
      role: schema.householdMembers.role,
    })
    .from(schema.householdMembers)
    .where(
      and(
        eq(schema.householdMembers.clerkUserId, clerkUserId),
        isNull(schema.householdMembers.deletedAt),
      ),
    );
}

/** The adult's 13+ statement on their live membership; `atNow` is Postgres's own comparison. */
async function statementOf(tx: VerifyTx, clerkUserId: string) {
  const at = schema.householdMembers.audienceStatementAt;
  return tx
    .select({
      version: schema.householdMembers.audienceStatementVersion,
      atNow: sql<boolean | null>`${at} = now()`,
      anHourAgo: sql<boolean | null>`${at} = now() - interval '1 hour'`,
    })
    .from(schema.householdMembers)
    .where(
      and(
        eq(schema.householdMembers.clerkUserId, clerkUserId),
        isNull(schema.householdMembers.deletedAt),
      ),
    );
}

/** Another setup winning the race: a household, `email`'s admission used for it, and its owner. */
async function winnerUses(
  tx: Executor,
  email: string,
  clerkUserId: string,
  clientId: string,
): Promise<void> {
  const householdId = await newHousehold(tx, 'The Winner');
  await tx
    .update(schema.admissions)
    .set({ usedAt: sql`now()`, usedClientId: clientId, householdId, email: null })
    .where(eq(schema.admissions.email, email));
  await tx
    .insert(schema.householdMembers)
    .values({ publicId: newId(), householdId, clerkUserId, role: HOUSEHOLD_ROLE.owner });
}

/**
 * `exec`, with a race staged: the writer's first `method` on `table` (`update` or `insert`) runs
 * `winner` on the writer's own transaction just before it executes, and once that transaction has
 * failed, `winner` runs again on `exec` (the outer transaction, where the writer's re-read looks).
 */
function racing(
  exec: Executor,
  method: 'update' | 'insert',
  table: PgTable,
  winner: (tx: Executor) => Promise<void>,
): Executor {
  return new Proxy(exec, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target) as unknown;
      if (prop !== 'transaction' || typeof value !== 'function') {
        return typeof value === 'function' ? value.bind(target) : value;
      }
      return async (fn: (tx: Executor) => Promise<unknown>) => {
        try {
          return await (value as Executor['transaction']).call(target, (inner) =>
            fn(armed(inner as Executor, method, table, winner)),
          );
        } catch (e) {
          await winner(target);
          throw e;
        }
      };
    },
  });
}

/**
 * The writer's transaction, whose first `method` on `table` runs `winner` before it executes. A
 * savepoint the writer opens inside it is armed too (sharing the one shot), so a writer that moves
 * the statement into a nested transaction still meets the race (mutation 945).
 */
function armed(
  tx: Executor,
  method: 'update' | 'insert',
  table: PgTable,
  winner: (tx: Executor) => Promise<void>,
  shot: { fired: boolean } = { fired: false },
): Executor {
  return new Proxy(tx, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target) as unknown;
      if (typeof value !== 'function') return value;
      if (prop === 'transaction') {
        return (fn: (inner: Executor) => Promise<unknown>) =>
          (value as Executor['transaction']).call(target, (inner) =>
            fn(armed(inner as Executor, method, table, winner, shot)),
          );
      }
      if (prop !== method) return value.bind(target);
      return (t: PgTable, ...rest: unknown[]) => {
        const builder = (value as (...a: unknown[]) => object).call(target, t, ...rest);
        if (shot.fired || t !== table) return builder;
        shot.fired = true;
        return deferred(builder, () => winner(target));
      };
    },
  });
}

/** A query builder whose execution (`then`) waits for `before`, through every chained call. */
function deferred<T extends object>(builder: T, before: () => Promise<void>): T {
  return new Proxy(builder, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target) as unknown;
      if (prop === 'then') {
        return (ok: (v: unknown) => unknown, fail: (e: unknown) => unknown) =>
          before().then(() => (target as unknown as PromiseLike<unknown>).then(ok, fail), fail);
      }
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        const out = (value as (...a: unknown[]) => unknown).apply(target, args);
        return out !== null && typeof out === 'object' ? deferred(out, before) : out;
      };
    },
  });
}

/**
 * `exec`, with a winner landed before the writer's `k`-th statement (1-based, counting every
 * `execute` and every executed `select`, `insert` and `update` of the writer's own transaction).
 * As {@link racing}, the winner runs on the writer's transaction (so every later statement sees it,
 * as a commit between two `READ COMMITTED` statements would show), and again on `exec` once that
 * transaction has failed. `landed` says what the `k`-th statement was, or stays unset when the
 * writer ran fewer than `k`.
 */
function landingBefore(
  exec: Executor,
  k: number,
  winner: (tx: Executor) => Promise<void>,
): { exec: Executor; landed: { on?: string } } {
  const landed: { on?: string } = {};
  const proxied = new Proxy(exec, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target) as unknown;
      if (prop !== 'transaction' || typeof value !== 'function') {
        return typeof value === 'function' ? value.bind(target) : value;
      }
      return async (fn: (tx: Executor) => Promise<unknown>) => {
        try {
          return await (value as Executor['transaction']).call(target, (inner) =>
            fn(counting(inner as Executor, k, winner, landed)),
          );
        } catch (e) {
          if (landed.on) await winner(target);
          throw e;
        }
      };
    },
  });
  return { exec: proxied, landed };
}

/** The writer's transaction, running `winner` before its `k`-th statement. */
function counting(
  tx: Executor,
  k: number,
  winner: (tx: Executor) => Promise<void>,
  landed: { on?: string },
): Executor {
  let n = 0;
  const before = (what: string) => async () => {
    n += 1;
    if (n !== k) return;
    landed.on = what;
    await winner(tx);
  };
  return new Proxy(tx, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target) as unknown;
      if (typeof value !== 'function') return value;
      if (prop === 'execute') {
        return async (...args: unknown[]) => {
          await before('execute')();
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      }
      if (prop !== 'select' && prop !== 'insert' && prop !== 'update') return value.bind(target);
      return (...args: unknown[]) => {
        const table = prop === 'select' ? '' : ` ${getTableName(args[0] as PgTable)}`;
        const builder = (value as (...a: unknown[]) => object).apply(target, args);
        return deferred(builder, before(`${String(prop)}${table}`));
      };
    },
  });
}

export async function verifySetup(_ctx: VerifyContext): Promise<void> {
  // ── D8: the one predicate, as the point read ──────────────────────────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const live = adult('live');
    const expired = adult('expired');
    const join = adult('join');
    await admit(tx, live.email);
    await admit(tx, expired.email, { expired: true });
    await admit(tx, join.email, { joinHouseholdId: await newHousehold(asTx(tx), 'Joinable') });

    assert.equal(
      await holdsEligibleCreateAdmission(exec, `  ${live.email.toUpperCase()} `),
      true,
      '2w1 D8: an unused, unexpired create admission is eligible, compared trimmed and lower-cased',
    );
    assert.equal(
      await holdsEligibleCreateAdmission(exec, expired.email),
      false,
      '2w1 D8: an EXPIRED create admission is not eligible (the predicate reads the database clock)',
    );
    assert.equal(
      await holdsEligibleCreateAdmission(exec, join.email),
      false,
      '2w1 D8 / RG48: a JOIN admission (household set at issue) is never eligible',
    );
    assert.equal(await holdsEligibleCreateAdmission(exec, null), false, '2w1 D8: no address');
    assert.deepEqual(
      [
        await createAdmissionStanding(exec, live.email),
        await createAdmissionStanding(exec, expired.email),
        await createAdmissionStanding(exec, join.email),
        await createAdmissionStanding(exec, adult('nobody').email),
      ],
      ['eligible', 'expired', 'none', 'none'],
      '2w1 D8: each standing, by the same predicate',
    );
  });

  // ── O1 / K13: the first setup, its replay, and a member calling again ─────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const a = adult('first');
    const clientId = newId();
    await admit(tx, a.email);
    const before = await counts(tx);

    const { set: bounded, result: first } = await lockTimeoutSetBy(tx, () =>
      orFail('2w1 O1: a first setup', () =>
        setupHousehold(exec, {
          clerkUserId: a.clerkUserId,
          verifiedPrimaryEmail: a.email.toUpperCase(),
          clientId,
          name: NAME,
          audienceStatement: TICKED,
        }),
      ),
    );
    assert.deepEqual(
      first,
      { ok: true, existed: false },
      '2w1 O1: a first setup answers existed: false',
    );
    assert.ok(bounded, '2w1: setupHousehold sets lock_timeout in its own transaction');

    const used = await admissionOf(tx, eq(schema.admissions.usedClientId, clientId));
    assert.ok(
      used && used.usedAt !== null && used.email === null && used.householdId !== null,
      '2w1 K13: after setup the admission is used, records its household and its email is cleared',
    );
    const members = await membershipsOf(tx, a.clerkUserId);
    assert.deepEqual(
      members,
      [{ householdId: used.householdId, role: HOUSEHOLD_ROLE.owner }],
      '2w1 K13: the adult owns the household setup made, the one its admission records (the scope gets the RETURNING id)',
    );
    const [household] = await tx
      .select({ name: schema.households.name })
      .from(schema.households)
      .where(eq(schema.households.id, used.householdId!));
    assert.equal(household?.name, NAME, '2w1: the household carries the name as given');
    const made = await counts(tx);

    const replay = await orFail('2w1 RG10: a replay', () =>
      setupHousehold(exec, {
        clerkUserId: a.clerkUserId,
        verifiedPrimaryEmail: a.email,
        clientId,
        name: 'Another name',
        audienceStatement: TICKED,
      }),
    );
    assert.deepEqual(
      replay,
      { ok: true, existed: false },
      '2w1 RG10: a retry with the same clientId answers the identical first result (existed: false)',
    );
    assert.deepEqual(
      await setupAnswerWithoutClerk(exec, { clerkUserId: a.clerkUserId, clientId }),
      { ok: true, existed: false },
      '2w1 RG10: …and so does the answer the app gives before reading Clerk',
    );

    const again = await orFail('2w1 K13: a member calling again', () =>
      setupHousehold(exec, {
        clerkUserId: a.clerkUserId,
        verifiedPrimaryEmail: a.email,
        clientId: newId(),
        name: 'Renamed',
        audienceStatement: TICKED,
      }),
    );
    assert.deepEqual(
      again,
      { ok: true, existed: true },
      '2w1 K13: a member calling again with another clientId answers existed: true',
    );
    assert.deepEqual(
      await setupAnswerWithoutClerk(exec, { clerkUserId: a.clerkUserId, clientId: newId() }),
      { ok: true, existed: true },
      '2w1 K13: …and so does the answer the app gives before reading Clerk',
    );
    assert.equal(
      await setupAnswerWithoutClerk(exec, { clerkUserId: adult('stranger').clerkUserId, clientId }),
      null,
      '2w1: another adult with the first clientId is neither a replay nor a member',
    );
    const [kept] = await tx
      .select({ name: schema.households.name })
      .from(schema.households)
      .where(eq(schema.households.id, used.householdId!));
    assert.equal(kept?.name, NAME, '2w1: neither the replay nor the member call renames it');
    assert.equal(await counts(tx), made, '2w1: the replay and the member call write nothing');
    assert.notEqual(made, before, '2w1: (control) the first setup did write');
  });

  // ── K13 § Delta 6: a clientId another household's setup used ─────────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const owner = adult('owner');
    const spent = newId();
    await admit(tx, owner.email);
    await orFail('2w1 § Delta 6: the other household is set up', () =>
      setupHousehold(exec, {
        clerkUserId: owner.clerkUserId,
        verifiedPrimaryEmail: owner.email,
        clientId: spent,
        name: NAME,
        audienceStatement: TICKED,
      }),
    );

    const holder = adult('holder');
    const expired = adult('lapsed');
    const member = adult('member');
    await admit(tx, holder.email);
    await admit(tx, expired.email, { expired: true });
    await admit(tx, member.email);
    await orFail('2w1 § Delta 6: a member of a third household is set up', () =>
      setupHousehold(exec, {
        clerkUserId: member.clerkUserId,
        verifiedPrimaryEmail: member.email,
        clientId: newId(),
        name: NAME,
        audienceStatement: TICKED,
      }),
    );
    const before = await counts(tx);
    const answer = (who: { clerkUserId: string; email: string }, email: string | null) =>
      orFail(`2w1 § Delta 6: another household's clientId (${who.email})`, () =>
        setupHousehold(exec, {
          clerkUserId: who.clerkUserId,
          verifiedPrimaryEmail: email,
          clientId: spent,
          name: 'Taken',
          audienceStatement: TICKED,
        }),
      );

    assert.deepEqual(
      await answer(holder, holder.email),
      { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_found },
      "2w1 § Delta 6: another household's clientId, from an adult with a valid create admission, is not_found",
    );
    const still = await admissionOf(tx, eq(schema.admissions.email, holder.email));
    assert.ok(
      still && still.usedAt === null && still.householdId === null,
      "2w1 § Delta 6: …and that adult's admission is still unused",
    );
    assert.deepEqual(
      await answer(member, member.email),
      { ok: true, existed: true },
      "2w1 § Delta 6: another household's clientId, from a member, is no replay: existed: true",
    );
    assert.deepEqual(
      await answer(adult('none'), adult('none').email),
      { ok: false, reason: SETUP_REFUSAL.no_admission },
      "2w1 § Delta 6: another household's clientId, from an adult with no admission, is refused",
    );
    assert.deepEqual(
      await answer(expired, expired.email),
      { ok: false, reason: SETUP_REFUSAL.admission_expired },
      '2w1 § Delta 6: …and from an adult whose admission expired, by that word',
    );
    assert.equal(
      await counts(tx),
      before,
      "2w1 § Delta 6: another household's clientId writes nothing",
    );
  });

  // ── RG48 and the refusals: nothing is written ─────────────────────────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const join = adult('joiner');
    const lapsed = adult('expiredonly');
    const unverified = adult('unverified');
    const joinHousehold = await newHousehold(asTx(tx), 'Joinable');
    await admit(tx, join.email, { joinHouseholdId: joinHousehold });
    await admit(tx, lapsed.email, { expired: true });
    await admit(tx, unverified.email);
    const before = await counts(tx);
    const refused = (who: { clerkUserId: string }, email: string | null) =>
      orFail('2w1: a refused setup', () =>
        setupHousehold(exec, {
          clerkUserId: who.clerkUserId,
          verifiedPrimaryEmail: email,
          clientId: newId(),
          name: NAME,
          audienceStatement: TICKED,
        }),
      );

    assert.deepEqual(
      await refused(join, join.email),
      { ok: false, reason: SETUP_REFUSAL.no_admission },
      '2w1 RG48: an adult holding only a JOIN admission is no_admission',
    );
    const joinRow = await admissionOf(tx, eq(schema.admissions.email, join.email));
    assert.ok(
      joinRow && joinRow.usedAt === null && joinRow.householdId === joinHousehold,
      '2w1 RG48: …and the join admission is untouched',
    );
    assert.deepEqual(
      await refused(lapsed, lapsed.email),
      { ok: false, reason: SETUP_REFUSAL.admission_expired },
      '2w1: an expired create admission is admission_expired',
    );
    assert.deepEqual(
      await refused(unverified, null),
      { ok: false, reason: SETUP_REFUSAL.no_admission },
      '2w1 5a item 1: no verified primary address is no_admission, whatever admissions exist',
    );
    assert.equal(await counts(tx), before, '2w1: a refused setup writes nothing');
  });

  // ── The races' answers (mutations 932, 937, 938) ──────────────────────────────────────────────
  // The re-check after an empty update: the loser is a member by then.
  await rolledBack(async (tx) => {
    const a = adult('raceother');
    await admit(tx, a.email);
    const before = JSON.parse(await counts(tx)) as { h: number; m: number; used: number };
    const exec = racing(asTx(tx), 'update', schema.admissions, (t) =>
      winnerUses(t, a.email, a.clerkUserId, newId()),
    );
    const lost = await orFail('2w1 K13: a setup that loses the admission to another submit', () =>
      setupHousehold(exec, {
        clerkUserId: a.clerkUserId,
        verifiedPrimaryEmail: a.email,
        clientId: newId(),
        name: NAME,
        audienceStatement: TICKED,
      }),
    );
    assert.deepEqual(
      lost,
      { ok: true, existed: true },
      '2w1 K13: the loser of two submits with different clientIds re-checks after its empty update and answers existed: true',
    );
    assert.deepEqual(
      JSON.parse(await counts(tx)),
      { ...before, h: before.h + 1, m: before.m + 1, used: before.used + 1 },
      "2w1 K13: …and the loser's household was rolled back: only the winner's rows remain",
    );
  });
  await rolledBack(async (tx) => {
    const a = adult('racesame');
    const clientId = newId();
    await admit(tx, a.email);
    const exec = racing(asTx(tx), 'update', schema.admissions, (t) =>
      winnerUses(t, a.email, a.clerkUserId, clientId),
    );
    assert.deepEqual(
      await orFail('2w1 K13: a double submit', () =>
        setupHousehold(exec, {
          clerkUserId: a.clerkUserId,
          verifiedPrimaryEmail: a.email,
          clientId,
          name: NAME,
          audienceStatement: TICKED,
        }),
      ),
      { ok: true, existed: false },
      '2w1 K13: the loser of a double submit (one clientId) answers the identical first result',
    );
  });
  // A 23505 on uq_admissions_used_client_id: another adult's setup recorded this clientId first.
  await rolledBack(async (tx) => {
    const a = adult('raceclient');
    const clientId = newId();
    await admit(tx, a.email);
    const exec = racing(asTx(tx), 'update', schema.admissions, async (t) => {
      await t.insert(schema.admissions).values({
        email: null,
        expiresAt: sql`now() + interval '7 days'`,
        usedAt: sql`now()`,
        usedClientId: clientId,
        householdId: await newHousehold(t, 'Elsewhere'),
      });
    });
    assert.deepEqual(
      await orFail(
        '2w1 K13: a 23505 on uq_admissions_used_client_id is answered, never thrown',
        () =>
          setupHousehold(exec, {
            clerkUserId: a.clerkUserId,
            verifiedPrimaryEmail: a.email,
            clientId,
            name: NAME,
            audienceStatement: TICKED,
          }),
      ),
      { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_found },
      '2w1 K13: a clientId another setup recorded mid-transaction answers not_found',
    );
    const mine = await admissionOf(tx, eq(schema.admissions.email, a.email));
    assert.ok(mine && mine.usedAt === null, '2w1 K13: …with the admission still unused');
  });
  // A 23505 on uq_household_members_clerk_user: a membership was made for this adult meanwhile.
  await rolledBack(async (tx) => {
    const a = adult('racemember');
    await admit(tx, a.email);
    const before = JSON.parse(await counts(tx)) as { h: number; m: number; used: number };
    const exec = racing(asTx(tx), 'insert', schema.householdMembers, async (t) => {
      const householdId = await newHousehold(t, 'Claimed');
      await t.insert(schema.householdMembers).values({
        publicId: newId(),
        householdId,
        clerkUserId: a.clerkUserId,
        role: HOUSEHOLD_ROLE.owner,
      });
    });
    assert.deepEqual(
      await orFail(
        '2w1 K13: a 23505 on uq_household_members_clerk_user is answered, never thrown',
        () =>
          setupHousehold(exec, {
            clerkUserId: a.clerkUserId,
            verifiedPrimaryEmail: a.email,
            clientId: newId(),
            name: NAME,
            audienceStatement: TICKED,
          }),
      ),
      { ok: true, existed: true },
      '2w1 K13: an adult made a member mid-transaction answers existed: true',
    );
    // The loser had inserted its household and consumed its admission before the 23505: the
    // rollback must undo both, leaving only the staged winner's household and membership.
    const mine = await admissionOf(tx, eq(schema.admissions.email, a.email));
    assert.ok(
      mine && mine.usedAt === null && mine.householdId === null,
      "2w1 K13: …the loser's admission is rolled back to unused, with its email",
    );
    assert.deepEqual(
      JSON.parse(await counts(tx)),
      { ...before, h: before.h + 1, m: before.m + 1 },
      "2w1 K13: …and the loser's household is rolled back: only the winner's rows remain",
    );
  });

  // ── A winner that commits between ANY two of the writer's statements (mutations 943, 944) ─────
  // READ COMMITTED gives each statement its own snapshot, so the loser must answer the winner's
  // result wherever the winner's commit falls, up to the consuming update (past it, a real winner
  // waits on the loser's row lock instead). For a double submit (one clientId) that is the
  // identical first answer; for a second submit with its own clientId it is existed: true.
  for (const sameClientId of [true, false]) {
    for (let k = 1; ; k += 1) {
      let landed: string | undefined;
      await rolledBack(async (tx) => {
        const a = adult(sameClientId ? `landsame${k}` : `landother${k}`);
        const winnersId = newId();
        await admit(tx, a.email);
        const before = JSON.parse(await counts(tx)) as { h: number; m: number; used: number };
        const staged = landingBefore(asTx(tx), k, (t) =>
          winnerUses(t, a.email, a.clerkUserId, winnersId),
        );
        const answer = await orFail(`2w1 K13: a winner landed before statement ${k}`, () =>
          setupHousehold(staged.exec, {
            clerkUserId: a.clerkUserId,
            verifiedPrimaryEmail: a.email,
            clientId: sameClientId ? winnersId : newId(),
            name: NAME,
            audienceStatement: TICKED,
          }),
        );
        landed = staged.landed.on;
        if (!landed) return;
        const where = `before statement ${k} (${staged.landed.on})`;
        assert.deepEqual(
          answer,
          { ok: true, existed: !sameClientId },
          sameClientId
            ? `2w1 K13 RG10: a double submit whose winner commits ${where} answers the identical first result`
            : `2w1 K13: a second submit whose winner commits ${where} answers existed: true`,
        );
        assert.deepEqual(
          JSON.parse(await counts(tx)),
          { ...before, h: before.h + 1, m: before.m + 1, used: before.used + 1 },
          `2w1 K13: …and only the winner's household remains (${where})`,
        );
      });
      if (landed === undefined || landed === 'update admissions') {
        // A floor: the loop must reach the consuming update, or the proxy counted nothing it names.
        assert.equal(landed, 'update admissions', '2w1 K13: the landing loop reached the update');
        break;
      }
    }
  }

  // ── The 13+ statement (13+ PR 5; mutations 750 to 753) ────────────────────────────────────────
  // The tick is written with the owner's membership, and a replay or a member never rewrites it.
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const a = adult('ticked');
    const clientId = newId();
    await admit(tx, a.email);
    const call = (label: string, id: string, audienceStatement: typeof TICKED) =>
      orFail(label, () =>
        setupHousehold(exec, {
          clerkUserId: a.clerkUserId,
          verifiedPrimaryEmail: a.email,
          clientId: id,
          name: NAME,
          audienceStatement,
        }),
      );

    assert.deepEqual(
      await call('13+: a first setup', clientId, TICKED),
      { ok: true, existed: false },
      '13+: (control) the ticked setup lands',
    );
    assert.deepEqual(
      await statementOf(tx, a.clerkUserId),
      [{ version: TICKED, atNow: true, anHourAgo: false }],
      "13+: setup writes the ticked version and the database's now() on the owner's membership",
    );

    await tx
      .update(schema.householdMembers)
      .set({ audienceStatementAt: sql`now() - interval '1 hour'` })
      .where(eq(schema.householdMembers.clerkUserId, a.clerkUserId));
    const made = await counts(tx);
    const firstTick = [{ version: TICKED, atNow: false, anHourAgo: true }];

    assert.deepEqual(
      await call('13+: a replay', clientId, TICKED),
      { ok: true, existed: false },
      '13+: a replay with the same version gets the first answer',
    );
    assert.deepEqual(
      await statementOf(tx, a.clerkUserId),
      firstTick,
      "13+: a replay keeps the first tick's time",
    );
    assert.deepEqual(
      await call('13+: a replay after the wording changed', clientId, NOT_CURRENT),
      { ok: true, existed: false },
      '13+: a replay carrying a version that is no longer current gets the first answer',
    );
    assert.deepEqual(
      await call('13+: a member after the wording changed', newId(), NOT_CURRENT),
      { ok: true, existed: true },
      '13+: a member calling again with a version that is not current answers existed: true',
    );
    assert.deepEqual(
      await statementOf(tx, a.clerkUserId),
      firstTick,
      "13+: neither call touches the member's statement",
    );
    assert.equal(await counts(tx), made, '13+: the replays and the member call write nothing');
  });

  // A version that is not current, or none: one answer for every admission state, nothing written.
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const eligible = adult('oldpage');
    const lapsed = adult('oldpagelapsed');
    const nobody = adult('oldpagenobody');
    await admit(tx, eligible.email);
    await admit(tx, lapsed.email, { expired: true });
    const before = await counts(tx);
    for (const [who, state] of [
      [eligible, 'an eligible admission'],
      [lapsed, 'an expired admission'],
      [nobody, 'no admission'],
    ] as const) {
      for (const [version, sent] of [
        [NOT_CURRENT, 'a version that is not current'],
        [undefined as never, 'no tick'],
      ] as const) {
        assert.deepEqual(
          await orFail(`13+: setup with ${sent}, from an adult with ${state}`, () =>
            setupHousehold(exec, {
              clerkUserId: who.clerkUserId,
              verifiedPrimaryEmail: who.email,
              clientId: newId(),
              name: NAME,
              audienceStatement: version,
            }),
          ),
          { ok: false, reason: SETUP_PUBLIC_REFUSAL.statement_outdated },
          `13+: ${sent} is statement_outdated, from an adult with ${state}`,
        );
      }
    }
    assert.equal(await counts(tx), before, '13+: a refused statement writes nothing');
    const kept = await admissionOf(tx, eq(schema.admissions.email, eligible.email));
    assert.ok(
      kept && kept.usedAt === null && kept.householdId === null,
      '13+: …and the eligible admission is still unused',
    );
  });

  // The one membership insert: an operator's bind has no statement, and a stale tick throws.
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const scope = householdScopeForScript(await newHousehold(exec, 'By Hand'));
    const bound = adult('byhand');
    const stale = adult('stale');
    await insertHouseholdMember(
      exec,
      scope,
      { publicId: newId(), clerkUserId: bound.clerkUserId, role: HOUSEHOLD_ROLE.owner },
      { kind: 'byHand' },
    );
    assert.deepEqual(
      await statementOf(tx, bound.clerkUserId),
      [{ version: null, atNow: null, anHourAgo: null }],
      '13+: a membership made by hand has no version and no time',
    );
    const before = await counts(tx);
    await assert.rejects(
      insertHouseholdMember(
        exec,
        scope,
        { publicId: newId(), clerkUserId: stale.clerkUserId, role: HOUSEHOLD_ROLE.owner },
        { kind: 'ticked', version: NOT_CURRENT },
      ),
      /not the current one/,
      '13+: the membership insert throws on a version that is not current',
    );
    assert.equal(await counts(tx), before, '13+: …and writes no row');
    // 13+ PR 5b (mutation 1010): a kind the type does not list, through a cast, is refused too,
    // rather than binding a member with no statement as `byHand` would.
    await assert.rejects(
      insertHouseholdMember(
        exec,
        scope,
        {
          publicId: newId(),
          clerkUserId: adult('unknownkind').clerkUserId,
          role: HOUSEHOLD_ROLE.owner,
        },
        { kind: 'claimed' } as never,
      ),
      /neither ticked nor by hand/,
      '13+: the membership insert throws on a statement kind it does not know',
    );
    assert.equal(await counts(tx), before, '13+: …and writes no row for it either');
  });

  console.log(
    "✓ 13+: setup writes the ticked statement and its time on the owner's membership; a stale or " +
      'missing one is refused before any write, a replay or a bind by hand never sets one, and an ' +
      'unknown statement kind is refused',
  );
  console.log(
    '✓ 2w1: setup makes one household per admitted adult; a replay, a member, a join admission, an ' +
      "expired one and another household's clientId each write nothing; the races answer, never throw",
  );
}
