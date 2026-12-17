import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import {
  HOUSEHOLD_ROLE,
  PROFILE_KIND,
  SEED_HOUSEHOLD_PUBLIC_ID,
  SEED_PROFILE_PUBLIC_ID,
} from '@mat-plan/shared';
import { DrizzleQueryError } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ErasureAthleteNotInHousehold,
  ErasureCountMismatch,
  ErasureForeignRow,
  ErasureItemNotInHousehold,
  ErasurePreflightRefused,
  ErasureProgramNotInHousehold,
  ErasureTargetNotFound,
  ErasureWorkoutNotInHousehold,
  type ErasureReport,
  type ItemErasureReport,
  type WorkoutErasureReport,
} from '../../src/erasure/erase';
import { ITEM_PREFLIGHT_CHECKS, WORKOUT_PREFLIGHT_CHECKS } from '../../src/erasure/preflight';
import {
  ATHLETE_ID_TAIL_LENGTH,
  ATHLETE_RUNBOOK_AFTER,
  ATHLETE_RUNBOOK_BEFORE,
  ATHLETE_RUNBOOK_CITES,
  ATHLETE_RUNBOOK_HEADING,
  athleteApplyHint,
  athleteBlocksIssue,
  athleteLines,
  athleteTailIssue,
  BLOCKS_HEADING,
  blocksDigest,
  catalogLossIssue,
  COMPARE_HEADING,
  ELSEWHERE_PREFIX,
  elsewhereLine,
  ERASE_REQUESTER_ENV,
  erasureAthleteTargetOf,
  ERASURE_TARGET_ENV,
  ERASURE_WORDING,
  EXPECT_ATHLETE_BLOCKS,
  EXPECT_ATHLETE_ID_TAIL,
  EXPECT_ERASED_ROWS,
  GRAIN_NOT_FOUND,
  grainIssue,
  missingRestatementIssue,
  NOT_FOUND,
  preflightNotes,
  printableName,
  productionPinned,
  REQUESTER_PREFIX,
  requesterIssue,
  SEED_RUNBOOK_HEADING,
  erasureRefusal,
  erasureTargetIssue,
  erasureTargetOf,
  HOUSEHOLD_RUNBOOK_AFTER,
  HOUSEHOLD_RUNBOOK_BEFORE,
  HOUSEHOLD_RUNBOOK_CITES,
  OUTSIDE_STORES_RUNBOOK_HEADING,
  HOUSEHOLD_RUNBOOK_HEADING,
  RECHECK_LAST_HOUSEHOLD_PREFIX,
  recheckLastHousehold,
  recheckLines,
  recheckRefusal,
  idsPrintable,
  isPreviewTarget,
  KEPT_COPIES_LINE,
  migrationIssue,
  missingRemovalDigestIssue,
  erasureProgramsTargetOf,
  EXPECT_REMOVE_PROGRAMS,
  programsNotFound,
  removalApplyHint,
  removalDigest,
  removalDigestIssue,
  removalLines,
  REMOVABLE_MARK,
  REMOVAL_DIGEST_PREFIX,
  REMOVAL_HEADING,
  REMOVAL_RUNBOOK_AFTER,
  REMOVAL_RUNBOOK_BEFORE,
  REMOVAL_RUNBOOK_CITES,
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
  anyCheckRefuses,
  BLOCKED_SUMMARY,
  erasureOneTargetOf,
  EXPECT_REMOVE_ITEM,
  EXPECT_REMOVE_WORKOUT,
  HALVES_PREFIX,
  halvesLine,
  ITEM_REMOVAL_HEADING,
  itemRemovalDigest,
  itemRemovalLines,
  ONE_REMOVAL_RUNBOOK,
  oneRemovalApplyHint,
  oneRemovalDigestIssue,
  REMOVE_ONE_RUNBOOK_CASES,
  REMOVE_ONE_RUNBOOK_HEADING,
  WORKOUT_KEPT_COPIES_LINE,
  WORKOUT_REMOVAL_HEADING,
  workoutRemovalDigest,
  workoutRemovalLines,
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

describe("the athlete's targets: two ids from the environment (R3-4)", () => {
  const H = ERASURE_TARGET_ENV.household;
  const A = ERASURE_TARGET_ENV.athlete;
  const AA = '0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c';

  it('takes both, lower-cased', () => {
    expect(erasureAthleteTargetOf({ [H]: HH.toUpperCase(), [A]: AA.toUpperCase() })).toEqual({
      ok: true,
      householdPublicId: HH,
      athletePublicId: AA,
    });
  });

  it.each([
    ['the household unset', { [A]: AA }, new RegExp(`^${H} is not set`)],
    ['the athlete unset', { [H]: HH }, new RegExp(`^${A} is not set`)],
    ['the athlete empty', { [H]: HH, [A]: '' }, new RegExp(`^${A} is not set`)],
    [
      'a malformed household',
      { [H]: `{${HH}}`, [A]: AA },
      new RegExp(`^${H} is not a household id`),
    ],
    ['a malformed athlete', { [H]: HH, [A]: ` ${AA}` }, new RegExp(`^${A} is not a profile id`)],
  ])('refuses %s, naming the variable and never the value', (_what, env, why) => {
    const out = erasureAthleteTargetOf(env as Record<string, string>);
    expect(out.ok).toBe(false);
    const refusal = out.ok ? '' : out.refusal;
    expect(refusal).toMatch(why);
    expect(refusal).not.toMatch(/[0-9a-f]{8}/i);
  });
});

describe('the requester gate (R3-5)', () => {
  it('takes owner, or adult on an adult profile', () => {
    expect(requesterIssue('owner')).toBeNull();
    expect(requesterIssue('owner', PROFILE_KIND.kid)).toBeNull();
    expect(requesterIssue('adult')).toBeNull();
    expect(requesterIssue('adult', PROFILE_KIND.adult)).toBeNull();
  });

  it.each([undefined, '', 'member', 'Owner', 'parent'])('refuses %s as the value', (value) => {
    expect(requesterIssue(value)).toMatch(
      new RegExp(`^${ERASE_REQUESTER_ENV} must be owner or adult`),
    );
  });

  it('refuses adult on a profile that is not an adult, and never says to re-run as owner', () => {
    const out = requesterIssue('adult', PROFILE_KIND.kid) ?? '';
    expect(out).toMatch(/not an adult's: stop and take it to the maintainer/);
    expect(out).toMatch(/never re-run it as owner/);
  });
});

describe('the seed refusal reads stored ids (precondition 2, R2b-4, R3-6)', () => {
  const OTHER = '0198a1b2-0000-7000-8000-000000000999';
  it('refuses any seed id in the list it is given', () => {
    expect(seedTargetIssue([SEED_HOUSEHOLD_PUBLIC_ID])).toMatch(/seed household or seed profile/);
    expect(seedTargetIssue([OTHER, SEED_PROFILE_PUBLIC_ID])).toMatch(/nothing erased/);
    expect(seedTargetIssue([SEED_PROFILE_PUBLIC_ID])).toContain(`'${SEED_RUNBOOK_HEADING}'`);
  });
  it('passes any other list (the caller decides whether a hidden seed profile is in it)', () => {
    expect(seedTargetIssue([OTHER, HH])).toBeNull();
    expect(seedTargetIssue([])).toBeNull();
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

describe('the runbook pointers (R2b-8, R3-7)', () => {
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
    // The outside section numbers its messages and "Before setup" 1–3 too, so its labels are held
    // to its `### Steps` subsection alone, each exactly once: a label dropped from the steps fails
    // even while another list in the section still starts with that number.
    const outside = section(OUTSIDE_STORES_RUNBOOK_HEADING);
    const stepsStart = outside.search(/^### Steps$/m);
    expect(stepsStart, 'the outside section has a "### Steps" subsection').toBeGreaterThanOrEqual(
      0,
    );
    const afterSteps = outside.slice(stepsStart + 4).search(/^### /m);
    const steps = outside.slice(
      stepsStart,
      afterSteps < 0 ? undefined : stepsStart + 4 + afterSteps,
    );
    for (const label of HOUSEHOLD_RUNBOOK_CITES.outside) {
      expect(
        steps.match(new RegExp(`^${escaped(label)}\\. \\*\\*`, 'gm')) ?? [],
        `outside step ${label}`,
      ).toHaveLength(1);
    }
  });

  it('names every cited label in the text it prints, and no other step', () => {
    // Per section, in order: everything before the quoted outside heading is the household
    // section's, and everything after it the outside section's.
    const halves = HOUSEHOLD_RUNBOOK_AFTER.split(`"${OUTSIDE_STORES_RUNBOOK_HEADING}"`);
    expect(halves, 'the outside section is named once').toHaveLength(2);
    const [household, outside] = halves;
    const unique = (labels: string[]) => [...new Set(labels)];
    expect(unique([...cited(HOUSEHOLD_RUNBOOK_BEFORE), ...cited(household)]).sort()).toEqual(
      [...HOUSEHOLD_RUNBOOK_CITES.household].sort(),
    );
    expect(unique(cited(outside))).toEqual([...HOUSEHOLD_RUNBOOK_CITES.outside]);
    expect(HOUSEHOLD_RUNBOOK_BEFORE).toContain(HOUSEHOLD_RUNBOOK_HEADING);
    expect(HOUSEHOLD_RUNBOOK_AFTER).toMatch(/here: hidden is never deleted/);
  });

  it('names no consent form, signer or consent withdrawal (13+ decided items 6 and 7)', () => {
    // A deletion or restore is confirmed by the owner who asked, at their sign-in address; no form
    // exists to verify on, re-sign or delete, so a procedure that still asks for one is a step
    // nobody can do.
    // Matched on whitespace-flattened text, so a phrase wrapped across two lines is still seen.
    const flat = (text: string) => text.replace(/\s+/g, ' ');
    const form =
      /consent[\s-]+form|consent[\s-]+thread|\bsigners?\b|re-signed|signed form|withdraws consent|consent withdrawal/gi;
    expect(flat(runbooks).match(form) ?? []).toEqual([]);
    // In the sections that delete, restore or confirm, not even a bare "form", or Drive (where the
    // form was kept), survives: those are the steps an operator would try to follow.
    for (const heading of [
      HOUSEHOLD_RUNBOOK_HEADING,
      ATHLETE_RUNBOOK_HEADING,
      OUTSIDE_STORES_RUNBOOK_HEADING,
      'Restore one household from a Neon branch',
      'Purge expired admissions',
    ]) {
      const text = flat(section(heading));
      expect(text.match(/\bforms?\b/gi) ?? [], heading).toEqual([]);
      expect(text.match(/\bDrive\b/g) ?? [], heading).toEqual([]);
    }
  });

  it("cites only the athlete section's step labels, and names each one it cites", () => {
    const athlete = section(ATHLETE_RUNBOOK_HEADING);
    for (const label of ATHLETE_RUNBOOK_CITES.athlete) {
      expect(athlete, `athlete step ${label}`).toMatch(
        new RegExp(`^\\*\\*${escaped(label)}\\. `, 'm'),
      );
    }
    const unique = (labels: string[]) => [...new Set(labels)];
    expect(unique([...cited(ATHLETE_RUNBOOK_BEFORE), ...cited(ATHLETE_RUNBOOK_AFTER)])).toEqual([
      ...ATHLETE_RUNBOOK_CITES.athlete,
    ]);
    expect(ATHLETE_RUNBOOK_BEFORE).toContain(`"${ATHLETE_RUNBOOK_HEADING}"`);
    expect(ATHLETE_RUNBOOK_AFTER).toContain(`"${ATHLETE_RUNBOOK_HEADING}"`);
  });

  it("cites only the athlete section's step 5a for the removal, and names it (R3b-6)", () => {
    const athlete = section(ATHLETE_RUNBOOK_HEADING);
    for (const label of REMOVAL_RUNBOOK_CITES.athlete) {
      expect(athlete, `athlete step ${label}`).toMatch(
        new RegExp(`^\\*\\*${escaped(label)}\\. `, 'm'),
      );
    }
    expect([
      ...new Set([...cited(REMOVAL_RUNBOOK_BEFORE), ...cited(REMOVAL_RUNBOOK_AFTER)]),
    ]).toEqual([...REMOVAL_RUNBOOK_CITES.athlete]);
    expect(REMOVAL_RUNBOOK_BEFORE).toContain(`"${ATHLETE_RUNBOOK_HEADING}"`);
    expect(REMOVAL_RUNBOOK_AFTER).toContain(`"${ATHLETE_RUNBOOK_HEADING}"`);
    // The hand section it names for a removal no erasure precedes exists.
    expect(runbooks).toMatch(/^## Remove one program, workout or typed item on request$/m);
  });

  it('points remove-workout and remove-item at their case of the removal section (R3c-6)', () => {
    const start = runbooks.search(new RegExp(`^## ${escaped(REMOVE_ONE_RUNBOOK_HEADING)}$`, 'm'));
    expect(start, 'the removal section is a heading').toBeGreaterThanOrEqual(0);
    const next = runbooks.slice(start + 3).search(/^## /m);
    const removal = runbooks.slice(start, next < 0 ? undefined : start + 3 + next);
    for (const grain of ['workout', 'item'] as const) {
      const heading = REMOVE_ONE_RUNBOOK_CASES[grain];
      expect(removal, `"${heading}" is a case of the removal section`).toMatch(
        new RegExp(`^#{3,4} ${escaped(heading)}( |$)`, 'm'),
      );
      for (const text of Object.values(ONE_REMOVAL_RUNBOOK[grain])) {
        expect(text).toContain(`"${REMOVE_ONE_RUNBOOK_HEADING}" → "${heading}"`);
        expect(cited(text)).toEqual([]);
      }
    }
  });

  it('the seed refusal names a section that exists', () => {
    section(SEED_RUNBOOK_HEADING);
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
    expect(personalLines(members, { countsOnly: false }).map(lineText)).toEqual([
      PERSONAL_HEADING,
      '  user_a  here: live  elsewhere: no',
      '  user_b  here: hidden  elsewhere: yes',
      '  user_c  here: live  elsewhere: no',
    ]);
  });

  it('against the preview, counts only: no user_ id', () => {
    const lines = personalLines(members, { countsOnly: true }).map(lineText);
    expect(lines.join('\n')).not.toMatch(/user_/);
    expect(lines).toEqual([
      'sign-in accounts: 3 (here: live 2, hidden 1; elsewhere: yes 1); ids are printed against production only',
    ]);
  });

  it('a household with no account says so, with no heading', () => {
    expect(personalLines([], { countsOnly: false }).map(lineText)).toEqual([
      'sign-in accounts: 0 (here: live 0, hidden 0; elsewhere: yes 0)',
    ]);
  });
});

describe("the athlete's output (R3-3, PF5, PV1, PV2)", () => {
  const AA = '0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c';
  const athlete = { publicId: AA, name: 'Sam Example', kind: PROFILE_KIND.kid };
  const owner = HOUSEHOLD_ROLE.owner;
  const blocks = ['0198b000-0000-7000-8000-000000000002', '0198b000-0000-7000-8000-000000000001'];
  const removable = ['0198b000-0000-7000-8000-000000000002'];
  const production = { apply: false, countsOnly: false, requester: owner, removable };

  it('the digest is the sorted ids, one per line, 12 hex characters; none when empty', () => {
    const sorted = [...blocks].sort().join('\n');
    expect(blocksDigest(blocks)).toBe(
      createHash('sha256').update(sorted).digest('hex').slice(0, 12),
    );
    expect(blocksDigest([...blocks].reverse())).toBe(blocksDigest(blocks));
    expect(blocksDigest([])).toBe('none');
  });

  it('a dry run against production: kind, requester, then the compare block, then the programs', () => {
    expect(athleteLines(athlete, blocks, production).map(lineText)).toEqual([
      `kind: ${PROFILE_KIND.kid}`,
      `${REQUESTER_PREFIX}${owner}`,
      COMPARE_HEADING,
      '  name: Sam Example',
      `  id ends: ${AA.slice(-ATHLETE_ID_TAIL_LENGTH)}`,
      BLOCKS_HEADING,
      `  ${[...blocks].sort()[0]}${REMOVABLE_MARK}no`,
      `  ${[...blocks].sort()[1]}${REMOVABLE_MARK}yes`,
      `programs digest: ${blocksDigest(blocks)}`,
    ]);
  });

  it('a program line cannot be pasted as the removal list: each id shares its line with its mark', () => {
    const lines = athleteLines(athlete, blocks, production).map(lineText);
    const programLines = lines.slice(lines.indexOf(BLOCKS_HEADING) + 1, -1);
    expect(programLines).toHaveLength(blocks.length);
    for (const line of programLines) {
      expect(line).toMatch(/^ {2}[0-9a-f-]{36} {2}removable: (yes|no)$/);
    }
    const env = {
      [ERASURE_TARGET_ENV.household]: HH,
      [ERASURE_TARGET_ENV.programs]: programLines.join(' '),
    };
    expect(erasureProgramsTargetOf(env).ok).toBe(false);
  });

  it('counts only (the preview, or a target the pin refuses): no name, no tail, no public_id', () => {
    const text = athleteLines(athlete, blocks, { ...production, countsOnly: true })
      .map(lineText)
      .join('\n');
    expect(text).toContain(`${REQUESTER_PREFIX}${owner}`);
    expect(text).not.toContain('Sam');
    expect(text).not.toMatch(/[0-9a-f]{8}-/);
    expect(text).not.toContain(AA.slice(-ATHLETE_ID_TAIL_LENGTH));
    expect(text).toMatch(/programs only this athlete was on: 2 \(removable: 1 of 2\)/);
    // #968's hole: no digest where the compare block does not print, so --apply cannot be restated.
    expect(text).not.toContain('programs digest:');
    expect(text).not.toContain(blocksDigest(blocks));
  });

  it('a dry run with no removable list drops only the marks: the compare block still prints', () => {
    const lines = athleteLines(athlete, blocks, { ...production, removable: null }).map(lineText);
    expect(lines).toContain(COMPARE_HEADING);
    expect(lines).toContain(`  id ends: ${AA.slice(-ATHLETE_ID_TAIL_LENGTH)}`);
    expect(lines.join('\n')).not.toContain('removable:');
    const counts = athleteLines(athlete, blocks, {
      ...production,
      removable: null,
      countsOnly: true,
    }).map(lineText);
    expect(counts).toContain(
      'programs only this athlete was on: 2; ids are printed against production only',
    );
  });

  it('--apply prints the kind, the requester and the digest, never the name or the tail', () => {
    const text = athleteLines(athlete, blocks, { ...production, apply: true, requester: 'adult' })
      .map(lineText)
      .join('\n');
    expect(text).toBe(
      `kind: ${PROFILE_KIND.kid}\n${REQUESTER_PREFIX}adult\nprograms digest: ${blocksDigest(blocks)}`,
    );
  });

  it('the compare block prints control and format characters escaped (security 5)', () => {
    const hostile = { ...athlete, name: 'Sam\u001b[2J\nkind: adult\u202eX' };
    const lines = athleteLines(hostile, blocks, production).map(lineText);
    const name = lines.find((l) => l.startsWith('  name: ')) ?? '';
    expect(name).toBe('  name: Sam\\u{1b}[2J\\u{a}kind: adult\\u{202e}X');
    expect(lines.join('')).not.toMatch(/[\p{Cc}\p{Cf}]/u);
    expect(printableName('Sam Example')).toBe('Sam Example');
    expect(printableName('Zoë Ünal-Ng')).toBe('Zoë Ünal-Ng');
  });

  it('the pin, not the database name, decides production (Codex 1): a copy is not production', () => {
    expect(productionPinned(PROD)).toBe(true);
    expect(productionPinned(COPY)).toBe(false);
  });

  it("the dry run's summary names all three values --apply restates, the tail by name only", () => {
    const hint = athleteApplyHint(42, blocks, { printIds: true });
    expect(hint).toContain(`${EXPECT_ERASED_ROWS}=42`);
    expect(hint).toContain(`${EXPECT_ATHLETE_BLOCKS}=${blocksDigest(blocks)}`);
    expect(hint).toContain(`${EXPECT_ATHLETE_ID_TAIL} (`);
    expect(hint).toContain('at a hidden prompt');
    expect(athleteApplyHint(0, [], { printIds: true })).toContain(`${EXPECT_ATHLETE_BLOCKS}=none`);
  });

  it('counts only, the summary gives no value, only the three names and where to get them', () => {
    const hint = athleteApplyHint(42, blocks, { printIds: false });
    expect(hint).not.toContain('=');
    expect(hint).not.toContain(blocksDigest(blocks));
    for (const name of [EXPECT_ERASED_ROWS, EXPECT_ATHLETE_BLOCKS, EXPECT_ATHLETE_ID_TAIL]) {
      expect(hint).toContain(name);
    }
    expect(hint).toMatch(/from a dry run against production/);
  });

  it('--apply refuses before connecting when the tail or the digest is not given (correctness 2)', () => {
    const both = { [EXPECT_ATHLETE_ID_TAIL]: 'abcd1234', [EXPECT_ATHLETE_BLOCKS]: 'none' };
    expect(missingRestatementIssue(both)).toBeNull();
    for (const [name, value] of [
      [EXPECT_ATHLETE_ID_TAIL, undefined],
      [EXPECT_ATHLETE_ID_TAIL, ' '],
      [EXPECT_ATHLETE_BLOCKS, undefined],
      [EXPECT_ATHLETE_BLOCKS, ''],
    ] as const) {
      const out = missingRestatementIssue({ ...both, [name]: value }) ?? '';
      expect(out).toBe(
        `--apply needs ${name}, the ${name === EXPECT_ATHLETE_ID_TAIL ? 'id ending' : 'programs digest'} this sitting's dry run printed; nothing erased`,
      );
    }
  });

  it('--apply restates the tail and the digest; a refusal names the variable, never the value', () => {
    const tail = AA.slice(-ATHLETE_ID_TAIL_LENGTH);
    expect(athleteTailIssue(tail.toUpperCase(), AA)).toBeNull();
    expect(athleteTailIssue(undefined, AA)).toMatch(new RegExp(`needs ${EXPECT_ATHLETE_ID_TAIL}`));
    const sibling = athleteTailIssue('00000000', AA) ?? '';
    expect(sibling).toMatch(new RegExp(`^${EXPECT_ATHLETE_ID_TAIL} does not match`));
    expect(sibling).not.toContain(tail);
    expect(athleteBlocksIssue(blocksDigest(blocks), blocks)).toBeNull();
    expect(athleteBlocksIssue('none', [])).toBeNull();
    expect(athleteBlocksIssue('', blocks)).toMatch(new RegExp(`needs ${EXPECT_ATHLETE_BLOCKS}`));
    const stale = athleteBlocksIssue('none', blocks) ?? '';
    expect(stale).toMatch(new RegExp(`^${EXPECT_ATHLETE_BLOCKS} does not match`));
    expect(stale).not.toContain(blocksDigest(blocks));
  });

  it('the pre-flight note names who depends on the rows, by grain (U6)', () => {
    const report = (grain: 'household' | 'athlete') =>
      ({ grain, preflights: { b: 1 }, counts: [], total: 0 }) as unknown as ErasureReport;
    expect(lineText(preflightNotes(report('athlete'))[0])).toContain(
      ERASURE_WORDING.athlete.dependent,
    );
    expect(lineText(preflightNotes(report('household'))[0])).toMatch(
      /until another household stops/,
    );
  });

  it('the two NOT FOUND texts say which id missed, and hold no id', () => {
    expect(NOT_FOUND.household).toMatch(/^NOT FOUND: no household has that id/);
    expect(NOT_FOUND.athlete).toMatch(/^NOT FOUND: athlete not in this household/);
  });

  it("the workout's and the item's NOT FOUND say what missed, and hold no id (PRIV-3 3c)", () => {
    expect(GRAIN_NOT_FOUND.workout).toMatch(
      /^NOT FOUND: the workout is not in this household's programs \(.*a legacy program's.*\); nothing to erase$/,
    );
    expect(GRAIN_NOT_FOUND.item).toMatch(
      /^NOT FOUND: the item is not this household's own \(.*a shared-catalog item.*\); nothing to erase$/,
    );
    for (const text of Object.values(GRAIN_NOT_FOUND)) {
      expect(text).not.toMatch(/[0-9a-f]{8}-/);
    }
  });

  it('the pre-flight note at the workout and item grains names each failing check with its half; foreign wins (PRIV-3 3c, R3c-0)', () => {
    const report = (grain: 'workout' | 'item', halves: Record<string, Halves>) =>
      ({ grain, halves, preflights: {}, counts: [], total: 0 }) as unknown as ErasureReport;
    for (const grain of ['workout', 'item'] as const) {
      const zero = { targets: { own: 0, foreign: 0 }, entries: { own: 0, foreign: 0 } };
      expect(preflightNotes(report(grain, zero))).toEqual([]);
      const own = lineText(
        preflightNotes(
          report(grain, {
            ...zero,
            targets: { own: 2, foreign: 0 },
            entries: { own: 1, foreign: 0 },
          }),
        )[0],
      );
      expect(own).toBe(
        'pre-flight (targets, own) 2, (entries, own) 1: --apply WILL refuse; tell the household who and offer the alternative first',
      );
      // Both halves non-zero: only the foreign half is named, and the household is told nothing.
      const both = preflightNotes(
        report(grain, { targets: { own: 2, foreign: 0 }, entries: { own: 1, foreign: 3 } }),
      ).map(lineText);
      expect(both).toEqual([
        'pre-flight (entries, foreign) 3: --apply WILL refuse; a row of another household is held for the maintainer, tell the household nothing yet',
      ]);
    }
    expect(lineText(preflightNotes(report('item', { live: { own: 1, foreign: 0 } }))[0])).toMatch(
      /\(live, own\) 1: .* \(a live workout item: they take it out of its workouts in the app first\)$/,
    );
    // 3c-ii (maintainer, 2026-12-12): another household's athlete on the workout's program is held.
    expect(
      preflightNotes(report('workout', { assignments: { own: 0, foreign: 1 } })).map(lineText),
    ).toEqual([
      'pre-flight (assignments, foreign) 1: --apply WILL refuse; a row of another household is held for the maintainer, tell the household nothing yet',
    ]);
  });

  it("the athlete's NOT FOUND says yes or no for any other household, and names none (Codex 3)", () => {
    expect(lineText(elsewhereLine(false))).toMatch(new RegExp(`^${ELSEWHERE_PREFIX}no \\(`));
    expect(lineText(elsewhereLine(true))).toMatch(
      new RegExp(`^${ELSEWHERE_PREFIX}yes \\(.*take it to the maintainer\\)$`),
    );
  });

  describe("the report's grain against the grain asked for (correctness 1, security 2)", () => {
    const counts = (tables: Record<string, number>) =>
      Object.entries(tables).map(([table, rows]) => ({ table, rows }));
    const report = (grain: ErasureReport['grain'], tables: Record<string, number>) =>
      ({ grain, counts: counts(tables), total: 0 }) as unknown as ErasureReport;

    it('passes a report of the grain asked for, inside its tables', () => {
      expect(
        grainIssue('household', report('household', { households: 1, entries: 3 })),
      ).toBeNull();
      expect(grainIssue('athlete', report('athlete', { profiles: 1, entries: 3 }))).toBeNull();
      // A table outside the athlete's with no row is not counted against it.
      expect(grainIssue('athlete', report('athlete', { profiles: 1, households: 0 }))).toBeNull();
    });

    it('refuses an athlete report that counts a row outside the athlete tables', () => {
      expect(grainIssue('athlete', report('athlete', { profiles: 1, households: 1 }))).toMatch(
        /^aborted: the athlete erasure counted rows outside the athlete's tables \(households\); rolled back, nothing erased$/,
      );
    });

    it('passes a program report inside the program tables, and refuses one outside them (PRIV-3 3b)', () => {
      expect(
        grainIssue('programs', report('programs', { program_blocks: 2, workouts: 4, profiles: 0 })),
      ).toBeNull();
      // The program's athlete-grain rows are never the program grain's: they refuse (R3b-2).
      expect(
        grainIssue('programs', report('programs', { program_blocks: 1, program_assignments: 1 })),
      ).toMatch(
        /^aborted: the program erasure counted rows outside the program's tables \(program_assignments\); rolled back, nothing erased$/,
      );
      expect(grainIssue('programs', report('programs', { households: 1 }))).toMatch(
        /outside the program's tables \(households\)/,
      );
    });

    it('passes a workout report inside the workout tables, and refuses one outside them (PRIV-3 3c, R3c-1)', () => {
      expect(
        grainIssue(
          'workout',
          report('workout', {
            prescription_quantities: 2,
            prescriptions: 2,
            block_day_workouts: 1,
            workouts: 1,
            program_blocks: 0,
          }),
        ),
      ).toBeNull();
      // The block is locked, never walked: a workout report that counts it refuses.
      expect(grainIssue('workout', report('workout', { workouts: 1, program_blocks: 1 }))).toMatch(
        /^aborted: the workout erasure counted rows outside the workout's tables \(program_blocks\); rolled back, nothing erased$/,
      );
      expect(grainIssue('workout', report('workout', { workouts: 1, sessions: 1 }))).toMatch(
        /outside the workout's tables \(sessions\)/,
      );
    });

    it('passes an item report inside the item tables, and refuses one outside them (PRIV-3 3c, R3c-2)', () => {
      expect(
        grainIssue(
          'item',
          report('item', {
            prescription_quantities: 1,
            prescriptions: 1,
            movement_equipment: 2,
            movement_muscles: 3,
            movements: 1,
          }),
        ),
      ).toBeNull();
      // A log naming the item is the `logs` check's, never a row the item grain removes.
      expect(grainIssue('item', report('item', { movements: 1, entries: 1 }))).toMatch(
        /^aborted: the item erasure counted rows outside the item's tables \(entries\); rolled back, nothing erased$/,
      );
      expect(grainIssue('item', report('item', { movements: 1, workouts: 1 }))).toMatch(
        /outside the item's tables \(workouts\)/,
      );
    });

    it('refuses a report of another grain than the one asked for, either way', () => {
      expect(grainIssue('athlete', report('household', { profiles: 1 }))).toMatch(
        /^aborted: the erasure was asked for athlete grain and reported household grain/,
      );
      expect(grainIssue('household', report('athlete', { profiles: 1 }))).toMatch(
        /^aborted: the erasure was asked for household grain and reported athlete grain/,
      );
      // An entry that asks for programs and is handed a household report (mutation 840's shape).
      expect(grainIssue('programs', report('household', { program_blocks: 1 }))).toMatch(
        /^aborted: the erasure was asked for programs grain and reported household grain/,
      );
      expect(grainIssue('workout', report('programs', { workouts: 1 }))).toMatch(
        /^aborted: the erasure was asked for workout grain and reported programs grain/,
      );
      expect(grainIssue('item', report('household', { movements: 1 }))).toMatch(
        /^aborted: the erasure was asked for item grain and reported household grain/,
      );
    });
  });
});

describe("erasureRefusal: the core's errors by their fixed fields, anything else redacted (R2b-3)", () => {
  const entry = { name: 'erase-household', subject: 'the household', grain: 'household' } as const;

  it("at athlete grain: the pre-flight's words, and the re-resolve's fixed text (R3-3, DF2)", () => {
    const athlete = { name: 'erase-athlete', subject: 'the athlete', grain: 'athlete' } as const;
    expect(erasureRefusal(new ErasurePreflightRefused('b', 1), athlete).message).toMatch(
      /another athlete or household depends on/,
    );
    expect(erasureRefusal(new ErasureAthleteNotInHousehold(), athlete).message).toMatch(
      /^athlete not in this household \(erased or moved since the dry run\)/,
    );
    expect(erasureRefusal(new ErasureForeignRow('entries'), athlete).message).toMatch(
      /entries row was not the athlete's/,
    );
    // The core throws it for a missing household row: never "the athlete is not here" (correctness 3).
    expect(erasureRefusal(new ErasureTargetNotFound(), athlete).message).toBe(
      'the household is not here; nothing erased',
    );
  });

  it('at program grain: the check by name, positions never ids, and the household when it is gone (PRIV-3 3b)', () => {
    const programs = {
      name: 'remove-programs',
      subject: 'the program',
      grain: 'programs',
    } as const;
    expect(erasureRefusal(new ErasurePreflightRefused('sessions', 2), programs).message).toBe(
      `pre-flight (sessions) found 2 row(s) ${ERASURE_WORDING.programs.dependent} depends on; nothing erased`,
    );
    expect(erasureRefusal(new ErasureProgramNotInHousehold(3, [1, 3]), programs).message).toMatch(
      /^2 of 3 program\(s\) not found in this household \(position\(s\) 1, 3;/,
    );
    expect(erasureRefusal(new ErasureProgramNotInHousehold(2, [], [2]), programs).message).toBe(
      'the program list repeats position(s) 2; nothing erased',
    );
    expect(erasureRefusal(new ErasureProgramNotInHousehold(0, []), programs).message).toBe(
      'no program listed; nothing erased',
    );
    expect(erasureRefusal(new ErasureForeignRow('workouts', 'program'), programs).message).toMatch(
      /workouts row was not the program's/,
    );
    expect(erasureRefusal(new ErasureTargetNotFound(), programs).message).toBe(
      'the household is not here; nothing erased',
    );
  });

  it('at the workout and item grains: the not-found classes, fixed text and no id (PRIV-3 3c)', () => {
    const workout = { name: 'remove-workout', subject: 'the workout', grain: 'workout' } as const;
    const item = { name: 'remove-item', subject: 'the item', grain: 'item' } as const;
    const w = erasureRefusal(new ErasureWorkoutNotInHousehold(), workout);
    expect(w).toBeInstanceOf(CorrectionRefusal);
    expect(w.message).toBe(
      "workout not found in this household's programs (another household's, a legacy program's, or removed since the dry run); rolled back, nothing erased",
    );
    const i = erasureRefusal(new ErasureItemNotInHousehold(), item);
    expect(i).toBeInstanceOf(CorrectionRefusal);
    expect(i.message).toBe(
      "item not found among this household's own (another household's, a shared-catalog item, or removed since the dry run); rolled back, nothing erased",
    );
    // The core's own text holds no id either.
    expect(new ErasureWorkoutNotInHousehold().message).toMatch(
      /^erasure target not found: the workout/,
    );
    expect(new ErasureItemNotInHousehold().message).toMatch(/^erasure target not found: the item/);
    expect(
      erasureRefusal(new ErasureForeignRow('prescriptions', 'workout'), workout).message,
    ).toMatch(/prescriptions row was not the workout's/);
    expect(erasureRefusal(new ErasureForeignRow('movement_muscles', 'item'), item).message).toMatch(
      /movement_muscles row was not the item's/,
    );
  });

  it('a pre-flight with a half says which, and what the operator does next, never whose row (R3c-0)', () => {
    const item = { name: 'remove-item', subject: 'the item', grain: 'item' } as const;
    const foreign = erasureRefusal(new ErasurePreflightRefused('logs', 3, 'foreign'), item);
    expect(foreign).toBeInstanceOf(CorrectionRefusal);
    expect(foreign.message).toBe(
      'pre-flight (logs, foreign) found 3 row(s) of another household; held for the maintainer, tell the household nothing yet; nothing erased',
    );
    const own = erasureRefusal(new ErasurePreflightRefused('targets', 1, 'own'), item);
    expect(own.message).toBe(
      "pre-flight (targets, own) found 1 row(s) of this household's athletes; tell the household who and offer the alternative first; nothing erased",
    );
    // `live` is the household's own live workout items, no athlete's row: no one to tell who
    // (runbook STOP 3), so the refusal says to take the item out in the app first.
    const live = erasureRefusal(new ErasurePreflightRefused('live', 2, 'own'), item);
    expect(live).toBeInstanceOf(CorrectionRefusal);
    expect(live.message).toBe(
      'pre-flight (live, own) found 2 live workout item(s) of this household naming it; ask the household to take it out of those workouts in the app first, then re-run from the dry run; nothing erased',
    );
    expect(live.message).not.toMatch(/tell the household who/);
    // The core's text names the half; without one it is unchanged (the older grains).
    expect(new ErasurePreflightRefused('copies', 2, 'foreign').message).toBe(
      'erasure refused: pre-flight (copies, foreign) found 2 row(s); nothing was erased',
    );
    expect(new ErasurePreflightRefused('copies', 2).message).toBe(
      'erasure refused: pre-flight (copies) found 2 row(s); nothing was erased',
    );
    expect(new ErasurePreflightRefused('copies', 2).half).toBeNull();
  });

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

describe("remove-programs' target: the household and the remove answers (R3b-5)", () => {
  const H = ERASURE_TARGET_ENV.household;
  const A = ERASURE_TARGET_ENV.athlete;
  const L = ERASURE_TARGET_ENV.programs;
  const P1 = '0198b000-0000-7000-8000-000000000001';
  const P2 = '0198b000-0000-7000-8000-000000000002';

  it('takes the household and every listed id, lower-cased, split on any whitespace', () => {
    expect(erasureProgramsTargetOf({ [H]: HH, [L]: `  ${P1.toUpperCase()}\t\n${P2} ` })).toEqual({
      ok: true,
      householdPublicId: HH,
      programPublicIds: [P1, P2],
    });
  });

  it.each([
    ['the list unset', { [H]: HH }, new RegExp(`^${L} is not set`)],
    ['the list blank', { [H]: HH, [L]: ' \t ' }, new RegExp(`^${L} is not set`)],
    ['the household unset', { [L]: P1 }, new RegExp(`^${H} is not set`)],
    ['a malformed id', { [H]: HH, [L]: `${P1} {${P2}}` }, /program 2 of 2 is not a program id/],
    [
      'a repeat, case folded',
      { [H]: HH, [L]: `${P1} ${P2} ${P1.toUpperCase()}` },
      /program 3 of 3 repeats program 1/,
    ],
    [
      'an athlete id beside it',
      { [H]: HH, [L]: P1, [A]: P2 },
      new RegExp(`^${A} is set beside .*one target per sitting`),
    ],
  ])('refuses %s, naming the variable or positions and never a value', (_what, env, why) => {
    const out = erasureProgramsTargetOf(env as Record<string, string>);
    expect(out.ok).toBe(false);
    const refusal = out.ok ? '' : out.refusal;
    expect(refusal).toMatch(why);
    expect(refusal).not.toMatch(/[0-9a-f]{8}/i);
  });

  it('the other two entries refuse while the list is set: one target per sitting (R2b-4)', () => {
    const household = erasureTargetOf({ [H]: HH, [L]: P1 });
    const athlete = erasureAthleteTargetOf({ [H]: HH, [A]: P2, [L]: P1 });
    for (const out of [household, athlete]) {
      expect(out.ok).toBe(false);
      expect(out.ok ? '' : out.refusal).toMatch(
        new RegExp(`^${L} is set beside .*one target per sitting`),
      );
    }
  });
});

describe("remove-programs' output and restatement (R3b-5)", () => {
  const programs = ['0198b000-0000-7000-8000-000000000002', '0198b000-0000-7000-8000-000000000001'];
  const copies = ['0198c000-0000-7000-8000-000000000009'];

  it('the digest: sorted programs, a separator, sorted copies; order-free, case-free', () => {
    const expected = createHash('sha256')
      .update([...[...programs].sort(), '--', ...copies].join('\n'))
      .digest('hex')
      .slice(0, 12);
    expect(removalDigest(programs, copies)).toBe(expected);
    expect(
      removalDigest(
        [...programs].reverse().map((p) => p.toUpperCase()),
        copies,
      ),
    ).toBe(expected);
  });

  it('a copy made since the dry run, or a copy read as a program, changes the digest', () => {
    const base = removalDigest(programs, copies);
    expect(removalDigest(programs, [...copies, '0198c000-0000-7000-8000-00000000000a'])).not.toBe(
      base,
    );
    expect(removalDigest(programs, [])).not.toBe(base);
    expect(removalDigest([...programs, ...copies], [])).not.toBe(base);
  });

  it('--apply refuses a missing or stale digest, before connecting and against the report', () => {
    const digest = removalDigest(programs, copies);
    expect(missingRemovalDigestIssue({ [EXPECT_REMOVE_PROGRAMS]: digest })).toBeNull();
    for (const value of [undefined, '', '  ']) {
      expect(missingRemovalDigestIssue({ [EXPECT_REMOVE_PROGRAMS]: value })).toBe(
        `--apply needs ${EXPECT_REMOVE_PROGRAMS}, the removal digest this sitting's dry run printed; nothing erased`,
      );
      expect(removalDigestIssue(value, programs, copies)).toMatch(
        /^--apply needs EXPECT_REMOVE_PROGRAMS/,
      );
    }
    expect(removalDigestIssue(` ${digest.toUpperCase()} `, programs, copies)).toBeNull();
    expect(removalDigestIssue(digest, programs, [])).toMatch(
      /^EXPECT_REMOVE_PROGRAMS does not match these programs and the copies they keep: rolled back, nothing erased/,
    );
  });

  it('a production dry run prints the ids under REMOVAL_HEADING, programs then kept copies', () => {
    expect(removalLines(programs, copies, { apply: false, printIds: true }).map(lineText)).toEqual([
      'programs: 2; copies kept: 1',
      REMOVAL_HEADING,
      `  ${[...programs].sort()[0]}`,
      `  ${[...programs].sort()[1]}`,
      KEPT_COPIES_LINE,
      `  ${copies[0]}`,
      `${REMOVAL_DIGEST_PREFIX}${removalDigest(programs, copies)}`,
    ]);
    expect(removalLines(programs, [], { apply: false, printIds: true }).map(lineText)).toContain(
      '  none',
    );
  });

  it('counts only where ids may not print, and under --apply: never an id', () => {
    for (const at of [
      { apply: false, printIds: false },
      { apply: true, printIds: true },
      { apply: true, printIds: false },
    ]) {
      const text = removalLines(programs, copies, at).map(lineText).join('\n');
      expect(text).not.toMatch(/[0-9a-f]{8}-/);
      expect(text).not.toContain(REMOVAL_HEADING);
      expect(text).toContain('programs: 2; copies kept: 1');
    }
  });

  it('the digest prints under --apply and on a dry run that prints the ids, never on a counts-only one', () => {
    const digest = `${REMOVAL_DIGEST_PREFIX}${removalDigest(programs, copies)}`;
    const text = (at: { apply: boolean; printIds: boolean }) =>
      removalLines(programs, copies, at).map(lineText).join('\n');
    expect(text({ apply: false, printIds: true })).toContain(digest);
    expect(text({ apply: true, printIds: true })).toContain(digest);
    expect(text({ apply: false, printIds: false })).not.toContain(REMOVAL_DIGEST_PREFIX);
  });

  it("the dry run's summary names the total and the digest by value, only where the ids print", () => {
    const hint = removalApplyHint(17, programs, copies, { printIds: true });
    expect(hint).toContain(`${EXPECT_ERASED_ROWS}=17`);
    expect(hint).toContain(`${EXPECT_REMOVE_PROGRAMS}=${removalDigest(programs, copies)}`);
    const countsOnly = removalApplyHint(17, programs, copies, { printIds: false });
    expect(countsOnly).not.toContain('=');
    expect(countsOnly).toMatch(/from a dry run against production/);
  });

  it('NOT FOUND names positions, never an id', () => {
    expect(programsNotFound(3, [2])).toMatch(/^NOT FOUND: 1 of 3 program\(s\) .*position\(s\) 2:/);
  });
});

describe('idsPrintable: one predicate for every erasure (R3b-5, row 62)', () => {
  it('only a target that is not the preview and passes the pin', () => {
    expect(idsPrintable(PROD)).toBe(true);
    expect(idsPrintable(COPY)).toBe(false);
    expect(
      idsPrintable(`postgres://u:secret@${REHEARSAL_DB_HOST}/mat_plan_preview?sslmode=require`),
    ).toBe(false);
  });
});

/** One check's halves, as the core reports them (R3c-0). */
type Halves = { own: number; foreign: number };

describe("remove-workout's and remove-item's target: the household and ONE id (R3c-3)", () => {
  const H = ERASURE_TARGET_ENV.household;
  const T1 = '0198d000-0000-7000-8000-000000000001';
  const T2 = '0198d000-0000-7000-8000-000000000002';

  for (const grain of ['workout', 'item'] as const) {
    const V = ERASURE_TARGET_ENV[grain];
    const what = grain === 'workout' ? 'a workout id' : 'an item id';

    it(`${grain}: takes the household and one id, lower-cased`, () => {
      expect(erasureOneTargetOf({ [H]: HH.toUpperCase(), [V]: T1.toUpperCase() }, grain)).toEqual({
        ok: true,
        householdPublicId: HH,
        targetPublicId: T1,
      });
    });

    it.each([
      ['unset', { [H]: HH }, new RegExp(`^${V} is not set`)],
      ['empty', { [H]: HH, [V]: '' }, new RegExp(`^${V} is not set`)],
      ['the household unset', { [V]: T1 }, new RegExp(`^${H} is not set`)],
      ['braced', { [H]: HH, [V]: `{${T1}}` }, new RegExp(`^${V} is not ${what}`)],
      ['padded', { [H]: HH, [V]: ` ${T1} ` }, new RegExp(`^${V} is not ${what}`)],
      [
        'a list of two',
        { [H]: HH, [V]: `${T1} ${T2}` },
        new RegExp(`^${V} holds more than one id: one ${grain} per run`),
      ],
      [
        'a list split by a newline',
        { [H]: HH, [V]: `${T1}\n${T2}` },
        new RegExp(`^${V} holds more than one id`),
      ],
    ])(`${grain}: refuses %s, naming the variable and never the value`, (_what, env, why) => {
      const out = erasureOneTargetOf(env as Record<string, string>, grain);
      expect(out.ok).toBe(false);
      const refusal = out.ok ? '' : out.refusal;
      expect(refusal).toMatch(why);
      expect(refusal).not.toMatch(/[0-9a-f]{8}/i);
    });

    it(`${grain}: refuses every other target variable beside it, derived from ERASURE_TARGET_ENV`, () => {
      const others = Object.values(ERASURE_TARGET_ENV).filter((n) => n !== H && n !== V);
      expect(others).toHaveLength(Object.keys(ERASURE_TARGET_ENV).length - 2);
      for (const other of others) {
        const out = erasureOneTargetOf({ [H]: HH, [V]: T1, [other]: T2 }, grain);
        expect(out.ok ? '' : out.refusal).toMatch(
          new RegExp(`^${other} is set beside ${H}: one target per sitting; nothing erased$`),
        );
      }
    });
  }

  it('every other entry refuses while either is set: one target per sitting (R2b-4, C8)', () => {
    for (const grain of ['workout', 'item'] as const) {
      const V = ERASURE_TARGET_ENV[grain];
      const otherGrain = grain === 'workout' ? 'item' : 'workout';
      const outs = [
        erasureTargetOf({ [H]: HH, [V]: T1 }),
        erasureAthleteTargetOf({ [H]: HH, [ERASURE_TARGET_ENV.athlete]: T2, [V]: T1 }),
        erasureProgramsTargetOf({ [H]: HH, [ERASURE_TARGET_ENV.programs]: T2, [V]: T1 }),
        erasureOneTargetOf({ [H]: HH, [ERASURE_TARGET_ENV[otherGrain]]: T2, [V]: T1 }, otherGrain),
      ];
      for (const out of outs) {
        expect(out.ok ? '' : out.refusal).toMatch(
          new RegExp(`^${V} is set beside ${H}: one target per sitting; nothing erased$`),
        );
      }
    }
  });
});

describe("remove-workout's and remove-item's output and restatement (R3c-3)", () => {
  const W = '0198d000-0000-7000-8000-00000000000a';
  const M = '0198d000-0000-7000-8000-00000000000b';
  const copies = ['0198c000-0000-7000-8000-000000000002', '0198c000-0000-7000-8000-000000000001'];
  const assignments = ['0198e000-0000-7000-8000-000000000001'];
  const prescriptions = [
    '0198f000-0000-7000-8000-000000000002',
    '0198f000-0000-7000-8000-000000000001',
  ];
  const zeroHalves = (checks: readonly string[]) =>
    Object.fromEntries(checks.map((c) => [c, { own: 0, foreign: 0 }]));
  const workoutReport = (set: Record<string, Halves> = {}): WorkoutErasureReport => {
    const halves = { ...zeroHalves(WORKOUT_PREFLIGHT_CHECKS), ...set };
    return {
      grain: 'workout',
      applied: false,
      counts: [],
      total: 5,
      restorePoint: null,
      halves,
      preflights: Object.fromEntries(
        Object.entries(halves).map(([c, x]) => [c, x.own + x.foreign]),
      ),
      members: [],
      copiesKept: copies,
      onProgram: { athletes: 3, adult: 1, child: 2 },
      assignments,
    } as unknown as WorkoutErasureReport;
  };
  const itemReport = (set: Record<string, Halves> = {}): ItemErasureReport => {
    const halves = { ...zeroHalves(ITEM_PREFLIGHT_CHECKS), ...set };
    return {
      grain: 'item',
      applied: false,
      counts: [],
      total: 4,
      restorePoint: null,
      halves,
      preflights: Object.fromEntries(
        Object.entries(halves).map(([c, x]) => [c, x.own + x.foreign]),
      ),
      members: [],
      prescriptions,
    } as unknown as ItemErasureReport;
  };
  const digestOf = (groups: string[][]) =>
    createHash('sha256')
      .update(
        groups.flatMap((g, i) => (i === 0 ? [...g].sort() : ['--', ...[...g].sort()])).join('\n'),
      )
      .digest('hex')
      .slice(0, 12);

  it("the workout digest: the household, the workout, the kept copies, the program's open assignments", () => {
    const expected = digestOf([[HH], [W], copies, assignments]);
    expect(workoutRemovalDigest(HH, W, workoutReport())).toBe(expected);
    expect(
      workoutRemovalDigest(HH.toUpperCase(), W, {
        copiesKept: [...copies].reverse().map((c) => c.toUpperCase()),
        assignments,
      }),
    ).toBe(expected);
  });

  it('an athlete put on the program, a copy made, another household or another workout changes it', () => {
    const base = workoutRemovalDigest(HH, W, workoutReport());
    const extra = '0198e000-0000-7000-8000-000000000002';
    for (const changed of [
      workoutRemovalDigest(HH, W, { copiesKept: copies, assignments: [...assignments, extra] }),
      workoutRemovalDigest(HH, W, { copiesKept: [...copies, extra], assignments }),
      workoutRemovalDigest(HH, W, { copiesKept: [...copies, ...assignments], assignments: [] }),
      workoutRemovalDigest(M, W, workoutReport()),
      workoutRemovalDigest(HH, M, workoutReport()),
    ]) {
      expect(changed).not.toBe(base);
    }
  });

  it('the item digest: the household, the item, its hidden workout items', () => {
    expect(itemRemovalDigest(HH, M, itemReport())).toBe(digestOf([[HH], [M], prescriptions]));
    const base = itemRemovalDigest(HH, M, itemReport());
    expect(itemRemovalDigest(HH, M, { prescriptions: prescriptions.slice(1) })).not.toBe(base);
    expect(itemRemovalDigest(W, M, itemReport())).not.toBe(base);
  });

  it('--apply refuses a missing or stale digest, before connecting and against the report', () => {
    for (const variable of [EXPECT_REMOVE_WORKOUT, EXPECT_REMOVE_ITEM] as const) {
      const digest = 'abcdef012345';
      expect(missingRemovalDigestIssue({ [variable]: digest }, variable)).toBeNull();
      for (const value of [undefined, '', '  ']) {
        const missing = `--apply needs ${variable}, the removal digest this sitting's dry run printed; nothing erased`;
        expect(missingRemovalDigestIssue({ [variable]: value }, variable)).toBe(missing);
        expect(oneRemovalDigestIssue(variable, value, digest)).toBe(missing);
      }
      // The programs' variable set does not stand in for another entry's.
      expect(
        missingRemovalDigestIssue({ [EXPECT_REMOVE_PROGRAMS]: digest }, variable),
      ).not.toBeNull();
      expect(oneRemovalDigestIssue(variable, ` ${digest.toUpperCase()} `, digest)).toBeNull();
      const stale = oneRemovalDigestIssue(variable, 'abcdef000000', digest);
      expect(stale).toMatch(
        new RegExp(`^${variable} does not match this .*: rolled back, nothing erased`),
      );
      expect(stale).not.toContain('abcdef');
    }
  });

  it('a production dry run with every check 0: the halves, the counts, the id block, the digest', () => {
    const at = { apply: false, printIds: true, blocked: false };
    expect(workoutRemovalLines(HH, W, workoutReport(), at).map(lineText)).toEqual([
      `${HALVES_PREFIX}assignments 0/0, targets 0/0, sessions 0/0, entries 0/0, copies 0/0, moves 0/0`,
      'copies kept: 2; on the program: 3 (adult 1, child 2)',
      WORKOUT_REMOVAL_HEADING,
      `  ${W}`,
      WORKOUT_KEPT_COPIES_LINE,
      `  ${copies[0]}`,
      `  ${copies[1]}`,
      `${REMOVAL_DIGEST_PREFIX}${workoutRemovalDigest(HH, W, workoutReport())}`,
    ]);
    expect(itemRemovalLines(HH, M, itemReport(), at).map(lineText)).toEqual([
      `${HALVES_PREFIX}logs 0/0, live 0/0, foreign-prescriptions 0/0, targets 0/0, logged-against 0/0`,
      'hidden workout items naming it: 2',
      ITEM_REMOVAL_HEADING,
      `  ${M}`,
      `${REMOVAL_DIGEST_PREFIX}${itemRemovalDigest(HH, M, itemReport())}`,
    ]);
  });

  it('a check non-zero, or a target where ids may not print: counts and halves only, no id and no digest (X8)', () => {
    const blockedW = workoutReport({ copies: { own: 0, foreign: 1 } });
    const blockedM = itemReport({ logs: { own: 2, foreign: 0 } });
    expect(anyCheckRefuses(blockedW)).toBe(true);
    expect(anyCheckRefuses(blockedM)).toBe(true);
    expect(anyCheckRefuses(workoutReport())).toBe(false);
    for (const [report, at, why] of [
      [blockedW, { apply: false, printIds: true, blocked: true }, /a pre-flight is non-zero/],
      [
        workoutReport(),
        { apply: false, printIds: false, blocked: false },
        /printed against production only/,
      ],
      [blockedM, { apply: false, printIds: true, blocked: true }, /a pre-flight is non-zero/],
      [
        itemReport(),
        { apply: false, printIds: false, blocked: false },
        /printed against production only/,
      ],
    ] as const) {
      const lines =
        report.grain === 'workout'
          ? workoutRemovalLines(HH, W, report, at)
          : itemRemovalLines(HH, M, report as ItemErasureReport, at);
      const text = lines.map(lineText).join('\n');
      expect(text).not.toMatch(/[0-9a-f]{8}-/);
      expect(text).not.toContain(REMOVAL_DIGEST_PREFIX);
      expect(text).toMatch(why);
      expect(text).toContain(HALVES_PREFIX);
    }
    expect(lineText(halvesLine(blockedW))).toContain('copies 0/1');
    expect(lineText(halvesLine(blockedM))).toContain('logs 2/0');
  });

  it('--apply prints the halves, the counts and the digest, never an id', () => {
    const at = { apply: true, printIds: true, blocked: false };
    const w = workoutRemovalLines(HH, W, workoutReport(), at).map(lineText);
    expect(w.at(-1)).toBe(
      `${REMOVAL_DIGEST_PREFIX}${workoutRemovalDigest(HH, W, workoutReport())}`,
    );
    expect(w.slice(0, -1).join('\n')).not.toMatch(/[0-9a-f]{8}-/);
    expect(w).toContain('copies kept: 2; on the program: 3 (adult 1, child 2)');
    const m = itemRemovalLines(HH, M, itemReport(), at).map(lineText);
    expect(m.at(-1)).toBe(`${REMOVAL_DIGEST_PREFIX}${itemRemovalDigest(HH, M, itemReport())}`);
    expect(m.slice(0, -1).join('\n')).not.toMatch(/[0-9a-f]{8}-/);
  });

  it("the dry run's summary names the values only where the ids print; a blocked one names none", () => {
    for (const variable of [EXPECT_REMOVE_WORKOUT, EXPECT_REMOVE_ITEM] as const) {
      const hint = oneRemovalApplyHint(variable, 17, 'abcdef012345', { printIds: true });
      expect(hint).toContain(`${EXPECT_ERASED_ROWS}=17`);
      expect(hint).toContain(`${variable}=abcdef012345`);
      const countsOnly = oneRemovalApplyHint(variable, 17, 'abcdef012345', { printIds: false });
      expect(countsOnly).not.toContain('=');
      expect(countsOnly).not.toContain('abcdef');
      expect(countsOnly).toMatch(/from a dry run against production/);
    }
    expect(BLOCKED_SUMMARY).not.toContain('=');
    expect(BLOCKED_SUMMARY).toMatch(/^--apply refuses while a pre-flight above is non-zero/);
  });
});
