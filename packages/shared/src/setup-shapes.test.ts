import { describe, expect, expectTypeOf, it } from 'vitest';

import { CURRENT_AUDIENCE_STATEMENT_VERSION } from './audience-statement';
import { TRANSPORT_REFUSALS, type TransportRefusal } from './program/actions';
import { STARTER_SLUG, STARTER_SLUGS } from './program/program-shapes';
import {
  declineInviteSchema,
  householdNameSchema,
  joinHouseholdSchema,
  renameHouseholdResultSchema,
  renameHouseholdSchema,
  setupHouseholdSchema,
  setupResultSchema,
  starterSlugSchema,
  type SetupResult,
} from './program/writes';
import {
  HOUSEHOLD_NAME_MAX,
  isSetupRefusal,
  publicSetupRefusal,
  RENAME_HOUSEHOLD_REFUSAL,
  RENAME_HOUSEHOLD_REFUSALS,
  type RenameHouseholdRefusal,
  SETUP_PUBLIC_REFUSAL,
  SETUP_PUBLIC_REFUSALS,
  SETUP_REFUSALS,
  type SetupPublicRefusal,
  type SetupRefusal,
} from './setup-shapes';
import { HOUSEHOLD_DEFAULT_NAME } from './values';

/**
 * Household setup's shapes (Beta 1 spec K12, K13; chunk 0 plan, PR 3). Which request gets which
 * success, and the same-id check first, are the writer's (`program/owed.test.ts`); this file holds
 * what a schema can.
 */

const CLIENT_ID = '019826b4-0000-7000-8000-000000000001';

describe('the household name (K13)', () => {
  it('pins the limit', () => {
    expect(HOUSEHOLD_NAME_MAX).toBe(60);
  });

  it('counts code points, as Postgres’s char_length does, not UTF-16 units', () => {
    const astral = '💪';
    expect(astral.length).toBe(2);
    expect(householdNameSchema.safeParse(astral.repeat(HOUSEHOLD_NAME_MAX)).success).toBe(true);
    expect(householdNameSchema.safeParse(astral.repeat(HOUSEHOLD_NAME_MAX + 1)).success).toBe(
      false,
    );
  });

  it('takes 60 characters and refuses 61, a blank and an empty name', () => {
    expect(householdNameSchema.safeParse('a'.repeat(HOUSEHOLD_NAME_MAX)).success).toBe(true);
    expect(householdNameSchema.safeParse('a'.repeat(HOUSEHOLD_NAME_MAX + 1)).success).toBe(false);
    expect(householdNameSchema.safeParse('   ').success).toBe(false);
    expect(householdNameSchema.safeParse('').success).toBe(false);
  });

  it('takes the default name the setup screen prefills, as it is', () => {
    expect(HOUSEHOLD_DEFAULT_NAME).toBe('Home');
    expect(householdNameSchema.parse(HOUSEHOLD_DEFAULT_NAME)).toBe(HOUSEHOLD_DEFAULT_NAME);
  });

  it('is trimmed, as every short text in the contract is', () => {
    expect(householdNameSchema.parse(`  ${HOUSEHOLD_DEFAULT_NAME}  `)).toBe(HOUSEHOLD_DEFAULT_NAME);
  });

  it('holds the control-character rule on the name as stored: a tab or line break at an end is trimmed, one inside is refused', () => {
    expect(householdNameSchema.parse(`\t${HOUSEHOLD_DEFAULT_NAME}\n`)).toBe(HOUSEHOLD_DEFAULT_NAME);
    expect(householdNameSchema.parse(`\r\n${HOUSEHOLD_DEFAULT_NAME}\r\n`)).toBe(
      HOUSEHOLD_DEFAULT_NAME,
    );
    expect(householdNameSchema.safeParse('Our\thome').success).toBe(false);
    expect(householdNameSchema.safeParse('Our\nhome').success).toBe(false);
  });
});

describe('joinHouseholdSchema and declineInviteSchema (JOIN-1)', () => {
  const invite = { inviteId: '019b0000-0000-7000-8000-00000000000a' };
  const join = {
    ...invite,
    clientId: '019b0000-0000-7000-8000-00000000000b',
    audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
  };

  it('take the invite, the attempt and the ticked statement, and each is required', () => {
    expect(joinHouseholdSchema.parse(join)).toEqual(join);
    expect(declineInviteSchema.parse(invite)).toEqual(invite);
    for (const key of ['inviteId', 'clientId', 'audienceStatement'] as const) {
      const { [key]: _dropped, ...rest } = join;
      expect(joinHouseholdSchema.safeParse(rest).success, key).toBe(false);
    }
    expect(joinHouseholdSchema.safeParse({ ...join, audienceStatement: 'v0' }).success).toBe(false);
    expect(declineInviteSchema.safeParse({}).success).toBe(false);
  });

  it('refuse an extra key, a group or an address above all: neither ever comes from the request', () => {
    for (const extra of [
      { householdId: 1 },
      { email: 'someone@example.test' },
      { role: 'owner' },
    ]) {
      expect(joinHouseholdSchema.safeParse({ ...join, ...extra }).success).toBe(false);
      expect(declineInviteSchema.safeParse({ ...invite, ...extra }).success).toBe(false);
    }
  });

  it('answer in setup’s result: a join is `joined`, with a group it did not make', () => {
    const joined = { ok: true, existed: false, joined: true };
    expect(setupResultSchema.parse(joined)).toEqual(joined);
    const refused = { ok: false, reason: SETUP_PUBLIC_REFUSAL.in_another_group };
    expect(setupResultSchema.parse(refused)).toEqual(refused);
  });
});

describe('setupHouseholdSchema (K13)', () => {
  /** The valid body; each refusal below changes ONE key of it, so it can fail for no other reason. */
  const valid = {
    clientId: CLIENT_ID,
    name: HOUSEHOLD_DEFAULT_NAME,
    audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
  };
  const without = (key: keyof typeof valid) =>
    Object.fromEntries(Object.entries(valid).filter(([k]) => k !== key));

  it('takes exactly a clientId, a name and the 13+ statement’s version: no email, no household id', () => {
    expect(Object.keys(setupHouseholdSchema.shape).sort()).toEqual([
      'audienceStatement',
      'clientId',
      'name',
    ]);
    const parsed = setupHouseholdSchema.parse({
      ...valid,
      email: 'someone@example.com',
      householdPublicId: CLIENT_ID,
    });
    // A key the schema does not name is dropped, so it can never reach the writer.
    expect(parsed).toEqual(valid);
  });

  it('refuses a missing clientId and a missing name', () => {
    expect(setupHouseholdSchema.safeParse(valid).success).toBe(true);
    expect(setupHouseholdSchema.safeParse(without('clientId')).success).toBe(false);
    expect(setupHouseholdSchema.safeParse(without('name')).success).toBe(false);
  });

  it('refuses a setup with no tick, and a version nobody was shown', () => {
    expect(setupHouseholdSchema.safeParse(without('audienceStatement')).success).toBe(false);
    for (const audienceStatement of [null, '', true, 'v0', 'V1', ' v1']) {
      expect(
        setupHouseholdSchema.safeParse({ ...valid, audienceStatement }).success,
        JSON.stringify(audienceStatement),
      ).toBe(false);
    }
  });
});

describe('setup’s refusals (K12, O1)', () => {
  it('pins both lists', () => {
    expect(SETUP_REFUSALS).toEqual(['no_admission', 'admission_used', 'admission_expired']);
    expect(SETUP_PUBLIC_REFUSALS).toEqual([
      'not_linked',
      'invalid',
      'not_found',
      'statement_outdated',
      'in_another_group',
      'retry',
    ]);
  });

  it('`already_member` is no word at all (§ Delta 2): a member calling again gets a success', () => {
    expect(SETUP_REFUSALS).not.toContain('already_member');
    expect(SETUP_PUBLIC_REFUSALS).not.toContain('already_member');
  });

  it('maps every writer word to `not_linked`, and no public word is a writer word', () => {
    for (const reason of SETUP_REFUSALS) {
      expect(publicSetupRefusal(reason)).toBe(SETUP_PUBLIC_REFUSAL.not_linked);
    }
    for (const reason of SETUP_REFUSALS) {
      expect(SETUP_PUBLIC_REFUSALS as readonly string[]).not.toContain(reason);
    }
    // The return type cannot hold an admission word.
    expectTypeOf(publicSetupRefusal).returns.toEqualTypeOf<SetupPublicRefusal>();
    expectTypeOf<Extract<SetupPublicRefusal, SetupRefusal>>().toBeNever();
  });

  it('tells a writer word from a public one', () => {
    for (const reason of SETUP_REFUSALS) expect(isSetupRefusal(reason), reason).toBe(true);
    for (const reason of SETUP_PUBLIC_REFUSALS) expect(isSetupRefusal(reason), reason).toBe(false);
  });

  it('a result cannot carry a writer word', () => {
    for (const reason of SETUP_REFUSALS) {
      expect(setupResultSchema.safeParse({ ok: false, reason }).success, reason).toBe(false);
    }
  });

  it('a transport’s refusal parses as a setup result (F2)', () => {
    for (const reason of Object.values(TRANSPORT_REFUSALS)) {
      const refusal: TransportRefusal = { ok: false, reason };
      // A transport refusal is assignable to a `SetupResult`, and parses as one.
      const asResult: SetupResult = refusal;
      expect(setupResultSchema.safeParse(asResult).success, reason).toBe(true);
    }
  });
});

describe('setupResultSchema: K13’s outcomes', () => {
  it('a success carries `existed`, and both of its values parse', () => {
    expect(setupResultSchema.safeParse({ ok: true, existed: false }).success).toBe(true);
    expect(setupResultSchema.safeParse({ ok: true, existed: true }).success).toBe(true);
    expect(setupResultSchema.safeParse({ ok: true }).success).toBe(false);
  });

  it('reserves `joined` (§ Delta 4): optional, a boolean, kept when present', () => {
    const joined = { ok: true, existed: false, joined: true };
    expect(setupResultSchema.parse(joined)).toEqual(joined);
    expect(setupResultSchema.safeParse({ ok: true, existed: false, joined: 'yes' }).success).toBe(
      false,
    );
    // A G1 success without it is the normal answer, and gains no key on the way through (strict:
    // `toEqual` would not see a `joined: undefined` key).
    expect(setupResultSchema.parse({ ok: true, existed: true })).toStrictEqual({
      ok: true,
      existed: true,
    });
  });

  it('a failure carries a public word and nothing else', () => {
    const refusal = { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_linked } as const;
    // A success's keys sent with a refusal are dropped, never passed through.
    expect(setupResultSchema.parse({ ...refusal, joined: true, existed: true })).toStrictEqual(
      refusal,
    );
    expect(setupResultSchema.safeParse({ ok: false }).success).toBe(false);
  });
});

describe('STARTER_SLUGS (K11; migration (e)’s CHECK reads it)', () => {
  it('pins the list: one starter at G1, the Daily Five', () => {
    expect(STARTER_SLUGS).toEqual(['daily_five']);
    expect(STARTER_SLUG.daily_five).toBe('daily_five');
    expect(starterSlugSchema.safeParse(STARTER_SLUG.daily_five).success).toBe(true);
    expect(starterSlugSchema.safeParse('daily-five').success).toBe(false);
  });
});

/**
 * Renaming a group (`GROUP-1` PR 1; plan `docs/plans/beta1-group-rename.md` § Contract). What the
 * writer answers in which state is `db:verify`'s (`packages/db/scripts/verify/household.ts`); this
 * holds what a schema can.
 */
describe('renameHouseholdSchema (GROUP-1)', () => {
  const accepts = (input: unknown) => renameHouseholdSchema.safeParse(input).success;
  const ASTRAL_60 = '💪'.repeat(HOUSEHOLD_NAME_MAX);

  it('holds both names to the one rule: 60 code points pass and 61 fail', () => {
    for (const key of ['name', 'seenName'] as const) {
      const other = key === 'name' ? 'seenName' : 'name';
      expect(accepts({ [key]: ASTRAL_60, [other]: 'Home' }), key).toBe(true);
      expect(accepts({ [key]: `${ASTRAL_60}💪`, [other]: 'Home' }), key).toBe(false);
      for (const bad of ['', '   ', 'Mat\nRats', 'Mat\u0000Rats']) {
        expect(accepts({ [key]: bad, [other]: 'Home' }), `${key} ${JSON.stringify(bad)}`).toBe(
          false,
        );
      }
    }
  });

  it('refuses a rename with no seen name: a form always sends the name it showed', () => {
    expect(accepts({ name: 'Mat Rats' })).toBe(false);
    expect(accepts({ seenName: 'Home' })).toBe(false);
  });

  it('carries no group id: an extra key is dropped, never passed on', () => {
    expect(
      renameHouseholdSchema.parse({
        name: ' Mat Rats ',
        seenName: 'Home',
        householdId: 7,
        householdPublicId: CLIENT_ID,
      }),
    ).toStrictEqual({ name: 'Mat Rats', seenName: 'Home' });
  });
});

describe('renameHouseholdResultSchema (GROUP-1)', () => {
  const parses = (value: unknown) => renameHouseholdResultSchema.safeParse(value).success;

  it('pins the refusal words (a contract test: the literals are the assertion)', () => {
    expect(RENAME_HOUSEHOLD_REFUSALS).toStrictEqual([
      'invalid',
      'not_found',
      'not_owner',
      'stale',
      'retry',
    ]);
  });

  it('parses every arm: a success, `stale` with the current name, each other word bare', () => {
    expect(renameHouseholdResultSchema.parse({ ok: true })).toStrictEqual({ ok: true });
    expect(
      renameHouseholdResultSchema.parse({
        ok: false,
        reason: RENAME_HOUSEHOLD_REFUSAL.stale,
        current: 'Mat Rats',
      }),
    ).toStrictEqual({ ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.stale, current: 'Mat Rats' });
    for (const reason of RENAME_HOUSEHOLD_REFUSALS.filter(
      (r) => r !== RENAME_HOUSEHOLD_REFUSAL.stale,
    )) {
      expect(renameHouseholdResultSchema.parse({ ok: false, reason })).toStrictEqual({
        ok: false,
        reason,
      });
    }
  });

  it('`stale` needs the current name, and only `stale` carries one', () => {
    expect(parses({ ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.stale })).toBe(false);
    expect(
      renameHouseholdResultSchema.parse({
        ok: false,
        reason: RENAME_HOUSEHOLD_REFUSAL.not_owner,
        current: 'Mat Rats',
      }),
    ).toStrictEqual({ ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.not_owner });
  });

  it('refuses a word it does not know', () => {
    expect(parses({ ok: false, reason: 'forbidden' })).toBe(false);
    expect(parses({ ok: false, reason: 'name_taken' })).toBe(false);
  });

  it('a transport’s refusal parses as a rename result', () => {
    for (const reason of Object.values(TRANSPORT_REFUSALS)) {
      expect(parses({ ok: false, reason }), reason).toBe(true);
    }
  });

  it('types its words from the one list', () => {
    expectTypeOf<RenameHouseholdRefusal>().toEqualTypeOf<
      (typeof RENAME_HOUSEHOLD_REFUSALS)[number]
    >();
  });
});
