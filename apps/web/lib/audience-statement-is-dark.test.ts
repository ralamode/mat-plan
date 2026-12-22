import { globSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { codeMentions } from '../../../packages/shared/src/test-support/code-mentions';

/**
 * 13+ PR 3's claim (`a13m`, migration 0037), as a test rather than a sentence: the adult's 13+
 * statement (`household_members.audience_statement_version` and `audience_statement_at`) ships **dark**. No
 * writer until 13+ PR 5's setup tick, and **no reader at all**: the statement is evidence for the
 * operator, read by `psql` if ever asked. No DTO, page or export carries it, so a household member
 * cannot read another adult's statement without the notice's "Who can see it" saying so (plan:
 * `docs/plans/beta1-audience-13-plus-statement.md` § The writers and readers, § Test plan).
 *
 * Source is matched with comments STRIPPED (the `household-synthetic-is-dark.test.ts` idiom), so the
 * schema's docblock and this file's own prose cannot satisfy or trip it. Both spellings are matched:
 * the SQL names and drizzle's schema keys.
 *
 * ⚠️ **13+ PR 5 narrows the allowlist to its one writer** (`insertHouseholdMember` and the setup
 * schema) rather than deleting this file: the "no reader" half outlives the first writer. Do not add
 * a reader to the allowlist; a reader is a notice change first.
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
 * The files ALLOWED to name the columns: the schema that declares them, and the two `db:verify`
 * proofs (the CHECKs and catalog shape; the household erasure taking them).
 */
const ALLOWED = [
  'packages/db/scripts/verify/erasure.ts',
  'packages/db/scripts/verify/schema.ts',
  'packages/db/src/schema.ts',
];

const sources = [
  ...globSync('apps/web/**/*.{ts,tsx}', { cwd: REPO }),
  ...globSync('packages/*/src/**/*.ts', { cwd: REPO }),
  ...globSync('packages/*/scripts/**/*.ts', { cwd: REPO }),
]
  .filter((f) => !f.includes('node_modules'))
  .filter((f) => !f.endsWith('audience-statement-is-dark.test.ts'));

describe("the adult's 13+ statement ships dark (13+ PR 3, a13m)", () => {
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
      "The 13+ statement's columns have no reader, and no writer until 13+ PR 5. A writer narrows " +
        'this allowlist to itself; a reader changes the notice first.',
    ).toEqual(ALLOWED.slice().sort());
  });
});
