import { PREVIEW_DB_NAME_TOKEN } from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import { PINNED_ENV_FALLBACKS, REHEARSAL_DB_HOST } from '../corrections/erasure-gates';
import { endpointLabelOf, headerLines, printableHost, RESTORE_ENV, restoreGateIssue } from './run';

/**
 * The runner's gate matrix (`docs/plans/ops-3-restore-drill.md` §2), pure: the URLs and the
 * environment only. The end-to-end rehearsal on PGlite is `scripts/verify/restore.ts`.
 */
const SECRET = 'pw-run-test-secret';
const url = (host: string, db = 'mat_plan', extra = '') =>
  `postgres://owner:${SECRET}@${host}/${db}?sslmode=require${extra}`;
const TARGET = url(REHEARSAL_DB_HOST);
const SOURCE = url('ep-held-branch-123456.us-east-2.aws.neon.tech');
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

  it.each(PINNED_ENV_FALLBACKS)('refuses while %s is set', (name) => {
    expect(gate(SOURCE, TARGET, { [name]: '1' })).toMatch(new RegExp(`^${name} is set`));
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
  it("is the URL's host, lower case, and its first label", () => {
    expect(printableHost(url('EP-Held-Branch-123456.Example'))).toBe(
      'ep-held-branch-123456.example',
    );
    expect(endpointLabelOf(SOURCE)).toBe('ep-held-branch-123456');
    expect(endpointLabelOf('not a url')).toBeNull();
  });

  it('header lines name inputs and hosts, never a password', () => {
    const env = { [RESTORE_ENV.source]: SOURCE, [RESTORE_ENV.target]: TARGET };
    const lines = headerLines(
      { householdPublicId: '', sourceUrl: SOURCE, targetUrl: TARGET, apply: false },
      env,
    ).join('\n');
    expect(lines).toContain(RESTORE_ENV.source);
    expect(lines).toContain('ep-held-branch-123456.us-east-2.aws.neon.tech');
    expect(lines).toContain('production pin: yes');
    expect(lines).not.toContain(SECRET);
    expect(lines).not.toContain(RESTORE_ENV.household);
  });
});
