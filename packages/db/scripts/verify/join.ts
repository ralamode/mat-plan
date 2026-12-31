import assert from 'node:assert/strict';

import {
  CURRENT_AUDIENCE_STATEMENT_VERSION,
  HOUSEHOLD_ROLE,
  newId,
  SETUP_PUBLIC_REFUSAL,
  SETUP_REFUSAL,
} from '@mat-plan/shared';
import { eq, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import { usableInvitesFor } from '../../src/queries/setup/admission';
import type { Executor } from '../../src/writers/executor';
import {
  declineInvite,
  joinAnswerWithoutClerk,
  joinHousehold,
  setupAnswerWithoutClerk,
  setupHousehold,
} from '../../src/writers/setup';
import { asTx, lockTimeoutSetBy, orFail, rolledBack, type VerifyTx } from './harness';
import { adult, counts, landingBefore, membershipsOf, newHousehold, statementOf } from './setup';
import { joinAdmissionValues } from './test-database';

/**
 * `db:verify` proofs for joining a group from an invite and declining one (`JOIN-1` PR 2;
 * `docs/plans/beta1-join.md` J2). Every proof runs in a rolled-back transaction. The interleavings two
 * connections are needed for are `scripts/concurrency/join.ts`'s.
 */

const TICKED = CURRENT_AUDIENCE_STATEMENT_VERSION;
const JOINED = { ok: true, existed: false, joined: true } as const;
const NOT_LINKED = { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_linked } as const;

type Person = { clerkUserId: string; email: string };
type Invite = { inviteId: string; householdId: number; senderId: number };

/** A live invite for `email`, sent by a new owner of `householdId` (a new group, unless given). */
async function invite(
  tx: VerifyTx,
  email: string,
  opts: { householdId?: number; name?: string } = {},
): Promise<Invite> {
  const householdId =
    opts.householdId ?? (await newHousehold(asTx(tx), opts.name ?? 'The Invited Group'));
  const values = await joinAdmissionValues(asTx(tx), householdId);
  await tx
    .insert(schema.admissions)
    .values({ email, expiresAt: sql`now() + interval '7 days'`, ...values });
  return { inviteId: values.publicId, householdId, senderId: values.invitedByMemberId };
}

const byId = (inviteId: string) => eq(schema.admissions.publicId, inviteId);

async function rowOf(tx: VerifyTx, inviteId: string) {
  const [row] = await tx.select().from(schema.admissions).where(byId(inviteId));
  return row;
}

const join = (
  exec: Executor,
  who: Person,
  inviteId: string,
  over: { clientId?: string; email?: string | null; statement?: typeof TICKED } = {},
) =>
  orFail('JOIN-1: a join', () =>
    joinHousehold(exec, {
      clerkUserId: who.clerkUserId,
      verifiedPrimaryEmail: over.email === undefined ? who.email : over.email,
      clientId: over.clientId ?? newId(),
      inviteId,
      audienceStatement: over.statement ?? TICKED,
    }),
  );

/** Another submit by the same adult winning the invite, as `landingBefore` lands it. */
async function winnerJoins(tx: Executor, who: Person, sent: Invite, clientId: string) {
  await tx
    .update(schema.admissions)
    .set({ usedAt: sql`now()`, usedClientId: clientId, email: null, invitedByMemberId: null })
    .where(byId(sent.inviteId));
  await tx.insert(schema.householdMembers).values({
    publicId: newId(),
    householdId: sent.householdId,
    clerkUserId: who.clerkUserId,
    role: HOUSEHOLD_ROLE.owner,
  });
}

export async function verifyJoin(): Promise<void> {
  // ── A join, its replay, and an adult who already belongs somewhere ─────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const who = adult('joinfirst');
    const clientId = newId();
    const sent = await invite(tx, who.email);
    const alsoSent = await invite(tx, who.email, { name: 'A Second Group' });
    const before = JSON.parse(await counts(tx)) as { h: number; m: number; used: number };

    const { set: bounded, result } = await lockTimeoutSetBy(tx, () =>
      join(exec, who, sent.inviteId.toUpperCase(), {
        clientId,
        email: ` ${who.email.toUpperCase()}`,
      }),
    );
    assert.deepEqual(result, JOINED, 'JOIN-1: a first join answers joined, existed: false');
    assert.ok(bounded, 'JOIN-1: joinHousehold sets lock_timeout in its own transaction');
    assert.deepEqual(
      await membershipsOf(tx, who.clerkUserId),
      [{ householdId: sent.householdId, role: HOUSEHOLD_ROLE.owner }],
      'JOIN-1: the adult is an owner of the group the invite was for (the scope gets the RETURNING id)',
    );
    assert.deepEqual(
      await statementOf(tx, who.clerkUserId),
      [{ version: TICKED, atNow: true, anHourAgo: false }],
      'JOIN-1: the membership carries the ticked statement and its time',
    );
    const used = await rowOf(tx, sent.inviteId);
    assert.ok(
      used &&
        used.usedAt !== null &&
        used.usedClientId === clientId &&
        used.email === null &&
        used.invitedByMemberId === null &&
        used.householdId === sent.householdId,
      'JOIN-1: the used invite keeps its own id and group, and drops the address and the sender',
    );
    const after = await counts(tx);
    assert.deepEqual(
      JSON.parse(after),
      { ...before, m: before.m + 1, used: before.used + 1 },
      'JOIN-1: a join makes one membership and no group',
    );

    // The replay, and what is not one.
    assert.deepEqual(
      await join(exec, who, sent.inviteId, { clientId }),
      JOINED,
      'JOIN-1: a retry with both ids answers the identical first result',
    );
    assert.deepEqual(
      await join(exec, who, alsoSent.inviteId, { clientId }),
      { ok: false, reason: SETUP_PUBLIC_REFUSAL.in_another_group },
      'JOIN-1: the same clientId with another invite is not a replay: in_another_group',
    );
    assert.deepEqual(
      await join(exec, who, sent.inviteId),
      { ok: true, existed: true },
      'JOIN-1: a member of the invite’s group with another clientId answers existed: true',
    );
    assert.equal(
      await joinAnswerWithoutClerk(exec, {
        clerkUserId: adult('joinstranger').clerkUserId,
        clientId,
        inviteId: sent.inviteId,
      }),
      null,
      'JOIN-1: another adult with both ids is neither a replay nor a member',
    );
    assert.equal(await counts(tx), after, 'JOIN-1: none of those writes anything');

    // Setup and a join never answer for each other.
    assert.deepEqual(
      await setupAnswerWithoutClerk(exec, { clerkUserId: who.clerkUserId, clientId }),
      { ok: true, existed: true },
      'JOIN-1: setup does not answer a join’s clientId as its own replay (existed: true, not false)',
    );
  });

  // ── A membership in a deleted group still counts ───────────────────────────────────────────────
  await rolledBack(async (tx) => {
    const who = adult('joindeleted');
    const gone = await newHousehold(asTx(tx), 'A Deleted Group');
    await tx.insert(schema.householdMembers).values({
      publicId: newId(),
      householdId: gone,
      clerkUserId: who.clerkUserId,
      role: HOUSEHOLD_ROLE.owner,
    });
    await tx
      .update(schema.households)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.households.id, gone));
    const sent = await invite(tx, who.email);
    const before = await counts(tx);
    assert.deepEqual(
      await join(asTx(tx), who, sent.inviteId),
      { ok: false, reason: SETUP_PUBLIC_REFUSAL.in_another_group },
      'JOIN-1: an adult whose only membership is in a deleted group is refused, never a throw',
    );
    assert.equal(await counts(tx), before, 'JOIN-1: …and nothing is written');
  });

  // ── Every invite that cannot be used gives one answer and writes nothing ───────────────────────
  const unusable: readonly {
    what: string;
    /** Still usable under its new id: only the old id is dead. */
    listed?: true;
    spoil: (tx: VerifyTx, sent: Invite) => Promise<unknown>;
  }[] = [
    {
      what: 'an expired invite',
      spoil: (tx, sent) =>
        tx
          .update(schema.admissions)
          .set({ expiresAt: sql`now() - interval '1 minute'` })
          .where(byId(sent.inviteId)),
    },
    {
      what: 'an invite given a new id',
      listed: true,
      spoil: (tx, sent) =>
        tx.update(schema.admissions).set({ publicId: newId() }).where(byId(sent.inviteId)),
    },
    {
      what: 'an invite to another address',
      spoil: (tx, sent) =>
        tx
          .update(schema.admissions)
          .set({ email: adult('joinsomeoneelse').email })
          .where(byId(sent.inviteId)),
    },
    {
      what: 'an invite whose sender is no longer an owner',
      spoil: (tx, sent) =>
        tx
          .update(schema.householdMembers)
          .set({ role: HOUSEHOLD_ROLE.member })
          .where(eq(schema.householdMembers.id, sent.senderId)),
    },
    {
      what: 'an invite whose sender was removed',
      spoil: (tx, sent) =>
        tx
          .update(schema.householdMembers)
          .set({ deletedAt: sql`now()` })
          .where(eq(schema.householdMembers.id, sent.senderId)),
    },
    {
      what: 'an invite to a deleted group',
      spoil: (tx, sent) =>
        tx
          .update(schema.households)
          .set({ deletedAt: sql`now()` })
          .where(eq(schema.households.id, sent.householdId)),
    },
    {
      what: 'an invite whose sender belongs to another group',
      spoil: async (tx, sent) =>
        tx
          .update(schema.householdMembers)
          .set({ householdId: await newHousehold(asTx(tx), 'Elsewhere') })
          .where(eq(schema.householdMembers.id, sent.senderId)),
    },
    {
      what: 'an invite someone else used',
      spoil: (tx, sent) => winnerJoins(asTx(tx), adult('joinearlier'), sent, newId()),
    },
  ];
  for (const { what, listed, spoil } of unusable) {
    await rolledBack(async (tx) => {
      const who = adult('joinrefused');
      const sent = await invite(tx, who.email);
      assert.equal(
        (await usableInvitesFor(asTx(tx), who.email)).length,
        1,
        `JOIN-1: (control) usable before it is ${what}`,
      );
      await spoil(tx, sent);
      const before = await counts(tx);
      assert.deepEqual(
        await join(asTx(tx), who, sent.inviteId),
        NOT_LINKED,
        `JOIN-1: ${what} is not_linked`,
      );
      assert.equal(
        (await usableInvitesFor(asTx(tx), who.email)).length,
        listed ? 1 : 0,
        `JOIN-1: …and ${what} is ${listed ? 'listed under the new one' : 'not listed'}`,
      );
      assert.equal(await counts(tx), before, `JOIN-1: …and ${what} writes nothing`);
    });
  }

  // 🔴 The clock (mutation 1241). One transaction, so `now()` stays at its start: an invite that ends
  // just after it, joined later, must refuse.
  await rolledBack(async (tx) => {
    const who = adult('joinclock');
    const sent = await invite(tx, who.email);
    await tx
      .update(schema.admissions)
      .set({ expiresAt: sql`now() + interval '50 milliseconds'` })
      .where(byId(sent.inviteId));
    await tx.execute(sql`select pg_sleep(0.1)`);
    const [clock] = (
      await tx.execute<{ inside: boolean }>(
        sql`select expires_at > now() as inside from admissions where public_id = ${sent.inviteId}`,
      )
    ).rows;
    assert.equal(
      clock?.inside,
      true,
      'JOIN-1: (control) the invite outlives the transaction’s now()',
    );
    assert.deepEqual(
      await join(asTx(tx), who, sent.inviteId),
      NOT_LINKED,
      'JOIN-1: an invite that ended after the join’s transaction began refuses (clock_timestamp)',
    );
  });

  // ── The other refusals, and their order ────────────────────────────────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const who = adult('joinorder');
    const sent = await invite(tx, who.email);
    const spent = newId();
    const other = adult('joinspent');
    const otherSent = await invite(tx, other.email);
    assert.deepEqual(
      await join(exec, other, otherSent.inviteId, { clientId: spent }),
      JOINED,
      'JOIN-1: (control) another adult joins their own group under the clientId',
    );
    const before = await counts(tx);

    const outdated = { ok: false, reason: SETUP_PUBLIC_REFUSAL.statement_outdated } as const;
    const old = { statement: 'v0' as never };
    assert.deepEqual(
      [await join(exec, who, sent.inviteId, old), await join(exec, who, newId(), old)],
      [outdated, outdated],
      'JOIN-1: a statement that is not current is refused before the invite is read',
    );
    assert.deepEqual(
      await join(exec, who, sent.inviteId, { clientId: spent }),
      { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_found },
      'JOIN-1: a usable invite with a spent clientId is not_found',
    );
    assert.deepEqual(
      [
        await join(exec, who, newId()),
        await join(exec, who, otherSent.inviteId),
        await join(exec, who, newId(), { clientId: spent }),
        await join(exec, who, sent.inviteId, { email: null }),
      ],
      [NOT_LINKED, NOT_LINKED, NOT_LINKED, NOT_LINKED],
      'JOIN-1: an unknown invite, a used one, a spent clientId without a usable invite and no verified address give one answer',
    );
    assert.equal(await counts(tx), before, 'JOIN-1: a refused join writes nothing');
    assert.deepEqual(
      await setupHousehold(exec, {
        clerkUserId: who.clerkUserId,
        verifiedPrimaryEmail: who.email,
        clientId: newId(),
        name: 'Mine Instead',
        audienceStatement: TICKED,
      }),
      { ok: false, reason: SETUP_REFUSAL.no_admission },
      'JOIN-1: an invite never lets its adult set up a group',
    );
  });

  // ── What the invited adult is shown ────────────────────────────────────────────────────────────
  await rolledBack(async (tx) => {
    const who = adult('joinlist');
    const later = await invite(tx, who.email, { name: 'Ends Later' });
    const sooner = await invite(tx, who.email, { name: 'Ends Sooner' });
    await invite(tx, adult('joinlistother').email);
    await tx
      .update(schema.admissions)
      .set({ expiresAt: sql`now() + interval '1 day'` })
      .where(byId(sooner.inviteId));
    const listed = await usableInvitesFor(asTx(tx), ` ${who.email.toUpperCase()}`);
    assert.deepEqual(
      listed.map((i) => [i.publicId, i.groupName, i.senderClerkUserId]),
      [
        [sooner.inviteId, 'Ends Sooner', `user_invitesender${sooner.inviteId}`],
        [later.inviteId, 'Ends Later', `user_invitesender${later.inviteId}`],
      ],
      'JOIN-1: an adult is listed the invites to their own address, soonest to end first',
    );
    assert.deepEqual(await usableInvitesFor(asTx(tx), null), [], 'JOIN-1: no address, no invites');
  });

  // ── Declining ──────────────────────────────────────────────────────────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const who = adult('decline');
    const sent = await invite(tx, who.email);
    const kept = await rowOf(tx, sent.inviteId);
    const none = { endedAdmissionId: null };
    const decline = (email: string | null, inviteId = sent.inviteId) =>
      declineInvite(exec, { inviteId, verifiedPrimaryEmail: email });

    assert.deepEqual(
      [
        await decline(adult('declineother').email),
        await decline(null),
        await decline(who.email, newId()),
      ],
      [none, none, none],
      'JOIN-1: another address, no address or an unknown invite ends nothing',
    );
    assert.deepEqual(await rowOf(tx, sent.inviteId), kept, 'JOIN-1: …and the invite is untouched');

    const { set: bounded, result } = await lockTimeoutSetBy(tx, () => decline(who.email));
    assert.deepEqual(
      result,
      { endedAdmissionId: kept!.id },
      'JOIN-1: a decline answers the row it ended, for the clean-up',
    );
    assert.ok(bounded, 'JOIN-1: declineInvite sets lock_timeout in its own transaction');
    assert.equal(await rowOf(tx, sent.inviteId), undefined, 'JOIN-1: the declined id is gone');
    const [ended] = (
      await tx.execute<{ over: boolean; unused: boolean }>(
        sql`select expires_at <= clock_timestamp() as over, used_at is null as unused
            from admissions where id = ${kept!.id}`,
      )
    ).rows;
    assert.deepEqual(ended, { over: true, unused: true }, 'JOIN-1: a declined invite has ended');
    assert.deepEqual(
      await join(exec, who, sent.inviteId),
      NOT_LINKED,
      'JOIN-1: …and cannot be used',
    );
    assert.deepEqual(await decline(who.email), none, 'JOIN-1: a second decline ends nothing');
  });
  // An invite that already ended keeps its end date, so declining it never postpones its purge.
  await rolledBack(async (tx) => {
    const who = adult('declineended');
    const sent = await invite(tx, who.email);
    await tx
      .update(schema.admissions)
      .set({ expiresAt: sql`now() - interval '6 days'` })
      .where(byId(sent.inviteId));
    const before = await rowOf(tx, sent.inviteId);
    await declineInvite(asTx(tx), { inviteId: sent.inviteId, verifiedPrimaryEmail: who.email });
    const [after] = await tx
      .select({ expiresAt: schema.admissions.expiresAt })
      .from(schema.admissions)
      .where(eq(schema.admissions.id, before!.id));
    assert.deepEqual(
      after!.expiresAt,
      before!.expiresAt,
      'JOIN-1: declining an ended invite does not move its end date',
    );
  });

  // ── A winner that commits between ANY two of the join's statements ─────────────────────────────
  for (const sameClientId of [true, false]) {
    for (let k = 1; ; k += 1) {
      let landed: string | undefined;
      await rolledBack(async (tx) => {
        const who = adult(sameClientId ? `joinlandsame${k}` : `joinlandother${k}`);
        const winnersId = newId();
        const sent = await invite(tx, who.email);
        const before = JSON.parse(await counts(tx)) as { h: number; m: number; used: number };
        const staged = landingBefore(asTx(tx), k, (t) => winnerJoins(t, who, sent, winnersId));
        const answer = await join(staged.exec, who, sent.inviteId, {
          clientId: sameClientId ? winnersId : newId(),
        });
        landed = staged.landed.on;
        if (!landed) return;
        const where = `before statement ${k} (${landed})`;
        assert.deepEqual(
          answer,
          sameClientId ? JOINED : { ok: true, existed: true },
          `JOIN-1: a second submit whose winner commits ${where} answers as its winner did`,
        );
        assert.deepEqual(
          JSON.parse(await counts(tx)),
          { ...before, m: before.m + 1, used: before.used + 1 },
          `JOIN-1: …and one membership remains (${where})`,
        );
      });
      if (landed === undefined || landed === 'update admissions') {
        assert.equal(landed, 'update admissions', 'JOIN-1: the landing loop reached the update');
        break;
      }
    }
  }

  console.log(
    '✓ JOIN-1 PR 2: a usable invite joins its own group once, as an owner with the ticked statement; every other invite gives one answer and writes nothing; a decline ends only the caller’s',
  );
}
