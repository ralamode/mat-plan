import assert from 'node:assert/strict';

import {
  CURRENT_AUDIENCE_STATEMENT_VERSION,
  HOUSEHOLD_ROLE,
  type HouseholdRole,
  newId,
} from '@mat-plan/shared';
import { eq, getTableName, is, sql } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';

import { type Database, schema } from '../../src/client';
import type { MemberEdge } from '../../src/member-edges';
import { membershipHousehold } from '../../src/queries/household-membership';
import { setupHousehold } from '../../src/writers/setup';
import {
  PINNED_ENV_FALLBACKS,
  PRODUCTION_PIN_PREFIX,
  REHEARSAL_DB_HOST,
} from '../corrections/erasure-gates';
import { appliedMigrations, checkoutMigrations, CORRECTIONS } from '../corrections/registry';
import {
  ASKED_BY_MAINTAINER,
  REMOVE_MEMBER_ENV,
  REMOVE_MEMBER_FLAG,
  REMOVE_MEMBER_NAME,
  type RemoveMemberDeps,
  runRemoveMember,
} from '../corrections/remove-member';
import { lineText } from '../corrections/summary';

import { asDb, asTx, lockTimeoutSetBy, rolledBack, rowsOf, type VerifyTx } from './harness';

/**
 * **Removing an adult from a group** (`MEMBER-1` PR 2; plan `docs/plans/member-1-remove-an-adult.md`,
 * § Test plan): `remove-member`, its `--undo` and its `--replay`, driven on this database. Two removals
 * at once are `../concurrency/remove-member.ts`'s.
 *
 * Every case runs in a transaction that is rolled back. `now()` does not move inside one, so each
 * fixture sets its memberships' dates by hand; the later admin is inserted FIRST, so their id is the
 * lower one and an order read from the id decides every case the wrong way round.
 */
export async function verifyRemoveMember(): Promise<void> {
  const before = PINNED_ENV_FALLBACKS.map((name) => [name, process.env[name]] as const);
  for (const [name] of before) delete process.env[name];
  try {
    await verifyWhoMayAsk();
    await verifyRemoval();
    await verifyRefusals();
    await verifyRerunsAndDryRun();
    await verifySetupRetry();
    await verifyPendingEdges();
    await verifyUndo();
    await verifyReplay();
    await verifyTargets();
  } finally {
    for (const [name, value] of before) if (value !== undefined) process.env[name] = value;
  }
  console.log(
    '✓ MEMBER-1: remove-member hides one membership and changes nothing else; it refuses the last ' +
      'admin, a later admin’s request and a stale restatement; --undo and --replay do what the plan says',
  );
}

const T = 'MEMBER-1';
const { owner, member } = HOUSEHOLD_ROLE;
const REMOTE = `postgres://u:p@${REHEARSAL_DB_HOST}/postgres?sslmode=require`;
const COPY_OF_PRODUCTION = 'postgres://u:p@ep-copy.invalid/postgres?sslmode=require';

const EARLY = '2024-03-01T10:00:00.000001Z';
/** One microsecond after `EARLY`: a JavaScript date would call the two equal. */
const LATER = '2024-03-01T10:00:00.000002Z';
/** Microseconds a JavaScript date would drop, so an EXPECT read through one refuses every apply. */
const CHANGED = '2024-05-06T07:08:09.123456Z';

type Adult = { id: number; publicId: string; account: string };
let nextAccount = 0;

async function household(tx: VerifyTx) {
  const publicId = newId();
  const [row] = await tx
    .insert(schema.households)
    .values({ publicId, name: 'Home' })
    .returning({ id: schema.households.id });
  return { id: row!.id, publicId };
}

async function adult(
  tx: VerifyTx,
  householdId: number,
  opts: { role: HouseholdRole; joined: string; hidden?: boolean; account?: string },
): Promise<Adult> {
  const account = opts.account ?? `user_verifyremove${++nextAccount}`;
  const publicId = newId();
  const [row] = await tx
    .insert(schema.householdMembers)
    .values({
      publicId,
      householdId,
      clerkUserId: account,
      role: opts.role,
      audienceStatementVersion: 'v1',
      audienceStatementAt: sql`${opts.joined}::timestamptz`,
      createdAt: sql`${opts.joined}::timestamptz`,
      updatedAt: sql`${CHANGED}::timestamptz`,
      deletedAt: opts.hidden ? sql`${CHANGED}::timestamptz` : null,
    })
    .returning({ id: schema.householdMembers.id });
  return { id: row!.id, publicId, account };
}

/** A group with an earlier and a later admin; the later one has the LOWER id. */
async function couple(tx: VerifyTx) {
  const group = await household(tx);
  const later = await adult(tx, group.id, { role: owner, joined: LATER });
  const earlier = await adult(tx, group.id, { role: owner, joined: EARLY });
  assert.ok(later.id < earlier.id, `${T}: the later admin has the lower id`);
  return { group, earlier, later };
}

const expectOf = (a: Adult) => `${a.publicId}@${CHANGED}`;

type Ask = {
  group: { publicId: string };
  account?: string;
  askedBy?: string;
  expect?: string;
  flag?: string;
  apply?: boolean;
  url?: string;
  extraEnv?: Record<string, string>;
} & Pick<Partial<RemoveMemberDeps>, 'edges' | 'migrations'>;

async function run(tx: VerifyTx, ask: Ask) {
  const printed: string[] = [];
  try {
    const lines = await runRemoveMember(asDb(tx) as unknown as Database, {
      apply: ask.apply ?? false,
      flags: new Set(ask.flag ? [ask.flag] : []),
      env: {
        [REMOVE_MEMBER_ENV.household]: ask.group.publicId,
        [REMOVE_MEMBER_ENV.account]: ask.account,
        [REMOVE_MEMBER_ENV.askedBy]: ask.askedBy,
        [REMOVE_MEMBER_ENV.expect]: ask.expect,
        ...ask.extraEnv,
      },
      targetUrl: ask.url ?? REMOTE,
      migrations: ask.migrations ?? { applied: appliedMigrations, checkout: checkoutMigrations },
      print: (line) => printed.push(line),
      edges: ask.edges,
    });
    return { ok: true as const, text: lines.map(lineText).join('\n'), printed: printed.join('\n') };
  } catch (err) {
    return {
      ok: false as const,
      text: err instanceof Error ? err.message : String(err),
      printed: printed.join('\n'),
    };
  }
}

const TABLES = (Object.values(schema) as unknown[]).filter((v): v is PgTable => is(v, PgTable));

/** Every row of every table, as text, so an unnamed change anywhere is seen. */
async function everyRow(tx: VerifyTx): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (const table of TABLES) {
    const rows = rowsOf<{ row: string }>(
      await tx.execute(sql`SELECT to_jsonb(t)::text AS row FROM ${table} AS t ORDER BY 1`),
    );
    out.set(
      getTableName(table),
      rows.map((r) => r.row),
    );
  }
  return out;
}

/** The rows that differ, as `table: n`, and nothing for a table that is the same. */
function changes(before: Map<string, string[]>, after: Map<string, string[]>) {
  return [...before].flatMap(([table, rows]) => {
    const now = after.get(table)!;
    const gone = rows.filter((r) => !now.includes(r));
    const added = now.filter((r) => !rows.includes(r));
    return gone.length + added.length === 0 ? [] : [{ table, gone, added }];
  });
}

/** Runs `ask` with `--apply`, which must refuse with `reason` and leave every row as it was. */
async function refusesWritingNothing(tx: VerifyTx, ask: Ask, reason: RegExp, what: string) {
  const before = await everyRow(tx);
  const got = await run(tx, { ...ask, apply: true });
  assert.ok(!got.ok, `${T}: ${what} is refused (it said: ${got.text})`);
  assert.match(got.text, reason, `${T}: ${what} is refused for its own reason`);
  assert.deepEqual(changes(before, await everyRow(tx)), [], `${T}: ${what} writes nothing`);
}

const reaches = async (tx: VerifyTx, a: Adult) =>
  (await membershipHousehold(asDb(tx), a.account)).length > 0;

async function verifyRemoval() {
  await rolledBack(async (tx) => {
    // Another group first, so an unscoped write meets it before this one.
    const other = await couple(tx);
    const { group, earlier, later } = await couple(tx);
    const before = await everyRow(tx);

    const dry = await run(tx, { group, account: later.account, askedBy: earlier.account });
    assert.ok(dry.ok, `${T}: the dry run answers (${dry.text})`);
    assert.ok(
      dry.text.includes(`${REMOVE_MEMBER_ENV.expect}=${expectOf(later)} and --apply`),
      `${T}: the dry run prints the membership's id and its last change, to the microsecond`,
    );
    assert.match(dry.text, /the adult who asked joined first/, `${T}: and who joined earlier`);
    assert.ok(dry.text.includes(`${PRODUCTION_PIN_PREFIX}yes`), `${T}: and the pin`);
    assert.deepEqual(changes(before, await everyRow(tx)), [], `${T}: the dry run writes nothing`);

    const done = await run(tx, {
      group,
      account: later.account,
      askedBy: earlier.account,
      expect: expectOf(later),
      apply: true,
    });
    assert.ok(done.ok, `${T}: an earlier admin's request removes a later one (${done.text})`);
    assert.match(done.text, /access to the group has ended\. Nothing is left\./);

    assert.equal(await reaches(tx, later), false, `${T}: a removed adult reaches no group`);
    assert.equal(await reaches(tx, earlier), true, `${T}: the group's other adult still does`);
    assert.equal(await reaches(tx, other.later), true, `${T}: and so does another group's`);

    const diff = changes(before, await everyRow(tx));
    assert.deepEqual(
      diff.map((d) => [d.table, d.gone.length, d.added.length]),
      [['household_members', 1, 1]],
      `${T}: a removal changes one membership and no other row of any table`,
    );
    const was = JSON.parse(diff[0]!.gone[0]!) as Record<string, unknown>;
    const is_ = JSON.parse(diff[0]!.added[0]!) as Record<string, unknown>;
    assert.equal(was.public_id, later.publicId, `${T}: it is the named adult's`);
    assert.deepEqual(
      Object.keys(was).filter((k) => was[k] !== is_[k]),
      Object.keys(was).filter((k) => k === 'deleted_at' || k === 'updated_at'),
      `${T}: only deleted_at and updated_at move; the account, the join date and the 13+ statement stay`,
    );
    for (const secret of [later.account, earlier.account]) {
      assert.ok(
        !dry.text.includes(secret) && !done.text.includes(secret),
        `${T}: no account id is printed`,
      );
    }
  });

  // Through the registry, as the operator runs it.
  await rolledBack(async (tx) => {
    const { group, earlier, later } = await couple(tx);
    const entry = CORRECTIONS.find((c) => c.name === REMOVE_MEMBER_NAME);
    assert.ok(entry, `${T}: the registry holds ${REMOVE_MEMBER_NAME}`);
    const vars = {
      DATABASE_URL_UNPOOLED: REMOTE,
      [REMOVE_MEMBER_ENV.household]: group.publicId,
      [REMOVE_MEMBER_ENV.account]: later.account,
      [REMOVE_MEMBER_ENV.askedBy]: earlier.account,
      [REMOVE_MEMBER_ENV.expect]: expectOf(later),
    };
    const held = Object.keys(vars).map((k) => [k, process.env[k]] as const);
    const pooled = process.env.DATABASE_URL;
    Object.assign(process.env, vars);
    try {
      process.env.DATABASE_URL = REMOTE;
      delete process.env.DATABASE_URL_UNPOOLED;
      await assert.rejects(
        async () => entry.run(asDb(tx) as unknown as Database, true, new Set()),
        /DATABASE_URL_UNPOOLED is not set/,
        `${T}: the registry never falls back to the pooled string`,
      );
      process.env.DATABASE_URL_UNPOOLED = REMOTE;
      await entry.run(asDb(tx) as unknown as Database, true, new Set());
    } finally {
      if (pooled === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = pooled;
      for (const [k, v] of held) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
    assert.equal(await reaches(tx, later), false, `${T}: the registry's entry removes the adult`);
  });
}

async function verifyWhoMayAsk() {
  /** One request in a savepoint of its own, so each case starts from the same group. */
  const asks = async (tx: VerifyTx, ask: Ask, allowed: RegExp | null, what: string) => {
    await rolledBack(async (sp) => {
      if (allowed) return refusesWritingNothing(sp, ask, allowed, what);
      const got = await run(sp, { ...ask, apply: true });
      assert.ok(got.ok, `${T}: ${what} is allowed (${got.text})`);
    }, tx);
  };
  const THE_MAINTAINERS = /did not join before .* the maintainer's to decide/;

  await rolledBack(async (tx) => {
    const { group, earlier, later } = await couple(tx);
    const plain = await adult(tx, group.id, { role: member, joined: LATER });
    const about = (target: Adult, askedBy: string): Ask => ({
      group,
      account: target.account,
      askedBy,
      expect: expectOf(target),
    });
    await asks(tx, about(later, later.account), null, 'a later admin leaving');
    await asks(tx, about(earlier, earlier.account), null, 'an earlier admin leaving');
    await asks(tx, about(plain, plain.account), null, 'a member leaving');
    await asks(tx, about(later, earlier.account), null, 'an earlier admin about a later one');
    await asks(
      tx,
      about(earlier, later.account),
      THE_MAINTAINERS,
      'a later admin about an earlier one (the order is by date, never by id)',
    );
    await asks(
      tx,
      about(earlier, ASKED_BY_MAINTAINER),
      null,
      'the maintainer about the earlier admin',
    );
    await asks(
      tx,
      about(later, plain.account),
      /not an admin of this group now/,
      'a member asking about an admin',
    );
    const dry = await run(tx, { ...about(earlier, later.account) });
    assert.ok(
      dry.ok && /would refuse --apply/.test(dry.text) && !dry.text.includes(earlier.publicId),
      `${T}: a dry run says --apply would refuse, and gives nothing to copy (${dry.text})`,
    );
  });

  await rolledBack(async (tx) => {
    const group = await household(tx);
    const one = await adult(tx, group.id, { role: owner, joined: EARLY });
    const two = await adult(tx, group.id, { role: owner, joined: EARLY });
    const about = (target: Adult, askedBy: string): Ask => ({
      group,
      account: target.account,
      askedBy,
      expect: expectOf(target),
    });
    await asks(tx, about(two, one.account), THE_MAINTAINERS, 'one of two who joined together');
    await asks(tx, about(one, two.account), THE_MAINTAINERS, 'the other of the two');
    await asks(tx, about(two, ASKED_BY_MAINTAINER), null, 'the maintainer about one of the two');
  });
}

async function verifyRefusals() {
  await rolledBack(async (tx) => {
    const { group, earlier, later } = await couple(tx);
    const other = await couple(tx);
    const gone = await adult(tx, group.id, { role: owner, joined: EARLY, hidden: true });
    const base: Ask = {
      group,
      account: later.account,
      askedBy: earlier.account,
      expect: expectOf(later),
    };

    const alone = await household(tx);
    const last = await adult(tx, alone.id, { role: owner, joined: EARLY });
    await adult(tx, alone.id, { role: member, joined: LATER });
    for (const askedBy of [last.account, ASKED_BY_MAINTAINER]) {
      await refusesWritingNothing(
        tx,
        { group: alone, account: last.account, askedBy, expect: expectOf(last) },
        /leave the group with no admin/,
        'removing the last admin, a member staying',
      );
    }

    await refusesWritingNothing(
      tx,
      { ...base, account: other.later.account, expect: expectOf(other.later) },
      /no live membership in this group/,
      "another group's adult",
    );
    await refusesWritingNothing(
      tx,
      { ...base, askedBy: other.earlier.account },
      /not an admin of this group now/,
      "a request from another group's admin",
    );
    await refusesWritingNothing(
      tx,
      { ...base, askedBy: gone.account },
      /not an admin of this group now/,
      'a request from an adult already removed',
    );

    const hidden = await couple(tx);
    await tx
      .update(schema.households)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.households.id, hidden.group.id));
    await refusesWritingNothing(
      tx,
      {
        group: hidden.group,
        account: hidden.later.account,
        askedBy: hidden.earlier.account,
        expect: expectOf(hidden.later),
      },
      /this group is hidden/,
      'a hidden group',
    );
    await refusesWritingNothing(
      tx,
      { ...base, group: { publicId: newId() } },
      /no group with this id/,
      'a group that is not here',
    );

    const stale = `${later.publicId}@2024-05-06T07:08:09.123455Z`;
    await refusesWritingNothing(tx, { ...base, expect: stale }, /as it is now/, 'a stale EXPECT');
    await refusesWritingNothing(
      tx,
      { ...base, expect: `${newId()}@${CHANGED}` },
      /as it is now/,
      "an EXPECT naming another membership, at this one's last change",
    );
    await refusesWritingNothing(
      tx,
      { ...base, expect: undefined },
      /--apply needs REMOVE_MEMBER_EXPECT/,
      'a missing EXPECT',
    );
    await refusesWritingNothing(
      tx,
      {
        ...base,
        migrations: { applied: appliedMigrations, checkout: () => ({ count: 1, last: 1 }) },
      },
      /ahead of this checkout/,
      'a checkout on other migrations',
    );
    const dry = await run(tx, {
      ...base,
      migrations: { applied: appliedMigrations, checkout: () => ({ count: 1, last: 1 }) },
    });
    assert.ok(!dry.ok, `${T}: and its dry run refuses too`);
  });
}

async function verifyRerunsAndDryRun() {
  await rolledBack(async (tx) => {
    const { group, earlier, later } = await couple(tx);
    const third = await adult(tx, group.id, { role: owner, joined: LATER });
    const ask: Ask = {
      group,
      account: later.account,
      askedBy: earlier.account,
      expect: expectOf(later),
    };

    const never = await run(tx, { ...ask, account: 'user_verifyremovenever' });
    assert.match(never.text, /has never been in this group/, `${T}: the dry run's first answer`);
    const inIt = await run(tx, ask);
    assert.match(inIt.text, /This account is in this group/, `${T}: its second`);
    assert.ok((await run(tx, { ...ask, apply: true })).ok, `${T}: the removal runs`);
    const out = await run(tx, ask);
    assert.match(
      out.text,
      /was removed from this group\. Nothing is left\./,
      `${T}: its third, from the apply's own line without the flag`,
    );

    const mistyped = await run(tx, { ...ask, account: 'user_verifyremovenever' });
    assert.match(
      mistyped.text,
      /has never been in this group/,
      `${T}: another adult's removal is never read as this account's`,
    );

    // The asker leaves; the re-run still says so and writes nothing.
    const leaves = await run(tx, {
      group,
      account: earlier.account,
      askedBy: earlier.account,
      expect: expectOf(earlier),
      apply: true,
    });
    assert.ok(leaves.ok, `${T}: the asker leaves too (${leaves.text})`);
    const before = await everyRow(tx);
    for (const again of [
      ask,
      { ...ask, account: earlier.account, askedBy: earlier.account, expect: expectOf(earlier) },
    ]) {
      const got = await run(tx, { ...again, apply: true });
      assert.ok(
        got.ok && /already removed/.test(got.text),
        `${T}: a re-run finds the removal done, the asker having left (${got.text})`,
      );
    }
    assert.deepEqual(changes(before, await everyRow(tx)), [], `${T}: and a re-run writes nothing`);

    // Added again: a new membership, which the old line must not remove, nor call removed.
    const back = await adult(tx, group.id, { role: owner, joined: LATER, account: later.account });
    const old = await run(tx, { ...ask, apply: true });
    assert.ok(
      old.ok && /in the group through another membership, and has access/.test(old.text),
      `${T}: an old --apply line says the adult is in the group again (${old.text})`,
    );
    assert.equal(await reaches(tx, back), true, `${T}: and leaves the new membership alone`);
    const anew: Ask = { ...ask, askedBy: ASKED_BY_MAINTAINER };
    const fresh = /REMOVE_MEMBER_EXPECT=(\S+)/.exec((await run(tx, anew)).text)?.[1];
    const gone = await run(tx, { ...anew, expect: fresh, apply: true });
    assert.ok(gone.ok, `${T}: a fresh line removes the new membership (${gone.text})`);
    assert.equal(await reaches(tx, back), false, `${T}: an adult added again can be removed again`);
    assert.equal(await reaches(tx, third), true, `${T}: the third admin is never touched`);
  });
}

/** The adult who set the group up is removed; their setup form is sent again (K13's replay). */
async function verifySetupRetry() {
  await rolledBack(async (tx) => {
    const account = 'user_verifyremovesetup';
    const email = 'remove-setup@example.test';
    await tx.insert(schema.admissions).values({ email, expiresAt: sql`now() + interval '7 days'` });
    const submit = () =>
      setupHousehold(asTx(tx), {
        clerkUserId: account,
        verifiedPrimaryEmail: email,
        clientId,
        name: 'Set Up Here',
        audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
      });
    const clientId = newId();
    assert.deepEqual(await submit(), { ok: true, existed: false }, `${T}: a group is set up`);
    const [row] = await tx
      .select({ id: schema.households.id, publicId: schema.households.publicId })
      .from(schema.householdMembers)
      .innerJoin(schema.households, eq(schema.households.id, schema.householdMembers.householdId))
      .where(eq(schema.householdMembers.clerkUserId, account));
    await adult(tx, row!.id, { role: owner, joined: LATER });
    const ask: Ask = { group: row!, account, askedBy: account };
    const printed = /REMOVE_MEMBER_EXPECT=(\S+)/.exec((await run(tx, ask)).text)?.[1];
    const done = await run(tx, { ...ask, expect: printed, apply: true });
    assert.ok(done.ok, `${T}: what the dry run printed is what --apply takes (${done.text})`);

    const before = await everyRow(tx);
    const again = await submit();
    assert.equal(again.ok, false, `${T}: a removed adult's setup, sent again, is refused`);
    assert.deepEqual(changes(before, await everyRow(tx)), [], `${T}: and adds them to nothing`);
  });
}

async function verifyPendingEdges() {
  await rolledBack(async (tx) => {
    const { group, earlier, later } = await couple(tx);
    // No edge is pending today, so `households.id` stands in for a column that names a membership:
    // one row there is given this membership's id.
    const pending: MemberEdge = {
      table: schema.households,
      column: schema.households.id,
      does: 'pending',
      owedBy: 'a later PR',
    };
    await tx.execute(
      sql`INSERT INTO ${schema.households} (id, public_id, name) OVERRIDING SYSTEM VALUE VALUES (${later.id}, ${newId()}, 'Names it') ON CONFLICT DO NOTHING`,
    );
    const ask: Ask = {
      group,
      account: later.account,
      askedBy: earlier.account,
      expect: expectOf(later),
      edges: [pending],
    };
    const got = await run(tx, { ...ask, apply: true });
    assert.ok(!got.ok, `${T}: a removal with rows left exits as a failure`);
    assert.match(got.printed, /^The adult IS removed/, `${T}: having said first that it stands`);
    assert.match(got.text, /was not rolled back; what is left is 1 households\.id row/);
    assert.equal(await reaches(tx, later), false, `${T}: an unbuilt clean-up keeps no adult in`);
    const dry = await run(tx, ask);
    assert.ok(
      dry.ok && /was removed from this group\. Left: 1 households\.id row/.test(dry.text),
      `${T}: the next dry run counts what is left (${dry.text})`,
    );
    const again = await run(tx, { ...ask, apply: true });
    assert.ok(!again.ok, `${T}: a re-run over it still reports it`);
    const finished = await run(tx, { ...ask, apply: true, edges: [] });
    assert.ok(
      finished.ok && /Nothing is left/.test(finished.text),
      `${T}: and once it is built, a re-run finds nothing left`,
    );
    await adult(tx, group.id, { role: owner, joined: LATER, account: later.account });
    const over = await run(tx, { ...ask, apply: true });
    assert.match(
      over.printed,
      /^That membership IS hidden, but this account is in the group through another one/,
      `${T}: an adult added again is not said to have lost their access`,
    );
    const replayed = await run(tx, {
      group,
      flag: REMOVE_MEMBER_FLAG.replay,
      expect: later.publicId,
      apply: true,
      edges: [pending],
    });
    assert.match(
      replayed.printed,
      /^That membership IS hidden, but this account is in the group/,
      `${T}: and a replay does not say so either`,
    );
  });
}

async function verifyUndo() {
  await rolledBack(async (tx) => {
    const { group, earlier, later } = await couple(tx);
    const other = await couple(tx);
    const ask: Ask = {
      group,
      account: later.account,
      askedBy: earlier.account,
      expect: expectOf(later),
    };
    const undo: Ask = { group, flag: REMOVE_MEMBER_FLAG.undo, expect: later.publicId };
    await refusesWritingNothing(tx, undo, /is live, so there is nothing/, 'undoing a live one');
    await refusesWritingNothing(
      tx,
      { ...undo, expect: other.later.publicId },
      /no membership with this id is in this group/,
      "undoing another group's",
    );

    const theirs = await adult(tx, other.group.id, { role: owner, joined: LATER, hidden: true });
    await refusesWritingNothing(
      tx,
      { ...undo, expect: theirs.publicId },
      /no membership with this id is in this group/,
      "undoing another group's hidden one",
    );

    const before = await everyRow(tx);
    assert.ok((await run(tx, { ...ask, apply: true })).ok, `${T}: the removal runs`);
    const removed = await everyRow(tx);
    const dry = await run(tx, undo);
    assert.ok(dry.ok && /re-run with --apply/.test(dry.text), `${T}: --undo has a dry run`);
    assert.deepEqual(changes(removed, await everyRow(tx)), [], `${T}: which writes nothing`);

    await rolledBack(async (sp) => {
      await adult(sp, other.group.id, { role: owner, joined: LATER, account: later.account });
      await refusesWritingNothing(
        sp,
        undo,
        /has a live membership already/,
        'undoing one whose account has joined elsewhere',
      );
    }, tx);

    await rolledBack(async (sp) => {
      await adult(sp, group.id, {
        role: owner,
        joined: CHANGED,
        account: later.account,
        hidden: true,
      });
      await refusesWritingNothing(
        sp,
        undo,
        /added back and left again since this removal/,
        'undoing a removal the adult came back from and left again',
      );
    }, tx);

    await rolledBack(async (sp) => {
      await adult(sp, group.id, {
        role: owner,
        joined: EARLY,
        account: later.account,
        hidden: true,
      });
      const latest = await run(sp, { ...undo, apply: true });
      assert.ok(
        latest.ok,
        `${T}: undoing the later of two removals still goes through (${latest.text})`,
      );
    }, tx);

    const back = await run(tx, { ...undo, apply: true });
    assert.ok(back.ok, `${T}: --undo brings the adult back (${back.text})`);
    assert.equal(await reaches(tx, later), true, `${T}: with their access`);
    const [change, ...rest] = changes(before, await everyRow(tx));
    assert.equal(rest.length, 0, `${T}: and touches no other table`);
    const was = JSON.parse(change!.gone[0]!) as Record<string, unknown>;
    const is_ = JSON.parse(change!.added[0]!) as Record<string, unknown>;
    assert.deepEqual(
      [change!.added.length, Object.keys(was).filter((k) => was[k] !== is_[k])],
      [1, ['updated_at']],
      `${T}: an undo restores the row, its id, date and statement, and moves only updated_at`,
    );
    await refusesWritingNothing(tx, ask, /as it is now/, 'the same --apply line after an undo');
  });
}

async function verifyReplay() {
  await rolledBack(async (tx) => {
    const { group, earlier, later } = await couple(tx);
    const other = await couple(tx);
    const replay: Ask = { group, flag: REMOVE_MEMBER_FLAG.replay, expect: later.publicId };

    await refusesWritingNothing(
      tx,
      { ...replay, expect: other.later.publicId },
      /in another group/,
      "a replay of another group's membership",
    );
    const before = await everyRow(tx);
    const never = await run(tx, { ...replay, expect: newId(), apply: true });
    assert.ok(
      never.ok && /No membership with this id is in this database/.test(never.text),
      `${T}: a replay of a membership made after the cut says it is not here (${never.text})`,
    );
    const dry = await run(tx, replay);
    assert.ok(dry.ok, `${T}: a replay has a dry run (${dry.text})`);
    assert.deepEqual(changes(before, await everyRow(tx)), [], `${T}: and neither writes`);

    const done = await run(tx, { ...replay, apply: true });
    assert.ok(done.ok, `${T}: a replay removes a live membership again (${done.text})`);
    assert.equal(await reaches(tx, later), false, `${T}: from the entry's two ids alone`);
    const hidden = await everyRow(tx);
    const again = await run(tx, { ...replay, apply: true });
    assert.ok(
      again.ok && /already hidden/.test(again.text),
      `${T}: a second replay finds it hidden (${again.text})`,
    );
    assert.deepEqual(changes(hidden, await everyRow(tx)), [], `${T}: and writes nothing`);

    await refusesWritingNothing(
      tx,
      { ...replay, expect: earlier.publicId },
      /leave the group with no admin/,
      'a replay that would leave no admin',
    );
  });
}

async function verifyTargets() {
  await rolledBack(async (tx) => {
    const { group, earlier, later } = await couple(tx);
    const ask: Ask = {
      group,
      account: later.account,
      askedBy: earlier.account,
      expect: expectOf(later),
    };
    await refusesWritingNothing(
      tx,
      { ...ask, url: COPY_OF_PRODUCTION },
      /is not production's pinned host/,
      'a copy of production on another host',
    );
    const dry = await run(tx, { ...ask, url: COPY_OF_PRODUCTION });
    assert.ok(
      dry.ok &&
        dry.text.includes(`${PRODUCTION_PIN_PREFIX}no`) &&
        !dry.text.includes(later.publicId),
      `${T}: its dry run says the pin is no, and prints no id (${dry.text})`,
    );
    await refusesWritingNothing(
      tx,
      { ...ask, url: `postgres://u:p@${REHEARSAL_DB_HOST}/mat_plan?sslmode=require` },
      /connected database is not the one the URL names/,
      'a connection to another database than the URL names',
    );
    const { set, result: local } = await lockTimeoutSetBy(tx, () =>
      run(tx, { ...ask, url: 'postgres://u:p@localhost:5432/x', apply: true }),
    );
    assert.ok(local.ok, `${T}: a local database is allowed (${local.text})`);
    assert.ok(set, `${T}: and a removal never waits for a lock without a limit`);
  });
}
