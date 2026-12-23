import { globSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { codeMentions } from '../../../packages/shared/src/test-support/code-mentions';
import { code } from '../../../packages/shared/src/test-support/source-graph';

/**
 * 13+ PR 3's claim (`a13m`, migration 0037), as a test rather than a sentence: the adult's 13+
 * statement (`household_members.audience_statement_version` and `audience_statement_at`) has **one
 * writer**, `insertHouseholdMember` (13+ PR 5's setup tick), and **no reader at all**: the statement is evidence for the
 * operator, read by `psql` if ever asked. No DTO, page or export carries it, so a household member
 * cannot read another adult's statement without the notice's "Who can see it" saying so (plan:
 * `docs/plans/beta1-audience-13-plus-statement.md` § The writers and readers, § Test plan).
 *
 * Source is matched with comments STRIPPED (the `household-synthetic-is-dark.test.ts` idiom), so the
 * schema's docblock and this file's own prose cannot satisfy or trip it. Both spellings are matched:
 * the SQL names and drizzle's schema keys.
 *
 * ⚠️ **`ownership.ts` is allowed for that function's body only**, pinned below, so a reader added
 * beside it still fails. Do not add a reader to the allowlist; a reader is a notice change first.
 * `kind: 'byHand'`, the "nobody ticked" case, is pinned to operator scripts: a deployed caller that
 * passed it would make a member whose missing statement nobody notices. `kind: 'ticked'` is pinned to
 * setup's writer: a script that passed it would record a tick nobody made. The join writer adds itself.
 *
 * ⚠️ A name scan cannot see a bare `.select()` from `householdMembers`, which expands to every column.
 * Every deployed membership read names its columns today; one that stops doing so is a review
 * finding, not something this test catches.
 */

const REPO = resolve(dirnameOf(import.meta.url), '../../..');

function dirnameOf(url: string): string {
  return fileURLToPath(new URL('.', url));
}

const NAMES =
  /\b(?:audience_statement_version|audience_statement_at|audienceStatementVersion|audienceStatementAt)\b/;

/**
 * The files ALLOWED to name the columns: the schema that declares them, the one writer, and the
 * `db:verify` proofs (the CHECKs and catalog shape; the household erasure taking them; setup's write).
 */
const WRITER = 'packages/db/src/writers/ownership.ts';
const ALLOWED = [
  'packages/db/scripts/verify/erasure.ts',
  'packages/db/scripts/verify/schema.ts',
  'packages/db/scripts/verify/setup.ts',
  'packages/db/src/schema.ts',
  WRITER,
];

const sources = [
  ...globSync('apps/web/**/*.{ts,tsx}', { cwd: REPO }),
  ...globSync('packages/*/src/**/*.ts', { cwd: REPO }),
  ...globSync('packages/*/scripts/**/*.ts', { cwd: REPO }),
]
  .filter((f) => !f.includes('node_modules'))
  .filter((f) => !f.endsWith('audience-statement-is-dark.test.ts'));

describe("the adult's 13+ statement has one writer and no reader", () => {
  it('finds the sources (an empty glob would pass everything below)', () => {
    expect(sources.length).toBeGreaterThan(50);
  });

  it('is named only by the schema that declares it and the proofs that check it', () => {
    const namers = sources
      .filter((f) => codeMentions(join(REPO, f), NAMES))
      .map((f) => relative('', f))
      .sort();

    expect(
      namers,
      "The 13+ statement's columns have one writer, insertHouseholdMember, and no reader. " +
        'A reader changes the notice first.',
    ).toEqual(ALLOWED.slice().sort());
  });

  it('is named in ownership.ts only inside insertHouseholdMember, once per column', () => {
    const source = code(join(REPO, WRITER));
    const start = source.indexOf('export async function insertHouseholdMember(');
    const end = source.indexOf('\n}', start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const named = (text: string) => [...text.matchAll(new RegExp(NAMES, 'g'))].map(([n]) => n);
    expect(named(source.slice(start, end)).sort()).toEqual([
      'audienceStatementAt',
      'audienceStatementVersion',
    ]);
    expect(named(source.slice(0, start) + source.slice(end))).toEqual([]);
  });

  it("only operator scripts bind a member by hand (`kind: 'byHand'`)", () => {
    const BY_HAND = /\bbyHand\b/;
    const namers = sources
      .filter((f) => codeMentions(join(REPO, f), BY_HAND))
      .filter((f) => !f.startsWith('packages/db/scripts/'));
    // In that file: the type's own declaration, and the insert's refusal of any other kind (13+ PR
    // 5b), so a kind the type does not list cannot bind a member with no statement unnoticed.
    expect(namers).toEqual([WRITER]);
    const source = code(join(REPO, WRITER));
    const start = source.indexOf('export async function insertHouseholdMember(');
    const end = source.indexOf('\n}', start);
    expect(start).toBeGreaterThan(-1);
    const count = (text: string) => text.match(new RegExp(BY_HAND, 'g'))?.length ?? 0;
    expect(count(source.slice(0, start) + source.slice(end)), 'the type, once').toBe(1);
    expect(count(source.slice(start, end)), 'the unknown-kind guard, once').toBe(1);
  });

  it("only setup records a tick (`kind: 'ticked'`)", () => {
    // Two tokens, so the pair is matched against the stripped code, never by `codeMentions`' raw
    // pre-check: a comment between `kind:` and `'ticked'` would hide it from the raw text (13+ PR
    // 5b). The one-token pre-filter keeps the parse to the files that could match.
    const TICKED = /\bkind:\s*'ticked'/;
    const namers = sources
      .filter((f) => codeMentions(join(REPO, f), /'ticked'/))
      .filter((f) => TICKED.test(code(join(REPO, f))))
      .sort();
    expect(
      namers,
      'Only a writer whose caller ticked the statement records one. A script binds by hand.',
    ).toEqual([
      'packages/db/scripts/verify/setup.ts',
      WRITER,
      'packages/db/src/writers/setup/setup-household.ts',
    ]);
  });

  it("no script records a tick through setup's writer", () => {
    // A script that called `setupHousehold` with the current version would record a tick nobody made,
    // and the scan above would stay green (13+ PR 5b). Only the two harnesses that prove setup call it.
    const SETUP_WRITER = /\bsetupHousehold\b/;
    const callers = sources
      .filter((f) => f.startsWith('packages/') && f.split('/')[2] === 'scripts')
      .filter((f) => codeMentions(join(REPO, f), SETUP_WRITER))
      .sort();
    expect(callers, 'A script binds by hand; only the setup proofs may call setup').toEqual([
      'packages/db/scripts/concurrency/setup.ts',
      'packages/db/scripts/verify/setup.ts',
    ]);
  });
});
