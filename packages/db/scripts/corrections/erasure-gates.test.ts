import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { SEED_HOUSEHOLD_PUBLIC_ID, SEED_PROFILE_PUBLIC_ID } from '@mat-plan/shared';
import { DrizzleQueryError } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ErasureCountMismatch,
  ErasureForeignRow,
  ErasurePreflightRefused,
  ErasureTargetNotFound,
  type ErasureReport,
} from '../../src/erasure/erase';
import {
  catalogLossIssue,
  ERASURE_TARGET_ENV,
  erasureRefusal,
  erasureTargetIssue,
  erasureTargetOf,
  CONSENT_RUNBOOK_HEADING,
  HOUSEHOLD_RUNBOOK_AFTER,
  HOUSEHOLD_RUNBOOK_BEFORE,
  HOUSEHOLD_RUNBOOK_CITES,
  HOUSEHOLD_RUNBOOK_HEADING,
  RECHECK_LAST_HOUSEHOLD_PREFIX,
  recheckLastHousehold,
  recheckLines,
  recheckRefusal,
  isPreviewTarget,
  migrationIssue,
  parseExpectedRows,
  PERSONAL_HEADING,
  personalLines,
  PINNED_ENV_FALLBACKS,
  PRODUCTION_DB_HOST_SHA256,
  PRODUCTION_PIN_PREFIX,
  productionHostDigest,
  productionPinLine,
  REHEARSAL_DB_HOST,
  seedTargetIssue,
} from './erasure-gates';
import { CorrectionRefusal } from './redact';
import { lineText } from './summary';

/** R0's gate: production only, in both modes. */
const seededHouseholdErasureIssue = (url: string | undefined, observed: string | null) =>
  erasureTargetIssue(url, observed, { apply: observed !== null, productionOnly: true });

/**
 * The stand-in for production: the rehearsal host is the one host besides the pinned one that the
 * gate accepts (`.invalid` never resolves). `COPY` is any other remote host: a copy of production.
 */
const PROD = `postgres://u:secret@${REHEARSAL_DB_HOST}/mat_plan?sslmode=require`;
const COPY = 'postgres://u:secret@ep-copy-123.us-east-2.aws.neon.tech/mat_plan?sslmode=require';

/** `pg`'s and Node's env fallbacks, which the pinned path refuses: cleared so the ambient shell cannot decide a row. */
const PIN_ENV = [
  'PGOPTIONS',
  'PGPORT',
  'PGPASSWORD',
  'NODE_TLS_REJECT_UNAUTHORIZED',
  'NODE_EXTRA_CA_CERTS',
  'NODE_OPTIONS',
  'NODE_USE_SYSTEM_CA',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
] as const;
it("the refused environment is exactly this list (the gate's, pinned here)", () => {
  expect(PINNED_ENV_FALLBACKS).toEqual(PIN_ENV);
});
beforeEach(() => {
  for (const name of PIN_ENV) vi.stubEnv(name, '');
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the one-shot erasure runs against production only (CAT-3 R0, D1)', () => {
  it('a remote, named, non-preview target passes before and after connecting', () => {
    expect(seededHouseholdErasureIssue(PROD, null)).toBeNull();
    expect(seededHouseholdErasureIssue(PROD, 'mat_plan')).toBeNull();
  });

  it.each([
    ['unset', undefined, /not set/],
    ['empty', '', /not set/],
    ['local', 'postgres://u:p@localhost:5432/mat_plan', /local database/],
    ['the preview', 'postgres://u:p@ep-x.aws.neon.tech/mat_plan_preview', /preview database/],
    ['no database name', 'postgres://u:p@ep-x.invalid', /names no database/],
    [
      'a host override',
      'postgres://u:p@ep-x.aws.neon.tech/mat_plan?host=localhost',
      /host override/,
    ],
    [
      'a decoded host override',
      'postgres://u:p@ep-x.aws.neon.tech/mat_plan?%68ost=elsewhere',
      /host override/,
    ],
    ['an empty host', 'postgres:///mat_plan', /no host|names no database/],
    ['a socket host', 'postgres://u:p@%2Ftmp/mat_plan', /unix socket/],
    ['a socket scheme', 'socket:/tmp?db=mat_plan', /not a postgres/],
    ['LOCALHOST', 'postgres://u:p@LOCALHOST/mat_plan', /local database/],
    ['127.1', 'postgres://u:p@127.1/mat_plan', /local database/],
    ['localhost with a trailing dot', 'postgres://u:p@localhost./mat_plan', /local database/],
    ['an encoded localhost', 'postgres://u:p@%6cocalhost/mat_plan', /local database/],
    ['a mapped IPv4 loopback', 'postgres://u:p@[::ffff:127.0.0.1]/mat_plan', /local database/],
  ])('refuses %s before connecting', (_what, url, why) => {
    expect(seededHouseholdErasureIssue(url, null)).toMatch(why);
  });

  it('refuses when the connection that writes is the preview, or not the database the URL names', () => {
    expect(seededHouseholdErasureIssue(PROD, 'mat_plan_preview')).toMatch(
      /connected database is the preview/,
    );
    expect(seededHouseholdErasureIssue(PROD, 'postgres')).toMatch(/not the one the URL names/);
  });

  it('never echoes any part of the URL, which holds a password', () => {
    for (const url of [
      PROD,
      COPY,
      'postgres://u:secret@localhost/x',
      'postgres://u:secret@h.invalid',
    ]) {
      for (const observed of [null, 'mat_plan_preview', 'other']) {
        expect(seededHouseholdErasureIssue(url, observed) ?? '').not.toMatch(
          /secret|ep-verify|ep-copy|h\.invalid/,
        );
      }
    }
  });
});

const PREVIEW = 'postgres://u:secret@ep-prev-1.us-east-2.aws.neon.tech/mat_plan_preview';

describe("erase-household's gate: R0's checks, and the preview for a dry run only (PRIV-3 2b, R2b-1)", () => {
  it.each([
    // apply, productionOnly, url, observed, result
    [false, true, PREVIEW, null, /preview database: this erasure runs against production only/],
    [true, true, PREVIEW, null, /preview database: this erasure runs against production only/],
    [true, true, PROD, 'mat_plan_preview', /connected database is the preview: this erasure runs/],
    [false, false, PREVIEW, null, null],
    [true, false, PREVIEW, null, /preview database: --apply does not run against the preview/],
    [true, false, PROD, 'mat_plan_preview', /connected database is the preview: --apply does not/],
    [false, false, PROD, null, null],
    [true, false, PROD, 'mat_plan', null],
  ] as const)('apply %s, productionOnly %s', (apply, productionOnly, url, observed, result) => {
    const issue = erasureTargetIssue(url, observed, { apply, productionOnly });
    if (result === null) expect(issue).toBeNull();
    else expect(issue).toMatch(result);
  });

  it.each([
    ['unset', undefined, /not set/],
    ['local', 'postgres://u:p@localhost:5432/mat_plan', /does not run against a local database/],
    ['LOCALHOST', 'postgres://u:p@LOCALHOST/mat_plan', /local database/],
    ['no database name', 'postgres://u:p@ep-x.invalid', /names no database/],
    ['a host override', `${PROD}&host=localhost`, /host override/],
    ['a socket host', 'postgres://u:p@%2Ftmp/mat_plan', /unix socket/],
  ])("the dry run still refuses R0's other targets: %s", (_what, url, why) => {
    expect(erasureTargetIssue(url, null, { apply: false, productionOnly: false })).toMatch(why);
  });

  it("a connection that is not the URL's database refuses either entry", () => {
    for (const productionOnly of [true, false]) {
      expect(erasureTargetIssue(PROD, 'postgres', { apply: true, productionOnly })).toMatch(
        /not the one the URL names/,
      );
    }
  });

  it('knows a preview target, which prints its accounts as counts only', () => {
    expect(isPreviewTarget(PREVIEW)).toBe(true);
    expect(isPreviewTarget(PROD)).toBe(false);
    expect(isPreviewTarget('postgres://u:p@ep-x.invalid')).toBe(false);
  });
});

const HH = '0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

describe("the gate recognises production's host on --apply and the production-only re-check (CX2)", () => {
  const PIN = /not production's pinned host/;
  // apply, productionOnly: the household --apply, R0 (both modes) and the account re-check (dry).
  const PINNED = [
    [true, false],
    [true, true],
    [false, true],
  ] as const;

  it.each(PINNED)(
    'a copy of production on another host refuses: apply %s, productionOnly %s',
    (apply, productionOnly) => {
      expect(erasureTargetIssue(COPY, null, { apply, productionOnly })).toMatch(PIN);
      expect(erasureTargetIssue(COPY, 'mat_plan', { apply, productionOnly })).toMatch(PIN);
    },
  );

  it("erase-household's dry run is unchanged: it reads a copy, and writes nothing", () => {
    expect(erasureTargetIssue(COPY, null, { apply: false, productionOnly: false })).toBeNull();
  });

  it.each([
    [
      'an upper-case host',
      `postgres://u:p@${REHEARSAL_DB_HOST.toUpperCase()}/mat_plan?sslmode=require`,
      null,
    ],
    [
      'an encoded host',
      `postgres://u:p@${REHEARSAL_DB_HOST.replace('e', '%65')}/mat_plan?sslmode=require`,
      null,
    ],
    ['a port', `postgres://u:p@${REHEARSAL_DB_HOST}:5432/mat_plan?sslmode=require`, null],
    ['channel_binding', `${PROD}&channel_binding=require`, null],
    ['a trailing dot', `postgres://u:p@${REHEARSAL_DB_HOST}./mat_plan?sslmode=require`, PIN],
    ['a pooler host', 'postgres://u:p@ep-verify-pooler.invalid/mat_plan?sslmode=require', PIN],
    ['another port', `postgres://u:p@${REHEARSAL_DB_HOST}:6543/mat_plan`, /port other than 5432/],
    ['no password', `postgres://u@${REHEARSAL_DB_HOST}/mat_plan`, /carries no password/],
    ['a repeated sslmode (pg takes the last)', `${PROD}&sslmode=disable`, /repeats sslmode/],
    [
      'a repeated sslmode, verify-full then no-verify',
      `postgres://u:p@${REHEARSAL_DB_HOST}/mat_plan?sslmode=verify-full&sslmode=no-verify`,
      /repeats sslmode/,
    ],
    ['an escaped key', `${PROD}&sslmod%65=disable`, /escapes a connection parameter/],
    [
      'an escaped value',
      `postgres://u:p@${REHEARSAL_DB_HOST}/mat_plan?sslmode=requir%65`,
      /escapes a connection parameter/,
    ],
    ['a leading space', ` ${PROD}`, /whitespace or a malformed/],
    [
      'a space in the password',
      `postgres://u:p q@${REHEARSAL_DB_HOST}/mat_plan?sslmode=require`,
      /whitespace or a malformed/,
    ],
    [
      'a malformed escape',
      `postgres://u:p%zz@${REHEARSAL_DB_HOST}/mat_plan?sslmode=require`,
      /whitespace or a malformed/,
    ],
    ['a trailing %', `${PROD}%`, /whitespace or a malformed/],
    [
      'legal escapes in the password',
      `postgres://u:p%40w%2Fx%25@${REHEARSAL_DB_HOST}/mat_plan?sslmode=require`,
      null,
    ],
    [
      'no sslmode on the rehearsal host',
      `postgres://u:p@${REHEARSAL_DB_HOST}/mat_plan`,
      /sslmode is not/,
    ],
    [
      'sslmode=verify-full',
      `postgres://u:p@${REHEARSAL_DB_HOST}/mat_plan?sslmode=verify-full`,
      null,
    ],
    ['no sslmode on another host', 'postgres://u:p@ep-copy.invalid/mat_plan', /sslmode is not/],
    [
      'sslmode=disable',
      'postgres://u:p@ep-copy.invalid/mat_plan?sslmode=disable',
      /sslmode is not/,
    ],
    // Unescaped, so each reaches the allow-list rather than the escape refusal before it.
    ['options', `${PROD}&options=endpoint=ep-copy-123`, /does not allow/],
    ['an encoded options key', `${PROD}&%6Fptions=endpoint%3Dep-copy-123`, /escapes a connection/],
    ['a user override', `${PROD}&user=other`, /does not allow/],
    ['a password override', `${PROD}&password=x`, /does not allow/],
    ['a database override', `${PROD}&db=other`, /does not allow/],
    [
      'an endpoint in the password',
      `postgres://u:endpoint%3Dep-copy-123%3Bsecret@${REHEARSAL_DB_HOST}/mat_plan`,
      /endpoint in its password/,
    ],
    [
      'a project in the password',
      `postgres://u:PROJECT=ep-copy-123;secret@${REHEARSAL_DB_HOST}/mat_plan`,
      /endpoint in its password/,
    ],
  ])('%s', (_what, url, result) => {
    for (const [apply, productionOnly] of PINNED) {
      const issue = erasureTargetIssue(url, null, { apply, productionOnly });
      if (result === null) expect(issue).toBeNull();
      else expect(issue).toMatch(result);
    }
  });

  it.each(PIN_ENV)('%s in the environment refuses', (name) => {
    vi.stubEnv(name, name === 'PGOPTIONS' ? 'endpoint=ep-copy-123' : '0');
    for (const [apply, productionOnly] of PINNED) {
      expect(erasureTargetIssue(PROD, null, { apply, productionOnly })).toMatch(
        new RegExp(`^${name} is set in the environment`),
      );
    }
    // The dry run reads, so its fallbacks are not the pin's business.
    expect(erasureTargetIssue(PROD, null, { apply: false, productionOnly: false })).toBeNull();
    expect(productionPinLine(PROD)).toBe(
      `${PRODUCTION_PIN_PREFIX}no, so --apply refuses this target: ${name} is set in the environment: unset it and run again`,
    );
  });

  it('the dry run says yes or no, never the host', () => {
    expect(productionPinLine(PROD)).toBe(`${PRODUCTION_PIN_PREFIX}yes`);
    expect(productionPinLine(COPY)).toBe(
      `${PRODUCTION_PIN_PREFIX}no, so --apply refuses this target: the target host is not production's pinned host (a copy of production on another host passes every other check)`,
    );
    expect(productionPinLine(COPY)).not.toMatch(/ep-|secret/);
  });

  it("the digest is SHA-256 of the lower-cased host and nothing else: the runbook's shasum line", () => {
    // `printf %s host | tr 'A-Z' 'a-z' | shasum -a 256`, computed independently here.
    const shasum = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
    expect(productionHostDigest('EP-Copy-123.Example')).toBe(shasum('ep-copy-123.example'));
    expect(productionHostDigest('ep-copy-123.example')).not.toBe(shasum('ep-copy-123.example\n'));
  });

  it('the pin is a SHA-256 in lower-case hex', () => {
    expect(PRODUCTION_DB_HOST_SHA256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('the rehearsal host can reach no server: it is under the reserved .invalid name', () => {
    expect(REHEARSAL_DB_HOST).toMatch(/\.invalid$/);
  });
});

describe('the target: one household id from the environment (R2b-4)', () => {
  const H = ERASURE_TARGET_ENV.household;
  const A = ERASURE_TARGET_ENV.athlete;

  it('takes a hyphenated UUID, lower-cased', () => {
    expect(erasureTargetOf({ [H]: HH.toUpperCase() })).toEqual({ ok: true, publicId: HH });
  });

  it.each([
    ['unset', {}, /is not set/],
    ['empty', { [H]: '' }, /is not set/],
    ['braced', { [H]: `{${HH}}` }, /is not a household id/],
    ['unhyphenated', { [H]: HH.replaceAll('-', '') }, /is not a household id/],
    ['padded', { [H]: ` ${HH} ` }, /is not a household id/],
    ['an athlete target beside it', { [H]: HH, [A]: HH }, /one target per sitting/],
  ])('refuses %s, and never echoes the value', (_what, env, why) => {
    const out = erasureTargetOf(env as Record<string, string>);
    expect(out.ok).toBe(false);
    const refusal = out.ok ? '' : out.refusal;
    expect(refusal).toMatch(why);
    expect(refusal).not.toMatch(/[0-9a-f]{8}/i);
  });
});

describe('the seed refusal reads stored ids (precondition 2, R2b-4)', () => {
  const OTHER = '0198a1b2-0000-7000-8000-000000000999';
  it('refuses a seed household, or a household holding a live seed profile', () => {
    expect(seedTargetIssue({ household: SEED_HOUSEHOLD_PUBLIC_ID, liveProfiles: [] })).toMatch(
      /seed household or a live seed profile/,
    );
    expect(seedTargetIssue({ household: OTHER, liveProfiles: [SEED_PROFILE_PUBLIC_ID] })).toMatch(
      /nothing erased/,
    );
  });
  it('passes any other household (a hidden seed profile is not in the list it is given)', () => {
    expect(seedTargetIssue({ household: OTHER, liveProfiles: [HH] })).toBeNull();
  });
});

describe('the migration check (R2b-2)', () => {
  it('passes when the ledger and the journal agree', () => {
    expect(migrationIssue({ count: 33, last: 5 }, { count: 33, last: 5 })).toBeNull();
  });
  it('names the remedy for each direction', () => {
    expect(migrationIssue({ count: 34, last: 6 }, { count: 33, last: 5 })).toMatch(
      /34 applied migration\(s\).*journal has 33.*database is ahead.*journal ends at 6/,
    );
    expect(migrationIssue({ count: 33, last: 4 }, { count: 33, last: 5 })).toMatch(
      /has a migration the database has not applied: wait for migrate\.yml/,
    );
    expect(migrationIssue({ count: 32, last: 5 }, { count: 33, last: 5 })).toMatch(
      /agree on the last migration but not on the count: stop/,
    );
  });
});

describe('the global catalog survives the erasure (R2b-2)', () => {
  const base = { movements: [1, 2], movementEquipment: [10], movementMuscles: [20, 21] };
  it('an added row is not a loss; a removed one refuses, naming the table only', () => {
    expect(catalogLossIssue(base, { ...base, movements: [1, 2, 3] })).toBeNull();
    expect(catalogLossIssue(base, { ...base, movementMuscles: [20, 22] })).toMatch(
      /removed global catalog rows \(movementMuscles\); rolled back/,
    );
  });
});

const member = (clerkUserId: string, hidden: boolean, liveElsewhere: boolean) => ({
  clerkUserId,
  hidden,
  liveElsewhere,
});

describe('the runbook pointers (R2b-8)', () => {
  const runbooks = readFileSync(new URL('../../../../docs/runbooks.md', import.meta.url), 'utf8');
  /** The text of the `## ` section whose heading starts with `heading`, up to the next `## `. */
  const section = (heading: string) => {
    const start = runbooks.search(new RegExp(`^## ${heading} `, 'm'));
    expect(start, `"${heading}" is a heading in docs/runbooks.md`).toBeGreaterThanOrEqual(0);
    const next = runbooks.slice(start + 3).search(/^## /m);
    return runbooks.slice(start, next < 0 ? undefined : start + 3 + next);
  };
  const escaped = (label: string) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cited = (text: string) =>
    [...text.matchAll(/steps? ((?:\d+[a-z]?(?:, | and )?)+)/g)].flatMap((m) =>
      m[1].split(/, | and /).filter(Boolean),
    );

  it('cites only step labels that exist under their heading', () => {
    const household = section(HOUSEHOLD_RUNBOOK_HEADING);
    expect(household).toMatch(/^### ⛔ Precondition 1 /m);
    for (const label of HOUSEHOLD_RUNBOOK_CITES.household) {
      expect(household, `step ${label}`).toMatch(new RegExp(`^\\*\\*${escaped(label)}\\. `, 'm'));
    }
    const consent = section(CONSENT_RUNBOOK_HEADING);
    for (const label of HOUSEHOLD_RUNBOOK_CITES.consent) {
      expect(consent, `consent step ${label}`).toMatch(
        new RegExp(`^${escaped(label)}\\. \\*\\*`, 'm'),
      );
    }
  });

  it('names every cited label in the text it prints, and no other step', () => {
    // Per section, in order: the consent half runs from its heading to "in place of", and every
    // other step the two lines name is the household section's.
    const halves = HOUSEHOLD_RUNBOOK_AFTER.split(`"${CONSENT_RUNBOOK_HEADING}"`);
    expect(halves, 'the consent section is named once').toHaveLength(2);
    const [afterHousehold, fromConsent] = halves;
    const [consentHalf, rest] = fromConsent.split(' in place of ');
    const unique = (labels: string[]) => [...new Set(labels)];
    expect(
      unique([...cited(HOUSEHOLD_RUNBOOK_BEFORE), ...cited(afterHousehold), ...cited(rest ?? '')]),
    ).toEqual([...HOUSEHOLD_RUNBOOK_CITES.household]);
    expect(unique(cited(consentHalf))).toEqual([...HOUSEHOLD_RUNBOOK_CITES.consent]);
    expect(HOUSEHOLD_RUNBOOK_BEFORE).toContain(HOUSEHOLD_RUNBOOK_HEADING);
    expect(HOUSEHOLD_RUNBOOK_AFTER).toContain(CONSENT_RUNBOOK_HEADING);
    expect(HOUSEHOLD_RUNBOOK_AFTER).toMatch(/here: hidden is never deleted/);
  });

  it("points the re-check's last-household refusal at step 6 of the household section", () => {
    const text = recheckLastHousehold(0, 3).message;
    expect(text).toContain(`"${HOUSEHOLD_RUNBOOK_HEADING}"`);
    expect(cited(text)).toEqual(['6']);
    const household = section(HOUSEHOLD_RUNBOOK_HEADING);
    expect(household).toMatch(/^\*\*6\. /m);
    // The words step 6 quotes are the refusal's own, with the count read written as N.
    const flat = (s: string) => s.replace(/\s+/g, ' ');
    expect(text.startsWith(RECHECK_LAST_HOUSEHOLD_PREFIX)).toBe(true);
    const quoted = text.slice(0, text.indexOf(' row;') + ' row'.length).replace(' 3 ', ' N ');
    expect(flat(household)).toContain(`\`${quoted}\``);
  });
});

describe('the account re-check (R2b-6)', () => {
  it('answers by position, never by id', () => {
    const lines = recheckLines(['user_a', 'user_b'], new Set(['user_b']));
    expect(lines.map(lineText)).toEqual([
      'account 1 of 2: a live membership: no',
      'account 2 of 2: a live membership: yes',
    ]);
  });

  it('says a refusal gave no answer, in place of "nothing erased"', () => {
    const refusal = recheckRefusal('the target is the preview database: x; nothing erased');
    expect(refusal).toBeInstanceOf(CorrectionRefusal);
    expect(refusal.message).toBe(
      'the target is the preview database: x; no answer, so delete no account on this run',
    );
  });
});

describe('the PERSONAL block (R2b-5)', () => {
  const members: ErasureReport['members'] = [
    member('user_a', false, false),
    member('user_b', true, true),
    member('user_c', true, false),
    member('user_c', false, false),
  ];

  it('prints each account once, with both marks; an id hidden and live here is live', () => {
    expect(personalLines(members, { preview: false }).map(lineText)).toEqual([
      PERSONAL_HEADING,
      '  user_a  here: live  elsewhere: no',
      '  user_b  here: hidden  elsewhere: yes',
      '  user_c  here: live  elsewhere: no',
    ]);
  });

  it('against the preview, counts only: no user_ id', () => {
    const lines = personalLines(members, { preview: true }).map(lineText);
    expect(lines.join('\n')).not.toMatch(/user_/);
    expect(lines).toEqual([
      'sign-in accounts: 3 (here: live 2, hidden 1; elsewhere: yes 1); ids are printed against production only',
    ]);
  });

  it('a household with no account says so, with no heading', () => {
    expect(personalLines([], { preview: false }).map(lineText)).toEqual([
      'sign-in accounts: 0 (here: live 0, hidden 0; elsewhere: yes 0)',
    ]);
  });
});

describe("erasureRefusal: the core's errors by their fixed fields, anything else redacted (R2b-3)", () => {
  const entry = { name: 'erase-household', subject: 'the household' };
  it.each([
    [new ErasurePreflightRefused('d', 2), /pre-flight \(d\) found 2 row/],
    [new ErasureCountMismatch('entries', 3, 4), /entries expected 3 row\(s\), got 4/],
    [new ErasureForeignRow('profiles'), /profiles row was not the household's/],
    [new ErasureTargetNotFound(), /the household is not here/],
  ])('maps %s to a refusal', (err, why) => {
    const out = erasureRefusal(err, entry);
    expect(out).toBeInstanceOf(CorrectionRefusal);
    expect(out.message).toMatch(why);
  });

  it('a database error with a UUID and a Clerk id in its params prints neither', () => {
    const cause = Object.assign(new Error(`Key (public_id)=(${HH})`), {
      code: '23503',
      constraint: 'fk_profiles_household',
    });
    const err = new DrizzleQueryError(
      'delete from households where public_id = $1',
      [HH, 'user_x'],
      cause,
    );
    const out = erasureRefusal(err, entry);
    expect(out.message).toMatch(/^erase-household failed/);
    expect(`${out.message}\n${out.stack}`).not.toMatch(/[0-9a-f]{8}-|user_/);
    expect(out.cause).toBeUndefined();
  });
});

describe('EXPECT_ERASED_ROWS', () => {
  it('takes a whole number of rows, 0 included', () => {
    expect(parseExpectedRows('0')).toBe(0);
    expect(parseExpectedRows(' 412 ')).toBe(412);
  });
  it.each([undefined, '', '-1', '1.5', '12abc', 'abc', '1e3', '9999999999'])(
    'refuses %s',
    (raw) => {
      expect(parseExpectedRows(raw)).toBeNull();
    },
  );
});
