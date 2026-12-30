import assert from 'node:assert/strict';

import type { createClerkClient } from '@clerk/backend';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import { rowsOf, type Executor } from '../../src/writers/executor';
import { ADMIT_FLAG, runAdmit, TARGET_UNSET, type AdmitDeps } from '../corrections/admit';
import { INVITATION_STATUSES } from '../../src/admit/clerk-port';
import { clerkInvitationsPort } from '../corrections/clerk-invitations';
import { REHEARSAL_DB_HOST } from '../corrections/erasure-gates';
import { CANARY_EMAIL, CANARY_ID, FakeClerk } from '../corrections/fake-clerk';
import type { CorrectionLine } from '../corrections/summary';
import { asTx, rolledBack, type VerifyContext } from './harness';

/**
 * `db:verify` proofs for the admit correction's own rules (Beta 1 G1 chunk 2w plan, 2w2, its
 * "Mutations" list), so `db:mutations` can turn them red: `admit.test.ts` proves the same rows
 * under vitest, which `db:mutations` does not run. `runAdmit` is driven on this database inside one
 * rolled-back transaction, through the in-memory Clerk (`corrections/fake-clerk.ts`); the real
 * port's two calls that matter are proved against a recording stand-in for the SDK. Called after
 * `verifyAdmissionPurge`, LAST, so no earlier mutation's first failure moves.
 *
 * Not here: two runs at once and the lock taken through a pooled query (RG50(f)), which need two
 * connections: `scripts/concurrency/admit.ts`.
 */

const LOCAL_URL = 'postgres://u:p@localhost:5432/mat_plan';
const DAY_MS = 86_400_000;
/** A development key against a local target: the key check passes. */
const ENV = { clerkKey: 'sk_test_verify', targetUrl: LOCAL_URL };

type Outcome = { lines: CorrectionLine[]; error: null } | { lines: null; error: Error };

function depsOn(
  exec: Executor,
  clerk: FakeClerk,
  over: Partial<Omit<AdmitDeps, 'flags'>> & { flags?: string[] },
): AdmitDeps {
  const { flags, ...rest } = over;
  return {
    apply: true,
    flags: new Set(flags ?? []),
    env: ENV,
    reads: exec,
    withLock: (fn) => fn(exec, async () => {}),
    port: () => clerk,
    isTTY: false,
    print: () => {
      throw new Error('the correction printed outside --show-due-addresses');
    },
    now: () => new Date(),
    ...rest,
  };
}

async function attempt(d: AdmitDeps): Promise<Outcome> {
  try {
    return { lines: await runAdmit(d), error: null };
  } catch (err) {
    assert.ok(err instanceof Error, '2w2 admit: a failure is an Error');
    return { lines: null, error: err };
  }
}

/** The refusal's message, after checking nothing personal reached any part of it (RG49). */
function refusalOf(out: Outcome, what: string, leaks: string[] = []): string {
  assert.ok(out.error, `${what}: refused`);
  const e = out.error;
  const surface = `${e.message}\n${e.stack ?? ''}\n${String(e.cause ?? '')}`;
  for (const leak of [CANARY_EMAIL, CANARY_ID, ...leaks]) {
    assert.ok(!surface.includes(leak), `${what}: the failure carries nothing personal (RG49)`);
  }
  return e.message;
}

async function unusedRows(exec: Executor, email: string) {
  return exec
    .select({ expiresAt: schema.admissions.expiresAt })
    .from(schema.admissions)
    .where(and(eq(schema.admissions.email, email), isNull(schema.admissions.usedAt)));
}

/** The transaction's `now()`, as `PURGE_AS_OF` spells it, `daysBack` days earlier. */
async function asOfIso(exec: Executor, daysBack = 0): Promise<string> {
  const [row] = rowsOf<{ ms: string }>(
    await exec.execute(sql`SELECT floor(extract(epoch FROM now()) * 1000)::bigint::text AS ms`),
  );
  return new Date(Number(row?.ms) - daysBack * DAY_MS).toISOString();
}

async function admission(exec: Executor, email: string, expiresInDays: number) {
  await exec.insert(schema.admissions).values({
    email,
    expiresAt: sql`now() + make_interval(days => ${expiresInDays})`,
  });
}

/** A stand-in for `createClerkClient`'s result that records each call the real port makes. */
function recordingSdk() {
  const calls: string[] = [];
  const page = async () => ({ data: [], totalCount: 0 });
  const sdk = {
    users: { getUserList: page },
    invitations: {
      getInvitationList: async (p: { status?: string }) => {
        calls.push(`list:${p.status ?? 'default'}`);
        return page();
      },
      deleteInvitation: async () => {
        calls.push('delete');
      },
      revokeInvitation: async () => {
        calls.push('revoke');
      },
      createInvitation: async () => {
        calls.push('create');
        throw new Error('not called here');
      },
    },
  };
  const options: unknown[] = [];
  const make = ((o: unknown) => {
    options.push(o);
    return sdk;
  }) as unknown as typeof createClerkClient;
  return { calls, make, options };
}

export async function verifyAdmitCorrection(_ctx: VerifyContext): Promise<void> {
  await rolledBack(async (tx) => {
    const exec = asTx(tx);

    // 1. Step 4's order: the invitation, THEN the admission. A failed send writes nothing.
    {
      const email = 'admit-order@example.test';
      const clerk = new FakeClerk();
      clerk.failOn = 'createInvitation';
      const out = await attempt(depsOn(exec, clerk, { env: { ...ENV, email } }));
      refusalOf(out, '2w2 admit: a failed send', [email]);
      assert.equal(
        (await unusedRows(exec, email)).length,
        0,
        '2w2 admit: the invitation is sent before the admission is written, so a failed send writes none',
      );
    }

    // 2. RG50(c): a pending invitation flagged revoked is never usable.
    {
      const email = 'admit-revoked@example.test';
      const clerk = new FakeClerk();
      clerk.invite(email, 'pending', Date.now(), true);
      const out = await attempt(depsOn(exec, clerk, { env: { ...ENV, email } }));
      assert.ok(
        out.error?.message.includes('RG50(c)') && (await unusedRows(exec, email)).length === 0,
        '2w2 admit: a revoked pending invitation is never usable (RG50(c)); nothing written',
      );
    }

    // 3. A dry run builds no Clerk port, so it cannot call one (spec :461).
    {
      const email = 'admit-dry@example.test';
      const clerk = new FakeClerk();
      let built = 0;
      for (const flags of [[], [ADMIT_FLAG.remove], [ADMIT_FLAG.purge]]) {
        await runAdmit(
          depsOn(exec, clerk, {
            apply: false,
            flags,
            env: { ...ENV, email },
            port: () => {
              built += 1;
              return clerk;
            },
          }),
        );
      }
      assert.ok(
        built === 0 && clerk.calls.length === 0,
        '2w2 admit: a dry run builds no Clerk port and calls nothing, in every mode',
      );
    }

    // 4. The purge deletes only its own address's invitations: Clerk's `query` is a search.
    {
      const email = 'admit-purge@example.test';
      const near = `${email}.other`;
      await admission(exec, email, -40);
      const clerk = new FakeClerk();
      clerk.invite(email, 'expired', Date.now() - 54 * DAY_MS);
      const kept = clerk.invite(near, 'pending', Date.now());
      await runAdmit(
        depsOn(exec, clerk, {
          flags: [ADMIT_FLAG.purge],
          env: { ...ENV, purgeAsOf: await asOfIso(exec) },
        }),
      );
      assert.deepEqual(
        clerk.invitations.map((i) => i.id),
        [kept],
        '2w2 admit: the purge deletes its address’s invitations and never another address’s',
      );
    }

    // 5–6. The real port: a delete is Clerk's delete (a revoke keeps the email copy), and an
    // address's listing asks for every status (the default listing omits revoked ones).
    {
      const { calls, make, options } = recordingSdk();
      const port = clerkInvitationsPort('sk_test_verify', make);
      assert.deepEqual(
        options,
        [{ secretKey: 'sk_test_verify', telemetry: { disabled: true } }],
        '2w2 admit: the real port builds its client with telemetry off',
      );
      await port.deleteInvitation('inv_verify');
      assert.deepEqual(
        calls,
        ['delete'],
        '2w2 admit: the real port deletes an invitation, never revokes it',
      );
      calls.length = 0;
      await port.listInvitations('admit-list@example.test');
      assert.deepEqual(
        calls,
        INVITATION_STATUSES.map((s) => `list:${s}`),
        '2w2 admit: the real port lists every status, revoked included',
      );
    }

    // 7. A Clerk failure reaches the operator as K13's fail-closed line, carrying nothing of Clerk's.
    {
      const email = 'admit-clerk-fails@example.test';
      const clerk = new FakeClerk();
      clerk.failOn = 'findAccounts';
      const message = refusalOf(
        await attempt(depsOn(exec, clerk, { env: { ...ENV, email } })),
        '2w2 admit: a Clerk failure',
        [email],
      );
      assert.ok(
        message.startsWith('K13: an unrecognised refusal') && message.includes('403'),
        '2w2 admit: a Clerk failure is K13’s fail-closed line with the status only (RG49)',
      );
    }

    // 8. A database failure prints a SQLSTATE and a constraint, never what the driver carried.
    {
      const email = 'admit-db-fails@example.test';
      const clerk = new FakeClerk();
      const out = await attempt(
        depsOn(exec, clerk, {
          env: { ...ENV, email },
          withLock: () => {
            throw Object.assign(new Error(`params: ${email} ${CANARY_EMAIL}`), {
              cause: { code: '23514', constraint: 'admissions_email_shape_check', detail: email },
            });
          },
        }),
      );
      const message = refusalOf(out, '2w2 admit: a database failure', [email]);
      assert.ok(
        message.includes('23514 admissions_email_shape_check'),
        '2w2 admit: a database failure prints its SQLSTATE and constraint only',
      );
    }

    // 9. The key must match the target: an sk_live_ key against the rehearsal host refuses,
    // before any port exists.
    {
      const email = 'admit-key@example.test';
      const clerk = new FakeClerk();
      let built = 0;
      const out = await attempt(
        depsOn(exec, clerk, {
          env: {
            email,
            clerkKey: 'sk_live_verify',
            targetUrl: `postgres://u:p@${REHEARSAL_DB_HOST}:5432/mat_plan?sslmode=require`,
          },
          port: () => {
            built += 1;
            return clerk;
          },
        }),
      );
      assert.ok(
        out.error?.message.includes(
          'a production Clerk key against a database that is not production',
        ) && built === 0,
        '2w2 admit: an sk_live_ key against the rehearsal host refuses before any Clerk port is built',
      );
    }

    // 10–11. --recover writes only for one account whose VERIFIED PRIMARY address is this one.
    {
      const email = 'admit-recover@example.test';
      const env = { ...ENV, email };
      const secondary = new FakeClerk();
      secondary.accounts.push({
        addresses: [email],
        primaryEmail: 'someone-else@example.test',
        primaryVerified: true,
      });
      const a = await attempt(depsOn(exec, secondary, { env, flags: [ADMIT_FLAG.recover] }));
      assert.ok(
        a.error !== null && (await unusedRows(exec, email)).length === 0,
        '2w2 admit: --recover refuses an account that holds the address only as a secondary one',
      );
      const unverified = new FakeClerk();
      unverified.accounts.push({ addresses: [email], primaryEmail: email, primaryVerified: false });
      const b = await attempt(depsOn(exec, unverified, { env, flags: [ADMIT_FLAG.recover] }));
      assert.ok(
        b.error !== null && (await unusedRows(exec, email)).length === 0,
        '2w2 admit: --recover refuses an account whose primary address is not verified',
      );
    }

    // 12. --show-due-addresses prints only to a terminal.
    {
      const clerk = new FakeClerk();
      await admission(exec, 'admit-due@example.test', -40);
      const printed: string[] = [];
      const out = await attempt(
        depsOn(exec, clerk, {
          apply: false,
          flags: [ADMIT_FLAG.purge, ADMIT_FLAG.showDueAddresses],
          isTTY: false,
          print: (l) => printed.push(l),
        }),
      );
      assert.ok(
        out.error !== null && printed.length === 0,
        '2w2 admit: --show-due-addresses refuses when output is not a terminal, printing nothing',
      );
    }

    // 13. --fresh keeps the expired row until the new invitation is sent.
    {
      const email = 'admit-fresh@example.test';
      await admission(exec, email, -1);
      const clerk = new FakeClerk();
      clerk.invite(email, 'expired', Date.now() - 15 * DAY_MS);
      clerk.failOn = 'createInvitation';
      const out = await attempt(
        depsOn(exec, clerk, {
          env: { ...ENV, email },
          flags: [ADMIT_FLAG.fresh],
        }),
      );
      refusalOf(out, '2w2 admit: --fresh with a failed send', [email]);
      assert.equal(
        (await unusedRows(exec, email)).length,
        1,
        '2w2 admit: --fresh keeps the expired admission when the new invitation is not sent',
      );
    }

    // 14. V1: an sk_test_ key is accepted only for a target recognised as safe: a URL whose
    // `?host=` would send `pg` elsewhere is neither local nor well-formed, and refuses.
    {
      const email = 'admit-test-key@example.test';
      const clerk = new FakeClerk();
      let built = 0;
      const out = await attempt(
        depsOn(exec, clerk, {
          env: {
            email,
            clerkKey: 'sk_test_verify',
            targetUrl: 'postgres://u:p@localhost:5432/mat_plan?host=elsewhere.example.test',
          },
          port: () => {
            built += 1;
            return clerk;
          },
        }),
      );
      assert.ok(
        out.error !== null && built === 0,
        '2w2 admit: an sk_test_ key against a URL that overrides its host refuses before any Clerk port is built',
      );
    }

    // 15. V2: a --fresh that sent and then failed to write is finished by --fresh again: the
    // expired row is replaced against the invitation already sent, and no second one goes out.
    {
      const email = 'admit-fresh-twice@example.test';
      await admission(exec, email, -1);
      const clerk = new FakeClerk();
      clerk.invite(email, 'expired', Date.now() - 20 * DAY_MS);
      let failWrite = true;
      await attempt(
        depsOn(exec, clerk, {
          env: { ...ENV, email },
          flags: [ADMIT_FLAG.fresh],
          withLock: (fn) =>
            fn(exec, async () => {
              if (failWrite) {
                failWrite = false;
                throw Object.assign(new Error('write failed'), { cause: { code: '57014' } });
              }
            }),
        }),
      );
      const again = await attempt(
        depsOn(exec, clerk, { env: { ...ENV, email }, flags: [ADMIT_FLAG.fresh] }),
      );
      const live = (await unusedRows(exec, email)).filter(
        (r) => r.expiresAt.getTime() > Date.now(),
      );
      assert.ok(
        again.error === null &&
          live.length === 1 &&
          clerk.ops().filter((o) => o === 'createInvitation').length === 1,
        '2w2 admit: --fresh again after a failed write replaces the expired admission, sending no second invitation',
      );
    }

    // 16. V3: the purge deletes what was due as of the dry run's instant, not its own.
    {
      const email = 'admit-purge-as-of@example.test';
      await admission(exec, email, -31); // due now; not yet due two days ago
      const clerk = new FakeClerk();
      await runAdmit(
        depsOn(exec, clerk, {
          flags: [ADMIT_FLAG.purge],
          env: { ...ENV, purgeAsOf: await asOfIso(exec, 2) },
        }),
      );
      assert.equal(
        (await unusedRows(exec, email)).length,
        1,
        '2w2 admit: the purge deletes only what was due as of PURGE_AS_OF',
      );
    }

    // 17. A dry run reads the direct string only, as --apply does: the runner falls back to
    // DATABASE_URL when DATABASE_URL_UNPOOLED is unset, so a dry run that read through it could
    // list another database's due set for an --apply that then acts on production's.
    {
      await admission(exec, 'admit-dry-target@example.test', -40);
      const clerk = new FakeClerk();
      let read = false;
      const reads = new Proxy(exec, {
        get(target, prop, receiver) {
          read = true;
          return Reflect.get(target, prop, receiver) as unknown;
        },
      });
      const printed: string[] = [];
      const out = await attempt(
        depsOn(exec, clerk, {
          apply: false,
          flags: [ADMIT_FLAG.purge, ADMIT_FLAG.showDueAddresses],
          env: { clerkKey: ENV.clerkKey },
          reads,
          isTTY: true,
          print: (l) => printed.push(l),
        }),
      );
      assert.ok(
        out.error !== null &&
          out.error.message === TARGET_UNSET &&
          !read &&
          printed.length === 0 &&
          clerk.calls.length === 0,
        '2w2 admit: a dry run with DATABASE_URL_UNPOOLED unset refuses before reading anything',
      );
    }
  });
  console.log(
    '✓ 2w2: the admit correction sends before it writes, never uses a revoked invitation, calls nothing on a dry run, deletes only its address, fails closed without leaking, matches key to target, recovers only a verified primary, finishes an expired row, purges as of its dry run, and reads only the direct string on a dry run',
  );
}
