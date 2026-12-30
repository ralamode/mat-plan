import { E2E_SESSION_BYPASS_USER, newId } from '@mat-plan/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Database } from '../../src/client';
import { ADMIT_EMAIL_ENV } from './admit';
import { ERASURE_TARGET_ENV, PINNED_ENV_FALLBACKS, REHEARSAL_DB_HOST } from './erasure-gates';
import {
  REMOVE_MEMBER_ENV,
  REMOVE_MEMBER_FLAG,
  type RemoveMemberDeps,
  runRemoveMember,
} from './remove-member';

/**
 * What `remove-member` refuses before it connects, and what a database failure prints. The removal
 * itself is proved on a database: `../verify/remove-member.ts`, `../concurrency/remove-member.ts`.
 */

const REMOTE = `postgres://u:hunter2@${REHEARSAL_DB_HOST}/mat_plan?sslmode=require`;
const HOUSEHOLD = newId();
const MEMBERSHIP = newId();
const LEAVER = 'user_unitleaver1';
const ASKER = 'user_unitasker1';

const GOOD = {
  [REMOVE_MEMBER_ENV.household]: HOUSEHOLD,
  [REMOVE_MEMBER_ENV.account]: LEAVER,
  [REMOVE_MEMBER_ENV.askedBy]: ASKER,
  [REMOVE_MEMBER_ENV.expect]: `${MEMBERSHIP}@2024-05-06T07:08:09.123456Z`,
};

/** A database nobody may reach, or one whose transaction fails with `err`. */
function database(err?: unknown) {
  const transaction = vi.fn(() => Promise.reject(err ?? new Error('reached the database')));
  return { db: { transaction } as unknown as Database, transaction };
}

async function failure(over: Partial<RemoveMemberDeps>, err?: unknown) {
  const { db, transaction } = database(err);
  const deps: RemoveMemberDeps = {
    apply: true,
    flags: new Set(),
    env: GOOD,
    targetUrl: REMOTE,
    migrations: {
      applied: async () => ({ count: 0, last: 0 }),
      checkout: () => ({ count: 0, last: 0 }),
    },
    print: () => {},
    ...over,
  };
  const message = await runRemoveMember(db, deps).then(
    () => 'it ran',
    (e: unknown) => (e instanceof Error ? e.message : String(e)),
  );
  return { message, connected: transaction.mock.calls.length > 0 };
}

beforeEach(() => {
  for (const name of PINNED_ENV_FALLBACKS) vi.stubEnv(name, undefined);
  vi.stubEnv('DATABASE_URL', undefined);
  vi.stubEnv('DATABASE_URL_UNPOOLED', REMOTE);
});
afterEach(() => vi.unstubAllEnvs());

describe('remove-member, before it connects', () => {
  it('reaches the database when every input is good, so the refusals below are the inputs’', async () => {
    expect((await failure({})).connected).toBe(true);
  });

  it.each([
    ['no group', { [REMOVE_MEMBER_ENV.household]: undefined }, /HOUSEHOLD is not set/],
    ['a malformed group', { [REMOVE_MEMBER_ENV.household]: 'secret-value' }, /is not an id/],
    ['no account', { [REMOVE_MEMBER_ENV.account]: undefined }, /ACCOUNT is not set/],
    [
      'an address for an account',
      { [REMOVE_MEMBER_ENV.account]: 'secret-value@example.test' },
      /not a Clerk user id/,
    ],
    ['no asker', { [REMOVE_MEMBER_ENV.askedBy]: undefined }, /ASKED_BY is not set/],
    ['a malformed asker', { [REMOVE_MEMBER_ENV.askedBy]: 'secret-value' }, /not a Clerk user id/],
    [
      'the test account on a remote database',
      { [REMOVE_MEMBER_ENV.account]: E2E_SESSION_BYPASS_USER },
      /committed test account/,
    ],
    ['no EXPECT', { [REMOVE_MEMBER_ENV.expect]: undefined }, /--apply needs/],
    [
      'an EXPECT without the time',
      { [REMOVE_MEMBER_ENV.expect]: MEMBERSHIP },
      /not what a dry run prints/,
    ],
    [
      'an EXPECT to the millisecond',
      { [REMOVE_MEMBER_ENV.expect]: `${MEMBERSHIP}@2024-05-06T07:08:09.123Z` },
      /not what a dry run prints/,
    ],
    [
      'an erasure’s target',
      { [ERASURE_TARGET_ENV.athlete]: 'secret-value' },
      /another correction's target/,
    ],
    [
      'an admit’s target',
      { [ADMIT_EMAIL_ENV]: 'secret-value@example.test' },
      /another correction's target/,
    ],
  ])('refuses %s, repeating no value', async (_what, env, reason) => {
    const got = await failure({ env: { ...GOOD, ...env } });
    expect(got.message).toMatch(reason);
    expect(got.message).toMatch(/nothing changed$/);
    expect(got.connected).toBe(false);
    for (const value of ['secret-value', HOUSEHOLD, MEMBERSHIP, LEAVER, ASKER]) {
      expect(got.message).not.toContain(value);
    }
  });

  it('refuses an unset or a pooled-only target, never repeating the URL', async () => {
    const got = await failure({ targetUrl: undefined });
    expect(got.message).toMatch(/DATABASE_URL_UNPOOLED is not set.*nothing changed$/);
    const copy = await failure({
      targetUrl: 'postgres://u:hunter2@ep-copy.invalid/mat_plan?sslmode=require',
    });
    expect(copy.message).toMatch(/pinned host/);
    expect(copy.message).not.toMatch(/hunter2|ep-copy|erased/);
    expect(copy.connected).toBe(false);
  });

  it('takes one mode, and refuses an input that mode does not read', async () => {
    const both = new Set(Object.values(REMOVE_MEMBER_FLAG));
    expect((await failure({ flags: both })).message).toMatch(/name one/);
    for (const flag of both) {
      const flags = new Set([flag]);
      expect((await failure({ flags })).message).toMatch(`and ${flag} does not read it`);
      const env = {
        [REMOVE_MEMBER_ENV.household]: HOUSEHOLD,
        [REMOVE_MEMBER_ENV.expect]: MEMBERSHIP,
      };
      expect((await failure({ flags, env })).connected).toBe(true);
      const dated = { ...env, [REMOVE_MEMBER_ENV.expect]: GOOD[REMOVE_MEMBER_ENV.expect] };
      expect((await failure({ flags, env: dated })).message).toMatch(/is not an id/);
    }
  });
});

describe('remove-member, when the database fails', () => {
  it('prints a code and a constraint, never what was bound', async () => {
    const err = Object.assign(new Error(`Failed query … params: ${LEAVER}`), {
      code: '55P03',
      detail: `Key (clerk_user_id)=(${LEAVER})`,
    });
    const { message } = await failure({}, err);
    expect(message).toContain('55P03');
    expect(message).toContain('unless it failed at COMMIT');
    expect(message).not.toContain(LEAVER);
  });
});
