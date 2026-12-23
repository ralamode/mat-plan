import { E2E_SESSION_BYPASS_USER } from '@mat-plan/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Database } from '../../src/client';
import { accountIssue, parseAccountList } from './accounts';
import { ERASE_RECHECK_ACCOUNTS_ENV } from './erasure-gates';
import { CorrectionRefusal } from './redact';
import { CORRECTIONS, CREATE_HOUSEHOLD_NAME, CREATE_HOUSEHOLD_RETIRED } from './registry';

/**
 * `PRIV-3` RC, D2 — the account checks the account-reading corrections share, and (13+ PR 5b) the
 * proof that the retired `create-household-…` refuses before it reads anything. Every account
 * literal is visibly synthetic.
 */
const A = 'user_rcfixture000a';
const B = 'user_rcfixture000b';
const LOCAL = 'postgres://u:p@localhost:5432/mat_plan';

/** The retired correction's old input variable, set below to show it is not read. */
const RETIRED_ENV = 'CREATE_HOUSEHOLD_CLERK_USER_IDS';
const ENV_KEYS = [
  'DATABASE_URL',
  'DATABASE_URL_UNPOOLED',
  ERASE_RECHECK_ACCOUNTS_ENV,
  RETIRED_ENV,
] as const;
let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  for (const k of ENV_KEYS) delete process.env[k];
});

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

/** The refusal `fn` throws, so its message can be checked for what it must not contain. */
function refusalOf(fn: () => unknown): CorrectionRefusal {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(CorrectionRefusal);
    return e as CorrectionRefusal;
  }
  throw new Error('expected a refusal');
}

describe('parseAccountList', () => {
  it.each([
    ['one space', `${A} ${B}`],
    ['a newline', `${A}\n${B}`],
    ['a tab and surrounding whitespace', `  ${A}\t${B}\n`],
  ])('splits on %s', (_label, raw) => {
    expect(parseAccountList(raw, ERASE_RECHECK_ACCOUNTS_ENV)).toEqual([A, B]);
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
    ['whitespace only', ' \n\t '],
  ])('refuses a list that is %s, naming the variable', (_label, raw) => {
    expect(refusalOf(() => parseAccountList(raw, ERASE_RECHECK_ACCOUNTS_ENV)).message).toContain(
      ERASE_RECHECK_ACCOUNTS_ENV,
    );
    // The refusal names the variable its caller reads (PRIV-3 2b-ii, R2b-6), not another correction's.
    expect(refusalOf(() => parseAccountList(raw, 'OTHER_ENV')).message).toMatch(/^set OTHER_ENV /);
  });

  it('refuses a repeated account by POSITION, never by id', () => {
    const refusal = refusalOf(() => parseAccountList(`${A} ${B} ${A}`, ERASE_RECHECK_ACCOUNTS_ENV));
    expect(refusal.message).toBe('account 3 of 3 repeats account 1; nothing written');
    expect(refusal.message).not.toContain(A);
  });
});

describe('accountIssue', () => {
  it('passes a well-shaped id', () => {
    expect(accountIssue(A)).toBeNull();
  });

  it.each(['user_rc,fixture', 'someone@example.com', `user_${'a'.repeat(65)}`])(
    'calls %j a shape problem',
    (id) => {
      expect(accountIssue(id)).toBe('shape');
    },
  );

  it('refuses the fixture principal when no local target is set', () => {
    expect(accountIssue(E2E_SESSION_BYPASS_USER)).toBe('fixture-remote');
  });

  it('allows the fixture principal on a local target', () => {
    process.env.DATABASE_URL = LOCAL;
    expect(accountIssue(E2E_SESSION_BYPASS_USER)).toBeNull();
  });
});

describe('create-household: retired by 13+ PR 5b', () => {
  /** A database whose every property throws: a run that touched it at all would fail with this. */
  const untouchable = new Proxy(
    {},
    {
      get(_target, key) {
        throw new Error(`the retired correction read the database (${String(key)})`);
      },
    },
  ) as Database;

  it.each([
    ['the dry run', false],
    ['--apply', true],
  ])(
    '🔴 %s refuses with every old input valid, and never touches the database',
    async (_label, apply) => {
      const create = CORRECTIONS.find((c) => c.name === CREATE_HOUSEHOLD_NAME);
      expect(create, 'the name is kept in the registry, refusing (rule 6)').toBeDefined();

      // Everything the correction used to need is set and valid, so only the retirement refuses.
      process.env.DATABASE_URL = LOCAL;
      process.env[RETIRED_ENV] = `${A} ${B}`;

      let thrown: unknown;
      try {
        await create!.run(untouchable, apply);
      } catch (e) {
        thrown = e;
      }
      expect(thrown).toBeInstanceOf(CorrectionRefusal);
      expect((thrown as Error).message).toBe(CREATE_HOUSEHOLD_RETIRED);
    },
  );
});
