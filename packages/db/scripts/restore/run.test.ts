import { PREVIEW_DB_NAME_TOKEN } from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import { REHEARSAL_DB_HOST } from '../corrections/erasure-gates';
import {
  endpointLabelOf,
  headerLines,
  printableHost,
  RESTORE_ENV,
  RESTORE_REFUSED_ENV,
  restoreGateIssue,
} from './run';

/**
 * The runner's gate matrix (`docs/plans/ops-3-restore-drill.md` §2), pure: the URLs and the
 * environment only. The end-to-end rehearsal on PGlite is `scripts/verify/restore.ts`.
 */
const SECRET = 'pw-run-test-secret';
const url = (host: string, db = 'mat_plan', extra = '') =>
  `postgres://owner:${SECRET}@${host}/${db}?sslmode=require${extra}`;
const TARGET = url(REHEARSAL_DB_HOST);
const SOURCE_HOST = 'ep-held-branch-123456.us-east-2.aws.neon.tech';
const SOURCE = url(SOURCE_HOST);
const none = { source: null, target: null };
const gate = (source: string | undefined, target: string | undefined, env = {}) =>
  restoreGateIssue({ source, target }, none, env);

describe('restoreGateIssue', () => {
  it('passes a held branch read into the pinned target', () => {
    expect(gate(SOURCE, TARGET)).toBeNull();
  });

  it('refuses an unset target or source, naming the variable', () => {
    expect(gate(SOURCE, undefined)).toMatch(RESTORE_ENV.target);
    expect(gate(undefined, TARGET)).toMatch(RESTORE_ENV.source);
  });

  it('refuses a target off the pin, in a dry run too (a dry run inserts)', () => {
    expect(gate(SOURCE, url('ep-other-999999.invalid'))).toMatch(/^target: .*pinned host/);
    expect(gate(SOURCE, url(REHEARSAL_DB_HOST, 'mat_plan', '&options=x'))).toMatch(/^target: /);
  });

  it('refuses the preview as a target or as the source', () => {
    expect(gate(SOURCE, url(REHEARSAL_DB_HOST, `mat_plan_${PREVIEW_DB_NAME_TOKEN}`))).toMatch(
      /^target: .*preview/,
    );
    expect(
      gate(url('ep-held-branch-123456.invalid', `x_${PREVIEW_DB_NAME_TOKEN}`), TARGET),
    ).toMatch(/^source: .*preview/);
  });

  it('refuses a local, socket or unnamed source', () => {
    expect(gate(url('localhost'), TARGET)).toMatch(/^source: .*local/);
    expect(gate('postgres://owner:x@/mat_plan', TARGET)).toMatch(/^source: /);
    expect(gate(url('ep-held-branch-123456.invalid', ''), TARGET)).toMatch(
      /^source: .*names no database/,
    );
  });

  it('refuses a pooled host on either side, and one endpoint for both', () => {
    expect(gate(url('ep-held-branch-123456-pooler.invalid'), TARGET)).toMatch(/pooled host/);
    expect(gate(TARGET, TARGET)).toMatch(/same endpoint/);
  });

  it.each(RESTORE_REFUSED_ENV)('refuses while %s is set', (name) => {
    expect(gate(SOURCE, TARGET, { [name]: '1' })).toMatch(new RegExp(`^${name} is set`));
  });

  // Security lens + Codex P1-1 (#1008): a source whose URL can read another endpoint than its host
  // names. Neon routes by `options=endpoint=` or an `endpoint=` password when SNI does not name the
  // label, so the label the ledger and the endpoint compare read would not be the branch read.
  it.each([
    ['an options parameter', `${SOURCE}&options=endpoint%3Dep-other-000001`, /source URL escapes/],
    [
      'an unescaped options parameter',
      `${SOURCE}&options=x`,
      /parameter the restore does not allow/,
    ],
    ['a host override', `${SOURCE}&host=ep-other-000001.neon.tech`, /host override/],
    ['a repeated sslmode', `${SOURCE}&sslmode=disable`, /repeats sslmode/],
    ['no sslmode', url(SOURCE_HOST).replace('?sslmode=require', ''), /sslmode is not/],
    ['sslmode disable', url(SOURCE_HOST).replace('require', 'disable'), /sslmode is not/],
    ['sslmode no-verify', url(SOURCE_HOST).replace('require', 'no-verify'), /sslmode is not/],
    ['an escaped key', url(SOURCE_HOST).replace('sslmode', 'sslmod%65'), /escapes/],
    [
      'an endpoint in the password',
      SOURCE.replace(SECRET, `endpoint%3Dep-other-000001%3B${SECRET}`),
      /endpoint in its password/,
    ],
    ['no password', SOURCE.replace(`:${SECRET}`, ''), /no password/],
    ['whitespace', SOURCE.replace('mat_plan', 'mat_plan '), /whitespace/],
    ['a malformed escape', SOURCE.replace(SECRET, `${SECRET}%zz`), /malformed/],
    ['another port', SOURCE.replace(SOURCE_HOST, `${SOURCE_HOST}:6543`), /port/],
    ['a trailing dot', url(`${SOURCE_HOST}.`), /not a Neon endpoint host/],
    [
      'an escaped host',
      url('ep-held-branch-123456%2eus-east-2.aws.neon.tech'),
      /not a Neon endpoint host/,
    ],
    ['a host off Neon', url('ep-held-branch-123456.example.com'), /not a Neon endpoint host/],
    ['a host with no ep- label', url('held-branch.us-east-2.aws.neon.tech'), /not a Neon endpoint/],
  ])('refuses a source URL with %s', (_, source, pattern) => {
    const issue = gate(source, TARGET);
    expect(issue).toMatch(/^source: /);
    expect(issue).toMatch(pattern);
    expect(issue).not.toContain(SECRET);
    expect(issue).not.toMatch(/target URL|nothing erased/);
  });

  it('passes a source with verify-full and channel_binding, upper-case host', () => {
    expect(
      gate(url(SOURCE_HOST.toUpperCase(), 'mat_plan', '&channel_binding=require'), TARGET),
    ).toBeNull();
    expect(gate(url(SOURCE_HOST).replace('require', 'verify-full'), TARGET)).toBeNull();
  });

  it('checks the connected database against the URL on each side', () => {
    expect(
      restoreGateIssue({ source: SOURCE, target: TARGET }, { source: 'other', target: null }, {}),
    ).toMatch(/^source: the connected database is not the one the URL names/);
    expect(
      restoreGateIssue({ source: SOURCE, target: TARGET }, { source: null, target: 'other' }, {}),
    ).toMatch(/^target: the connected database is not the one the URL names/);
  });

  it('never echoes a URL, its password or its user', () => {
    const cases = [
      gate(SOURCE, url('ep-other-999999.invalid')),
      gate(url('ep-held-branch-123456-pooler.invalid'), TARGET),
      gate(`not a url ${SECRET}`, TARGET),
      gate(SOURCE, `postgres://owner:${SECRET}@[bad/x`),
    ];
    for (const issue of cases) {
      expect(issue).not.toBeNull();
      expect(issue).not.toContain(SECRET);
      expect(issue).not.toContain('owner');
    }
  });
});

describe('the printed host and label', () => {
  it('is a Neon endpoint host, lower case, and its first label', () => {
    expect(printableHost(url(SOURCE_HOST.toUpperCase()))).toBe(SOURCE_HOST);
    expect(printableHost(TARGET)).toBe(REHEARSAL_DB_HOST);
    expect(endpointLabelOf(SOURCE)).toBe('ep-held-branch-123456');
    expect(endpointLabelOf('not a url')).toBeNull();
  });

  // Codex (#1008): an id or a password pasted into the host slot is not printed.
  it.each([
    ['a password in the host slot', `postgres://owner@${SECRET}.example/mat_plan`],
    ['an id as the host', 'postgres://owner:x@0193b7e2-1c2d-7abc-8def-0123456789ab/mat_plan'],
    ['an unparseable URL', `not a url ${SECRET}`],
  ])('prints fixed text for %s', (_, u) => {
    expect(printableHost(u)).toBe('(not a Neon endpoint host: not printed)');
  });

  it('header lines name inputs and hosts, never a password', () => {
    const env = { [RESTORE_ENV.source]: SOURCE, [RESTORE_ENV.target]: TARGET };
    const lines = headerLines(
      { householdPublicId: '', sourceUrl: SOURCE, targetUrl: TARGET, apply: false },
      env,
    ).join('\n');
    expect(lines).toContain(RESTORE_ENV.source);
    expect(lines).toContain(SOURCE_HOST);
    expect(lines).toContain('production pin: yes');
    expect(lines).not.toContain(SECRET);
    expect(lines).not.toContain(RESTORE_ENV.household);
  });

  it('header lines do not throw on an unparseable target', () => {
    const lines = headerLines({
      householdPublicId: '',
      sourceUrl: SOURCE,
      targetUrl: `postgres://owner:${SECRET}@[bad/x`,
      apply: false,
    }).join('\n');
    expect(lines).toContain('production pin: no (unparseable)');
    expect(lines).not.toContain(SECRET);
  });
});
